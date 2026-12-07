import { Logger } from '@nestjs/common';
import { LeadProcessor } from './lead.processor';

const baseLead = {
  id: 'l1',
  clinicId: 'c1',
  name: 'Rina',
  message: 'How much is whitening?',
  score: null,
  clinic: { name: 'Mintleaf', tone: 'warm' },
};
const job = { data: { leadId: 'l1' } } as never;
const analysis = (over: object = {}) => ({
  intent: 'price', urgency: 'low', score: 55, summary: 's', reply: 'r', ...over,
});

function setup(lead: object | null = baseLead) {
  const tx = {
    lead: { update: jest.fn() },
    message: { create: jest.fn() },
    event: { create: jest.fn() },
  };
  const db = {
    lead: { findUnique: jest.fn().mockResolvedValue(lead) },
    knowledgeItem: { findMany: jest.fn().mockResolvedValue([]) },
    $transaction: jest.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)),
  };
  const ai = { analyze: jest.fn() };
  const processor = new LeadProcessor(db as never, ai as never);
  return { tx, db, ai, processor };
}

beforeEach(() => {
  jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
});
afterEach(() => jest.restoreAllMocks());

describe('LeadProcessor', () => {
  it('stores the analysis and creates a draft', async () => {
    const { processor, ai, tx } = setup();
    ai.analyze.mockResolvedValue({ analysis: analysis(), costUsd: 0.001, model: 'm' });
    await processor.process(job);
    expect(tx.lead.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ intent: 'price', score: 55, aiCostUsd: 0.001 }),
      }),
    );
    expect(tx.message.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ aiDraft: 'r', status: 'DRAFT', direction: 'OUT' }),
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
    ai.analyze.mockResolvedValue({ analysis: analysis({ intent: 'spam', score: 0 }), costUsd: 0, model: 'm' });
    await processor.process(job);
    expect(tx.message.create).not.toHaveBeenCalled();
    expect(tx.lead.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'LOST' }) }),
    );
  });

  it('overrides the AI when emergency keywords are present', async () => {
    const { processor, ai, tx } = setup({
      ...baseLead,
      message: 'My face is swollen and I have severe pain',
    });
    ai.analyze.mockResolvedValue({ analysis: analysis({ intent: 'info', urgency: 'low' }), costUsd: 0, model: 'm' });
    await processor.process(job);
    expect(tx.lead.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ intent: 'emergency', urgency: 'high', score: 100 }),
      }),
    );
    const draft = tx.message.create.mock.calls[0][0].data.aiDraft as string;
    expect(draft).toMatch(/emergency department/i);
  });

  it('uses the safe reply when only the AI detects the emergency', async () => {
    const { processor, ai, tx } = setup({ ...baseLead, message: 'My child hit their head and is very sleepy' });
    ai.analyze.mockResolvedValue({
      analysis: analysis({ intent: 'emergency', urgency: 'high', reply: 'Please book a cleaning.' }),
      costUsd: 0, model: 'm',
    });
    await processor.process(job);
    const draft = tx.message.create.mock.calls[0][0].data.aiDraft as string;
    expect(draft).not.toContain('book a cleaning');
    expect(draft).toMatch(/emergency department/i);
  });

  it('still saves a safe reply for emergency keywords when the AI is down', async () => {
    const { processor, ai, tx } = setup({ ...baseLead, message: 'Severe pain and I cannot sleep' });
    ai.analyze.mockRejectedValue(new Error('AI unavailable'));
    await expect(processor.process(job)).resolves.toBeUndefined();
    expect(tx.lead.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ intent: 'emergency', score: 100 }) }),
    );
  });

  it('rethrows AI failures for normal leads so the queue retries', async () => {
    const { processor, ai, tx } = setup();
    ai.analyze.mockRejectedValue(new Error('AI unavailable'));
    await expect(processor.process(job)).rejects.toThrow('AI unavailable');
    expect(tx.lead.update).not.toHaveBeenCalled();
  });
});