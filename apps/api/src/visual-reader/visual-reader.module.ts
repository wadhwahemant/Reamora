import { Module } from '@nestjs/common';
import { SarvamModule } from '../sarvam/sarvam.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { GeminiImageService } from './gemini-image.service.js';
import { CloudflareImageService } from './cloudflare-image.service.js';
import { VisualReaderController } from './visual-reader.controller.js';
import { VisualReaderRateLimiterService } from './visual-reader-rate-limiter.service.js';
import { VisualReaderService } from './visual-reader.service.js';

@Module({
  imports: [SarvamModule, StorageModule],
  controllers: [VisualReaderController],
  providers: [
    GeminiImageService,
    CloudflareImageService,
    VisualReaderRateLimiterService,
    VisualReaderService,
  ],
  exports: [VisualReaderService, GeminiImageService, CloudflareImageService],
})
export class VisualReaderModule {}
