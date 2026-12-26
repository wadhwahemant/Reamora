import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { services } from "@/services";
import * as docAiService from "@/services/document-ai.service";
import { useAuthStore, useLibraryStore } from "@/stores";
import { ECollectionView } from "./ECollectionView";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
  }),
  usePathname: () => "/e-collection",
}));

vi.mock("@/components/layout", () => ({
  AppShell: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

describe("ECollectionView", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useAuthStore.setState({
      isAuthenticated: true,
      hasCheckedSession: true,
      user: {
        id: "user-1",
        email: "reader@reamora.app",
        displayName: "Reader",
        avatarUrl: null,
        createdAt: "2026-12-26T00:00:00.000Z",
        updatedAt: "2026-12-26T00:00:00.000Z",
      },
    });
    useLibraryStore.getState().resetLibrary();
  });

  it("displays downloaded PDFs from collections folder and parses them for reading", async () => {
    const listSpy = vi
      .spyOn(services.library, "listECollection")
      .mockResolvedValueOnce({
        folderPath: "d:\\Reamora\\collections",
        totalCount: 2,
        items: [
          {
            fileName: "meditations_marcus.pdf",
            title: "Meditations Marcus",
            fileSize: 512000,
            modifiedAt: "2026-12-26T00:00:00.000Z",
            isValidPdf: true,
            bookId: null,
            author: null,
            language: null,
            processingStatus: null,
            processingError: null,
            totalPages: null,
            segmentsCount: 0,
            isParsed: false,
          },
          {
            fileName: "little_prince.pdf",
            title: "The Little Prince",
            fileSize: 256000,
            modifiedAt: "2026-12-26T00:00:00.000Z",
            isValidPdf: true,
            bookId: "book-ready-1",
            author: "Antoine de Saint-Exupery",
            language: "en-IN",
            processingStatus: "READY",
            processingError: null,
            totalPages: 14,
            segmentsCount: 38,
            isParsed: true,
          },
        ],
      })
      .mockResolvedValueOnce({
        folderPath: "d:\\Reamora\\collections",
        totalCount: 2,
        items: [
          {
            fileName: "meditations_marcus.pdf",
            title: "Meditations",
            fileSize: 512000,
            modifiedAt: "2026-12-26T00:00:00.000Z",
            isValidPdf: true,
            bookId: "book-new-1",
            author: "Downloaded PDF",
            language: "en-IN",
            processingStatus: "READY",
            processingError: null,
            totalPages: 12,
            segmentsCount: 24,
            isParsed: true,
          },
          {
            fileName: "little_prince.pdf",
            title: "The Little Prince",
            fileSize: 256000,
            modifiedAt: "2026-12-26T00:00:00.000Z",
            isValidPdf: true,
            bookId: "book-ready-1",
            author: "Antoine de Saint-Exupery",
            language: "en-IN",
            processingStatus: "READY",
            processingError: null,
            totalPages: 14,
            segmentsCount: 38,
            isParsed: true,
          },
        ],
      });

    const parseSpy = vi
      .spyOn(services.library, "parseECollectionPdf")
      .mockResolvedValue({
        alreadyParsed: false,
        bookId: "book-new-1",
        jobId: "job-new-1",
        status: "processing",
        fileName: "meditations_marcus.pdf",
        title: "Meditations",
        language: "en-IN",
      });

    const pollSpy = vi.spyOn(docAiService, "pollUntilParsed").mockResolvedValue({
      jobId: "job-new-1",
      bookId: "book-new-1",
      status: "completed",
      title: "Meditations",
      markdown: "# Book One\n\nBegin the morning by saying to yourself...",
      pageCount: 12,
      sectionCount: 1,
      segmentsSaved: 24,
    });

    render(<ECollectionView />);

    expect(await screen.findByText("Meditations Marcus")).toBeInTheDocument();
    expect(screen.getByText("The Little Prince")).toBeInTheDocument();
    expect(screen.getByText(/d:\\Reamora\\collections/i)).toBeInTheDocument();

    const readyLink = screen.getByRole("link", { name: /Read & Listen/i });
    expect(readyLink).toHaveAttribute("href", "/player/book-ready-1");

    const parseBtn = screen.getByRole("button", { name: /Parse for Reading/i });
    fireEvent.click(parseBtn);

    await waitFor(() => {
      expect(parseSpy).toHaveBeenCalledWith(
        "meditations_marcus.pdf",
        expect.objectContaining({ language: "en-IN", forceReparse: false })
      );
      expect(pollSpy).toHaveBeenCalledWith(
        "job-new-1",
        "book-new-1",
        expect.any(Function)
      );
    });

    expect(await screen.findByText("Meditations")).toBeInTheDocument();
    expect(listSpy).toHaveBeenCalledTimes(2);
  });

  it("uploads a PDF directly into the collection folder", async () => {
    vi.spyOn(services.library, "listECollection").mockResolvedValue({
      folderPath: "collections",
      totalCount: 0,
      items: [],
    });
    const uploadSpy = vi
      .spyOn(services.library, "uploadToECollection")
      .mockResolvedValue({
        fileName: "new_story.pdf",
        title: "New Story",
        fileSize: 1024,
        modifiedAt: "2026-12-26T00:00:00.000Z",
        isValidPdf: true,
        bookId: null,
        author: null,
        language: null,
        processingStatus: null,
        processingError: null,
        totalPages: null,
        segmentsCount: 0,
        isParsed: false,
      });

    render(<ECollectionView />);

    await screen.findByText(/No PDFs in your E-Collection folder yet/i);

    const fileInput = screen.getByLabelText("Upload PDFs to E-Collection folder");
    const file = new File(["%PDF-1.7\ncontent"], "new_story.pdf", {
      type: "application/pdf",
    });

    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(uploadSpy).toHaveBeenCalledWith(file);
    });
  });

  it("forwards contentType and digitalText options and shows Retry Parsing on FAILED books", async () => {
    vi.spyOn(services.library, "listECollection").mockResolvedValue({
      folderPath: "collections/users/user-1",
      totalCount: 1,
      items: [
        {
          fileName: "handwritten_notes.pdf",
          title: "Handwritten Notes",
          fileSize: 2048,
          modifiedAt: "2026-12-26T00:00:00.000Z",
          isValidPdf: true,
          bookId: "book-failed-1",
          author: null,
          language: "en-IN",
          processingStatus: "FAILED",
          processingError: "Sarvam OCR rejected page 3",
          totalPages: null,
          segmentsCount: 0,
          isParsed: false,
        },
      ],
    });

    const parseSpy = vi
      .spyOn(services.library, "parseECollectionPdf")
      .mockResolvedValue({
        alreadyParsed: true,
        bookId: "book-failed-1",
        jobId: null,
        status: "completed",
        fileName: "handwritten_notes.pdf",
        title: "Handwritten Notes",
        language: "en-IN",
      });

    render(<ECollectionView />);

    expect(await screen.findByText("Parsing Failed")).toBeInTheDocument();
    expect(screen.getByText("Sarvam OCR rejected page 3")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Content type:/i), {
      target: { value: "handwritten" },
    });
    fireEvent.click(screen.getByLabelText(/Digital text PDF/i));
    fireEvent.click(screen.getByRole("button", { name: /Retry Parsing/i }));

    await waitFor(() => {
      expect(parseSpy).toHaveBeenCalledWith(
        "handwritten_notes.pdf",
        expect.objectContaining({
          language: "en-IN",
          contentType: "handwritten",
          digitalText: true,
          forceReparse: false,
        })
      );
    });
  });
});
