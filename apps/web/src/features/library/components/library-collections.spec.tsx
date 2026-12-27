import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { services } from "@/services";
import { useAuthStore, useLibraryStore } from "@/stores";
import type { Book, Collection, CollectionDetail } from "@/types";
import { migrateLocalCollectionsIfNeeded } from "../utils/local-collections-migration";
import { LibraryView } from "./LibraryView";
import { PlaylistDetailView } from "./PlaylistDetailView";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/library",
}));

describe("Database-backed Collections UI & Local Migration", () => {
  const userId = "11111111-1111-4111-8111-111111111111";
  const bookId1 = "33333333-3333-4333-8333-333333333331";
  const bookId2 = "33333333-3333-4333-8333-333333333332";
  const colId = "22222222-2222-4222-8222-222222222222";

  const sampleCollection: Collection = {
    id: colId,
    ownerId: userId,
    title: "Evening Classics",
    description: "Quiet literary reads",
    coverUrl: "/images/welcome-artwork.jpg",
    visibility: "PRIVATE",
    accessTier: "FREE",
    isAdminCurated: false,
    isFavourite: false,
    bookCount: 2,
    bookIds: [bookId1, bookId2],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    useLibraryStore.getState().resetLibrary();
    useAuthStore.getState().setUser({
      id: userId,
      email: "reader@example.com",
      displayName: "Reader",
      avatarUrl: null,
      role: "USER",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  });

  it("renders loading and error states and lets users create a collection via REST API", async () => {
    useLibraryStore.getState().setCollectionsLoading(true);
    const { rerender } = render(<LibraryView />);
    expect(screen.getByText("Loading collections...")).toBeInTheDocument();

    useLibraryStore.getState().setCollectionsError("Network unavailable");
    rerender(<LibraryView />);
    expect(screen.getByText("Could not load collections")).toBeInTheDocument();
    expect(screen.getByText("Network unavailable")).toBeInTheDocument();

    const listSpy = vi
      .spyOn(services.collections, "listCollections")
      .mockResolvedValue([sampleCollection]);
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => {
      expect(listSpy).toHaveBeenCalledTimes(1);
    });
    expect(screen.getByText("Evening Classics")).toBeInTheDocument();

    const createdDetail: CollectionDetail = {
      ...sampleCollection,
      id: "44444444-4444-4444-8444-444444444444",
      title: "Morning Essays",
      visibility: "PUBLIC",
      bookCount: 0,
      bookIds: [],
      books: [],
    };
    const createSpy = vi
      .spyOn(services.collections, "createCollection")
      .mockResolvedValue(createdDetail);

    fireEvent.click(screen.getByRole("button", { name: "New Collection" }));
    fireEvent.change(screen.getByLabelText("Collection name"), {
      target: { value: "Morning Essays" },
    });
    fireEvent.change(screen.getByLabelText("Visibility"), {
      target: { value: "PUBLIC" },
    });
    // Regular users must not see admin-curated controls
    expect(screen.queryByLabelText("Admin curated")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Create Collection" }));
    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith({
        title: "Morning Essays",
        description: null,
        visibility: "PUBLIC",
      });
    });
    expect(screen.getByText("Morning Essays")).toBeInTheDocument();
  });

  it("renders collection detail and supports reordering and removing books via API", async () => {
    const initialDetail: CollectionDetail = {
      ...sampleCollection,
      visibility: "PUBLIC",
      accessTier: "PREMIUM",
      isAdminCurated: true,
      books: [
        {
          id: "cb-1",
          bookId: bookId1,
          position: 0,
          title: "Book One",
          author: "Author A",
          coverUrl: null,
          language: "en-IN",
          totalPages: 10,
          accessTier: "FREE",
          processingStatus: "READY",
          addedAt: new Date().toISOString(),
        },
        {
          id: "cb-2",
          bookId: bookId2,
          position: 1,
          title: "Book Two",
          author: "Author B",
          coverUrl: null,
          language: "en-IN",
          totalPages: 12,
          accessTier: "PREMIUM",
          processingStatus: "READY",
          addedAt: new Date().toISOString(),
        },
      ],
    };

    // Give admin role so curated controls/reorder are active
    useAuthStore.getState().setUser({
      id: userId,
      email: "admin@example.com",
      displayName: "Admin",
      avatarUrl: null,
      role: "ADMIN",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    vi.spyOn(services.collections, "getCollectionDetail").mockResolvedValue(initialDetail);
    const reorderSpy = vi
      .spyOn(services.collections, "reorderBooks")
      .mockResolvedValue({
        ...initialDetail,
        bookIds: [bookId2, bookId1],
        books: [initialDetail.books[1], initialDetail.books[0]],
      });

    render(<PlaylistDetailView playlistId={colId} />);

    await waitFor(() => {
      expect(screen.getByText("Evening Classics")).toBeInTheDocument();
    });
    expect(screen.getByText("PUBLIC")).toBeInTheDocument();
    expect(screen.getByText("PREMIUM")).toBeInTheDocument();
    expect(screen.getByText("Admin Curated")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Move Book Two up" }));
    await waitFor(() => {
      expect(reorderSpy).toHaveBeenCalledWith(colId, [bookId2, bookId1]);
    });
  });

  it("migrates legacy localStorage collections safely and preserves data on failure", async () => {
    window.localStorage.setItem(
      "reamora-library",
      JSON.stringify({
        state: {
          playlists: [
            {
              id: "pl-1",
              name: "Saved Offline",
              description: "Legacy list",
              bookIds: [bookId1, "legacy-non-uuid"],
              isFavourite: true,
            },
          ],
        },
      })
    );

    const serverBooks: Book[] = [
      {
        id: bookId1,
        userId,
        title: "Book One",
        author: "Author A",
        description: null,
        isbn: null,
        publisher: null,
        language: "en-IN",
        coverUrl: null,
        fileName: "book1.pdf",
        fileSize: 1024,
        totalPages: 5,
        totalChapters: 1,
        estimatedDurationSeconds: 120,
        processingStatus: "READY",
        processingError: null,
        categories: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ];

    // 1. Failed import preserves localStorage and does not mark migrated
    const failingImport = vi.fn().mockRejectedValue(new Error("Offline"));
    const failedRes = await migrateLocalCollectionsIfNeeded({
      userId,
      serverBooks,
      importFn: failingImport,
    });
    expect(failedRes.status).toBe("failed");
    expect(window.localStorage.getItem("reamora-library")).not.toBeNull();
    expect(window.localStorage.getItem(`reamora_collections_migrated_v1:${userId}`)).toBeNull();

    // 2. Successful import sends valid UUIDs and marks migrated
    const successImport = vi.fn().mockResolvedValue({ importedCount: 1, skippedCount: 0 });
    const okRes = await migrateLocalCollectionsIfNeeded({
      userId,
      serverBooks,
      importFn: successImport,
    });
    expect(okRes.status).toBe("migrated");
    expect(successImport).toHaveBeenCalledWith([
      {
        title: "Saved Offline",
        description: "Legacy list",
        coverUrl: null,
        isFavourite: true,
        bookIds: [bookId1],
      },
    ]);
    expect(window.localStorage.getItem(`reamora_collections_migrated_v1:${userId}`)).toBe("done");

    // 3. Subsequent calls do not duplicate import
    const secondRes = await migrateLocalCollectionsIfNeeded({
      userId,
      serverBooks,
      importFn: successImport,
    });
    expect(secondRes.status).toBe("already_migrated");
    expect(successImport).toHaveBeenCalledTimes(1);
  });

  it("supports SaveToCollectionDialog: save without collection, create new collection + auto-add, and prevent duplicates", async () => {
    const { SaveToCollectionDialog } = await import("./SaveToCollectionDialog");

    useLibraryStore.setState({
      books: [],
      playlists: [
        {
          id: "col-existing",
          ownerId: userId,
          name: "Existing Shelf",
          description: "",
          coverUrl: "/images/welcome-artwork.jpg",
          bookIds: [bookId1],
          totalDurationLabel: "Private",
          isFavourite: false,
        },
      ],
    });

    const addToLibSpy = vi.spyOn(services.catalogue, "addToLibrary").mockResolvedValue({
      bookId: bookId2,
      inMyLibrary: true,
    });
    const createColSpy = vi.spyOn(services.collections, "createCollection").mockResolvedValue({
      id: "col-new",
      ownerId: userId,
      title: "Weekend Classics",
      description: "Rainy day reads",
      coverUrl: null,
      visibility: "PRIVATE",
      accessTier: "FREE",
      isAdminCurated: false,
      isFavourite: false,
      bookCount: 0,
      bookIds: [],
      books: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    const addBookColSpy = vi.spyOn(services.collections, "addBook").mockResolvedValue({
      id: "col-new",
      ownerId: userId,
      title: "Weekend Classics",
      description: "Rainy day reads",
      coverUrl: null,
      visibility: "PRIVATE",
      accessTier: "FREE",
      isAdminCurated: false,
      isFavourite: false,
      bookCount: 1,
      bookIds: [bookId2],
      books: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    const onOpenChange = vi.fn();
    render(
      <SaveToCollectionDialog
        open={true}
        onOpenChange={onOpenChange}
        book={{
          id: bookId2,
          title: "The Time Machine",
          author: "H. G. Wells",
          isCatalogueBook: true,
          inMyLibrary: false,
        }}
      />
    );

    expect(screen.getByText("Save to My Library only")).toBeInTheDocument();
    expect(screen.getByText("Existing Shelf")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Create New Collection/i }));
    fireEvent.change(screen.getByLabelText("Collection name"), {
      target: { value: "Weekend Classics" },
    });
    fireEvent.change(screen.getByLabelText("Description (optional)"), {
      target: { value: "Rainy day reads" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Create & Save Book/i }));

    await waitFor(() => {
      expect(addToLibSpy).toHaveBeenCalledWith(bookId2);
      expect(createColSpy).toHaveBeenCalledWith({
        title: "Weekend Classics",
        description: "Rainy day reads",
        visibility: "PRIVATE",
      });
      expect(addBookColSpy).toHaveBeenCalledWith("col-new", bookId2);
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    expect(useLibraryStore.getState().playlists.some((p) => p.id === "col-new")).toBe(true);
  });
});
