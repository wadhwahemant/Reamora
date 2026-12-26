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

const EN_PREVIEW =
  'Welcome to Reamora. Turn any book into a living audiobook with warm human voices and a spoiler-free story companion, so you listen to more and remember more.';
const HI_PREVIEW =
  'रीमोरा में आपका स्वागत है। अपनी हर किताब को जीवंत आवाज़ और बिना स्पॉइलर वाले स्टोरी कम्पैनियन के साथ सुनें, ताकि आप ज़्यादा सुनें और ज़्यादा याद रखें।';

/**
 * Expanded Bulbul v4 narrator catalogue seeded into `narrators`.
 * Every `providerVoiceId` is verified against the live `bulbul:v4-flash` API speaker list.
 * The first 6 UUIDs are preserved for backwards compatibility with existing user preferences.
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
    previewText: EN_PREVIEW,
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
    previewText: HI_PREVIEW,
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
  {
    id: '11110000-0000-4000-8000-000000000007',
    name: 'Aditi Rao',
    description: 'Expressive, character-rich storyteller crafted for novels and vivid fiction.',
    provider: 'SARVAM',
    providerVoiceId: 'aditi_en_stories',
    language: 'en-IN',
    genderLabel: 'Female',
    previewText: EN_PREVIEW,
  },
  {
    id: '11110000-0000-4000-8000-000000000008',
    name: 'Kabir Verma',
    description: 'Dedicated long-form audiobook narrator with natural pacing and clear diction.',
    provider: 'SARVAM',
    providerVoiceId: 'shubh_en_audiobook',
    language: 'en-IN',
    genderLabel: 'Male',
    previewText: EN_PREVIEW,
  },
  {
    id: '11110000-0000-4000-8000-000000000009',
    name: 'Simran Gill',
    description: 'Poised, immersive narrator suited for contemporary fiction and literary drama.',
    provider: 'SARVAM',
    providerVoiceId: 'simran_en_narration',
    language: 'en-IN',
    genderLabel: 'Female',
    previewText: EN_PREVIEW,
  },
  {
    id: '11110000-0000-4000-8000-000000000010',
    name: 'Rustom Irani',
    description: 'Controlled, atmospheric voice built for mysteries, thrillers, and suspense.',
    provider: 'SARVAM',
    providerVoiceId: 'rustom_en_suspense',
    language: 'en-IN',
    genderLabel: 'Male',
    previewText: EN_PREVIEW,
  },
  {
    id: '11110000-0000-4000-8000-000000000011',
    name: 'Varun Malhotra',
    description: 'Gripping, tense delivery ideal for crime fiction, sci-fi, and dark twists.',
    provider: 'SARVAM',
    providerVoiceId: 'varun_en_suspense',
    language: 'en-IN',
    genderLabel: 'Male',
    previewText: EN_PREVIEW,
  },
  {
    id: '11110000-0000-4000-8000-000000000012',
    name: 'Neha Deshmukh',
    description: 'Intimate, unhurried late-night voice for quiet reflections and gentle stories.',
    provider: 'SARVAM',
    providerVoiceId: 'neha_en_latenight',
    language: 'en-IN',
    genderLabel: 'Female',
    previewText: EN_PREVIEW,
  },
  {
    id: '11110000-0000-4000-8000-000000000013',
    name: 'Girish Kulkarni',
    description: 'Authoritative documentary narrator for history, science, and investigative books.',
    provider: 'SARVAM',
    providerVoiceId: 'girish_en_documentary',
    language: 'en-IN',
    genderLabel: 'Male',
    previewText: EN_PREVIEW,
  },
  {
    id: '11110000-0000-4000-8000-000000000014',
    name: 'Chandrika Nair',
    description: 'Lyrical, warm storyteller suited for classics, folklore, and sweeping sagas.',
    provider: 'SARVAM',
    providerVoiceId: 'chandrika_en_stories',
    language: 'en-IN',
    genderLabel: 'Female',
    previewText: EN_PREVIEW,
  },
  {
    id: '11110000-0000-4000-8000-000000000015',
    name: 'Siddharth Roy',
    description: 'Soft, measured narration for philosophy, mindfulness, and slow reading.',
    provider: 'SARVAM',
    providerVoiceId: 'shubh_en_narration_gentle',
    language: 'en-IN',
    genderLabel: 'Male',
    previewText: EN_PREVIEW,
  },
  {
    id: '11110000-0000-4000-8000-000000000016',
    name: 'Roopa Chatterjee',
    description: 'Poised Hindi literary narrator with warm cadence for novels and essays.',
    provider: 'SARVAM',
    providerVoiceId: 'roopa_hi_narration',
    language: 'hi-IN',
    genderLabel: 'Female',
    previewText: HI_PREVIEW,
  },
  {
    id: '11110000-0000-4000-8000-000000000017',
    name: 'Vikramaditya Sen',
    description: 'Dramatic Hindi storyteller crafted for epics, historicals, and vivid fiction.',
    provider: 'SARVAM',
    providerVoiceId: 'shubh_hi_stories_dramatic',
    language: 'hi-IN',
    genderLabel: 'Male',
    previewText: HI_PREVIEW,
  },
  {
    id: '11110000-0000-4000-8000-000000000018',
    name: 'Mukul Tiwari',
    description: 'Suspenseful Hindi narrator for thrillers, detective fiction, and intense scenes.',
    provider: 'SARVAM',
    providerVoiceId: 'mukul_hi_suspense',
    language: 'hi-IN',
    genderLabel: 'Male',
    previewText: HI_PREVIEW,
  },
  {
    id: '11110000-0000-4000-8000-000000000019',
    name: 'Sanchita Bose',
    description: 'Gentle, expressive Hindi voice for romance, poetry, and emotional prose.',
    provider: 'SARVAM',
    providerVoiceId: 'sanchita_hi_romantic',
    language: 'hi-IN',
    genderLabel: 'Female',
    previewText: HI_PREVIEW,
  },
  {
    id: '11110000-0000-4000-8000-000000000020',
    name: 'Ananya Kapoor',
    description: 'Natural bilingual English-Hindi storyteller for modern Indian fiction.',
    provider: 'SARVAM',
    providerVoiceId: 'simran_enhi_companion',
    language: 'en-IN',
    genderLabel: 'Female',
    previewText: EN_PREVIEW,
  },
  {
    id: '11110000-0000-4000-8000-000000000021',
    name: 'Subhashree Das',
    description: 'Expressive Bengali narrator suited for literature, short stories, and essays.',
    provider: 'SARVAM',
    providerVoiceId: 'roopa_bn_conversational',
    language: 'bn-IN',
    genderLabel: 'Female',
    previewText: 'রিমোরায় আপনাকে স্বাগতম। আপনার প্রিয় বইগুলো জীবন্ত কণ্ঠে শুনুন এবং মনে রাখুন।',
  },
  {
    id: '11110000-0000-4000-8000-000000000022',
    name: 'Gokulakrishnan S.',
    description: 'Rich, articulate Tamil narrator for classic literature and modern fiction.',
    provider: 'SARVAM',
    providerVoiceId: 'gokul_ta_narration',
    language: 'ta-IN',
    genderLabel: 'Male',
    previewText: 'ரீமோராவிற்கு நல்வரவு. உங்கள் புத்தகங்களை உயிரோட்டமான குரலில் கேளுங்கள்.',
  },
  {
    id: '11110000-0000-4000-8000-000000000023',
    name: 'Lavanya Reddy',
    description: 'Warm Telugu storyteller crafted for novels, memoirs, and cultural classics.',
    provider: 'SARVAM',
    providerVoiceId: 'lavanya_te_narration',
    language: 'te-IN',
    genderLabel: 'Female',
    previewText: 'రీమోరాకు స్వాగతం. మీ పుస్తకాలను సహజమైన స్వరంతో వినండి.',
  },
  {
    id: '11110000-0000-4000-8000-000000000024',
    name: 'Mrunal Kulkarni',
    description: 'Natural Marathi narrator for literary fiction, biographies, and essays.',
    provider: 'SARVAM',
    providerVoiceId: 'mrunal_mr_narration',
    language: 'mr-IN',
    genderLabel: 'Female',
    previewText: 'रीमोरा मध्ये आपले स्वागत आहे. तुमच्या आवडत्या पुस्तकांचे जिवंत वाचन ऐका.',
  },
] as const;

export const DEFAULT_NARRATOR_ID = DEFAULT_NARRATORS[0].id;
