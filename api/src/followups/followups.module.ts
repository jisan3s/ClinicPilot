import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { FOLLOWUPS_QUEUE } from '../queues/queue.constants';
import { FollowUpProcessor } from './followup.processor';
import { FollowUpsService } from './followups.service';

@Module({
  imports: [BullModule.registerQueue({ name: FOLLOWUPS_QUEUE })],
  providers: [FollowUpsService, FollowUpProcessor],
  exports: [FollowUpsService],
})
export class FollowUpsModule {}