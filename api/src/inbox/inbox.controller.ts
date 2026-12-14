import { Controller, Get, Param, Patch } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthUser } from '../auth/current-user.decorator';
import { InboxService } from './inbox.service';
@Controller('inbox')
export class InboxController {
  constructor(private readonly inbox: InboxService) {}
  @Get() list(@CurrentUser() user: AuthUser) {
    return this.inbox.list(user.clinicId);
  }
  @Patch(':id/dismiss') dismiss(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.inbox.dismiss(id, user.clinicId);
  }
}
