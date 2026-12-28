import {
  BadGatewayException,
  BadRequestException,
  GatewayTimeoutException,
  HttpException,
  HttpStatus,
  PayloadTooLargeException,
  UnprocessableEntityException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { SaarasService } from '../sarvam/saaras/saaras.service.js';
import { SarvamHttpService } from '../sarvam/sarvam-http.service.js';
import { SpeechRateLimiterService } from './speech-rate-limiter.service.js';
import { SpeechController } from './speech.controller.js';
import {
  MAX_AUDIO_UPLOAD_BYTES,
  validateUploadedAudioFile,
} from './voice.schemas.js';
import { VoiceService } from './voice.service.js';

describe('Sarvam Saaras Speech-to-Text (SpeechController, VoiceService, SaarasService)', () => {
  const userId = '11111111-1111-4111-8111-111111111111';
  const otherUserId = '99999999-9999-4999-8999-999999999999';

  const makeConfig = (overrides: Record<string, unknown> = {}) =>
    ({
      get: vi.fn((key: string) => {
        const defaults: Record<string, unknown> = {
          SARVAM_API_KEY: 'test-sarvam-key',
          SARVAM_BASE_URL: 'https://api.sarvam.ai',
          SARVAM_STT_MODEL: 'saaras:v4',
          SARVAM_REQUEST_TIMEOUT_MS: 45000,
          SPEECH_MAX_AUDIO_BYTES: MAX_AUDIO_UPLOAD_BYTES,
          SPEECH_RATE_LIMIT_MAX_REQUESTS: 3,
          SPEECH_RATE_LIMIT_WINDOW_MS: 60_000,
          ...overrides,
        };
        return defaults[key];
      }),
    }) as unknown as ConfigService;

  const mockPrisma = {
    isDatabaseConfigured: vi.fn().mockReturnValue(false),
    ensureConfigured: vi.fn(),
  };

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('transcribes English speech cleanly via POST /api/v1/speech/transcribe handler', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          request_id: 'req-en-1',
          transcript: 'Explain this chapter to me.',
          language_code: 'en-IN',
          language_probability: 0.99,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', mockFetch);

    const cfg = makeConfig();
    const http = new SarvamHttpService(cfg, mockPrisma as never);
    const saaras = new SaarasService(http, cfg);
    const limiter = new SpeechRateLimiterService(cfg);
    const voiceService = new VoiceService(
      mockPrisma as never,
      saaras,
      {} as never,
      limiter,
      cfg,
    );
    const controller = new SpeechController(voiceService);

    const result = await controller.transcribe(
      { id: userId, email: 'reader@reamora.app' } as never,
      {
        file: [
          {
            originalname: 'question.wav',
            mimetype: 'audio/wav',
            size: 16,
            buffer: Buffer.from('RIFF-ENGLISH-AUDIO'),
          },
        ],
      },
      { mode: 'transcribe' },
    );

    expect(result).toEqual({
      transcript: 'Explain this chapter to me.',
      language_code: 'en-IN',
      language_probability: 0.99,
      model: 'saaras:v4',
      mode: 'transcribe',
      request_id: 'req-en-1',
    });

    const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.sarvam.ai/speech-to-text');
    expect((init.headers as Record<string, string>)['api-subscription-key']).toBe('test-sarvam-key');
    const sentForm = init.body as FormData;
    expect(sentForm.get('model')).toBe('saaras:v4');
    expect(sentForm.get('mode')).toBe('transcribe');
    expect(sentForm.get('language_code')).toBe('unknown');
  });

  it('preserves Hindi speech and language metadata without translating', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            request_id: 'req-hi-1',
            transcript: 'इस अध्याय का मुख्य सार क्या है?',
            language_code: 'hi-IN',
            language_probability: 0.97,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );

    const cfg = makeConfig();
    const http = new SarvamHttpService(cfg, mockPrisma as never);
    const saaras = new SaarasService(http, cfg);
    const voiceService = new VoiceService(mockPrisma as never, saaras, {} as never, undefined, cfg);
    const controller = new SpeechController(voiceService);

    const result = await controller.transcribe(
      { id: userId, email: 'reader@reamora.app' } as never,
      {
        audio: [
          {
            originalname: 'hindi-voice.webm',
            mimetype: 'audio/webm;codecs=opus',
            size: 20,
            buffer: Buffer.from('WEBM-HINDI-STREAM'),
          },
        ],
      },
      { mode: 'transcribe', languageCode: 'hi-IN' },
    );

    expect(result.transcript).toBe('इस अध्याय का मुख्य सार क्या है?');
    expect(result.language_code).toBe('hi-IN');
    expect(result.language_probability).toBe(0.97);
    expect(result.mode).toBe('transcribe');
  });

  it('supports Hinglish codemix transcription and infers pcm_s16le codec for PCM audio', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          request_id: 'req-hinglish-1',
          transcript: 'Is chapter mein hero ka main conflict kya tha?',
          language_code: 'hi-IN',
          language_probability: 0.91,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', mockFetch);

    const cfg = makeConfig();
    const http = new SarvamHttpService(cfg, mockPrisma as never);
    const saaras = new SaarasService(http, cfg);
    const voiceService = new VoiceService(mockPrisma as never, saaras, {} as never, undefined, cfg);

    const result = await voiceService.transcribe(
      userId,
      {
        originalname: 'mic.pcm',
        mimetype: 'audio/pcm',
        size: 16,
        buffer: Buffer.from('PCM-RAW-SAMPLES'),
      },
      { mode: 'codemix', prompt: 'Reamora, Story Companion' },
    );

    expect(result.transcript).toContain('conflict');
    expect(result.mode).toBe('codemix');

    const [, pcmInit] = mockFetch.mock.calls[0] as [string, RequestInit];
    const sentForm = pcmInit.body as FormData;
    expect(sentForm.get('mode')).toBe('codemix');
    expect(sentForm.get('prompt')).toBe('Reamora, Story Companion');
    expect(sentForm.get('input_audio_codec')).toBe('pcm_s16le');
  });

  it('rejects missing, empty, oversized, spoofed, and unsupported audio files cleanly', () => {
    expect(() => validateUploadedAudioFile(undefined)).toThrow(BadRequestException);

    expect(() =>
      validateUploadedAudioFile({
        originalname: 'empty.wav',
        mimetype: 'audio/wav',
        size: 0,
        buffer: Buffer.alloc(0),
      }),
    ).toThrow(BadRequestException);

    expect(() =>
      validateUploadedAudioFile(
        {
          originalname: 'long.mp3',
          mimetype: 'audio/mpeg',
          size: 5000,
          buffer: Buffer.alloc(5000),
        },
        1024,
      ),
    ).toThrow(PayloadTooLargeException);

    expect(() =>
      validateUploadedAudioFile({
        originalname: 'fake.wav',
        mimetype: 'audio/wav',
        size: 10,
        buffer: Buffer.from('%PDF-1.7 bogus'),
      }),
    ).toThrow(BadRequestException);

    expect(() =>
      validateUploadedAudioFile({
        originalname: 'script.txt',
        mimetype: 'text/plain',
        size: 12,
        buffer: Buffer.from('hello world!'),
      }),
    ).toThrow(UnsupportedMediaTypeException);
  });

  it('enforces per-user rate limits cleanly without blocking other users', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(
        async () =>
          new Response(
            JSON.stringify({
              request_id: 'req-ok',
              transcript: 'Quick question.',
              language_code: 'en-IN',
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
      ),
    );

    const cfg = makeConfig({ SPEECH_RATE_LIMIT_MAX_REQUESTS: 2 });
    const http = new SarvamHttpService(cfg, mockPrisma as never);
    const saaras = new SaarasService(http, cfg);
    const limiter = new SpeechRateLimiterService(cfg);
    const voiceService = new VoiceService(mockPrisma as never, saaras, {} as never, limiter, cfg);
    const wav = {
      originalname: 'clip.wav',
      mimetype: 'audio/wav',
      size: 12,
      buffer: Buffer.from('RIFF-VALID-1'),
    };

    await voiceService.transcribe(userId, wav, { mode: 'transcribe' });
    await voiceService.transcribe(userId, wav, { mode: 'transcribe' });

    await expect(
      voiceService.transcribe(userId, wav, { mode: 'transcribe' }),
    ).rejects.toThrow(HttpException);

    // Different user is completely unaffected
    const otherRes = await voiceService.transcribe(otherUserId, wav, { mode: 'transcribe' });
    expect(otherRes.transcript).toBe('Quick question.');
  });

  it('maps Sarvam API auth errors (401), rate limits (429), timeouts, and empty transcripts safely', async () => {
    const cfg = makeConfig();
    const http = new SarvamHttpService(cfg, mockPrisma as never);
    const saaras = new SaarasService(http, cfg);

    // 401 Auth failure -> 502 SARVAM_AUTH_ERROR without leaking secrets
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ message: 'Invalid subscription key' }), { status: 401 }),
      ),
    );
    await expect(
      saaras.transcribeAudio({
        fileBuffer: Buffer.from('RIFF-TEST'),
        fileName: 'q.wav',
        mimeType: 'audio/wav',
      }),
    ).rejects.toThrow(BadGatewayException);

    // 429 Upstream rate limit -> 429
    vi.spyOn(http as unknown as { sleep: () => Promise<void> }, 'sleep').mockResolvedValue(undefined);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ message: 'Too many requests' }), { status: 429 }),
      ),
    );
    try {
      await saaras.transcribeAudio({
        fileBuffer: Buffer.from('RIFF-TEST'),
        fileName: 'q.wav',
        mimeType: 'audio/wav',
      });
      expect.unreachable('Expected 429 HttpException');
    } catch (err) {
      expect(err).toBeInstanceOf(HttpException);
      expect((err as HttpException).getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
    }

    // Network Timeout -> 504 GatewayTimeoutException
    const timeoutErr = new DOMException('Timed out', 'TimeoutError');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(timeoutErr));
    await expect(
      saaras.transcribeAudio({
        fileBuffer: Buffer.from('RIFF-TEST'),
        fileName: 'q.wav',
        mimeType: 'audio/wav',
      }),
    ).rejects.toThrow(GatewayTimeoutException);

    // Blank transcript -> 422 UnprocessableEntityException
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ request_id: 'req-empty', transcript: '   ', language_code: null }),
          { status: 200 },
        ),
      ),
    );
    await expect(
      saaras.transcribeAudio({
        fileBuffer: Buffer.from('RIFF-TEST'),
        fileName: 'q.wav',
        mimeType: 'audio/wav',
      }),
    ).rejects.toThrow(UnprocessableEntityException);
  });

  it('uses buildReadableBookWhere in VoiceService so published catalogue books are allowed while private books stay isolated', async () => {
    const catalogueBookId = '44444444-4444-4444-8444-444444444444';
    const privateOtherBookId = '55555555-5555-4555-8555-555555555555';

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            request_id: 'req-cat-1',
            transcript: 'Who is Victor?',
            language_code: 'en-IN',
            language_probability: 0.98,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );

    const findFirst = vi
      .fn()
      .mockResolvedValueOnce({ id: catalogueBookId })
      .mockResolvedValueOnce(null);

    const prismaWithBooks = {
      ...mockPrisma,
      book: { findFirst },
    };

    const cfg = makeConfig();
    const http = new SarvamHttpService(cfg, prismaWithBooks as never);
    const saaras = new SaarasService(http, cfg);
    const voiceService = new VoiceService(prismaWithBooks as never, saaras, {} as never, undefined, cfg);

    const ok = await voiceService.transcribe(
      userId,
      {
        originalname: 'q.wav',
        mimetype: 'audio/wav',
        size: 16,
        buffer: Buffer.from('RIFF-CATALOGUE'),
      },
      { mode: 'transcribe', bookId: catalogueBookId },
    );

    expect(ok.transcript).toBe('Who is Victor?');
    expect(findFirst).toHaveBeenNthCalledWith(1, {
      where: {
        id: catalogueBookId,
        isDeleted: false,
        OR: [{ userId }, { source: 'CATALOGUE', catalogueStatus: 'PUBLISHED' }],
      },
      select: { id: true },
    });

    await expect(
      voiceService.transcribe(
        userId,
        {
          originalname: 'q.wav',
          mimetype: 'audio/wav',
          size: 16,
          buffer: Buffer.from('RIFF-PRIVATE'),
        },
        { mode: 'transcribe', bookId: privateOtherBookId },
      ),
    ).rejects.toThrow('Referenced book not found.');
  });

  it('interprets voice commands via Sarvam 105B tool calling and rejects unregistered actions', async () => {
    const mockLlm = {
      generateCompletion: vi
        .fn()
        .mockResolvedValueOnce({
          content: '',
          toolCalls: [
            {
              function: {
                name: 'execute_player_action',
                arguments: JSON.stringify({
                  actionName: 'adjust_volume',
                  delta: 1,
                  feedbackText: 'Increasing volume.',
                }),
              },
            },
          ],
          model: 'sarvam-105b',
          promptTokens: 120,
          completionTokens: 25,
          totalTokens: 145,
          latencyMs: 210,
        })
        .mockResolvedValueOnce({
          content: '',
          toolCalls: [
            {
              function: {
                name: 'ask_story_companion',
                arguments: JSON.stringify({
                  question: 'Why is Alice bored?',
                  feedbackText: 'Asking Story Companion...',
                }),
              },
            },
          ],
          model: 'sarvam-105b',
          promptTokens: 120,
          completionTokens: 20,
          totalTokens: 140,
          latencyMs: 180,
        })
        .mockResolvedValueOnce({
          content: '',
          toolCalls: [
            {
              function: {
                name: 'execute_player_action',
                arguments: JSON.stringify({
                  actionName: 'eval_arbitrary_js',
                }),
              },
            },
          ],
          model: 'sarvam-105b',
          promptTokens: 100,
          completionTokens: 15,
          totalTokens: 115,
          latencyMs: 150,
        })
        .mockResolvedValueOnce({
          content: '',
          toolCalls: [
            {
              function: {
                name: 'manage_setting_history',
                arguments: JSON.stringify({
                  actionName: 'undo_setting',
                  target: 'background',
                  feedbackText: 'Restoring previous background colour...',
                }),
              },
            },
          ],
          model: 'sarvam-105b',
          promptTokens: 110,
          completionTokens: 20,
          totalTokens: 130,
          latencyMs: 160,
        })
        .mockResolvedValueOnce({
          content: '',
          toolCalls: [
            {
              function: {
                name: 'manage_setting_history',
                arguments: JSON.stringify({
                  actionName: 'reset_setting',
                  target: 'latest',
                }),
              },
            },
          ],
          model: 'sarvam-105b',
          promptTokens: 110,
          completionTokens: 20,
          totalTokens: 130,
          latencyMs: 160,
        }),
    };

    const cfg = makeConfig();
    const voiceService = new VoiceService(
      mockPrisma as never,
      {} as never,
      {} as never,
      undefined,
      cfg,
      mockLlm as never,
    );

    const volRes = await voiceService.interpretPlayerCommand(userId, {
      transcript: 'Increase volume by one',
      currentSegmentIndex: 2,
      totalSegments: 20,
      isPlaying: true,
      volume: 0.6,
      playbackSpeed: 1,
      availableNarrators: [],
      availableFonts: [],
      availableThemes: [],
    });
    expect(volRes.classification).toBe('PLAYER_ACTION');
    expect(volRes.actionName).toBe('adjust_volume');
    expect(volRes.args).toEqual(expect.objectContaining({ delta: 1 }));

    const compRes = await voiceService.interpretPlayerCommand(userId, {
      transcript: 'Why is Alice bored?',
      currentSegmentIndex: 2,
      totalSegments: 20,
      isPlaying: false,
      volume: 0.6,
      playbackSpeed: 1,
      availableNarrators: [],
      availableFonts: [],
      availableThemes: [],
    });
    expect(compRes.classification).toBe('COMPANION_QUESTION');
    expect(compRes.question).toBe('Why is Alice bored?');

    const badRes = await voiceService.interpretPlayerCommand(userId, {
      transcript: 'Run arbitrary code',
      currentSegmentIndex: 0,
      totalSegments: 10,
      isPlaying: false,
      volume: 0.8,
      playbackSpeed: 1,
      availableNarrators: [],
      availableFonts: [],
      availableThemes: [],
    });
    expect(badRes.classification).toBe('CLARIFICATION_REQUIRED');

    const undoRes = await voiceService.interpretPlayerCommand(userId, {
      transcript: "Go back to the color which we've previously had",
      currentSegmentIndex: 2,
      totalSegments: 20,
      isPlaying: false,
      volume: 0.8,
      playbackSpeed: 1,
      availableNarrators: [],
      availableFonts: [],
      availableThemes: [],
      recentSettingChanges: [{ settingType: 'background', label: 'background colour' }],
    });
    expect(undoRes.classification).toBe('APPEARANCE_ACTION');
    expect(undoRes.actionName).toBe('undo_setting');
    expect(undoRes.args).toEqual(expect.objectContaining({ target: 'background' }));

    const resetRes = await voiceService.interpretPlayerCommand(userId, {
      transcript: 'Reset this setting',
      currentSegmentIndex: 2,
      totalSegments: 20,
      isPlaying: false,
      volume: 0.8,
      playbackSpeed: 1,
      availableNarrators: [],
      availableFonts: [],
      availableThemes: [],
      recentSettingChanges: [{ settingType: 'fontFamily', label: 'font' }],
    });
    expect(resetRes.classification).toBe('APPEARANCE_ACTION');
    expect(resetRes.actionName).toBe('reset_setting');
    expect(resetRes.args).toEqual(expect.objectContaining({ target: 'latest' }));
  });
});
