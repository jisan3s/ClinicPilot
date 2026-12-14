import { containsSensitiveContent } from '../ai/reply-policy';
import { simpleParser } from 'mailparser';

export interface IncomingMail {
  messageId: string | null;
  references: string[];
  sender: string;
  recipients: string[];
  subject: string;
  text: string;
  authenticated: boolean;
  automatic: boolean;
  hasAttachments: boolean;
  suppressAuto: boolean;
  sensitiveContext: boolean;
}

export function messageIds(value: string | string[] | undefined): string[] {
  return [
    ...new Set(
      (Array.isArray(value) ? value.join(' ') : (value ?? '')).match(
        /<[^<>\s]+@[^<>\s]+>/g,
      ) ?? [],
    ),
  ].slice(-30);
}

export function newReplyText(text: string): string {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const result: string[] = [];
  for (const line of lines) {
    if (
      /^\s*>/.test(line) ||
      /^On .{1,300}wrote:\s*$/i.test(line) ||
      /^-{2,}\s*(?:Original Message|Forwarded message)/i.test(line) ||
      /^_{5,}$/.test(line) ||
      /^-- $/.test(line)
    )
      break;
    result.push(line);
  }
  return result.join('\n').trim();
}

export async function parseIncoming(
  source: Buffer | string,
): Promise<IncomingMail> {
  const mail = await simpleParser(source, {
    skipTextToHtml: true,
    skipImageLinks: true,
  });
  const senders = mail.from?.value ?? [];
  const values = (value: typeof mail.to) =>
    (Array.isArray(value) ? value : value ? [value] : []).flatMap((v) =>
      v.value
        .map((a) => a.address?.toLowerCase())
        .filter((a): a is string => !!a),
    );
  const header = (name: string) =>
    mail.headerLines
      .find((h) => h.key === name)
      ?.line.replace(/^[^:]+:\s*/, '')
      .replace(/\r?\n\s+/g, ' ') ?? '';
  // Gmail prepends its own Authentication-Results. Use the first such header,
  // not a matching authentication result buried in forwarded/quoted mail.
  const authentication =
    mail.headerLines
      .find((h) => h.key === 'authentication-results')
      ?.line.replace(/\r?\n\s+/g, ' ') ?? '';
  const autoSubmitted = header('auto-submitted').trim().toLowerCase();
  const sender =
    senders.length === 1 ? (senders[0].address?.toLowerCase() ?? '') : '';
  return {
    messageId: messageIds(mail.messageId)[0] ?? null,
    references: messageIds([
      mail.inReplyTo ?? '',
      ...(Array.isArray(mail.references)
        ? mail.references
        : [mail.references ?? '']),
    ]),
    sender,
    recipients: [...values(mail.to), ...values(mail.cc)],
    subject: (mail.subject ?? '').slice(0, 500),
    text: newReplyText(mail.text ?? '').slice(0, 10_000),
    authenticated:
      /authentication-results:\s*mx\.google\.com\s*;/i.test(authentication) &&
      /\bdmarc=pass\b/i.test(authentication),
    automatic:
      (!!autoSubmitted && autoSubmitted !== 'no') ||
      /\b(?:bulk|list|junk)\b/i.test(header('precedence')) ||
      !!header('list-id') ||
      /multipart\/report/i.test(header('content-type')) ||
      /^(?:mailer-daemon|postmaster|no-?reply)@/i.test(sender),
    hasAttachments:
      mail.attachments.length > 0 || (mail.text?.length ?? 0) > 10_000,
    sensitiveContext: containsSensitiveContent(mail.text ?? ''),
    suppressAuto: !!header('x-auto-response-suppress'),
  };
}
