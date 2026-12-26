import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { MAX_BOOK_PDF_BYTES } from '../books/books.schemas.js';
import type { UploadedBookFile } from '../books/books.service.js';
import {
  type AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator.js';
import { ResponseMessage } from '../common/decorators/response-message.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import {
  type AdminListCatalogueQuery,
  adminListCatalogueQuerySchema,
  type AdminUpdateCatalogueBookInput,
  adminUpdateCatalogueBookSchema,
  type AdminUploadCatalogueBookInput,
  adminUploadCatalogueBookSchema,
  catalogueBookIdParamSchema,
  type PublicCatalogueQuery,
  publicCatalogueQuerySchema,
} from './catalogue.schemas.js';
import { CatalogueService } from './catalogue.service.js';

@Controller('catalogue')
export class PublicCatalogueController {
  constructor(private readonly catalogueService: CatalogueService) {}

  @Get()
  @ResponseMessage('Public catalogue retrieved successfully')
  listPublicCatalogue(
    @CurrentUser() user: AuthenticatedUser,
    @Query({ schema: publicCatalogueQuerySchema }) query: PublicCatalogueQuery,
  ) {
    return this.catalogueService.listPublicCatalogue(user.id, query);
  }

  @Get(':bookId')
  @ResponseMessage('Catalogue book retrieved successfully')
  getPublicBook(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: catalogueBookIdParamSchema }) bookId: string,
  ) {
    return this.catalogueService.getPublicBook(user.id, bookId);
  }

  @Post(':bookId/library')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Book added to your library')
  addToLibrary(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: catalogueBookIdParamSchema }) bookId: string,
  ) {
    return this.catalogueService.addToLibrary(user.id, bookId);
  }

  @Delete(':bookId/library')
  @ResponseMessage('Book removed from your library')
  removeFromLibrary(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: catalogueBookIdParamSchema }) bookId: string,
  ) {
    return this.catalogueService.removeFromLibrary(user.id, bookId);
  }
}

@Controller('admin/books')
@UseGuards(RolesGuard)
@Roles('ADMIN')
export class AdminCatalogueController {
  constructor(private readonly catalogueService: CatalogueService) {}

  @Get('overview')
  @ResponseMessage('Admin catalogue overview retrieved')
  getOverview() {
    return this.catalogueService.getAdminOverview();
  }

  @Get()
  @ResponseMessage('Admin catalogue books retrieved')
  listBooks(
    @Query({ schema: adminListCatalogueQuerySchema }) query: AdminListCatalogueQuery,
  ) {
    return this.catalogueService.listAdminBooks(query);
  }

  @Post('upload')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_BOOK_PDF_BYTES },
    }),
  )
  @ResponseMessage('Catalogue book uploaded')
  uploadBook(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: UploadedBookFile | undefined,
    @Body({ schema: adminUploadCatalogueBookSchema }) body: AdminUploadCatalogueBookInput,
  ) {
    return this.catalogueService.uploadAdminBook(user.id, file, body);
  }

  @Patch(':bookId')
  @ResponseMessage('Catalogue book metadata updated')
  updateBook(
    @Param('bookId', { schema: catalogueBookIdParamSchema }) bookId: string,
    @Body({ schema: adminUpdateCatalogueBookSchema }) body: AdminUpdateCatalogueBookInput,
  ) {
    return this.catalogueService.updateAdminBook(bookId, body);
  }

  @Post(':bookId/cover')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Catalogue book cover replaced')
  replaceCover(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: catalogueBookIdParamSchema }) bookId: string,
    @UploadedFile() file: UploadedBookFile | undefined,
  ) {
    return this.catalogueService.replaceAdminCover(user.id, bookId, file);
  }

  @Post(':bookId/publish')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Catalogue book published')
  publishBook(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: catalogueBookIdParamSchema }) bookId: string,
  ) {
    return this.catalogueService.publishBook(user.id, bookId);
  }

  @Post(':bookId/unpublish')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Catalogue book unpublished')
  unpublishBook(
    @Param('bookId', { schema: catalogueBookIdParamSchema }) bookId: string,
  ) {
    return this.catalogueService.unpublishBook(bookId);
  }

  @Delete(':bookId')
  @ResponseMessage('Catalogue book deleted')
  deleteBook(
    @Param('bookId', { schema: catalogueBookIdParamSchema }) bookId: string,
  ) {
    return this.catalogueService.deleteAdminBook(bookId);
  }
}
