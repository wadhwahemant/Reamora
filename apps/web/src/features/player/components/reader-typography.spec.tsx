import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BookNarrationSegment } from "@/lib/book-parser";
import { useAuthStore, useSettingsStore } from "@/stores";
import {
  DEFAULT_READER_APPEARANCE,
  resolveReaderAppearance,
} from "../config/reader-appearance";
import {
  clampBodySize,
  READER_BODY_SIZE_MAX,
  READER_BODY_SIZE_MIN,
  READER_FONT_OPTIONS,
  READER_TYPOGRAPHY_PRESETS,
  resolveReaderTypography,
} from "../config/reader-typography";
import { AppearanceStudioDialog } from "./AppearanceStudioDialog";
import { BookReaderPage, paginateBookSegments } from "./BookReaderPage";

describe("Reader Typography System & Customization", () => {
  const userId = "user-typo-1";

  const sampleSegments: BookNarrationSegment[] = Array.from({ length: 8 }, (_, idx) => ({
    id: `seg-${idx}`,
    index: idx,
    sectionIndex: 1,
    sectionTitle: "Chapter I: The Visitor",
    pageNumber: 1,
    type: idx === 0 ? "heading" : "paragraph",
    text:
      idx === 0
        ? "The Visitor"
        : `"Are you hurt?" Mira asked on line ${idx}. The stranger looked across the harbor as the lantern light shifted over the quiet stone pier and the dark water beyond.`,
  }));

  beforeEach(() => {
    useAuthStore.setState({
      user: {
        id: userId,
        email: "reader@reamora.app",
        displayName: "Reader",
        avatarUrl: null,
        role: "USER",
        createdAt: "2026-12-26T00:00:00.000Z",
        updatedAt: "2026-12-26T00:00:00.000Z",
      },
      isAuthenticated: true,
      hasCheckedSession: true,
      isLoading: false,
    });
    useSettingsStore.getState().resetReaderAppearance(userId);
  });

  it("resolves all supported fonts and preserves independent heading and UI fonts", () => {
    for (const font of READER_FONT_OPTIONS) {
      const resolved = resolveReaderTypography({ fontFamily: font.id });
      expect(resolved.cssVariables["--reader-font-family"]).toBe(font.fontFamily);
      expect(resolved.cssVariables["--reader-heading-font"]).toBe(font.headingFontFamily);
      expect(resolved.cssVariables["--reader-ui-font"]).toContain("--font-inter");
    }
  });

  it("clamps body font size to 16px-28px and scales headings and titles proportionally", () => {
    expect(clampBodySize(10)).toBe(READER_BODY_SIZE_MIN);
    expect(clampBodySize(40)).toBe(READER_BODY_SIZE_MAX);

    const small = resolveReaderTypography({ bodySizePx: 16 });
    const large = resolveReaderTypography({ bodySizePx: 28 });

    expect(small.bodySizePx).toBe(16);
    expect(small.headingSizePx).toBe(20);
    expect(small.titleSizePx).toBe(30);

    expect(large.bodySizePx).toBe(28);
    expect(large.headingSizePx).toBe(35);
    expect(large.titleSizePx).toBe(44);
  });

  it("applies all four appearance presets and supports reset-to-default", () => {
    for (const preset of READER_TYPOGRAPHY_PRESETS) {
      useSettingsStore.getState().setReaderAppearance(
        {
          typographyPresetId: preset.id,
          ...preset.settings,
        },
        userId
      );
      const state = useSettingsStore.getState().readerAppearance;
      expect(state.fontFamily).toBe(preset.settings.fontFamily);
      expect(state.bodySizePx).toBe(preset.settings.bodySizePx);
      expect(state.lineHeight).toBe(preset.settings.lineHeight);
      expect(state.contrastLevel).toBe(preset.settings.contrastLevel);
      expect(state.pageWarmth).toBe(preset.settings.pageWarmth);
    }

    useSettingsStore.getState().resetReaderAppearance(userId);
    expect(useSettingsStore.getState().readerAppearance).toEqual(DEFAULT_READER_APPEARANCE);
  });

  it("repaginates cleanly on typography changes and preserves active segment highlighting", () => {
    const compactPages = paginateBookSegments(sampleSegments, {
      maxLinesPerPage: 18,
      firstPageReservedLines: 5,
      charsPerLine: 72,
      paragraphGapLines: 0.38,
    });
    const largePages = paginateBookSegments(sampleSegments, {
      maxLinesPerPage: 8,
      firstPageReservedLines: 4,
      charsPerLine: 44,
      paragraphGapLines: 0.38,
    });

    expect(largePages.length).toBeGreaterThanOrEqual(compactPages.length);
    const uniqueSegments = new Set(
      largePages.flatMap((p) => p.items.map((i) => i.globalIndex))
    );
    expect(uniqueSegments.size).toBe(sampleSegments.length);
    for (let i = 0; i < sampleSegments.length; i++) {
      const reconstructed = largePages
        .flatMap((p) => p.items)
        .filter((item) => item.globalIndex === i)
        .map((item) => item.sliceText)
        .join(" ");
      expect(reconstructed).toBe(sampleSegments[i].text);
    }

    const largeTypo = resolveReaderTypography({
      fontFamily: "lora",
      bodySizePx: 26,
      lineHeight: 2.0,
    });

    const { container } = render(
      <BookReaderPage
        title="The Lighthouse"
        author="M. Vance"
        segments={sampleSegments}
        currentSegmentIndex={4}
        pageCount={null}
        typography={largeTypo}
        onSelectSegment={vi.fn()}
      />
    );

    const article = container.querySelector("article");
    expect(article?.style.getPropertyValue("--reader-body-size")).toBe("26px");
    expect(article?.style.getPropertyValue("--reader-body-line-height")).toBe("2");

    const activeButtons = container.querySelectorAll('button[aria-current="true"]');
    expect(activeButtons.length).toBeGreaterThan(0);
    expect(activeButtons[0].textContent).toContain("line 4");
  });

  it("updates typography settings interactively in AppearanceStudioDialog and persists per user", () => {
    render(<AppearanceStudioDialog open={true} onOpenChange={vi.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: /Comfort/i }));
    expect(useSettingsStore.getState().readerAppearance.typographyPresetId).toBe("comfort");
    expect(useSettingsStore.getState().readerAppearance.bodySizePx).toBe(22);

    fireEvent.click(screen.getByRole("button", { name: "Increase font size" }));
    expect(useSettingsStore.getState().readerAppearance.bodySizePx).toBe(23);

    fireEvent.click(screen.getByRole("button", { name: "Decrease font size" }));
    expect(useSettingsStore.getState().readerAppearance.bodySizePx).toBe(22);

    fireEvent.click(screen.getByRole("button", { name: /Source Serif 4/i }));
    expect(useSettingsStore.getState().readerAppearance.fontFamily).toBe("source-serif-4");

    fireEvent.click(screen.getByRole("button", { name: /Reset Typography/i }));
    const resolved = resolveReaderAppearance(useSettingsStore.getState().readerAppearance);
    expect(resolved.typography.fontOption.id).toBe("literata");
    expect(resolved.typography.bodySizePx).toBe(20);
  });
});
