import { AlertTriangle, BookOpen, CheckCircle2 } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { sanitizeExtractedMarkdown } from "@/lib/book-parser";
import type { DocumentAiParsedResult } from "@/types";

interface ParsedBookPreviewProps {
  result: DocumentAiParsedResult;
}

export function ParsedBookPreview({ result }: ParsedBookPreviewProps) {
  const isPartial = result.status === "partially_completed";
  const cleanPreviewText = sanitizeExtractedMarkdown(result.markdown || "");

  return (
    <div className="min-w-0 w-full space-y-3 overflow-hidden rounded-xl border border-border bg-background/80 p-3.5">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border/70 pb-2.5">
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
            <BookOpen className="h-3.5 w-3.5 shrink-0 text-primary" />
            <span className="truncate font-serif text-base">{result.title}</span>
          </div>
          <p className="text-[11px] text-muted-foreground">
            {result.pageCount !== null ? `${result.pageCount} pages` : "Pages extracted"} ·{" "}
            {result.sectionCount} {result.sectionCount === 1 ? "section" : "sections"}
          </p>
        </div>

        <span
          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
            isPartial
              ? "bg-amber-500/15 text-amber-800 dark:text-amber-300"
              : "bg-primary/15 text-primary"
          }`}
        >
          {isPartial ? (
            <>
              <AlertTriangle className="h-3 w-3" /> Partially Completed
            </>
          ) : (
            <>
              <CheckCircle2 className="h-3 w-3" /> Completed
            </>
          )}
        </span>
      </div>

      {isPartial && (
        <p className="text-[11.5px] text-amber-800 dark:text-amber-300">
          Some pages could not be fully parsed by Sarvam Document AI. Review the extracted content
          below before listening.
        </p>
      )}

      <ScrollArea className="h-52 w-full min-w-0 overflow-hidden rounded-md border border-border/60 bg-card p-3">
        <pre className="w-full max-w-full whitespace-pre-wrap [overflow-wrap:anywhere] font-sans text-[12.5px] leading-relaxed text-foreground">
          {cleanPreviewText || "No speakable text content was extracted from this document."}
        </pre>
      </ScrollArea>
    </div>
  );
}
