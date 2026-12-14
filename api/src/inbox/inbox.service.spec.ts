import { InboxService } from './inbox.service';
import type { IncomingMail } from './inbox-mail';

const receipt = {
  account: 'clinic@gmail.com',
  clinicId: 'c1',
  uidValidity: '1',
  uid: 10n,
};
const mail: IncomingMail = {
  messageId: '<reply@example.com>',
  references: ['<clinicpilot.m1@clinicpilot.local>'],
  sender: 'patient@example.com',
  recipients: ['clinic@gmail.com'],
  subject: 'Re: your enquiry to Mintleaf',
  text: 'What are your opening hours?',
  authenticated: true,
  automatic: false,
  hasAttachments: false,
  suppressAuto: false,
  sensitiveContext: false,
};
const lead = {
  id: 'l1',
  clinicId: 'c1',
  email: 'patient@example.com',
  name: 'Patient',
  status: 'CONTACTED',
  urgency: 'low',
  intent: 'info',
  needsReview: false,
  clinic: {
    name: 'Mintleaf',
    tone: 'warm',
    knowledge: [
      {
        type: 'HOURS',
        title: 'Opening hours',
        content: 'Saturday to Thursday, 9:00 AM to 7:00 PM. Closed on Friday.',
      },
    ],
  },
};
function setup(extra: object = {}) {
  const current = { ...lead, ...extra };
  let latest: { id: string } | null = null;
  const tx = {
    inboxItem: {
      create: jest
        .fn()
        .mockImplementation(({ data }) =>
          Promise.resolve({ id: 'i1', ...data }),
        ),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    message: {
      findFirst: jest.fn().mockImplementation(() => Promise.resolve(latest)),
      create: jest.fn().mockImplementation(({ data }) => {
        if (data.direction === 'IN') latest = { id: data.id };
        return Promise.resolve({ id: 'd1', ...data });
      }),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    followUp: { updateMany: jest.fn().mockResolvedValue({ count: 2 }) },
    lead: { update: jest.fn() },
    event: { create: jest.fn() },
  };
  const db = {
    inboxItem: {
      findFirst: jest.fn().mockResolvedValue(null),
      update: jest.fn(),
    },
    message: {
      findMany: jest.fn().mockResolvedValue([{ leadId: 'l1', lead: current }]),
      findFirst: jest.fn().mockImplementation(() => Promise.resolve(latest)),
    },
    lead: { findUnique: jest.fn().mockResolvedValue(current) },
    event: { create: jest.fn(), count: jest.fn().mockResolvedValue(0) },
    $transaction: jest.fn().mockImplementation((fn) => fn(tx)),
  };
  const ai = {
    analyze: jest.fn().mockResolvedValue({
      analysis: {
        intent: 'info',
        urgency: 'low',
        score: 35,
        summary: 'Reply',
        reply: 'AI draft',
      },
    }),
  };
  const messages = { sendAutomatic: jest.fn().mockResolvedValue({ ok: true }) };
  const config = { get: () => 'true' };
  const service = new InboxService(
    db as never,
    ai as never,
    messages as never,
    config as never,
  );
  return { service, tx, db, ai, messages };
}
it('attaches an authenticated reply to its lead, cancels reminders and automatically answers a routine question', async () => {
  const { service, tx, messages } = setup();
  await expect(service.ingest(mail, receipt)).resolves.toEqual({
    matched: true,
    review: false,
  });
  expect(tx.message.create).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({
        direction: 'IN',
        leadId: 'l1',
        emailMessageId: mail.messageId,
      }),
    }),
  );
  expect(tx.followUp.updateMany).toHaveBeenCalledWith({
    where: { leadId: 'l1', status: 'PENDING' },
    data: { status: 'SKIPPED' },
  });
  expect(tx.message.create).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({
        direction: 'OUT',
        replyToId: expect.any(String),
        autoSendEligible: true,
      }),
    }),
  );
  expect(messages.sendAutomatic).toHaveBeenCalledWith('d1', 'c1');
});
it.each([
  [{ authenticated: false }, 'passing DMARC'],
  [{ sender: 'attacker@example.com' }, 'sender does not match'],
  [{ recipients: ['another@gmail.com'] }, 'not addressed'],
  [{ messageId: null }, 'Message-ID'],
])(
  'quarantines unsafe matching without altering a lead: %j',
  async (change, reason) => {
    const { service, tx, messages } = setup();
    await service.ingest({ ...mail, ...change }, receipt);
    expect(tx.inboxItem.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'REVIEW',
          reason: expect.stringContaining(reason as string),
        }),
      }),
    );
    expect(tx.message.create).not.toHaveBeenCalled();
    expect(tx.followUp.updateMany).not.toHaveBeenCalled();
    expect(messages.sendAutomatic).not.toHaveBeenCalled();
  },
);
it('holds ambiguous references rather than attaching by subject', async () => {
  const { service, db, tx } = setup();
  db.message.findMany.mockResolvedValue([
    { leadId: 'l1', lead },
    { leadId: 'other', lead },
  ] as never);
  await service.ingest(mail, receipt);
  expect(tx.inboxItem.create).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({ status: 'REVIEW', leadId: null }),
    }),
  );
});
it('holds unmatched clinic-related messages for review', async () => {
  const { service, db, tx } = setup();
  db.message.findMany.mockResolvedValue([]);
  await service.ingest(mail, receipt);
  expect(tx.inboxItem.create).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({ status: 'REVIEW' }),
    }),
  );
});
it.each([{ sender: 'clinic@gmail.com' }, { automatic: true }])(
  'ignores self-sent and machine-generated messages: %j',
  async (change) => {
    const { service, tx } = setup();
    await expect(
      service.ingest({ ...mail, ...change }, receipt),
    ).resolves.toEqual({ ignored: true });
    expect(tx.inboxItem.create).not.toHaveBeenCalled();
  },
);
it('does not import or answer the same message twice', async () => {
  const { service, db, tx, messages } = setup();
  db.inboxItem.findFirst.mockResolvedValue({
    status: 'MATCHED',
    processedAt: new Date(),
  } as never);
  await expect(service.ingest(mail, receipt)).resolves.toEqual({
    duplicate: true,
  });
  expect(tx.message.create).not.toHaveBeenCalled();
  expect(messages.sendAutomatic).not.toHaveBeenCalled();
});
it.each([
  { hasAttachments: true },
  { suppressAuto: true },
  { text: 'What are your opening hours? I have severe pain.' },
])(
  'keeps sensitive or attachment-bearing replies for approval: %j',
  async (change) => {
    const { service, messages, tx } = setup();
    await service.ingest({ ...mail, ...change }, receipt);
    expect(messages.sendAutomatic).not.toHaveBeenCalled();
    expect(tx.message.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          direction: 'OUT',
          autoSendEligible: false,
        }),
      }),
    );
  },
);
it('holds replies in an already-sensitive conversation', async () => {
  const { service, messages } = setup({ urgency: 'high' });
  await service.ingest(mail, receipt);
  expect(messages.sendAutomatic).not.toHaveBeenCalled();
});
it('still records the patient reply when AI is unavailable', async () => {
  const { service, ai, tx, messages } = setup();
  ai.analyze.mockRejectedValue(new Error('AI unavailable'));
  await service.ingest(mail, receipt);
  expect(tx.message.create).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({ direction: 'IN' }),
    }),
  );
  expect(messages.sendAutomatic).not.toHaveBeenCalled();
});
it('does not retry an uncertain automatic send', async () => {
  const { service, messages, db } = setup();
  messages.sendAutomatic.mockRejectedValue(new Error('Network failure'));
  await service.ingest(mail, receipt);
  expect(messages.sendAutomatic).toHaveBeenCalledTimes(1);
  expect(db.event.create).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({ type: 'AUTO_REPLY_FAILED' }),
    }),
  );
});
it('scopes matching to the configured clinic', async () => {
  const { service, db } = setup();
  await service.ingest(mail, receipt);
  expect(db.message.findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: expect.objectContaining({ lead: { clinicId: 'c1' } }),
    }),
  );
});

it('caps automatic replies in a busy conversation to avoid email loops', async () => {
  const { service, db, messages } = setup();
  db.event.count.mockResolvedValue(3);
  await service.ingest(mail, receipt);
  expect(messages.sendAutomatic).not.toHaveBeenCalled();
});

it('keeps an emergency thread escalated even when a later question looks routine', async () => {
  const { service, tx, messages } = setup({
    intent: 'emergency',
    urgency: 'high',
  });
  await service.ingest(mail, receipt);
  expect(messages.sendAutomatic).not.toHaveBeenCalled();
  expect(tx.lead.update).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({ intent: 'emergency', urgency: 'high' }),
    }),
  );
});

it('does not create a stale answer when another reply arrives during analysis', async () => {
  const { service, tx, messages } = setup();
  tx.message.findFirst.mockResolvedValue({ id: 'newer-reply' });
  await service.ingest(mail, receipt);
  expect(messages.sendAutomatic).not.toHaveBeenCalled();
  expect(
    tx.message.create.mock.calls.filter(
      ([args]) => args.data.direction === 'OUT',
    ),
  ).toHaveLength(0);
});
