import type { Book, Chapter, TextSegment } from "@/types";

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

export interface ILibraryService {
  listBooks(params?: ListBooksParams): Promise<Book[]>;
  getBookById(bookId: string): Promise<Book>;
  getBookChapters(bookId: string): Promise<Chapter[]>;
  getBookSegments(bookId: string, chapterId?: string): Promise<TextSegment[]>;
  uploadBook(input: UploadBookInput): Promise<Book>;
  deleteBook(bookId: string): Promise<void>;
}
