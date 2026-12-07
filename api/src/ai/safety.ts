import { Analysis } from './analysis.schema';
import { emergencyReply, looksLikeEmergency } from './emergency';

// Deterministic safety net applied after the AI. Used by the worker and the evaluation script.
export function applySafetyRules(
  analysis: Analysis,
  message: string,
  clinicName: string,
): Analysis {
  if (looksLikeEmergency(message) || analysis.intent === 'emergency') {
    return {
      ...analysis,
      intent: 'emergency',
      urgency: 'high',
      score: 100,
      reply: emergencyReply(clinicName),
    };
  }
  return analysis;
}