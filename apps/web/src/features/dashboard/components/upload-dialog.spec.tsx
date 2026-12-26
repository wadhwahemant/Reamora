import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LibraryRestService } from "@/services/rest/library.rest";
import { UploadDialog } from "./UploadDialog";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

describe("UploadDialog multi-format support (PDF, EPUB, TXT)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("sets accept attribute to .pdf, .epub, and .txt and validates unsupported formats", () => {
    render(
      <UploadDialog open={true} onOpenChange={vi.fn()} onBookUploaded={vi.fn()} />
    );

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    expect(input).not.toBeNull();
    expect(input.getAttribute("accept")).toBe(
      ".pdf,.epub,.txt,application/pdf,application/epub+zip,text/plain"
    );

    const unsupported = new File(["hello"], "notes.docx", {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });
    fireEvent.change(input, { target: { files: [unsupported] } });

    expect(
      screen.getByText(/Only PDF \(\.pdf\), EPUB \(\.epub\), and TXT \(\.txt\) files are supported\./i)
    ).toBeInTheDocument();
  });

  it("uploads and processes EPUB and TXT files directly into the reader store", async () => {
    const inspectSpy = vi
      .spyOn(LibraryRestService.prototype, "inspectBookMetadata")
      .mockResolvedValue({
        format: "EPUB",
        title: "Ocean Epistles",
        author: "Elena Vance",
        language: "en-IN",
        publisher: null,
        description: null,
        pageCount: 2,
        coverDataUrl: "data:image/svg+xml;base64,PHN2Zy8+",
        coverSource: "embedded",
        hasExtractableText: true,
      });

    const uploadSpy = vi
      .spyOn(LibraryRestService.prototype, "uploadBook")
      .mockResolvedValue({
      id: "book-epub-1",
      userId: "u-1",
      title: "Ocean Epistles",
      author: "Elena Vance",
      description: null,
      isbn: null,
      publisher: null,
      language: "en-IN",
      coverUrl: "https://storage.local/signed-cover.png",
      fileName: "ocean.epub",
      fileSize: 1200,
      totalPages: 2,
      totalChapters: 2,
      estimatedDurationSeconds: 180,
      processingStatus: "READY",
      processingError: null,
      categories: ["Uploaded"],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    const processTextSpy = vi
      .spyOn(LibraryRestService.prototype, "processTextBook")
      .mockResolvedValue({
        jobId: "direct-book-epub-1",
        bookId: "book-epub-1",
        title: "Ocean Epistles",
        author: "Elena Vance",
        markdown: "# Ocean Epistles\n\n## Chapter 1\n\nSunlight over the bay.",
        pageCount: 2,
        sectionCount: 1,
        segmentsSaved: 2,
        embeddingsGenerated: 0,
      });

    const onBookUploaded = vi.fn();
    render(
      <UploadDialog open={true} onOpenChange={vi.fn()} onBookUploaded={onBookUploaded} />
    );

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const epubFile = new File(["PK\x03\x04epub-data"], "ocean.epub", {
      type: "application/epub+zip",
    });
    fireEvent.change(input, { target: { files: [epubFile] } });

    await waitFor(() => {
      expect(inspectSpy).toHaveBeenCalledTimes(1);
      expect((screen.getByLabelText(/Book title/i) as HTMLInputElement).value).toBe(
        "Ocean Epistles"
      );
    });

    // OCR selector is hidden for non-PDF files
    expect(screen.queryByLabelText(/PDF & OCR mode/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Start Parsing/i }));

    await waitFor(() => {
      expect(uploadSpy).toHaveBeenCalledTimes(1);
      expect(processTextSpy).toHaveBeenCalledWith("book-epub-1");
    });

    expect(await screen.findByRole("button", { name: /Open Book Player/i })).toBeInTheDocument();
    expect(onBookUploaded).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "book-epub-1",
        title: "Ocean Epistles",
        author: "Elena Vance",
        coverUrl: "https://storage.local/signed-cover.png",
      })
    );
  });
});
