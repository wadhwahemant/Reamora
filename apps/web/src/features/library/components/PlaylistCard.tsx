"use client";

import Link from "next/link";
import { Heart, MoreHorizontal, Pencil, Play, Trash2 } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { useLibraryStore, type Playlist } from "@/stores";

interface PlaylistCardProps {
  playlist: Playlist;
  canManage?: boolean;
  onPlay: (playlist: Playlist) => void;
  onRename: (playlist: Playlist) => void;
  onToggleFavourite: (playlistId: string) => void;
  onDelete: (playlist: Playlist) => void;
}

export function PlaylistCard({
  playlist,
  canManage = true,
  onPlay,
  onRename,
  onToggleFavourite,
  onDelete,
}: PlaylistCardProps) {
  const books = useLibraryStore((s) => s.books);
  const previewCovers = playlist.bookIds
    .map((id) => books.find((b) => b.id === id)?.coverUrl)
    .filter((url): url is string => Boolean(url))
    .slice(0, 3);

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-border/80 bg-card/90 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-[0_14px_30px_rgba(24,13,34,0.1)]">
      <div className="relative aspect-[3/2] w-full overflow-hidden bg-muted">
        <Link href={`/library/${playlist.id}`} className="block h-full w-full">
          {previewCovers.length > 0 ? (
            <div className="flex h-full w-full items-center justify-center gap-2 bg-gradient-to-br from-primary/14 via-card to-secondary/65 p-3.5 sm:gap-2.5 sm:p-4">
              {previewCovers.map((cover, idx) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={`${playlist.id}-cov-${idx}`}
                  src={cover}
                  alt={`${playlist.name} book ${idx + 1}`}
                  className={cn(
                    "aspect-[2/3] max-h-full rounded-lg border border-black/10 object-cover shadow-md transition-transform duration-300 group-hover:scale-[1.03]",
                    previewCovers.length === 3 ? "w-[31%]" : "h-full max-w-[44%]"
                  )}
                />
              ))}
            </div>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={playlist.coverUrl}
              alt={playlist.name}
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
          )}
        </Link>

        <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap gap-1">
          {playlist.isAdminCurated && (
            <span className="rounded-full bg-black/55 px-2.5 py-0.5 text-[10.5px] font-medium text-white backdrop-blur-xs">
              Curated
            </span>
          )}
          {playlist.accessTier === "PREMIUM" && (
            <span className="rounded-full bg-primary/90 px-2.5 py-0.5 text-[10.5px] font-medium text-primary-foreground backdrop-blur-xs">
              PREMIUM
            </span>
          )}
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={`More options for ${playlist.name}`}
            className="absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-xs transition-colors hover:bg-black/55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <MoreHorizontal className="h-4 w-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44 bg-card">
            {canManage && (
              <DropdownMenuItem onClick={() => onRename(playlist)} className="cursor-pointer">
                <Pencil className="mr-2 h-3.5 w-3.5" />
                <span>Edit</span>
              </DropdownMenuItem>
            )}
            <DropdownMenuItem
              onClick={() => onToggleFavourite(playlist.id)}
              className="cursor-pointer"
            >
              <Heart className="mr-2 h-3.5 w-3.5" />
              <span>{playlist.isFavourite ? "Unfavourite" : "Favourite"}</span>
            </DropdownMenuItem>
            {canManage && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => onDelete(playlist)}
                  className="cursor-pointer text-destructive focus:text-destructive"
                >
                  <Trash2 className="mr-2 h-3.5 w-3.5" />
                  <span>Delete</span>
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="flex items-center justify-between gap-3.5 p-4">
        <Link href={`/library/${playlist.id}`} className="min-w-0 flex-1">
          <h3 className="truncate font-serif text-[18px] font-medium text-foreground group-hover:text-primary sm:text-[19px]">
            {playlist.name}
          </h3>
          <p className="mt-0.5 truncate text-[13px] text-muted-foreground">
            {playlist.bookIds.length} {playlist.bookIds.length === 1 ? "book" : "books"} •{" "}
            {playlist.visibility === "PUBLIC" ? "Public" : "Private"}
            {playlist.accessTier === "PREMIUM" ? " • Premium" : ""}
          </p>
        </Link>

        <button
          type="button"
          onClick={() => onPlay(playlist)}
          aria-label={`Play ${playlist.name}`}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-card text-foreground transition-colors hover:bg-muted"
        >
          <Play className="ml-0.5 h-4 w-4 fill-current" />
        </button>
      </div>
    </article>
  );
}
