import { parseIncoming, newReplyText, messageIds } from './inbox-mail';

const raw = (extra = '', body = 'What are your opening hours?') =>
  `Authentication-Results: mx.google.com; dmarc=pass header.from=example.com\r\nFrom: Patient <patient@example.com>\r\nTo: clinic@gmail.com\r\nMessage-ID: <reply@example.com>\r\nIn-Reply-To: <clinicpilot.m1@clinicpilot.local>\r\nReferences: <clinicpilot.m0@clinicpilot.local> <clinicpilot.m1@clinicpilot.local>\r\nSubject: Re: your enquiry to Mintleaf\r\n${extra}\r\n${body}`;

it('parses reply headers and the new message without quoted history', async () => {
  const mail = await parseIncoming(
    raw(
      '',
      'What are your opening hours?\n\nOn Monday, Clinic wrote:\nOld sensitive history',
    ),
  );
  expect(mail.text).toBe('What are your opening hours?');
  expect(mail.sender).toBe('patient@example.com');
  expect(mail.authenticated).toBe(true);
  expect(mail.references).toContain('<clinicpilot.m1@clinicpilot.local>');
});
it.each([
  'Auto-Submitted: auto-replied\r\n',
  'Precedence: bulk\r\n',
  'Content-Type: multipart/report; report-type=delivery-status\r\n',
])('detects non-human mail: %s', async (header) => {
  expect((await parseIncoming(raw(header))).automatic).toBe(true);
});
it('does not trust a forged passing result after Gmail reports failure', async () => {
  const source = raw()
    .replace('dmarc=pass', 'dmarc=fail')
    .replace(
      'From:',
      'Authentication-Results: mx.google.com; dmarc=pass\r\nFrom:',
    );
  expect((await parseIncoming(source)).authenticated).toBe(false);
});
it('fails closed when Gmail authentication results are absent', async () => {
  expect(
    (await parseIncoming(raw().replace(/^Authentication-Results:[^\n]+\n/, '')))
      .authenticated,
  ).toBe(false);
});
it('keeps complex unrecognized text for manual review rather than guessing a short answer', () => {
  expect(newReplyText('I have pain.\nPlease help.')).toContain('pain');
});
it('deduplicates valid references and ignores malformed header values', () => {
  expect(
    messageIds([
      'junk',
      '<one@example.com> <one@example.com>',
      '<two@example.com>',
    ]),
  ).toEqual(['<one@example.com>', '<two@example.com>']);
});

it('flags sensitive quoted context even when the new reply is a routine question', async () => {
  const mail = await parseIncoming(
    raw(
      '',
      'What are your opening hours?\n\nOn Monday, Patient wrote:\nI have severe pain.',
    ),
  );
  expect(mail.text).toBe('What are your opening hours?');
  expect(mail.sensitiveContext).toBe(true);
});
