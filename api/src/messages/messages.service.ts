import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { MessageStatus } from '@prisma/client';
import { AuthUser } from '../auth/current-user.decorator';
import { EmailService } from '../email/email.service';
import { FollowUpsService } from '../followups/followups.service';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class MessagesService {
  constructor(
    private readonly db: PrismaService,
    private readonly email: EmailService,
    private readonly followUps: FollowUpsService,
  ) {}

  list(clinicId: string, status: MessageStatus = 'DRAFT') {
    return this.db.message.findMany({
      where: { status, direction: 'OUT', lead: { clinicId } },
      include: {
        lead: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            intent: true,
            urgency: true,
            score: true,
          },
        },
      },
      orderBy: { createdAt: 'asc' },
      take: 100,
    });
  }

  private async getOwned(id: string, clinicId: string) {
    const message = await this.db.message.findFirst({
      where: { id, lead: { clinicId } },
      include: { lead: { include: { clinic: true } }, replyTo: true },
    });
    if (!message) throw new NotFoundException('Message not found');
    return message;
  }

  async edit(id: string, clinicId: string, body: string) {
    const message = await this.getOwned(id, clinicId);
    if (message.status !== 'DRAFT') {
      throw new ConflictException('Only drafts can be edited');
    }
    return this.db.message.update({ where: { id }, data: { body } });
  }

  async approve(id: string, user: AuthUser) {
    return this.sendDraft(id, user.clinicId, user.sub, false);
  }

  // Worker-only entry point: never exposed by the controller.
  async sendAutomatic(id: string, clinicId: string) {
    return this.sendDraft(id, clinicId, null, true);
  }

  private async sendDraft(
    id: string,
    clinicId: string,
    approvedBy: string | null,
    automatic: boolean,
  ) {
    const message = await this.getOwned(id, clinicId);
    if (
      automatic &&
      (!message.autoSendEligible ||
        ['BOOKED', 'LOST'].includes(message.lead.status) ||
        message.lead.urgency !== 'low' ||
        message.lead.intent === 'emergency' ||
        !!message.body.trim())
    ) {
      throw new ConflictException(
        'This lead needs staff review before sending',
      );
    }
    if (message.direction !== 'OUT')
      throw new BadRequestException('Not an outgoing message');

    const latestIncoming = automatic
      ? await this.db.message.findFirst({
          where: { leadId: message.leadId, direction: 'IN' },
          orderBy: { createdAt: 'desc' },
          select: { id: true },
        })
      : null;
    if (
      automatic &&
      (latestIncoming?.id ?? null) !== (message.replyToId ?? null)
    ) {
      throw new ConflictException(
        'A newer patient reply needs review before sending',
      );
    }
    const parent =
      message.replyTo ??
      (await this.db.message.findFirst({
        where: {
          leadId: message.leadId,
          id: { not: id },
          emailMessageId: { not: null },
          status: 'SENT',
        },
        orderBy: { createdAt: 'desc' },
        select: { emailMessageId: true, emailSubject: true },
      }));
    const emailMessageId =
      message.emailMessageId ?? `<clinicpilot.${id}@clinicpilot.local>`;
    const subject =
      message.emailSubject ??
      parent?.emailSubject ??
      `Re: your enquiry to ${message.lead.clinic.name}`;
    const text = message.body.trim() || message.aiDraft?.trim() || '';
    if (!text) throw new BadRequestException('The message is empty');
    if (!message.lead.email) {
      throw new BadRequestException(
        'This lead has no email address. Copy the reply and contact them by phone.',
      );
    }

    // Claim the draft atomically so a double click or two staff members can't send it twice.
    const claim = await this.db.message.updateMany({
      where: {
        id,
        status: 'DRAFT',
        ...(automatic
          ? {
              body: '',
              autoSendEligible: true,
              aiDraft: message.aiDraft,
              lead: {
                status: { notIn: ['BOOKED', 'LOST'] },
                messages: {
                  none: {
                    direction: 'IN',
                    ...(message.replyTo
                      ? { createdAt: { gt: message.replyTo.createdAt } }
                      : {}),
                  },
                },
                urgency: 'low',
                intent: { not: 'emergency' },
              },
            }
          : {}),
      },
      data: {
        status: 'APPROVED',
        approvedBy,
        emailMessageId,
        emailSubject: subject,
        inReplyToEmailId: parent?.emailMessageId ?? null,
      },
    });
    if (claim.count === 0)
      throw new ConflictException('This message was already handled');

    const sentBefore = await this.db.message.count({
      where: { leadId: message.leadId, direction: 'OUT', status: 'SENT' },
    });

    try {
      await this.email.send({
        to: message.lead.email,
        subject,
        text,
        messageId: emailMessageId,
        automatic,
        ...(parent?.emailMessageId
          ? {
              inReplyTo: parent.emailMessageId,
              references: [parent.emailMessageId],
            }
          : {}),
      });
    } catch (err) {
      await this.db.message.update({
        where: { id },
        data: { status: 'DRAFT', approvedBy: null },
      });
      await this.db.event.create({
        data: {
          leadId: message.leadId,
          type: 'EMAIL_FAILED',
          meta: { error: (err as Error).message },
        },
      });
      if (err instanceof BadRequestException) throw err;
      throw new BadGatewayException(
        'The email could not be sent. The draft was kept, so you can try again.',
      );
    }

    await this.db.$transaction([
      this.db.message.update({
        where: { id },
        data: { status: 'SENT', sentAt: new Date(), body: text },
      }),
      this.db.lead.updateMany({
        where: { id: message.leadId, status: 'NEW' },
        data: { status: 'CONTACTED' },
      }),
      this.db.lead.updateMany({
        where: {
          id: message.leadId,
          messages: {
            none: {
              direction: 'IN',
              createdAt: {
                gt: message.replyTo?.createdAt ?? message.createdAt,
              },
            },
          },
        },
        data: { needsReview: false },
      }),
      this.db.event.create({
        data: {
          leadId: message.leadId,
          type: automatic ? 'MESSAGE_AUTO_SENT' : 'MESSAGE_SENT',
          meta: { messageId: id, by: approvedBy },
        },
      }),
    ]);

    // Only the first reply starts the follow-up sequence.
    if (!automatic && !message.replyToId && sentBefore === 0)
      await this.followUps.schedule(message.leadId);
    return { ok: true };
  }

  async reject(id: string, user: AuthUser) {
    const message = await this.getOwned(id, user.clinicId);
    const claim = await this.db.message.updateMany({
      where: { id, status: 'DRAFT' },
      data: { status: 'REJECTED', approvedBy: user.sub },
    });
    if (claim.count === 0)
      throw new ConflictException('This message was already handled');
    await this.db.event.create({
      data: {
        leadId: message.leadId,
        type: 'MESSAGE_REJECTED',
        meta: { messageId: id, by: user.sub },
      },
    });
    return { ok: true };
  }
}
