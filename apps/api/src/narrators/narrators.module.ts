import { Module } from '@nestjs/common';
import { SarvamModule } from '../sarvam/sarvam.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { NarratorsController } from './narrators.controller.js';
import { NarratorsService } from './narrators.service.js';

@Module({
  imports: [SarvamModule, StorageModule],
  controllers: [NarratorsController],
  providers: [NarratorsService],
  exports: [NarratorsService],
})
export class NarratorsModule {}
