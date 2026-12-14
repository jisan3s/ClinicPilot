import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, InboxItem } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AiService } from '../ai/ai.service';
import { applySafetyRules } from '../ai/safety';
import { decideReply } from '../ai/reply-policy';
import { MessagesService } from '../messages/messages.service';
import { IncomingMail } from './inbox-mail';
import type { Analysis } from '../ai/analysis.schema';

export interface MailReceipt {
  account: string;
  clinicId: string;
  uidValidity: string;
  uid: bigint;
}

@Injectable()
export class InboxService {
  constructor(
    private readonly db: PrismaService,
    private readonly ai: AiService,
    private readonly messages: MessagesService,
    private readonly config: ConfigService,
  ) {}

  async ingest(mail: IncomingMail, receipt: MailReceipt) {
    if (mail.sender === receipt.account || mail.automatic)
      return { ignored: true };
    const existing = await this.db.inboxItem.findFirst({
      where: {
        account: receipt.account,
        OR: [
          { uidValidity: receipt.uidValidity, uid: receipt.uid },
          ...(mail.messageId ? [{ emailMessageId: mail.messageId }] : []),
        ],
      },
    });
    if (existing) {
      await this.processPending(existing);
      return { duplicate: true };
    }
    const parents = mail.references.length
      ? await this.db.message.findMany({
          where: {
            emailMessageId: { in: mail.references },
            status: 'SENT',
            lead: { clinicId: receipt.clinicId },
          },
          include: { lead: true },
        })
      : [];
    const leadIds = new Set(parents.map((p) => p.leadId));
    const lead = leadIds.size === 1 ? parents[0].lead : null;
    let quarantine: string | null = null;
    if (!lead)
      quarantine =
        leadIds.size > 1
          ? 'References point to more than one lead. Review in Gmail.'
          : 'No tracked conversation matches this reply. Review in Gmail.';
    else if (!mail.sender || mail.sender !== lead.email?.trim().toLowerCase())
      quarantine =
        'The sender does not match the patient on the tracked conversation.';
    else if (!mail.recipients.includes(receipt.account))
      quarantine =
        'The message is not addressed to the configured clinic mailbox.';
    else if (!mail.authenticated)
      quarantine =
        'Gmail did not provide a passing DMARC result. Verify the sender in Gmail.';
    else if (!mail.messageId) quarantine = 'The reply has no valid Message-ID.';
    const contextReason =
      lead &&
      (lead.needsReview ||
        lead.urgency === 'high' ||
        lead.intent === 'emergency' ||
        ['BOOKED', 'LOST'].includes(lead.status))
        ? 'This conversation already needs staff attention or is closed. Review the full context before replying.'
        : null;
    const reason =
      quarantine ??
      (mail.hasAttachments
        ? 'This reply includes attachments. Review them in Gmail before replying.'
        : mail.sensitiveContext
          ? 'This email or its quoted history includes sensitive or medical content. Staff review is required.'
          : mail.suppressAuto
            ? 'The sender requested no automatic replies.'
            : !mail.text
              ? 'No readable new reply text was found. Review the message in Gmail.'
              : contextReason);
    let item: InboxItem;
    try {
      item = await this.db.$transaction(async (tx) => {
        const incomingId = quarantine ? null : randomUUID();
        const created = await tx.inboxItem.create({
          data: {
            ...receipt,
            emailMessageId: mail.messageId,
            sender: mail.sender,
            subject: mail.subject,
            body: mail.text,
            reason,
            status: quarantine ? 'REVIEW' : 'MATCHED',
            leadId: quarantine ? null : lead!.id,
            incomingMessageId: incomingId,
            processedAt: quarantine ? new Date() : null,
          },
        });
        if (!quarantine && lead && incomingId) {
          await tx.message.create({
            data: {
              id: incomingId,
              leadId: lead.id,
              direction: 'IN',
              status: 'SENT',
              body: mail.text || '(Reply requires review in Gmail)',
              emailMessageId: mail.messageId,
              emailSubject: mail.subject,
              inReplyToEmailId: mail.references.at(-1) ?? null,
              sentAt: new Date(),
            },
          });
          // Cancel pending reminders in the same transaction as the inbound message.
          // Any remaining queued reminder rechecks this status before creating a draft.
          const cancelled = await tx.followUp.updateMany({
            where: { leadId: lead.id, status: 'PENDING' },
            data: { status: 'SKIPPED' },
          });
          const superseded = await tx.message.updateMany({
            where: { leadId: lead.id, direction: 'OUT', status: 'DRAFT' },
            data: {
              status: 'REJECTED',
              reviewReason: 'Superseded by a newer patient reply.',
            },
          });
          await tx.lead.update({
            where: { id: lead.id },
            data: { needsReview: true },
          });
          await tx.event.create({
            data: {
              leadId: lead.id,
              type: 'PATIENT_EMAIL_RECEIVED',
              meta: {
                messageId: incomingId,
                cancelledFollowUps: cancelled.count,
                supersededDrafts: superseded.count,
              },
            },
          });
        }
        return created;
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      )
        return { duplicate: true };
      throw error;
    }
    await this.processPending(item);
    return { matched: !quarantine, review: !!quarantine };
  }

  async processPending(item: InboxItem) {
    if (
      item.status !== 'MATCHED' ||
      item.processedAt ||
      !item.leadId ||
      !item.incomingMessageId
    )
      return;
    const lead = await this.db.lead.findUnique({
      where: { id: item.leadId },
      include: { clinic: { include: { knowledge: true } } },
    });
    if (!lead || lead.clinicId !== item.clinicId) return;
    const latest = await this.db.message.findFirst({
      where: { leadId: lead.id, direction: 'IN' },
      orderBy: { createdAt: 'desc' },
    });
    if (latest?.id !== item.incomingMessageId) {
      await this.db.inboxItem.update({
        where: { id: item.id },
        data: {
          processedAt: new Date(),
          reason:
            'Superseded by a newer reply; staff can review the conversation.',
        },
      });
      return;
    }
    let analysis: Analysis;
    let failureReason: string | null = null;
    try {
      const out = await this.ai.analyze({
        clinicName: lead.clinic.name,
        tone: lead.clinic.tone,
        patientName: lead.name,
        message: item.body,
        knowledge: lead.clinic.knowledge,
      });
      analysis = out.analysis;
    } catch {
      failureReason =
        'AI analysis was unavailable. Review this reply manually.';
      analysis = {
        intent: 'info',
        urgency: 'low',
        score: 0,
        summary: 'Patient replied by email. Staff review is required.',
        reply:
          'Thank you for your reply. Our team will review your message and get back to you.',
      };
    }
    analysis = applySafetyRules(analysis, item.body, lead.clinic.name);
    const decision = decideReply(
      analysis,
      item.body,
      lead.clinic.name,
      lead.clinic.knowledge,
    );
    const recentAutomaticReplies = await this.db.event.count({
      where: {
        leadId: lead.id,
        type: 'MESSAGE_AUTO_SENT',
        createdAt: { gte: new Date(Date.now() - 60 * 60_000) },
      },
    });
    const rateReason =
      recentAutomaticReplies >= 3
        ? 'Several automatic replies have already been sent in this conversation. Staff review is required.'
        : null;
    const automatic =
      !rateReason &&
      !item.reason &&
      !failureReason &&
      decision.automatic &&
      this.config.get('AUTO_REPLY_ENABLED') === 'true';
    const reason =
      item.reason ??
      rateReason ??
      failureReason ??
      (decision.automatic && !automatic
        ? 'Automatic replies are disabled.'
        : decision.reason);
    let draftId: string | null = null;
    try {
      draftId = await this.db.$transaction(async (tx) => {
        const claim = await tx.inboxItem.updateMany({
          where: { id: item.id, processedAt: null },
          data: { processedAt: new Date() },
        });
        if (!claim.count) return null;
        const latestNow = await tx.message.findFirst({
          where: { leadId: lead.id, direction: 'IN' },
          orderBy: { createdAt: 'desc' },
          select: { id: true },
        });
        if (latestNow?.id !== item.incomingMessageId) return null;
        const draft = await tx.message.create({
          data: {
            leadId: lead.id,
            direction: 'OUT',
            status: 'DRAFT',
            replyToId: item.incomingMessageId,
            emailSubject: item.subject.startsWith('Re:')
              ? item.subject
              : `Re: ${item.subject}`,
            aiDraft: automatic ? decision.reply! : analysis.reply,
            autoSendEligible: automatic,
            reviewReason: automatic ? null : reason,
          },
        });
        await tx.lead.update({
          where: { id: lead.id },
          data: {
            needsReview: true,
            intent: lead.intent === 'emergency' ? 'emergency' : analysis.intent,
            urgency:
              lead.urgency === 'high' || lead.intent === 'emergency'
                ? 'high'
                : analysis.urgency,
            summary: analysis.summary,
          },
        });
        await tx.event.create({
          data: {
            leadId: lead.id,
            type: automatic ? 'AUTO_REPLY_PLANNED' : 'REPLY_REVIEW_REQUIRED',
            meta: {
              reason: automatic ? decision.reason : reason,
              messageId: draft.id,
            },
          },
        });
        return draft.id;
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      )
        return;
      throw error;
    }
    if (automatic && draftId) {
      try {
        await this.messages.sendAutomatic(draftId, lead.clinicId);
      } catch {
        await this.db.event.create({
          data: {
            leadId: lead.id,
            type: 'AUTO_REPLY_FAILED',
            meta: {
              messageId: draftId,
              reason:
                'Automatic delivery could not be completed. Review the draft and email history before retrying.',
            },
          },
        });
      }
    }
  }

  async list(clinicId: string) {
    const mailbox = await this.db.gmailMailbox.findFirst({
      where: { clinicId },
      select: { account: true, lastSyncAt: true, lastError: true },
    });
    const items = await this.db.inboxItem.findMany({
      where: { clinicId, status: 'REVIEW' },
      select: {
        id: true,
        sender: true,
        subject: true,
        body: true,
        reason: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return {
      enabled:
        this.config.get('GMAIL_INBOX_ENABLED') === 'true' &&
        this.config.get('GMAIL_CLINIC_ID') === clinicId,
      mailbox,
      items,
    };
  }

  async dismiss(id: string, clinicId: string) {
    const result = await this.db.inboxItem.updateMany({
      where: { id, clinicId, status: 'REVIEW' },
      data: { status: 'DISMISSED' },
    });
    if (!result.count) throw new NotFoundException('Inbox item not found');
    return { ok: true };
  }
}
