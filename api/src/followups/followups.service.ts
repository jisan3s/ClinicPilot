import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { FOLLOWUPS_QUEUE } from '../queues/queue.constants';

const DEFAULT_DELAYS_MINUTES = [1440, 4320, 10080]; // 1, 3 and 7 days

@Injectable()
export class FollowUpsService {
  private readonly logger = new Logger(FollowUpsService.name);

  constructor(
    private readonly db: PrismaService,
    private readonly config: ConfigService,
    @InjectQueue(FOLLOWUPS_QUEUE) private readonly queue: Queue,
  ) {}

  private delaysMinutes(): number[] {
    const raw = this.config.get<string>('FOLLOWUP_DELAYS_MINUTES');
    const parsed = raw
      ?.split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0);
    return parsed?.length ? parsed : DEFAULT_DELAYS_MINUTES;
  }

  async schedule(leadId: string): Promise<void> {
    const now = Date.now();
    for (const [i, minutes] of this.delaysMinutes().entries()) {
      const delay = minutes * 60_000;
      const followUp = await this.db.followUp.create({
        data: { leadId, step: i + 1, runAt: new Date(now + delay) },
      });
      await this.queue.add(
        'draft',
        { followUpId: followUp.id },
        {
          jobId: `followup-${followUp.id}`,
          delay,
          attempts: 3,
          backoff: { type: 'exponential', delay: 5000 },
          removeOnComplete: 1000,
        },
      );
    }
    await this.db.event.create({ data: { leadId, type: 'FOLLOWUPS_SCHEDULED' } });
  }

  async cancelPending(leadId: string, reason: string): Promise<number> {
    const pending = await this.db.followUp.findMany({
      where: { leadId, status: 'PENDING' },
      select: { id: true },
    });
    if (pending.length === 0) return 0;

    await this.db.followUp.updateMany({
      where: { leadId, status: 'PENDING' },
      data: { status: 'SKIPPED' },
    });
    for (const p of pending) {
      try {
        const job = await this.queue.getJob(`followup-${p.id}`);
        await job?.remove();
      } catch (err) {
        // The processor also re-checks status, so a leftover job is harmless.
        this.logger.warn(`Could not remove job for follow-up ${p.id}: ${(err as Error).message}`);
      }
    }
    await this.db.event.create({
      data: { leadId, type: 'FOLLOWUPS_CANCELLED', meta: { reason, count: pending.length } },
    });
    return pending.length;
  }
}