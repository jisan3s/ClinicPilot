import { z } from 'zod';

export const AnalysisSchema = z.object({
  intent: z.enum(['book', 'price', 'info', 'emergency', 'spam']),
  urgency: z.enum(['low', 'medium', 'high']),
  score: z.number().int().min(0).max(100),
  summary: z.string().min(1).max(300),
  reply: z.string().min(1).max(900),
});

export type Analysis = z.infer<typeof AnalysisSchema>;