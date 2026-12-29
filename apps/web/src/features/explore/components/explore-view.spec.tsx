import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { services } from "@/services";
import type { CatalogueBookItem, PublicCatalogueResponse } from "@/services/rest/catalogue.rest";
import { useAuthStore, useLibraryStore, usePlayerStore } from "@/stores";
import { ExploreView } from "./ExploreView";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/explore",
}));

vi.mock("@/components/layout", () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock("@/features/library/components/SaveToCollectionDialog", () => ({
  SaveToCollectionDialog: ({
    open,
    book,
  }: {
    open: boolean;
    book: { title: string } | null;
  }) => (open && book ? <div role="dialog">Save {book.title}</div> : null),
}));

function makeCatalogueBook(idx: number, overrides?: Partial<CatalogueBookItem>): CatalogueBookItem {
  return {
    id: `cat-${idx}`,
    title: `Classic Book ${idx}`,
    author: `Author ${idx}`,
    description: `Description ${idx}`,
    language: "en",
    coverUrl: null,
    fileName: `book-${idx}.epub`,
    format: "EPUB",
    fileSize: 1024,
    totalPages: 100,
    processingStatus: "READY",
    processingError: null,
    source: "CATALOGUE",
    catalogueStatus: "PUBLISHED",
    genre: "Classic Literature",
    tags: ["classic"],
    sourceName: "Project Gutenberg",
    sourceUrl: "https://www.gutenberg.org",
    licenseInfo: "Public Domain",
    isFeatured: idx <= 4,
    publishedAt: new Date().toISOString(),
    accessTier: "FREE",
    segmentCount: 50,
    chapterCount: 10,
    readerCount: idx <= 5 ? 10 - idx : 0,
    inMyLibrary: idx <= 6,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

describe("ExploreView Reamora Catalogue", () => {
  const tenBooks = Array.from({ length: 10 }, (_, i) => makeCatalogueBook(i + 1));
  const catalogueResponse: PublicCatalogueResponse = {
    featured: tenBooks.slice(0, 4),
    popular: tenBooks.slice(0, 5),
    recent: tenBooks,
    books: tenBooks,
    genres: ["Classic Literature"],
    total: 10,
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    useAuthStore.setState({
      user: {
        id: "demo-user",
        email: "demo@reamora.app",
        displayName: "Reamora Demo Reviewer",
        avatarUrl: null,
        role: "USER",
        isDemo: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      isAuthenticated: true,
      hasCheckedSession: true,
    });
    useLibraryStore.setState({
      books: [],
      favouriteBookIds: [],
      uploadDialogOpen: false,
    });
    usePlayerStore.setState({
      activeBookId: null,
      isPlaying: false,
    });
  });

  it("renders all 10 published catalogue books with Read Now and Save buttons across all sections", async () => {
    vi.spyOn(services.catalogue, "listPublicCatalogue").mockResolvedValue(catalogueResponse);

    render(<ExploreView />);

    await waitFor(() => {
      expect(screen.getByText("10 published books")).toBeInTheDocument();
    });

    // 4 Featured + 5 Popular + 10 Recently Added = 19 catalogue cards, each with Read Now + Save
    const readNowLinks = screen.getAllByRole("link", { name: "Read Now" });
    expect(readNowLinks).toHaveLength(19);
    expect(readNowLinks[0]).toHaveAttribute("href", "/player/cat-1");

    const saveButtons = screen.getAllByRole("button", {
      name: /(Add|Remove) Classic Book \d+ (to|from) My Library/i,
    });
    expect(saveButtons).toHaveLength(19);

    fireEvent.click(saveButtons[0]);
    expect(screen.getByRole("dialog")).toHaveTextContent("Save Classic Book 1");
  });

  it("waits for session check before loading catalogue and shows retry on error", async () => {
    useAuthStore.setState({ hasCheckedSession: false, isAuthenticated: false });
    const listSpy = vi
      .spyOn(services.catalogue, "listPublicCatalogue")
      .mockRejectedValueOnce(new Error("Temporary network issue"))
      .mockResolvedValueOnce(catalogueResponse);

    render(<ExploreView />);
    expect(listSpy).not.toHaveBeenCalled();

    useAuthStore.setState({ hasCheckedSession: true, isAuthenticated: true });

    await waitFor(() => {
      expect(screen.getByText("Unable to load catalogue")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => {
      expect(screen.getByText("10 published books")).toBeInTheDocument();
    });
  });
});
