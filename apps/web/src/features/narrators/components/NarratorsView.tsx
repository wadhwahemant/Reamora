"use client";

import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout";
import { GenreFilter } from "@/components/shared/GenreFilter";
import { useSettingsStore } from "@/stores";
import {
  NARRATOR_FILTER_OPTIONS,
  NARRATORS_MOCK,
  type NarratorProfile,
} from "../mocks/narrators.mock";
import { NarratorCard } from "./NarratorCard";
import { NarratorPreviewPanel } from "./NarratorPreviewPanel";

type NarratorFilter = (typeof NARRATOR_FILTER_OPTIONS)[number];

interface TtsSuccessResponse {
  audioBase64: string;
  mimeType: string;
}

interface TtsErrorResponse {
  error?: {
    message?: string;
  };
}

export function NarratorsView() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedFilter, setSelectedFilter] = useState<NarratorFilter>("All");
  const [previewNarrator, setPreviewNarrator] = useState<NarratorProfile>(NARRATORS_MOCK[0]);
  const [audioSrc, setAudioSrc] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [favouriteIds, setFavouriteIds] = useState<string[]>(["narrator-aarohi"]);

  const { defaultNarratorId, setDefaultNarratorId } = useSettingsStore();

  const filteredNarrators = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return NARRATORS_MOCK.filter((n) => {
      const matchesFilter =
        selectedFilter === "All" ||
        n.category === selectedFilter ||
        n.tags.some((t) => t.toLowerCase() === selectedFilter.toLowerCase());
      const matchesSearch =
        !q ||
        n.name.toLowerCase().includes(q) ||
        n.description.toLowerCase().includes(q) ||
        n.tags.some((t) => t.toLowerCase().includes(q));
      return matchesFilter && matchesSearch;
    });
  }, [searchQuery, selectedFilter]);

  const generatePreview = async (narrator: NarratorProfile) => {
    setPreviewNarrator(narrator);
    setIsLoading(true);
    setErrorMessage(null);
    setIsPlaying(false);
    if (audioRef.current) {
      audioRef.current.pause();
    }

    try {
      const response = await fetch("/api/sarvam/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: narrator.sampleLine,
          language_code: narrator.languageCode,
          speaker: narrator.sarvamSpeaker,
        }),
      });

      if (!response.ok) {
        const errBody = (await response.json().catch(() => ({}))) as TtsErrorResponse;
        throw new Error(
          errBody.error?.message || `Preview generation failed (${response.status}).`
        );
      }

      const data = (await response.json()) as TtsSuccessResponse;
      const src = `data:${data.mimeType || "audio/mpeg"};base64,${data.audioBase64}`;
      setAudioSrc(src);

      setTimeout(() => {
        if (audioRef.current) {
          audioRef.current.currentTime = 0;
          void audioRef.current
            .play()
            .then(() => setIsPlaying(true))
            .catch(() => setIsPlaying(false));
        }
      }, 50);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to generate voice preview.";
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleTogglePlay = () => {
    if (!audioRef.current || !audioSrc) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      void audioRef.current.play().then(() => setIsPlaying(true));
    }
  };

  const handleReplay = () => {
    if (!audioRef.current || !audioSrc) return;
    audioRef.current.currentTime = 0;
    void audioRef.current.play().then(() => setIsPlaying(true));
  };

  const handleSelectNarrator = (narrator: NarratorProfile) => {
    setDefaultNarratorId(narrator.id);
    if (previewNarrator.id !== narrator.id) {
      setPreviewNarrator(narrator);
      setAudioSrc(null);
      setIsPlaying(false);
      setErrorMessage(null);
    }
    toast.success(`${narrator.name} set as your default book narrator.`);
  };

  const handleToggleFavourite = (id: string) => {
    setFavouriteIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  return (
    <AppShell searchQuery={searchQuery} onSearchChange={setSearchQuery}>
      <div className="space-y-5 pt-1">
        {/* Compact Header */}
        <section className="space-y-0.5">
          <h1 className="font-serif text-3xl font-medium tracking-[-0.015em] text-foreground sm:text-[34px]">
            Meet the Voices
          </h1>
          <p className="font-serif text-base italic text-primary sm:text-[18px]">
            Find your perfect narrator.
          </p>
        </section>

        {/* Filters */}
        <GenreFilter
          options={NARRATOR_FILTER_OPTIONS}
          selected={selectedFilter}
          onSelect={setSelectedFilter}
          variant="plum"
        />

        {/* Sarvam Bulbul v4 Flash Live Preview Panel */}
        <NarratorPreviewPanel
          narrator={previewNarrator}
          audioRef={audioRef}
          audioSrc={audioSrc}
          isLoading={isLoading}
          isPlaying={isPlaying}
          errorMessage={errorMessage}
          onGeneratePreview={() => void generatePreview(previewNarrator)}
          onTogglePlay={handleTogglePlay}
          onReplay={handleReplay}
          onAudioStateChange={setIsPlaying}
        />

        {/* Narrator Cards Grid */}
        {filteredNarrators.length === 0 ? (
          <div className="rounded-xl border border-border bg-card px-6 py-10 text-center">
            <p className="font-serif text-lg text-foreground">No narrators match your filter</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Try selecting All or clearing your search query.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {filteredNarrators.map((narrator) => (
              <NarratorCard
                key={narrator.id}
                narrator={narrator}
                isSelected={defaultNarratorId === narrator.id}
                isPreviewing={previewNarrator.id === narrator.id && isPlaying}
                isFavourite={favouriteIds.includes(narrator.id)}
                onListenSample={(item) => void generatePreview(item)}
                onSelectNarrator={handleSelectNarrator}
                onToggleFavourite={handleToggleFavourite}
              />
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
