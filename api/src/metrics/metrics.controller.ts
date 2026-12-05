import { Controller, Get, ParseIntPipe, Query } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthUser } from '../auth/current-user.decorator';
import { MetricsService } from './metrics.service';

@Controller('metrics')
export class MetricsController {
  constructor(private readonly metrics: MetricsService) {}

  @Get()
  get(
    @CurrentUser() user: AuthUser,
    @Query('days', new ParseIntPipe({ optional: true })) days?: number,
  ) {
    const d = Math.min(Math.max(days ?? 30, 1), 365);
    return this.metrics.get(user.clinicId, d);
  }
}