import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { AiModule } from '../ai/ai.module';
import { LEADS_QUEUE } from '../queues/queue.constants';
import { LeadProcessor } from './lead.processor';
import { LeadsController } from './leads.controller';
import { LeadsService } from './leads.service';

@Module({
  imports: [BullModule.registerQueue({ name: LEADS_QUEUE }), AiModule],
  controllers: [LeadsController],
  providers: [LeadsService, LeadProcessor],
})
export class LeadsModule {}