import {
  BadGatewayException,
  BadRequestException,
  GatewayTimeoutException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { SarvamHttpService } from '../sarvam-http.service.js';
import { BulbulService } from './bulbul.service.js';

function makeConfig(overrides?: Record<string, unknown>): ConfigService {
  const map: Record<string, unknown> = {
    SARVAM_API_KEY: 'test-secret-key',
    SARVAM_BASE_URL: 'https://api.sarvam.ai',
    SARVAM_TTS_MODEL: 'bulbul:v4-flash',
    SARVAM_REQUEST_TIMEOUT_MS: 5000,
    ...overrides,
  };
  return {
    get: vi.fn((key: string) => map[key]),
  } as unknown as ConfigService;
}

function makePrisma(): PrismaService {
  return {
    isDatabaseConfigured: () => false,
  } as unknown as PrismaService;
}

describe('BulbulService & SarvamHttpService error handling', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('succeeds on valid bulbul:v4-flash request and clamps out-of-range emotion parameters', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          request_id: 'req-ok-1',
          audios: [Buffer.from('ID3-mock-mp3').toString('base64')],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const http = new SarvamHttpService(makeConfig(), makePrisma());
    const service = new BulbulService(http, makeConfig());

    const res = await service.synthesizeSpeech({
      text: 'Alice was beginning to get very tired.',
      speaker: 'simran_en_customer',
      targetLanguageCode: 'en-IN',
      pace: 9.0,
      pitch: -5.0,
      loudness: 0.1,
      temperature: 3.0,
      enablePreprocessing: true,
    });

    expect(res.audioBuffer.length).toBeGreaterThan(0);
    const body = JSON.parse(String(fetchSpy.mock.calls[0][1]?.body));
    expect(body.pace).toBe(2.0);
    expect(body.pitch).toBe(-1.0);
    expect(body.loudness).toBe(0.5);
    expect(body.temperature).toBe(1.0);
  });

  it('retries transient Sarvam 500 and succeeds when attempt 2 returns 200', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ error: { message: 'bulbul:v4-flash model call failed' } }),
          { status: 500, headers: { 'x-request-id': 'req-500-1' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            request_id: 'req-ok-2',
            audios: [Buffer.from('ID3-recovered').toString('base64')],
          }),
          { status: 200 },
        ),
      );

    const http = new SarvamHttpService(makeConfig(), makePrisma());
    vi.spyOn(http as unknown as { sleep: () => Promise<void> }, 'sleep').mockResolvedValue(undefined);
    const service = new BulbulService(http, makeConfig());

    const res = await service.synthesizeSpeech({
      text: 'Retry test passage.',
      speaker: 'simran_en_customer',
      targetLanguageCode: 'en-IN',
    });

    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(res.audioBuffer.toString()).toBe('ID3-recovered');
  });

  it('throws structured BadGatewayException after maxAttempts on persistent 500', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      new Response(
        JSON.stringify({ error: { message: 'bulbul:v4-flash model call failed' } }),
        { status: 500, headers: { 'x-request-id': 'req-500-final' } },
      ),
    );

    const http = new SarvamHttpService(makeConfig(), makePrisma());
    vi.spyOn(http as unknown as { sleep: () => Promise<void> }, 'sleep').mockResolvedValue(undefined);
    const service = new BulbulService(http, makeConfig());

    await expect(
      service.synthesizeSpeech({
        text: 'Persistent 500 test.',
        speaker: 'simran_en_customer',
      }),
    ).rejects.toBeInstanceOf(BadGatewayException);
    expect(fetchSpy).toHaveBeenCalledTimes(3);
  });

  it('retries 429 and throws HttpException 429 when rate limit persists', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      new Response(JSON.stringify({ message: 'Too many requests' }), {
        status: 429,
        headers: { 'retry-after': '1' },
      }),
    );

    const http = new SarvamHttpService(makeConfig(), makePrisma());
    vi.spyOn(http as unknown as { sleep: () => Promise<void> }, 'sleep').mockResolvedValue(undefined);
    const service = new BulbulService(http, makeConfig());

    await expect(
      service.synthesizeSpeech({
        text: 'Rate limit test.',
        speaker: 'simran_en_customer',
      }),
    ).rejects.toSatisfy((err: unknown) => err instanceof HttpException && err.getStatus() === HttpStatus.TOO_MANY_REQUESTS);
    expect(fetchSpy).toHaveBeenCalledTimes(3);
  });

  it('does NOT retry 400 invalid request errors', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ error: { message: 'Speaker is not compatible' } }), {
        status: 400,
      }),
    );

    const http = new SarvamHttpService(makeConfig(), makePrisma());
    const service = new BulbulService(http, makeConfig());

    await expect(
      service.synthesizeSpeech({
        text: 'Invalid speaker test.',
        speaker: 'bad_speaker',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('throws GatewayTimeoutException on timeout', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      const err = new Error('Timed out');
      err.name = 'TimeoutError';
      throw err;
    });

    const http = new SarvamHttpService(makeConfig(), makePrisma());
    vi.spyOn(http as unknown as { sleep: () => Promise<void> }, 'sleep').mockResolvedValue(undefined);
    const service = new BulbulService(http, makeConfig());

    await expect(
      service.synthesizeSpeech({
        text: 'Timeout test.',
        speaker: 'simran_en_customer',
      }),
    ).rejects.toBeInstanceOf(GatewayTimeoutException);
  });
});
