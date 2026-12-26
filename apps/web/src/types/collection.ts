export type CollectionVisibility = "PRIVATE" | "PUBLIC";

export type AccessTier = "FREE" | "PREMIUM";

export interface CollectionBookItem {
  id: string;
  bookId: string;
  position: number;
  title: string;
  author: string | null;
  coverUrl: string | null;
  language: string;
  totalPages: number | null;
  accessTier: AccessTier;
  processingStatus: string;
  addedAt: string;
}

export interface Collection {
  id: string;
  ownerId: string;
  title: string;
  description: string | null;
  coverUrl: string | null;
  visibility: CollectionVisibility;
  accessTier: AccessTier;
  isAdminCurated: boolean;
  isFavourite: boolean;
  bookCount: number;
  bookIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface CollectionDetail extends Collection {
  books: CollectionBookItem[];
}
