import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { createObserveModule } from '@nestjs/observe';
import { ExtendedAiModule } from './ai/extended-ai.module.js';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AudioModule } from './audio/audio.module.js';
import { AuthModule } from './auth/auth.module.js';
import { BooksModule } from './books/books.module.js';
import { CacheModule } from './cache/cache.module.js';
import { CatalogueModule } from './catalogue/catalogue.module.js';
import { CollectionsModule } from './collections/collections.module.js';
import { CompanionModule } from './companion/companion.module.js';
import { validateEnv } from './config/env.schema.js';
import { DocumentAiModule } from './doc-ai/doc-ai.module.js';
import { NarrationModule } from './narration/narration.module.js';
import { NarratorsModule } from './narrators/narrators.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { ProgressModule } from './progress/progress.module.js';
import { SarvamModule } from './sarvam/sarvam.module.js';
import { SearchModule } from './search/search.module.js';
import { StorageModule } from './storage/storage.module.js';
import { StreaksModule } from './streaks/streaks.module.js';
import { TranslationModule } from './translation/translation.module.js';
import { UsersModule } from './users/users.module.js';
import { VisualReaderModule } from './visual-reader/visual-reader.module.js';
import { VoiceModule } from './voice/voice.module.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    // Distributed tracing, auto-correlated logs, request/job metrics, error
    // telemetry, alarms, and more — out of the box. Sign up at https://observe.nestjs.com,
    // then run `npx @nestjs/observe link` to write your key pair into .env.
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY ?? 'YOUR_APP_KEY',
      appSecret: process.env.OBSERVE_APP_SECRET ?? 'YOUR_APP_SECRET',
      serviceId: 'api',
    }),
    ConfigModule.forRoot({
      isGlobal: true,
      ignoreEnvFile: process.env.NODE_ENV === 'test',
      validate: validateEnv,
    }),
    PrismaModule,
    CacheModule,
    AuthModule,
    UsersModule,
    StorageModule,
    SarvamModule,
    NarratorsModule,
    AudioModule,
    BooksModule,
    CatalogueModule,
    CollectionsModule,
    DocumentAiModule,
    NarrationModule,
    ProgressModule,
    CompanionModule,
    SearchModule,
    VoiceModule,
    TranslationModule,
    StreaksModule,
    VisualReaderModule,
    ExtendedAiModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
