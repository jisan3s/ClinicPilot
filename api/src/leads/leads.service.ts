import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { LeadStatus } from '@prisma/client';
import { Queue } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { LEADS_QUEUE } from '../queues/queue.constants';
import { CreateLeadDto } from './dto/create-lead.dto';
import { FollowUpsService } from '../followups/followups.service';
import { withTimeout } from '../common/with-timeout';

const ENQUEUE_TIMEOUT_MS = 3000;

@Injectable()
export class LeadsService {
  private readonly logger = new Logger(LeadsService.name);

  constructor(
    private readonly db: PrismaService,
    private readonly followUps: FollowUpsService,
    @InjectQueue(LEADS_QUEUE) private readonly leadsQueue: Queue,
  ) {}

  async create(dto: CreateLeadDto) {
    // Honeypot: pretend success, store nothing.
    if (dto.website) return { id: 'received' };

    if (!dto.email && !dto.phone) {
      throw new BadRequestException('Provide an email address or phone number');
    }

    const clinic = await this.db.clinic.findUnique({
      where: { id: dto.clinicId },
      select: { id: true },
    });
    if (!clinic) throw new NotFoundException('Clinic not found');

    const lead = await this.db.lead.create({
      data: {
        clinicId: dto.clinicId,
        name: dto.name,
        email: dto.email,
        phone: dto.phone,
        message: dto.message,
        source: 'web',
      },
    });

    await this.db.event.create({
      data: { leadId: lead.id, type: 'LEAD_CREATED' },
    });

    try {
      await withTimeout(
        this.leadsQueue.add(
          'analyze',
          { leadId: lead.id },
          {
            attempts: 3,
            backoff: { type: 'exponential', delay: 5000 },
            removeOnComplete: 1000,
          },
        ),
        ENQUEUE_TIMEOUT_MS,
      );
    } catch (err) {
      // The lead is already saved, so don't lose it. Log it and record an event.
      this.logger.error(`Failed to enqueue lead ${lead.id}`, err as Error);
      await this.db.event.create({
        data: { leadId: lead.id, type: 'ENQUEUE_FAILED' },
      });
    }

    return { id: lead.id };
  }

  async findAll(clinicId: string, status?: LeadStatus, take = 50, skip = 0) {
    return this.db.lead.findMany({
      where: { clinicId, ...(status ? { status } : {}) },
      orderBy: { createdAt: 'desc' },
      take: Math.min(take, 100),
      skip,
    });
  }

    async findOne(id: string, clinicId: string) {
    const lead = await this.db.lead.findFirst({
      where: { id, clinicId },
      include: {
        messages: { orderBy: { createdAt: 'asc' } },
        followUps: { orderBy: { runAt: 'asc' } },
        events: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!lead) throw new NotFoundException('Lead not found');
    return lead;
  }

  async updateStatus(id: string, clinicId: string, status: LeadStatus, userId: string) {
    const lead = await this.db.lead.findFirst({
      where: { id, clinicId },
      select: { id: true, status: true },
    });
    if (!lead) throw new NotFoundException('Lead not found');
    if (lead.status === status) return lead;

    const updated = await this.db.lead.update({ where: { id }, data: { status } });
    await this.db.event.create({
      data: { leadId: id, type: 'STATUS_CHANGED', meta: { from: lead.status, to: status, by: userId } },
    });
    if (status === 'BOOKED' || status === 'LOST') {
      await this.followUps.cancelPending(id, `status_${status.toLowerCase()}`);
    }
    return updated;
  }

  // Staff records that the patient replied (inbound email parsing comes later).
  async logReply(id: string, clinicId: string, body: string, userId: string) {
    const lead = await this.db.lead.findFirst({ where: { id, clinicId }, select: { id: true } });
    if (!lead) throw new NotFoundException('Lead not found');

    await this.db.message.create({
      // For incoming messages, status SENT just means "recorded".
      data: { leadId: id, direction: 'IN', body, status: 'SENT', sentAt: new Date() },
    });
    await this.db.event.create({
      data: { leadId: id, type: 'PATIENT_REPLIED', meta: { by: userId } },
    });
    const cancelled = await this.followUps.cancelPending(id, 'patient_replied');
    return { ok: true, followUpsCancelled: cancelled };
  }
}