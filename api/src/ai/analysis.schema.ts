import { z } from 'zod';

export const AnalysisSchema = z.object({
  intent: z.enum(['book', 'price', 'info', 'emergency', 'spam']),
  urgency: z.enum(['low', 'medium', 'high']),
  score: z.number().int().min(0).max(100),
  summary: z.string().min(1).max(300),
  reply: z.string().min(1).max(900),
});

export type Analysis = z.infer<typeof AnalysisSchema>;

export function parseAnalysis(raw: string): Analysis {
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start === -1 || end <= start) {
    throw new Error('no JSON object in model output');
  }
  return AnalysisSchema.parse(JSON.parse(raw.slice(start, end + 1)));
}