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
} from '@nestjs/common';
import {
  type AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator.js';
import { ResponseMessage } from '../common/decorators/response-message.decorator.js';
import {
  type AddCollectionBookInput,
  addCollectionBookSchema,
  type CollectionDetailResponse,
  collectionBookIdParamSchema,
  collectionIdParamSchema,
  type CreateCollectionInput,
  createCollectionSchema,
  type ImportLocalCollectionsInput,
  importLocalCollectionsSchema,
  type ListCollectionsQuery,
  listCollectionsQuerySchema,
  type ListCollectionsResponse,
  type ReorderCollectionBooksInput,
  reorderCollectionBooksSchema,
  type UpdateCollectionInput,
  updateCollectionSchema,
} from './collections.schemas.js';
import { CollectionsService } from './collections.service.js';

@Controller('collections')
export class CollectionsController {
  constructor(private readonly collectionsService: CollectionsService) {}

  @Get()
  @ResponseMessage('Collections retrieved successfully')
  listCollections(
    @CurrentUser() user: AuthenticatedUser,
    @Query({ schema: listCollectionsQuerySchema }) query: ListCollectionsQuery,
  ): Promise<ListCollectionsResponse> {
    return this.collectionsService.listCollections(user, query);
  }

  @Post('import')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Local collections imported successfully')
  importCollections(
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: importLocalCollectionsSchema }) body: ImportLocalCollectionsInput,
  ) {
    return this.collectionsService.importLocalCollections(user, body);
  }

  @Get(':id')
  @ResponseMessage('Collection retrieved successfully')
  getCollectionDetail(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', { schema: collectionIdParamSchema }) id: string,
  ): Promise<CollectionDetailResponse> {
    return this.collectionsService.getCollectionDetail(user, id);
  }

  @Post()
  @ResponseMessage('Collection created successfully')
  createCollection(
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: createCollectionSchema }) body: CreateCollectionInput,
  ): Promise<CollectionDetailResponse> {
    return this.collectionsService.createCollection(user, body);
  }

  @Patch(':id')
  @ResponseMessage('Collection updated successfully')
  updateCollection(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', { schema: collectionIdParamSchema }) id: string,
    @Body({ schema: updateCollectionSchema }) body: UpdateCollectionInput,
  ): Promise<CollectionDetailResponse> {
    return this.collectionsService.updateCollection(user, id, body);
  }

  @Delete(':id')
  @ResponseMessage('Collection deleted successfully')
  deleteCollection(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', { schema: collectionIdParamSchema }) id: string,
  ): Promise<{ id: string; deleted: true }> {
    return this.collectionsService.deleteCollection(user, id);
  }

  @Post(':id/books')
  @ResponseMessage('Book added to collection')
  addBook(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', { schema: collectionIdParamSchema }) id: string,
    @Body({ schema: addCollectionBookSchema }) body: AddCollectionBookInput,
  ): Promise<CollectionDetailResponse> {
    return this.collectionsService.addBookToCollection(user, id, body);
  }

  @Delete(':id/books/:bookId')
  @ResponseMessage('Book removed from collection')
  removeBook(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', { schema: collectionIdParamSchema }) id: string,
    @Param('bookId', { schema: collectionBookIdParamSchema }) bookId: string,
  ): Promise<CollectionDetailResponse> {
    return this.collectionsService.removeBookFromCollection(user, id, bookId);
  }

  @Patch(':id/books/reorder')
  @ResponseMessage('Collection books reordered')
  reorderBooks(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', { schema: collectionIdParamSchema }) id: string,
    @Body({ schema: reorderCollectionBooksSchema }) body: ReorderCollectionBooksInput,
  ): Promise<CollectionDetailResponse> {
    return this.collectionsService.reorderBooks(user, id, body);
  }

  @Post(':id/favourite')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Collection added to favourites')
  favouriteCollection(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', { schema: collectionIdParamSchema }) id: string,
  ): Promise<{ id: string; isFavourite: boolean }> {
    return this.collectionsService.setFavourite(user, id, true);
  }

  @Delete(':id/favourite')
  @ResponseMessage('Collection removed from favourites')
  unfavouriteCollection(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', { schema: collectionIdParamSchema }) id: string,
  ): Promise<{ id: string; isFavourite: boolean }> {
    return this.collectionsService.setFavourite(user, id, false);
  }
}
