export interface NarratorProfile {
  id: string;
  dbId: string;
  name: string;
  description: string;
  portraitUrl: string;
  tags: string[];
  category: "Calm" | "Energetic" | "Dramatic" | "Warm" | "Professional";
  sarvamSpeaker:
    | "simran_en_customer"
    | "shubh_enhi_ads"
    | "kavya_hi_conversational"
    | "shubh_enhi_companion"
    | "shubh_enhi_banking"
    | "ishita_hi_devotional";
  languageCode: "en-IN" | "hi-IN";
  sampleLine: string;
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
      "Rain tapped softly against the library window as evening settled over the quiet reading room.",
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
      "Every chapter opens a doorway into a world waiting to be heard one voice at a time.",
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
      "कहानी की हर पंक्ति में एक नया संसार छिपा होता है, बस ध्यान से सुनने की देर है।",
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
      "Clarity in thought begins when distractions fade and only the essential words remain.",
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
      "Small daily steps build momentum long before the destination comes into view.",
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
      "शाम की शांत हवा में शब्द भी संगीत की तरह सुनाई देने लगते हैं।",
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
