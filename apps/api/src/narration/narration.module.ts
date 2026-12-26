import { Module } from '@nestjs/common';
import { CompanionModule } from '../companion/companion.module.js';
import { SarvamModule } from '../sarvam/sarvam.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { EmotionAnalysisService } from './emotion-analysis.service.js';
import { LivingNarratorService } from './living-narrator.service.js';
import { NarrationController } from './narration.controller.js';
import { NarrationService } from './narration.service.js';
import { PredictiveNarrationService } from './predictive-narration.service.js';

@Module({
  imports: [SarvamModule, StorageModule, CompanionModule],
  controllers: [NarrationController],
  providers: [
    NarrationService,
    EmotionAnalysisService,
    LivingNarratorService,
    PredictiveNarrationService,
  ],
  exports: [
    NarrationService,
    EmotionAnalysisService,
    LivingNarratorService,
    PredictiveNarrationService,
  ],
})
export class NarrationModule {}
