import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { MessagesModule } from '../messages/messages.module';
import { AiModule } from '../ai/ai.module';
import { LEADS_QUEUE } from '../queues/queue.constants';
import { LeadProcessor } from './lead.processor';
import { LeadsController } from './leads.controller';
import { LeadsService } from './leads.service';
import { FollowUpsModule } from '../followups/followups.module';

@Module({
  imports: [BullModule.registerQueue({ name: LEADS_QUEUE }), AiModule, FollowUpsModule, MessagesModule],
  controllers: [LeadsController],
  providers: [LeadsService, LeadProcessor],
})
export class LeadsModule {}