import { AppError } from "@/lib/errors";
import { mockBooks, mockChapters, mockTextSegments } from "@/mocks";
import type { Book, Chapter, TextSegment } from "@/types";
import type {
  ECollectionItem,
  ECollectionListResponse,
  ILibraryService,
  ListBooksParams,
  ParseECollectionInput,
  ParseECollectionResult,
  UploadBookInput,
} from "../interfaces/library.service";

const delay = (ms = 200) => new Promise((resolve) => setTimeout(resolve, ms));

export class MockLibraryService implements ILibraryService {
  private books: Book[] = [...mockBooks];

  async listBooks(params?: ListBooksParams): Promise<Book[]> {
    await delay(180);
    let results = [...this.books];

    if (params?.search) {
      const q = params.search.toLowerCase();
      results = results.filter(
        (b) =>
          b.title.toLowerCase().includes(q) ||
          b.author.toLowerCase().includes(q) ||
          (b.description?.toLowerCase().includes(q) ?? false)
      );
    }

    if (params?.category) {
      results = results.filter((b) => b.categories.includes(params.category!));
    }

    return results;
  }

  async getBookById(bookId: string): Promise<Book> {
    await delay(120);
    const book = this.books.find((b) => b.id === bookId);
    if (!book) {
      throw new AppError("Book not found.", "NOT_FOUND", 404);
    }
    return { ...book };
  }

  async getBookChapters(bookId: string): Promise<Chapter[]> {
    await delay(120);
    return mockChapters
      .filter((ch) => ch.bookId === bookId)
      .sort((a, b) => a.chapterNumber - b.chapterNumber);
  }

  async getBookSegments(bookId: string, chapterId?: string): Promise<TextSegment[]> {
    await delay(120);
    return mockTextSegments
      .filter((seg) => seg.bookId === bookId && (!chapterId || seg.chapterId === chapterId))
      .sort((a, b) => a.segmentIndex - b.segmentIndex);
  }

  async uploadBook(input: UploadBookInput): Promise<Book> {
    await delay(450);
    const now = new Date().toISOString();
    const newBook: Book = {
      id: `book-${Date.now()}`,
      userId: "user-1",
      title: input.title || input.fileName.replace(/\.pdf$/i, ""),
      author: input.author || "Unknown Author",
      description: "Simulated PDF upload ready for mock narration.",
      isbn: null,
      publisher: null,
      language: "en",
      coverUrl: null,
      fileName: input.fileName,
      fileSize: input.fileSize,
      totalPages: 120,
      totalChapters: 1,
      estimatedDurationSeconds: 3600,
      processingStatus: "READY",
      processingError: null,
      categories: ["Uploaded"],
      createdAt: now,
      updatedAt: now,
    };
    this.books = [newBook, ...this.books];
    return { ...newBook };
  }

  async deleteBook(bookId: string): Promise<void> {
    await delay(180);
    const exists = this.books.some((b) => b.id === bookId);
    if (!exists) {
      throw new AppError("Book not found.", "NOT_FOUND", 404);
    }
    this.books = this.books.filter((b) => b.id !== bookId);
  }

  async listECollection(): Promise<ECollectionListResponse> {
    await delay(100);
    return {
      folderPath: "collections",
      totalCount: 0,
      items: [],
    };
  }

  async uploadToECollection(file: File): Promise<ECollectionItem> {
    await delay(150);
    return {
      fileName: file.name,
      title: file.name.replace(/\.pdf$/i, ""),
      fileSize: file.size,
      modifiedAt: new Date().toISOString(),
      isValidPdf: true,
      bookId: null,
      author: null,
      language: "en-IN",
      processingStatus: null,
      processingError: null,
      totalPages: null,
      segmentsCount: 0,
      isParsed: false,
    };
  }

  async parseECollectionPdf(
    fileName: string,
    options?: ParseECollectionInput
  ): Promise<ParseECollectionResult> {
    await delay(150);
    return {
      alreadyParsed: false,
      bookId: `book-${Date.now()}`,
      jobId: `job-${Date.now()}`,
      status: "processing",
      fileName,
      title: options?.title || fileName.replace(/\.pdf$/i, ""),
      language: options?.language ?? "en-IN",
    };
  }

  async fetchECollectionPdfUrl(fileName: string): Promise<string> {
    await delay(50);
    return `/api/v1/e-collection/${encodeURIComponent(fileName)}/pdf`;
  }
}
