import { apiFetch, apiFetchBlob } from "@/lib/api/client";
import type { AnalyzeChapterRequest, ExpandSessionScenesRequest, GenerateCharacterReferenceRequest, GenerateSceneImageRequest, UpdateSessionStyleRequest, VisualReaderContext, VisualScene, VisualSession } from "../types";

const base = (bookId: string) => `/books/${encodeURIComponent(bookId)}/visual-reader`;
const id = (value: string) => encodeURIComponent(value);

export class VisualReaderRestService {
  getContext(bookId: string, query: { chapterId?: string; chapterNumber?: number } = {}, signal?: AbortSignal) {
    const params = new URLSearchParams();
    if (query.chapterId) params.set("chapterId", query.chapterId);
    if (query.chapterNumber !== undefined) params.set("chapterNumber", String(query.chapterNumber));
    const suffix = params.toString() ? `?${params}` : "";
    return apiFetch<VisualReaderContext>(`${base(bookId)}/context${suffix}`, { signal });
  }
  getSession(bookId: string, sessionId: string, signal?: AbortSignal) {
    return apiFetch<VisualSession>(`${base(bookId)}/sessions/${id(sessionId)}`, { signal });
  }
  analyzeChapter(bookId: string, payload: AnalyzeChapterRequest, signal?: AbortSignal) {
    return apiFetch<VisualSession>(`${base(bookId)}/sessions/analyze`, { method: "POST", body: payload, signal });
  }
  generateCharacterReference(bookId: string, sessionId: string, characterId: string, payload: GenerateCharacterReferenceRequest = {}, signal?: AbortSignal) {
    return apiFetch<VisualSession>(`${base(bookId)}/sessions/${id(sessionId)}/characters/${id(characterId)}/generate`, { method: "POST", body: payload, signal });
  }
  generateSceneImage(bookId: string, sessionId: string, sceneId: string, payload: GenerateSceneImageRequest = {}, signal?: AbortSignal) {
    return apiFetch<VisualSession>(`${base(bookId)}/sessions/${id(sessionId)}/scenes/${id(sceneId)}/generate`, { method: "POST", body: payload, signal });
  }
  expandSessionScenes(bookId: string, sessionId: string, payload: ExpandSessionScenesRequest, signal?: AbortSignal) {
    return apiFetch<VisualSession>(`${base(bookId)}/sessions/${id(sessionId)}/expand`, { method: "POST", body: payload, signal });
  }
  updateArtStyle(bookId: string, sessionId: string, payload: UpdateSessionStyleRequest, signal?: AbortSignal) {
    return apiFetch<VisualSession>(`${base(bookId)}/sessions/${id(sessionId)}/style`, { method: "PATCH", body: payload, signal });
  }
  setSceneSaved(bookId: string, sceneId: string, isSaved: boolean, signal?: AbortSignal) {
    return apiFetch<VisualScene>(`${base(bookId)}/scenes/${id(sceneId)}/save`, { method: "PATCH", body: { isSaved }, signal });
  }
  getSceneImage(bookId: string, sceneId: string, signal?: AbortSignal) {
    return apiFetchBlob(`${base(bookId)}/scenes/${id(sceneId)}/image`, { signal });
  }
  downloadSceneImage(bookId: string, sceneId: string, signal?: AbortSignal) {
    return apiFetchBlob(`${base(bookId)}/scenes/${id(sceneId)}/download`, { signal });
  }
  getCharacterPortrait(bookId: string, characterId: string, signal?: AbortSignal) {
    return apiFetchBlob(`${base(bookId)}/characters/${id(characterId)}/image`, { signal });
  }
}

export const visualReaderService = new VisualReaderRestService();
