import { z } from 'zod';

export const VISUAL_ART_STYLES = [
  'CINEMATIC_REALISM',
  'CLASSICAL_ILLUSTRATION',
  'FANTASY_CONCEPT_ART',
  'HISTORICAL_PAINTING',
] as const;

export type VisualArtStyleValue = (typeof VISUAL_ART_STYLES)[number];

export const VISUAL_RESOLUTIONS = ['RES_1K', 'RES_2K'] as const;
export type VisualResolutionValue = (typeof VISUAL_RESOLUTIONS)[number];

export const VISUAL_ASPECT_RATIOS = ['16:9', '2:3'] as const;
export type VisualAspectRatioValue = (typeof VISUAL_ASPECT_RATIOS)[number];

export const SUPPORTED_GEMINI_IMAGE_MODELS = [
  'gemini-nano-banana-3',
  'gemini-nano-banana-2.1',
  'gemini-3.1-flash-image',
] as const;

export const MAX_SCENES_PER_CHAPTER = 5;
export const DEFAULT_SCENES_PER_CHAPTER = 3;

export const ART_STYLE_DEFINITIONS: Record<
  VisualArtStyleValue,
  {
    id: VisualArtStyleValue;
    label: string;
    tagline: string;
    promptDirective: string;
    nonFictionDirective: string;
  }
> = {
  CINEMATIC_REALISM: {
    id: 'CINEMATIC_REALISM',
    label: 'Cinematic Realism',
    tagline: 'Photorealistic framing, natural textures, filmic lighting',
    promptDirective:
      'Photorealistic cinema-grade film still, natural depth of field, authentic physical textures, physically motivated natural lighting, nuanced skin tones and believable wardrobe, 35mm anamorphic lens clarity.',
    nonFictionDirective:
      'Authentic documentary photography and realistic historical/scientific environment reconstruction, natural balanced lighting, accurate period and technical details, clear educational framing.',
  },
  CLASSICAL_ILLUSTRATION: {
    id: 'CLASSICAL_ILLUSTRATION',
    label: 'Classical Illustration',
    tagline: 'Fine literary book plate, painterly ink and gouache craft',
    promptDirective:
      'Traditional heirloom illustrated hardcover edition plate, delicate ink linework layered with rich gouache and watercolor washes, fine paper grain texture, timeless literary storybook composition.',
    nonFictionDirective:
      'Museum-grade botanical, scientific, or historical copperplate/watercolor book illustration aesthetic, crisp observational accuracy, harmonious restrained palette, no fictional ornamentation.',
  },
  FANTASY_CONCEPT_ART: {
    id: 'FANTASY_CONCEPT_ART',
    label: 'Fantasy Concept Art',
    tagline: 'Lush atmospheric world-building and imaginative scale',
    promptDirective:
      'Masterwork painterly concept art for a grand literary world, rich atmospheric perspective, evocative environmental storytelling, nuanced volumetric illumination, cohesive palette and architectural grandeur.',
    nonFictionDirective:
      'Immersive visual-essay concept artwork depicting the real subject, environment, or historical setting clearly and accurately with dramatic atmospheric depth and zero invented mythical creatures.',
  },
  HISTORICAL_PAINTING: {
    id: 'HISTORICAL_PAINTING',
    label: 'Historical Painting',
    tagline: 'Oil-on-canvas tonal mastery and period-accurate detail',
    promptDirective:
      'Classical museum oil painting aesthetic, period-accurate tailoring and historical architecture, rich chiaroscuro brushwork, authentic natural pigment warmth, dignified classical composition.',
    nonFictionDirective:
      'Authentic historical oil painting reconstruction faithful to the documented era, architecture, attire, tools, and scholarly context described in the chapter.',
  },
};

export const visualBookIdParamSchema = z.uuid({ message: 'bookId must be a valid UUID.' });
export const visualSessionIdParamSchema = z.uuid({ message: 'sessionId must be a valid UUID.' });
export const visualSceneIdParamSchema = z.uuid({ message: 'sceneId must be a valid UUID.' });
export const visualCharacterIdParamSchema = z.uuid({ message: 'characterId must be a valid UUID.' });

export const getVisualContextQuerySchema = z.object({
  chapterId: z.uuid().optional(),
  chapterNumber: z.coerce.number().int().min(1).max(5000).optional(),
});

export type GetVisualContextQuery = z.infer<typeof getVisualContextQuerySchema>;

export const analyzeChapterRequestSchema = z.object({
  chapterId: z.uuid().optional(),
  chapterNumber: z.coerce.number().int().min(1).max(5000).optional(),
  chapterTitle: z.string().trim().min(1).max(500).optional(),
  artStyle: z.enum(VISUAL_ART_STYLES).default('CINEMATIC_REALISM'),
  sceneCount: z.coerce.number().int().min(3).max(MAX_SCENES_PER_CHAPTER).default(DEFAULT_SCENES_PER_CHAPTER),
  resolution: z.enum(['1K', '2K']).default('1K'),
  imageModel: z.string().trim().min(1).max(128).optional(),
  idempotencyKey: z.string().trim().min(8).max(128).optional(),
  forceNew: z.boolean().default(false),
});

export type AnalyzeChapterRequestInput = z.infer<typeof analyzeChapterRequestSchema>;

export const generateCharacterReferenceSchema = z.object({
  imageModel: z.string().trim().min(1).max(128).optional(),
  fallbackModel: z.string().trim().min(1).max(128).optional(),
  allowExplicitFallback: z.boolean().default(false),
  idempotencyKey: z.string().trim().min(8).max(128).optional(),
});

export type GenerateCharacterReferenceInput = z.infer<typeof generateCharacterReferenceSchema>;

export const generateSceneImageSchema = z.object({
  aspectRatio: z.enum(VISUAL_ASPECT_RATIOS).optional(),
  resolution: z.enum(['1K', '2K']).optional(),
  artStyleOverride: z.enum(VISUAL_ART_STYLES).optional(),
  imageModel: z.string().trim().min(1).max(128).optional(),
  fallbackModel: z.string().trim().min(1).max(128).optional(),
  allowExplicitFallback: z.boolean().default(false),
  idempotencyKey: z.string().trim().min(8).max(128).optional(),
});

export type GenerateSceneImageInput = z.infer<typeof generateSceneImageSchema>;

export const expandSessionScenesSchema = z.object({
  targetSceneCount: z.coerce.number().int().min(4).max(MAX_SCENES_PER_CHAPTER),
  idempotencyKey: z.string().trim().min(8).max(128).optional(),
});

export type ExpandSessionScenesInput = z.infer<typeof expandSessionScenesSchema>;

export const updateSessionStyleSchema = z.object({
  artStyle: z.enum(VISUAL_ART_STYLES),
  scope: z.enum(['all', 'selected', 'new_session']).default('new_session'),
  selectedSceneIds: z.array(z.uuid()).max(MAX_SCENES_PER_CHAPTER).optional(),
  idempotencyKey: z.string().trim().min(8).max(128).optional(),
});

export type UpdateSessionStyleInput = z.infer<typeof updateSessionStyleSchema>;

export const saveSceneSchema = z.object({
  isSaved: z.boolean(),
});

export type SaveSceneInput = z.infer<typeof saveSceneSchema>;

export const analyzedVisualDirectionSchema = z.object({
  style: z.string().trim().min(1).max(500).default('Atmospheric storytelling'),
  lighting: z.string().trim().min(1).max(500).default('Balanced natural directional light'),
  colour_palette: z.string().trim().min(1).max(500).default('Rich natural literary tones'),
  atmosphere: z.string().trim().min(1).max(500).default('Grounded narrative immersion'),
});

export const analyzedCharacterSchema = z.object({
  id: z.string().trim().min(1).max(120).optional(),
  name: z.string().trim().min(1).max(200),
  appearance: z.string().trim().min(1).max(1000).default('Consistent literary appearance based on chapter context'),
  facial_structure: z.string().trim().max(400).optional().default(''),
  complexion: z.string().trim().max(300).optional().default(''),
  hair: z.string().trim().max(300).optional().default(''),
  approximate_age: z.string().trim().max(120).optional().default(''),
  clothing: z.string().trim().min(1).max(800).default('Period and setting appropriate attire'),
  body_proportions: z.string().trim().max(300).optional().default(''),
  distinctive_features: z.string().trim().max(600).optional().default(''),
  accessories: z.string().trim().max(400).optional().default(''),
  role_in_chapter: z.string().trim().max(300).optional().default(''),
  is_major: z.boolean().optional().default(true),
});

export const analyzedLocationSchema = z.object({
  id: z.string().trim().min(1).max(120).optional(),
  name: z.string().trim().min(1).max(250),
  description: z.string().trim().min(1).max(1000),
});

export const analyzedSceneSchema = z.object({
  scene_number: z.coerce.number().int().min(1).max(MAX_SCENES_PER_CHAPTER),
  title: z.string().trim().min(1).max(300),
  description: z.string().trim().min(1).max(1200),
  source_context: z.string().trim().min(1).max(1200),
  end_segment_index: z.coerce.number().int().min(0).max(100000),
  characters_present: z.array(z.string().trim().min(1).max(200)).max(12).default([]),
  location_id: z.string().trim().max(120).optional().default(''),
  camera_direction: z.string().trim().min(1).max(600).default('Medium wide cinematic shot at eye level'),
  lighting: z.string().trim().min(1).max(500).default('Cohesive chapter lighting'),
  composition: z.string().trim().min(1).max(600).default('Rule-of-thirds narrative composition with clear focal subject'),
  recommended_aspect_ratio: z.enum(VISUAL_ASPECT_RATIOS).optional().default('16:9'),
  image_prompt: z.string().trim().min(1).max(2400),
});

export const chapterAnalysisPayloadSchema = z.object({
  book: z
    .object({
      title: z.string().trim().max(500).optional().default(''),
      author: z.string().trim().max(255).optional().default(''),
    })
    .optional()
    .default({ title: '', author: '' }),
  chapter: z.object({
    title: z.string().trim().min(1).max(500),
    summary: z.string().trim().min(1).max(2000),
    subject_type: z
      .enum(['fiction', 'non_fiction', 'science', 'education', 'history', 'biography'])
      .optional()
      .default('fiction'),
  }),
  visual_direction: analyzedVisualDirectionSchema,
  characters: z.array(analyzedCharacterSchema).max(10).default([]),
  locations: z.array(analyzedLocationSchema).max(10).default([]),
  scenes: z.array(analyzedSceneSchema).min(1).max(MAX_SCENES_PER_CHAPTER),
});

export type AnalyzedCharacter = z.infer<typeof analyzedCharacterSchema>;
export type AnalyzedLocation = z.infer<typeof analyzedLocationSchema>;
export type AnalyzedScene = z.infer<typeof analyzedSceneSchema>;
export type ChapterAnalysisPayload = z.infer<typeof chapterAnalysisPayloadSchema>;

export interface VisualCharacterReferenceDto {
  id: string;
  bookId: string;
  characterKey: string;
  name: string;
  appearance: string;
  facialStructure: string | null;
  complexion: string | null;
  hair: string | null;
  approximateAge: string | null;
  clothing: string;
  bodyProportions: string | null;
  distinctiveFeatures: string | null;
  accessories: string | null;
  roleInChapter: string | null;
  artStyle: VisualArtStyleValue;
  isMajorCharacter: boolean;
  generationStatus: 'PENDING' | 'GENERATING' | 'COMPLETED' | 'FAILED';
  generationModel: string | null;
  imageUrl: string | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface VisualSceneDto {
  id: string;
  sessionId: string;
  sceneNumber: number;
  title: string;
  description: string;
  sourceContext: string;
  sourceSegmentIds: string[];
  locationId: string | null;
  locationName: string | null;
  locationDescription: string | null;
  characterKeys: string[];
  characterNames: string[];
  cameraDirection: string;
  lighting: string;
  composition: string;
  aspectRatio: VisualAspectRatioValue;
  imageSize: '1K' | '2K';
  artStyleOverride: VisualArtStyleValue | null;
  generationModel: string | null;
  generationStatus: 'PENDING' | 'GENERATING' | 'COMPLETED' | 'FAILED';
  imageUrl: string | null;
  downloadPath: string;
  isSaved: boolean;
  savedAt: string | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface VisualSessionDto {
  id: string;
  bookId: string;
  chapterId: string | null;
  chapterNumber: number;
  chapterTitle: string;
  artStyle: VisualArtStyleValue;
  sceneCount: number;
  maxScenesPerChapter: number;
  resolution: '1K' | '2K';
  status:
    | 'ANALYZING'
    | 'READY_FOR_GENERATION'
    | 'GENERATING_REFS'
    | 'GENERATING_SCENES'
    | 'COMPLETED'
    | 'PARTIAL'
    | 'FAILED';
  subjectType: string;
  chapterSummary: string | null;
  visualDirection: {
    style: string;
    lighting: string;
    colour_palette: string;
    atmosphere: string;
  } | null;
  locations: Array<{ id: string; name: string; description: string }>;
  analysisModel: string | null;
  imageModel: string;
  errorMessage: string | null;
  characters: VisualCharacterReferenceDto[];
  scenes: VisualSceneDto[];
  aiNotice: string;
  createdAt: string;
  updatedAt: string;
}

export interface VisualReaderChapterMeta {
  chapterId: string | null;
  chapterNumber: number;
  chapterTitle: string;
  summaryPreview: string;
  wordCount: number;
  isNonFictionOrEducational: boolean;
}

export interface VisualReaderUsageSummary {
  dailyImagesGenerated: number;
  dailyImageLimit: number;
  remainingDailyImages: number;
  maxScenesPerChapter: number;
}

export interface VisualReaderContextResponse {
  book: {
    id: string;
    title: string;
    author: string | null;
    genre: string | null;
    licenseInfo: string | null;
    source: 'PERSONAL' | 'CATALOGUE';
    coverUrl: string | null;
  };
  chapter: VisualReaderChapterMeta;
  activeSession: VisualSessionDto | null;
  previousSessions: Array<{
    id: string;
    artStyle: VisualArtStyleValue;
    sceneCount: number;
    completedScenes: number;
    status: string;
    imageModel: string;
    createdAt: string;
    updatedAt: string;
  }>;
  bookCharacters: VisualCharacterReferenceDto[];
  modelConfig: {
    configuredModel: string;
    preferredModel: string;
    alternativeModel: string;
    fallbackModel: string;
    supportedModels: readonly string[];
    geminiConfigured: boolean;
  };
  usage: VisualReaderUsageSummary;
  aiNotice: string;
}

export const VISUAL_READER_AI_NOTICE =
  'AI-generated visual interpretation created with Sarvam 105B narrative analysis and Google Gemini imagery. Illustrations are artistic companions inspired by the chapter text and are not original author artwork.';

export function slugifyCharacterKey(rawName: string): string {
  const normalized = rawName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return (normalized || 'character').slice(0, 120);
}

export function isEducationalOrNonFictionBook(
  genre: string | null | undefined,
  subjectType?: string | null,
): boolean {
  if (
    subjectType &&
    ['non_fiction', 'science', 'education', 'history', 'biography'].includes(subjectType)
  ) {
    return true;
  }
  const g = (genre ?? '').toLowerCase();
  return /\b(science|education|non-?fiction|textbook|history|biography|memoir|philosophy|engineering|mathematics|physics|biology|medicine|technology|business|economics)\b/.test(
    g,
  );
}
