import { ImapFlow } from 'imapflow';
import { GmailInboxService } from './gmail-inbox.service';

const account = 'clinic@gmail.com';
const raw = Buffer.from(
  'Authentication-Results: mx.google.com; dmarc=pass\r\nFrom: patient@example.com\r\nTo: clinic@gmail.com\r\nMessage-ID: <reply@example.com>\r\nIn-Reply-To: <clinicpilot.m1@clinicpilot.local>\r\nSubject: Re: your enquiry to Mintleaf\r\n\r\nIs there parking?',
);
function setup(state = { uidValidity: '1', lastUid: 4n }) {
  const client = {
    connect: jest.fn(),
    mailboxOpen: jest.fn().mockResolvedValue({ uidValidity: 1n, uidNext: 6 }),
    on: jest.fn(),
    usable: true,
    logout: jest.fn().mockResolvedValue(undefined),
    close: jest.fn(),
    search: jest.fn().mockResolvedValue([5]),
    fetchAll: jest
      .fn()
      .mockResolvedValue([{ uid: 5, headers: raw, size: raw.length }]),
    fetchOne: jest.fn().mockResolvedValue({ source: raw }),
  };
  const db = {
    gmailMailbox: {
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      findUniqueOrThrow: jest.fn().mockResolvedValue(state),
      update: jest.fn(),
      upsert: jest.fn().mockResolvedValue({ clinicId: 'c1' }),
    },
    inboxItem: { findMany: jest.fn().mockResolvedValue([]) },
    clinic: {
      findUniqueOrThrow: jest.fn().mockResolvedValue({ name: 'Mintleaf' }),
      findUnique: jest.fn().mockResolvedValue({ id: 'c1' }),
    },
  };
  const inbox = { ingest: jest.fn(), processPending: jest.fn() };
  const values: Record<string, string> = {
    GMAIL_INBOX_ENABLED: 'true',
    GMAIL_USER: account,
    GMAIL_CLINIC_ID: 'c1',
    GMAIL_APP_PASSWORD: 'not-real',
  };
  const config = { get: (key: string) => values[key] };
  const queue = { upsertJobScheduler: jest.fn() };
  class TestService extends GmailInboxService {
    protected createClient() {
      return client as unknown as ImapFlow;
    }
  }
  const service = new TestService(
    db as never,
    inbox as never,
    config as never,
    queue as never,
  );
  return { service, db, inbox, client, values, queue };
}
it('reads new UIDs without marking mail read, and advances a persistent checkpoint', async () => {
  const { service, client, inbox, db } = setup();
  await service.sync();
  expect(client.mailboxOpen).toHaveBeenCalledWith('INBOX', { readOnly: true });
  expect(client.search).toHaveBeenCalledWith({ uid: '5:5' }, { uid: true });
  expect(inbox.ingest).toHaveBeenCalledTimes(1);
  expect(db.gmailMailbox.update).toHaveBeenCalledWith(
    expect.objectContaining({ data: { lastUid: 5n } }),
  );
});
it.each([null, 'changed'])(
  'starts at new mail on first sync or UID validity change (%s)',
  async (validity) => {
    const { service, client, inbox, db } = setup({
      uidValidity: validity as string,
      lastUid: 0n,
    });
    await service.sync();
    expect(client.search).not.toHaveBeenCalled();
    expect(inbox.ingest).not.toHaveBeenCalled();
    expect(db.gmailMailbox.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ uidValidity: '1', lastUid: 5n }),
      }),
    );
  },
);
it('never fetches bodies for unrelated personal email', async () => {
  const { service, client, inbox } = setup();
  client.fetchAll.mockResolvedValue([
    {
      uid: 5,
      headers: Buffer.from(
        'From: person@example.com\r\nTo: clinic@gmail.com\r\nSubject: Personal hello\r\n\r\n',
      ),
      size: 100,
    },
  ]);
  await service.sync();
  expect(client.fetchOne).not.toHaveBeenCalled();
  expect(inbox.ingest).not.toHaveBeenCalled();
});
it('keeps the last UID when processing a reply fails', async () => {
  const { service, inbox, db } = setup();
  inbox.ingest.mockRejectedValue(new Error('Database unavailable') as never);
  await service.sync();
  expect(db.gmailMailbox.update).not.toHaveBeenCalledWith(
    expect.objectContaining({ data: expect.objectContaining({ lastUid: 5n }) }),
  );
  expect(db.gmailMailbox.update).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({
        lastError: expect.stringContaining('sync failed'),
      }),
    }),
  );
});
it('prevents overlapping sync workers with a database lease', async () => {
  const { service, client, db } = setup();
  db.gmailMailbox.updateMany.mockResolvedValue({ count: 0 });
  await service.sync();
  expect(client.connect).not.toHaveBeenCalled();
});
it('does not connect when syncing is disabled', async () => {
  const { service, client, values } = setup();
  values.GMAIL_INBOX_ENABLED = 'false';
  await service.sync();
  expect(client.connect).not.toHaveBeenCalled();
});
it('does not download oversized attachments', async () => {
  const { service, client, inbox } = setup();
  client.fetchAll.mockResolvedValue([
    { uid: 5, headers: raw, size: 1024 * 1024 },
  ]);
  await service.sync();
  expect(client.fetchOne).not.toHaveBeenCalled();
  expect(inbox.ingest).toHaveBeenCalledWith(
    expect.objectContaining({ hasAttachments: true, text: '' }),
    expect.anything(),
  );
});
it('refuses to reuse another clinic’s mailbox assignment', async () => {
  const { service, db, queue } = setup();
  db.gmailMailbox.upsert.mockResolvedValue({ clinicId: 'other' });
  await expect(service.onModuleInit()).rejects.toThrow('another clinic');
  expect(queue.upsertJobScheduler).not.toHaveBeenCalled();
});
