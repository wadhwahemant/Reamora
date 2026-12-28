import { apiFetch } from "@/lib/api/client";

export interface SupportedTranslationLanguage {
  code: string;
  name: string;
  nativeName: string;
}

export interface CompatibleNarratorSummary {
  id: string;
  name: string;
  language: string;
  genderLabel: string | null;
  description: string | null;
}

export interface BookTranslationVersionSummary {
  targetLanguage: string;
  languageName: string;
  translatedSegments: number;
  totalSegments: number;
  progressPercentage: number;
  status: "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED";
  provider: string;
  model: string;
  compatibleNarrators: CompatibleNarratorSummary[];
}

export interface BookTranslationSummaryResponse {
  bookId: string;
  sourceLanguage: string;
  versions: BookTranslationVersionSummary[];
}

export interface TranslateChapterResponse {
  bookId: string;
  targetLanguage: string;
  chapterNumber: number | null;
  translatedSegments: number;
  totalSegments: number;
  progressPercentage: number;
  cachedCount: number;
  newlyTranslatedCount: number;
  status: "IN_PROGRESS" | "COMPLETED";
  compatibleNarrators: CompatibleNarratorSummary[];
}

export class TranslationRestService {
  async getSupportedLanguages(): Promise<SupportedTranslationLanguage[]> {
    return apiFetch<SupportedTranslationLanguage[]>("/translation/languages");
  }

  async getBookSummary(bookId: string): Promise<BookTranslationSummaryResponse> {
    return apiFetch<BookTranslationSummaryResponse>(
      `/books/${encodeURIComponent(bookId)}/translations/summary`
    );
  }

  async translateChapterBatch(
    bookId: string,
    payload: {
      targetLanguage: string;
      chapterNumber?: number;
      maxSegments?: number;
      mode?: "formal" | "modern-colloquial" | "classic-colloquial" | "code-mixed";
    },
    signal?: AbortSignal
  ): Promise<TranslateChapterResponse> {
    return apiFetch<TranslateChapterResponse>(
      `/books/${encodeURIComponent(bookId)}/translations/chapter`,
      {
        method: "POST",
        body: payload,
        signal,
      }
    );
  }

  async getTranslatedSegmentsMap(
    bookId: string,
    targetLanguage: string
  ): Promise<Record<string, string>> {
    return apiFetch<Record<string, string>>(
      `/books/${encodeURIComponent(bookId)}/translations/segments?targetLanguage=${encodeURIComponent(targetLanguage)}`
    );
  }

  async deleteBookTranslation(
    bookId: string,
    targetLanguage: string
  ): Promise<{ bookId: string; targetLanguage: string; deletedCount: number }> {
    return apiFetch(
      `/books/${encodeURIComponent(bookId)}/translations/${encodeURIComponent(targetLanguage)}`,
      { method: "DELETE" }
    );
  }
}
