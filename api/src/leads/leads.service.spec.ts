import { BadRequestException, Logger, NotFoundException } from '@nestjs/common';
import { LeadsService } from './leads.service';

function setup() {
  const db = {
    clinic: { findUnique: jest.fn() },
    lead: { create: jest.fn(), findFirst: jest.fn(), update: jest.fn() },
    event: { create: jest.fn() },
  };
  const followUps = { cancelPending: jest.fn() };
  const queue = { add: jest.fn() };
  const service = new LeadsService(db as never, followUps as never, queue as never);
  return { db, followUps, queue, service };
}

const dto = {
  clinicId: 'c1',
  name: 'Rina',
  email: 'rina@example.com',
  message: 'How much is whitening?',
};

beforeEach(() => {
  jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
});
afterEach(() => jest.restoreAllMocks());

describe('LeadsService.create', () => {
  it('silently drops honeypot submissions', async () => {
    const { service, db } = setup();
    const res = await service.create({ ...dto, website: 'http://spam.example' });
    expect(res).toEqual({ id: 'received' });
    expect(db.clinic.findUnique).not.toHaveBeenCalled();
  });

  it('requires an email or a phone number', async () => {
    const { service } = setup();
    await expect(
      service.create({ clinicId: 'c1', name: 'No Contact', message: 'Hello there' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects an unknown clinic', async () => {
    const { service, db } = setup();
    db.clinic.findUnique.mockResolvedValue(null);
    await expect(service.create(dto)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('saves the lead, logs an event and queues the AI job with retries', async () => {
    const { service, db, queue } = setup();
    db.clinic.findUnique.mockResolvedValue({ id: 'c1' });
    db.lead.create.mockResolvedValue({ id: 'l1' });
    const res = await service.create(dto);
    expect(res).toEqual({ id: 'l1' });
    expect(db.event.create).toHaveBeenCalledWith({ data: { leadId: 'l1', type: 'LEAD_CREATED' } });
    expect(queue.add).toHaveBeenCalledWith(
      'analyze',
      { leadId: 'l1' },
      expect.objectContaining({ attempts: 3 }),
    );
  });

  it('keeps the lead and records an event when queueing fails', async () => {
    const { service, db, queue } = setup();
    db.clinic.findUnique.mockResolvedValue({ id: 'c1' });
    db.lead.create.mockResolvedValue({ id: 'l1' });
    queue.add.mockRejectedValue(new Error('redis down'));
    await expect(service.create(dto)).resolves.toEqual({ id: 'l1' });
    expect(db.event.create).toHaveBeenCalledWith({ data: { leadId: 'l1', type: 'ENQUEUE_FAILED' } });
  });

  it('does not hang when Redis never answers', async () => {
    jest.useFakeTimers();
    try {
      const { service, db, queue } = setup();
      db.clinic.findUnique.mockResolvedValue({ id: 'c1' });
      db.lead.create.mockResolvedValue({ id: 'l1' });
      queue.add.mockReturnValue(new Promise(() => undefined));
      const pending = service.create(dto);
      await jest.advanceTimersByTimeAsync(10);
      await jest.advanceTimersByTimeAsync(3100);
      await expect(pending).resolves.toEqual({ id: 'l1' });
      expect(db.event.create).toHaveBeenCalledWith({ data: { leadId: 'l1', type: 'ENQUEUE_FAILED' } });
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('LeadsService clinic scoping and status', () => {
  it('only finds leads that belong to the caller’s clinic', async () => {
    const { service, db } = setup();
    db.lead.findFirst.mockResolvedValue(null);
    await expect(service.findOne('l1', 'other-clinic')).rejects.toBeInstanceOf(NotFoundException);
    expect(db.lead.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'l1', clinicId: 'other-clinic' } }),
    );
  });

  it('cancels follow-ups when a lead is booked or lost', async () => {
    const { service, db, followUps } = setup();
    db.lead.findFirst.mockResolvedValue({ id: 'l1', status: 'NEW' });
    await service.updateStatus('l1', 'c1', 'BOOKED', 'u1');
    expect(followUps.cancelPending).toHaveBeenCalledWith('l1', 'status_booked');
    await service.updateStatus('l1', 'c1', 'LOST', 'u1');
    expect(followUps.cancelPending).toHaveBeenCalledWith('l1', 'status_lost');
  });

  it('keeps follow-ups when a lead is only marked contacted', async () => {
    const { service, db, followUps } = setup();
    db.lead.findFirst.mockResolvedValue({ id: 'l1', status: 'NEW' });
    await service.updateStatus('l1', 'c1', 'CONTACTED', 'u1');
    expect(followUps.cancelPending).not.toHaveBeenCalled();
  });
});