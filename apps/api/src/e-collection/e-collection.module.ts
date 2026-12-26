import { Module } from '@nestjs/common';
import { BooksModule } from '../books/books.module.js';
import { DocumentAiModule } from '../doc-ai/doc-ai.module.js';
import { ECollectionController } from './e-collection.controller.js';
import { ECollectionService } from './e-collection.service.js';

@Module({
  imports: [BooksModule, DocumentAiModule],
  controllers: [ECollectionController],
  providers: [ECollectionService],
  exports: [ECollectionService],
})
export class ECollectionModule {}
