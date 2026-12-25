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

interface PlaylistDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: "create" | "rename";
  initialName?: string;
  initialDescription?: string;
  onSubmit: (name: string, description: string) => void;
}

export function PlaylistDialog({
  open,
  onOpenChange,
  mode,
  initialName = "",
  initialDescription = "",
  onSubmit,
}: PlaylistDialogProps) {
  const [name, setName] = useState(initialName);
  const [description, setDescription] = useState(initialDescription);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSubmit(name.trim(), description.trim());
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-border bg-card sm:max-w-[420px]">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle className="font-serif text-2xl font-medium">
              {mode === "create" ? "New Playlist" : "Rename Playlist"}
            </DialogTitle>
            <DialogDescription className="text-muted-foreground">
              {mode === "create"
                ? "Create a curated collection for your books."
                : "Update the name of your playlist."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-4">
            <div className="space-y-1">
              <label htmlFor="playlist-name" className="text-xs font-medium text-foreground">
                Playlist name
              </label>
              <Input
                id="playlist-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Late Night Classics"
                required
                className="bg-background"
              />
            </div>

            {mode === "create" && (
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
                  className="bg-background"
                />
              </div>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">{mode === "create" ? "Create Playlist" : "Save Name"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
