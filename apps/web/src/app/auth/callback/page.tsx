import type { Metadata } from "next";
import { Suspense } from "react";
import { OAuthCallbackView } from "@/features/auth";

export const metadata: Metadata = {
  title: "Signing In",
  description: "Completing your Reamora Google authentication.",
};

export default function AuthCallbackPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <OAuthCallbackView />
    </Suspense>
  );
}
