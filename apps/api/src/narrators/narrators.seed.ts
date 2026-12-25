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
    previewText: 'Welcome to Reamora. Settle in as your book comes alive in a calm, expressive voice.',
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
    previewText: 'Hello, I am Rohan. Let us explore thoughtful ideas and compelling chapters together.',
  },
  {
    id: '11110000-0000-4000-8000-000000000003',
    name: 'Meera Iyer',
    description: 'Gentle, conversational Hindi-English voice suited for literary fiction and poetry.',
    provider: 'SARVAM',
    providerVoiceId: 'kavya_hi_conversational',
    language: 'hi-IN',
    genderLabel: 'Female',
    previewText: 'Namaste, main Meera hoon. Aaiye is kahani ke agle adhyay ko saath sunte hain.',
  },
  {
    id: '11110000-0000-4000-8000-000000000004',
    name: 'Devendra Joshi',
    description: 'Deep, grounded baritone for classic literature, philosophy, and long-form essays.',
    provider: 'SARVAM',
    providerVoiceId: 'shubh_enhi_companion',
    language: 'en-IN',
    genderLabel: 'Male',
    previewText: 'Greetings. Every great book rewards unhurried attention to its cadence and craft.',
  },
  {
    id: '11110000-0000-4000-8000-000000000005',
    name: 'Arjun Khanna',
    description: 'Clear, upbeat cadence crafted for modern business, science, and study notes.',
    provider: 'SARVAM',
    providerVoiceId: 'shubh_enhi_banking',
    language: 'en-IN',
    genderLabel: 'Male',
    previewText: 'Hi, I am Arjun. Ready to turn complex chapters into effortless listening.',
  },
  {
    id: '11110000-0000-4000-8000-000000000006',
    name: 'Diya Kapoor',
    description: 'Serene, soothing Hindi voice for spiritual classics, folklore, and evening reading.',
    provider: 'SARVAM',
    providerVoiceId: 'ishita_hi_devotional',
    language: 'hi-IN',
    genderLabel: 'Female',
    previewText: 'Namaskar, main Diya hoon. Shant man se aaj ki kahani ka aanand lijiye.',
  },
] as const;

export const DEFAULT_NARRATOR_ID = DEFAULT_NARRATORS[0].id;
