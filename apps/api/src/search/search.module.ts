import { Module } from '@nestjs/common';
import { CompanionModule } from '../companion/companion.module.js';
import { SearchController, SearchService } from './search.service.js';

@Module({
  imports: [CompanionModule],
  controllers: [SearchController],
  providers: [SearchService],
  exports: [SearchService],
})
export class SearchModule {}
