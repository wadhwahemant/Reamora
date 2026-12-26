import type { Book, Chapter, DocumentAiLanguage, TextSegment } from "@/types";

export interface ListBooksParams {
  search?: string;
  category?: string;
}

export interface UploadBookInput {
  fileName: string;
  fileSize: number;
  title?: string;
  author?: string;
}

export interface ECollectionItem {
  fileName: string;
  title: string;
  fileSize: number;
  modifiedAt: string;
  isValidPdf: boolean;
  bookId: string | null;
  author: string | null;
  language: string | null;
  processingStatus: string | null;
  processingError: string | null;
  totalPages: number | null;
  segmentsCount: number;
  isParsed: boolean;
}

export interface ECollectionListResponse {
  folderPath: string;
  totalCount: number;
  items: ECollectionItem[];
}

export interface ParseECollectionInput {
  language?: DocumentAiLanguage;
  title?: string;
  author?: string;
  forceReparse?: boolean;
  contentType?: "printed" | "handwritten" | "mixed";
  digitalText?: boolean;
}

export interface ParseECollectionResult {
  alreadyParsed: boolean;
  bookId: string;
  jobId: string | null;
  status: string;
  fileName: string;
  title: string;
  language: string;
}

export interface ILibraryService {
  listBooks(params?: ListBooksParams): Promise<Book[]>;
  getBookById(bookId: string): Promise<Book>;
  getBookChapters(bookId: string): Promise<Chapter[]>;
  getBookSegments(bookId: string, chapterId?: string): Promise<TextSegment[]>;
  uploadBook(input: UploadBookInput): Promise<Book>;
  deleteBook(bookId: string): Promise<void>;
  listECollection(): Promise<ECollectionListResponse>;
  uploadToECollection(file: File): Promise<ECollectionItem>;
  parseECollectionPdf(
    fileName: string,
    options?: ParseECollectionInput
  ): Promise<ParseECollectionResult>;
  fetchECollectionPdfUrl(fileName: string): Promise<string>;
}
