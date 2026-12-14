import { InboxModule } from './inbox/inbox.module';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { BullModule } from '@nestjs/bullmq';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller';
import { PrismaModule } from './prisma/prisma.module';
import { LeadsModule } from './leads/leads.module';
import { FOLLOWUPS_QUEUE, LEADS_QUEUE } from './queues/queue.constants';
import { AuthModule } from './auth/auth.module';
import { EmailModule } from './email/email.module';
import { FollowUpsModule } from './followups/followups.module';
import { MessagesModule } from './messages/messages.module';
import { MetricsModule } from './metrics/metrics.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 60 }]),
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: {
          host: config.get<string>('REDIS_HOST', 'localhost'),
          port: Number(config.get('REDIS_PORT', 6379)),
        },
      }),
    }),
    BullModule.registerQueue({ name: LEADS_QUEUE }, { name: FOLLOWUPS_QUEUE }),
    PrismaModule,
    LeadsModule,
    AuthModule,
    EmailModule,
    FollowUpsModule,
    MessagesModule,
    MetricsModule,
    InboxModule,
  ],
  controllers: [AppController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}