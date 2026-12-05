import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly mode: string;
  private readonly from: string;
  private resend?: Resend;

  constructor(config: ConfigService) {
    this.mode = config.get<string>('EMAIL_MODE', 'log');
    this.from = config.get<string>('EMAIL_FROM', 'ClinicPilot <onboarding@resend.dev>');
    const key = config.get<string>('RESEND_API_KEY');
    if (this.mode === 'resend' && key) this.resend = new Resend(key);
    if (this.mode !== 'resend') {
      this.logger.warn('EMAIL_MODE is not "resend": emails are only printed to the log');
    }
  }

  async send(opts: { to: string; subject: string; text: string }): Promise<void> {
    if (this.mode !== 'resend') {
      this.logger.log(`[EMAIL:log] to=${opts.to} | subject=${opts.subject}\n${opts.text}`);
      return;
    }
    if (!this.resend) throw new Error('RESEND_API_KEY is not configured');

    const { error } = await this.resend.emails.send({
      from: this.from,
      to: opts.to,
      subject: opts.subject,
      text: opts.text,
    });
    if (error) throw new Error(`Resend error: ${error.message}`);
  }
}