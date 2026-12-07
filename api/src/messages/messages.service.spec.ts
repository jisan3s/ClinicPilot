import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { MessagesService } from './messages.service';

const user = { sub: 'u1', clinicId: 'c1', role: 'STAFF' as const };

const draft = (over: object = {}) => ({
  id: 'm1',
  leadId: 'l1',
  direction: 'OUT',
  status: 'DRAFT',
  body: '',
  aiDraft: 'Hello',
  lead: { email: 'a@b.com', clinic: { name: 'Mintleaf' } },
  ...over,
});

function setup(message: object | null = draft(), sentBefore = 0) {
  const db = {
    message: {
      findFirst: jest.fn().mockResolvedValue(message),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      count: jest.fn().mockResolvedValue(sentBefore),
      update: jest.fn(),
    },
    lead: { updateMany: jest.fn() },
    event: { create: jest.fn() },
    $transaction: jest.fn(async (ops: unknown[]) => ops),
  };
  const email = { send: jest.fn().mockResolvedValue(undefined) };
  const followUps = { schedule: jest.fn() };
  const service = new MessagesService(db as never, email as never, followUps as never);
  return { db, email, followUps, service };
}

describe('MessagesService.approve', () => {
  it('is scoped to the caller’s clinic', async () => {
    const { service, db } = setup(null);
    await expect(service.approve('m1', user)).rejects.toBeInstanceOf(NotFoundException);
    expect(db.message.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'm1', lead: { clinicId: 'c1' } } }),
    );
  });

  it('refuses when the lead has no email', async () => {
    const { service, email, db } = setup(draft({ lead: { email: null, clinic: { name: 'M' } } }));
    await expect(service.approve('m1', user)).rejects.toBeInstanceOf(BadRequestException);
    expect(email.send).not.toHaveBeenCalled();
    expect(db.message.updateMany).not.toHaveBeenCalled();
  });

  it('refuses an empty message', async () => {
    const { service } = setup(draft({ body: '', aiDraft: '' }));
    await expect(service.approve('m1', user)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('refuses a draft that was already handled (no double send)', async () => {
    const { service, db, email } = setup();
    db.message.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.approve('m1', user)).rejects.toBeInstanceOf(ConflictException);
    expect(email.send).not.toHaveBeenCalled();
  });

  it('restores the draft and logs an event when the email fails', async () => {
    const { service, db, email, followUps } = setup();
    email.send.mockRejectedValue(new Error('smtp down'));
    await expect(service.approve('m1', user)).rejects.toBeInstanceOf(BadGatewayException);
    expect(db.message.update).toHaveBeenCalledWith({
      where: { id: 'm1' },
      data: { status: 'DRAFT', approvedBy: null },
    });
    expect(db.event.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ type: 'EMAIL_FAILED' }) }),
    );
    expect(followUps.schedule).not.toHaveBeenCalled();
  });

  it('sends the edited text in preference to the AI draft', async () => {
    const { service, email } = setup(draft({ body: 'Edited by staff' }));
    await service.approve('m1', user);
    expect(email.send).toHaveBeenCalledWith(
      expect.objectContaining({ to: 'a@b.com', text: 'Edited by staff' }),
    );
  });

  it('schedules follow-ups only after the first reply', async () => {
    const first = setup(draft(), 0);
    await first.service.approve('m1', user);
    expect(first.followUps.schedule).toHaveBeenCalledWith('l1');

    const later = setup(draft(), 1);
    await later.service.approve('m1', user);
    expect(later.followUps.schedule).not.toHaveBeenCalled();
  });
});

describe('MessagesService.reject', () => {
  it('marks the draft as rejected', async () => {
    const { service, db } = setup();
    await service.reject('m1', user);
    expect(db.message.updateMany).toHaveBeenCalledWith({
      where: { id: 'm1', status: 'DRAFT' },
      data: { status: 'REJECTED', approvedBy: 'u1' },
    });
  });

  it('conflicts if it was already handled', async () => {
    const { service, db } = setup();
    db.message.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.reject('m1', user)).rejects.toBeInstanceOf(ConflictException);
  });
});