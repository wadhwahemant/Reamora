import { Module } from '@nestjs/common';
import { SarvamModule } from '../sarvam/sarvam.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { NarrationController } from './narration.controller.js';
import { NarrationService } from './narration.service.js';

@Module({
  imports: [SarvamModule, StorageModule],
  controllers: [NarrationController],
  providers: [NarrationService],
  exports: [NarrationService],
})
export class NarrationModule {}
