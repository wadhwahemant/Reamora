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
import { formatFileSize } from "@/lib/formatters";
import {
  pollUntilParsed,
  uploadAndSubmitPdfForParsing,
} from "@/services/document-ai.service";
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
  const [phase, setPhase] = useState<DialogPhase>("idle");
  const [jobStatus, setJobStatus] = useState<DocumentAiJobStatus | null>(null);
  const [progress, setProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [parsedResult, setParsedResult] = useState<DocumentAiParsedResult | null>(null);
  const [createdBookId, setCreatedBookId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const resetForm = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setSelectedFile(null);
    setTitle("");
    setAuthor("");
    setLanguage("en-IN");
    setPhase("idle");
    setJobStatus(null);
    setProgress(0);
    setErrorMessage(null);
    setParsedResult(null);
    setCreatedBookId(null);
    setIsDragging(false);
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
    setPhase("idle");

    if (!file.name.toLowerCase().endsWith(".pdf")) {
      const msg = "Only PDF files (.pdf) are supported.";
      setErrorMessage(msg);
      toast.error(msg);
      return;
    }

    if (file.size <= 0) {
      const msg = "The selected PDF file is empty.";
      setErrorMessage(msg);
      toast.error(msg);
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      const msg = "File exceeds Sarvam Document AI's 100 MiB limit.";
      setErrorMessage(msg);
      toast.error(msg);
      return;
    }

    setSelectedFile(file);
    if (!title) {
      setTitle(file.name.replace(/\.pdf$/i, "").replace(/[-_]+/g, " "));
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
      setErrorMessage("Please select a PDF file (up to 20 pages) to parse.");
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setPhase("submitting");
    setJobStatus("queued");
    setProgress(15);
    setErrorMessage(null);
    setParsedResult(null);

    try {
      const submitRes = await uploadAndSubmitPdfForParsing({
        file: selectedFile,
        title: title.trim() || undefined,
        author: author.trim() || undefined,
        language,
      });
      setPhase("polling");
      setJobStatus(submitRes.status);
      setProgress(35);

      const result = await pollUntilParsed(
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
            const pct = Math.round((statusUpdate.processedPages / statusUpdate.totalPages) * 60) + 35;
            setProgress(Math.min(95, pct));
          } else if (statusUpdate.status === "running" || statusUpdate.status === "processing") {
            setProgress((prev) => Math.min(90, prev + 10));
          }
        },
        controller.signal
      );

      setProgress(100);
      setPhase("done");
      setJobStatus(result.status);
      setParsedResult(result);

      const resolvedTitle = title.trim() || result.title || selectedFile.name.replace(/\.pdf$/i, "");
      const resolvedAuthor = author.trim() || "Uploaded PDF";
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
        coverUrl: "/images/covers/atomic-habits.svg",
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
      const msg = err instanceof Error ? err.message : "Document AI parsing failed.";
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
            Upload a PDF (up to 20 pages, max 100 MiB) to extract structured text using Sarvam
            Document AI.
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
                  accept=".pdf,application/pdf"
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
                      Drop a PDF here, or click to browse
                    </p>
                    <p className="text-xs text-muted-foreground">
                      PDF only · Up to 20 pages · Max 100 MiB
                    </p>
                  </>
                )}
              </label>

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
