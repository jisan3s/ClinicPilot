import { IsEnum } from 'class-validator';
import { LeadStatus } from '@prisma/client';

export class UpdateStatusDto {
  @IsEnum(LeadStatus)
  status: LeadStatus;
}