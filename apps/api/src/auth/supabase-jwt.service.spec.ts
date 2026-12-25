import { ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SignJWT } from 'jose';
import type { EnvConfig } from '../config/env.schema.js';
import { SupabaseJwtService } from './supabase-jwt.service.js';

function makeConfig(overrides: Partial<EnvConfig> = {}): ConfigService<EnvConfig, true> {
  const values: EnvConfig = {
    NODE_ENV: 'test',
    PORT: 5000,
    WEB_URL: 'http://localhost:3000',
    SUPABASE_JWT_AUDIENCE: 'authenticated',
    R2_SIGNED_URL_TTL_SECONDS: 900,
    ...overrides,
  };
  return {
    get: (key: keyof EnvConfig) => values[key],
  } as unknown as ConfigService<EnvConfig, true>;
}

describe('SupabaseJwtService', () => {
  const secret = 'test-supabase-jwt-secret-at-least-32-chars';
  const userId = '11111111-1111-4111-8111-111111111111';

  it('verifies a valid HS256 Supabase Bearer token and extracts claims', async () => {
    const service = new SupabaseJwtService(makeConfig({ SUPABASE_JWT_SECRET: secret }));
    const token = await new SignJWT({
      email: 'reader@reamora.app',
      user_metadata: { full_name: 'Aryan Reader', avatar_url: 'https://example.com/a.png' },
    })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(userId)
      .setAudience('authenticated')
      .setExpirationTime('1h')
      .sign(new TextEncoder().encode(secret));

    const claims = await service.verifyToken(token);
    expect(claims).toEqual({
      sub: userId,
      email: 'reader@reamora.app',
      displayName: 'Aryan Reader',
      avatarUrl: 'https://example.com/a.png',
    });
  });

  it('throws 503 when neither SUPABASE_URL nor SUPABASE_JWT_SECRET is set', async () => {
    const service = new SupabaseJwtService(makeConfig());
    await expect(service.verifyToken('abc.def.ghi')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('rejects tokens signed with the wrong secret or missing UUID subject', async () => {
    const service = new SupabaseJwtService(makeConfig({ SUPABASE_JWT_SECRET: secret }));
    const badSig = await new SignJWT({ email: 'x@y.com' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(userId)
      .setAudience('authenticated')
      .setExpirationTime('1h')
      .sign(new TextEncoder().encode('wrong-secret-key-wrong-secret-key'));

    await expect(service.verifyToken(badSig)).rejects.toBeInstanceOf(UnauthorizedException);

    const nonUuidSub = await new SignJWT({ email: 'x@y.com' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('not-a-uuid')
      .setAudience('authenticated')
      .setExpirationTime('1h')
      .sign(new TextEncoder().encode(secret));

    await expect(service.verifyToken(nonUuidSub)).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
