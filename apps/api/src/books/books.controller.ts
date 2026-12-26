import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Patch,
  Post,
  Query,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  type AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator.js';
import { ResponseMessage } from '../common/decorators/response-message.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { SkipEnvelope } from '../common/decorators/skip-envelope.decorator.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import type { SignedDownloadResult, SignedUploadResult } from '../storage/storage.service.js';
import {
  audioSegmentIdParamSchema,
  bookIdParamSchema,
  type BookResponse,
  type CreateBookInput,
  createBookSchema,
  type DirectUploadBookBody,
  directUploadBookBodySchema,
  type InspectBookMetadataResponse,
  type ListBooksQuery,
  listBooksQuerySchema,
  type ListBooksResponse,
  MAX_BOOK_PDF_BYTES,
  type RequestBookUploadUrlInput,
  requestBookUploadUrlSchema,
  type UpdateBookAccessTierInput,
  updateBookAccessTierSchema,
  type UpdateBookMetadataInput,
  updateBookMetadataSchema,
} from './books.schemas.js';
import { BooksService, type UploadedBookFile } from './books.service.js';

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

  @Post('inspect')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_BOOK_PDF_BYTES },
    }),
  )
  @ResponseMessage('Book metadata extracted successfully')
  inspectBook(
    @UploadedFile() file: UploadedBookFile | undefined,
  ): InspectBookMetadataResponse {
    return this.booksService.inspectBookUpload(file);
  }

  @Post('upload')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_BOOK_PDF_BYTES },
    }),
  )
  @ResponseMessage('Book uploaded successfully')
  uploadBook(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: UploadedBookFile | undefined,
    @Body({ schema: directUploadBookBodySchema }) body: DirectUploadBookBody,
  ): Promise<BookResponse> {
    return this.booksService.uploadBookFile(user.id, file, body);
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

  @Get(':bookId/stream')
  @SkipEnvelope()
  @Header('Cache-Control', 'private, no-store')
  streamBook(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: bookIdParamSchema }) bookId: string,
  ): Promise<StreamableFile> {
    return this.booksService.streamBookPdf(user.id, bookId);
  }

  @Get(':bookId/audio/:audioSegmentId/stream')
  @SkipEnvelope()
  @Header('Cache-Control', 'private, max-age=3600')
  streamAudioSegment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: bookIdParamSchema }) bookId: string,
    @Param('audioSegmentId', { schema: audioSegmentIdParamSchema }) audioSegmentId: string,
  ): Promise<StreamableFile> {
    return this.booksService.streamAudioSegment(user.id, bookId, audioSegmentId);
  }

  @Get(':bookId')
  @ResponseMessage('Book retrieved successfully')
  getBook(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: bookIdParamSchema }) bookId: string,
  ): Promise<BookResponse> {
    return this.booksService.getBook(user.id, bookId);
  }

  @Patch(':bookId')
  @ResponseMessage('Book metadata updated successfully')
  updateBookMetadata(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: bookIdParamSchema }) bookId: string,
    @Body({ schema: updateBookMetadataSchema }) body: UpdateBookMetadataInput,
  ): Promise<BookResponse> {
    return this.booksService.updateBookMetadata(user.id, bookId, body);
  }

  @Patch(':bookId/access-tier')
  @UseGuards(RolesGuard)
  @Roles('ADMIN')
  @ResponseMessage('Book access tier updated successfully')
  updateBookAccessTier(
    @Param('bookId', { schema: bookIdParamSchema }) bookId: string,
    @Body({ schema: updateBookAccessTierSchema }) body: UpdateBookAccessTierInput,
  ): Promise<BookResponse> {
    return this.booksService.updateBookAccessTier(bookId, body.accessTier);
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
