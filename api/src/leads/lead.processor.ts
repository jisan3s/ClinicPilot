import { Logger } from '@nestjs/common';
import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { AiService } from '../ai/ai.service';
import { Analysis } from '../ai/analysis.schema';
import { emergencyReply, looksLikeEmergency } from '../ai/emergency';
import { LEADS_QUEUE } from '../queues/queue.constants';

@Processor(LEADS_QUEUE, { concurrency: 3 })
export class LeadProcessor extends WorkerHost {
  private readonly logger = new Logger(LeadProcessor.name);

  constructor(
    private readonly db: PrismaService,
    private readonly ai: AiService,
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
      this.logger.error(`AI failed for emergency lead ${lead.id}, using rule fallback`, err as Error);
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
      analysis = {
        ...analysis,
        intent: 'emergency',
        urgency: 'high',
        score: 100,
        reply: emergencyReply(lead.clinic.name),
      };
    }

    const isSpam = analysis.intent === 'spam';

    await this.db.$transaction(async (tx) => {
      await tx.lead.update({
        where: { id: lead.id },
        data: {
          intent: analysis.intent,
          urgency: analysis.urgency,
          score: analysis.score,
          summary: analysis.summary,
          aiCostUsd: costUsd,
          needsReview: false,
          ...(isSpam ? { status: 'LOST' as const } : {}),
        },
      });

      if (!isSpam) {
        await tx.message.create({
          data: {
            leadId: lead.id,
            direction: 'OUT',
            body: '',
            aiDraft: analysis.reply,
            status: 'DRAFT',
          },
        });
      }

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
    });
  }

  // After the final failed attempt, make the problem visible to staff.
  @OnWorkerEvent('failed')
  async onFailed(job: Job<{ leadId: string }> | undefined, err: Error) {
    if (!job) return;
    const maxAttempts = job.opts.attempts ?? 1;
    if (job.attemptsMade < maxAttempts) return;

    const leadId = job.data.leadId;
    this.logger.error(`Lead ${leadId} failed after ${job.attemptsMade} attempts: ${err.message}`);
    try {
      await this.db.lead.update({
        where: { id: leadId },
        data: { needsReview: true, summary: 'AI analysis failed. Please review manually.' },
      });
      await this.db.event.create({
        data: { leadId, type: 'AI_FAILED', meta: { error: err.message } },
      });
    } catch (e) {
      this.logger.error(`Could not record failure for lead ${leadId}`, e as Error);
    }
  }
}