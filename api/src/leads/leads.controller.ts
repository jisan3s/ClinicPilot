import {
  Body,
  Controller,
  Get,
  Param,
  ParseEnumPipe,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { LeadStatus } from '@prisma/client';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthUser } from '../auth/current-user.decorator';
import { Public } from '../auth/public.decorator';
import { CreateLeadDto } from './dto/create-lead.dto';
import { LogReplyDto } from './dto/log-reply.dto';
import { UpdateStatusDto } from './dto/update-status.dto';
import { LeadsService } from './leads.service';

@Controller('leads')
export class LeadsController {
  constructor(private readonly leads: LeadsService) {}

  // Public: the enquiry form posts here. Strict limit: 5 per minute per IP.
  @Public()
  @Post()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  create(@Body() dto: CreateLeadDto) {
    return this.leads.create(dto);
  }

  @Get()
  findAll(
    @CurrentUser() user: AuthUser,
    @Query('status', new ParseEnumPipe(LeadStatus, { optional: true })) status?: LeadStatus,
    @Query('take', new ParseIntPipe({ optional: true })) take?: number,
    @Query('skip', new ParseIntPipe({ optional: true })) skip?: number,
  ) {
    return this.leads.findAll(user.clinicId, status, take, skip);
  }

  @Get(':id')
  findOne(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.leads.findOne(id, user.clinicId);
  }

  @Patch(':id/status')
  updateStatus(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateStatusDto) {
    return this.leads.updateStatus(id, user.clinicId, dto.status, user.sub);
  }

  @Post(':id/reply')
  logReply(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: LogReplyDto) {
    return this.leads.logReply(id, user.clinicId, dto.body, user.sub);
  }
}