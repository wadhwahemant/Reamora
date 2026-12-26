import { apiFetch } from "@/lib/api/client";
import { isDevPreviewSession } from "@/lib/dev-preview-session";
import { useAuthStore } from "@/stores/auth.store";
import { useLibraryStore, type Playlist } from "@/stores/library.store";
import type { Collection, CollectionBookItem, CollectionDetail } from "@/types";
import type {
  CreateCollectionInput,
  ICollectionsService,
  ListCollectionsParams,
  LocalCollectionImportItem,
  UpdateCollectionInput,
} from "../interfaces/collections.service";

interface ApiListCollectionsResponse {
  collections: Collection[];
  pagination: {
    page: number;
    limit: number;
    total: number;
  };
}

function playlistToCollection(pl: Playlist): Collection {
  const now = new Date().toISOString();
  return {
    id: pl.id,
    ownerId: pl.ownerId ?? useAuthStore.getState().user?.id ?? "",
    title: pl.name,
    description: pl.description || null,
    coverUrl: pl.coverUrl,
    visibility: pl.visibility ?? "PRIVATE",
    accessTier: pl.accessTier ?? "FREE",
    isAdminCurated: pl.isAdminCurated ?? false,
    isFavourite: pl.isFavourite,
    bookCount: pl.bookIds.length,
    bookIds: pl.bookIds,
    createdAt: now,
    updatedAt: now,
  };
}

function buildPreviewDetail(pl: Playlist): CollectionDetail {
  const books = useLibraryStore.getState().books;
  const items: CollectionBookItem[] = pl.bookIds.map((bookId, idx) => {
    const b = books.find((item) => item.id === bookId);
    return {
      id: `preview-cb-${pl.id}-${bookId}`,
      bookId,
      position: idx,
      title: b?.title ?? "Sample Book",
      author: b?.author ?? "Sample Author",
      coverUrl: b?.coverUrl ?? null,
      language: "en-IN",
      totalPages: 10,
      accessTier: "FREE",
      processingStatus: b?.processingStatus ?? "READY",
      addedAt: new Date().toISOString(),
    };
  });

  return {
    ...playlistToCollection(pl),
    books: items,
  };
}

export class CollectionsRestService implements ICollectionsService {
  async listCollections(params?: ListCollectionsParams): Promise<Collection[]> {
    if (isDevPreviewSession()) {
      const playlists = useLibraryStore.getState().playlists;
      return playlists.map(playlistToCollection);
    }

    const qs = new URLSearchParams();
    if (params?.page) qs.set("page", String(params.page));
    if (params?.limit) qs.set("limit", String(params.limit));
    if (params?.scope) qs.set("scope", params.scope);
    if (params?.visibility) qs.set("visibility", params.visibility);
    if (params?.accessTier) qs.set("accessTier", params.accessTier);
    if (params?.search) qs.set("search", params.search);

    const queryString = qs.toString();
    const res = await apiFetch<ApiListCollectionsResponse>(
      `/collections${queryString ? `?${queryString}` : ""}`
    );
    return res.collections;
  }

  async getCollectionDetail(collectionId: string): Promise<CollectionDetail> {
    if (isDevPreviewSession()) {
      const pl = useLibraryStore.getState().playlists.find((p) => p.id === collectionId);
      if (!pl) throw new Error("Collection not found in Dev Preview.");
      return buildPreviewDetail(pl);
    }
    return apiFetch<CollectionDetail>(`/collections/${encodeURIComponent(collectionId)}`);
  }

  async createCollection(input: CreateCollectionInput): Promise<CollectionDetail> {
    if (isDevPreviewSession()) {
      const user = useAuthStore.getState().user;
      const isAdmin = user?.role === "ADMIN";
      if (!isAdmin && (input.isAdminCurated || input.accessTier === "PREMIUM")) {
        throw new Error("Switch to ADMIN in the Dev Preview bar to curate or mark PREMIUM.");
      }
      const now = new Date().toISOString();
      const created: CollectionDetail = {
        id: `00000000-0000-4000-8000-${Date.now().toString().slice(-12).padStart(12, "0")}`,
        ownerId: user?.id ?? "",
        title: input.title,
        description: input.description ?? null,
        coverUrl: input.coverUrl ?? "/images/welcome-artwork.jpg",
        visibility: input.visibility ?? "PRIVATE",
        accessTier: isAdmin ? (input.accessTier ?? "FREE") : "FREE",
        isAdminCurated: isAdmin ? Boolean(input.isAdminCurated) : false,
        isFavourite: false,
        bookCount: 0,
        bookIds: [],
        createdAt: now,
        updatedAt: now,
        books: [],
      };
      useLibraryStore.getState().upsertCollection(created);
      return created;
    }

    return apiFetch<CollectionDetail>("/collections", {
      method: "POST",
      body: input,
    });
  }

  async updateCollection(
    collectionId: string,
    input: UpdateCollectionInput
  ): Promise<CollectionDetail> {
    if (isDevPreviewSession()) {
      const existing = useLibraryStore.getState().playlists.find((p) => p.id === collectionId);
      if (!existing) throw new Error("Collection not found.");
      const user = useAuthStore.getState().user;
      const isAdmin = user?.role === "ADMIN";
      if (!isAdmin && (input.isAdminCurated || input.accessTier === "PREMIUM")) {
        throw new Error("Switch to ADMIN in the Dev Preview bar to curate or mark PREMIUM.");
      }
      const base = playlistToCollection(existing);
      const updated: Collection = {
        ...base,
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.visibility !== undefined ? { visibility: input.visibility } : {}),
        ...(isAdmin && input.accessTier !== undefined ? { accessTier: input.accessTier } : {}),
        ...(isAdmin && input.isAdminCurated !== undefined
          ? { isAdminCurated: input.isAdminCurated }
          : {}),
        updatedAt: new Date().toISOString(),
      };
      useLibraryStore.getState().upsertCollection(updated);
      const refreshed = useLibraryStore.getState().playlists.find((p) => p.id === collectionId)!;
      return buildPreviewDetail(refreshed);
    }

    return apiFetch<CollectionDetail>(`/collections/${encodeURIComponent(collectionId)}`, {
      method: "PATCH",
      body: input,
    });
  }

  async deleteCollection(collectionId: string): Promise<void> {
    if (isDevPreviewSession()) {
      useLibraryStore.getState().removeCollection(collectionId);
      return;
    }

    await apiFetch<{ id: string; deleted: boolean }>(
      `/collections/${encodeURIComponent(collectionId)}`,
      { method: "DELETE" }
    );
  }

  async addBook(collectionId: string, bookId: string): Promise<CollectionDetail> {
    if (isDevPreviewSession()) {
      useLibraryStore.getState().addBookToPlaylist(collectionId, bookId);
      const pl = useLibraryStore.getState().playlists.find((p) => p.id === collectionId);
      if (!pl) throw new Error("Collection not found.");
      return buildPreviewDetail(pl);
    }

    return apiFetch<CollectionDetail>(
      `/collections/${encodeURIComponent(collectionId)}/books`,
      {
        method: "POST",
        body: { bookId },
      }
    );
  }

  async removeBook(collectionId: string, bookId: string): Promise<CollectionDetail> {
    if (isDevPreviewSession()) {
      useLibraryStore.getState().removeBookFromPlaylist(collectionId, bookId);
      const pl = useLibraryStore.getState().playlists.find((p) => p.id === collectionId);
      if (!pl) throw new Error("Collection not found.");
      return buildPreviewDetail(pl);
    }

    return apiFetch<CollectionDetail>(
      `/collections/${encodeURIComponent(collectionId)}/books/${encodeURIComponent(bookId)}`,
      { method: "DELETE" }
    );
  }

  async reorderBooks(collectionId: string, bookIds: string[]): Promise<CollectionDetail> {
    if (isDevPreviewSession()) {
      useLibraryStore.getState().reorderPlaylistBooks(collectionId, bookIds);
      const pl = useLibraryStore.getState().playlists.find((p) => p.id === collectionId);
      if (!pl) throw new Error("Collection not found.");
      return buildPreviewDetail(pl);
    }

    return apiFetch<CollectionDetail>(
      `/collections/${encodeURIComponent(collectionId)}/books/reorder`,
      {
        method: "PATCH",
        body: { bookIds },
      }
    );
  }

  async setFavourite(
    collectionId: string,
    favourite: boolean
  ): Promise<{ id: string; isFavourite: boolean }> {
    if (isDevPreviewSession()) {
      return { id: collectionId, isFavourite: favourite };
    }

    return apiFetch<{ id: string; isFavourite: boolean }>(
      `/collections/${encodeURIComponent(collectionId)}/favourite`,
      { method: favourite ? "POST" : "DELETE" }
    );
  }

  async importLocalCollections(
    collections: LocalCollectionImportItem[]
  ): Promise<{ importedCount: number; skippedCount: number; collections: Collection[] }> {
    if (isDevPreviewSession()) {
      return { importedCount: 0, skippedCount: collections.length, collections: [] };
    }

    return apiFetch("/collections/import", {
      method: "POST",
      body: { collections },
    });
  }
}
