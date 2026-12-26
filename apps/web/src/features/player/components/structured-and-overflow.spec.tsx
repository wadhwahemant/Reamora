import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { BookNarrationSegment } from "@/lib/book-parser";
import { resolveReaderTypography } from "../config/reader-typography";
import { parseStructuredBlock } from "../utils/structured-content";
import { BookReaderPage, paginateBookSegments } from "./BookReaderPage";

describe("Structured Content Rendering & Overflow-Safe Pagination", () => {
  it("parses flattened comma-separated tables, pipe tables, lists, and blockquotes", () => {
    const commaTable = parseStructuredBlock(
      ", Route, Normal travel, Peak traffic, Main consideration. North Bridge, 15 mins, 35 mins, Heavy commuter load. Coastal Highway, 22 mins, 28 mins, Scenic detour."
    );
    expect(commaTable.kind).toBe("table");
    if (commaTable.kind === "table") {
      expect(commaTable.headers).toEqual([
        "Route",
        "Normal travel",
        "Peak traffic",
        "Main consideration",
      ]);
      expect(commaTable.rows).toHaveLength(2);
      expect(commaTable.rows[0][0]).toBe("North Bridge");
    }

    const listBlock = parseStructuredBlock("- First item\n- Second item\n- Third item");
    expect(listBlock).toEqual({
      kind: "list",
      ordered: false,
      items: ["First item", "Second item", "Third item"],
    });

    const orderedBlock = parseStructuredBlock("1. Step one\n2. Step two");
    expect(orderedBlock).toEqual({
      kind: "list",
      ordered: true,
      items: ["Step one", "Step two"],
    });

    const quoteBlock = parseStructuredBlock("> Memory is a map of quiet places.");
    expect(quoteBlock).toEqual({
      kind: "blockquote",
      text: "Memory is a map of quiet places.",
    });
  });

  it("splits multi-row tables across pages while repeating table headers", () => {
    const tableRows = Array.from({ length: 12 }, (_, idx) =>
      `| Route ${idx + 1} | ${10 + idx}m | ${20 + idx}m | Note ${idx + 1} |`
    ).join("\n");

    const segments: BookNarrationSegment[] = [
      {
        id: "tbl-1",
        index: 0,
        sectionIndex: 1,
        sectionTitle: "Transit Guide",
        pageNumber: 1,
        type: "paragraph",
        text: `| Route | Normal | Peak | Notes |\n| --- | --- | --- | --- |\n${tableRows}`,
      },
    ];

    const pages = paginateBookSegments(segments, {
      maxLinesPerPage: 12,
      firstPageReservedLines: 4,
      charsPerLine: 60,
      paragraphGapLines: 0.4,
    });

    expect(pages.length).toBeGreaterThan(1);
    for (const page of pages) {
      const parsed = parseStructuredBlock(page.items[0].sliceText);
      expect(parsed.kind).toBe("table");
      if (parsed.kind === "table") {
        expect(parsed.headers).toEqual(["Route", "Normal", "Peak", "Notes"]);
      }
    }

    const totalRenderedRows = pages.reduce((sum, p) => {
      const parsed = parseStructuredBlock(p.items[0].sliceText);
      return sum + (parsed.kind === "table" ? parsed.rows.length : 0);
    }, 0);
    expect(totalRenderedRows).toBe(12);
  });

  it("renders tables, lists, headings, and reserved footers without flattening structure", () => {
    const segments: BookNarrationSegment[] = [
      {
        id: "h-1",
        index: 0,
        sectionIndex: 1,
        sectionTitle: "Chapter I",
        pageNumber: 1,
        type: "heading",
        text: "Chapter I: Transit",
      },
      {
        id: "t-1",
        index: 1,
        sectionIndex: 1,
        sectionTitle: "Chapter I",
        pageNumber: 1,
        type: "paragraph",
        text: ", Route, Normal travel, Peak traffic, Main consideration. North Bridge, 15 mins, 35 mins, Heavy load. South Ferry, 20 mins, 25 mins, Weather dependent.",
      },
      {
        id: "l-1",
        index: 2,
        sectionIndex: 1,
        sectionTitle: "Chapter I",
        pageNumber: 1,
        type: "paragraph",
        text: "1. Check tide schedule\n2. Board before dusk",
      },
    ];

    render(
      <BookReaderPage
        title="Coastal Transit"
        author="A. Sen"
        segments={segments}
        currentSegmentIndex={1}
        pageCount={null}
        typography={resolveReaderTypography({ fontFamily: "lora", bodySizePx: 19 })}
        onSelectSegment={vi.fn()}
      />
    );

    expect(screen.getAllByRole("table").length).toBeGreaterThan(0);
    expect(screen.getAllByRole("columnheader", { name: "Route" }).length).toBeGreaterThan(0);
    expect(screen.getAllByText("North Bridge").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Check tide schedule").length).toBeGreaterThan(0);
    expect(screen.getByTestId("reader-page-footer-left")).toBeInTheDocument();
  });
});
