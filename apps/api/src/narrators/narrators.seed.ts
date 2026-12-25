export interface SeedNarratorDefinition {
  id: string;
  name: string;
  description: string;
  provider: 'SARVAM';
  providerVoiceId: string;
  language: string;
  genderLabel: string;
  previewText: string;
  isDefault?: boolean;
}

/**
 * Canonical 6 narrator personas seeded into `narrators`.
 * Each `(provider, providerVoiceId)` pair must be unique in PostgreSQL.
 */
export const DEFAULT_NARRATORS: readonly SeedNarratorDefinition[] = [
  {
    id: '11110000-0000-4000-8000-000000000001',
    name: 'Aarohi Sharma',
    description: 'Warm, expressive storyteller for fiction, memoirs, and reflective essays.',
    provider: 'SARVAM',
    providerVoiceId: 'simran_en_customer',
    language: 'en-IN',
    genderLabel: 'Female',
    previewText:
      'Welcome to Reamora. Turn any book into a living audiobook with warm human voices and a spoiler-free story companion, so you listen to more and remember more.',
    isDefault: true,
  },
  {
    id: '11110000-0000-4000-8000-000000000002',
    name: 'Rohan Mehta',
    description: 'Crisp, balanced narrator ideal for non-fiction, history, and biographies.',
    provider: 'SARVAM',
    providerVoiceId: 'shubh_enhi_ads',
    language: 'en-IN',
    genderLabel: 'Male',
    previewText:
      'Welcome to Reamora. Experience every chapter in crisp, natural audio with a spoiler-free story companion built to help you listen to more and remember more.',
  },
  {
    id: '11110000-0000-4000-8000-000000000003',
    name: 'Meera Iyer',
    description: 'Gentle, conversational Hindi-English voice suited for literary fiction and poetry.',
    provider: 'SARVAM',
    providerVoiceId: 'kavya_hi_conversational',
    language: 'hi-IN',
    genderLabel: 'Female',
    previewText:
      'रीमोरा में आपका स्वागत है। अपनी हर किताब को जीवंत आवाज़ और बिना स्पॉइलर वाले स्टोरी कम्पैनियन के साथ सुनें, ताकि आप ज़्यादा सुनें और ज़्यादा याद रखें।',
  },
  {
    id: '11110000-0000-4000-8000-000000000004',
    name: 'Devendra Joshi',
    description: 'Deep, grounded baritone for classic literature, philosophy, and long-form essays.',
    provider: 'SARVAM',
    providerVoiceId: 'shubh_enhi_companion',
    language: 'en-IN',
    genderLabel: 'Male',
    previewText:
      'Welcome to Reamora. Step inside every chapter with grounded narration and a thoughtful, spoiler-free story companion, helping you listen to more and remember more.',
  },
  {
    id: '11110000-0000-4000-8000-000000000005',
    name: 'Arjun Khanna',
    description: 'Clear, upbeat cadence crafted for modern business, science, and study notes.',
    provider: 'SARVAM',
    providerVoiceId: 'shubh_enhi_banking',
    language: 'en-IN',
    genderLabel: 'Male',
    previewText:
      'Welcome to Reamora. Transform any PDF or book into clear, engaging narration backed by an instant story companion, designed to help you listen to more and remember more.',
  },
  {
    id: '11110000-0000-4000-8000-000000000006',
    name: 'Diya Kapoor',
    description: 'Serene, soothing Hindi voice for spiritual classics, folklore, and evening reading.',
    provider: 'SARVAM',
    providerVoiceId: 'ishita_hi_devotional',
    language: 'hi-IN',
    genderLabel: 'Female',
    previewText:
      'रीमोरा में आपका स्वागत है। हर अध्याय को शांत, स्वाभाविक आवाज़ और समझदार स्टोरी कम्पैनियन के साथ महसूस करें, ताकि आप ज़्यादा सुनें और ज़्यादा याद रखें।',
  },
] as const;

export const DEFAULT_NARRATOR_ID = DEFAULT_NARRATORS[0].id;
