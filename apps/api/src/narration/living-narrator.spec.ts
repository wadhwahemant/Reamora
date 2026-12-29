import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_NARRATORS } from '../narrators/narrators.seed.js';
import { LivingNarratorService } from './living-narrator.service.js';

const USER_ID = '00000000-0000-4000-8000-000000000010';
const BOOK_ID = '00000000-0000-4000-8000-000000000020';
const SEG_ID = '00000000-0000-4000-8000-000000000030';
const NARRATOR = DEFAULT_NARRATORS[1]; // Rohan Mehta

function createHarness(overrides?: {
  chattiness?: 'NONE' | 'MEDIUM' | 'MORE';
  displayName?: string;
  segmentIndex?: number;
  permittedMaxSegmentIndex?: number;
  existingReaction?: Record<string, unknown> | null;
  previousReactionSegmentIndex?: number | null;
  emotion?: string;
  intensity?: number;
  isDialogue?: boolean;
  pauseAfter?: boolean;
  llmContent?: string;
  llmError?: Error;
  ttsError?: Error;
}) {
  const chattiness = overrides?.chattiness ?? 'MEDIUM';
  const segmentIndex = overrides?.segmentIndex ?? 10;
  const permittedMaxSegmentIndex = overrides?.permittedMaxSegmentIndex ?? 10;

  const textSegmentFindMany = vi.fn().mockResolvedValue([
    { id: SEG_ID, segmentIndex, text: 'Meera handed the secret key to the enemy.' },
  ]);

  const narratorReactionUpsert = vi.fn().mockImplementation(async ({ create }) => ({
    ...create,
    createdAt: new Date('2026-12-26T12:00:00Z'),
  }));

  const prisma = {
    ensureConfigured: vi.fn(),
    book: {
      findFirst: vi.fn().mockResolvedValue({
        id: BOOK_ID,
        title: 'The Glass Citadel',
        author: 'A. Writer',
        language: 'en-IN',
      }),
    },
    textSegment: {
      findFirst: vi.fn().mockResolvedValue({
        id: SEG_ID,
        bookId: BOOK_ID,
        segmentIndex,
        text: 'Meera handed the secret key to the enemy.',
        chapter: { title: 'Chapter 4' },
      }),
      findMany: textSegmentFindMany,
    },
    user: {
      findUnique: vi.fn().mockResolvedValue({
        displayName: overrides?.displayName ?? 'Aryan Sharma',
      }),
    },
    userPreference: {
      findUnique: vi.fn().mockResolvedValue({
        narratorId: NARRATOR.id,
        narratorChattiness: chattiness,
        companionPersonality: 'Warm & Thoughtful',
        narrationSpeed: 1.0,
        language: 'en-IN',
      }),
    },
    narrator: {
      findUnique: vi.fn().mockResolvedValue({
        id: NARRATOR.id,
        name: NARRATOR.name,
        description: NARRATOR.description,
        providerVoiceId: NARRATOR.providerVoiceId,
        language: NARRATOR.language,
        isActive: true,
      }),
    },
    narratorReaction: {
      findUnique: vi.fn().mockResolvedValue(overrides?.existingReaction ?? null),
      findFirst: vi.fn().mockResolvedValue(
        overrides?.previousReactionSegmentIndex !== undefined &&
          overrides.previousReactionSegmentIndex !== null
          ? { segmentIndex: overrides.previousReactionSegmentIndex }
          : null,
      ),
      findMany: vi.fn().mockResolvedValue([]),
      upsert: narratorReactionUpsert,
    },
  };

  const emotionAnalysis = {
    analyzeSegment: vi.fn().mockResolvedValue({
      analysis: {
        emotion: overrides?.emotion ?? 'surprise',
        intensity: overrides?.intensity ?? 0.85,
        delivery: 'dramatic',
        pace: 'normal',
        pause_before: false,
        pause_after: overrides?.pauseAfter ?? true,
        is_dialogue: overrides?.isDialogue ?? false,
        speaker: null,
        context_summary: 'Meera betrays the protagonist.',
        continuity_notes: '',
      },
      source: 'cache',
      latencyMs: 5,
    }),
  };

  const companionService = {
    resolveReadingBoundary: vi.fn().mockResolvedValue({
      allowSpoilers: false,
      permittedMaxSegmentIndex,
      totalSegments: 40,
      restrictedFutureContent: true,
      currentSegmentIndex: permittedMaxSegmentIndex,
      currentSectionTitle: 'Chapter 4',
    }),
  };

  const llm = {
    generateCompletion: overrides?.llmError
      ? vi.fn().mockRejectedValue(overrides.llmError)
      : vi.fn().mockResolvedValue({
          content:
            overrides?.llmContent ??
            JSON.stringify({
              reaction_worthy: true,
              reaction_type: 'unexpected_betrayal',
              importance: 0.91,
              reaction_text:
                'Wait, Aryan. I genuinely did not expect Meera to turn like that after seeming so loyal.',
              emotion: 'surprise',
              safe_to_reveal: true,
              recommended_timing: 'after_segment',
            }),
          model: 'sarvam-105b',
          totalTokens: 180,
        }),
  };

  const bulbul = {
    synthesizeSpeech: overrides?.ttsError
      ? vi.fn().mockRejectedValue(overrides.ttsError)
      : vi.fn().mockResolvedValue({
          audioBuffer: Buffer.from('mp3-bytes'),
          contentType: 'audio/mpeg',
          model: 'bulbul:v4-flash',
          speaker: NARRATOR.providerVoiceId,
          languageCode: NARRATOR.language,
          characterCount: 84,
          latencyMs: 120,
        }),
  };

  const storage = {
    uploadAudioFile: vi.fn().mockResolvedValue({
      storageKey: `private/users/${USER_ID}/audio/${BOOK_ID}/reaction-1.mp3`,
    }),
    assertUserOwnsStorageKey: vi.fn(),
    createSignedDownloadUrl: vi.fn().mockResolvedValue({
      downloadUrl: 'https://storage.local/reaction-1.mp3',
      expiresAt: '2026-12-26T12:15:00Z',
    }),
  };

  const configService = {
    get: vi.fn().mockReturnValue('bulbul:v4-flash'),
  };

  const cache = {
    getJson: vi.fn().mockResolvedValue(null),
    setJson: vi.fn().mockResolvedValue(undefined),
  };

  const service = new LivingNarratorService(
    prisma as never,
    emotionAnalysis as never,
    companionService as never,
    bulbul as never,
    storage as never,
    configService as never,
    llm as never,
    cache as never,
  );

  return {
    service,
    prisma,
    emotionAnalysis,
    companionService,
    llm,
    bulbul,
    storage,
    cache,
  };
}

describe('LivingNarratorService (Phase 2)', () => {
  it('1. NONE mode generates no unsolicited reactions and makes zero LLM/TTS calls', async () => {
    const h = createHarness({ chattiness: 'NONE' });
    const res = await h.service.evaluateAndGenerateReaction(USER_ID, BOOK_ID, {
      textSegmentId: SEG_ID,
    });

    expect(res.eligible).toBe(false);
    expect(res.reason).toBe('CHATTINESS_NONE');
    expect(res.reaction).toBeNull();
    expect(h.llm.generateCompletion).not.toHaveBeenCalled();
    expect(h.bulbul.synthesizeSpeech).not.toHaveBeenCalled();
  });

  it('2. MEDIUM mode enforces cooldown and reacts to major revelations', async () => {
    const cooldown = createHarness({
      chattiness: 'MEDIUM',
      segmentIndex: 10,
      previousReactionSegmentIndex: 7, // gap = 3 < 5
    });
    const skipped = await cooldown.service.evaluateAndGenerateReaction(USER_ID, BOOK_ID, {
      textSegmentId: SEG_ID,
    });
    expect(skipped.eligible).toBe(false);
    expect(skipped.reason).toBe('COOLDOWN_ACTIVE');

    const ready = createHarness({
      chattiness: 'MEDIUM',
      segmentIndex: 10,
      previousReactionSegmentIndex: 4, // gap = 6 >= 5
    });
    const res = await ready.service.evaluateAndGenerateReaction(USER_ID, BOOK_ID, {
      textSegmentId: SEG_ID,
    });
    expect(res.eligible).toBe(true);
    expect(res.reaction?.reactionType).toBe('unexpected_betrayal');
    expect(res.reaction?.audioUrl).toBe('https://storage.local/reaction-1.mp3');
  });

  it('3. MORE mode permits reactions with smaller gap and lower intensity threshold', async () => {
    const h = createHarness({
      chattiness: 'MORE',
      segmentIndex: 10,
      previousReactionSegmentIndex: 8, // gap = 2 >= 2
      emotion: 'humour',
      intensity: 0.5,
      llmContent: JSON.stringify({
        reaction_worthy: true,
        reaction_type: 'humorous_moment',
        importance: 0.58,
        reaction_text: 'That dry remark caught me completely off guard.',
        emotion: 'humour',
        safe_to_reveal: true,
        recommended_timing: 'after_segment',
      }),
    });

    const res = await h.service.evaluateAndGenerateReaction(USER_ID, BOOK_ID, {
      textSegmentId: SEG_ID,
    });

    expect(res.eligible).toBe(true);
    expect(res.chattiness).toBe('MORE');
    expect(res.reaction?.reactionType).toBe('humorous_moment');
  });

  it('4. Uninteresting neutral passages skip reaction LLM and TTS completely', async () => {
    const h = createHarness({
      chattiness: 'MORE',
      emotion: 'neutral',
      intensity: 0.25,
    });

    const res = await h.service.evaluateAndGenerateReaction(USER_ID, BOOK_ID, {
      textSegmentId: SEG_ID,
    });

    expect(res.eligible).toBe(false);
    expect(res.reason).toBe('LOW_SIGNIFICANCE');
    expect(h.llm.generateCompletion).not.toHaveBeenCalled();
    expect(h.bulbul.synthesizeSpeech).not.toHaveBeenCalled();
  });

  it('5. Strict spoiler protection blocks reactions beyond permitted reading boundary and bounds context queries', async () => {
    const beyond = createHarness({
      segmentIndex: 15,
      permittedMaxSegmentIndex: 10,
    });
    const blocked = await beyond.service.evaluateAndGenerateReaction(USER_ID, BOOK_ID, {
      textSegmentId: SEG_ID,
    });
    expect(blocked.eligible).toBe(false);
    expect(blocked.reason).toBe('BEYOND_READING_BOUNDARY');
    expect(beyond.llm.generateCompletion).not.toHaveBeenCalled();

    const allowed = createHarness({
      segmentIndex: 10,
      permittedMaxSegmentIndex: 10,
    });
    await allowed.service.evaluateAndGenerateReaction(USER_ID, BOOK_ID, {
      textSegmentId: SEG_ID,
    });
    expect(allowed.prisma.textSegment.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          segmentIndex: expect.objectContaining({ lte: 10 }),
        }),
      }),
    );
  });

  it('6. Prevents duplicate reactions and preserves the same selected Bulbul narrator voice', async () => {
    const cachedHarness = createHarness({
      existingReaction: {
        id: 'reaction-cached-1',
        bookId: BOOK_ID,
        textSegmentId: SEG_ID,
        segmentIndex: 10,
        narratorId: NARRATOR.id,
        chattinessLevel: 'MEDIUM',
        reactionType: 'unexpected_revelation',
        importance: 0.9,
        reactionText: 'Now that explains everything from chapter one.',
        emotion: 'surprise',
        recommendedTiming: 'after_segment',
        audioStorageKey: `private/users/${USER_ID}/audio/${BOOK_ID}/reaction-cached-1.mp3`,
        generationStatus: 'COMPLETED',
        createdAt: new Date('2026-12-26T12:00:00Z'),
      },
    });
    const cachedRes = await cachedHarness.service.evaluateAndGenerateReaction(USER_ID, BOOK_ID, {
      textSegmentId: SEG_ID,
    });
    expect(cachedRes.eligible).toBe(true);
    expect(cachedRes.cached).toBe(true);
    expect(cachedHarness.llm.generateCompletion).not.toHaveBeenCalled();
    expect(cachedHarness.bulbul.synthesizeSpeech).not.toHaveBeenCalled();

    const freshHarness = createHarness({ chattiness: 'MEDIUM' });
    await freshHarness.service.evaluateAndGenerateReaction(USER_ID, BOOK_ID, {
      textSegmentId: SEG_ID,
    });
    expect(freshHarness.bulbul.synthesizeSpeech).toHaveBeenCalledWith(
      expect.objectContaining({
        speaker: NARRATOR.providerVoiceId,
        targetLanguageCode: NARRATOR.language,
      }),
    );
  });

  it('7. Reaction generation or TTS failures never crash or block book narration', async () => {
    const llmFail = createHarness({ llmError: new Error('Sarvam 105B timeout') });
    const res1 = await llmFail.service.evaluateAndGenerateReaction(USER_ID, BOOK_ID, {
      textSegmentId: SEG_ID,
    });
    expect(res1.eligible).toBe(false);
    expect(res1.reason).toBe('GENERATION_FAILED');
    expect(res1.reaction).toBeNull();

    const ttsFail = createHarness({ ttsError: new Error('Bulbul network drop') });
    const res2 = await ttsFail.service.evaluateAndGenerateReaction(USER_ID, BOOK_ID, {
      textSegmentId: SEG_ID,
    });
    expect(res2.eligible).toBe(false);
    expect(res2.reason).toBe('GENERATION_FAILED');
  });

  it('8. Allows public catalogue books in listBookReactions and enforces chattiness threshold on cached rows', async () => {
    const catalogueHarness = createHarness({
      chattiness: 'MEDIUM',
      existingReaction: {
        id: 'reaction-more-only',
        bookId: BOOK_ID,
        textSegmentId: SEG_ID,
        segmentIndex: 10,
        narratorId: NARRATOR.id,
        chattinessLevel: 'MORE',
        reactionType: 'humorous_moment',
        importance: 0.55, // valid for MORE (0.48), below MEDIUM (0.68)
        reactionText: 'A light observation.',
        emotion: 'humour',
        recommendedTiming: 'after_segment',
        audioStorageKey: `private/users/${USER_ID}/audio/${BOOK_ID}/reaction-more-only.mp3`,
        generationStatus: 'COMPLETED',
        createdAt: new Date('2026-12-26T12:00:00Z'),
      },
    });

    const filteredRes = await catalogueHarness.service.evaluateAndGenerateReaction(
      USER_ID,
      BOOK_ID,
      { textSegmentId: SEG_ID },
    );
    expect(filteredRes.eligible).toBe(false);
    expect(filteredRes.reason).toBe('LOW_SIGNIFICANCE');
    expect(catalogueHarness.llm.generateCompletion).not.toHaveBeenCalled();

    // listBookReactions queries using buildReadableBookWhere (OR personal / published catalogue)
    catalogueHarness.prisma.narratorReaction.findMany = vi.fn().mockResolvedValue([
      {
        id: 'reaction-cat-1',
        bookId: BOOK_ID,
        textSegmentId: SEG_ID,
        segmentIndex: 10,
        narratorId: NARRATOR.id,
        chattinessLevel: 'MEDIUM',
        reactionType: 'unexpected_revelation',
        importance: 0.85,
        reactionText: 'Quite the reveal.',
        emotion: 'surprise',
        recommendedTiming: 'after_segment',
        audioStorageKey: `private/users/${USER_ID}/audio/${BOOK_ID}/reaction-cat-1.mp3`,
        createdAt: new Date('2026-12-26T12:00:00Z'),
      },
    ]);

    const list = await catalogueHarness.service.listBookReactions(USER_ID, BOOK_ID);
    expect(list).toHaveLength(1);
    expect(catalogueHarness.prisma.book.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          OR: expect.arrayContaining([
            expect.objectContaining({ userId: USER_ID }),
            expect.objectContaining({
              source: 'CATALOGUE',
              catalogueStatus: 'PUBLISHED',
            }),
          ]),
        }),
      }),
    );
  });

  it('9. Generates one-time introductory reaction for verified demo account only, ignoring isDemoIntro for ordinary users', async () => {
    const demoHarness = createHarness();
    demoHarness.emotionAnalysis.analyzeSegment = vi.fn().mockResolvedValue({
      analysis: {
        emotion: 'neutral',
        intensity: 0.2,
        delivery: 'neutral',
        is_dialogue: false,
        pause_before: false,
        pause_after: false,
        speaker: null,
        context_summary: 'Opening observation on the second story page.',
      },
      source: 'sarvam-105b',
      latencyMs: 10,
    });
    demoHarness.llm.generateCompletion.mockResolvedValue({
      content: JSON.stringify({
        reaction_worthy: true,
        reaction_type: 'memorable_passage',
        importance: 0.45,
        reaction_text: 'Something tells me this quiet arrival sets everything in motion.',
        emotion: 'suspense',
        safe_to_reveal: true,
        recommended_timing: 'after_segment',
      }),
      totalTokens: 110,
      model: 'sarvam-105b',
    });

    // Ordinary user passing isDemoIntro: true still gets LOW_SIGNIFICANCE
    demoHarness.prisma.user.findUnique = vi
      .fn()
      .mockResolvedValue({ displayName: 'Regular Reader', email: 'reader@example.com' });
    const ordinaryRes = await demoHarness.service.evaluateAndGenerateReaction(USER_ID, BOOK_ID, {
      textSegmentId: SEG_ID,
      chattiness: 'MEDIUM',
      isDemoIntro: true,
    });
    expect(ordinaryRes.eligible).toBe(false);
    expect(ordinaryRes.reason).toBe('LOW_SIGNIFICANCE');

    // Verified demo account with no prior reaction in book receives intro reaction
    demoHarness.prisma.user.findUnique = vi
      .fn()
      .mockResolvedValue({ displayName: 'Reamora Demo Reviewer', email: 'demo@reamora.app' });
    demoHarness.prisma.narratorReaction.findFirst = vi.fn().mockResolvedValue(null);

    const demoRes = await demoHarness.service.evaluateAndGenerateReaction(USER_ID, BOOK_ID, {
      textSegmentId: SEG_ID,
      chattiness: 'MEDIUM',
      isDemoIntro: true,
    });
    expect(demoRes.eligible).toBe(true);
    expect(demoRes.reaction?.reactionText).toContain('quiet arrival');
  });
});
