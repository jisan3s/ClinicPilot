import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';

const clean = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  const v = value.trim();
  return v === '' ? undefined : v;
};

export class CreateLeadDto {
  @IsString()
  clinicId: string;

  @Transform(clean)
  @IsString()
  @Length(2, 80)
  name: string;

  @Transform(clean)
  @IsOptional()
  @IsEmail()
  @MaxLength(120)
  email?: string;

  @Transform(clean)
  @IsOptional()
  @Matches(/^[+\d][\d\s\-()]{5,19}$/, { message: 'phone is not valid' })
  phone?: string;

  @Transform(clean)
  @IsString()
  @Length(5, 1000)
  message: string;

  // Honeypot: real people never see or fill this field. Bots often do.
  @IsOptional()
  @IsString()
  @MaxLength(200)
  website?: string;
}