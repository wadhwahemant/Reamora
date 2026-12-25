import { Module } from '@nestjs/common';
import { BulbulService } from './bulbul/bulbul.service.js';
import { DictateService } from './dictate/dictate.service.js';
import { SarvamEmbeddingsService } from './embeddings/sarvam-embeddings.service.js';
import { SarvamLlmService } from './llm/sarvam-llm.service.js';
import { SarvamPrismService } from './prism/sarvam-prism.service.js';
import { SaarasService } from './saaras/saaras.service.js';
import { SarvamHttpService } from './sarvam-http.service.js';
import { SarvamTranslateService } from './translate/sarvam-translate.service.js';
import { SarvamVoiceAgentsService } from './voice-agents/sarvam-voice-agents.service.js';

@Module({
  providers: [
    SarvamHttpService,
    BulbulService,
    SarvamLlmService,
    SarvamEmbeddingsService,
    SaarasService,
    DictateService,
    SarvamTranslateService,
    SarvamPrismService,
    SarvamVoiceAgentsService,
  ],
  exports: [
    SarvamHttpService,
    BulbulService,
    SarvamLlmService,
    SarvamEmbeddingsService,
    SaarasService,
    DictateService,
    SarvamTranslateService,
    SarvamPrismService,
    SarvamVoiceAgentsService,
  ],
})
export class SarvamModule {}
