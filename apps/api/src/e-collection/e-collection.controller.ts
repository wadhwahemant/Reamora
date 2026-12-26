import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  StreamableFile,
  UploadedFile,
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
import { SkipEnvelope } from '../common/decorators/skip-envelope.decorator.js';
import {
  collectionFileNameParamSchema,
  type ECollectionBookItem,
  type ListECollectionResponse,
  type ParseCollectionPdfInput,
  parseCollectionPdfSchema,
  type ParseECollectionResponse,
} from './e-collection.schemas.js';
import { ECollectionService } from './e-collection.service.js';

@Controller('e-collection')
export class ECollectionController {
  constructor(private readonly eCollectionService: ECollectionService) {}

  @Get()
  @ResponseMessage('E-Collection PDFs retrieved successfully')
  listCollectionPdfs(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<ListECollectionResponse> {
    return this.eCollectionService.listCollectionPdfs(user.id, user.role);
  }

  @Post('upload')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_BOOK_PDF_BYTES },
    }),
  )
  @ResponseMessage('PDF uploaded to E-Collection folder')
  uploadToCollection(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: UploadedBookFile | undefined,
  ): Promise<ECollectionBookItem> {
    return this.eCollectionService.uploadPdfToCollection(user.id, file);
  }

  @Post(':fileName/parse')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Collection PDF queued for reading and parsing')
  parseCollectionPdf(
    @CurrentUser() user: AuthenticatedUser,
    @Param('fileName', { schema: collectionFileNameParamSchema }) fileName: string,
    @Body({ schema: parseCollectionPdfSchema }) body: ParseCollectionPdfInput,
  ): Promise<ParseECollectionResponse> {
    return this.eCollectionService.parseCollectionPdf(user.id, fileName, body, user.role);
  }

  @Get(':fileName/pdf')
  @SkipEnvelope()
  @Header('Cache-Control', 'private, no-store')
  streamCollectionPdf(
    @CurrentUser() user: AuthenticatedUser,
    @Param('fileName', { schema: collectionFileNameParamSchema }) fileName: string,
  ): Promise<StreamableFile> {
    return this.eCollectionService.streamCollectionPdf(user.id, fileName, user.role);
  }
}
