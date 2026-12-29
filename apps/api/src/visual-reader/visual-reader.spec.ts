import { BadGatewayException, BadRequestException, HttpException, NotFoundException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EnvConfig } from '../config/env.schema.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { SarvamLlmService } from '../sarvam/llm/sarvam-llm.service.js';
import type { StorageService } from '../storage/storage.service.js';
import {
  detectImageFormatFromBytes,
  GeminiImageService,
} from './gemini-image.service.js';
import {
  buildBoundedChapterExcerpt,
  buildCharacterPortraitPrompt,
  buildChapterAnalysisMessages,
  buildSceneIllustrationPrompt,
  extractAndValidateChapterAnalysisJson,
} from './visual-prompt-builder.js';
import { VisualReaderRateLimiterService } from './visual-reader-rate-limiter.service.js';
import { deriveContiguousSceneSegmentIds, VisualReaderService } from './visual-reader.service.js';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const BOOK_ID = '22222222-2222-4222-8222-222222222222';
const CHAPTER_ID = '33333333-3333-4333-8333-333333333333';
const SESSION_ID = '44444444-4444-4444-8444-444444444444';
const SCENE_1_ID = '55555555-5555-4555-8555-555555555501';
const CHAR_1_ID = '66666666-6666-4666-8666-666666666601';
const SEGMENTS = [
  { id: '00000000-0000-4000-8000-000000000001' },
  { id: '00000000-0000-4000-8000-000000000002' },
  { id: '00000000-0000-4000-8000-000000000003' },
  { id: '00000000-0000-4000-8000-000000000004' },
];

const PNG_MAGIC = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(512, 1),
]);

function createMockConfig(overrides: Record<string, unknown> = {}) {
  const values: Record<string, unknown> = {
    GEMINI_API_KEY: 'test-gemini-key',
    GEMINI_BASE_URL: 'https://generativelanguage.googleapis.com/v1beta',
    GEMINI_IMAGE_MODEL: 'gemini-nano-banana-3',
    GEMINI_IMAGE_FALLBACK_MODELS: 'gemini-nano-banana-2.1,gemini-3.1-flash-image',
    GEMINI_REQUEST_TIMEOUT_MS: 30000,
    VISUAL_READER_RATE_LIMIT_MAX_REQUESTS: 15,
    VISUAL_READER_RATE_LIMIT_WINDOW_MS: 60000,
    VISUAL_READER_MAX_DAILY_IMAGES_PER_USER: 40,
    VISUAL_READER_MAX_CHARACTER_REFS_PER_CHAPTER: 3,
    ...overrides,
  };
  return {
    get: vi.fn((key: string) => values[key]),
  } as unknown as ConfigService<EnvConfig, true>;
}

describe('Visual Reader Prompt Builder & Validation', () => {
  it('derives a complete contiguous mapping from valid boundaries', () => {
    const mapping = deriveContiguousSceneSegmentIds(
      [
        { scene_number: 1, end_segment_index: 1 },
        { scene_number: 2, end_segment_index: 3 },
      ],
      SEGMENTS,
    );
    expect(mapping.get(1)).toEqual([SEGMENTS[0].id, SEGMENTS[1].id]);
    expect(mapping.get(2)).toEqual([SEGMENTS[2].id, SEGMENTS[3].id]);
  });

  it('normalizes overlapping boundaries with safe numeric diagnostics preserved by the error contract', () => {
    const mapping = deriveContiguousSceneSegmentIds([
      { scene_number: 1, end_segment_index: 2 },
      { scene_number: 2, end_segment_index: 3 },
    ], SEGMENTS);
    expect(mapping.get(2)).toEqual([SEGMENTS[3].id]);
  });

  it('rejects invalid, duplicate, decreasing, and out-of-range ending indexes', () => {
    expect(() => deriveContiguousSceneSegmentIds([{ scene_number: 1, end_segment_index: -1 }], SEGMENTS)).toThrow(/out-of-range/);
    expect(() => deriveContiguousSceneSegmentIds([{ scene_number: 1, end_segment_index: 4 }], SEGMENTS)).toThrow(/out-of-range/);
    expect(() => deriveContiguousSceneSegmentIds([
      { scene_number: 1, end_segment_index: 1 },
      { scene_number: 2, end_segment_index: 1 },
    ], SEGMENTS)).toThrow(/non-increasing/);
  });

  it('rejects the observed non-increasing ending-index sequence 8, 5', () => {
    const segments = Array.from({ length: 9 }, (_, index) => ({ id: `segment-${index}` }));
    expect(() => deriveContiguousSceneSegmentIds([
      { scene_number: 1, end_segment_index: 8 },
      { scene_number: 2, end_segment_index: 5 },
    ], segments)).toThrow(/non-increasing end_segment_index.*5 after 8/);
  });

  it('accepts adjacent non-overlapping boundaries', () => {
    const mapping = deriveContiguousSceneSegmentIds([
      { scene_number: 1, end_segment_index: 1 },
      { scene_number: 2, end_segment_index: 3 },
    ], SEGMENTS);
    expect(mapping.get(2)).toEqual([SEGMENTS[2].id, SEGMENTS[3].id]);
  });

  it('normalizes the observed shared-boundary overlap', () => {
    const segments = Array.from({ length: 15 }, (_, index) => ({ id: `00000000-0000-4000-8000-0000000000${String(index + 1).padStart(2, '0')}` }));
    const mapping = deriveContiguousSceneSegmentIds([
      { scene_number: 1, end_segment_index: 5 },
      { scene_number: 2, end_segment_index: 14 },
    ], segments);
    expect(mapping.get(2)).toEqual(segments.slice(6).map((segment) => segment.id));
  });

  it('normalizes a larger overlap while preserving the later end boundary', () => {
    const mapping = deriveContiguousSceneSegmentIds([
      { scene_number: 1, end_segment_index: 2 },
      { scene_number: 2, end_segment_index: 3 },
    ], SEGMENTS);
    expect(mapping.get(2)).toEqual([SEGMENTS[3].id]);
  });

  it('rejects a duplicate ending index that would make a scene empty', () => {
    expect(() => deriveContiguousSceneSegmentIds([
      { scene_number: 1, end_segment_index: 2 },
      { scene_number: 2, end_segment_index: 2 },
    ], SEGMENTS)).toThrow(/non-increasing/);
  });

  it.each([
    ['out of range index', [{ scene_number: 1, end_segment_index: 4 }]],
    ['duplicate index', [{ scene_number: 1, end_segment_index: 1 }, { scene_number: 2, end_segment_index: 1 }]],
    ['out of order scenes', [
      { scene_number: 2, end_segment_index: 1 },
      { scene_number: 1, end_segment_index: 3 },
    ]],
    ['missing final coverage', [{ scene_number: 1, end_segment_index: 2 }]],
  ])('rejects %s', (_label, scenes) => {
    expect(() => deriveContiguousSceneSegmentIds(scenes, SEGMENTS)).toThrow(BadRequestException);
  });

  it('parses fenced Sarvam JSON, normalizes character slugs, and sorts scenes chronologically', () => {
    const raw = `Here is your structured chapter breakdown:
\`\`\`json
{
  "book": { "title": "The Wonderful Wizard of Oz", "author": "L. Frank Baum" },
  "chapter": { "title": "Chapter I: The Cyclone", "summary": "A dark cyclone sweeps Dorothy and Toto away from the Kansas prairies.", "subject_type": "fiction" },
  "visual_direction": { "style": "Cinema", "lighting": "Stormy twilight", "colour_palette": "Slate grey, muted sepia, amber", "atmosphere": "Tense awe", },
  "characters": [
    { "name": "Dorothy Gale", "appearance": "Young prairie girl with braids", "clothing": "Blue and white gingham dress", "is_major": true }
  ],
  "locations": [
    { "id": "kansas_farm", "name": "Kansas Prairie Farmhouse", "description": "Weathered timber house on dry flatlands" }
  ],
  "scenes": [
    { "scene_number": 2, "title": "Inside the Rising House", "description": "Dorothy clings to Toto as winds howl outside.", "source_context": "She held Toto tightly as the house rose.", "end_segment_index": 1, "characters_present": ["Dorothy Gale"], "location_id": "kansas_farm", "image_prompt": "Inside tilting wooden parlor window" },
    { "scene_number": 1, "title": "Cyclone on the Horizon", "description": "Uncle Henry scans the darkening prairie sky.", "source_context": "A cyclone is coming, Em!", "end_segment_index": 0, "characters_present": ["Dorothy Gale"], "location_id": "kansas_farm", "image_prompt": "Wide prairie horizon with black funnel cloud" }
  ]
}
\`\`\``;

    const parsed = extractAndValidateChapterAnalysisJson(raw, {
      bookTitle: 'The Wonderful Wizard of Oz',
      bookAuthor: 'L. Frank Baum',
      chapterTitle: 'Chapter I: The Cyclone',
      expectedMinScenes: 2,
      expectedMaxScenes: 3,
    });

    expect(parsed.scenes).toHaveLength(2);
    expect(parsed.scenes[0].scene_number).toBe(1);
    expect(parsed.scenes[0].title).toBe('Cyclone on the Horizon');
    expect(parsed.scenes[1].scene_number).toBe(2);
    expect(parsed.characters[0].id).toBe('dorothy_gale');
  });

  it('throws CHAPTER_ANALYSIS_MALFORMED_JSON when Sarvam output is non-JSON text', () => {
    expect(() =>
      extractAndValidateChapterAnalysisJson('Sorry, I cannot process this.', {
        bookTitle: 'Book',
        bookAuthor: null,
        chapterTitle: 'Chapter 1',
        expectedMinScenes: 3,
        expectedMaxScenes: 3,
      }),
    ).toThrow(BadGatewayException);
  });

  it('condenses oversized chapters into opening, middle, and ending sections without silent truncation', () => {
    const longChapter = 'A'.repeat(12000) + 'MIDDLE_BEAT' + 'B'.repeat(12000) + 'ENDING_BEAT' + 'C'.repeat(6000);
    const bounded = buildBoundedChapterExcerpt(longChapter, 5000);
    expect(bounded.length).toBeLessThanOrEqual(5200);
    expect(bounded).toContain('[CHAPTER OPENING]');
    expect(bounded).toContain('[CHAPTER MIDDLE PASSAGE]');
    expect(bounded).toContain('[CHAPTER CLIMAX / ENDING]');
  });

  it('adapts non-fiction and science books away from fantasy tropes', () => {
    const prompt = buildSceneIllustrationPrompt({
      bookTitle: 'Brief Answers to Quantum Physics',
      bookAuthor: 'Dr. Researcher',
      bookGenre: 'Science',
      chapterTitle: 'The Double-Slit Experiment',
      subjectType: 'science',
      artStyle: 'FANTASY_CONCEPT_ART',
      visualDirection: null,
      scene: {
        sceneNumber: 1,
        title: 'Laboratory Interference Apparatus',
        description: 'Laser beam hits barrier slits producing interference bands.',
        sourceContext: 'Observed on the detector screen in the optics lab.',
        locationName: 'Optics Laboratory',
        locationDescription: 'Darkened university physics table',
        cameraDirection: 'Wide lens across optical bench',
        lighting: 'Dim ambient lab with laser glow',
        composition: 'Apparatus left to detector screen right',
        imagePrompt: 'Physics optics bench inside dark university laboratory',
        aspectRatio: '16:9',
      },
      characters: [],
    });

    expect(prompt).toContain('factual/educational/non-fiction');
    expect(prompt).toContain('zero invented mythical creatures');
    expect(prompt).toContain('NO embedded text');
  });

  it('includes reference image binding instructions in scene prompt when portraits exist', () => {
    const prompt = buildSceneIllustrationPrompt({
      bookTitle: 'Wizard of Oz',
      bookAuthor: 'L. Frank Baum',
      bookGenre: 'Fantasy',
      chapterTitle: 'The Cyclone',
      subjectType: 'fiction',
      artStyle: 'CINEMATIC_REALISM',
      visualDirection: {
        style: 'Cinematic Realism',
        lighting: 'Amber twilight',
        colour_palette: 'Slate and warm ochre',
        atmosphere: 'Dramatic tension',
      },
      scene: {
        sceneNumber: 1,
        title: 'Dorothy Watchful',
        description: 'Dorothy stands by the porch.',
        sourceContext: 'Dorothy looked toward the north sky.',
        locationName: 'Kansas Farmhouse',
        locationDescription: 'Small gray prairie house',
        cameraDirection: 'Medium wide shot',
        lighting: 'Storm light',
        composition: 'Rule of thirds',
        imagePrompt: 'Young girl standing near wooden porch facing grey sky',
        aspectRatio: '16:9',
      },
      characters: [
        {
          characterKey: 'dorothy',
          name: 'Dorothy',
          appearance: 'Young girl with brown braids',
          facialStructure: 'Soft oval face',
          complexion: 'Sun-kissed',
          hair: 'Two braids',
          approximateAge: '10',
          clothing: 'Blue and white gingham dress',
          bodyProportions: 'Slender child',
          distinctiveFeatures: 'Carrying Toto',
          accessories: 'Hair ribbons',
          hasReferenceImage: true,
        },
      ],
    });

    expect(prompt).toContain('Reference Image #1 is "Dorothy"');
    expect(prompt).toContain('preserve their exact facial structure');

    const analysisMsgs = buildChapterAnalysisMessages({
      bookTitle: 'Wizard of Oz',
      bookAuthor: 'L. Frank Baum',
      bookGenre: 'Fantasy',
      chapterTitle: 'Chapter I',
      chapterNumber: 1,
      chapterText: 'Dorothy lived in the midst of the great Kansas prairies.',
      sourceSegments: [{ id: SEGMENTS[0].id, text: 'Dorothy lived in the midst of the great Kansas prairies.' }],
      previousChapterContext: null,
      existingCharacters: [],
      artStyle: 'CINEMATIC_REALISM',
      sceneCount: 3,
    });
    expect(analysisMsgs[0].content).toContain('Select EXACTLY 3');
    expect(analysisMsgs[1].content).toContain(`[SEGMENT index=0 id=${SEGMENTS[0].id}]`);
    expect(analysisMsgs[1].content).toContain('Dorothy lived in the midst of the great Kansas prairies.');

    const portraitPrompt = buildCharacterPortraitPrompt({
      bookTitle: 'Wizard of Oz',
      bookAuthor: 'L. Frank Baum',
      bookGenre: 'Fantasy',
      subjectType: 'fiction',
      artStyle: 'CLASSICAL_ILLUSTRATION',
      visualDirection: null,
      character: {
        characterKey: 'dorothy',
        name: 'Dorothy',
        appearance: 'Girl in gingham dress',
        facialStructure: null,
        complexion: null,
        hair: null,
        approximateAge: null,
        clothing: 'Blue gingham',
        bodyProportions: null,
        distinctiveFeatures: null,
        accessories: null,
        hasReferenceImage: false,
      },
    });
    expect(portraitPrompt).toContain('NO text, NO typography');
  });
});

describe('GeminiImageService (Model Selection & Explicit Fallback)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('detects PNG, JPEG, and WebP formats by binary magic bytes', () => {
    expect(detectImageFormatFromBytes(PNG_MAGIC)).toEqual({
      mimeType: 'image/png',
      extension: 'png',
    });
    const fakeTiny = Buffer.from('not an image');
    expect(detectImageFormatFromBytes(fakeTiny)).toBeNull();
  });

  it('does NOT silently switch models on failure and surfaces explicit suggested fallbacks', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          error: { code: 429, message: 'Quota exceeded for gemini-nano-banana-3' },
        }),
        { status: 429, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const service = new GeminiImageService(createMockConfig());

    await expect(
      service.generateImage({
        prompt: 'A quiet village cottage at twilight',
        aspectRatio: '16:9',
        imageSize: '1K',
        userId: USER_ID,
        bookId: BOOK_ID,
        feature: 'VISUAL_SCENE',
      }),
    ).rejects.toMatchObject({
      status: 429,
      response: expect.objectContaining({
        code: 'GEMINI_RATE_LIMITED',
        failedModel: 'gemini-nano-banana-3',
        suggestedFallbackModels: expect.arrayContaining([
          'gemini-nano-banana-2.1',
          'gemini-3.1-flash-image',
        ]),
      }),
    });

    // Crucial: called only ONCE (no silent fallback request)
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toContain('/models/gemini-nano-banana-3:generateContent');
  });

  it('uses explicit fallback model only when caller explicitly requests it and attaches inlineData references', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          modelVersion: 'gemini-3.1-flash-image',
          candidates: [
            {
              finishReason: 'STOP',
              content: {
                parts: [
                  {
                    inlineData: {
                      mimeType: 'image/png',
                      data: PNG_MAGIC.toString('base64'),
                    },
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const service = new GeminiImageService(createMockConfig());
    const result = await service.generateImage({
      prompt: 'Scene with Dorothy',
      aspectRatio: '16:9',
      imageSize: '1K',
      allowExplicitFallback: true,
      fallbackModel: 'gemini-3.1-flash-image',
      referenceImages: [{ label: 'Dorothy', mimeType: 'image/png', data: PNG_MAGIC }],
      userId: USER_ID,
      bookId: BOOK_ID,
      feature: 'VISUAL_SCENE',
    });

    expect(result.modelUsed).toBe('gemini-3.1-flash-image');
    expect(result.mimeType).toBe('image/png');
    expect(fetchMock.mock.calls[0]?.[0]).toContain('/models/gemini-3.1-flash-image:generateContent');

    const sentBody = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)) as {
      contents: Array<{ parts: Array<Record<string, unknown>> }>;
    };
    expect(sentBody.contents[0].parts).toHaveLength(2);
    expect(sentBody.contents[0].parts[0]).toHaveProperty('inlineData');
  });
});

describe('VisualReaderService Security & Preservation', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects unauthorized access when book is unreadable by user', async () => {
    const mockPrisma = {
      ensureConfigured: vi.fn(),
      isDatabaseConfigured: vi.fn().mockReturnValue(true),
      book: {
        findFirst: vi.fn().mockResolvedValue(null),
      },
    } as unknown as PrismaService;

    const service = new VisualReaderService(
      mockPrisma,
      {} as StorageService,
      {} as SarvamLlmService,
      new GeminiImageService(createMockConfig()),
      new VisualReaderRateLimiterService(createMockConfig(), mockPrisma),
      createMockConfig(),
    );

    await expect(
      service.getContext(USER_ID, BOOK_ID, { chapterId: CHAPTER_ID }),
    ).rejects.toThrow(NotFoundException);
  });

  it('preserves existing scene imageStorageKey when regeneration fails upstream', async () => {
    const sceneUpdateMock = vi.fn();
    const existingStorageKey = `private/users/${USER_ID}/visual-reader/${BOOK_ID}/sessions/${SESSION_ID}/scene-1-old.png`;

    const existingSession = {
      id: SESSION_ID,
      userId: USER_ID,
      bookId: BOOK_ID,
      chapterId: CHAPTER_ID,
      chapterNumber: 1,
      chapterTitle: 'Chapter I',
      artStyle: 'CINEMATIC_REALISM',
      sceneCount: 3,
      resolution: 'RES_1K',
      status: 'COMPLETED',
      subjectType: 'fiction',
      chapterSummary: 'Summary',
      visualDirectionJson: null,
      locationsJson: [],
      analysisModel: 'sarvam-105b',
      imageModel: 'gemini-nano-banana-3',
      idempotencyKey: null,
      errorMessage: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      sessionCharacters: [
        {
          roleInChapter: 'Protagonist',
          sortOrder: 0,
          characterRef: {
            id: CHAR_1_ID,
            userId: USER_ID,
            bookId: BOOK_ID,
            firstSessionId: SESSION_ID,
            characterKey: 'dorothy',
            name: 'Dorothy',
            appearance: 'Young girl',
            facialStructure: null,
            complexion: null,
            hair: null,
            approximateAge: null,
            clothing: 'Blue gingham dress',
            bodyProportions: null,
            distinctiveFeatures: null,
            accessories: null,
            artStyle: 'CINEMATIC_REALISM',
            imageStorageKey: null,
            generationModel: null,
            generationStatus: 'PENDING',
            isMajorCharacter: true,
            errorMessage: null,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        },
      ],
      scenes: [
        {
          id: SCENE_1_ID,
          sessionId: SESSION_ID,
          sceneNumber: 1,
          title: 'Cyclone Approach',
          description: 'Storm clouds gather',
          sourceContext: 'Darkness settled over the plains.',
          locationId: 'kansas',
          locationName: 'Kansas',
          locationDescription: 'Flat prairie',
          characterKeys: ['dorothy'],
          characterNames: ['Dorothy'],
          cameraDirection: 'Wide shot',
          lighting: 'Twilight',
          composition: 'Balanced',
          imagePrompt: 'Prairie storm',
          aspectRatio: '16:9',
          imageSize: '1K',
          artStyleOverride: null,
          imageStorageKey: existingStorageKey,
          generationModel: 'gemini-nano-banana-3',
          generationStatus: 'COMPLETED',
          isSaved: false,
          savedAt: null,
          errorMessage: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
    };

    const mockPrisma = {
      ensureConfigured: vi.fn(),
      isDatabaseConfigured: vi.fn().mockReturnValue(true),
      book: {
        findFirst: vi.fn().mockResolvedValue({
          id: BOOK_ID,
          userId: USER_ID,
          title: 'Wizard of Oz',
          author: 'L. Frank Baum',
          genre: 'Fantasy',
          licenseInfo: 'Public Domain',
          source: 'CATALOGUE',
          catalogueStatus: 'PUBLISHED',
          accessTier: 'FREE',
          coverUrl: null,
        }),
      },
      visualSession: {
        findFirst: vi.fn().mockResolvedValue(existingSession),
        update: vi.fn(),
      },
      visualScene: {
        update: sceneUpdateMock,
        findMany: vi.fn().mockResolvedValue([]),
      },
      aiGenerationLog: {
        count: vi.fn().mockResolvedValue(0),
        create: vi.fn(),
      },
    } as unknown as PrismaService;

    const failingGemini = {
      resolveRequestedModel: vi.fn().mockReturnValue('gemini-nano-banana-3'),
      generateImage: vi.fn().mockRejectedValue(
        new HttpException(
          {
            code: 'GEMINI_RATE_LIMITED',
            message: 'Rate limited',
            failedModel: 'gemini-nano-banana-3',
            suggestedFallbackModels: ['gemini-nano-banana-2.1'],
          },
          429,
        ),
      ),
    } as unknown as GeminiImageService;

    const service = new VisualReaderService(
      mockPrisma,
      {} as StorageService,
      {} as SarvamLlmService,
      failingGemini,
      new VisualReaderRateLimiterService(createMockConfig(), mockPrisma),
      createMockConfig(),
    );

    await expect(
      service.generateSceneImage(USER_ID, BOOK_ID, SESSION_ID, SCENE_1_ID, {}),
    ).rejects.toMatchObject({ status: 429 });

    // Crucial: visualScene.update must NOT overwrite or mark FAILED when an existing image was present!
    expect(sceneUpdateMock).not.toHaveBeenCalled();
  });

  it('rejects requests exceeding daily user quota before invoking Gemini', async () => {
    const mockPrisma = {
      ensureConfigured: vi.fn(),
      isDatabaseConfigured: vi.fn().mockReturnValue(true),
      book: {
        findFirst: vi.fn().mockResolvedValue({
          id: BOOK_ID,
          userId: USER_ID,
          title: 'Wizard of Oz',
          author: 'L. Frank Baum',
          genre: 'Fantasy',
          licenseInfo: 'Public Domain',
          source: 'CATALOGUE',
          catalogueStatus: 'PUBLISHED',
          accessTier: 'FREE',
          coverUrl: null,
        }),
      },
      aiGenerationLog: {
        count: vi.fn().mockResolvedValue(40),
      },
    } as unknown as PrismaService;

    const generateImageSpy = vi.fn();
    const service = new VisualReaderService(
      mockPrisma,
      {} as StorageService,
      {} as SarvamLlmService,
      { generateImage: generateImageSpy } as unknown as GeminiImageService,
      new VisualReaderRateLimiterService(createMockConfig(), mockPrisma),
      createMockConfig(),
    );

    await expect(
      service.generateSceneImage(USER_ID, BOOK_ID, SESSION_ID, SCENE_1_ID, {}),
    ).rejects.toThrow(HttpException);
    expect(generateImageSpy).not.toHaveBeenCalled();
  });

  it('rejects chapters without readable story text cleanly', async () => {
    const mockPrisma = {
      ensureConfigured: vi.fn(),
      isDatabaseConfigured: vi.fn().mockReturnValue(true),
      book: {
        findFirst: vi.fn().mockResolvedValue({
          id: BOOK_ID,
          userId: USER_ID,
          title: 'Empty Book',
          author: null,
          genre: null,
          licenseInfo: null,
          source: 'PERSONAL',
          catalogueStatus: null,
          accessTier: 'FREE',
          coverUrl: null,
        }),
      },
      chapter: {
        findFirst: vi.fn().mockResolvedValue(null),
      },
      textSegment: {
        findMany: vi.fn().mockResolvedValue([]),
      },
    } as unknown as PrismaService;

    const service = new VisualReaderService(
      mockPrisma,
      {} as StorageService,
      {} as SarvamLlmService,
      new GeminiImageService(createMockConfig()),
      new VisualReaderRateLimiterService(createMockConfig(), mockPrisma),
      createMockConfig(),
    );

    await expect(
      service.analyzeChapter(USER_ID, BOOK_ID, { chapterNumber: 1, artStyle: 'CINEMATIC_REALISM', sceneCount: 3, resolution: '1K', forceNew: false }),
    ).rejects.toThrow(BadRequestException);
  });
});
