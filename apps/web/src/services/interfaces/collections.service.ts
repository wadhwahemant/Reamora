import type {
  AccessTier,
  Collection,
  CollectionDetail,
  CollectionVisibility,
} from "@/types";

export interface ListCollectionsParams {
  page?: number;
  limit?: number;
  scope?: "all" | "mine" | "public" | "curated" | "favourites";
  visibility?: CollectionVisibility;
  accessTier?: AccessTier;
  search?: string;
}

export interface CreateCollectionInput {
  title: string;
  description?: string | null;
  coverUrl?: string | null;
  visibility?: CollectionVisibility;
  accessTier?: AccessTier;
  isAdminCurated?: boolean;
}

export interface UpdateCollectionInput {
  title?: string;
  description?: string | null;
  coverUrl?: string | null;
  visibility?: CollectionVisibility;
  accessTier?: AccessTier;
  isAdminCurated?: boolean;
}

export interface LocalCollectionImportItem {
  title: string;
  description?: string | null;
  coverUrl?: string | null;
  isFavourite?: boolean;
  bookIds: string[];
}

export interface ICollectionsService {
  listCollections(params?: ListCollectionsParams): Promise<Collection[]>;
  getCollectionDetail(collectionId: string): Promise<CollectionDetail>;
  createCollection(input: CreateCollectionInput): Promise<CollectionDetail>;
  updateCollection(collectionId: string, input: UpdateCollectionInput): Promise<CollectionDetail>;
  deleteCollection(collectionId: string): Promise<void>;
  addBook(collectionId: string, bookId: string): Promise<CollectionDetail>;
  removeBook(collectionId: string, bookId: string): Promise<CollectionDetail>;
  reorderBooks(collectionId: string, bookIds: string[]): Promise<CollectionDetail>;
  setFavourite(collectionId: string, favourite: boolean): Promise<{ id: string; isFavourite: boolean }>;
  importLocalCollections(
    collections: LocalCollectionImportItem[]
  ): Promise<{ importedCount: number; skippedCount: number; collections: Collection[] }>;
}
