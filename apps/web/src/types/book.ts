export type BookProcessingStatus =
  | "UPLOADED"
  | "VALIDATING"
  | "PROCESSING"
  | "EXTRACTING"
  | "ORGANISING"
  | "GENERATING_EMBEDDINGS"
  | "READY"
  | "FAILED";

export type AudioGenerationStatus = "PENDING" | "GENERATING" | "COMPLETED" | "FAILED";

export interface Book {
  id: string;
  userId: string;
  title: string;
  author: string;
  description: string | null;
  isbn: string | null;
  publisher: string | null;
  language: string;
  coverUrl: string | null;
  fileName: string;
  fileSize: number;
  totalPages: number;
  totalChapters: number;
  estimatedDurationSeconds: number;
  processingStatus: BookProcessingStatus;
  processingError: string | null;
  accessTier?: "FREE" | "PREMIUM";
  categories: string[];
  createdAt: string;
  updatedAt: string;
}

export interface Chapter {
  id: string;
  bookId: string;
  title: string;
  chapterNumber: number;
  startPage: number;
  endPage: number;
  startSegmentId: string | null;
  endSegmentId: string | null;
  estimatedDurationSeconds: number;
}

export interface TextSegment {
  id: string;
  bookId: string;
  chapterId: string | null;
  pageNumber: number;
  segmentIndex: number;
  text: string;
  wordCount: number;
  characterCount: number;
  estimatedDurationSeconds: number;
}

export interface AudioSegment {
  id: string;
  bookId: string;
  chapterId: string | null;
  textSegmentId: string;
  narratorId: string;
  durationSeconds: number;
  generationStatus: AudioGenerationStatus;
}
