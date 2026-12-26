"use client";

import { AlertCircle, BookOpen, CloudUpload, FileText, Loader2, RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { ROUTES } from "@/constants";
import { parseMarkdownToBookSegments } from "@/lib/book-parser";
import { buildFallbackBookCoverDataUrl } from "@/lib/book-cover";
import { formatFileSize } from "@/lib/formatters";
import {
  type DocumentOcrMode,
  pollUntilParsed,
  uploadAndProcessTextBook,
  uploadAndSubmitPdfForParsing,
} from "@/services/document-ai.service";
import { services } from "@/services";
import type { InspectBookMetadataResult } from "@/services/rest/library.rest";
import { useLibraryStore } from "@/stores";
import {
  DOCUMENT_AI_LANGUAGES,
  type DocumentAiJobStatus,
  type DocumentAiLanguage,
  type DocumentAiParsedResult,
} from "@/types";
import type { DashboardBookItem } from "../mocks/dashboard.mock";
import { ParsedBookPreview } from "./ParsedBookPreview";

interface UploadDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onBookUploaded: (book: DashboardBookItem) => void;
}

const MAX_FILE_BYTES = 100 * 1024 * 1024; // 100 MiB

type DialogPhase = "idle" | "submitting" | "polling" | "done" | "error";

export function UploadDialog({ open, onOpenChange, onBookUploaded }: UploadDialogProps) {
  const router = useRouter();
  const saveParsedBook = useLibraryStore((s) => s.saveParsedBook);
  const abortRef = useRef<AbortController | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [language, setLanguage] = useState<DocumentAiLanguage>("en-IN");
  const [ocrMode, setOcrMode] = useState<DocumentOcrMode>("auto");
  const [phase, setPhase] = useState<DialogPhase>("idle");
  const [jobStatus, setJobStatus] = useState<DocumentAiJobStatus | null>(null);
  const [progress, setProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [parsedResult, setParsedResult] = useState<DocumentAiParsedResult | null>(null);
  const [createdBookId, setCreatedBookId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isInspecting, setIsInspecting] = useState(false);
  const [inspectMeta, setInspectMeta] = useState<InspectBookMetadataResult | null>(null);
  const [inspectWarning, setInspectWarning] = useState<string | null>(null);
  const inspectAbortRef = useRef<AbortController | null>(null);

  const resetForm = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    inspectAbortRef.current?.abort();
    inspectAbortRef.current = null;
    setSelectedFile(null);
    setTitle("");
    setAuthor("");
    setLanguage("en-IN");
    setOcrMode("auto");
    setPhase("idle");
    setJobStatus(null);
    setProgress(0);
    setErrorMessage(null);
    setParsedResult(null);
    setCreatedBookId(null);
    setIsDragging(false);
    setIsInspecting(false);
    setInspectMeta(null);
    setInspectWarning(null);
  };

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen) {
      resetForm();
    }
    onOpenChange(nextOpen);
  };

  const acceptFile = (file: File) => {
    setErrorMessage(null);
    setParsedResult(null);
    setInspectMeta(null);
    setInspectWarning(null);
    setPhase("idle");

    const lowerName = file.name.toLowerCase();
    const baseMime = (file.type || "").split(";")[0].trim().toLowerCase();
    const isPdf = lowerName.endsWith(".pdf");
    const isEpub = lowerName.endsWith(".epub");
    const isTxt = lowerName.endsWith(".txt");

    if (!isPdf && !isEpub && !isTxt) {
      const msg = "Only PDF (.pdf), EPUB (.epub), and TXT (.txt) files are supported.";
      setErrorMessage(msg);
      toast.error(msg);
      return;
    }

    if (
      (isPdf &&
        baseMime &&
        baseMime !== "application/pdf" &&
        baseMime !== "application/x-pdf" &&
        baseMime !== "application/octet-stream") ||
      (isEpub &&
        baseMime &&
        baseMime !== "application/epub+zip" &&
        baseMime !== "application/zip" &&
        baseMime !== "application/x-zip-compressed" &&
        baseMime !== "application/octet-stream") ||
      (isTxt &&
        baseMime &&
        baseMime !== "text/plain" &&
        baseMime !== "application/octet-stream")
    ) {
      const msg = `Unsupported file type (${file.type}) for ${file.name}.`;
      setErrorMessage(msg);
      toast.error(msg);
      return;
    }

    if (file.size <= 0) {
      const msg = "The selected file is empty.";
      setErrorMessage(msg);
      toast.error(msg);
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      const msg = "File exceeds the 100 MiB upload limit.";
      setErrorMessage(msg);
      toast.error(msg);
      return;
    }

    setSelectedFile(file);
    setTitle("");
    setAuthor("");

    inspectAbortRef.current?.abort();
    const inspectController = new AbortController();
    inspectAbortRef.current = inspectController;

    if (typeof services.library.inspectBookMetadata === "function") {
      setIsInspecting(true);
      void services.library
        .inspectBookMetadata(file, inspectController.signal)
        .then((meta) => {
          if (inspectController.signal.aborted) return;
          setInspectMeta(meta);
          const fallbackName = file.name
            .replace(/\.(pdf|epub|txt)$/i, "")
            .replace(/[-_]+/g, " ")
            .trim();
          setTitle(meta.title || fallbackName);
          if (meta.author) {
            setAuthor(meta.author);
          }
          if (meta.language) {
            const norm = meta.language.toLowerCase();
            const matchedLang = DOCUMENT_AI_LANGUAGES.find(
              (l) =>
                l.value.toLowerCase() === norm ||
                l.value.toLowerCase().startsWith(`${norm.split("-")[0]}-`)
            );
            if (matchedLang) {
              setLanguage(matchedLang.value);
            }
          }
          if (!meta.title) {
            setInspectWarning(
              "Embedded title was not found in this file. You can edit the title and author below."
            );
          }
        })
        .catch((err) => {
          if (err instanceof DOMException && err.name === "AbortError") return;
          const msg =
            err instanceof Error ? err.message : "Could not inspect the selected book file.";
          setSelectedFile(null);
          setErrorMessage(msg);
          toast.error(msg);
        })
        .finally(() => {
          if (!inspectController.signal.aborted) {
            setIsInspecting(false);
          }
        });
    } else {
      setTitle(
        file.name
          .replace(/\.(pdf|epub|txt)$/i, "")
          .replace(/[-_]+/g, " ")
          .trim()
      );
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) acceptFile(file);
  };

  const handleDrop = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) acceptFile(file);
  };

  const handleStartParsing = async () => {
    if (!selectedFile) {
      setErrorMessage("Please select a PDF, EPUB, or TXT file to upload.");
      return;
    }

    const isPdfFile = selectedFile.name.toLowerCase().endsWith(".pdf");

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setPhase("submitting");
    setJobStatus("queued");
    setProgress(15);
    setErrorMessage(null);
    setParsedResult(null);

    try {
      let result: DocumentAiParsedResult & {
        bookId: string;
        author?: string | null;
        coverUrl?: string | null;
      };
      let uploadedCoverUrl: string | null = null;
      let uploadedAuthor: string | null = null;

      if (isPdfFile) {
        const submitRes = await uploadAndSubmitPdfForParsing({
          file: selectedFile,
          title: title.trim() || undefined,
          author: author.trim() || undefined,
          language,
          ocrMode,
        });
        uploadedCoverUrl = submitRes.coverUrl;
        uploadedAuthor = submitRes.author;
        setPhase("polling");
        setJobStatus(submitRes.status);
        setProgress(35);

        result = await pollUntilParsed(
          submitRes.jobId,
          submitRes.bookId,
          (statusUpdate) => {
            setJobStatus(statusUpdate.status);
            if (typeof statusUpdate.progressPercentage === "number") {
              setProgress(Math.max(35, Math.min(95, statusUpdate.progressPercentage)));
            } else if (
              statusUpdate.totalPages &&
              statusUpdate.processedPages !== undefined &&
              statusUpdate.totalPages > 0
            ) {
              const pct =
                Math.round((statusUpdate.processedPages / statusUpdate.totalPages) * 60) + 35;
              setProgress(Math.min(95, pct));
            } else if (statusUpdate.status === "running" || statusUpdate.status === "processing") {
              setProgress((prev) => Math.min(90, prev + 10));
            }
          },
          controller.signal
        );
      } else {
        setProgress(45);
        const textRes = await uploadAndProcessTextBook({
          file: selectedFile,
          title: title.trim() || undefined,
          author: author.trim() || undefined,
          language,
        });
        uploadedCoverUrl = textRes.coverUrl;
        uploadedAuthor = textRes.author;
        result = textRes;
      }

      setProgress(100);
      setPhase("done");
      setJobStatus(result.status);
      setParsedResult(result);

      const resolvedTitle =
        title.trim() ||
        result.title ||
        selectedFile.name.replace(/\.(pdf|epub|txt)$/i, "");
      const resolvedAuthor = author.trim() || result.author || uploadedAuthor || "";
      const formatLabel = selectedFile.name.toLowerCase().endsWith(".epub")
        ? "EPUB"
        : selectedFile.name.toLowerCase().endsWith(".txt")
          ? "TXT"
          : "PDF";
      const resolvedCoverUrl =
        uploadedCoverUrl ||
        inspectMeta?.coverDataUrl ||
        buildFallbackBookCoverDataUrl(resolvedTitle, resolvedAuthor, formatLabel);
      const bookId = result.bookId;
      const segments = parseMarkdownToBookSegments(result.markdown, resolvedTitle);

      saveParsedBook({
        bookId,
        title: resolvedTitle,
        author: resolvedAuthor,
        language,
        pageCount: result.pageCount,
        sectionCount: result.sectionCount,
        markdown: result.markdown,
        segments,
        status: result.status,
        createdAt: new Date().toISOString(),
      });

      setCreatedBookId(bookId);

      onBookUploaded({
        id: bookId,
        title: resolvedTitle,
        author: resolvedAuthor,
        progressPercentage: 0,
        coverUrl: resolvedCoverUrl,
        chapterLabel: segments[0]?.sectionTitle || "Chapter 1",
      });

      if (result.status === "partially_completed") {
        toast.warning(`"${resolvedTitle}" was partially parsed by Sarvam Document AI.`);
      } else {
        toast.success(`"${resolvedTitle}" parsed and saved to your private library.`);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      const rawMsg = err instanceof Error ? err.message : "";
      const msg =
        !rawMsg || rawMsg === "Internal server error"
          ? "Book upload failed due to a server error. Please try again shortly."
          : rawMsg;
      setPhase("error");
      setJobStatus("failed");
      setErrorMessage(msg);
      toast.error(msg);
    }
  };

  const isProcessing = phase === "submitting" || phase === "polling";

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="min-w-0 w-full overflow-hidden border-border bg-card sm:max-w-[540px]">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl font-medium">Upload a Book</DialogTitle>
          <DialogDescription className="text-muted-foreground">
            Upload a PDF (up to 20 pages), EPUB, or TXT file (max 100 MiB) to extract structured
            chapters and readable passages.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-1">
          {!parsedResult && (
            <>
              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-6 text-center transition-colors ${
                  isDragging
                    ? "border-primary bg-secondary/40"
                    : "border-border bg-background/60 hover:bg-background"
                }`}
              >
                <input
                  type="file"
                  accept=".pdf,.epub,.txt,application/pdf,application/epub+zip,text/plain"
                  onChange={handleFileChange}
                  disabled={isProcessing}
                  className="sr-only"
                />
                {selectedFile ? (
                  <>
                    <FileText className="h-7 w-7 text-primary" strokeWidth={1.6} />
                    <p className="text-sm font-medium text-foreground">{selectedFile.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatFileSize(selectedFile.size)}
                    </p>
                  </>
                ) : (
                  <>
                    <CloudUpload className="h-7 w-7 text-muted-foreground" strokeWidth={1.6} />
                    <p className="text-sm font-medium text-foreground">
                      Drop a PDF, EPUB, or TXT here, or click to browse
                    </p>
                    <p className="text-xs text-muted-foreground">
                      PDF (up to 20 pages), EPUB, or TXT · Max 100 MiB
                    </p>
                  </>
                )}
              </label>

              {isInspecting && (
                <div className="flex items-center gap-2 rounded-lg border border-border bg-background/60 px-3 py-2 text-xs text-muted-foreground">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                  <span>Extracting embedded book metadata and cover thumbnail...</span>
                </div>
              )}

              {!isInspecting && inspectMeta && (
                <div className="flex items-center gap-3 rounded-xl border border-border bg-background/70 p-2.5">
                  {inspectMeta.coverDataUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={inspectMeta.coverDataUrl}
                      alt={title || selectedFile?.name || "Book cover preview"}
                      className="h-20 w-14 shrink-0 rounded-md border border-border object-cover shadow-sm"
                    />
                  )}
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary">
                        {inspectMeta.format}
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        {inspectMeta.coverSource === "embedded"
                          ? "Embedded cover extracted"
                          : "Generated editorial cover"}
                      </span>
                    </div>
                    <p className="truncate text-sm font-medium text-foreground">
                      {title || "Untitled Book"}
                    </p>
                    {author && (
                      <p className="truncate text-xs text-muted-foreground">{author}</p>
                    )}
                    {inspectWarning && (
                      <p className="text-[11px] text-amber-700 dark:text-amber-400">
                        {inspectWarning}
                      </p>
                    )}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <label htmlFor="upload-book-title" className="text-xs font-medium text-foreground">
                    Book title
                  </label>
                  <Input
                    id="upload-book-title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Optional title"
                    disabled={isProcessing}
                    className="bg-background"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="upload-book-author" className="text-xs font-medium text-foreground">
                    Author
                  </label>
                  <Input
                    id="upload-book-author"
                    value={author}
                    onChange={(e) => setAuthor(e.target.value)}
                    placeholder="Optional author"
                    disabled={isProcessing}
                    className="bg-background"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="upload-book-lang" className="text-xs font-medium text-foreground">
                    Document language
                  </label>
                  <select
                    id="upload-book-lang"
                    value={language}
                    onChange={(e) => setLanguage(e.target.value as DocumentAiLanguage)}
                    disabled={isProcessing}
                    className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {DOCUMENT_AI_LANGUAGES.map((lang) => (
                      <option key={lang.value} value={lang.value}>
                        {lang.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {(!selectedFile || selectedFile.name.toLowerCase().endsWith(".pdf")) && (
                <div className="space-y-1">
                  <label htmlFor="upload-book-ocr-mode" className="text-xs font-medium text-foreground">
                    PDF &amp; OCR mode
                  </label>
                  <select
                    id="upload-book-ocr-mode"
                    value={ocrMode}
                    onChange={(e) => setOcrMode(e.target.value as DocumentOcrMode)}
                    disabled={isProcessing}
                    className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="auto">Auto-detect (Standard)</option>
                    <option value="digital">Text-based PDF (Digital text)</option>
                    <option value="scanned_printed">Scanned PDF (Printed OCR)</option>
                    <option value="handwritten">Handwritten Document (OCR)</option>
                    <option value="mixed">Mixed Printed &amp; Handwritten (OCR)</option>
                  </select>
                </div>
              )}
            </>
          )}

          {isProcessing && (
            <div className="space-y-2 rounded-lg border border-border bg-background/70 p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                  <span>
                    {phase === "submitting"
                      ? "Submitting PDF to Sarvam Document AI..."
                      : progress >= 90
                        ? "Saving chapters & segments..."
                        : `Parsing document (${jobStatus ?? "processing"})...`}
                  </span>
                </span>
                <span className="tabular-nums text-muted-foreground">{progress}%</span>
              </div>
              <Progress value={progress} className="h-1.5" />
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="flex-1">{errorMessage}</span>
            </div>
          )}

          {parsedResult && <ParsedBookPreview result={parsedResult} />}
        </div>

        <DialogFooter>
          {parsedResult ? (
            <>
              <Button type="button" variant="outline" onClick={resetForm}>
                Parse Another PDF
              </Button>
              {createdBookId && (
                <Button
                  type="button"
                  onClick={() => {
                    const targetId = createdBookId;
                    handleClose(false);
                    router.push(ROUTES.PLAYER(targetId));
                  }}
                >
                  <BookOpen className="mr-1.5 h-4 w-4" />
                  <span>Open Book Player</span>
                </Button>
              )}
            </>
          ) : (
            <>
              <Button type="button" variant="outline" onClick={() => handleClose(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                onClick={() => void handleStartParsing()}
                disabled={isProcessing || !selectedFile}
              >
                {phase === "error" ? (
                  <>
                    <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                    <span>Retry Parsing</span>
                  </>
                ) : isProcessing ? (
                  "Parsing..."
                ) : (
                  "Start Parsing"
                )}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
