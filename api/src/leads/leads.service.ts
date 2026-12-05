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

@Injectable()
export class LeadsService {
  private readonly logger = new Logger(LeadsService.name);

  constructor(
    private readonly db: PrismaService,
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
      await this.leadsQueue.add(
        'analyze',
        { leadId: lead.id },
        {
          attempts: 3,
          backoff: { type: 'exponential', delay: 5000 },
          removeOnComplete: 1000,
        },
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

  async findOne(id: string) {
    const lead = await this.db.lead.findUnique({
      where: { id },
      include: {
        messages: { orderBy: { createdAt: 'asc' } },
        followUps: { orderBy: { runAt: 'asc' } },
        events: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!lead) throw new NotFoundException('Lead not found');
    return lead;
  }
}