"use client";

import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  CloudUpload,
  Copy,
  ExternalLink,
  FileText,
  FolderOpen,
  Headphones,
  Loader2,
  RefreshCw,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { ROUTES } from "@/constants";
import { parseMarkdownToBookSegments } from "@/lib/book-parser";
import { formatFileSize } from "@/lib/formatters";
import { services, type ECollectionItem } from "@/services";
import { pollUntilParsed } from "@/services/document-ai.service";
import { useLibraryStore } from "@/stores";
import { DOCUMENT_AI_LANGUAGES, type DocumentAiLanguage } from "@/types";

type StatusFilter = "all" | "ready" | "unparsed";

interface ActiveParseState {
  progress: number;
  statusLabel: string;
  error?: string;
}

export function ECollectionView() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { addUploadedBook, saveParsedBook } = useLibraryStore();

  const [folderPath, setFolderPath] = useState<string>("collections");
  const [items, setItems] = useState<ECollectionItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [selectedLanguage, setSelectedLanguage] = useState<DocumentAiLanguage>("en-IN");
  const [selectedContentType, setSelectedContentType] = useState<
    "printed" | "handwritten" | "mixed"
  >("printed");
  const [digitalText, setDigitalText] = useState(false);
  const [isUploadingToFolder, setIsUploadingToFolder] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [parsingByFile, setParsingByFile] = useState<Record<string, ActiveParseState>>({});

  const loadCollection = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await services.library.listECollection();
      setFolderPath(data.folderPath);
      setItems(data.items);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Could not scan the E-Collection folder.";
      setLoadError(msg);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const data = await services.library.listECollection();
        if (!active) return;
        setFolderPath(data.folderPath);
        setItems(data.items);
        setLoadError(null);
      } catch (err) {
        if (!active) return;
        const msg =
          err instanceof Error
            ? err.message
            : "Could not scan the E-Collection folder.";
        setLoadError(msg);
      } finally {
        if (active) setIsLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      const matchesFilter =
        statusFilter === "all" ||
        (statusFilter === "ready" && item.isParsed) ||
        (statusFilter === "unparsed" && !item.isParsed);

      const matchesSearch =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.fileName.toLowerCase().includes(q) ||
        (item.author?.toLowerCase().includes(q) ?? false);

      return matchesFilter && matchesSearch;
    });
  }, [items, searchQuery, statusFilter]);

  const readyCount = useMemo(() => items.filter((i) => i.isParsed).length, [items]);
  const unparsedCount = items.length - readyCount;

  const handleCopyFolderPath = async () => {
    try {
      await navigator.clipboard.writeText(folderPath);
      toast.success("Collection folder path copied.");
    } catch {
      toast.message(`Collection folder: ${folderPath}`);
    }
  };

  const uploadFiles = async (files: FileList | File[]) => {
    const fileArray = Array.from(files);
    if (fileArray.length === 0) return;

    const validPdfs = fileArray.filter((f) => f.name.toLowerCase().endsWith(".pdf"));
    if (validPdfs.length === 0) {
      toast.error("Only PDF (.pdf) files can be added to the E-Collection folder.");
      return;
    }

    setIsUploadingToFolder(true);
    let uploadedCount = 0;

    try {
      for (const file of validPdfs) {
        await services.library.uploadToECollection(file);
        uploadedCount += 1;
      }
      toast.success(
        uploadedCount === 1
          ? `Added "${validPdfs[0].name}" to E-Collection.`
          : `Added ${uploadedCount} PDFs to E-Collection.`
      );
      await loadCollection();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to upload PDF into E-Collection folder.";
      toast.error(msg);
    } finally {
      setIsUploadingToFolder(false);
    }
  };

  const handleFileInput = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      void uploadFiles(e.target.files);
      e.target.value = "";
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) {
      void uploadFiles(e.dataTransfer.files);
    }
  };

  const handlePreviewPdf = async (fileName: string) => {
    try {
      const objectUrl = await services.library.fetchECollectionPdfUrl(fileName);
      window.open(objectUrl, "_blank", "noopener,noreferrer");
      setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to open PDF preview.";
      toast.error(msg);
    }
  };

  const handleParseBook = async (item: ECollectionItem, forceReparse = false) => {
    if (!item.isValidPdf) {
      toast.error(`"${item.fileName}" is not a valid PDF document.`);
      return;
    }

    setParsingByFile((prev) => ({
      ...prev,
      [item.fileName]: {
        progress: 12,
        statusLabel: "Uploading PDF & queuing Sarvam Document AI...",
      },
    }));

    try {
      const submitted = await services.library.parseECollectionPdf(item.fileName, {
        language: selectedLanguage,
        title: item.title,
        author: item.author ?? undefined,
        forceReparse,
        contentType: selectedContentType,
        digitalText,
      });

      if (submitted.alreadyParsed || !submitted.jobId) {
        toast.success(`"${submitted.title}" is already parsed and ready for reading.`);
        setParsingByFile((prev) => {
          const next = { ...prev };
          delete next[item.fileName];
          return next;
        });
        await loadCollection();
        return;
      }

      setParsingByFile((prev) => ({
        ...prev,
        [item.fileName]: {
          progress: 30,
          statusLabel: "Extracting structured chapters & clean text...",
        },
      }));

      const result = await pollUntilParsed(
        submitted.jobId,
        submitted.bookId,
        (statusUpdate) => {
          const pct =
            typeof statusUpdate.progressPercentage === "number"
              ? Math.max(30, Math.min(95, statusUpdate.progressPercentage))
              : statusUpdate.totalPages &&
                  statusUpdate.processedPages !== undefined &&
                  statusUpdate.totalPages > 0
                ? Math.min(
                    95,
                    Math.round((statusUpdate.processedPages / statusUpdate.totalPages) * 60) + 30
                  )
                : 62;

          setParsingByFile((prev) => ({
            ...prev,
            [item.fileName]: {
              progress: pct,
              statusLabel: `Parsing (${statusUpdate.status})...`,
            },
          }));
        }
      );

      const segments = parseMarkdownToBookSegments(result.markdown, result.title || item.title);

      saveParsedBook({
        bookId: result.bookId,
        title: result.title || item.title,
        author: item.author || "Downloaded PDF",
        language: selectedLanguage,
        pageCount: result.pageCount,
        sectionCount: result.sectionCount,
        markdown: result.markdown,
        segments,
        status: result.status,
        createdAt: new Date().toISOString(),
      });

      addUploadedBook({
        id: result.bookId,
        title: result.title || item.title,
        author: item.author || "Downloaded PDF",
        genre: "E-Collection",
        coverUrl: "/images/covers/atomic-habits.svg",
        progressPercentage: 0,
        chapterLabel: segments[0]?.sectionTitle || "Chapter 1",
        durationSeconds: Math.max(300, segments.length * 18),
        isUploaded: true,
        processingStatus: "READY",
      });

      setParsingByFile((prev) => {
        const next = { ...prev };
        delete next[item.fileName];
        return next;
      });

      toast.success(`"${result.title || item.title}" parsed and ready to read!`);
      await loadCollection();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Could not parse this PDF right now.";
      setParsingByFile((prev) => ({
        ...prev,
        [item.fileName]: {
          progress: 0,
          statusLabel: "Failed",
          error: msg,
        },
      }));
      toast.error(msg);
    }
  };

  return (
    <AppShell searchQuery={searchQuery} onSearchChange={setSearchQuery}>
      <div className="space-y-6">
        {/* Header */}
        <section className="relative overflow-hidden rounded-2xl border border-border/70 bg-gradient-to-br from-card/90 via-card/75 to-primary/10 p-6 backdrop-blur-md shadow-[0_12px_36px_rgba(24,13,34,0.06)]">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1">
              <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-primary">
                Curated Literary Space
              </p>
              <h1 className="font-serif text-3xl font-medium tracking-[-0.015em] text-foreground sm:text-[36px]">
                E-Collection
              </h1>
              <p className="font-serif text-base italic text-muted-foreground sm:text-[18px]">
                Your local PDF bookshelf — browse downloads, parse chapters with AI, and open to read.
              </p>
            </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void loadCollection()}
              disabled={isLoading}
              className="rounded-full bg-background/70 backdrop-blur-sm"
            >
              <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </Button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,application/pdf"
              multiple
              onChange={handleFileInput}
              className="hidden"
              aria-label="Upload PDFs to E-Collection folder"
            />
            <Button
              type="button"
              size="sm"
              disabled={isUploadingToFolder}
              onClick={() => fileInputRef.current?.click()}
              className="rounded-full bg-primary text-primary-foreground hover:bg-[var(--reamora-accent-hover)]"
            >
              {isUploadingToFolder ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <CloudUpload className="mr-1.5 h-3.5 w-3.5" />
              )}
              <span>Add PDFs to Folder</span>
            </Button>
          </div>
          </div>
        </section>

        {/* Folder Dropzone & Directory Banner */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`rounded-2xl border border-dashed p-5 backdrop-blur-md transition-colors ${
            isDragging
              ? "border-primary bg-primary/10"
              : "border-border/80 bg-card/80"
          }`}
        >
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="flex items-start gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-primary">
                <FolderOpen className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-medium text-foreground">
                    Collection Upload Folder
                  </p>
                  <span className="rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                    {items.length} {items.length === 1 ? "PDF" : "PDFs"}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Copy downloaded <code className="font-mono text-foreground">.pdf</code> books into{" "}
                  <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-foreground">
                    {folderPath}
                  </code>{" "}
                  or drag &amp; drop files here.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleCopyFolderPath()}
                className="h-8 rounded-full text-xs"
              >
                <Copy className="mr-1.5 h-3.5 w-3.5" />
                <span>Copy Path</span>
              </Button>

              <div className="flex items-center gap-2">
                <label
                  htmlFor="ecollection-language"
                  className="text-xs font-medium text-muted-foreground"
                >
                  Parse language:
                </label>
                <select
                  id="ecollection-language"
                  value={selectedLanguage}
                  onChange={(e) => setSelectedLanguage(e.target.value as DocumentAiLanguage)}
                  className="h-8 rounded-full border border-border bg-background px-3 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                >
                  {DOCUMENT_AI_LANGUAGES.map((lang) => (
                    <option key={lang.value} value={lang.value}>
                      {lang.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <label
                  htmlFor="ecollection-content-type"
                  className="text-xs font-medium text-muted-foreground"
                >
                  Content type:
                </label>
                <select
                  id="ecollection-content-type"
                  value={selectedContentType}
                  onChange={(e) =>
                    setSelectedContentType(
                      e.target.value as "printed" | "handwritten" | "mixed"
                    )
                  }
                  className="h-8 rounded-full border border-border bg-background px-3 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                >
                  <option value="printed">Printed</option>
                  <option value="handwritten">Handwritten</option>
                  <option value="mixed">Mixed</option>
                </select>
              </div>

              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground">
                <input
                  type="checkbox"
                  checked={digitalText}
                  onChange={(e) => setDigitalText(e.target.checked)}
                  className="h-3.5 w-3.5 accent-primary"
                />
                <span>Digital text PDF</span>
              </label>
            </div>
          </div>
        </div>

        {/* Status Filter Pills */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: "all", label: `All (${items.length})` },
                { id: "ready", label: `Ready to Read (${readyCount})` },
                { id: "unparsed", label: `Needs Parsing (${unparsedCount})` },
              ] as const
            ).map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`rounded-full px-4 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? "bg-[#171414] text-[#faf6f2] dark:bg-primary dark:text-primary-foreground"
                      : "border border-border bg-card text-foreground/80 hover:bg-muted"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Collection Content */}
        {loadError ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{loadError}</span>
          </div>
        ) : isLoading ? (
          <div className="flex min-h-[220px] flex-col items-center justify-center gap-3 rounded-xl border border-border bg-card p-8 text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
            <p className="text-sm">Scanning E-Collection folder...</p>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-border bg-card px-6 py-12 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full border border-border bg-background text-primary">
              <BookOpen className="h-5 w-5" />
            </div>
            <div className="max-w-md space-y-1">
              <h2 className="font-serif text-xl font-medium text-foreground">
                {items.length === 0
                  ? "No PDFs in your E-Collection folder yet"
                  : "No matching PDFs found"}
              </h2>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {items.length === 0
                  ? `Place any downloaded .pdf file inside "${folderPath}" and click Refresh, or use "Add PDFs to Folder" above.`
                  : "Try clearing your search filter or switching to All."}
              </p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredItems.map((item) => {
              const parseState = parsingByFile[item.fileName];
              const isParsing = Boolean(parseState && !parseState.error);

              return (
                <article
                  key={item.fileName}
                  className="flex flex-col justify-between rounded-2xl border border-border/70 bg-card/85 p-5 backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-[0_14px_30px_rgba(24,13,34,0.1)]"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-primary">
                        <FileText className="h-5 w-5" />
                      </div>

                      {item.isParsed ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" />
                          <span>Ready to Read</span>
                        </span>
                      ) : item.processingStatus === "FAILED" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-destructive/12 px-2.5 py-0.5 text-[11px] font-medium text-destructive">
                          <AlertCircle className="h-3 w-3" />
                          <span>Parsing Failed</span>
                        </span>
                      ) : !item.isValidPdf ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-destructive/12 px-2.5 py-0.5 text-[11px] font-medium text-destructive">
                          <AlertCircle className="h-3 w-3" />
                          <span>Invalid PDF</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-primary/12 px-2.5 py-0.5 text-[11px] font-medium text-primary">
                          <Sparkles className="h-3 w-3" />
                          <span>Ready to Parse</span>
                        </span>
                      )}
                    </div>

                    <div className="space-y-1">
                      <h2 className="line-clamp-2 font-serif text-xl font-medium leading-snug text-foreground">
                        {item.title}
                      </h2>
                      <p className="truncate font-mono text-[11px] text-muted-foreground">
                        {item.fileName}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      <span>{formatFileSize(item.fileSize)}</span>
                      {item.totalPages ? <span>· {item.totalPages} pages</span> : null}
                      {item.segmentsCount > 0 ? (
                        <span>· {item.segmentsCount} segments</span>
                      ) : null}
                    </div>

                    {item.processingStatus === "FAILED" && item.processingError && !parseState && (
                      <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>{item.processingError}</span>
                      </div>
                    )}

                    {parseState && (
                      <div className="space-y-1.5 rounded-lg border border-border bg-background/70 p-3">
                        {parseState.error ? (
                          <div className="flex items-start gap-2 text-xs text-destructive">
                            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            <span>{parseState.error}</span>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                              <span className="flex items-center gap-1.5">
                                <Loader2 className="h-3 w-3 animate-spin text-primary" />
                                {parseState.statusLabel}
                              </span>
                              <span>{parseState.progress}%</span>
                            </div>
                            <Progress value={parseState.progress} className="h-1.5" />
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-border/70 pt-4">
                    {item.isParsed && item.bookId ? (
                      <>
                        <Link
                          href={ROUTES.PLAYER(item.bookId)}
                          className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full bg-primary px-4 text-xs font-medium text-primary-foreground transition-colors hover:bg-[var(--reamora-accent-hover)]"
                        >
                          <Headphones className="h-3.5 w-3.5" />
                          <span>Read &amp; Listen</span>
                        </Link>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isParsing}
                          onClick={() => void handleParseBook(item, true)}
                          title="Re-parse this PDF"
                          aria-label={`Re-parse ${item.title}`}
                          className="h-9 rounded-full px-3 text-xs"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                        </Button>
                      </>
                    ) : (
                      <Button
                        type="button"
                        disabled={isParsing || !item.isValidPdf}
                        onClick={() => void handleParseBook(item, false)}
                        className="h-9 flex-1 rounded-full bg-primary text-xs font-medium text-primary-foreground hover:bg-[var(--reamora-accent-hover)]"
                      >
                        {isParsing ? (
                          <>
                            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                            <span>Parsing...</span>
                          </>
                        ) : (
                          <>
                            {item.processingStatus === "FAILED" ? (
                              <>
                                <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                                <span>Retry Parsing</span>
                              </>
                            ) : (
                              <>
                                <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                                <span>Parse for Reading</span>
                              </>
                            )}
                          </>
                        )}
                      </Button>
                    )}

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void handlePreviewPdf(item.fileName)}
                      title="Open original PDF"
                      aria-label={`Open PDF preview for ${item.title}`}
                      className="h-9 rounded-full px-3 text-xs"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}

