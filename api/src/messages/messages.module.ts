import { Module } from '@nestjs/common';
import { EmailModule } from '../email/email.module';
import { FollowUpsModule } from '../followups/followups.module';
import { MessagesController } from './messages.controller';
import { MessagesService } from './messages.service';

@Module({
  imports: [EmailModule, FollowUpsModule],
  controllers: [MessagesController],
  providers: [MessagesService],
  exports: [MessagesService],
})
export class MessagesModule {}