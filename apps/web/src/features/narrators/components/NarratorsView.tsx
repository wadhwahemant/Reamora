"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout";
import { GenreFilter } from "@/components/shared/GenreFilter";
import { services } from "@/services";
import { useSettingsStore } from "@/stores";
import {
  getNarratorLanguageMeta,
  NARRATOR_FILTER_OPTIONS,
  NARRATORS_MOCK,
  SUPPORTED_NARRATOR_LANGUAGES,
  type NarratorProfile,
} from "../mocks/narrators.mock";
import { NarratorCard } from "./NarratorCard";
import { NarratorPreviewPanel } from "./NarratorPreviewPanel";

type NarratorFilter = (typeof NARRATOR_FILTER_OPTIONS)[number];

export function NarratorsView() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedFilter, setSelectedFilter] = useState<NarratorFilter>("All");
  const [selectedLanguage, setSelectedLanguage] = useState<string>("All");
  const [narrators, setNarrators] = useState<NarratorProfile[]>(NARRATORS_MOCK);
  const [previewNarrator, setPreviewNarrator] = useState<NarratorProfile>(NARRATORS_MOCK[0]);
  const [audioSrc, setAudioSrc] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [favouriteIds, setFavouriteIds] = useState<string[]>([]);

  const { defaultNarratorId, setDefaultNarratorId } = useSettingsStore();

  useEffect(() => {
    let active = true;
    void services.narrators
      .listNarrators()
      .then((remote) => {
        if (!active || remote.length === 0) return;
        const mapped: NarratorProfile[] = remote.map((r, idx) => {
          const matched = NARRATORS_MOCK.find(
            (n) => n.id === r.id || n.sarvamSpeaker === r.providerVoiceId
          );
          if (matched) {
            return {
              ...matched,
              id: r.id,
              dbId: r.id,
              name: r.name,
              description: r.description || matched.description,
              sarvamSpeaker: r.providerVoiceId,
              languageCode: r.language,
            };
          }
          const desc = (r.description || "").toLowerCase();
          const category: NarratorProfile["category"] = desc.includes("suspense") || desc.includes("dramatic")
            ? "Dramatic"
            : desc.includes("energetic") || desc.includes("upbeat")
              ? "Energetic"
              : desc.includes("documentary") || desc.includes("authoritative")
                ? "Professional"
                : desc.includes("warm") || desc.includes("romance")
                  ? "Warm"
                  : "Calm";
          const femalePortraits = ["/images/narrators/aarohi.svg", "/images/narrators/meera.svg", "/images/narrators/diya.svg"];
          const malePortraits = ["/images/narrators/rohan.svg", "/images/narrators/devendra.svg", "/images/narrators/arjun.svg"];
          const pool = (r.genderLabel || "").toLowerCase() === "male" ? malePortraits : femalePortraits;
          const langMeta = getNarratorLanguageMeta(r.language);
          return {
            id: r.id,
            dbId: r.id,
            name: r.name,
            description: r.description || "Expressive Bulbul v4 audiobook narrator.",
            portraitUrl: pool[idx % pool.length],
            tags: [category, langMeta.label],
            category,
            sarvamSpeaker: r.providerVoiceId,
            languageCode: r.language,
            sampleLine: langMeta.sampleLine,
          };
        });
        setNarrators(mapped);
        setFavouriteIds(remote.filter((r) => r.isFavourite).map((r) => r.id));
        const activeDefault = mapped.find((n) => n.id === defaultNarratorId) ?? mapped[0];
        if (activeDefault) setPreviewNarrator(activeDefault);
      })
      .catch(() => {
        // Keep seeded UI profiles when offline or unauthenticated
      });
    return () => {
      active = false;
    };
  }, [defaultNarratorId]);

  const filteredNarrators = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return narrators.filter((n) => {
      const matchesLanguage =
        selectedLanguage === "All" ||
        n.languageCode.toLowerCase() === selectedLanguage.toLowerCase();
      const matchesFilter =
        selectedFilter === "All" ||
        n.category === selectedFilter ||
        n.tags.some((t) => t.toLowerCase() === selectedFilter.toLowerCase());
      const langMeta = getNarratorLanguageMeta(n.languageCode);
      const matchesSearch =
        !q ||
        n.name.toLowerCase().includes(q) ||
        n.description.toLowerCase().includes(q) ||
        langMeta.label.toLowerCase().includes(q) ||
        langMeta.nativeLabel.toLowerCase().includes(q) ||
        n.tags.some((t) => t.toLowerCase().includes(q));
      return matchesLanguage && matchesFilter && matchesSearch;
    });
  }, [narrators, searchQuery, selectedFilter, selectedLanguage]);

  const generatePreview = async (narrator: NarratorProfile) => {
    setPreviewNarrator(narrator);
    setIsLoading(true);
    setErrorMessage(null);
    setIsPlaying(false);
    if (audioRef.current) {
      audioRef.current.pause();
    }

    try {
      const preview = await services.narrators.generatePreview(narrator.dbId, {
        text: narrator.sampleLine,
        languageCode: narrator.languageCode,
      });

      setAudioSrc(preview.audioUrl);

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

  const handleSelectNarrator = async (narrator: NarratorProfile) => {
    setDefaultNarratorId(narrator.id);
    if (previewNarrator.id !== narrator.id) {
      setPreviewNarrator(narrator);
      setAudioSrc(null);
      setIsPlaying(false);
      setErrorMessage(null);
    }
    try {
      await services.settings.updatePreferences({ narratorId: narrator.dbId });
      toast.success(`${narrator.name} saved as your default book narrator.`);
    } catch {
      toast.success(`${narrator.name} selected for this session.`);
    }
  };

  const handleToggleFavourite = async (id: string) => {
    const nextState = !favouriteIds.includes(id);
    setFavouriteIds((prev) =>
      nextState ? [...prev, id] : prev.filter((item) => item !== id)
    );
    try {
      await services.narrators.toggleFavourite(id, nextState);
    } catch {
      // Revert only if user explicitly notices network failure
    }
  };

  return (
    <AppShell searchQuery={searchQuery} onSearchChange={setSearchQuery}>
      <div className="space-y-6 pt-1">
        <section className="relative overflow-hidden rounded-2xl border border-border/70 bg-gradient-to-br from-card/90 via-card/75 to-primary/10 p-6 backdrop-blur-md shadow-[0_12px_36px_rgba(24,13,34,0.06)]">
          <div className="space-y-1">
            <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-primary">
              Storytelling Voices
            </p>
            <h1 className="font-serif text-3xl font-medium tracking-[-0.015em] text-foreground sm:text-[36px]">
              Meet the Voices
            </h1>
            <p className="font-serif text-base italic text-muted-foreground sm:text-[18px]">
              Find your perfect narrator.
            </p>
          </div>
        </section>

        {/* Language & Tone Filters */}
        <div className="space-y-2.5 rounded-2xl border border-border/60 bg-card/55 px-4 py-3 backdrop-blur-sm">
          <div className="min-w-0 space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
              Language
            </p>
            <div
              role="group"
              aria-label="Filter narrators by language"
              className="flex min-w-0 flex-nowrap items-center gap-1.5 overflow-x-auto py-0.5 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
            >
              <button
                type="button"
                onClick={() => setSelectedLanguage("All")}
                className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  selectedLanguage === "All"
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-foreground/80 hover:bg-muted"
                }`}
              >
                All Languages
              </button>
              {SUPPORTED_NARRATOR_LANGUAGES.map((lang) => {
                const active = selectedLanguage === lang.code;
                return (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => setSelectedLanguage(lang.code)}
                    className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-card text-foreground/80 hover:bg-muted"
                    }`}
                  >
                    {lang.label === lang.nativeLabel
                      ? lang.label
                      : `${lang.label} · ${lang.nativeLabel}`}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="h-px bg-border/60" aria-hidden="true" />

          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
              Narrator Tone
            </p>
            <GenreFilter
              options={NARRATOR_FILTER_OPTIONS}
              selected={selectedFilter}
              onSelect={setSelectedFilter}
              variant="plum"
              className="gap-1.5"
            />
          </div>
        </div>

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
                onSelectNarrator={(item) => void handleSelectNarrator(item)}
                onToggleFavourite={(id) => void handleToggleFavourite(id)}
              />
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
