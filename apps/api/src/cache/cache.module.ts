import { Global, Injectable, Logger, Module, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import net from 'node:net';

interface MemoryCacheEntry {
  value: string;
  expiresAt: number;
}

/**
 * High-speed TTL cache with L1 in-memory store and optional Redis RESP (REDIS_URL) support.
 * Keeps hot metadata, book segments, and signed Supabase Storage audio URLs at <1ms latency.
 */
@Injectable()
export class CacheService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CacheService.name);
  private readonly memory = new Map<string, MemoryCacheEntry>();
  private readonly maxMemoryEntries = 2000;
  private redisUrl: string | null = null;
  private redisAvailable = false;

  constructor(private readonly configService: ConfigService) {}

  async onModuleInit(): Promise<void> {
    const configured = this.configService.get<string>('REDIS_URL')?.trim();
    if (!configured) return;

    this.redisUrl = configured;
    const healthy = await this.pingRedis().catch(() => false);
    this.redisAvailable = healthy;
    if (healthy) {
      this.logger.log('Connected to Redis cache via REDIS_URL.');
    } else {
      this.logger.warn('REDIS_URL configured but unreachable; using in-memory TTL cache fallback.');
    }
  }

  onModuleDestroy(): void {
    this.memory.clear();
  }

  async getJson<T>(key: string): Promise<T | null> {
    const now = Date.now();
    const local = this.memory.get(key);
    if (local) {
      if (local.expiresAt > now) {
        return JSON.parse(local.value) as T;
      }
      this.memory.delete(key);
    }

    if (this.redisAvailable && this.redisUrl) {
      const raw = await this.redisCommand(['GET', key]).catch(() => null);
      if (typeof raw === 'string') {
        try {
          this.setMemory(key, raw, 60_000);
          return JSON.parse(raw) as T;
        } catch {
          return null;
        }
      }
    }

    return null;
  }

  async setJson(key: string, data: unknown, ttlSeconds = 300): Promise<void> {
    const serialized = JSON.stringify(data);
    this.setMemory(key, serialized, ttlSeconds * 1000);

    if (this.redisAvailable && this.redisUrl) {
      await this.redisCommand(['SETEX', key, String(ttlSeconds), serialized]).catch(() => undefined);
    }
  }

  async delete(key: string): Promise<void> {
    this.memory.delete(key);
    if (this.redisAvailable && this.redisUrl) {
      await this.redisCommand(['DEL', key]).catch(() => undefined);
    }
  }

  async deleteByPrefix(prefix: string): Promise<void> {
    for (const k of this.memory.keys()) {
      if (k.startsWith(prefix)) {
        this.memory.delete(k);
      }
    }
    if (this.redisAvailable && this.redisUrl) {
      const keys = await this.redisCommand(['KEYS', `${prefix}*`]).catch(() => null);
      if (Array.isArray(keys) && keys.length > 0) {
        const stringKeys = keys.filter((k): k is string => typeof k === 'string');
        if (stringKeys.length > 0) {
          await this.redisCommand(['DEL', ...stringKeys]).catch(() => undefined);
        }
      }
    }
  }

  private setMemory(key: string, value: string, ttlMs: number): void {
    if (this.memory.size >= this.maxMemoryEntries) {
      const firstKey = this.memory.keys().next().value;
      if (firstKey) this.memory.delete(firstKey);
    }
    this.memory.set(key, {
      value,
      expiresAt: Date.now() + ttlMs,
    });
  }

  private async pingRedis(): Promise<boolean> {
    const res = await this.redisCommand(['PING']);
    return res === 'PONG';
  }

  private redisCommand(args: string[]): Promise<unknown> {
    return new Promise((resolve, reject) => {
      if (!this.redisUrl) {
        resolve(null);
        return;
      }

      let parsedUrl: URL;
      try {
        parsedUrl = new URL(this.redisUrl);
      } catch (err) {
        reject(err);
        return;
      }

      const host = parsedUrl.hostname || '127.0.0.1';
      const port = Number(parsedUrl.port) || 6379;
      const socket = net.createConnection({ host, port, timeout: 1500 });
      let responseBuf = '';

      const finish = (err: Error | null, val?: unknown) => {
        socket.destroy();
        if (err) reject(err);
        else resolve(val);
      };

      socket.once('error', (err) => finish(err));
      socket.once('timeout', () => finish(new Error('Redis timeout')));

      socket.on('connect', () => {
        const encode = (parts: string[]) =>
          `*${parts.length}\r\n` +
          parts.map((p) => `$${Buffer.byteLength(p, 'utf8')}\r\n${p}\r\n`).join('');

        let payload = '';
        if (parsedUrl.password) {
          const authParts = parsedUrl.username
            ? ['AUTH', decodeURIComponent(parsedUrl.username), decodeURIComponent(parsedUrl.password)]
            : ['AUTH', decodeURIComponent(parsedUrl.password)];
          payload += encode(authParts);
        }
        payload += encode(args);
        socket.write(payload);
      });

      socket.on('data', (chunk) => {
        responseBuf += chunk.toString('utf8');
        // Handle optional AUTH +OK response followed by target command response
        const lines = responseBuf.split('\r\n');
        const effective = parsedUrl.password ? lines.slice(1).join('\r\n') : responseBuf;
        if (!effective) return;

        if (effective.startsWith('+')) {
          finish(null, effective.slice(1).split('\r\n')[0]);
        } else if (effective.startsWith('-')) {
          finish(new Error(effective.slice(1).split('\r\n')[0]));
        } else if (effective.startsWith(':')) {
          finish(null, Number(effective.slice(1).split('\r\n')[0]));
        } else if (effective.startsWith('$-1')) {
          finish(null, null);
        } else if (effective.startsWith('$')) {
          const firstCr = effective.indexOf('\r\n');
          if (firstCr !== -1) {
            const len = Number(effective.slice(1, firstCr));
            const body = effective.slice(firstCr + 2);
            if (Buffer.byteLength(body, 'utf8') >= len + 2) {
              finish(null, body.slice(0, len));
            }
          }
        } else if (effective.startsWith('*')) {
          // Return array elements for KEYS
          const arrLines = effective.split('\r\n');
          const count = Number(arrLines[0].slice(1));
          if (count === 0) {
            finish(null, []);
            return;
          }
          const items: string[] = [];
          for (let i = 1; i + 1 < arrLines.length && items.length < count; i += 2) {
            if (arrLines[i]?.startsWith('$')) {
              items.push(arrLines[i + 1] ?? '');
            }
          }
          if (items.length === count) {
            finish(null, items);
          }
        }
      });
    });
  }
}

@Global()
@Module({
  providers: [CacheService],
  exports: [CacheService],
})
export class CacheModule {}
