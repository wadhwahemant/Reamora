export type VisualArtStyle = "CINEMATIC_REALISM" | "CLASSICAL_ILLUSTRATION" | "FANTASY_CONCEPT_ART" | "HISTORICAL_PAINTING";
export type VisualResolution = "1K" | "2K";
export type VisualAspectRatio = "16:9" | "2:3";
export type VisualGenerationStatus = "PENDING" | "GENERATING" | "COMPLETED" | "FAILED";
export type VisualSessionStatus = "ANALYZING" | "READY_FOR_GENERATION" | "GENERATING_REFS" | "GENERATING_SCENES" | "COMPLETED" | "PARTIAL" | "FAILED";

export interface VisualCharacterReference {
  id: string; bookId: string; characterKey: string; name: string; appearance: string;
  facialStructure: string | null; complexion: string | null; hair: string | null;
  approximateAge: string | null; clothing: string; bodyProportions: string | null;
  distinctiveFeatures: string | null; accessories: string | null; roleInChapter: string | null;
  artStyle: VisualArtStyle; isMajorCharacter: boolean; generationStatus: VisualGenerationStatus;
  generationModel: string | null; imageUrl: string | null; errorMessage: string | null;
  createdAt: string; updatedAt: string;
}

export interface VisualScene {
  id: string; sessionId: string; sceneNumber: number; title: string; description: string;
  sourceContext: string; sourceSegmentIds: string[]; locationId: string | null;
  locationName: string | null; locationDescription: string | null; characterKeys: string[];
  characterNames: string[]; cameraDirection: string; lighting: string; composition: string;
  aspectRatio: VisualAspectRatio; imageSize: VisualResolution;
  artStyleOverride: VisualArtStyle | null; generationModel: string | null;
  generationStatus: VisualGenerationStatus; imageUrl: string | null; downloadPath: string;
  isSaved: boolean; savedAt: string | null; errorMessage: string | null;
  createdAt: string; updatedAt: string;
}

export interface VisualSession {
  id: string; bookId: string; chapterId: string | null; chapterNumber: number; chapterTitle: string;
  artStyle: VisualArtStyle; sceneCount: number; maxScenesPerChapter: number;
  resolution: VisualResolution; status: VisualSessionStatus; subjectType: string;
  chapterSummary: string | null;
  visualDirection: { style: string; lighting: string; colour_palette: string; atmosphere: string } | null;
  locations: Array<{ id: string; name: string; description: string }>;
  analysisModel: string | null; imageModel: string; errorMessage: string | null;
  characters: VisualCharacterReference[]; scenes: VisualScene[]; aiNotice: string;
  createdAt: string; updatedAt: string;
}

export interface VisualReaderContext {
  book: { id: string; title: string; author: string | null; genre: string | null; licenseInfo: string | null; source: "PERSONAL" | "CATALOGUE"; coverUrl: string | null };
  chapter: { chapterId: string | null; chapterNumber: number; chapterTitle: string; summaryPreview: string; wordCount: number; isNonFictionOrEducational: boolean };
  activeSession: VisualSession | null;
  previousSessions: Array<{ id: string; artStyle: VisualArtStyle; sceneCount: number; completedScenes: number; status: string; imageModel: string; createdAt: string; updatedAt: string }>;
  bookCharacters: VisualCharacterReference[];
  modelConfig: { configuredModel: string; preferredModel: string; alternativeModel: string; fallbackModel: string; supportedModels: readonly string[]; geminiConfigured: boolean };
  usage: { dailyImagesGenerated: number; dailyImageLimit: number; remainingDailyImages: number; maxScenesPerChapter: number };
  aiNotice: string;
}

export interface AnalyzeChapterRequest { chapterId?: string; chapterNumber?: number; chapterTitle?: string; artStyle?: VisualArtStyle; sceneCount?: number; resolution?: VisualResolution; imageModel?: string; idempotencyKey?: string; forceNew?: boolean }
export interface GenerateCharacterReferenceRequest { imageModel?: string; fallbackModel?: string; allowExplicitFallback?: boolean; idempotencyKey?: string }
export interface GenerateSceneImageRequest { aspectRatio?: VisualAspectRatio; resolution?: VisualResolution; artStyleOverride?: VisualArtStyle; imageModel?: string; fallbackModel?: string; allowExplicitFallback?: boolean; idempotencyKey?: string }
export interface ExpandSessionScenesRequest { targetSceneCount: number; idempotencyKey?: string }
export interface UpdateSessionStyleRequest { artStyle: VisualArtStyle; scope?: "all" | "selected" | "new_session"; selectedSceneIds?: string[]; idempotencyKey?: string }
