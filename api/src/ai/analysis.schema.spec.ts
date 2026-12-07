import { parseAnalysis } from './analysis.schema';

const good = {
  intent: 'book',
  urgency: 'medium',
  score: 80,
  summary: 'Wants a check-up.',
  reply: 'Hi, we would be happy to help.',
};

describe('parseAnalysis', () => {
  it('parses plain JSON', () => {
    expect(parseAnalysis(JSON.stringify(good))).toEqual(good);
  });

  it('parses JSON wrapped in prose and code fences', () => {
    const raw = 'Here you go:\n```json\n' + JSON.stringify(good) + '\n```';
    expect(parseAnalysis(raw).intent).toBe('book');
  });

  it.each([
    ['no JSON', 'Sorry, I cannot help with that.'],
    ['empty output', ''],
    ['truncated JSON', '{"intent":"book"'],
    ['unknown intent', JSON.stringify({ ...good, intent: 'complaint' })],
    ['missing reply', JSON.stringify({ ...good, reply: undefined })],
    ['score above 100', JSON.stringify({ ...good, score: 150 })],
    ['negative score', JSON.stringify({ ...good, score: -1 })],
    ['non-integer score', JSON.stringify({ ...good, score: 80.5 })],
    ['empty summary', JSON.stringify({ ...good, summary: '' })],
    ['summary too long', JSON.stringify({ ...good, summary: 'x'.repeat(301) })],
    ['reply too long', JSON.stringify({ ...good, reply: 'x'.repeat(901) })],
  ])('rejects: %s', (_name, raw) => {
    expect(() => parseAnalysis(raw)).toThrow();
  });
});