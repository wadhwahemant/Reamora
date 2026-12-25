"use client";

import { ArrowRight, CloudUpload } from "lucide-react";

interface UploadBookButtonProps {
  onClick: () => void;
}

export function UploadBookButton({ onClick }: UploadBookButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group inline-flex items-center gap-2.5 rounded-full bg-primary px-5 py-3 text-[13.5px] font-medium text-primary-foreground transition-colors hover:bg-[var(--reamora-accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      <CloudUpload className="h-4 w-4" strokeWidth={1.8} />
      <span>Upload a Book</span>
      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
    </button>
  );
}
