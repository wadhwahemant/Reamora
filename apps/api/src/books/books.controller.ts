import { Body, Controller, Delete, Get, Param, Post, Query } from '@nestjs/common';
import {
  type AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator.js';
import { ResponseMessage } from '../common/decorators/response-message.decorator.js';
import type { SignedDownloadResult, SignedUploadResult } from '../storage/storage.service.js';
import {
  bookIdParamSchema,
  type BookResponse,
  type CreateBookInput,
  createBookSchema,
  type ListBooksQuery,
  listBooksQuerySchema,
  type ListBooksResponse,
  type RequestBookUploadUrlInput,
  requestBookUploadUrlSchema,
} from './books.schemas.js';
import { BooksService } from './books.service.js';

@Controller('books')
export class BooksController {
  constructor(private readonly booksService: BooksService) {}

  @Post('upload-url')
  @ResponseMessage('Signed upload URL generated successfully')
  requestUploadUrl(
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: requestBookUploadUrlSchema }) body: RequestBookUploadUrlInput,
  ): Promise<SignedUploadResult & { bookId: string }> {
    return this.booksService.requestUploadUrl(user.id, body);
  }

  @Get()
  @ResponseMessage('Books retrieved successfully')
  listBooks(
    @CurrentUser() user: AuthenticatedUser,
    @Query({ schema: listBooksQuerySchema }) query: ListBooksQuery,
  ): Promise<ListBooksResponse> {
    return this.booksService.listBooks(user.id, query);
  }

  @Post()
  @ResponseMessage('Book created successfully')
  createBook(
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: createBookSchema }) body: CreateBookInput,
  ): Promise<BookResponse> {
    return this.booksService.createBook(user.id, body);
  }

  @Get(':bookId/download-url')
  @ResponseMessage('Signed download URL generated successfully')
  getDownloadUrl(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: bookIdParamSchema }) bookId: string,
  ): Promise<SignedDownloadResult & { bookId: string }> {
    return this.booksService.getDownloadUrl(user.id, bookId);
  }

  @Get(':bookId')
  @ResponseMessage('Book retrieved successfully')
  getBook(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: bookIdParamSchema }) bookId: string,
  ): Promise<BookResponse> {
    return this.booksService.getBook(user.id, bookId);
  }

  @Delete(':bookId')
  @ResponseMessage('Book deleted successfully')
  deleteBook(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: bookIdParamSchema }) bookId: string,
  ): Promise<{ id: string; deleted: true }> {
    return this.booksService.deleteBook(user.id, bookId);
  }
}
