import {
  Injectable,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { ImapFlow } from 'imapflow';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { InboxService } from './inbox.service';
import { parseIncoming } from './inbox-mail';
import { INBOX_QUEUE } from '../queues/queue.constants';

const HEADERS = [
  'message-id',
  'in-reply-to',
  'references',
  'from',
  'to',
  'cc',
  'subject',
  'auto-submitted',
  'precedence',
  'list-id',
  'content-type',
  'authentication-results',
  'x-auto-response-suppress',
];
const MAX_MESSAGE_BYTES = 256 * 1024;

@Injectable()
export class GmailInboxService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(GmailInboxService.name);
  private client?: ImapFlow;
  constructor(
    private readonly db: PrismaService,
    private readonly inbox: InboxService,
    private readonly config: ConfigService,
    @InjectQueue(INBOX_QUEUE) private readonly queue: Queue,
  ) {}

  async onModuleInit() {
    if (this.config.get('GMAIL_INBOX_ENABLED') !== 'true') return;
    const account = this.config.get<string>('GMAIL_USER')?.trim().toLowerCase();
    const clinicId = this.config.get<string>('GMAIL_CLINIC_ID');
    if (!account || !this.config.get('GMAIL_APP_PASSWORD') || !clinicId)
      throw new Error(
        'Gmail inbox needs GMAIL_USER, GMAIL_APP_PASSWORD and GMAIL_CLINIC_ID',
      );
    if (!(await this.db.clinic.findUnique({ where: { id: clinicId } })))
      throw new Error('GMAIL_CLINIC_ID must name an existing clinic');
    const mailbox = await this.db.gmailMailbox.upsert({
      where: { account },
      create: { account, clinicId },
      update: {},
    });
    if (mailbox.clinicId !== clinicId)
      throw new Error(
        'This Gmail mailbox is already assigned to another clinic',
      );
    const every = Math.max(
      30_000,
      Math.min(
        300_000,
        Number(this.config.get('GMAIL_POLL_INTERVAL_MS')) || 30_000,
      ),
    );
    await this.queue.upsertJobScheduler(
      'gmail-inbox-poll',
      { every },
      {
        name: 'sync',
        data: {},
        opts: { removeOnComplete: 20, removeOnFail: 20 },
      },
    );
    this.logger.log(
      `Gmail inbox polling enabled (every ${every / 1000} seconds)`,
    );
  }

  protected createClient(): ImapFlow {
    return new ImapFlow({
      host: 'imap.gmail.com',
      port: 993,
      secure: true,
      auth: {
        user: this.config.get<string>('GMAIL_USER')!.trim(),
        pass: this.config.get<string>('GMAIL_APP_PASSWORD')!.replace(/\s/g, ''),
      },
      logger: false,
      connectionTimeout: 15_000,
      greetingTimeout: 15_000,
      socketTimeout: 60_000,
      disableAutoIdle: true,
      maxLiteralSize: 1024 * 1024,
      maxResponseSize: 2 * 1024 * 1024,
    });
  }

  async sync() {
    if (this.config.get('GMAIL_INBOX_ENABLED') !== 'true') return;
    const account = this.config.get<string>('GMAIL_USER')!.trim().toLowerCase();
    const clinicId = this.config.get<string>('GMAIL_CLINIC_ID')!;
    const token = randomUUID();
    const lock = await this.db.gmailMailbox.updateMany({
      where: {
        account,
        clinicId,
        OR: [{ lockedUntil: null }, { lockedUntil: { lt: new Date() } }],
      },
      data: { lockToken: token, lockedUntil: new Date(Date.now() + 300_000) },
    });
    if (!lock.count) return;
    const renew = async () => {
      const renewed = await this.db.gmailMailbox.updateMany({
        where: { account, lockToken: token },
        data: { lockedUntil: new Date(Date.now() + 300_000) },
      });
      if (!renewed.count) throw new Error('Mailbox sync lease expired');
    };
    let client: ImapFlow | undefined;
    try {
      for (const item of await this.db.inboxItem.findMany({
        where: { account, clinicId, status: 'MATCHED', processedAt: null },
        orderBy: { createdAt: 'asc' },
        take: 10,
      })) {
        await renew();
        await this.inbox.processPending(item);
      }
      client = this.createClient();
      this.client = client;
      client.on('error', () =>
        this.logger.warn(
          'Gmail connection interrupted; next sync will resume from the saved checkpoint',
        ),
      );
      await client.connect();
      const mailbox = await client.mailboxOpen('INBOX', { readOnly: true });
      const validity = String(mailbox.uidValidity);
      const end = mailbox.uidNext - 1;
      const state = await this.db.gmailMailbox.findUniqueOrThrow({
        where: { account },
      });
      if (state.uidValidity !== validity) {
        await this.db.gmailMailbox.update({
          where: { account },
          data: {
            uidValidity: validity,
            lastUid: BigInt(end),
            lastSyncAt: new Date(),
            lastError: state.uidValidity
              ? 'Gmail mailbox identity changed. Sync restarted from new mail; check older replies in Gmail.'
              : null,
          },
        });
        return;
      }
      const start = Number(state.lastUid) + 1;
      if (start <= end) {
        const uids = await client.search(
          { uid: `${start}:${end}` },
          { uid: true },
        );
        const batch = (uids || []).sort((a, b) => a - b).slice(0, 50);
        const clinic = await this.db.clinic.findUniqueOrThrow({
          where: { id: clinicId },
        });
        const entries = batch.length
          ? await client.fetchAll(
              batch.join(','),
              { uid: true, headers: HEADERS, size: true },
              { uid: true },
            )
          : [];
        entries.sort((a, b) => a.uid - b.uid);
        for (const entry of entries) {
          await renew();
          const headers = await parseIncoming(entry.headers ?? Buffer.alloc(0));
          const relevant =
            headers.references.some((id) => id.startsWith('<clinicpilot.')) ||
            headers.subject
              .toLowerCase()
              .includes(`enquiry to ${clinic.name.toLowerCase()}`);
          if (relevant && headers.sender !== account && !headers.automatic) {
            let mail = { ...headers, hasAttachments: true, text: '' };
            if ((entry.size ?? Infinity) <= MAX_MESSAGE_BYTES) {
              const full = await client.fetchOne(
                entry.uid,
                { source: true },
                { uid: true },
              );
              if (!full || !full.source)
                throw new Error('Gmail message could not be fetched');
              mail = await parseIncoming(full.source);
            }
            await this.inbox.ingest(mail, {
              account,
              clinicId,
              uidValidity: validity,
              uid: BigInt(entry.uid),
            });
          }
          await this.db.gmailMailbox.update({
            where: { account },
            data: { lastUid: BigInt(entry.uid) },
          });
        }
        if (batch.length < 50)
          await this.db.gmailMailbox.update({
            where: { account },
            data: { lastUid: BigInt(end) },
          });
      }
      await this.db.gmailMailbox.update({
        where: { account },
        data: { lastSyncAt: new Date(), lastError: null },
      });
    } catch {
      await this.db.gmailMailbox.update({
        where: { account },
        data: {
          lastError:
            'Gmail sync failed. Check the app password and connection; saved mail will be retried on the next poll.',
        },
      });
      this.logger.warn('Gmail inbox sync failed; checkpoint preserved');
    } finally {
      if (client) {
        if (client.usable) await client.logout().catch(() => client!.close());
        else client.close();
      }
      this.client = undefined;
      await this.db.gmailMailbox.updateMany({
        where: { account, lockToken: token },
        data: { lockToken: null, lockedUntil: null },
      });
    }
  }
  onModuleDestroy() {
    this.client?.close();
  }
}
