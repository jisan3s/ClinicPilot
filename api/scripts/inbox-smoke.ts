import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../src/prisma/prisma.service';
import { AiService } from '../src/ai/ai.service';
import { EmailService } from '../src/email/email.service';
import { MessagesService } from '../src/messages/messages.service';
import type { FollowUpsService } from '../src/followups/followups.service';
import { InboxService } from '../src/inbox/inbox.service';
import { parseIncoming } from '../src/inbox/inbox-mail';
import assert from 'node:assert/strict';

// Isolated fixture clinic; log transport is mandatory. No Gmail access or email delivery.
const db = new PrismaService();
const clinicId = `inbox-smoke-${randomUUID()}`;
const config = new ConfigService({
  EMAIL_MODE: 'log',
  AI_MOCK: 'true',
  AUTO_REPLY_ENABLED: 'true',
});
assert.equal(config.get('EMAIL_MODE'), 'log');
const email = new EmailService(config);
const messages = new MessagesService(db, email, {
  schedule: async () => {
    throw new Error('Routine replies must not schedule reminders');
  },
} as unknown as FollowUpsService);
const inbox = new InboxService(db, new AiService(config), messages, config);
const account = 'clinic-inbox-test@example.com';
const sender = 'synthetic-patient@example.com';
function raw(id: string, parent: string, body: string, from = sender) {
  return `Authentication-Results: mx.google.com; dmarc=pass header.from=example.com\r\nFrom: ${from}\r\nTo: ${account}\r\nMessage-ID: <${id}@example.com>\r\nIn-Reply-To: ${parent}\r\nSubject: Re: your enquiry to Synthetic Inbox Clinic\r\n\r\n${body}`;
}
async function run() {
  await db.clinic.create({
    data: {
      id: clinicId,
      name: 'Synthetic Inbox Clinic',
      knowledge: {
        create: {
          type: 'FAQ',
          title: 'Is there parking?',
          content: 'Yes, free parking is available next to the clinic.',
        },
      },
    },
  });
  const lead = await db.lead.create({
    data: {
      clinicId,
      name: 'Synthetic Patient',
      email: sender,
      message: 'Synthetic original question',
      status: 'CONTACTED',
      urgency: 'low',
      intent: 'info',
      score: 35,
    },
  });
  const originalId = `<clinicpilot.${randomUUID()}@clinicpilot.local>`;
  await db.message.create({
    data: {
      leadId: lead.id,
      direction: 'OUT',
      status: 'SENT',
      body: 'Synthetic original reply',
      emailMessageId: originalId,
      sentAt: new Date(),
    },
  });
  await db.followUp.create({
    data: {
      leadId: lead.id,
      step: 1,
      status: 'PENDING',
      runAt: new Date(Date.now() + 60_000),
    },
  });
  const base = { account, clinicId, uidValidity: randomUUID() };
  const firstMail = await parseIncoming(
    raw(randomUUID(), originalId, 'Is there parking?'),
  );
  await inbox.ingest(firstMail, { ...base, uid: 1n });
  const automatic = await db.message.findFirstOrThrow({
    where: { leadId: lead.id, direction: 'OUT', replyToId: { not: null } },
  });
  assert.equal(automatic.status, 'SENT');
  assert(automatic.emailMessageId);
  assert(automatic.body.includes('free parking'));
  assert.equal(
    await db.followUp.count({ where: { leadId: lead.id, status: 'PENDING' } }),
    0,
  );
  const count = await db.message.count({ where: { leadId: lead.id } });
  await inbox.ingest(firstMail, { ...base, uid: 1n });
  assert.equal(await db.message.count({ where: { leadId: lead.id } }), count);
  await inbox.ingest(
    await parseIncoming(
      raw(
        randomUUID(),
        automatic.emailMessageId,
        'I have severe pain and swelling.',
      ),
    ),
    { ...base, uid: 2n },
  );
  const sensitive = await db.message.findFirstOrThrow({
    where: { leadId: lead.id, direction: 'OUT', status: 'DRAFT' },
  });
  assert.equal(sensitive.autoSendEligible, false);
  assert.equal(
    (await db.lead.findUniqueOrThrow({ where: { id: lead.id } })).needsReview,
    true,
  );
  await inbox.ingest(
    await parseIncoming(
      raw(
        randomUUID(),
        originalId,
        'Is there parking?',
        'wrong-sender@example.com',
      ),
    ),
    { ...base, uid: 3n },
  );
  assert.equal(
    await db.inboxItem.count({ where: { clinicId, status: 'REVIEW' } }),
    1,
  );
  // A patient reply arriving during SMTP delivery must not lose its review flag.
  const concurrentSender = new MessagesService(
    db,
    {
      send: async () => {
        await db.message.create({
          data: {
            leadId: lead.id,
            direction: 'IN',
            status: 'SENT',
            body: 'Synthetic newer reply during delivery',
            createdAt: new Date(Date.now() + 1),
          },
        });
        await db.lead.update({
          where: { id: lead.id },
          data: { needsReview: true, urgency: 'high' },
        });
      },
    } as unknown as EmailService,
    { schedule: async () => {} } as unknown as FollowUpsService,
  );
  await concurrentSender.approve(sensitive.id, {
    sub: 'synthetic-staff',
    clinicId,
    role: 'STAFF',
  });
  assert.equal(
    (await db.lead.findUniqueOrThrow({ where: { id: lead.id } })).needsReview,
    true,
  );
  console.log(
    'Inbox database smoke test passed: matched thread, routine auto-send in log mode, sensitive approval, follow-up cancellation, duplicate prevention and sender quarantine.',
  );
}
run()
  .finally(async () => {
    await db.inboxItem.deleteMany({ where: { clinicId } });
    await db.lead.deleteMany({ where: { clinicId } });
    await db.knowledgeItem.deleteMany({ where: { clinicId } });
    await db.clinic.deleteMany({ where: { id: clinicId } });
    await db.$disconnect();
  })
  .catch(() => {
    console.error('Inbox database smoke test failed.');
    process.exitCode = 1;
  });
