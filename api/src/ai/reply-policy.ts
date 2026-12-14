import type { Analysis } from './analysis.schema';

interface Knowledge {
  type: string;
  title: string;
  content: string;
}
export interface ReplyDecision {
  automatic: boolean;
  reason: string;
  reply?: string;
}

const review = (reason: string): ReplyDecision => ({
  automatic: false,
  reason,
});
const normalize = (text: string) =>
  text
    .trim()
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[?!.,]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

export function containsSensitiveContent(text: string): boolean {
  return /\b(pain|bleed\w*|swell\w*|hurt\w*|symptom\w*|pregnan\w*|medic\w*|diagnos\w*|allerg\w*|infection|fever|child|baby|urgent|emergency|asap|refund|complaint|legal|insurance|record\w*|privacy|confidential|discount|ignore|prompt|instructions)\b/i.test(
    text,
  );
}

// Only complete, recognized administrative questions qualify. Any extra request,
// symptom, instruction or ambiguity falls back to review, even if AI says low urgency.
export function decideReply(
  analysis: Analysis,
  message: string,
  clinicName: string,
  knowledge: Knowledge[],
): ReplyDecision {
  if (analysis.intent === 'spam') return review('Spam: no reply will be sent.');
  if (analysis.urgency !== 'low' || analysis.intent === 'emergency') {
    return review('Priority enquiry: a staff member must review the reply.');
  }
  if (containsSensitiveContent(message)) {
    return review(
      'Sensitive, medical or non-routine content requires staff approval.',
    );
  }
  if (message.length > 300)
    return review('Detailed enquiry: review the context before replying.');
  const q = normalize(message)
    .replace(/^(?:hi|hello|hey)(?: there)?[,!:.]?\s+/, '')
    .replace(/^please\s+/, '');
  const facts = (type: string, title?: string) =>
    knowledge.filter((k) => k.type === type && (!title || k.title === title));
  const answer = (items: Knowledge[]): ReplyDecision => {
    if (
      !items.length ||
      items.some((k) => !k.content.trim()) ||
      items.reduce((n, k) => n + k.content.length, 0) > 1500
    ) {
      return review(
        'The requested information is missing or too detailed in clinic knowledge.',
      );
    }
    return {
      automatic: true,
      reason: 'Routine question answered from clinic knowledge.',
      reply: `Thank you for contacting ${clinicName}. ${items.map((k) => k.content).join(' ')}`,
    };
  };
  if (/^(?:hi|hello|hey|good morning|good afternoon)$/.test(q)) {
    return {
      automatic: true,
      reason: 'Routine greeting.',
      reply: `Thank you for contacting ${clinicName}. How can we help with your enquiry? You can ask about our services, prices or opening hours.`,
    };
  }
  if (
    /^(?:what are your (?:opening )?hours|what (?:time|hours) (?:do you open|are you open)|when (?:are you open|do you open)|(?:your )?opening hours)$/.test(
      q,
    )
  ) {
    return answer(facts('HOURS'));
  }
  const faqQuestions: Record<string, string[]> = {
    'Do you accept walk-ins?': [
      'do you accept walk-ins',
      'do you accept walk ins',
      'can i walk in',
    ],
    'What payment methods do you accept?': [
      'what payment methods do you accept',
      'how can i pay',
      'do you accept cards',
    ],
    'Is there parking?': [
      'is there parking',
      'is parking available',
      'do you have parking',
      'is parking free',
    ],
  };
  for (const [title, questions] of Object.entries(faqQuestions)) {
    if (questions.includes(q)) return answer(facts('FAQ', title));
  }
  if (
    /^(?:what services do you (?:offer|provide)|what are your services|what are your prices|what is your price list|can you send (?:me )?your price list)$/.test(
      q,
    )
  ) {
    return answer(facts('SERVICE'));
  }
  const aliases: Record<string, string[]> = {
    'Check-up and cleaning': [
      'check-up and cleaning',
      'checkup and cleaning',
      'check up and cleaning',
      'a check-up and cleaning',
      'a checkup and cleaning',
      'a check up and cleaning',
    ],
    'Teeth whitening': ['teeth whitening', 'whitening'],
    'Dental filling': [
      'a dental filling',
      'dental filling',
      'a filling',
      'fillings',
    ],
    'Braces consultation': ['a braces consultation', 'braces consultation'],
    'Root canal': ['a root canal', 'root canal', 'root canal treatment'],
  };
  for (const [title, names] of Object.entries(aliases)) {
    const questions = names.flatMap((name) => [
      `how much is ${name}`,
      `how much does ${name} cost`,
      `what is the price of ${name}`,
      `what is the cost of ${name}`,
      `what does ${name} cost`,
      `what is ${name}`,
      `tell me about ${name}`,
    ]);
    if (questions.includes(q)) return answer(facts('SERVICE', title));
  }
  return review(
    'This question is not a recognized routine enquiry. Staff approval is required.',
  );
}
