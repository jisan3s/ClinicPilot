import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { AiModule } from '../ai/ai.module';
import { MessagesModule } from '../messages/messages.module';
import { INBOX_QUEUE } from '../queues/queue.constants';
import { InboxService } from './inbox.service';
import { GmailInboxService } from './gmail-inbox.service';
import { InboxProcessor } from './inbox.processor';
import { InboxController } from './inbox.controller';
@Module({
  imports: [
    BullModule.registerQueue({ name: INBOX_QUEUE }),
    AiModule,
    MessagesModule,
  ],
  providers: [InboxService, GmailInboxService, InboxProcessor],
  controllers: [InboxController],
})
export class InboxModule {}
