import { Logger } from '@nestjs/common';
import { LeadProcessor } from './lead.processor';

const baseLead = {
  id: 'l1',
  clinicId: 'c1',
  name: 'Rina',
  email: 'rina@example.com',
  message: 'How much is whitening?',
  score: null,
  clinic: { name: 'Mintleaf', tone: 'warm' },
};
const job = { data: { leadId: 'l1' } } as never;
const analysis = (over: object = {}) => ({
  intent: 'price',
  urgency: 'low',
  score: 55,
  summary: 's',
  reply: 'r',
  ...over,
});

function setup(lead: object | null = baseLead, enabled = false) {
  const tx = {
    lead: {
      update: jest.fn(),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    message: { create: jest.fn().mockResolvedValue({ id: 'm1' }) },
    event: { create: jest.fn() },
  };
  const db = {
    lead: { findUnique: jest.fn().mockResolvedValue(lead), update: jest.fn() },
    event: { create: jest.fn() },
    knowledgeItem: { findMany: jest.fn().mockResolvedValue([]) },
    $transaction: jest.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)),
  };
  const ai = { analyze: jest.fn() };
  const messages = { sendAutomatic: jest.fn().mockResolvedValue({ ok: true }) };
  const config = { get: () => (enabled ? 'true' : 'false') };
  const processor = new LeadProcessor(
    db as never,
    ai as never,
    messages as never,
    config as never,
  );
  return { tx, db, ai, messages, processor };
}

beforeEach(() => {
  jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
});
afterEach(() => jest.restoreAllMocks());

describe('LeadProcessor', () => {
  it('stores the analysis and creates a draft', async () => {
    const { processor, ai, tx } = setup();
    ai.analyze.mockResolvedValue({
      analysis: analysis(),
      costUsd: 0.001,
      model: 'm',
    });
    await processor.process(job);
    expect(tx.lead.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          intent: 'price',
          score: 55,
          aiCostUsd: 0.001,
        }),
      }),
    );
    expect(tx.message.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        aiDraft: 'r',
        status: 'DRAFT',
        direction: 'OUT',
      }),
    });
  });

  it('does nothing when the lead was already analyzed (idempotent)', async () => {
    const { processor, ai } = setup({ ...baseLead, score: 70 });
    await processor.process(job);
    expect(ai.analyze).not.toHaveBeenCalled();
  });

  it('ignores a lead that no longer exists', async () => {
    const { processor, ai } = setup(null);
    await processor.process(job);
    expect(ai.analyze).not.toHaveBeenCalled();
  });

  it('marks spam as lost and creates no draft', async () => {
    const { processor, ai, tx } = setup();
    ai.analyze.mockResolvedValue({
      analysis: analysis({ intent: 'spam', score: 0 }),
      costUsd: 0,
      model: 'm',
    });
    await processor.process(job);
    expect(tx.message.create).not.toHaveBeenCalled();
    expect(tx.lead.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'LOST' }),
      }),
    );
  });

  it('overrides the AI when emergency keywords are present', async () => {
    const { processor, ai, tx } = setup({
      ...baseLead,
      message: 'My face is swollen and I have severe pain',
    });
    ai.analyze.mockResolvedValue({
      analysis: analysis({ intent: 'info', urgency: 'low' }),
      costUsd: 0,
      model: 'm',
    });
    await processor.process(job);
    expect(tx.lead.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          intent: 'emergency',
          urgency: 'high',
          score: 100,
        }),
      }),
    );
    const draft = tx.message.create.mock.calls[0][0].data.aiDraft as string;
    expect(draft).toMatch(/emergency department/i);
  });

  it('uses the safe reply when only the AI detects the emergency', async () => {
    const { processor, ai, tx } = setup({
      ...baseLead,
      message: 'My child hit their head and is very sleepy',
    });
    ai.analyze.mockResolvedValue({
      analysis: analysis({
        intent: 'emergency',
        urgency: 'high',
        reply: 'Please book a cleaning.',
      }),
      costUsd: 0,
      model: 'm',
    });
    await processor.process(job);
    const draft = tx.message.create.mock.calls[0][0].data.aiDraft as string;
    expect(draft).not.toContain('book a cleaning');
    expect(draft).toMatch(/emergency department/i);
  });

  it('still saves a safe reply for emergency keywords when the AI is down', async () => {
    const { processor, ai, tx } = setup({
      ...baseLead,
      message: 'Severe pain and I cannot sleep',
    });
    ai.analyze.mockRejectedValue(new Error('AI unavailable'));
    await expect(processor.process(job)).resolves.toBeUndefined();
    expect(tx.lead.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ intent: 'emergency', score: 100 }),
      }),
    );
  });

  it('rethrows AI failures for normal leads so the queue retries', async () => {
    const { processor, ai, tx } = setup();
    ai.analyze.mockRejectedValue(new Error('AI unavailable'));
    await expect(processor.process(job)).rejects.toThrow('AI unavailable');
    expect(tx.lead.update).not.toHaveBeenCalled();
  });
});

describe('routine automatic sending', () => {
  const routine = { ...baseLead, message: 'What are your opening hours?' };
  const hours = [
    {
      type: 'HOURS',
      title: 'Opening hours',
      content: 'Open Saturday to Thursday, 9am to 7pm.',
    },
  ];
  function routineSetup(over: object = {}, enabled = true) {
    const s = setup({ ...routine, ...over }, enabled);
    s.db.knowledgeItem.findMany.mockResolvedValue(hours as never);
    s.ai.analyze.mockResolvedValue({
      analysis: analysis({ intent: 'info' }),
      costUsd: 0,
      model: 'mock',
    });
    return s;
  }
  it('saves the knowledge-based reply before automatically sending', async () => {
    const { processor, tx, messages } = routineSetup();
    await processor.process(job);
    expect(tx.message.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        aiDraft: expect.stringContaining(hours[0].content),
      }),
    });
    expect(messages.sendAutomatic).toHaveBeenCalledWith('m1', 'c1');
  });
  it('holds sensitive messages even when AI classifies them as routine', async () => {
    const { processor, messages, tx } = routineSetup({
      message: 'What are your opening hours? I have pain.',
    });
    await processor.process(job);
    expect(messages.sendAutomatic).not.toHaveBeenCalled();
    expect(tx.lead.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ needsReview: true }),
      }),
    );
    expect(tx.event.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ type: 'REPLY_REVIEW_REQUIRED' }),
      }),
    );
  });
  it('holds routine messages when automation is disabled', async () => {
    const { processor, messages } = routineSetup({}, false);
    await processor.process(job);
    expect(messages.sendAutomatic).not.toHaveBeenCalled();
  });
  it('holds phone-only enquiries for staff', async () => {
    const { processor, messages } = routineSetup({ email: null });
    await processor.process(job);
    expect(messages.sendAutomatic).not.toHaveBeenCalled();
  });
  it('does not send or create another draft when another worker claimed analysis', async () => {
    const { processor, messages, tx } = routineSetup();
    tx.lead.updateMany.mockResolvedValue({ count: 0 });
    await processor.process(job);
    expect(messages.sendAutomatic).not.toHaveBeenCalled();
    expect(tx.message.create).not.toHaveBeenCalled();
  });
  it('flags send failures for review without repeating the external send', async () => {
    const { processor, messages, db } = routineSetup();
    messages.sendAutomatic.mockRejectedValue(new Error('SMTP unavailable'));
    await expect(processor.process(job)).resolves.toBeUndefined();
    expect(messages.sendAutomatic).toHaveBeenCalledTimes(1);
    expect(db.event.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ type: 'AUTO_REPLY_FAILED' }),
      }),
    );
  });
});
