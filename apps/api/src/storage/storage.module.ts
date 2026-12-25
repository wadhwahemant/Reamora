import { Module } from '@nestjs/common';
import { StorageService } from './storage.service.js';
import { STORAGE_PROVIDER } from './storage.types.js';
import { SupabaseStorageProvider } from './supabase-storage.provider.js';

@Module({
  providers: [
    SupabaseStorageProvider,
    {
      provide: STORAGE_PROVIDER,
      useExisting: SupabaseStorageProvider,
    },
    StorageService,
  ],
  exports: [StorageService, STORAGE_PROVIDER],
})
export class StorageModule {}
