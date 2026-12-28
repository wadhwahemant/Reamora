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
 * Curated Bulbul v4 narrator catalogue seeded into `narrators`:
 * - 4 natural English (`en-IN`) voices
 * - 4 natural Hindi (`hi-IN`) voices
 * - 1 signature voice for each of the 9 supported regional languages
 *
 * Every `providerVoiceId` is verified against the live `bulbul:v4-flash` API speaker list.
 */
export const DEFAULT_NARRATORS: readonly SeedNarratorDefinition[] = [
  // ── English (en-IN) — 4 curated voices ──────────────────────────────────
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

  // ── Hindi (hi-IN) — 4 curated voices ────────────────────────────────────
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

  // ── Regional Languages — 1 signature voice per language ─────────────────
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
    id: '11110000-0000-4000-8000-000000000027',
    name: 'Pooja Patel',
    description: 'Warm, expressive Gujarati narrator for contemporary fiction and essays.',
    provider: 'SARVAM',
    providerVoiceId: 'pooja_gu_conversational',
    language: 'gu-IN',
    genderLabel: 'Female',
    previewText: 'રીમોરામાં આપનું સ્વાગત છે. તમારી મનપસંદ વાર્તાઓ અને પુસ્તકો જીવંત અવાજમાં સાંભળો.',
  },
  {
    id: '11110000-0000-4000-8000-000000000029',
    name: 'Chaitra Rao',
    description: 'Poised Kannada audiobook narrator for literary classics and short stories.',
    provider: 'SARVAM',
    providerVoiceId: 'chaitra_kn_narration',
    language: 'kn-IN',
    genderLabel: 'Female',
    previewText: 'ರೀಮೋರಾಗೆ ಸ್ವಾಗತ. ನಿಮ್ಮ ನೆಚ್ಚಿನ ಪುಸ್ತಕಗಳನ್ನು ಜೀವಂತ ಧ್ವನಿಯಲ್ಲಿ ಕೇಳಿ ಮತ್ತು ನೆನಪಿಡಿ.',
  },
  {
    id: '11110000-0000-4000-8000-000000000031',
    name: 'Anagha Menon',
    description: 'Gentle Malayalam companion voice for fiction, poetry, and reflective reading.',
    provider: 'SARVAM',
    providerVoiceId: 'anagha_ml_companion',
    language: 'ml-IN',
    genderLabel: 'Female',
    previewText: 'റീമോറയിലേക്ക് സ്വാഗതം. നിങ്ങളുടെ പ്രിയപ്പെട്ട പുസ്തകങ്ങൾ മനോഹരമായ ശബ്ദത്തിൽ കേൾക്കൂ.',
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
  {
    id: '11110000-0000-4000-8000-000000000035',
    name: 'Debasish Mohanty',
    description: 'Rich, clear Odia narrator for literature, heritage, and long-form reading.',
    provider: 'SARVAM',
    providerVoiceId: 'debasish_or_narration',
    language: 'od-IN',
    genderLabel: 'Male',
    previewText: 'ରିମୋରାକୁ ସ୍ୱାଗତ। ଆପଣଙ୍କ ପ୍ରିୟ ବହିଗୁଡ଼ିକୁ ଜୀବନ୍ତ ସ୍ୱରରେ ଶୁଣନ୍ତୁ ଏବଂ ମନେ ରଖନ୍ତୁ।',
  },
  {
    id: '11110000-0000-4000-8000-000000000037',
    name: 'Harpreet Kaur',
    description: 'Expressive Punjabi narrator for novels, poetry, and cultural classics.',
    provider: 'SARVAM',
    providerVoiceId: 'harpreet_pa_narration',
    language: 'pa-IN',
    genderLabel: 'Female',
    previewText: 'ਰੀਮੋਰਾ ਵਿੱਚ ਤੁਹਾਡਾ ਸਵਾਗਤ ਹੈ। ਆਪਣੀਆਂ ਮਨਪਸੰਦ ਕਹਾਣੀਆਂ ਅਤੇ ਕਿਤਾਬਾਂ ਨੂੰ ਜੀਵੰਤ ਆਵਾਜ਼ ਵਿੱਚ ਸੁਣੋ।',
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
] as const;

export const DEFAULT_NARRATOR_ID = DEFAULT_NARRATORS[0].id;
