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
      findFirst: jest
        .fn()
        .mockImplementation(({ where }: { where: { id?: string } }) =>
          Promise.resolve(where.id === 'm1' ? message : null),
        ),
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
  const service = new MessagesService(
    db as never,
    email as never,
    followUps as never,
  );
  return { db, email, followUps, service };
}

describe('MessagesService.approve', () => {
  it('is scoped to the caller’s clinic', async () => {
    const { service, db } = setup(null);
    await expect(service.approve('m1', user)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(db.message.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'm1', lead: { clinicId: 'c1' } },
      }),
    );
  });

  it('refuses when the lead has no email', async () => {
    const { service, email, db } = setup(
      draft({ lead: { email: null, clinic: { name: 'M' } } }),
    );
    await expect(service.approve('m1', user)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(email.send).not.toHaveBeenCalled();
    expect(db.message.updateMany).not.toHaveBeenCalled();
  });

  it('refuses an empty message', async () => {
    const { service } = setup(draft({ body: '', aiDraft: '' }));
    await expect(service.approve('m1', user)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('refuses a draft that was already handled (no double send)', async () => {
    const { service, db, email } = setup();
    db.message.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.approve('m1', user)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(email.send).not.toHaveBeenCalled();
  });

  it('restores the draft and logs an event when the email fails', async () => {
    const { service, db, email, followUps } = setup();
    email.send.mockRejectedValue(new Error('smtp down'));
    await expect(service.approve('m1', user)).rejects.toBeInstanceOf(
      BadGatewayException,
    );
    expect(db.message.update).toHaveBeenCalledWith({
      where: { id: 'm1' },
      data: { status: 'DRAFT', approvedBy: null },
    });
    expect(db.event.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ type: 'EMAIL_FAILED' }),
      }),
    );
    expect(followUps.schedule).not.toHaveBeenCalled();
  });

  it('preserves the draft and exposes actionable email configuration errors', async () => {
    const { service, email, db } = setup();
    email.send.mockRejectedValue(
      new BadRequestException('Verify a sending domain in Resend.'),
    );
    await expect(service.approve('m1', user)).rejects.toThrow(
      'Verify a sending domain in Resend.',
    );
    expect(db.message.update).toHaveBeenCalledWith({
      where: { id: 'm1' },
      data: { status: 'DRAFT', approvedBy: null },
    });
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
    await expect(service.reject('m1', user)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });
});

describe('MessagesService.sendAutomatic', () => {
  const routine = () =>
    draft({
      autoSendEligible: true,
      lead: {
        email: 'patient@example.com',
        status: 'NEW',
        urgency: 'low',
        intent: 'info',
        clinic: { name: 'Mintleaf' },
      },
    });
  it('records an automatic send without attributing human approval or scheduling follow-ups', async () => {
    const { service, email, db, followUps } = setup(routine());
    await service.sendAutomatic('m1', 'c1');
    expect(email.send).toHaveBeenCalledWith(
      expect.objectContaining({ to: 'patient@example.com' }),
    );
    expect(db.message.updateMany).toHaveBeenCalledWith({
      where: expect.objectContaining({
        id: 'm1',
        status: 'DRAFT',
        body: '',
        lead: expect.objectContaining({
          status: { notIn: ['BOOKED', 'LOST'] },
          urgency: 'low',
          intent: { not: 'emergency' },
          messages: { none: { direction: 'IN' } },
        }),
      }),
      data: expect.objectContaining({
        status: 'APPROVED',
        approvedBy: null,
        emailMessageId: '<clinicpilot.m1@clinicpilot.local>',
      }),
    });
    expect(db.event.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ type: 'MESSAGE_AUTO_SENT' }),
      }),
    );
    expect(followUps.schedule).not.toHaveBeenCalled();
  });
  it('refuses automatic sending for priority leads', async () => {
    const message = routine();
    const { service, email } = setup({
      ...message,
      lead: { ...message.lead, urgency: 'high' },
    });
    await expect(service.sendAutomatic('m1', 'c1')).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(email.send).not.toHaveBeenCalled();
  });
  it('does not automatically send a draft already edited by staff', async () => {
    const { service, email } = setup({ ...routine(), body: 'Staff edit' });
    await expect(service.sendAutomatic('m1', 'c1')).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(email.send).not.toHaveBeenCalled();
  });
  it('preserves the draft on automatic delivery failure', async () => {
    const { service, email, db } = setup(routine());
    email.send.mockRejectedValue(new Error('SMTP unavailable'));
    await expect(service.sendAutomatic('m1', 'c1')).rejects.toBeInstanceOf(
      BadGatewayException,
    );
    expect(db.message.update).toHaveBeenCalledWith({
      where: { id: 'm1' },
      data: { status: 'DRAFT', approvedBy: null },
    });
  });
});

it('threads an automatic incoming reply using its Message-ID on an existing contacted lead', async () => {
  const input = {
    ...draft(),
    autoSendEligible: true,
    replyToId: 'in1',
    replyTo: {
      id: 'in1',
      emailMessageId: '<patient-reply@example.com>',
      emailSubject: 'Re: Clinic',
      createdAt: new Date(),
    },
    lead: {
      email: 'patient@example.com',
      status: 'CONTACTED',
      urgency: 'low',
      intent: 'info',
      clinic: { name: 'Mintleaf' },
    },
  };
  const { service, db, email } = setup(input);
  db.message.findFirst.mockImplementation(
    ({ where }: { where: { id?: string; direction?: string } }) =>
      Promise.resolve(
        where.id === 'm1'
          ? input
          : where.direction === 'IN'
            ? { id: 'in1' }
            : null,
      ) as never,
  );
  await service.sendAutomatic('m1', 'c1');
  expect(email.send).toHaveBeenCalledWith(
    expect.objectContaining({
      messageId: '<clinicpilot.m1@clinicpilot.local>',
      inReplyTo: '<patient-reply@example.com>',
      references: ['<patient-reply@example.com>'],
      automatic: true,
    }),
  );
});
it('does not automatically answer an older incoming message after a newer reply arrives', async () => {
  const input = {
    ...draft(),
    autoSendEligible: true,
    replyToId: 'old',
    replyTo: {
      id: 'old',
      emailMessageId: '<old@example.com>',
      createdAt: new Date(),
    },
    lead: {
      email: 'patient@example.com',
      status: 'CONTACTED',
      urgency: 'low',
      intent: 'info',
      clinic: { name: 'Mintleaf' },
    },
  };
  const { service, db, email } = setup(input);
  db.message.findFirst.mockImplementation(
    ({ where }: { where: { id?: string } }) =>
      Promise.resolve(where.id === 'm1' ? input : { id: 'new' }) as never,
  );
  await expect(service.sendAutomatic('m1', 'c1')).rejects.toBeInstanceOf(
    ConflictException,
  );
  expect(email.send).not.toHaveBeenCalled();
});
