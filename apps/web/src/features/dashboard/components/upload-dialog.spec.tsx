import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AudioPlayer } from "@/components/layout/AudioPlayer";
import { LibraryRestService } from "@/services/rest/library.rest";
import { useLibraryStore, usePlayerStore } from "@/stores";
import { UploadDialog } from "./UploadDialog";
import { YourLibrarySection } from "./YourLibrarySection";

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

  it("renders 'Add a Book' wording in YourLibrarySection and '--:-- / --:--' in AudioPlayer until audio metadata loads", () => {
    useLibraryStore.setState({
      books: [
        {
          id: "b-1",
          title: "Frankenstein; or, The Modern Prometheus",
          author: "Mary Shelley",
          genre: "EPUB",
          coverUrl: "https://storage.local/cover.png",
          progressPercentage: 0,
          chapterLabel: "Chapter 1",
          durationSeconds: 3600,
          isUploaded: true,
        },
      ],
    });
    usePlayerStore.setState({ activeBookId: "b-1", isPlaying: false });

    render(
      <>
        <YourLibrarySection
          books={useLibraryStore.getState().books}
          favouriteBookIds={[]}
          filter="Recently Added"
          onFilterChange={vi.fn()}
          activeBookId="b-1"
          isPlaying={false}
          onTogglePlay={vi.fn()}
          onOpenBook={vi.fn()}
          onToggleFavourite={vi.fn()}
          onViewAll={vi.fn()}
          onUploadBook={vi.fn()}
        />
        <AudioPlayer onOpenUpload={vi.fn()} />
      </>
    );

    expect(screen.getByText("Add a Book")).toBeInTheDocument();
    expect(screen.getByText("PDF, EPUB, and TXT supported")).toBeInTheDocument();
    expect(screen.getByText("--:-- / --:--")).toBeInTheDocument();
    expect(screen.queryByText("0:00 / 0:00")).not.toBeInTheDocument();

    const audioEl = document.querySelector("audio") as HTMLAudioElement;
    Object.defineProperty(audioEl, "duration", { configurable: true, value: 18 });
    fireEvent(audioEl, new Event("loadedmetadata"));

    expect(screen.getByText("0:00 / 0:18")).toBeInTheDocument();
  });

  it("surfaces meaningful backend error messages on EPUB upload failure", async () => {
    vi.spyOn(LibraryRestService.prototype, "inspectBookMetadata").mockResolvedValue({
      format: "EPUB",
      title: "Frankenstein; or, The modern Prometheus",
      author: "Mary Wollstonecraft Shelley",
      language: "en-IN",
      publisher: null,
      description: null,
      pageCount: 12,
      coverDataUrl: "data:image/png;base64,iVBORw0KGgo=",
      coverSource: "embedded",
      hasExtractableText: true,
    });

    vi.spyOn(LibraryRestService.prototype, "uploadBook").mockRejectedValue(
      new Error(
        "Database schema is out of date. Please apply pending database migrations and try again."
      )
    );

    render(
      <UploadDialog open={true} onOpenChange={vi.fn()} onBookUploaded={vi.fn()} />
    );

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const epubFile = new File(["PK\x03\x04epub-data"], "pg84-images-3.epub", {
      type: "application/epub+zip",
    });
    fireEvent.change(input, { target: { files: [epubFile] } });

    await waitFor(() => {
      expect((screen.getByLabelText(/Book title/i) as HTMLInputElement).value).toBe(
        "Frankenstein; or, The modern Prometheus"
      );
    });

    fireEvent.click(screen.getByRole("button", { name: /Start Parsing/i }));

    expect(
      await screen.findByText(
        "Database schema is out of date. Please apply pending database migrations and try again."
      )
    ).toBeInTheDocument();
  });
});
