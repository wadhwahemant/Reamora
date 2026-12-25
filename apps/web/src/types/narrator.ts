export interface Narrator {
  id: string;
  name: string;
  description: string;
  provider: string;
  providerVoiceId: string;
  language: string;
  accent: string;
  genderLabel: string | null;
  tags: string[];
  isActive: boolean;
  isFavourite: boolean;
}
