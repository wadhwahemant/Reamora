import { mockBooks, mockChapters, mockTextSegments } from "@/mocks";
import { useLibraryStore } from "@/stores/library.store";
import type { Collection, User, UserRole } from "@/types";

export const DEV_PREVIEW_USER_IDS = {
  USER: "00000000-0000-4000-8000-0000000000d1",
  ADMIN: "00000000-0000-4000-8000-0000000000a1",
} as const;

/**
 * Development Preview Mode is strictly gated to local development (`NODE_ENV === "development"`)
 * AND an explicit opt-in flag (`NEXT_PUBLIC_DEV_PREVIEW_MODE === "true"`).
 * It can never be enabled in production builds or production deployments.
 */
export function isDevPreviewEnabled(): boolean {
  return (
    process.env.NODE_ENV === "development" &&
    process.env.NEXT_PUBLIC_DEV_PREVIEW_MODE === "true"
  );
}

export function buildDevPreviewUser(role: UserRole = "USER"): User {
  const now = new Date().toISOString();
  if (role === "ADMIN") {
    return {
      id: DEV_PREVIEW_USER_IDS.ADMIN,
      email: "dev-admin@reamora.local",
      displayName: "Dev Preview Admin",
      avatarUrl: null,
      role: "ADMIN",
      createdAt: now,
      updatedAt: now,
    };
  }

  return {
    id: DEV_PREVIEW_USER_IDS.USER,
    email: "dev-preview@reamora.local",
    displayName: "Dev Preview Reader",
    avatarUrl: null,
    role: "USER",
    createdAt: now,
    updatedAt: now,
  };
}

export function seedDevPreviewLibrary(): void {
  const store = useLibraryStore.getState();
  if (store.books.length === 0) {
    store.syncFromServer(mockBooks, []);
    if (mockBooks[0] && Object.keys(store.readingPositions).length === 0) {
      store.saveReadingPosition({
        bookId: mockBooks[0].id,
        chapterId: null,
        textSegmentId: null,
        pageNumber: 3,
        progressPercentage: 68,
        segmentIndex: 0,
        furthestSegmentIndex: 0,
        audioOffsetSeconds: 84,
        narratorId: "",
        playbackSpeed: 1.0,
        updatedAt: new Date().toISOString(),
      });
    }
    for (const book of mockBooks) {
      const chapters = mockChapters.filter((ch) => ch.bookId === book.id);
      const chapterTitleById = new Map(chapters.map((ch) => [ch.id, ch.title]));
      const segments = mockTextSegments
        .filter((seg) => seg.bookId === book.id)
        .sort((a, b) => a.segmentIndex - b.segmentIndex)
        .map((seg, idx) => ({
          id: seg.id,
          index: idx,
          sectionIndex: 1,
          sectionTitle: (seg.chapterId && chapterTitleById.get(seg.chapterId)) || "Chapter 1",
          pageNumber: seg.pageNumber,
          type: "paragraph" as const,
          text: seg.text,
        }));

      if (segments.length > 0) {
        store.saveParsedBook({
          bookId: book.id,
          title: book.title,
          author: book.author,
          language: "en-IN",
          pageCount: book.totalPages,
          sectionCount: Math.max(1, chapters.length),
          markdown: segments.map((s) => s.text).join("\n\n"),
          segments,
          status: "completed",
          createdAt: book.createdAt,
        });
      }
    }
  }

  if (store.playlists.length === 0) {
    const now = new Date().toISOString();
    const demoCollections: Collection[] = [
      {
        id: "00000000-0000-4000-8000-00000000c001",
        ownerId: DEV_PREVIEW_USER_IDS.USER,
        title: "Demo Reading List",
        description: "Frontend-only preview collection for local UI exploration.",
        coverUrl: "/images/welcome-artwork.jpg",
        visibility: "PRIVATE",
        accessTier: "FREE",
        isAdminCurated: false,
        isFavourite: true,
        bookCount: Math.min(2, mockBooks.length),
        bookIds: mockBooks.slice(0, 2).map((b) => b.id),
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "00000000-0000-4000-8000-00000000c002",
        ownerId: DEV_PREVIEW_USER_IDS.ADMIN,
        title: "Editors' Curated Picks",
        description: "Sample admin-curated premium collection (preview metadata).",
        coverUrl: "/images/welcome-artwork.jpg",
        visibility: "PUBLIC",
        accessTier: "PREMIUM",
        isAdminCurated: true,
        isFavourite: false,
        bookCount: Math.min(1, mockBooks.length),
        bookIds: mockBooks.slice(0, 1).map((b) => b.id),
        createdAt: now,
        updatedAt: now,
      },
    ];
    store.syncCollectionsFromServer(demoCollections);
  }
}
