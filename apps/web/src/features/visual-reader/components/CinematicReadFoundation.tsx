"use client";

import { ArrowLeft, ChevronLeft, ChevronRight, ImageOff, Loader2, RotateCcw } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import type { BookNarrationSegment } from "@/lib/book-parser";
import { visualReaderService } from "../services/visual-reader.service";
import type { VisualReaderContext, VisualScene } from "../types";

interface CinematicReadFoundationProps {
  bookId: string;
  segments: BookNarrationSegment[];
  chapterId?: string;
  chapterNumber?: number;
  currentSegmentIndex: number;
  onExit: () => void;
}

export function resolveScenePassage(
  scene: Pick<VisualScene, "sourceSegmentIds">,
  segments: BookNarrationSegment[]
): { text: string | null; missingSegmentIds: string[] } {
  const byId = new Map(segments.map((segment) => [segment.id, segment]));
  const missingSegmentIds = scene.sourceSegmentIds.filter((id) => !byId.has(id));
  if (missingSegmentIds.length > 0) return { text: null, missingSegmentIds };
  return {
    text: scene.sourceSegmentIds.map((id) => byId.get(id)!.text).join("\n\n"),
    missingSegmentIds: [],
  };
}

export function CinematicReadFoundation({
  bookId,
  segments,
  chapterId,
  chapterNumber,
  currentSegmentIndex,
  onExit,
}: CinematicReadFoundationProps) {
  const [context, setContext] = useState<VisualReaderContext | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sceneIndex, setSceneIndex] = useState(0);
  const [imageError, setImageError] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [generationState, setGenerationState] = useState<Record<string, "loading" | "error" | undefined>>({});

  const loadContext = () => {
    setLoading(true);
    setError(null);
    void visualReaderService
      .getContext(bookId, { chapterId, chapterNumber })
      .then(setContext)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Unable to load Cinematic Read."))
      .finally(() => setLoading(false));
  };

  const prepareCinematicRead = () => {
    setPreparing(true);
    setError(null);
    void visualReaderService
      .analyzeChapter(bookId, {
        chapterId,
        chapterNumber,
        artStyle: "CINEMATIC_REALISM",
        sceneCount: 3,
        resolution: "1K",
      })
      .then((session) => visualReaderService.getSession(bookId, session.id))
      .then((session) => setContext((current) => current ? { ...current, activeSession: session } : current))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Unable to prepare Cinematic Read."))
      .finally(() => setPreparing(false));
  };

  const generateIllustration = (scene: VisualScene) => {
    const sessionId = context?.activeSession?.id;
    if (!sessionId || generationState[scene.id] === "loading") return;
    setGenerationError(null);
    setGenerationState((current) => ({ ...current, [scene.id]: "loading" }));
    void visualReaderService
      .generateSceneImage(bookId, sessionId, scene.id, { resolution: "1K" })
      .then((session) => visualReaderService.getSession(bookId, session.id))
      .then((session) => {
        setContext((current) => current ? { ...current, activeSession: session } : current);
        setGenerationState((current) => ({ ...current, [scene.id]: undefined }));
      })
      .catch((err: unknown) => {
        setGenerationError(err instanceof Error ? err.message : "Unable to generate this illustration.");
        setGenerationState((current) => ({ ...current, [scene.id]: "error" }));
      })
      .finally(() => setGenerationState((current) => current[scene.id] === "loading" ? { ...current, [scene.id]: "error" } : current));
  };

  useEffect(() => {
    loadContext();
    // Context is intentionally loaded once when entering the mode.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookId, chapterId, chapterNumber]);

  const mappedScenes = useMemo(
    () =>
      context?.activeSession?.scenes.map((scene) => ({
        scene,
        passage: resolveScenePassage(scene, segments),
      })) ?? [],
    [context, segments]
  );

  const activeScene = mappedScenes[sceneIndex];
  const progress = mappedScenes.length ? ((sceneIndex + 1) / mappedScenes.length) * 100 : 0;

  useEffect(() => {
    setSceneIndex(0);
    setImageError(false);
  }, [context?.activeSession?.id]);

  useEffect(() => {
    setImageError(false);
  }, [sceneIndex]);

  const moveScene = (direction: -1 | 1) => {
    setSceneIndex((current) => Math.min(Math.max(current + direction, 0), mappedScenes.length - 1));
  };

  return (
    <section className="flex min-h-0 flex-1 flex-col bg-background px-4 py-5 text-foreground sm:px-8">
      <style jsx>{`@keyframes cinematic-ken-burns { from { transform: scale(1); } to { transform: scale(1.045); } } @keyframes cinematic-passage-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } } @media (prefers-reduced-motion: reduce) { :global(.motion-safe\\:animate-\\[cinematic-ken-burns_10s_ease-in-out_infinite_alternate\\]), :global(.motion-safe\\:animate-\\[cinematic-passage-in_400ms_ease-out\\]) { animation: none !important; } }`}</style>
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.24em] text-primary">Cinematic Read</p>
          <h1 className="mt-1 font-serif text-xl sm:text-2xl">{context?.chapter.chapterTitle ?? "Preparing your chapter"}</h1>
        </div>
        <Button variant="outline" onClick={onExit}>
          <ArrowLeft className="mr-2 h-4 w-4" /> Classic Read
        </Button>
      </div>
      <div className="mx-auto mt-8 w-full max-w-4xl">
        {loading && <div className="rounded-2xl border bg-card p-8 text-sm text-muted-foreground"><Loader2 className="mr-2 inline h-4 w-4 animate-spin" /> Loading visual session…</div>}
        {!loading && error && <div className="rounded-2xl border bg-card p-8"><p className="text-sm text-destructive">{error}</p><Button variant="outline" className="mt-4" onClick={loadContext}><RotateCcw className="mr-2 h-4 w-4" /> Retry</Button></div>}
        {!loading && !error && !context?.activeSession && <div className="rounded-2xl border bg-card p-8"><p className="font-serif text-xl">Prepare this chapter for Cinematic Read</p><p className="mt-2 max-w-xl text-sm text-muted-foreground">Reamora will analyse the chapter and identify its meaningful chronological scenes. No illustrations are generated during preparation.</p><Button className="mt-5" onClick={prepareCinematicRead} disabled={preparing}>{preparing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} {preparing ? "Analysing chapter…" : "Prepare Cinematic Read"}</Button></div>}
        {!loading && !error && context?.activeSession && mappedScenes.length === 0 && <div className="rounded-2xl border bg-card p-8 text-sm text-muted-foreground">No scenes were returned for this chapter.</div>}
        {!loading && !error && activeScene && (
          <div key={activeScene.scene.id} className="space-y-5">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Scene {sceneIndex + 1} of {mappedScenes.length}</span><span>{Math.round(progress)}% through chapter</span>
            </div>
            <div className="h-1 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-[width] duration-700 motion-reduce:transition-none" style={{ width: `${progress}%` }} /></div>
            <div className="group relative aspect-[16/9] overflow-hidden rounded-2xl border bg-card shadow-xl">
              {activeScene.scene.imageUrl && !imageError ? <img src={activeScene.scene.imageUrl} alt={activeScene.scene.title} onError={() => setImageError(true)} className="h-full w-full object-cover motion-safe:animate-[cinematic-ken-burns_10s_ease-in-out_infinite_alternate]" /> : <div className="flex h-full flex-col items-center justify-center gap-3 text-muted-foreground"><ImageOff className="h-8 w-8" /><p className="text-sm">Illustration unavailable</p><p className="text-xs">The original passage remains available below.</p></div>}
            </div>
            <article className="rounded-2xl border bg-card px-5 py-6 shadow-sm sm:px-10 sm:py-8 motion-safe:animate-[cinematic-passage-in_400ms_ease-out]">
              <p className="mb-3 text-xs uppercase tracking-[0.2em] text-primary">{activeScene.scene.title}</p>
              {activeScene.passage.text ? <p className="whitespace-pre-line font-serif text-lg leading-8 text-foreground sm:text-xl sm:leading-9">{activeScene.passage.text}</p> : <p className="text-sm text-destructive">Original passage unavailable because one or more source segments are missing.</p>}
            </article>
            {generationError && <p className="text-sm text-destructive" role="alert">{generationError}</p>}
            <div className="flex flex-wrap items-center justify-between gap-3"><Button type="button" variant="outline" onClick={() => moveScene(-1)} disabled={sceneIndex === 0}><ChevronLeft className="mr-1 h-4 w-4" /> Previous</Button><div className="flex items-center gap-2">{!activeScene.scene.imageUrl && <Button type="button" onClick={() => generateIllustration(activeScene.scene)} disabled={generationState[activeScene.scene.id] === "loading"}>{generationState[activeScene.scene.id] === "loading" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{generationState[activeScene.scene.id] === "error" ? "Retry illustration" : "Generate illustration"}</Button>}<Button type="button" onClick={() => moveScene(1)} disabled={sceneIndex === mappedScenes.length - 1}>Next <ChevronRight className="ml-1 h-4 w-4" /></Button></div></div>
          </div>
        )}
      </div>
      <p className="mx-auto mt-4 w-full max-w-4xl text-xs text-muted-foreground">Classic Read position preserved at segment {currentSegmentIndex + 1}. No image generation is started in this stage.</p>
    </section>
  );
}
