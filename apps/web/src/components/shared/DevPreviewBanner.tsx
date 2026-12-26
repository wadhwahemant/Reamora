"use client";

import { isDevPreviewEnabled } from "@/lib/dev-preview";
import { useAuthStore } from "@/stores";

export function DevPreviewBanner() {
  const isDevPreview = useAuthStore((s) => s.isDevPreview);
  const user = useAuthStore((s) => s.user);
  const switchDevPreviewRole = useAuthStore((s) => s.switchDevPreviewRole);

  if (!isDevPreviewEnabled() || !isDevPreview || !user) {
    return null;
  }

  const currentRole = user.role === "ADMIN" ? "ADMIN" : "USER";
  const nextRole = currentRole === "ADMIN" ? "USER" : "ADMIN";

  return (
    <div
      role="status"
      aria-label="Development preview mode indicator"
      className="fixed bottom-3 left-3 z-50 flex items-center gap-2 rounded-full border border-amber-500/40 bg-amber-950/90 px-3 py-1.5 text-[11px] font-medium text-amber-100 shadow-sm backdrop-blur-xs"
    >
      <span className="inline-block h-2 w-2 rounded-full bg-amber-400" aria-hidden="true" />
      <span>DEV PREVIEW · {currentRole}</span>
      <button
        type="button"
        onClick={() => switchDevPreviewRole(nextRole)}
        className="rounded-full border border-amber-400/40 bg-amber-900/80 px-2 py-0.5 text-[10px] font-medium text-amber-50 transition-colors hover:bg-amber-800"
      >
        Switch to {nextRole}
      </button>
    </div>
  );
}
