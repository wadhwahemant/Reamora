import type { LocalCollectionImportItem } from "@/services";
import type { Book } from "@/types";

const MIGRATION_DONE_PREFIX = "reamora_collections_migrated_v1:";
const LEGACY_STORAGE_KEYS = ["reamora-library", "reamora_library", "reamora_playlists"];
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface LegacyPlaylistRecord {
  id?: unknown;
  name?: unknown;
  title?: unknown;
  description?: unknown;
  coverUrl?: unknown;
  isFavourite?: unknown;
  bookIds?: unknown;
}

function extractPlaylistsArray(parsed: unknown): LegacyPlaylistRecord[] {
  if (Array.isArray(parsed)) {
    return parsed as LegacyPlaylistRecord[];
  }
  if (parsed && typeof parsed === "object") {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.playlists)) {
      return obj.playlists as LegacyPlaylistRecord[];
    }
    if (obj.state && typeof obj.state === "object") {
      const state = obj.state as Record<string, unknown>;
      if (Array.isArray(state.playlists)) {
        return state.playlists as LegacyPlaylistRecord[];
      }
    }
  }
  return [];
}

/**
 * Reads any legacy localStorage playlists without mutating or deleting the source keys.
 * Filters out the empty default placeholder playlist and unmapped non-UUID book IDs.
 */
export function readLegacyLocalCollections(serverBooks: Book[]): LocalCollectionImportItem[] {
  if (typeof window === "undefined" || !window.localStorage) {
    return [];
  }

  const validBookIds = new Set(serverBooks.map((b) => b.id));
  const collected: LocalCollectionImportItem[] = [];
  const seenTitles = new Set<string>();

  for (const key of LEGACY_STORAGE_KEYS) {
    let raw: string | null = null;
    try {
      raw = window.localStorage.getItem(key);
    } catch {
      continue;
    }
    if (!raw) continue;

    try {
      const parsed: unknown = JSON.parse(raw);
      const items = extractPlaylistsArray(parsed);

      for (const item of items) {
        const rawTitle =
          typeof item.name === "string"
            ? item.name
            : typeof item.title === "string"
              ? item.title
              : "";
        const title = rawTitle.trim();
        if (!title) continue;

        const bookIds = Array.isArray(item.bookIds)
          ? item.bookIds.filter(
              (id): id is string =>
                typeof id === "string" && UUID_REGEX.test(id) && validBookIds.has(id)
            )
          : [];

        // Skip the empty built-in seed placeholder if the user never added books to it
        if (item.id === "pl-currently-reading" && bookIds.length === 0) {
          continue;
        }

        const dedupeKey = title.toLowerCase();
        if (seenTitles.has(dedupeKey)) continue;
        seenTitles.add(dedupeKey);

        collected.push({
          title,
          description: typeof item.description === "string" ? item.description : null,
          coverUrl: typeof item.coverUrl === "string" ? item.coverUrl : null,
          isFavourite: Boolean(item.isFavourite),
          bookIds,
        });
      }
    } catch {
      // Malformed JSON in legacy storage must never crash hydration
      continue;
    }
  }

  return collected;
}

export async function migrateLocalCollectionsIfNeeded(params: {
  userId: string;
  serverBooks: Book[];
  importFn: (items: LocalCollectionImportItem[]) => Promise<{
    importedCount: number;
    skippedCount: number;
  }>;
}): Promise<{ status: "already_migrated" | "nothing_to_migrate" | "migrated" | "failed" }> {
  if (typeof window === "undefined" || !window.localStorage) {
    return { status: "nothing_to_migrate" };
  }

  const markerKey = `${MIGRATION_DONE_PREFIX}${params.userId}`;
  try {
    if (window.localStorage.getItem(markerKey) === "done") {
      return { status: "already_migrated" };
    }
  } catch {
    return { status: "failed" };
  }

  const legacyItems = readLegacyLocalCollections(params.serverBooks);
  if (legacyItems.length === 0) {
    try {
      window.localStorage.setItem(markerKey, "done");
    } catch {
      // Ignore storage quota errors
    }
    return { status: "nothing_to_migrate" };
  }

  try {
    await params.importFn(legacyItems);
    try {
      window.localStorage.setItem(markerKey, "done");
    } catch {
      // Ignore storage quota errors
    }
    return { status: "migrated" };
  } catch {
    // Do NOT mark as migrated or delete original localStorage data if backend import fails
    return { status: "failed" };
  }
}
