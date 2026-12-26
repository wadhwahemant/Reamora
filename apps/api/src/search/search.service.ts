import { Controller, Get, Injectable, NotFoundException, Param, Query } from '@nestjs/common';
import { z } from 'zod';
import { buildReadableBookWhere } from '../books/book-access.util.js';
import { CompanionService } from '../companion/companion.service.js';
import {
  type AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator.js';
import { ResponseMessage } from '../common/decorators/response-message.decorator.js';
import { PrismaService } from '../prisma/prisma.service.js';

const searchBookIdParamSchema = z.uuid({
  message: 'bookId must be a valid UUID.',
});

const bookSearchQuerySchema = z.object({
  q: z.string().trim().min(1, 'Search query q is required.').max(500),
  limit: z.coerce.number().int().min(1).max(20).default(8),
  respectSpoilerBoundary: z.stringbool().default(true),
});

export type BookSearchQuery = z.infer<typeof bookSearchQuerySchema>;

export interface BookSearchResultResponse {
  bookId: string;
  query: string;
  retrievalMode: 'semantic' | 'keyword';
  spoilerShield: {
    active: boolean;
    permittedMaxSegmentIndex: number;
    totalSegments: number;
    restrictedFutureContent: boolean;
  };
  results: Array<{
    textSegmentId: string;
    segmentIndex: number;
    pageNumber: number | null;
    chapterTitle: string | null;
    text: string;
    relevanceScore: number;
  }>;
}

@Injectable()
export class SearchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly companionService: CompanionService,
  ) {}

  async searchBook(
    userId: string,
    bookId: string,
    query: BookSearchQuery,
  ): Promise<BookSearchResultResponse> {
    this.prisma.ensureConfigured();

    const book = await this.prisma.book.findFirst({
      where: buildReadableBookWhere(userId, bookId),
      select: { id: true },
    });

    if (!book) {
      throw new NotFoundException({
        code: 'BOOK_NOT_FOUND',
        message: 'Book not found.',
      });
    }

    const boundary = await this.companionService.resolveReadingBoundary({
      userId,
      bookId: book.id,
      conversationSpoilerPermission: !query.respectSpoilerBoundary,
    });

    const { passages, retrievalMode } = await this.companionService.retrievePassages({
      userId,
      bookId: book.id,
      query: query.q,
      boundary,
      topK: query.limit,
    });

    return {
      bookId: book.id,
      query: query.q,
      retrievalMode,
      spoilerShield: {
        active: !boundary.allowSpoilers,
        permittedMaxSegmentIndex: boundary.permittedMaxSegmentIndex,
        totalSegments: boundary.totalSegments,
        restrictedFutureContent: boundary.restrictedFutureContent,
      },
      results: passages.map((p) => ({
        textSegmentId: p.textSegmentId,
        segmentIndex: p.segmentIndex,
        pageNumber: p.pageNumber,
        chapterTitle: p.chapterTitle,
        text: p.text,
        relevanceScore: p.relevanceScore,
      })),
    };
  }
}

@Controller('books/:bookId')
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  @Get('search')
  @ResponseMessage('Book search completed successfully')
  searchBook(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: searchBookIdParamSchema }) bookId: string,
    @Query({ schema: bookSearchQuerySchema }) query: BookSearchQuery,
  ): Promise<BookSearchResultResponse> {
    return this.searchService.searchBook(user.id, bookId, query);
  }
}
