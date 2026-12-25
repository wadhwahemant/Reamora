import { Module } from '@nestjs/common';
import { SarvamModule } from '../sarvam/sarvam.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { CompanionController } from './companion.controller.js';
import { CompanionService } from './companion.service.js';

@Module({
  imports: [SarvamModule, StorageModule],
  controllers: [CompanionController],
  providers: [CompanionService],
  exports: [CompanionService],
})
export class CompanionModule {}
