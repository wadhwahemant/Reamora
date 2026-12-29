import { BadGatewayException } from '@nestjs/common';
import {
  ART_STYLE_DEFINITIONS,
  type ChapterAnalysisPayload,
  chapterAnalysisPayloadSchema,
  isEducationalOrNonFictionBook,
  MAX_SCENES_PER_CHAPTER,
  slugifyCharacterKey,
  type VisualArtStyleValue,
} from './visual-reader.schemas.js';

export interface ChapterCharacterMemoryHint {
  characterKey: string;
  name: string;
  appearance: string;
  clothing: string;
  distinctiveFeatures?: string | null;
}

export interface ChapterPromptContext {
  bookTitle: string;
  bookAuthor: string | null;
  bookGenre: string | null;
  chapterTitle: string;
  chapterNumber: number;
  chapterText: string;
  sourceSegments: Array<{ id: string; text: string }>;
  previousChapterContext: string | null;
  existingCharacters: ChapterCharacterMemoryHint[];
  artStyle: VisualArtStyleValue;
  sceneCount: number;
}

export interface ScenePromptCharacterInput {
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
  hasReferenceImage: boolean;
}

const MAX_CHAPTER_ANALYSIS_CHARS = 26_000;

/**
 * Condenses oversized chapters while preserving opening, pivotal middle, and closing
 * passages so Sarvam 105B retains chronological narrative coverage without exceeding context budgets.
 */
export function buildBoundedChapterExcerpt(rawText: string, maxChars = MAX_CHAPTER_ANALYSIS_CHARS): string {
  const cleaned = rawText.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (cleaned.length <= maxChars) {
    return cleaned;
  }

  const chunk = Math.floor((maxChars - 240) / 3);
  const startPart = cleaned.slice(0, chunk);
  const midStart = Math.max(chunk, Math.floor(cleaned.length / 2 - chunk / 2));
  const midPart = cleaned.slice(midStart, midStart + chunk);
  const endPart = cleaned.slice(cleaned.length - chunk);

  return [
    '[CHAPTER OPENING]',
    startPart,
    '[CHAPTER MIDDLE PASSAGE]',
    midPart,
    '[CHAPTER CLIMAX / ENDING]',
    endPart,
  ].join('\n\n');
}

export function extractAndValidateChapterAnalysisJson(
  rawContent: string,
  defaults: {
    bookTitle: string;
    bookAuthor: string | null;
    chapterTitle: string;
    expectedMinScenes: number;
    expectedMaxScenes: number;
  },
): ChapterAnalysisPayload {
  const candidates: string[] = [];
  const trimmed = rawContent.trim();
  candidates.push(trimmed);

  const fencedMatches = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/gi) ?? [];
  for (const block of fencedMatches) {
    const inner = block.replace(/^```(?:json)?\s*/i, '').replace(/```$/i, '').trim();
    if (inner) candidates.push(inner);
  }

  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    candidates.push(trimmed.slice(firstBrace, lastBrace + 1));
  }

  let parsedRaw: Record<string, unknown> | null = null;
  for (const candidate of candidates) {
    const sanitized = candidate
      .replace(/,\s*([}\]])/g, '$1')
      .replace(/^\uFEFF/, '');
    try {
      const value = JSON.parse(sanitized) as unknown;
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        parsedRaw = value as Record<string, unknown>;
        break;
      }
    } catch {
      // Try next extracted JSON candidate
    }
  }

  if (!parsedRaw) {
    throw new BadGatewayException({
      code: 'CHAPTER_ANALYSIS_MALFORMED_JSON',
      message: 'Sarvam 105B did not return valid structured JSON for this chapter. Please retry.',
    });
  }

  const normalized = normalizeRawAnalysisObject(parsedRaw, defaults);
  const result = chapterAnalysisPayloadSchema.safeParse(normalized);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new BadGatewayException({
      code: 'CHAPTER_ANALYSIS_VALIDATION_FAILED',
      message: `Chapter visual blueprint failed validation (${issues}). Please retry.`,
    });
  }

  // Sort strictly by scene_number ascending & re-index sequentially 1..N
  const sortedScenes = [...result.data.scenes]
    .sort((a, b) => a.scene_number - b.scene_number)
    .slice(0, defaults.expectedMaxScenes)
    .map((scene, idx) => ({
      ...scene,
      scene_number: idx + 1,
    }));

  if (sortedScenes.length === 0) {
    throw new BadGatewayException({
      code: 'CHAPTER_ANALYSIS_NO_SCENES',
      message: 'Chapter analysis produced no visualizable scenes. Please try a story chapter.',
    });
  }

  return {
    ...result.data,
    scenes: sortedScenes,
  };
}

function normalizeRawAnalysisObject(
  raw: Record<string, unknown>,
  defaults: {
    bookTitle: string;
    bookAuthor: string | null;
    chapterTitle: string;
  },
): Record<string, unknown> {
  const bookObj =
    raw.book && typeof raw.book === 'object' ? (raw.book as Record<string, unknown>) : {};
  const chapterObj =
    raw.chapter && typeof raw.chapter === 'object' ? (raw.chapter as Record<string, unknown>) : {};
  const vdObj =
    raw.visual_direction && typeof raw.visual_direction === 'object'
      ? (raw.visual_direction as Record<string, unknown>)
      : {};

  const rawChars = Array.isArray(raw.characters) ? raw.characters : [];
  const rawLocs = Array.isArray(raw.locations) ? raw.locations : [];
  const rawScenes = Array.isArray(raw.scenes) ? raw.scenes : [];

  const normalizedChars = rawChars
    .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
    .map((c) => {
      const name = typeof c.name === 'string' && c.name.trim() ? c.name.trim() : 'Unnamed Character';
      return {
        ...c,
        id:
          typeof c.id === 'string' && c.id.trim()
            ? slugifyCharacterKey(c.id)
            : slugifyCharacterKey(name),
        name,
        appearance:
          typeof c.appearance === 'string' && c.appearance.trim()
            ? c.appearance.trim()
            : 'Grounded narrative appearance consistent with chapter details',
        clothing:
          typeof c.clothing === 'string' && c.clothing.trim()
            ? c.clothing.trim()
            : 'Period and scene appropriate attire matching the chapter setting',
      };
    });

  const normalizedLocs = rawLocs
    .filter((l): l is Record<string, unknown> => Boolean(l && typeof l === 'object'))
    .map((l, idx) => {
      const name =
        typeof l.name === 'string' && l.name.trim() ? l.name.trim() : `Location ${idx + 1}`;
      return {
        id:
          typeof l.id === 'string' && l.id.trim()
            ? slugifyCharacterKey(l.id)
            : slugifyCharacterKey(name),
        name,
        description:
          typeof l.description === 'string' && l.description.trim()
            ? l.description.trim()
            : name,
      };
    });

  const normalizedScenes = rawScenes
    .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
    .map((s, idx) => ({
      scene_number:
        typeof s.scene_number === 'number' || typeof s.scene_number === 'string'
          ? s.scene_number
          : idx + 1,
      title:
        typeof s.title === 'string' && s.title.trim()
          ? s.title.trim()
          : `Scene ${idx + 1}`,
      description:
        typeof s.description === 'string' && s.description.trim()
          ? s.description.trim()
          : typeof s.title === 'string'
            ? s.title.trim()
            : `Visual moment ${idx + 1}`,
      source_context:
        typeof s.source_context === 'string' && s.source_context.trim()
          ? s.source_context.trim()
          : typeof s.description === 'string'
            ? s.description.trim()
            : 'Grounded directly in chapter events',
      end_segment_index: s.end_segment_index,
      characters_present: Array.isArray(s.characters_present)
        ? s.characters_present
            .map((entry) => (typeof entry === 'string' ? entry.trim() : ''))
            .filter(Boolean)
        : [],
      location_id: typeof s.location_id === 'string' ? s.location_id.trim() : '',
      camera_direction:
        typeof s.camera_direction === 'string' && s.camera_direction.trim()
          ? s.camera_direction.trim()
          : 'Medium wide cinematic framing at eye level',
      lighting:
        typeof s.lighting === 'string' && s.lighting.trim()
          ? s.lighting.trim()
          : 'Natural atmospheric lighting matched to chapter mood',
      composition:
        typeof s.composition === 'string' && s.composition.trim()
          ? s.composition.trim()
          : 'Balanced foreground subject with clear environmental depth',
      recommended_aspect_ratio:
        s.recommended_aspect_ratio === '2:3' ? '2:3' : '16:9',
      image_prompt:
        typeof s.image_prompt === 'string' && s.image_prompt.trim()
          ? s.image_prompt.trim()
          : typeof s.description === 'string'
            ? s.description.trim()
            : `Illustration of ${defaults.chapterTitle}`,
    }));

  const rawSubject =
    typeof chapterObj.subject_type === 'string'
      ? chapterObj.subject_type.trim().toLowerCase()
      : 'fiction';
  const validSubject = [
    'fiction',
    'non_fiction',
    'science',
    'education',
    'history',
    'biography',
  ].includes(rawSubject)
    ? rawSubject
    : 'fiction';

  return {
    book: {
      title:
        typeof bookObj.title === 'string' && bookObj.title.trim()
          ? bookObj.title.trim()
          : defaults.bookTitle,
      author:
        typeof bookObj.author === 'string' && bookObj.author.trim()
          ? bookObj.author.trim()
          : (defaults.bookAuthor ?? ''),
    },
    chapter: {
      title:
        typeof chapterObj.title === 'string' && chapterObj.title.trim()
          ? chapterObj.title.trim()
          : defaults.chapterTitle,
      summary:
        typeof chapterObj.summary === 'string' && chapterObj.summary.trim()
          ? chapterObj.summary.trim()
          : `Key narrative moments from ${defaults.chapterTitle}.`,
      subject_type: validSubject,
    },
    visual_direction: {
      style:
        typeof vdObj.style === 'string' && vdObj.style.trim()
          ? vdObj.style.trim()
          : ART_STYLE_DEFINITIONS.CINEMATIC_REALISM.label,
      lighting:
        typeof vdObj.lighting === 'string' && vdObj.lighting.trim()
          ? vdObj.lighting.trim()
          : 'Atmospheric directional light faithful to the chapter setting',
      colour_palette:
        typeof vdObj.colour_palette === 'string' && vdObj.colour_palette.trim()
          ? vdObj.colour_palette.trim()
          : 'Warm harmonious literary tones',
      atmosphere:
        typeof vdObj.atmosphere === 'string' && vdObj.atmosphere.trim()
          ? vdObj.atmosphere.trim()
          : 'Immersive grounded storytelling mood',
    },
    characters: normalizedChars,
    locations: normalizedLocs,
    scenes: normalizedScenes,
  };
}

export function buildChapterAnalysisMessages(ctx: ChapterPromptContext): Array<{
  role: 'system' | 'user';
  content: string;
}> {
  const styleDef = ART_STYLE_DEFINITIONS[ctx.artStyle];
  const labelledSegments = ctx.sourceSegments
    .map((segment, index) => `[SEGMENT index=${index} id=${segment.id}]\n${segment.text}\n[/SEGMENT]`)
    .join('\n\n');
  const chapterExcerpt = buildBoundedChapterExcerpt(labelledSegments || ctx.chapterText);

  const memoryBlock =
    ctx.existingCharacters.length > 0
      ? `Previously established character references for this book (REUSE matching id/name and keep visual traits consistent unless the chapter explicitly shows a wardrobe change):\n${JSON.stringify(ctx.existingCharacters, null, 2)}`
      : 'No prior character reference sheet exists for this book yet.';

  const prevChapterBlock = ctx.previousChapterContext
    ? `Previous chapter context for continuity:\n${ctx.previousChapterContext}`
    : 'No preceding chapter context required.';

  const systemPrompt = [
    'You are Reamora Visual Story Architect powered by Sarvam 105B.',
    'Analyze ONE book chapter deeply and output ONLY valid JSON (no markdown commentary outside JSON).',
    'STRICT SOURCE FIDELITY RULES:',
    '- NEVER invent characters, plot events, objects, or settings not supported by the chapter text.',
    '- Identify: main events, secondary events, important characters, character relationships, locations, time period, weather/environment, key physical objects, emotional atmosphere, and strict chronological sequence.',
    `- Select EXACTLY ${ctx.sceneCount} visually iconic, narrative-critical moments in strict chronological progression (NOT evenly sliced word chunks).`,
    '- For every scene, return only end_segment_index: the zero-based index of the final labelled segment belonging to that scene.',
    '- Return strictly increasing end_segment_index values. The backend derives each scene start as 0 for scene one, then previous end_segment_index + 1.',
    '- Never duplicate, decrease, skip beyond, or invent an end_segment_index. The final scene must end at the final supplied segment index.',
    '- Before returning JSON, verify the invariant scene[0].end_segment_index < scene[1].end_segment_index < scene[2].end_segment_index and so on. Valid example: 4, 8, 13, 18. Invalid example: 4, 8, 5, 18. If the invariant cannot be satisfied, do not guess a boundary.',
    '- Keep character traits strictly consistent across all scenes. When a physical trait is omitted by the text, define one coherent literary interpretation fitting the book setting and maintain it.',
    '- Mark at most 3 pivotal recurring/focal characters in this chapter with "is_major": true so reference portraits are generated only for main figures, keeping minor mentions as "is_major": false.',
    '- Set chapter.subject_type accurately ("fiction", "non_fiction", "science", "education", "history", or "biography"). For non-fiction/science/education/history, ensure visuals remain factual, period-accurate, and free of invented fantasy elements even if a stylistic preset is selected.',
    '- Recommended aspect ratio: use "16:9" for wide environments/action/dialogue staging, or "2:3" only when a tall architectural reveal or intimate vertical portrait benefits.',
    '- Ensure scene image_prompts describe visual elements clearly without requesting text, captions, watermarks, collage panels, or book borders.',
    `Selected Art Style: ${styleDef.label} — ${styleDef.promptDirective}`,
    'Return JSON matching this schema exactly:',
    '{',
    '  "book": { "title": "", "author": "" },',
    '  "chapter": { "title": "", "summary": "", "subject_type": "fiction" },',
    '  "visual_direction": { "style": "", "lighting": "", "colour_palette": "", "atmosphere": "" },',
    '  "characters": [{ "id": "slug_key", "name": "", "appearance": "", "facial_structure": "", "complexion": "", "hair": "", "approximate_age": "", "clothing": "", "body_proportions": "", "distinctive_features": "", "accessories": "", "role_in_chapter": "", "is_major": true }],',
    '  "locations": [{ "id": "location_slug", "name": "", "description": "" }],',
    '  "scenes": [{ "scene_number": 1, "title": "", "description": "", "source_context": "", "end_segment_index": 0, "characters_present": ["slug_key"], "location_id": "location_slug", "camera_direction": "", "lighting": "", "composition": "", "recommended_aspect_ratio": "16:9", "image_prompt": "" }]',
    '}',
  ].join('\n');

  const userPrompt = [
    `Book Title: ${ctx.bookTitle}`,
    `Author: ${ctx.bookAuthor || 'Unknown'}`,
    `Genre / Metadata: ${ctx.bookGenre || 'General'}`,
    `Chapter ${ctx.chapterNumber}: ${ctx.chapterTitle}`,
    `Requested Scene Count: ${ctx.sceneCount}`,
    prevChapterBlock,
    memoryBlock,
    '=== CHAPTER TEXT ===',
    chapterExcerpt,
  ].join('\n\n');

  return [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userPrompt },
  ];
}

export function buildExpandScenesMessages(params: {
  bookTitle: string;
  bookAuthor: string | null;
  bookGenre: string | null;
  chapterTitle: string;
  chapterNumber: number;
  chapterText: string;
  artStyle: VisualArtStyleValue;
  existingScenes: Array<{ sceneNumber: number; title: string; description: string }>;
  existingCharacters: ChapterCharacterMemoryHint[];
  existingLocations: Array<{ id: string; name: string; description: string }>;
  targetSceneCount: number;
}): Array<{ role: 'system' | 'user'; content: string }> {
  const needed = params.targetSceneCount - params.existingScenes.length;
  const startNumber = params.existingScenes.length + 1;
  const excerpt = buildBoundedChapterExcerpt(params.chapterText, 24_000);
  const styleDef = ART_STYLE_DEFINITIONS[params.artStyle];

  const systemPrompt = [
    'You are Reamora Visual Story Architect powered by Sarvam 105B.',
    `Generate EXACTLY ${needed} additional visually significant scene(s) from this chapter numbered ${startNumber} through ${params.targetSceneCount}.`,
    'Do NOT repeat, overlap, or alter any already planned scenes listed below.',
    'Keep existing character IDs and location IDs consistent where they reappear, and ONLY invent new ones if genuinely introduced in these additional moments from the text.',
    `Art Style: ${styleDef.label}.`,
    'Return ONLY valid JSON: { "new_characters": [...], "new_locations": [...], "additional_scenes": [...] } using the exact scene field names (scene_number, title, description, source_context, characters_present, location_id, camera_direction, lighting, composition, recommended_aspect_ratio, image_prompt).',
  ].join('\n');

  const userPrompt = [
    `Book: ${params.bookTitle} by ${params.bookAuthor || 'Unknown'} (${params.bookGenre || 'General'})`,
    `Chapter ${params.chapterNumber}: ${params.chapterTitle}`,
    `Already planned scenes (DO NOT DUPLICATE):\n${JSON.stringify(params.existingScenes, null, 2)}`,
    `Existing characters:\n${JSON.stringify(params.existingCharacters, null, 2)}`,
    `Existing locations:\n${JSON.stringify(params.existingLocations, null, 2)}`,
    '=== CHAPTER TEXT ===',
    excerpt,
  ].join('\n\n');

  return [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userPrompt },
  ];
}

export function buildCharacterPortraitPrompt(params: {
  bookTitle: string;
  bookAuthor: string | null;
  bookGenre: string | null;
  subjectType: string;
  artStyle: VisualArtStyleValue;
  visualDirection: {
    style: string;
    lighting: string;
    colour_palette: string;
    atmosphere: string;
  } | null;
  character: ScenePromptCharacterInput;
}): string {
  const isNonFiction = isEducationalOrNonFictionBook(params.bookGenre, params.subjectType);
  const styleDef = ART_STYLE_DEFINITIONS[params.artStyle];
  const styleDirective = isNonFiction ? styleDef.nonFictionDirective : styleDef.promptDirective;

  const traits = [
    `Subject Name (visual subject ONLY — do NOT write this name anywhere in the image): ${params.character.name}`,
    `Overall Appearance: ${params.character.appearance}`,
    params.character.facialStructure ? `Facial Structure: ${params.character.facialStructure}` : null,
    params.character.complexion ? `Skin & Complexion: ${params.character.complexion}` : null,
    params.character.hair ? `Hair: ${params.character.hair}` : null,
    params.character.approximateAge ? `Approximate Age: ${params.character.approximateAge}` : null,
    `Clothing & Wardrobe: ${params.character.clothing}`,
    params.character.bodyProportions ? `Build & Proportions: ${params.character.bodyProportions}` : null,
    params.character.distinctiveFeatures ? `Distinctive Features: ${params.character.distinctiveFeatures}` : null,
    params.character.accessories ? `Accessories: ${params.character.accessories}` : null,
  ]
    .filter(Boolean)
    .join('\n');

  return [
    `Create a single consistent character reference portrait from "${params.bookTitle}"${params.bookAuthor ? ` by ${params.bookAuthor}` : ''}.`,
    `ART DIRECTION (${styleDef.label}): ${styleDirective}`,
    params.visualDirection
      ? `World Palette & Lighting: ${params.visualDirection.colour_palette}; ${params.visualDirection.lighting}; ${params.visualDirection.atmosphere}.`
      : null,
    'FRAMING: Medium bust-to-three-quarter character study, clear unobscured face and upper garment silhouette, clean softly textured atmospheric backdrop so this image can serve as an identity anchor for multi-scene consistency.',
    'CHARACTER SPECIFICATION:',
    traits,
    'STRICT VISUAL CONSTRAINTS:',
    '- Single character only, natural human anatomy, expressive authentic eyes and proportions.',
    '- NO text, NO typography, NO nameplates, NO borders, NO split character-sheet panels, NO watermarks.',
  ]
    .filter(Boolean)
    .join('\n\n');
}

export function buildSceneIllustrationPrompt(params: {
  bookTitle: string;
  bookAuthor: string | null;
  bookGenre: string | null;
  chapterTitle: string;
  subjectType: string;
  artStyle: VisualArtStyleValue;
  visualDirection: {
    style: string;
    lighting: string;
    colour_palette: string;
    atmosphere: string;
  } | null;
  scene: {
    sceneNumber: number;
    title: string;
    description: string;
    sourceContext: string;
    sourceSegmentIds: string[];
    locationName: string | null;
    locationDescription: string | null;
    cameraDirection: string;
    lighting: string;
    composition: string;
    imagePrompt: string;
    aspectRatio: string;
  };
  characters: ScenePromptCharacterInput[];
}): string {
  const isNonFiction = isEducationalOrNonFictionBook(params.bookGenre, params.subjectType);
  const styleDef = ART_STYLE_DEFINITIONS[params.artStyle];
  const styleDirective = isNonFiction ? styleDef.nonFictionDirective : styleDef.promptDirective;

  const attachedRefs: string[] = [];
  const charDescriptions: string[] = [];
  let imageCounter = 1;

  for (const ch of params.characters) {
    const refTag = ch.hasReferenceImage
      ? `Match Reference Image #${imageCounter++} strictly for facial likeness, complexion, hair, age, and wardrobe.`
      : 'Render consistently from description.';

    if (ch.hasReferenceImage) {
      attachedRefs.push(
        `Reference Image #${imageCounter - 1} is "${ch.name}": preserve their exact facial structure, hair, complexion, approximate age, and clothing (${ch.clothing}) without altering identity.`,
      );
    }

    charDescriptions.push(
      `- ${ch.name} (${refTag}): ${ch.appearance}; clothing: ${ch.clothing}${ch.distinctiveFeatures ? `; features: ${ch.distinctiveFeatures}` : ''}${ch.accessories ? `; accessories: ${ch.accessories}` : ''}`,
    );
  }

  return [
    `Illustrate Scene ${params.scene.sceneNumber} of "${params.chapterTitle}" from "${params.bookTitle}"${params.bookAuthor ? ` by ${params.bookAuthor}` : ''}.`,
    `ART DIRECTION (${styleDef.label}): ${styleDirective}`,
    isNonFiction
      ? 'SUBJECT ADAPTATION: This chapter is factual/educational/non-fiction. Keep depiction historically, scientifically, and contextually accurate without fantastical creatures or anachronistic props.'
      : null,
    params.visualDirection
      ? `GLOBAL CONTINUITY: Style="${params.visualDirection.style}"; Palette="${params.visualDirection.colour_palette}"; Atmosphere="${params.visualDirection.atmosphere}".`
      : null,
    attachedRefs.length > 0
      ? `ATTACHED CHARACTER REFERENCE CONDITIONING:\n${attachedRefs.join('\n')}`
      : null,
    params.scene.locationName || params.scene.locationDescription
      ? `SETTING & LOCATION: ${[params.scene.locationName, params.scene.locationDescription].filter(Boolean).join(' — ')}`
      : null,
    charDescriptions.length > 0
      ? `CHARACTERS PRESENT (include ONLY these named characters in accurate costumes):\n${charDescriptions.join('\n')}`
      : 'CHARACTERS PRESENT: Focus purely on environment and narrative action described below; do not invent random figures.',
    `SCENE NARRATIVE & CONTEXT:\nTitle: ${params.scene.title}\nAction: ${params.scene.description}\nSource Context: ${params.scene.sourceContext}`,
    `CINEMATOGRAPHY & COMPOSITION:\nCamera: ${params.scene.cameraDirection}\nLighting: ${params.scene.lighting}\nComposition: ${params.scene.composition}\nAspect Ratio: ${params.scene.aspectRatio}`,
    `CORE VISUAL BRIEF: ${params.scene.imagePrompt}`,
    'STRICT QUALITY & CONTINUITY RULES:',
    '- Render ONE cohesive single-frame artwork filling the entire frame edge-to-edge.',
    '- NO random extra characters crowding the focal moment unless explicitly described.',
    '- NO wardrobe changes or facial drift from attached reference images.',
    '- NO embedded text, captions, speech bubbles, book title banners, signatures, logos, watermarks, or multi-panel collages.',
    '- Accurate human anatomy, hands, eyes, perspective, and physical scale.',
  ]
    .filter(Boolean)
    .join('\n\n');
}

export function normalizeExpandedScenesCount(count: number): number {
  return Math.max(1, Math.min(MAX_SCENES_PER_CHAPTER, count));
}
