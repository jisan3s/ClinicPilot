import { BadRequestException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { EmailService } from './email.service';

function setup(extra: Record<string, string> = {}) {
  const values = {
    EMAIL_MODE: 'resend',
    RESEND_API_KEY: 're_test',
    EMAIL_FROM: 'Mintleaf <onboarding@resend.dev>',
    EMAIL_TEST_RECIPIENT: 'owner@example.com',
    ...extra,
  };
  const config = {
    get: (key: string, fallback?: string) =>
      values[key as keyof typeof values] ?? fallback,
  } as unknown as ConfigService;
  const service = new EmailService(config);
  const send = jest
    .fn()
    .mockResolvedValue({ data: { id: 'test-email' }, error: null });
  (service as unknown as { resend: unknown }).resend = { emails: { send } };
  return { service, send };
}

it('blocks unsupported demo recipients before contacting Resend', async () => {
  const { service, send } = setup();
  await expect(
    service.send({
      to: 'other@example.com',
      subject: 'Test',
      text: 'Synthetic test',
    }),
  ).rejects.toBeInstanceOf(BadRequestException);
  expect(send).not.toHaveBeenCalled();
});

it('sends to the configured demo recipient without changing the address', async () => {
  const { service, send } = setup();
  await service.send({
    to: 'owner@example.com',
    subject: 'Test',
    text: 'Synthetic test',
  });
  expect(send).toHaveBeenCalledWith(
    expect.objectContaining({ to: 'owner@example.com' }),
  );
});

it('allows other recipients when using a custom sender domain', async () => {
  const { service, send } = setup({
    EMAIL_FROM: 'Mintleaf <hello@clinic.example.com>',
  });
  await service.send({
    to: 'other@example.com',
    subject: 'Test',
    text: 'Synthetic test',
  });
  expect(send).toHaveBeenCalled();
});

it('turns provider sender-domain rejection into an actionable configuration error', async () => {
  const { service, send } = setup({ EMAIL_FROM: 'owner@gmail.com' });
  send.mockResolvedValue({
    data: null,
    error: { message: 'The gmail.com domain is not verified.' },
  });
  await expect(
    service.send({
      to: 'owner@example.com',
      subject: 'Test',
      text: 'Synthetic test',
    }),
  ).rejects.toThrow('The sender domain is not verified');
});

function gmailService(extra: Record<string, string> = {}) {
  const values: Record<string, string> = {
    EMAIL_MODE: 'gmail',
    GMAIL_USER: 'owner@gmail.com',
    ...extra,
  };
  return new EmailService({
    get: (key: string, fallback?: string) => values[key] ?? fallback,
  } as unknown as ConfigService);
}

it('keeps Gmail drafts when the app password is missing', async () => {
  const service = gmailService();
  await expect(
    service.send({
      to: 'patient@example.com',
      subject: 'Test',
      text: 'Synthetic',
    }),
  ).rejects.toThrow('GMAIL_APP_PASSWORD');
});

it('Gmail sends to the actual recipient using the authenticated Gmail sender', async () => {
  const service = gmailService({
    GMAIL_APP_PASSWORD: 'test-app-password',
    EMAIL_FROM: 'Old <onboarding@resend.dev>',
    EMAIL_TEST_RECIPIENT: 'someone-else@example.com',
  });
  const sendMail = jest
    .fn()
    .mockResolvedValue({ accepted: ['patient@example.com'] });
  (service as unknown as { gmail: unknown }).gmail = { sendMail };
  await service.send({
    to: 'patient@example.com',
    subject: 'Test',
    text: 'Synthetic',
  });
  expect(sendMail).toHaveBeenCalledWith({
    from: 'Mintleaf Dental <owner@gmail.com>',
    to: 'patient@example.com',
    subject: 'Test',
    text: 'Synthetic',
  });
});

it('reports Gmail authentication errors without exposing SMTP details', async () => {
  const service = gmailService();
  const sendMail = jest
    .fn()
    .mockRejectedValue({
      code: 'EAUTH',
      message: 'Sensitive SMTP authentication response',
    });
  (service as unknown as { gmail: unknown }).gmail = { sendMail };
  await expect(
    service.send({
      to: 'patient@example.com',
      subject: 'Test',
      text: 'Synthetic',
    }),
  ).rejects.toThrow('use a Google app password');
});

it('does not report Gmail success when the recipient was not accepted', async () => {
  const service = gmailService();
  const sendMail = jest.fn().mockResolvedValue({ accepted: [] });
  (service as unknown as { gmail: unknown }).gmail = { sendMail };
  await expect(
    service.send({
      to: 'patient@example.com',
      subject: 'Test',
      text: 'Synthetic',
    }),
  ).rejects.toThrow('Gmail SMTP delivery failed');
});

it('rejects unknown email modes instead of silently logging a real-send request', () => {
  expect(() => gmailService({ EMAIL_MODE: 'gmial' })).toThrow(
    'EMAIL_MODE must be',
  );
});
