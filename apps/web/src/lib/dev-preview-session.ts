import { useAuthStore } from "@/stores/auth.store";
import { isDevPreviewEnabled } from "./dev-preview";

/**
 * True only when running locally in development with `NEXT_PUBLIC_DEV_PREVIEW_MODE=true`
 * AND the current session is an unauthenticated Dev Preview session (not a real Supabase user).
 */
export function isDevPreviewSession(): boolean {
  return isDevPreviewEnabled() && useAuthStore.getState().isDevPreview;
}
