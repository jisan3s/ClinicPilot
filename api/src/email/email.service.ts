import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';
import { createTransport, type Transporter } from 'nodemailer';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly mode: string;
  private readonly from: string;
  private readonly testRecipient?: string;
  private resend?: Resend;
  private gmail?: Transporter;

  constructor(config: ConfigService) {
    this.mode = config.get<string>('EMAIL_MODE', 'log');
    if (!['log', 'resend', 'gmail'].includes(this.mode)) {
      throw new Error('EMAIL_MODE must be log, gmail or resend');
    }
    const gmailUser = config.get<string>('GMAIL_USER')?.trim();
    const gmailPassword = config
      .get<string>('GMAIL_APP_PASSWORD')
      ?.replace(/\s/g, '');
    this.from =
      this.mode === 'gmail'
        ? `Mintleaf Dental <${gmailUser ?? ''}>`
        : config.get<string>(
            'EMAIL_FROM',
            'ClinicPilot <onboarding@resend.dev>',
          );
    if (this.mode === 'gmail') {
      if (gmailUser && gmailPassword) {
        this.gmail = createTransport({
          host: 'smtp.gmail.com',
          port: 465,
          secure: true,
          auth: { user: gmailUser, pass: gmailPassword },
          connectionTimeout: 15_000,
          greetingTimeout: 15_000,
          socketTimeout: 30_000,
        });
      } else {
        this.logger.warn(
          'Gmail mode needs GMAIL_USER and GMAIL_APP_PASSWORD before email can be sent',
        );
      }
    }
    this.testRecipient = config
      .get<string>('EMAIL_TEST_RECIPIENT')
      ?.trim()
      .toLowerCase();
    const key = config.get<string>('RESEND_API_KEY');
    if (this.mode === 'resend' && key) this.resend = new Resend(key);
    if (this.mode === 'log') {
      this.logger.warn('EMAIL_MODE=log: emails are only printed to the log');
    }
  }

  async send(opts: {
    to: string;
    subject: string;
    text: string;
    messageId?: string;
    inReplyTo?: string;
    references?: string[];
    automatic?: boolean;
  }): Promise<void> {
    if (this.mode === 'log') {
      this.logger.log(
        `[EMAIL:log] to=${opts.to} | subject=${opts.subject}\n${opts.text}`,
      );
      return;
    }
    if (this.mode === 'gmail') {
      if (!this.gmail) {
        throw new BadRequestException(
          'Gmail is not configured. Add GMAIL_USER and a Google app password in GMAIL_APP_PASSWORD, then restart the API. The draft has been kept.',
        );
      }
      try {
        const result = await this.gmail.sendMail({
          from: this.from,
          to: opts.to,
          subject: opts.subject,
          text: opts.text,
          ...(opts.messageId ? { messageId: opts.messageId } : {}),
          ...(opts.inReplyTo ? { inReplyTo: opts.inReplyTo } : {}),
          ...(opts.references?.length ? { references: opts.references } : {}),
          ...(opts.automatic
            ? {
                headers: {
                  'Auto-Submitted': 'auto-replied',
                  'X-Auto-Response-Suppress': 'All',
                },
              }
            : {}),
        });
        if (!result.accepted?.length) throw new Error('No recipient accepted');
      } catch (error) {
        const code = (error as { code?: string }).code;
        if (code === 'EAUTH') {
          throw new BadRequestException(
            'Gmail sign-in failed. Check GMAIL_USER and use a Google app password, not your normal Gmail password. The draft has been kept.',
          );
        }
        if (code === 'EENVELOPE') {
          throw new BadRequestException(
            'Gmail rejected the recipient address. Check the patient email address and try again. The draft has been kept.',
          );
        }
        // Do not put SMTP responses or authentication details in API errors/events.
        throw new Error(
          'Gmail SMTP delivery failed. Check the connection or Gmail sending limits and try again.',
        );
      }
      return;
    }
    if (!this.resend) throw new Error('RESEND_API_KEY is not configured');
    const testSender = /@resend\.dev>?$/i.test(this.from.trim());
    if (
      testSender &&
      this.testRecipient &&
      opts.to.trim().toLowerCase() !== this.testRecipient
    ) {
      throw new BadRequestException(
        `This demo can only email ${this.testRecipient}. To email other recipients, verify a sending domain in Resend and update EMAIL_FROM. The draft has been kept.`,
      );
    }

    const { error } = await this.resend.emails.send({
      from: this.from,
      to: opts.to,
      subject: opts.subject,
      text: opts.text,
    });
    if (error) {
      if (error.message.includes('You can only send testing emails')) {
        throw new BadRequestException(
          'Resend only allows this test sender to email your Resend account address. Use that address for the demo, or verify a sending domain and update EMAIL_FROM. The draft has been kept.',
        );
      }
      if (error.message.includes('domain is not verified')) {
        throw new BadRequestException(
          'The sender domain is not verified in Resend. Verify it and update EMAIL_FROM, or use onboarding@resend.dev to test with your Resend account email. The draft has been kept.',
        );
      }
      throw new Error(`Resend error: ${error.message}`);
    }
  }
}
