"use client";

import { CheckCircle2, Languages, Loader2, RefreshCw, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { BookCoverImage } from "@/components/shared/BookCoverImage";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { services } from "@/services";
import type {
  BookTranslationSummaryResponse,
  CompatibleNarratorSummary,
  SupportedTranslationLanguage,
} from "@/services/rest/translation.rest";
import { useSettingsStore } from "@/stores";

interface TranslateBookDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bookId: string;
  bookTitle: string;
  bookAuthor?: string | null;
  coverUrl?: string | null;
  activeChapterNumber?: number;
  activeLanguage?: string | null;
  onSelectLanguage: (
    targetLanguage: string | null,
    translationsMap: Record<string, string>,
    narrators: CompatibleNarratorSummary[]
  ) => void;
  onSelectNarrator?: (narratorId: string) => void;
}

const FALLBACK_LANGUAGES: SupportedTranslationLanguage[] = [
  { code: "en-IN", name: "English", nativeName: "English" },
  { code: "hi-IN", name: "Hindi", nativeName: "हिन्दी" },
  { code: "bn-IN", name: "Bengali", nativeName: "বাংলা" },
  { code: "gu-IN", name: "Gujarati", nativeName: "ગુજરાતી" },
  { code: "kn-IN", name: "Kannada", nativeName: "ಕನ್ನಡ" },
  { code: "ml-IN", name: "Malayalam", nativeName: "മലയാളം" },
  { code: "mr-IN", name: "Marathi", nativeName: "मराठी" },
  { code: "od-IN", name: "Odia", nativeName: "ଓଡ଼ିଆ" },
  { code: "pa-IN", name: "Punjabi", nativeName: "ਪੰਜਾਬੀ" },
  { code: "ta-IN", name: "Tamil", nativeName: "தமிழ்" },
  { code: "te-IN", name: "Telugu", nativeName: "తెలుగు" },
];

export function TranslateBookDialog({
  open,
  onOpenChange,
  bookId,
  bookTitle,
  bookAuthor,
  coverUrl,
  activeLanguage,
  onSelectLanguage,
  onSelectNarrator,
}: TranslateBookDialogProps) {
  const defaultTranslationLanguage = useSettingsStore((s) => s.defaultTranslationLanguage);
  const abortRef = useRef<AbortController | null>(null);
  const [languages, setLanguages] =
    useState<SupportedTranslationLanguage[]>(FALLBACK_LANGUAGES);
  const [summary, setSummary] = useState<BookTranslationSummaryResponse | null>(null);
  const [targetLanguage, setTargetLanguage] = useState(
    defaultTranslationLanguage || "hi-IN"
  );
  const [isTranslating, setIsTranslating] = useState(false);
  const [hasBatchError, setHasBatchError] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [stageText, setStageText] = useState("Preparing book...");
  const [translatedCount, setTranslatedCount] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [narrators, setNarrators] = useState<CompatibleNarratorSummary[]>([]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void Promise.all([
      services.translation.getSupportedLanguages().catch(() => FALLBACK_LANGUAGES),
      services.translation.getBookSummary(bookId).catch(() => null),
    ]).then(([langs, sum]) => {
      if (!active) return;
      if (langs.length > 0) setLanguages(langs);
      if (sum) {
        setSummary(sum);
        if (sum.sourceLanguage === targetLanguage) {
          setTargetLanguage(sum.sourceLanguage === "hi-IN" ? "en-IN" : "hi-IN");
        }
      }
    });
    return () => {
      active = false;
    };
  }, [open, bookId, targetLanguage]);

  const handleCancel = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsTranslating(false);
    setStageText("Translation paused. Progress saved — you can resume anytime.");
  };

  const handleStartTranslation = async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsTranslating(true);
    setHasBatchError(false);
    setStageText("Translating book with Sarvam Translate...");
    try {
      let totalNew = 0;
      let latestRes = await services.translation.translateChapterBatch(
        bookId,
        {
          targetLanguage,
          maxSegments: 12,
          mode: "formal",
        },
        controller.signal
      );

      totalNew += latestRes.newlyTranslatedCount;
      setTranslatedCount(latestRes.translatedSegments);
      setTotalCount(latestRes.totalSegments);
      setProgressPct(latestRes.progressPercentage);
      setNarrators(latestRes.compatibleNarrators);

      while (
        latestRes.status === "IN_PROGRESS" &&
        !controller.signal.aborted &&
        latestRes.newlyTranslatedCount > 0
      ) {
        setStageText(
          `Translating your book (${latestRes.translatedSegments} / ${latestRes.totalSegments} segments)...`
        );
        latestRes = await services.translation.translateChapterBatch(
          bookId,
          {
            targetLanguage,
            maxSegments: 12,
            mode: "formal",
          },
          controller.signal
        );
        totalNew += latestRes.newlyTranslatedCount;
        setTranslatedCount(latestRes.translatedSegments);
        setTotalCount(latestRes.totalSegments);
        setProgressPct(latestRes.progressPercentage);
        setNarrators(latestRes.compatibleNarrators);
      }

      const isCompleted = latestRes.status === "COMPLETED";
      setStageText(
        isCompleted
          ? "Translation ready! Compatible narrators are recommended below."
          : `Saved ${latestRes.translatedSegments} of ${latestRes.totalSegments} segments. Click Resume to continue.`
      );

      const map = await services.translation.getTranslatedSegmentsMap(bookId, targetLanguage);
      onSelectLanguage(targetLanguage, map, latestRes.compatibleNarrators);

      const refreshed = await services.translation.getBookSummary(bookId).catch(() => null);
      if (refreshed) setSummary(refreshed);

      if (isCompleted) {
        toast.success(
          `Book translation complete (${latestRes.translatedSegments}/${latestRes.totalSegments} segments, ${totalNew} newly translated).`
        );
      } else {
        toast.info(
          `Saved ${latestRes.translatedSegments}/${latestRes.totalSegments} segments. Resume anytime.`
        );
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      const msg = err instanceof Error ? err.message : "Translation batch failed.";
      setHasBatchError(true);
      setStageText(`${msg} Click Retry to resume from saved progress.`);
      toast.error(msg);
    } finally {
      if (!controller.signal.aborted) {
        setIsTranslating(false);
      }
    }
  };

  const handleSwitchVersion = async (langCode: string | null) => {
    if (!langCode) {
      onSelectLanguage(null, {}, []);
      onOpenChange(false);
      return;
    }
    try {
      const map = await services.translation.getTranslatedSegmentsMap(bookId, langCode);
      const version = summary?.versions.find((v) => v.targetLanguage === langCode);
      onSelectLanguage(langCode, map, version?.compatibleNarrators ?? []);
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not load translation.");
    }
  };

  const selectedLangObj = languages.find((l) => l.code === targetLanguage);
  const sourceLangLabel =
    languages.find((l) => l.code === summary?.sourceLanguage)?.name ??
    summary?.sourceLanguage ??
    "English";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg bg-card">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-serif text-xl">
            <Languages className="h-5 w-5 text-primary" />
            <span>
              {isTranslating
                ? `Preparing your book in ${selectedLangObj?.name ?? targetLanguage}`
                : "Translate Book"}
            </span>
          </DialogTitle>
          <DialogDescription>
            {isTranslating
              ? "We're carefully translating your story while preserving its chapters, structure and meaning."
              : "Translate chapters with Sarvam Mayura while keeping the original book untouched."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* Book Banner */}
          <div className="flex items-center gap-3.5 rounded-xl border border-border bg-background/70 p-3">
            <div className="h-16 w-11 shrink-0 overflow-hidden rounded-md border border-border/60 bg-muted">
              <BookCoverImage
                src={coverUrl}
                title={bookTitle}
                author={bookAuthor}
                compact
              />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate font-serif text-sm font-medium text-foreground">
                {bookTitle}
              </p>
              {bookAuthor && (
                <p className="truncate text-xs text-muted-foreground">{bookAuthor}</p>
              )}
              <p className="mt-1 text-[11px] text-muted-foreground">
                Source: <span className="font-medium text-foreground">{sourceLangLabel}</span>
                {" → "}
                Target:{" "}
                <span className="font-medium text-primary">
                  {selectedLangObj?.name ?? targetLanguage}
                </span>
              </p>
            </div>
          </div>

          {/* Language Selector */}
          {!isTranslating && (
            <div className="space-y-1.5">
              <label
                htmlFor="translate-target-lang"
                className="text-xs font-medium text-foreground"
              >
                Target language
              </label>
              <select
                id="translate-target-lang"
                value={targetLanguage}
                onChange={(e) => setTargetLanguage(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
              >
                {languages.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.name} ({lang.nativeName})
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-muted-foreground">
                Translates automatically in cached batches across the full book. Already
                translated passages are reused from PostgreSQL without duplicate API calls.
              </p>
            </div>
          )}

          {/* Real Progress Panel */}
          {(isTranslating || translatedCount > 0) && (
            <div className="space-y-2 rounded-xl border border-primary/20 bg-primary/5 p-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 font-medium text-foreground">
                  {isTranslating ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
                  )}
                  <span>{stageText}</span>
                </span>
                <span className="tabular-nums text-muted-foreground">{progressPct}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              {totalCount > 0 && (
                <p className="text-[11px] text-muted-foreground">
                  {translatedCount} of {totalCount} segments translated &amp; cached in PostgreSQL.
                </p>
              )}
            </div>
          )}

          {/* Compatible Narrators */}
          {narrators.length > 0 && (
            <div className="space-y-2 rounded-xl border border-border bg-background/60 p-3">
              <p className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                <Sparkles className="h-3.5 w-3.5 text-primary" />
                <span>Recommended {selectedLangObj?.name} Narrators</span>
              </p>
              <div className="flex flex-wrap gap-1.5">
                {narrators.slice(0, 4).map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      onSelectNarrator?.(n.id);
                      toast.success(`Selected ${n.name} (${n.language}) for listening.`);
                    }}
                    className="rounded-full border border-border bg-card px-2.5 py-1 text-[11px] text-foreground transition-colors hover:border-primary/50 hover:bg-primary/10"
                  >
                    {n.name}
                    {n.genderLabel ? ` · ${n.genderLabel}` : ""}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Existing Saved Versions */}
          {summary && summary.versions.length > 0 && !isTranslating && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-foreground">Available versions</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleSwitchVersion(null)}
                  className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                    !activeLanguage
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-background text-foreground hover:bg-muted"
                  }`}
                >
                  Original ({sourceLangLabel})
                </button>
                {summary.versions.map((v) => (
                  <button
                    key={v.targetLanguage}
                    type="button"
                    onClick={() => void handleSwitchVersion(v.targetLanguage)}
                    className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                      activeLanguage === v.targetLanguage
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-background text-foreground hover:bg-muted"
                    }`}
                  >
                    {v.languageName} · {v.progressPercentage}%
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2">
          {isTranslating ? (
            <Button variant="outline" onClick={handleCancel}>
              <X className="mr-1.5 h-3.5 w-3.5" />
              Cancel
            </Button>
          ) : (
            <>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Close
              </Button>
              <Button onClick={() => void handleStartTranslation()}>
                {hasBatchError ? (
                  <>
                    <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                    Retry / Resume
                  </>
                ) : (
                  "Start Translation"
                )}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
