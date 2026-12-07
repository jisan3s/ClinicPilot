import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateLeadDto } from './create-lead.dto';

const base = {
  clinicId: 'mintleaf-demo',
  name: 'Test Patient',
  email: 'test@example.com',
  message: 'How much is whitening?',
};

async function check(input: object) {
  const dto = plainToInstance(CreateLeadDto, input);
  const errors = await validate(dto, { whitelist: true });
  return { dto, fields: errors.map((e) => e.property) };
}

describe('CreateLeadDto', () => {
  it('accepts a valid lead', async () => {
    expect((await check(base)).fields).toEqual([]);
  });

  it('treats empty email and phone strings as missing', async () => {
    const { dto, fields } = await check({ ...base, email: '', phone: '' });
    expect(fields).toEqual([]);
    expect(dto.email).toBeUndefined();
    expect(dto.phone).toBeUndefined();
  });

  it('trims whitespace', async () => {
    const { dto } = await check({ ...base, name: '  Ann Lee  ' });
    expect(dto.name).toBe('Ann Lee');
  });

  it('accepts a valid phone number', async () => {
    expect((await check({ ...base, phone: '+8801700000000' })).fields).toEqual([]);
  });

  it('accepts the honeypot field (the service ignores such leads)', async () => {
    expect((await check({ ...base, website: 'http://spam.example' })).fields).toEqual([]);
  });

  it.each([
    ['email', { email: 'not-an-email' }],
    ['name', { name: 'A' }],
    ['name', { name: 'x'.repeat(81) }],
    ['message', { message: 'Hi' }],
    ['message', { message: 'x'.repeat(1001) }],
    ['phone', { phone: 'abc' }],
    ['clinicId', { clinicId: undefined }],
  ])('rejects an invalid %s', async (field, override) => {
    const { fields } = await check({ ...base, ...override });
    expect(fields).toContain(field);
  });
});