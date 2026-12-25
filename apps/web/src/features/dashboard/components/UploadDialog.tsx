"use client";

import { CheckCircle2, CloudUpload, FileText } from "lucide-react";
import { useState, type ChangeEvent, type DragEvent } from "react";
import { toast } from "sonner";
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
import { Progress } from "@/components/ui/progress";
import { formatFileSize } from "@/lib/formatters";
import type { DashboardBookItem } from "../mocks/dashboard.mock";

interface UploadDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onBookUploaded: (book: DashboardBookItem) => void;
}

type UploadStage = "idle" | "uploading" | "extracting" | "ready";

export function UploadDialog({ open, onOpenChange, onBookUploaded }: UploadDialogProps) {
  const [selectedFile, setSelectedFile] = useState<{ name: string; size: number } | null>(null);
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [stage, setStage] = useState<UploadStage>("idle");
  const [progress, setProgress] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const resetForm = () => {
    setSelectedFile(null);
    setTitle("");
    setAuthor("");
    setStage("idle");
    setProgress(0);
    setIsDragging(false);
  };

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen && stage !== "uploading" && stage !== "extracting") {
      resetForm();
    }
    onOpenChange(nextOpen);
  };

  const acceptFile = (file: File) => {
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      toast.error("Please select a PDF file.");
      return;
    }
    setSelectedFile({ name: file.name, size: file.size });
    if (!title) {
      setTitle(file.name.replace(/\.pdf$/i, "").replace(/[-_]+/g, " "));
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) acceptFile(file);
  };

  const handleDrop = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) acceptFile(file);
  };

  const handleSimulateUpload = () => {
    const fileName = selectedFile?.name ?? "Sample-Literary-Work.pdf";
    const resolvedTitle = title.trim() || fileName.replace(/\.pdf$/i, "");
    const resolvedAuthor = author.trim() || "Independent Author";

    setStage("uploading");
    setProgress(35);

    setTimeout(() => {
      setStage("extracting");
      setProgress(78);
    }, 550);

    setTimeout(() => {
      setStage("ready");
      setProgress(100);
      const created: DashboardBookItem = {
        id: `book-sim-${Date.now()}`,
        title: resolvedTitle,
        author: resolvedAuthor,
        progressPercentage: 0,
        coverUrl: "/images/covers/atomic-habits.svg",
        chapterLabel: "Chapter 1",
      };
      onBookUploaded(created);
      toast.success(`"${resolvedTitle}" added to your library (simulated).`);
      setTimeout(() => {
        resetForm();
        onOpenChange(false);
      }, 650);
    }, 1250);
  };

  const isProcessing = stage === "uploading" || stage === "extracting";

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="border-border bg-card sm:max-w-[460px]">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl font-medium">Upload a Book</DialogTitle>
          <DialogDescription className="text-muted-foreground">
            Select a PDF to simulate ingestion into your Reamora library. No files are sent to a
            server during Stage 1.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-7 text-center transition-colors ${
              isDragging
                ? "border-primary bg-secondary/40"
                : "border-border bg-background/60 hover:bg-background"
            }`}
          >
            <input
              type="file"
              accept=".pdf,application/pdf"
              onChange={handleFileChange}
              disabled={isProcessing}
              className="sr-only"
            />
            {selectedFile ? (
              <>
                <FileText className="h-7 w-7 text-primary" strokeWidth={1.6} />
                <p className="text-sm font-medium text-foreground">{selectedFile.name}</p>
                <p className="text-xs text-muted-foreground">{formatFileSize(selectedFile.size)}</p>
              </>
            ) : (
              <>
                <CloudUpload className="h-7 w-7 text-muted-foreground" strokeWidth={1.6} />
                <p className="text-sm font-medium text-foreground">
                  Drop a PDF here, or click to browse
                </p>
                <p className="text-xs text-muted-foreground">PDF up to 50 MB (simulated)</p>
              </>
            )}
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="upload-book-title" className="text-xs font-medium text-foreground">
                Book title
              </label>
              <Input
                id="upload-book-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. The Odyssey"
                disabled={isProcessing}
                className="bg-background"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="upload-book-author" className="text-xs font-medium text-foreground">
                Author
              </label>
              <Input
                id="upload-book-author"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="e.g. Homer"
                disabled={isProcessing}
                className="bg-background"
              />
            </div>
          </div>

          {stage !== "idle" && (
            <div className="space-y-2 rounded-lg border border-border bg-background/70 p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-foreground">
                  {stage === "uploading" && "Uploading PDF..."}
                  {stage === "extracting" && "Extracting chapters & preparing narration..."}
                  {stage === "ready" && (
                    <span className="inline-flex items-center gap-1.5 text-primary">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Ready in library
                    </span>
                  )}
                </span>
                <span className="tabular-nums text-muted-foreground">{progress}%</span>
              </div>
              <Progress value={progress} className="h-1.5" />
            </div>
          )}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => handleClose(false)}
            disabled={isProcessing}
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleSimulateUpload}
            disabled={isProcessing || stage === "ready"}
          >
            {isProcessing ? "Processing..." : "Simulate Upload"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
