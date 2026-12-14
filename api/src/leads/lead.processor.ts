import { ConfigService } from '@nestjs/config';
import { MessagesService } from '../messages/messages.service';
import { decideReply } from '../ai/reply-policy';
import { Logger } from '@nestjs/common';
import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { AiService } from '../ai/ai.service';
import { Analysis } from '../ai/analysis.schema';
import { looksLikeEmergency } from '../ai/emergency';
import { applySafetyRules } from '../ai/safety';
import { LEADS_QUEUE } from '../queues/queue.constants';

@Processor(LEADS_QUEUE, { concurrency: 3 })
export class LeadProcessor extends WorkerHost {
  private readonly logger = new Logger(LeadProcessor.name);

  constructor(
    private readonly db: PrismaService,
    private readonly ai: AiService,
    private readonly messages: MessagesService,
    private readonly config: ConfigService,
  ) {
    super();
  }

  async process(job: Job<{ leadId: string }>): Promise<void> {
    const lead = await this.db.lead.findUnique({
      where: { id: job.data.leadId },
      include: { clinic: true },
    });
    if (!lead) {
      this.logger.warn(`Lead ${job.data.leadId} not found, skipping`);
      return;
    }
    // Idempotent: if a retry or duplicate job arrives, don't create a second draft.
    if (lead.score !== null) return;

    const emergencyHit = looksLikeEmergency(lead.message);
    const knowledge = await this.db.knowledgeItem.findMany({
      where: { clinicId: lead.clinicId },
    });

    let analysis: Analysis;
    let costUsd: number | null = null;
    let model = 'none';

    try {
      const out = await this.ai.analyze({
        clinicName: lead.clinic.name,
        tone: lead.clinic.tone,
        patientName: lead.name,
        message: lead.message,
        knowledge,
      });
      analysis = out.analysis;
      costUsd = out.costUsd;
      model = out.model;
    } catch (err) {
      // For a possible emergency, never wait on a retry: use the rule-based result.
      if (!emergencyHit) throw err;
      this.logger.error(
        `AI failed for emergency lead ${lead.id}, using rule fallback`,
        err as Error,
      );
      analysis = {
        intent: 'emergency',
        urgency: 'high',
        score: 100,
        summary: 'Possible emergency flagged by keyword rule (AI unavailable).',
        reply: '',
      };
    }

    // Deterministic override: the rule and the model agree on "urgent" or we treat it as urgent.
    if (emergencyHit || analysis.intent === 'emergency') {
      analysis = applySafetyRules(analysis, lead.message, lead.clinic.name);
    }

    const isSpam = analysis.intent === 'spam';
    const decision = decideReply(
      analysis,
      lead.message,
      lead.clinic.name,
      knowledge,
    );
    const automatic =
      !isSpam &&
      decision.automatic &&
      !!lead.email &&
      this.config.get('AUTO_REPLY_ENABLED') === 'true';
    const reviewReason = !lead.email
      ? 'No email address is available. Contact the patient manually.'
      : decision.automatic && !automatic
        ? 'Automatic replies are disabled. Staff approval is required.'
        : decision.reason;
    const reply = automatic ? decision.reply! : analysis.reply;

    const draft = await this.db.$transaction(async (tx) => {
      // Claim analysis inside the transaction: duplicate queue jobs cannot each
      // create an automatically sent reply.
      const claimed = await tx.lead.updateMany({
        where: { id: lead.id, score: null },
        data: { score: analysis.score },
      });
      if (claimed.count === 0) return null;
      await tx.lead.update({
        where: { id: lead.id },
        data: {
          intent: analysis.intent,
          urgency: analysis.urgency,
          score: analysis.score,
          summary: analysis.summary,
          aiCostUsd: costUsd,
          needsReview: !isSpam,
          ...(isSpam ? { status: 'LOST' as const } : {}),
        },
      });

      let draft = null;
      if (!isSpam) {
        draft = await tx.message.create({
          data: {
            leadId: lead.id,
            direction: 'OUT',
            body: '',
            aiDraft: reply,
            autoSendEligible: automatic,
            reviewReason: automatic ? null : reviewReason,
            status: 'DRAFT',
          },
        });
      }

      if (!isSpam)
        await tx.event.create({
          data: {
            leadId: lead.id,
            type: automatic ? 'AUTO_REPLY_PLANNED' : 'REPLY_REVIEW_REQUIRED',
            meta: {
              reason: automatic ? decision.reason : reviewReason,
              messageId: draft!.id,
            },
          },
        });

      await tx.event.create({
        data: {
          leadId: lead.id,
          type: isSpam ? 'AI_MARKED_SPAM' : 'AI_ANALYZED',
          meta: {
            intent: analysis.intent,
            urgency: analysis.urgency,
            score: analysis.score,
            costUsd,
            model,
            emergencyRule: emergencyHit,
          },
        },
      });
      return draft;
    });

    if (automatic && draft) {
      try {
        await this.messages.sendAutomatic(draft.id, lead.clinicId);
      } catch {
        // Do not blindly retry an external send. Leave the saved message for
        // staff to inspect, including any provider failure event.
        await this.db.lead.update({
          where: { id: lead.id },
          data: { needsReview: true },
        });
        await this.db.event.create({
          data: {
            leadId: lead.id,
            type: 'AUTO_REPLY_FAILED',
            meta: {
              messageId: draft.id,
              reason:
                'Automatic delivery could not be completed. Review the saved reply and delivery history before retrying.',
            },
          },
        });
        this.logger.warn(`Automatic reply requires review for lead ${lead.id}`);
      }
    }
  }

  // After the final failed attempt, make the problem visible to staff.
  @OnWorkerEvent('failed')
  async onFailed(job: Job<{ leadId: string }> | undefined, err: Error) {
    if (!job) return;
    const maxAttempts = job.opts.attempts ?? 1;
    if (job.attemptsMade < maxAttempts) return;

    const leadId = job.data.leadId;
    this.logger.error(
      `Lead ${leadId} failed after ${job.attemptsMade} attempts: ${err.message}`,
    );
    try {
      await this.db.lead.update({
        where: { id: leadId },
        data: {
          needsReview: true,
          summary: 'AI analysis failed. Please review manually.',
        },
      });
      await this.db.event.create({
        data: { leadId, type: 'AI_FAILED', meta: { error: err.message } },
      });
    } catch (e) {
      this.logger.error(
        `Could not record failure for lead ${leadId}`,
        e as Error,
      );
    }
  }
}
