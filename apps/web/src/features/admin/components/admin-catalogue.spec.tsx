import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SidebarContent } from "@/components/layout/Sidebar";
import { UserMenu } from "@/components/shared/UserMenu";
import { ExploreView } from "@/features/explore/components/ExploreView";
import { services } from "@/services";
import { useAuthStore, useLibraryStore } from "@/stores";
import { AdminDashboardView } from "./AdminDashboardView";

vi.mock("next/navigation", () => ({
  usePathname: () => "/home",
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
  }),
}));

describe("Admin Identity, Dashboard & Public Catalogue (Frontend)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useLibraryStore.getState().resetLibrary();
    useAuthStore.getState().clearAuth();
  });

  it("shows ADMIN badge, Logged in as Administrator, and Admin Dashboard link only for ADMIN users", () => {
    useAuthStore.getState().setUser({
      id: "admin-1",
      email: "wadhwahemant77@gmail.com",
      displayName: "Hemant",
      avatarUrl: null,
      role: "ADMIN",
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt: "2026-01-01T00:00:00Z",
    });

    const { rerender } = render(<SidebarContent userName="Hemant" userEmail="wadhwahemant77@gmail.com" />);
    expect(screen.getByText("Admin Dashboard")).toBeInTheDocument();
    expect(screen.getByLabelText("Administrator badge")).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText("Open user menu"));
    expect(screen.getByText("Logged in as Administrator")).toBeInTheDocument();

    // Switch to normal USER
    useAuthStore.getState().setUser({
      id: "user-1",
      email: "reader@example.com",
      displayName: "Reader",
      avatarUrl: null,
      role: "USER",
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt: "2026-01-01T00:00:00Z",
    });

    rerender(<UserMenu name="Reader" email="reader@example.com" />);
    expect(screen.queryByLabelText("Administrator badge")).not.toBeInTheDocument();
    expect(screen.queryByText("Logged in as Administrator")).not.toBeInTheDocument();
  });

  it("blocks normal users from AdminDashboardView and renders catalogue management for ADMIN", async () => {
    useAuthStore.getState().setUser({
      id: "user-1",
      email: "reader@example.com",
      displayName: "Reader",
      avatarUrl: null,
      role: "USER",
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt: "2026-01-01T00:00:00Z",
    });

    const { rerender } = render(<AdminDashboardView />);
    expect(screen.getByText("Administrator Access Required")).toBeInTheDocument();

    vi.spyOn(services.catalogue, "getAdminOverview").mockResolvedValue({
      totalCatalogueBooks: 10,
      publishedBooks: 8,
      draftBooks: 1,
      unpublishedBooks: 1,
      processingBooks: 0,
      failedBooks: 0,
    });
    vi.spyOn(services.catalogue, "listAdminBooks").mockResolvedValue({
      books: [
        {
          id: "cat-1",
          title: "Pride and Prejudice",
          author: "Jane Austen",
          description: "Classic novel.",
          language: "en-IN",
          coverUrl: null,
          fileName: "pride.txt",
          format: "TXT",
          fileSize: 1024,
          totalPages: 120,
          processingStatus: "READY",
          processingError: null,
          source: "CATALOGUE",
          catalogueStatus: "DRAFT",
          genre: "Classic Literature",
          tags: ["classic"],
          sourceName: "Project Gutenberg",
          sourceUrl: "https://www.gutenberg.org/ebooks/1342",
          licenseInfo: "Public Domain",
          isFeatured: true,
          publishedAt: null,
          accessTier: "FREE",
          segmentCount: 50,
          chapterCount: 12,
          readerCount: 0,
          inMyLibrary: false,
          createdAt: "2026-12-26T00:00:00Z",
          updatedAt: "2026-12-26T00:00:00Z",
        },
      ],
      total: 1,
    });

    useAuthStore.getState().setUser({
      id: "admin-2",
      email: "tathagataryan2006@gmail.com",
      displayName: "Tathagat",
      avatarUrl: null,
      role: "ADMIN",
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt: "2026-01-01T00:00:00Z",
    });

    rerender(<AdminDashboardView />);

    await waitFor(() => {
      expect(screen.getByText("Pride and Prejudice")).toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: /Upload a Book/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Publish" })).toBeInTheDocument();
  });

  it("renders published catalogue books in Explore and lets readers add them to My Library", async () => {
    useAuthStore.getState().setUser({
      id: "user-1",
      email: "reader@example.com",
      displayName: "Reader",
      avatarUrl: null,
      role: "USER",
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt: "2026-01-01T00:00:00Z",
    });

    const catBook = {
      id: "cat-1",
      title: "The Time Machine",
      author: "H. G. Wells",
      description: "Time travel classic.",
      language: "en-IN",
      coverUrl: null,
      fileName: "time-machine.txt",
      format: "TXT" as const,
      fileSize: 1024,
      totalPages: 80,
      processingStatus: "READY",
      processingError: null,
      source: "CATALOGUE" as const,
      catalogueStatus: "PUBLISHED" as const,
      genre: "Science Fiction",
      tags: ["sci-fi"],
      sourceName: "Project Gutenberg",
      sourceUrl: "https://www.gutenberg.org/ebooks/35",
      licenseInfo: "Public Domain",
      isFeatured: true,
      publishedAt: "2026-12-26T00:00:00Z",
      accessTier: "FREE" as const,
      segmentCount: 30,
      chapterCount: 12,
      readerCount: 4,
      inMyLibrary: false,
      createdAt: "2026-12-26T00:00:00Z",
      updatedAt: "2026-12-26T00:00:00Z",
    };

    vi.spyOn(services.catalogue, "listPublicCatalogue").mockResolvedValue({
      featured: [catBook],
      recent: [catBook],
      popular: [catBook],
      books: [catBook],
      genres: ["Science Fiction"],
      total: 1,
    });
    const addSpy = vi
      .spyOn(services.catalogue, "addToLibrary")
      .mockResolvedValue({ bookId: "cat-1", inMyLibrary: true });

    render(<ExploreView />);

    await waitFor(() => {
      expect(screen.getAllByText("The Time Machine").length).toBeGreaterThanOrEqual(1);
    });

    fireEvent.click(screen.getByLabelText("Add The Time Machine to My Library"));
    fireEvent.click(await screen.findByRole("button", { name: /Save to My Library only/i }));
    await waitFor(() => {
      expect(addSpy).toHaveBeenCalledWith("cat-1");
    });
  });
});
