export type DocumentAiLanguage =
  | "en-IN"
  | "hi-IN"
  | "bn-IN"
  | "ta-IN"
  | "te-IN"
  | "mr-IN"
  | "gu-IN"
  | "kn-IN"
  | "ml-IN"
  | "pa-IN"
  | "od-IN";

export type DocumentAiJobStatus =
  | "queued"
  | "pending"
  | "processing"
  | "running"
  | "completed"
  | "partially_completed"
  | "failed"
  | "rejected";

export const DOCUMENT_AI_TERMINAL_STATUSES: readonly DocumentAiJobStatus[] = [
  "completed",
  "partially_completed",
  "failed",
  "rejected",
] as const;

export const DOCUMENT_AI_LANGUAGES: ReadonlyArray<{
  value: DocumentAiLanguage;
  label: string;
}> = [
  { value: "en-IN", label: "English (en-IN)" },
  { value: "hi-IN", label: "Hindi (hi-IN)" },
  { value: "bn-IN", label: "Bengali (bn-IN)" },
  { value: "ta-IN", label: "Tamil (ta-IN)" },
  { value: "te-IN", label: "Telugu (te-IN)" },
  { value: "mr-IN", label: "Marathi (mr-IN)" },
  { value: "gu-IN", label: "Gujarati (gu-IN)" },
  { value: "kn-IN", label: "Kannada (kn-IN)" },
  { value: "ml-IN", label: "Malayalam (ml-IN)" },
  { value: "pa-IN", label: "Punjabi (pa-IN)" },
  { value: "od-IN", label: "Odia (od-IN)" },
];

export interface DocumentAiSubmitResponse {
  jobId: string;
  status: DocumentAiJobStatus;
  fileName: string;
  language: DocumentAiLanguage;
}

export interface DocumentAiStatusResponse {
  jobId: string;
  status: DocumentAiJobStatus;
  progressPercentage?: number;
  totalPages?: number;
  processedPages?: number;
  errorMessage?: string;
}

export interface DocumentAiParsedResult {
  jobId: string;
  status: DocumentAiJobStatus;
  title: string;
  markdown: string;
  pageCount: number | null;
  sectionCount: number;
  warnings?: string[];
}
