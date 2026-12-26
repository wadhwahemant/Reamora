import { Module } from '@nestjs/common';
import { BooksModule } from '../books/books.module.js';
import { DocumentAiModule } from '../doc-ai/doc-ai.module.js';
import { StorageModule } from '../storage/storage.module.js';
import {
  AdminCatalogueController,
  PublicCatalogueController,
} from './catalogue.controller.js';
import { CatalogueService } from './catalogue.service.js';

@Module({
  imports: [BooksModule, DocumentAiModule, StorageModule],
  controllers: [PublicCatalogueController, AdminCatalogueController],
  providers: [CatalogueService],
  exports: [CatalogueService],
})
export class CatalogueModule {}
