import { Processor, WorkerHost } from '@nestjs/bullmq';
import { INBOX_QUEUE } from '../queues/queue.constants';
import { GmailInboxService } from './gmail-inbox.service';
@Processor(INBOX_QUEUE, { concurrency: 1 })
export class InboxProcessor extends WorkerHost {
  constructor(private readonly gmail: GmailInboxService) {
    super();
  }
  async process(): Promise<void> {
    await this.gmail.sync();
  }
}
