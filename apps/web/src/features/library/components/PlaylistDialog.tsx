"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { AccessTier, CollectionVisibility } from "@/types";

export interface PlaylistDialogSubmitPayload {
  title: string;
  description: string;
  visibility: CollectionVisibility;
  accessTier?: AccessTier;
  isAdminCurated?: boolean;
}

interface PlaylistDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: "create" | "edit" | "rename";
  isAdmin?: boolean;
  initialName?: string;
  initialDescription?: string;
  initialVisibility?: CollectionVisibility;
  initialAccessTier?: AccessTier;
  initialIsAdminCurated?: boolean;
  isSubmitting?: boolean;
  onSubmit: (payload: PlaylistDialogSubmitPayload) => void | Promise<void>;
}

export function PlaylistDialog({
  open,
  onOpenChange,
  mode,
  isAdmin = false,
  initialName = "",
  initialDescription = "",
  initialVisibility = "PRIVATE",
  initialAccessTier = "FREE",
  initialIsAdminCurated = false,
  isSubmitting = false,
  onSubmit,
}: PlaylistDialogProps) {
  const [name, setName] = useState(initialName);
  const [description, setDescription] = useState(initialDescription);
  const [visibility, setVisibility] = useState<CollectionVisibility>(initialVisibility);
  const [accessTier, setAccessTier] = useState<AccessTier>(initialAccessTier);
  const [isAdminCurated, setIsAdminCurated] = useState(initialIsAdminCurated);

  const isCreate = mode === "create";

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || isSubmitting) return;
    await onSubmit({
      title: name.trim(),
      description: description.trim(),
      visibility,
      ...(isAdmin ? { accessTier, isAdminCurated } : {}),
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-border bg-card sm:max-w-[440px]">
        <form onSubmit={(e) => void handleSubmit(e)}>
          <DialogHeader>
            <DialogTitle className="font-serif text-2xl font-medium">
              {isCreate ? "New Collection" : "Edit Collection"}
            </DialogTitle>
            <DialogDescription className="text-muted-foreground">
              {isCreate
                ? "Create a persistent collection for your books."
                : "Update your collection details."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-4">
            <div className="space-y-1">
              <label htmlFor="playlist-name" className="text-xs font-medium text-foreground">
                Collection name
              </label>
              <Input
                id="playlist-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Late Night Classics"
                required
                disabled={isSubmitting}
                className="bg-background"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="playlist-description"
                className="text-xs font-medium text-foreground"
              >
                Description
              </label>
              <Input
                id="playlist-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional short note..."
                disabled={isSubmitting}
                className="bg-background"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="playlist-visibility"
                className="text-xs font-medium text-foreground"
              >
                Visibility
              </label>
              <select
                id="playlist-visibility"
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as CollectionVisibility)}
                disabled={isSubmitting}
                className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="PRIVATE">Private (Only you)</option>
                <option value="PUBLIC">Public (Discoverable)</option>
              </select>
            </div>

            {isAdmin && (
              <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-background/60 p-3">
                <div className="space-y-1">
                  <label
                    htmlFor="playlist-access-tier"
                    className="text-xs font-medium text-foreground"
                  >
                    Access tier
                  </label>
                  <select
                    id="playlist-access-tier"
                    value={accessTier}
                    onChange={(e) => setAccessTier(e.target.value as AccessTier)}
                    disabled={isSubmitting}
                    className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="FREE">FREE</option>
                    <option value="PREMIUM">PREMIUM</option>
                  </select>
                </div>

                <label className="flex cursor-pointer items-center gap-2 pt-5 text-xs font-medium text-foreground">
                  <input
                    type="checkbox"
                    checked={isAdminCurated}
                    onChange={(e) => setIsAdminCurated(e.target.checked)}
                    disabled={isSubmitting}
                    className="h-3.5 w-3.5 accent-primary"
                  />
                  <span>Admin curated</span>
                </label>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting || !name.trim()}>
              {isSubmitting ? "Saving..." : isCreate ? "Create Collection" : "Save Changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
