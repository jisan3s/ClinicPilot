import { FollowUpProcessor } from './followup.processor';

const job = { data: { followUpId: 'f1' } } as never;

function followUp(over: { status?: string; leadStatus?: string } = {}) {
  return {
    id: 'f1',
    step: 1,
    status: over.status ?? 'PENDING',
    lead: {
      id: 'l1',
      name: 'Rina Akter',
      status: over.leadStatus ?? 'CONTACTED',
      clinic: { name: 'Mintleaf' },
    },
  };
}

function setup(fu: object | null, opts: { replied?: boolean; claim?: number } = {}) {
  const tx = {
    followUp: { updateMany: jest.fn().mockResolvedValue({ count: opts.claim ?? 1 }) },
    message: { create: jest.fn() },
    event: { create: jest.fn() },
  };
  const db = {
    followUp: { findUnique: jest.fn().mockResolvedValue(fu), update: jest.fn() },
    message: {
      findFirst: jest.fn().mockResolvedValue({ sentAt: new Date('2026-01-01') }),
      count: jest.fn().mockResolvedValue(opts.replied ? 1 : 0),
    },
    event: { create: jest.fn() },
    $transaction: jest.fn(async (arg: unknown) =>
      typeof arg === 'function' ? (arg as (t: typeof tx) => unknown)(tx) : arg,
    ),
  };
  return { db, tx, processor: new FollowUpProcessor(db as never) };
}

describe('FollowUpProcessor', () => {
  it('ignores follow-ups that are no longer pending', async () => {
    const { processor, db, tx } = setup(followUp({ status: 'SKIPPED' }));
    await processor.process(job);
    expect(db.$transaction).not.toHaveBeenCalled();
    expect(tx.message.create).not.toHaveBeenCalled();
  });

  it('skips when the lead is booked', async () => {
    const { processor, db, tx } = setup(followUp({ leadStatus: 'BOOKED' }));
    await processor.process(job);
    expect(db.followUp.update).toHaveBeenCalledWith({ where: { id: 'f1' }, data: { status: 'SKIPPED' } });
    expect(tx.message.create).not.toHaveBeenCalled();
  });

  it('skips when the lead is lost', async () => {
    const { processor, tx } = setup(followUp({ leadStatus: 'LOST' }));
    await processor.process(job);
    expect(tx.message.create).not.toHaveBeenCalled();
  });

  it('skips when the patient replied after our last message', async () => {
    const { processor, db, tx } = setup(followUp(), { replied: true });
    await processor.process(job);
    expect(db.followUp.update).toHaveBeenCalledWith({ where: { id: 'f1' }, data: { status: 'SKIPPED' } });
    expect(tx.message.create).not.toHaveBeenCalled();
  });

  it('creates a draft for staff approval otherwise (never sends by itself)', async () => {
    const { processor, tx } = setup(followUp());
    await processor.process(job);
    const data = tx.message.create.mock.calls[0][0].data;
    expect(data).toEqual(expect.objectContaining({ leadId: 'l1', direction: 'OUT', status: 'DRAFT' }));
    expect(data.aiDraft).toContain('Rina');
    expect(data.aiDraft).toContain('Mintleaf');
  });

  it('does not create a second draft if another run already claimed it', async () => {
    const { processor, tx } = setup(followUp(), { claim: 0 });
    await processor.process(job);
    expect(tx.message.create).not.toHaveBeenCalled();
  });
});