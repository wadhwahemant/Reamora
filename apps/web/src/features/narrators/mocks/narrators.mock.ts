export interface NarratorProfile {
  id: string;
  name: string;
  description: string;
  portraitUrl: string;
  tags: string[];
  category: "Calm" | "Energetic" | "Dramatic" | "Warm" | "Professional";
  sarvamSpeaker: "simran_en_customer" | "shubh_enhi_ads" | "kavya_hi_conversational" | "ishita_hi_devotional";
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
    id: "narrator-aarohi",
    name: "Aarohi Sharma",
    description: "A warm and soothing voice, perfect for evening reading sessions.",
    portraitUrl: "/images/narrators/aarohi.svg",
    tags: ["Warm", "Calm"],
    category: "Warm",
    sarvamSpeaker: "simran_en_customer",
    languageCode: "en-IN",
    sampleLine:
      "Rain tapped softly against the library window as evening settled over the quiet reading room.",
  },
  {
    id: "narrator-rohan",
    name: "Rohan Mehta",
    description: "A versatile voice for all kinds of stories and essays.",
    portraitUrl: "/images/narrators/rohan.svg",
    tags: ["Neutral", "Engaging"],
    category: "Calm",
    sarvamSpeaker: "shubh_enhi_ads",
    languageCode: "en-IN",
    sampleLine:
      "Every chapter opens a doorway into a world waiting to be heard one voice at a time.",
  },
  {
    id: "narrator-meera",
    name: "Meera Iyer",
    description: "A graceful Hindi conversational voice with a cinematic touch.",
    portraitUrl: "/images/narrators/meera.svg",
    tags: ["Dramatic", "Expressive"],
    category: "Dramatic",
    sarvamSpeaker: "kavya_hi_conversational",
    languageCode: "hi-IN",
    sampleLine:
      "कहानी की हर पंक्ति में एक नया संसार छिपा होता है, बस ध्यान से सुनने की देर है।",
  },
  {
    id: "narrator-devendra",
    name: "Devendra Joshi",
    description: "A clear and authoritative voice suited for non-fiction.",
    portraitUrl: "/images/narrators/devendra.svg",
    tags: ["Deep", "Professional"],
    category: "Professional",
    sarvamSpeaker: "shubh_enhi_ads",
    languageCode: "en-IN",
    sampleLine:
      "Clarity in thought begins when distractions fade and only the essential words remain.",
  },
  {
    id: "narrator-arjun",
    name: "Arjun Khanna",
    description: "A modern, energetic voice for curious minds.",
    portraitUrl: "/images/narrators/arjun.svg",
    tags: ["Energetic", "Modern"],
    category: "Energetic",
    sarvamSpeaker: "shubh_enhi_ads",
    languageCode: "en-IN",
    sampleLine:
      "Small daily steps build momentum long before the destination comes into view.",
  },
  {
    id: "narrator-diya",
    name: "Diya Kapoor",
    description: "A soft, melodic Hindi voice for heartfelt narratives.",
    portraitUrl: "/images/narrators/diya.svg",
    tags: ["Soft", "Calm"],
    category: "Calm",
    sarvamSpeaker: "ishita_hi_devotional",
    languageCode: "hi-IN",
    sampleLine:
      "शाम की शांत हवा में शब्द भी संगीत की तरह सुनाई देने लगते हैं।",
  },
];
