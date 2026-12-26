import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAuthStore, useLibraryStore, useSettingsStore } from "@/stores";
import {
  DEFAULT_READER_APPEARANCE,
  getReadableHighlightTokens,
  normalizeHexColor,
  READER_BACKGROUNDS,
  READER_HIGHLIGHTS,
  resolveReaderAppearance,
} from "../config/reader-appearance";
import { AppearanceStudioDialog } from "./AppearanceStudioDialog";
import { BookPlayerView } from "./BookPlayerView";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/player/book-1",
}));

describe("Reader Appearance Studio", () => {
  const userId = "user-appearance-1";

  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    useAuthStore.getState().setUser({
      id: userId,
      email: "reader@example.com",
      displayName: "Reader",
      avatarUrl: null,
      role: "USER",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    useSettingsStore.getState().resetReaderAppearance(userId);
    useSettingsStore.getState().setTheme("light");
    useLibraryStore.getState().resetLibrary();
  });

  it("includes all 20 curated background palettes and 10 curated highlight palettes with valid contrast tokens", () => {
    expect(READER_BACKGROUNDS).toHaveLength(20);
    expect(READER_HIGHLIGHTS).toHaveLength(10);

    for (const bg of READER_BACKGROUNDS) {
      expect(bg.name.length).toBeGreaterThan(0);
      expect(normalizeHexColor(bg.primaryHex)).not.toBeNull();
      const resolved = resolveReaderAppearance({
        backgroundMode: "preset",
        backgroundPresetId: bg.id,
      });
      expect(resolved.backgroundStyle).toContain(bg.primaryHex);
    }

    for (const hl of READER_HIGHLIGHTS) {
      expect(normalizeHexColor(hl.hex)).not.toBeNull();
      const tokens = getReadableHighlightTokens(hl.hex);
      expect(tokens.isTooCloseToPage).toBe(false);
      expect(tokens.textColor).toBe("#211620");
    }

    // Dark custom highlight switches text to ivory for readability; page-identical color warns
    expect(getReadableHighlightTokens("#111827").textColor).toBe("#f7efe6");
    expect(getReadableHighlightTokens("#f7efe6").isTooCloseToPage).toBe(true);
  });

  it("updates live preview immediately for curated palettes, custom HEX, invalid HEX, and Reset to Default", () => {
    render(<AppearanceStudioDialog open={true} onOpenChange={vi.fn()} />);

    // Select a curated background palette
    fireEvent.click(screen.getByRole("button", { name: /Cyberpunk/i }));
    expect(useSettingsStore.getState().readerAppearance.backgroundPresetId).toBe("cyberpunk");

    // Select a curated highlight palette
    fireEvent.click(screen.getByRole("button", { name: /Warm Gold/i }));
    expect(useSettingsStore.getState().readerAppearance.highlightPresetId).toBe("warm-gold");
    expect(screen.getByTestId("preview-highlighted-text")).toHaveStyle({
      backgroundColor: "rgba(232, 202, 122, 0.68)",
    });

    // Invalid HEX shows error and does not overwrite valid custom hex
    const bgHexInput = screen.getByLabelText("Custom background HEX");
    fireEvent.change(bgHexInput, { target: { value: "not-a-hex" } });
    expect(screen.getByText(/Enter a valid 3- or 6-digit HEX color/i)).toBeInTheDocument();

    // Valid custom HEX applies immediately and updates RGB/sliders
    fireEvent.change(bgHexInput, { target: { value: "#102a43" } });
    expect(useSettingsStore.getState().readerAppearance.backgroundMode).toBe("custom");
    expect(useSettingsStore.getState().readerAppearance.customBackgroundHex).toBe("#102a43");
    expect(screen.getByLabelText("Background R value")).toHaveValue(16);

    // 360-degree hue wheel & saturation/brightness sliders update HEX
    const bgWheel = screen.getByTestId("background-color-wheel");
    fireEvent.keyDown(bgWheel, { key: "ArrowRight" });
    fireEvent.change(screen.getByLabelText("Background saturation"), { target: { value: "90" } });
    fireEvent.change(screen.getByLabelText("Background brightness"), { target: { value: "75" } });
    expect(useSettingsStore.getState().readerAppearance.customBackgroundHex).not.toBe("#102a43");

    const hlHexInput = screen.getByLabelText("Custom highlight HEX");
    fireEvent.change(hlHexInput, { target: { value: "#7dd3fc" } });
    expect(useSettingsStore.getState().readerAppearance.highlightMode).toBe("custom");
    expect(useSettingsStore.getState().readerAppearance.customHighlightHex).toBe("#7dd3fc");

    // Independent Reset Background preserves custom highlight
    fireEvent.click(screen.getByRole("button", { name: /Reset Background/i }));
    expect(useSettingsStore.getState().readerAppearance.backgroundPresetId).toBe(
      DEFAULT_READER_APPEARANCE.backgroundPresetId
    );
    expect(useSettingsStore.getState().readerAppearance.highlightMode).toBe("custom");

    // Independent Reset Highlight
    fireEvent.click(screen.getByRole("button", { name: /Reset Highlight/i }));
    expect(useSettingsStore.getState().readerAppearance.highlightPresetId).toBe(
      DEFAULT_READER_APPEARANCE.highlightPresetId
    );

    // Reset All
    fireEvent.click(screen.getByRole("button", { name: /Reset to Default/i }));
    expect(useSettingsStore.getState().readerAppearance).toEqual(DEFAULT_READER_APPEARANCE);
  }, 15000);

  it("persists reader appearance per user independently of app light/dark mode and across books", () => {
    useSettingsStore.getState().setReaderAppearance(
      {
        backgroundMode: "preset",
        backgroundPresetId: "science-fiction",
        highlightMode: "preset",
        highlightPresetId: "cyan",
      },
      userId
    );
    useSettingsStore.getState().setTheme("dark");

    // Independent of app theme
    expect(useSettingsStore.getState().theme).toBe("dark");
    expect(useSettingsStore.getState().readerAppearance.backgroundPresetId).toBe(
      "science-fiction"
    );

    // Switching user restores that user's saved appearance, then switching back restores user-1
    useSettingsStore.getState().syncReaderAppearanceForUser("user-appearance-2");
    expect(useSettingsStore.getState().readerAppearance).toEqual(DEFAULT_READER_APPEARANCE);

    useSettingsStore.getState().syncReaderAppearanceForUser(userId);
    expect(useSettingsStore.getState().readerAppearance.backgroundPresetId).toBe(
      "science-fiction"
    );
    expect(useSettingsStore.getState().readerAppearance.highlightPresetId).toBe("cyan");

    // Consistent across two different books in BookPlayerView
    for (const bookId of ["book-a", "book-b"]) {
      useLibraryStore.getState().saveParsedBook({
        bookId,
        title: `Title ${bookId}`,
        author: "Author",
        language: "en-IN",
        pageCount: 1,
        sectionCount: 1,
        markdown: "Sample passage.",
        segments: [
          {
            id: `${bookId}-seg-1`,
            index: 0,
            sectionIndex: 1,
            sectionTitle: "Chapter 1",
            pageNumber: 1,
            type: "paragraph",
            text: "Sample passage for appearance consistency.",
          },
        ],
        status: "completed",
        createdAt: new Date().toISOString(),
      });
    }

    const { rerender } = render(<BookPlayerView bookId="book-a" />);
    const backdropA = screen.getByTestId("book-player-backdrop");
    expect(backdropA.style.getPropertyValue("--reamora-reader-highlight-bg")).toBe(
      "rgba(122, 215, 232, 0.68)"
    );

    rerender(<BookPlayerView bookId="book-b" />);
    const backdropB = screen.getByTestId("book-player-backdrop");
    expect(backdropB.style.getPropertyValue("--reamora-reader-highlight-bg")).toBe(
      "rgba(122, 215, 232, 0.68)"
    );
    expect(screen.getByRole("button", { name: "Appearance Studio" })).toBeInTheDocument();
  });
});
