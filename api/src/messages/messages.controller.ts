import { Body, Controller, Get, Param, ParseEnumPipe, Patch, Post, Query } from '@nestjs/common';
import { MessageStatus } from '@prisma/client';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthUser } from '../auth/current-user.decorator';
import { EditMessageDto } from './dto/edit-message.dto';
import { MessagesService } from './messages.service';

@Controller('messages')
export class MessagesController {
  constructor(private readonly messages: MessagesService) {}

  @Get()
  list(
    @CurrentUser() user: AuthUser,
    @Query('status', new ParseEnumPipe(MessageStatus, { optional: true }))
    status?: MessageStatus,
  ) {
    return this.messages.list(user.clinicId, status);
  }

  @Patch(':id')
  edit(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: EditMessageDto) {
    return this.messages.edit(id, user.clinicId, dto.body);
  }

  @Post(':id/approve')
  approve(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.messages.approve(id, user);
  }

  @Post(':id/reject')
  reject(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.messages.reject(id, user);
  }
}