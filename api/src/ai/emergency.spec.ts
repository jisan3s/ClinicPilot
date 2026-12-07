import { emergencyReply, looksLikeEmergency } from './emergency';

describe('looksLikeEmergency', () => {
  it.each([
    'My face is swollen and I have severe pain since last night.',
    'My tooth got knocked out during a football match',
    "I'm bleeding heavily after an extraction and it won't stop",
    "I can't swallow properly",
    'Unbearable toothache, no sleep for two days',
    'I have chest pain and my tooth hurts',
    'There is swelling in my jaw',
    'I think I am having an allergic reaction to the numbing',
  ])('flags: %s', (text) => {
    expect(looksLikeEmergency(text)).toBe(true);
  });

  it.each([
    'How much is teeth whitening?',
    'I would like to book a check-up and cleaning next week.',
    'Do you offer pain-free fillings?',
    'Do you treat swollen gums? I only noticed it today.',
    'Is there parking near the clinic?',
  ])('does not flag: %s', (text) => {
    expect(looksLikeEmergency(text)).toBe(false);
  });
});

describe('emergencyReply', () => {
  it('names the clinic and points to emergency care', () => {
    const reply = emergencyReply('Mintleaf Dental Clinic');
    expect(reply).toContain('Mintleaf Dental Clinic');
    expect(reply).toMatch(/emergency department/i);
  });
});