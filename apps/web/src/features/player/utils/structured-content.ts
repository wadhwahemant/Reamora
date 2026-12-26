export type StructuredBlock =
  | {
      kind: "table";
      headers: string[];
      rows: string[][];
    }
  | {
      kind: "list";
      ordered: boolean;
      items: string[];
    }
  | {
      kind: "blockquote";
      text: string;
    }
  | {
      kind: "paragraph";
      text: string;
    };

function parsePipeTable(lines: string[]): { headers: string[]; rows: string[][] } | null {
  const tableLines = lines.filter((l) => l.includes("|"));
  if (tableLines.length < 2) return null;

  const splitRow = (line: string) =>
    line
      .trim()
      .replace(/^\|/, "")
      .replace(/\|$/, "")
      .split("|")
      .map((cell) => cell.trim());

  const headers = splitRow(tableLines[0]);
  if (headers.length < 2) return null;

  const isSeparator = (line: string) => /^[\s|:-]+$/.test(line);
  const dataLines = tableLines.slice(1).filter((l) => !isSeparator(l));
  if (dataLines.length === 0) return null;

  const rows = dataLines.map((line) => {
    const cells = splitRow(line);
    while (cells.length < headers.length) cells.push("");
    return cells.slice(0, headers.length);
  });

  return { headers, rows };
}

function parseHtmlTable(raw: string): { headers: string[]; rows: string[][] } | null {
  if (!raw.includes("<table") && !raw.includes("<tr")) return null;
  const rowMatches = [...raw.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)];
  if (rowMatches.length < 2) return null;

  const extractCells = (rowHtml: string) =>
    [...rowHtml.matchAll(/<(?:th|td)[^>]*>([\s\S]*?)<\/(?:th|td)>/gi)].map((m) =>
      m[1].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim()
    );

  const parsedRows = rowMatches.map((m) => extractCells(m[1])).filter((r) => r.length >= 2);
  if (parsedRows.length < 2) return null;

  const headers = parsedRows[0];
  const rows = parsedRows.slice(1).map((r) => {
    const padded = [...r];
    while (padded.length < headers.length) padded.push("");
    return padded.slice(0, headers.length);
  });

  return { headers, rows };
}

/**
 * Detects flattened table blocks such as ", Route, Normal travel, Peak traffic, Main consideration. ..."
 * produced by legacy HTML table flattening.
 */
function parseFlattenedCommaTable(text: string): { headers: string[]; rows: string[][] } | null {
  const trimmed = text.trim();
  // Only trigger on clear table-like flattened strings (leading comma or multi-sentence equal-column rows)
  const startsWithLeadingComma = /^,\s*[^,]+,/.test(trimmed);
  const rawRecords = trimmed
    .split(/\.\s+(?=[A-Z0-9,])|\n+/)
    .map((r) => r.replace(/^,\s*/, "").replace(/\.$/, "").trim())
    .filter(Boolean);

  if (rawRecords.length < 2) return null;

  const splitCols = (rec: string) =>
    rec
      .split(",")
      .map((c) => c.trim())
      .filter((c, idx, arr) => !(idx === 0 && c === "" && arr.length > 1));

  const parsed = rawRecords.map(splitCols);
  const colCount = parsed[0].length;
  if (colCount < 3 || colCount > 8) return null;

  const allConsistent = parsed.every((r) => r.length === colCount);
  if (!allConsistent && !startsWithLeadingComma) return null;
  if (startsWithLeadingComma && parsed.filter((r) => r.length >= 2).length < 2) return null;

  const headers = parsed[0];
  const rows = parsed.slice(1).map((r) => {
    const padded = [...r];
    while (padded.length < headers.length) padded.push("");
    return padded.slice(0, headers.length);
  });

  return { headers, rows };
}

export function parseStructuredBlock(rawText: string): StructuredBlock {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { kind: "paragraph", text: "" };
  }

  const htmlTable = parseHtmlTable(trimmed);
  if (htmlTable) {
    return { kind: "table", ...htmlTable };
  }

  const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length >= 2 && lines[0].includes("|")) {
    const pipeTable = parsePipeTable(lines);
    if (pipeTable) {
      return { kind: "table", ...pipeTable };
    }
  }

  const commaTable = parseFlattenedCommaTable(trimmed);
  if (commaTable) {
    return { kind: "table", ...commaTable };
  }

  if (lines.length >= 1 && lines.every((l) => /^>\s?/.test(l))) {
    return {
      kind: "blockquote",
      text: lines.map((l) => l.replace(/^>\s?/, "").trim()).join(" "),
    };
  }

  if (lines.length >= 2 && lines.every((l) => /^\d+[.)]\s+/.test(l))) {
    return {
      kind: "list",
      ordered: true,
      items: lines.map((l) => l.replace(/^\d+[.)]\s+/, "").trim()),
    };
  }

  if (lines.length >= 2 && lines.every((l) => /^[-*•●]\s+/.test(l))) {
    return {
      kind: "list",
      ordered: false,
      items: lines.map((l) => l.replace(/^[-*•●]\s+/, "").trim()),
    };
  }

  return { kind: "paragraph", text: trimmed };
}

export function formatTableAsSliceText(headers: string[], rows: string[][]): string {
  const headerLine = `| ${headers.join(" | ")} |`;
  const sepLine = `| ${headers.map(() => "---").join(" | ")} |`;
  const rowLines = rows.map((r) => `| ${r.join(" | ")} |`);
  return [headerLine, sepLine, ...rowLines].join("\n");
}
