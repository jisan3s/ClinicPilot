import {
  Body,
  Controller,
  Get,
  Param,
  ParseEnumPipe,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { LeadStatus } from '@prisma/client';
import { CreateLeadDto } from './dto/create-lead.dto';
import { LeadsService } from './leads.service';

@Controller('leads')
export class LeadsController {
  constructor(private readonly leads: LeadsService) {}

  // Public: the enquiry form posts here. Strict limit: 5 per minute per IP.
  @Post()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  create(@Body() dto: CreateLeadDto) {
    return this.leads.create(dto);
  }

  // TEMPORARY: unprotected until we add login in Phase 5.
  @Get()
  findAll(
    @Query('clinicId') clinicId: string,
    @Query('status', new ParseEnumPipe(LeadStatus, { optional: true }))
    status?: LeadStatus,
    @Query('take', new ParseIntPipe({ optional: true })) take?: number,
    @Query('skip', new ParseIntPipe({ optional: true })) skip?: number,
  ) {
    return this.leads.findAll(clinicId, status, take, skip);
  }

  // TEMPORARY: unprotected until Phase 5.
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.leads.findOne(id);
  }
}