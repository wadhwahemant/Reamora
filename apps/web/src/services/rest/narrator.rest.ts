import { apiFetch } from "@/lib/api/client";
import { isDevPreviewSession } from "@/lib/dev-preview-session";
import { getNarratorProfileById, resolveNarratorUuid } from "@/features/narrators/mocks/narrators.mock";
import { mockNarrators } from "@/mocks";
import type { Narrator } from "@/types";
import type { INarratorService } from "../interfaces/narrator.service";

interface ApiNarratorResponse {
  id: string;
  name: string;
  description: string | null;
  provider: string;
  providerVoiceId: string;
  language: string;
  genderLabel: string | null;
  previewAudioKey: string | null;
  isActive: boolean;
  isDefault: boolean;
  isFavourite: boolean;
}

export interface NarratorPreviewResult {
  narratorId: string;
  provider: string;
  providerVoiceId: string;
  model: string;
  languageCode: string;
  audioUrl: string;
  streamUrl: string;
  storageKey: string;
  cached: boolean;
}

function mapApiNarrator(row: ApiNarratorResponse): Narrator {
  const uiProfile = getNarratorProfileById(row.id);
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? uiProfile.description,
    provider: row.provider,
    providerVoiceId: row.providerVoiceId,
    language: row.language,
    accent: row.language === "hi-IN" ? "Indian Hindi" : "Indian English",
    genderLabel: row.genderLabel,
    tags: uiProfile.tags,
    isActive: row.isActive,
    isFavourite: row.isFavourite,
  };
}

export class NarratorRestService implements INarratorService {
  async listNarrators(): Promise<Narrator[]> {
    if (isDevPreviewSession()) {
      return [...mockNarrators];
    }
    const rows = await apiFetch<ApiNarratorResponse[]>("/narrators");
    return rows.map(mapApiNarrator);
  }

  async getNarratorById(narratorId: string): Promise<Narrator> {
    if (isDevPreviewSession()) {
      return mockNarrators.find((n) => n.id === narratorId) ?? mockNarrators[0];
    }
    const id = resolveNarratorUuid(narratorId);
    const row = await apiFetch<ApiNarratorResponse>(`/narrators/${encodeURIComponent(id)}`);
    return mapApiNarrator(row);
  }

  async toggleFavourite(narratorId: string, isFavourite = true): Promise<Narrator> {
    if (isDevPreviewSession()) {
      const base = mockNarrators.find((n) => n.id === narratorId) ?? mockNarrators[0];
      return { ...base, isFavourite };
    }
    const id = resolveNarratorUuid(narratorId);
    const row = await apiFetch<ApiNarratorResponse>(
      `/narrators/${encodeURIComponent(id)}/favourite`,
      {
        method: "POST",
        body: { isFavourite },
      }
    );
    return mapApiNarrator(row);
  }

  async generatePreview(
    narratorId: string,
    options?: { text?: string; languageCode?: string }
  ): Promise<NarratorPreviewResult> {
    if (isDevPreviewSession()) {
      throw new Error(
        "Live Sarvam Bulbul narration requires backend authentication (unavailable in Dev Preview)."
      );
    }
    const id = resolveNarratorUuid(narratorId);
    return apiFetch<NarratorPreviewResult>(
      `/narrators/${encodeURIComponent(id)}/preview`,
      {
        method: "POST",
        body: options ?? {},
      }
    );
  }
}
