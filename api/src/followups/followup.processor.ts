import { Logger } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { FOLLOWUPS_QUEUE } from '../queues/queue.constants';

function followUpText(step: number, patientName: string, clinicName: string): string {
  const first = patientName.split(' ')[0];
  switch (step) {
    case 1:
      return `Hi ${first}, this is ${clinicName} following up on your recent enquiry. We'd be happy to help. What day and time would suit you best for a visit?`;
    case 2:
      return `Hi ${first}, just checking in from ${clinicName}. If you still need an appointment, reply with a day and time that suits you and we'll confirm it.`;
    default:
      return `Hi ${first}, this is our last note from ${clinicName} about your enquiry. If you'd still like to book, just reply and we'll be glad to help. Otherwise, we wish you well.`;
  }
}

@Processor(FOLLOWUPS_QUEUE)
export class FollowUpProcessor extends WorkerHost {
  private readonly logger = new Logger(FollowUpProcessor.name);

  constructor(private readonly db: PrismaService) {
    super();
  }

  async process(job: Job<{ followUpId: string }>): Promise<void> {
    const followUp = await this.db.followUp.findUnique({
      where: { id: job.data.followUpId },
      include: { lead: { include: { clinic: true } } },
    });
    if (!followUp || followUp.status !== 'PENDING') return;
    const lead = followUp.lead;

    // Skip if the lead is closed or the patient replied after our last sent message.
    const lastSent = await this.db.message.findFirst({
      where: { leadId: lead.id, direction: 'OUT', status: 'SENT' },
      orderBy: { sentAt: 'desc' },
    });
    const replied = lastSent?.sentAt
      ? (await this.db.message.count({
          where: { leadId: lead.id, direction: 'IN', createdAt: { gt: lastSent.sentAt } },
        })) > 0
      : false;
    const closed = lead.status === 'BOOKED' || lead.status === 'LOST';

    if (closed || replied) {
      await this.db.$transaction([
        this.db.followUp.update({ where: { id: followUp.id }, data: { status: 'SKIPPED' } }),
        this.db.event.create({
          data: {
            leadId: lead.id,
            type: 'FOLLOWUP_SKIPPED',
            meta: { step: followUp.step, reason: closed ? 'lead_closed' : 'patient_replied' },
          },
        }),
      ]);
      return;
    }

    // "SENT" here means "processed": the draft now waits for staff approval.
    await this.db.$transaction(async (tx) => {
      const claimed = await tx.followUp.updateMany({
        where: { id: followUp.id, status: 'PENDING' },
        data: { status: 'SENT' },
      });
      if (claimed.count === 0) return; // another run already handled it

      await tx.message.create({
        data: {
          leadId: lead.id,
          direction: 'OUT',
          body: '',
          aiDraft: followUpText(followUp.step, lead.name, lead.clinic.name),
          status: 'DRAFT',
        },
      });
      await tx.event.create({
        data: { leadId: lead.id, type: 'FOLLOWUP_DRAFTED', meta: { step: followUp.step } },
      });
    });
  }
}