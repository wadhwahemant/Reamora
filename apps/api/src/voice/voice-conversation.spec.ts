import { ForbiddenException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { DEFAULT_NARRATOR_ID } from '../narrators/narrators.seed.js';
import { AUTHORISED_DEV_VOICE_EMAILS, DEV_ONLY_TEST_VOICE_EMAILS } from './voice-conversation.schemas.js';
import { VoiceConversationService } from './voice-conversation.service.js';

describe('VoiceConversationService (Paid Mode + Saaras -> 105B -> Bulbul)', () => {
  const devUser = { id: '11111111-1111-4111-8111-111111111111', email: 'wadhwahemant77@gmail.com' };
  const otherUser = { id: '99999999-9999-4999-8999-999999999999', email: 'reader@example.com' };
  const bookId = '22222222-2222-4222-8222-222222222222';
  const sessionId = '77777777-7777-4777-8777-777777777777';

  const mockConfig = {
    get: vi.fn((key: string) => (key === 'SPEECH_MAX_AUDIO_BYTES' ? 25 * 1024 * 1024 : undefined)),
  } as unknown as ConfigService;

  it('returns plans and blocks unpaid/unauthorized users while allowing developer team accounts', async () => {
    const mockPrisma = {
      ensureConfigured: vi.fn(),
      voiceConversationAccess: {
        findFirst: vi
          .fn()
          .mockResolvedValueOnce({
            id: 'acc-1',
            email: devUser.email,
            userId: devUser.id,
            accessRole: 'DEVELOPER',
            planCode: 'DEV_TEAM',
            status: 'ACTIVE',
            expiresAt: null,
          })
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce(null),
      },
    };

    const service = new VoiceConversationService(
      mockPrisma as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      undefined,
      mockConfig,
    );

    const devStatus = await service.getAccessStatus(devUser as never);
    expect(devStatus.hasAccess).toBe(true);
    expect(devStatus.paymentsEnabled).toBe(false);
    expect(devStatus.plans.map((p) => p.priceInr)).toEqual([200, 500, 2000]);

    const guestStatus = await service.getAccessStatus(otherUser as never);
    expect(guestStatus.hasAccess).toBe(false);

    expect(AUTHORISED_DEV_VOICE_EMAILS).toContain('tathagataryan2006@gmail.com');

    await expect(
      service.startSession(otherUser as never, { bookId, spoilerPermission: false }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('saves only an opening session summary and runs live Saaras -> 105B -> Bulbul turn', async () => {
    const createSessionMock = vi.fn().mockResolvedValue({
      id: sessionId,
      userId: devUser.id,
      bookId,
      openingSummary: 'Started discussing Chapter 1 on clarity in messages.',
      languageCode: 'en-IN',
      spoilerPermission: false,
      turnCount: 0,
      createdAt: new Date('2026-12-26T00:00:00.000Z'),
    });

    const updateSessionMock = vi.fn().mockResolvedValue({
      id: sessionId,
      turnCount: 1,
    });

    const mockPrisma = {
      ensureConfigured: vi.fn(),
      voiceConversationAccess: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'acc-1',
          email: 'extra1111mail@gmail.com',
          userId: devUser.id,
          accessRole: 'DEVELOPER',
          planCode: 'DEV_TEAM',
          status: 'ACTIVE',
          expiresAt: null,
        }),
      },
      book: {
        findFirst: vi.fn().mockResolvedValue({
          id: bookId,
          title: 'Field Notes',
          author: 'Reamora Author',
          language: 'en-IN',
        }),
      },
      voiceConversationSession: {
        create: createSessionMock,
        findFirst: vi.fn().mockResolvedValue({
          id: sessionId,
          userId: devUser.id,
          bookId,
          openingSummary: 'Started discussing Chapter 1 on clarity in messages.',
          spoilerPermission: false,
          book: { id: bookId, title: 'Field Notes', author: 'Reamora Author', language: 'en-IN' },
        }),
        update: updateSessionMock,
      },
      userPreference: {
        findUnique: vi.fn().mockResolvedValue({ narratorId: DEFAULT_NARRATOR_ID }),
      },
      narrator: {
        findUnique: vi.fn().mockResolvedValue({
          id: DEFAULT_NARRATOR_ID,
          name: 'Aarohi Sharma',
          providerVoiceId: 'simran_en_customer',
          language: 'en-IN',
        }),
      },
    };

    const mockCompanion = {
      resolveReadingBoundary: vi.fn().mockResolvedValue({
        allowSpoilers: false,
        permittedMaxSegmentIndex: 5,
        totalSegments: 20,
        restrictedFutureContent: true,
        currentSegmentIndex: 5,
        currentSectionTitle: 'Chapter 1',
      }),
      retrievePassages: vi.fn().mockResolvedValue({
        passages: [
          {
            textSegmentId: 'seg-1',
            segmentIndex: 5,
            pageNumber: 2,
            chapterTitle: 'Chapter 1',
            text: 'The goal is clarity, not length.',
            relevanceScore: 0.95,
            retrievalMode: 'semantic',
          },
        ],
        retrievalMode: 'semantic',
        effectiveScope: 'CURRENT_PASSAGE',
      }),
    };

    const mockSaaras = {
      transcribeAudio: vi.fn().mockResolvedValue({
        transcript: 'What does clarity over length mean?',
        languageCode: 'en-IN',
        mode: 'transcribe',
        model: 'saaras:v4',
        requestId: 'req-live-1',
        latencyMs: 40,
      }),
    };

    const mockLlm = {
      generateCompletion: vi
        .fn()
        .mockResolvedValueOnce({
          content: 'Started discussing Chapter 1 on clarity in messages.',
          model: 'sarvam-105b',
        })
        .mockResolvedValueOnce({
          content: 'It means prioritizing clear understanding over extra words.',
          model: 'sarvam-105b',
        }),
    };

    const mockBulbul = {
      synthesizeSpeech: vi.fn().mockResolvedValue({
        audioBuffer: Buffer.from('ID3-LIVE-REPLY'),
        contentType: 'audio/mpeg',
        model: 'bulbul:v4-flash',
        speaker: 'simran_en_customer',
        languageCode: 'en-IN',
        characterCount: 55,
        latencyMs: 80,
      }),
    };

    const service = new VoiceConversationService(
      mockPrisma as never,
      mockCompanion as never,
      mockSaaras as never,
      mockLlm as never,
      mockBulbul as never,
      undefined,
      mockConfig,
    );

    const started = await service.startSession(devUser as never, {
      bookId,
      spoilerPermission: false,
    });
    expect(started.sessionId).toBe(sessionId);
    expect(createSessionMock).toHaveBeenCalledTimes(1);

    const turn = await service.processTurn(
      devUser as never,
      {
        originalname: 'live.webm',
        mimetype: 'audio/webm',
        size: 16,
        buffer: Buffer.from('WEBM-LIVE-QUESTION'),
      },
      {
        sessionId,
        bookId,
        contextScope: 'AUTO',
        mode: 'transcribe',
      },
    );

    expect(turn.transcript).toBe('What does clarity over length mean?');
    expect(turn.replyText).toBe('It means prioritizing clear understanding over extra words.');
    expect(turn.shouldStopSpeaking).toBe(false);
    expect(turn.audioBase64).toBe(Buffer.from('ID3-LIVE-REPLY').toString('base64'));
    expect(mockBulbul.synthesizeSpeech).toHaveBeenCalledWith(
      expect.objectContaining({ temperature: 0.78, speechSampleRate: 24000 }),
    );
    expect(turn.turnCount).toBe(1);
    expect(updateSessionMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: sessionId },
        data: expect.objectContaining({ turnCount: { increment: 1 } }),
      }),
    );
  });

  it('halts Bulbul TTS synthesis when 105B detects user request to stop speaking or end conversation', async () => {
    const updateSessionMock = vi.fn().mockResolvedValue({ id: sessionId, turnCount: 2 });
    const mockPrisma = {
      ensureConfigured: vi.fn(),
      voiceConversationAccess: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'acc-1',
          email: devUser.email,
          userId: devUser.id,
          accessRole: 'DEVELOPER',
          planCode: 'DEV_TEAM',
          status: 'ACTIVE',
          expiresAt: null,
        }),
      },
      voiceConversationSession: {
        findFirst: vi.fn().mockResolvedValue({
          id: sessionId,
          userId: devUser.id,
          bookId,
          openingSummary: 'Chapter 1 discussion.',
          spoilerPermission: false,
          book: { id: bookId, title: 'Field Notes', author: 'Reamora Author', language: 'en-IN' },
        }),
        update: updateSessionMock,
      },
      userPreference: { findUnique: vi.fn().mockResolvedValue({ narratorId: DEFAULT_NARRATOR_ID }) },
      narrator: {
        findUnique: vi.fn().mockResolvedValue({
          id: DEFAULT_NARRATOR_ID,
          name: 'Aarohi Sharma',
          providerVoiceId: 'simran_en_customer',
          language: 'en-IN',
        }),
      },
    };

    const synthesizeSpeech = vi.fn();
    const service = new VoiceConversationService(
      mockPrisma as never,
      {
        resolveReadingBoundary: vi.fn().mockResolvedValue({
          allowSpoilers: false,
          permittedMaxSegmentIndex: 3,
          totalSegments: 20,
          restrictedFutureContent: true,
          currentSegmentIndex: 3,
          currentSectionTitle: 'Chapter 1',
        }),
        retrievePassages: vi.fn().mockResolvedValue({
          passages: [],
          retrievalMode: 'keyword',
          effectiveScope: 'AUTO',
        }),
      } as never,
      {
        transcribeAudio: vi.fn().mockResolvedValue({
          transcript: 'Please stop speaking now and end conversation.',
          languageCode: 'en-IN',
          mode: 'transcribe',
          model: 'saaras:v4',
          requestId: 'req-stop',
          latencyMs: 25,
        }),
      } as never,
      {
        generateCompletion: vi.fn().mockResolvedValue({
          content: '[[STOP_VOICE]] Understood, I will stop speaking until you tap Speak again.',
          model: 'sarvam-105b',
        }),
      } as never,
      { synthesizeSpeech } as never,
      undefined,
      mockConfig,
    );

    const stopTurn = await service.processTurn(
      devUser as never,
      {
        originalname: 'stop.webm',
        mimetype: 'audio/webm',
        size: 16,
        buffer: Buffer.from('WEBM-STOP-CMD'),
      },
      { sessionId, bookId, contextScope: 'AUTO', mode: 'transcribe' },
    );

    expect(stopTurn.shouldStopSpeaking).toBe(true);
    expect(stopTurn.audioBase64).toBe('');
    expect(stopTurn.replyText).not.toContain('[[STOP_VOICE]]');
    expect(synthesizeSpeech).not.toHaveBeenCalled();
  });

  it('skips hardcoded test accounts during production startup while preserving developer allowlist seeding', async () => {
    const upsertMock = vi.fn().mockResolvedValue({});
    const findFirstUserMock = vi.fn().mockResolvedValue(null);
    const mockPrisma = {
      isDatabaseConfigured: vi.fn().mockReturnValue(true),
      user: { findFirst: findFirstUserMock },
      voiceConversationAccess: { upsert: upsertMock },
    };

    const prodConfig = {
      get: vi.fn((key: string) => (key === 'NODE_ENV' ? 'production' : undefined)),
    } as unknown as ConfigService;

    const prodService = new VoiceConversationService(
      mockPrisma as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      undefined,
      prodConfig,
    );

    await prodService.onApplicationBootstrap();

    const prodEmails = upsertMock.mock.calls.map(
      (call) => (call[0] as { where: { email: string } }).where.email,
    );
    expect(prodEmails).toEqual([...AUTHORISED_DEV_VOICE_EMAILS]);
    for (const testEmail of DEV_ONLY_TEST_VOICE_EMAILS) {
      expect(prodEmails).not.toContain(testEmail);
    }

    upsertMock.mockClear();
    const devConfig = {
      get: vi.fn((key: string) => (key === 'NODE_ENV' ? 'development' : undefined)),
    } as unknown as ConfigService;

    const devService = new VoiceConversationService(
      mockPrisma as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      undefined,
      devConfig,
    );

    await devService.onApplicationBootstrap();

    const devEmails = upsertMock.mock.calls.map(
      (call) => (call[0] as { where: { email: string } }).where.email,
    );
    for (const testEmail of DEV_ONLY_TEST_VOICE_EMAILS) {
      expect(devEmails).toContain(testEmail);
    }
  });
});
