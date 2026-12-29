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
      catalogue: null,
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

  it("shows empty message only when API returns 0 books and ignores stale responses", async () => {
    let resolveStale!: (v: PublicCatalogueResponse) => void;
    let resolveLatest!: (v: PublicCatalogueResponse) => void;

    vi.spyOn(services.catalogue, "listPublicCatalogue")
      .mockImplementationOnce(
        () =>
          new Promise((r) => {
            resolveStale = r;
          })
      )
      .mockImplementationOnce(
        () =>
          new Promise((r) => {
            resolveLatest = r;
          })
      );

    useLibraryStore.setState({
      books: [
        {
          id: "lib-1",
          title: "Library Book",
          author: "Author",
          genre: "Fiction",
          coverUrl: "/images/welcome-artwork.jpg",
          progressPercentage: 0,
          chapterLabel: "Chapter 1",
          durationSeconds: 300,
        },
      ],
    });

    const { rerender } = render(<ExploreView />);
    expect(screen.getAllByText("Loading...").length).toBeGreaterThanOrEqual(1);

    await waitFor(() => {
      expect(typeof resolveStale).toBe("function");
    });

    // Trigger a newer request (e.g. session refresh / sign-in transition)
    useAuthStore.setState({ isAuthenticated: false, hasCheckedSession: true });
    rerender(<ExploreView />);
    useAuthStore.setState({ isAuthenticated: true, hasCheckedSession: true });
    rerender(<ExploreView />);

    await waitFor(() => {
      expect(typeof resolveLatest).toBe("function");
    });

    // Latest resolves with 10 books
    resolveLatest(catalogueResponse);
    await waitFor(() => {
      expect(screen.getByText("10 published books")).toBeInTheDocument();
    });

    // Stale resolves later with empty -> must NOT overwrite the 10 books!
    resolveStale({
      featured: [],
      popular: [],
      recent: [],
      books: [],
      genres: [],
      total: 0,
    });
    await waitFor(() => {
      expect(screen.getByText("10 published books")).toBeInTheDocument();
    });
  });

  it("renders No books published yet when backend returns empty catalogue", async () => {
    vi.spyOn(services.catalogue, "listPublicCatalogue").mockResolvedValue({
      featured: [],
      popular: [],
      recent: [],
      books: [],
      genres: [],
      total: 0,
    });

    render(<ExploreView />);
    await waitFor(() => {
      expect(screen.getByText("No books published yet")).toBeInTheDocument();
    });
  });

  it("renders Read Now and Save buttons consistently in Popular Picks and My Uploads and opens SaveToCollectionDialog", async () => {
    vi.spyOn(services.catalogue, "listPublicCatalogue").mockResolvedValue({
      featured: [],
      popular: [],
      recent: [],
      books: [],
      genres: [],
      total: 0,
    });
    useLibraryStore.setState({
      books: [
        {
          id: "pick-book-1",
          title: "Popular Pick Title",
          author: "Author One",
          genre: "Fiction",
          chapterLabel: "Chapter 1",
          durationLabel: "~1h",
          coverUrl: "/cover1.jpg",
          coverColor: "#4c1d95",
          totalPages: 10,
          chapters: 1,
        },
        {
          id: "upload-book-1",
          title: "Uploaded Book Title",
          author: "Author Two",
          genre: "Uploaded",
          chapterLabel: "Chapter 1",
          durationLabel: "~30m",
          coverUrl: "/cover2.jpg",
          coverColor: "#4c1d95",
          totalPages: 5,
          chapters: 1,
        },
      ] as never,
    });

    render(<ExploreView />);

    const readNowLinks = await screen.findAllByRole("link", { name: /Read Now/i });
    const hrefs = readNowLinks.map((el) => el.getAttribute("href"));
    expect(hrefs).toContain("/player/pick-book-1");
    expect(hrefs).toContain("/player/upload-book-1");

    const savePickBtn = screen.getByRole("button", {
      name: /(Add|Remove) Popular Pick Title (to|from) My Library/i,
    });
    expect(
      screen.getAllByRole("button", {
        name: /(Add|Remove) Uploaded Book Title (to|from) My Library/i,
      })
    ).toHaveLength(2);

    fireEvent.click(savePickBtn);
    await waitFor(() => {
      expect(screen.getByRole("dialog")).toBeInTheDocument();
    });
  });
});
