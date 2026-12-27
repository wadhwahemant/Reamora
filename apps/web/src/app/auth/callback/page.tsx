import type { Metadata } from "next";
import { Suspense } from "react";
import { ReamoraMagicScreen } from "@/components/shared/ReamoraMagicScreen";
import { OAuthCallbackView } from "@/features/auth";

export const metadata: Metadata = {
  title: "Signing In",
  description: "Completing your Reamora Google authentication.",
};

export default function AuthCallbackPage() {
  return (
    <Suspense
      fallback={
        <ReamoraMagicScreen
          message="Completing your sign-in..."
          submessage="Synchronizing your private library and theme."
        />
      }
    >
      <OAuthCallbackView />
    </Suspense>
  );
}
