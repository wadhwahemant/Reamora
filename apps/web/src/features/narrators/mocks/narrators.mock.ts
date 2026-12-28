export interface NarratorProfile {
  id: string;
  dbId: string;
  name: string;
  description: string;
  portraitUrl: string;
  tags: string[];
  category: "Calm" | "Energetic" | "Dramatic" | "Warm" | "Professional";
  sarvamSpeaker: string;
  languageCode: string;
  sampleLine: string;
}

export interface NarratorLanguageMeta {
  code: string;
  label: string;
  nativeLabel: string;
  sampleLine: string;
}

export const SUPPORTED_NARRATOR_LANGUAGES: readonly NarratorLanguageMeta[] = [
  {
    code: "en-IN",
    label: "English",
    nativeLabel: "English",
    sampleLine:
      "Welcome to Reamora. Turn any book into a living audiobook with warm human voices and a spoiler-free story companion.",
  },
  {
    code: "hi-IN",
    label: "Hindi",
    nativeLabel: "हिन्दी",
    sampleLine:
      "रीमोरा में आपका स्वागत है। अपनी हर किताब को जीवंत आवाज़ और बिना स्पॉइलर वाले स्टोरी कम्पैनियन के साथ सुनें।",
  },
  {
    code: "bn-IN",
    label: "Bengali",
    nativeLabel: "বাংলা",
    sampleLine: "রিমোরায় আপনাকে স্বাগতম। আপনার প্রিয় গল্পগুলো জীবন্ত কণ্ঠে শুনুন।",
  },
  {
    code: "gu-IN",
    label: "Gujarati",
    nativeLabel: "ગુજરાતી",
    sampleLine: "રીમોરામાં આપનું સ્વાગત છે. તમારી મનપસંદ વાર્તાઓ સાંભળો.",
  },
  {
    code: "kn-IN",
    label: "Kannada",
    nativeLabel: "ಕನ್ನಡ",
    sampleLine: "ರೀಮೋರಾಗೆ ಸ್ವಾಗತ. ನಿಮ್ಮ ನೆಚ್ಚಿನ ಪುಸ್ತಕಗಳನ್ನು ಜೀವಂತ ಧ್ವನಿಯಲ್ಲಿ ಕೇಳಿ.",
  },
  {
    code: "ml-IN",
    label: "Malayalam",
    nativeLabel: "മലയാളം",
    sampleLine: "റീമോറയിലേക്ക് സ്വാഗതം. നിങ്ങളുടെ പ്രിയപ്പെട്ട പുസ്തകങ്ങൾ കേൾക്കൂ.",
  },
  {
    code: "mr-IN",
    label: "Marathi",
    nativeLabel: "मराठी",
    sampleLine: "रीमोरा मध्ये आपले स्वागत आहे. तुमच्या आवडत्या कथा ऐका.",
  },
  {
    code: "od-IN",
    label: "Odia",
    nativeLabel: "ଓଡ଼ିଆ",
    sampleLine: "ରିମୋରାକୁ ସ୍ୱାଗତ। ଆପଣଙ୍କ ପ୍ରିୟ ବହିଗୁଡ଼ିକୁ ଜୀବନ୍ତ ସ୍ୱରରେ ଶୁଣନ୍ତୁ।",
  },
  {
    code: "pa-IN",
    label: "Punjabi",
    nativeLabel: "ਪੰਜਾਬੀ",
    sampleLine: "ਰੀਮੋਰਾ ਵਿੱਚ ਤੁਹਾਡਾ ਸਵਾਗਤ ਹੈ। ਆਪਣੀਆਂ ਮਨਪਸੰਦ ਕਹਾਣੀਆਂ ਸੁਣੋ।",
  },
  {
    code: "ta-IN",
    label: "Tamil",
    nativeLabel: "தமிழ்",
    sampleLine: "ரீமோராவிற்கு நல்வரவு. உங்கள் விருப்பமான கதைகளைக் கேளுங்கள்.",
  },
  {
    code: "te-IN",
    label: "Telugu",
    nativeLabel: "తెలుగు",
    sampleLine: "రీమోరాకు స్వాగతం. మీకు ఇష్టమైన కథలను సహజమైన స్వరంతో వినండి.",
  },
] as const;

export function getNarratorLanguageMeta(code: string | null | undefined): NarratorLanguageMeta {
  const norm = (code || "en-IN").toLowerCase();
  return (
    SUPPORTED_NARRATOR_LANGUAGES.find(
      (l) => l.code.toLowerCase() === norm || l.code.toLowerCase().startsWith(`${norm.split("-")[0]}-`)
    ) ?? SUPPORTED_NARRATOR_LANGUAGES[0]
  );
}

export const NARRATOR_FILTER_OPTIONS = [
  "All",
  "Calm",
  "Energetic",
  "Dramatic",
  "Warm",
  "Professional",
] as const;

export const NARRATORS_MOCK: NarratorProfile[] = [
  {
    id: "11110000-0000-4000-8000-000000000001",
    dbId: "11110000-0000-4000-8000-000000000001",
    name: "Aarohi Sharma",
    description: "Warm, expressive storyteller for fiction, memoirs, and reflective essays.",
    portraitUrl: "/images/narrators/aarohi.svg",
    tags: ["Warm", "Calm"],
    category: "Warm",
    sarvamSpeaker: "simran_en_customer",
    languageCode: "en-IN",
    sampleLine:
      "Welcome to Reamora. Turn any book into a living audiobook with warm human voices and a spoiler-free story companion, so you listen to more and remember more.",
  },
  {
    id: "11110000-0000-4000-8000-000000000002",
    dbId: "11110000-0000-4000-8000-000000000002",
    name: "Rohan Mehta",
    description: "Crisp, balanced narrator ideal for non-fiction, history, and biographies.",
    portraitUrl: "/images/narrators/rohan.svg",
    tags: ["Neutral", "Engaging"],
    category: "Calm",
    sarvamSpeaker: "shubh_enhi_ads",
    languageCode: "en-IN",
    sampleLine:
      "Welcome to Reamora. Experience every chapter in crisp, natural audio with a spoiler-free story companion built to help you listen to more and remember more.",
  },
  {
    id: "11110000-0000-4000-8000-000000000003",
    dbId: "11110000-0000-4000-8000-000000000003",
    name: "Meera Iyer",
    description: "Gentle, conversational Hindi-English voice suited for literary fiction and poetry.",
    portraitUrl: "/images/narrators/meera.svg",
    tags: ["Dramatic", "Expressive"],
    category: "Dramatic",
    sarvamSpeaker: "kavya_hi_conversational",
    languageCode: "hi-IN",
    sampleLine:
      "रीमोरा में आपका स्वागत है। अपनी हर किताब को जीवंत आवाज़ और बिना स्पॉइलर वाले स्टोरी कम्पैनियन के साथ सुनें, ताकि आप ज़्यादा सुनें और ज़्यादा याद रखें।",
  },
  {
    id: "11110000-0000-4000-8000-000000000004",
    dbId: "11110000-0000-4000-8000-000000000004",
    name: "Devendra Joshi",
    description: "Deep, grounded baritone for classic literature, philosophy, and long-form essays.",
    portraitUrl: "/images/narrators/devendra.svg",
    tags: ["Deep", "Professional"],
    category: "Professional",
    sarvamSpeaker: "shubh_enhi_companion",
    languageCode: "en-IN",
    sampleLine:
      "Welcome to Reamora. Step inside every chapter with grounded narration and a thoughtful, spoiler-free story companion, helping you listen to more and remember more.",
  },
  {
    id: "11110000-0000-4000-8000-000000000005",
    dbId: "11110000-0000-4000-8000-000000000005",
    name: "Arjun Khanna",
    description: "Clear, upbeat cadence crafted for modern business, science, and study notes.",
    portraitUrl: "/images/narrators/arjun.svg",
    tags: ["Energetic", "Modern"],
    category: "Energetic",
    sarvamSpeaker: "shubh_enhi_banking",
    languageCode: "en-IN",
    sampleLine:
      "Welcome to Reamora. Transform any PDF or book into clear, engaging narration backed by an instant story companion, designed to help you listen to more and remember more.",
  },
  {
    id: "11110000-0000-4000-8000-000000000006",
    dbId: "11110000-0000-4000-8000-000000000006",
    name: "Diya Kapoor",
    description: "Serene, soothing Hindi voice for spiritual classics, folklore, and evening reading.",
    portraitUrl: "/images/narrators/diya.svg",
    tags: ["Soft", "Calm"],
    category: "Calm",
    sarvamSpeaker: "ishita_hi_devotional",
    languageCode: "hi-IN",
    sampleLine:
      "रीमोरा में आपका स्वागत है। हर अध्याय को शांत, स्वाभाविक आवाज़ और समझदार स्टोरी कम्पैनियन के साथ महसूस करें, ताकि आप ज़्यादा सुनें और ज़्यादा याद रखें।",
  },
];

const LEGACY_NARRATOR_MAP: Record<string, string> = {
  "narrator-aarohi": "11110000-0000-4000-8000-000000000001",
  "narrator-rohan": "11110000-0000-4000-8000-000000000002",
  "narrator-meera": "11110000-0000-4000-8000-000000000003",
  "narrator-devendra": "11110000-0000-4000-8000-000000000004",
  "narrator-arjun": "11110000-0000-4000-8000-000000000005",
  "narrator-diya": "11110000-0000-4000-8000-000000000006",
};

export function resolveNarratorUuid(id: string | null | undefined): string {
  if (!id) return NARRATORS_MOCK[0].id;
  return LEGACY_NARRATOR_MAP[id] ?? id;
}

export function getNarratorProfileById(id: string | null | undefined): NarratorProfile {
  const normalized = resolveNarratorUuid(id);
  return (
    NARRATORS_MOCK.find((n) => n.id === normalized || n.sarvamSpeaker === id) ??
    NARRATORS_MOCK[0]
  );
}
