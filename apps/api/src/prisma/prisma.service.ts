import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';
import type { EnvConfig } from '../config/env.schema.js';
import { PrismaClient } from '../generated/prisma/client.js';

const PLACEHOLDER_DATABASE_URL = 'postgresql://postgres:postgres@localhost:5432/reamora?schema=public';

/**
 * Shared singleton Prisma client backed by a single pg.Pool for PostgreSQL + pgvector.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);
  private readonly pool: pg.Pool;
  private readonly configured: boolean;

  constructor(configService: ConfigService<EnvConfig, true>) {
    const databaseUrl = configService.get('DATABASE_URL', { infer: true })?.trim();
    const configured = Boolean(databaseUrl);
    const pool = new pg.Pool({
      connectionString: databaseUrl || PLACEHOLDER_DATABASE_URL,
    });
    const adapter = new PrismaPg(pool);

    super({ adapter });

    this.pool = pool;
    this.configured = configured;
  }

  isDatabaseConfigured(): boolean {
    return this.configured;
  }

  ensureConfigured(): void {
    if (!this.configured) {
      throw new ServiceUnavailableException({
        code: 'DATABASE_NOT_CONFIGURED',
        message: 'PostgreSQL DATABASE_URL is not configured.',
      });
    }
  }

  async checkConnection(): Promise<boolean> {
    if (!this.configured) {
      return false;
    }
    await this.$queryRaw`SELECT 1`;
    return true;
  }

  async onModuleInit(): Promise<void> {
    if (!this.configured) {
      this.logger.warn(
        'DATABASE_URL is not configured; skipping PostgreSQL connection at startup.',
      );
      return;
    }

    await this.$connect();
    this.logger.log('Connected to PostgreSQL via Prisma.');
  }

  async onModuleDestroy(): Promise<void> {
    if (this.configured) {
      await this.$disconnect();
    }
    await this.pool.end();
  }
}
