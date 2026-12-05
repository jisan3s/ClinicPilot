const EMERGENCY_PATTERNS: RegExp[] = [
  /severe pain/i,
  /unbearable/i,
  /heavy bleeding|bleeding (a lot|heavily)|won'?t stop bleeding|bleeding won'?t stop/i,
  /can'?t (breathe|swallow)|trouble breathing|difficulty (breathing|swallowing)/i,
  /swollen (face|jaw|neck|cheek)|facial swelling|swelling (in|of) (my )?(face|jaw|neck)/i,
  /knocked[- ]out tooth|tooth (got )?(knocked|fell) out/i,
  /chest pain/i,
  /unconscious|passed out/i,
  /allergic reaction/i,
  /high fever/i,
];

export function looksLikeEmergency(text: string): boolean {
  return EMERGENCY_PATTERNS.some((p) => p.test(text));
}

export function emergencyReply(clinicName: string): string {
  return (
    `Thank you for contacting ${clinicName}. What you describe may need urgent attention. ` +
    `Please call the clinic right away or go to the nearest emergency department instead of waiting for an online reply. ` +
    `We have flagged your message as urgent for our team.`
  );
}