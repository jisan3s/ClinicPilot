import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { LEADS_QUEUE } from '../queues/queue.constants';
import { LeadsController } from './leads.controller';
import { LeadsService } from './leads.service';

@Module({
  imports: [BullModule.registerQueue({ name: LEADS_QUEUE })],
  controllers: [LeadsController],
  providers: [LeadsService],
})
export class LeadsModule {}