import type { Metadata } from "next";
import { Suspense } from "react";
import { ReamoraMagicScreen } from "@/components/shared/ReamoraMagicScreen";
import { LoginView } from "@/features/auth";

export const metadata: Metadata = {
  title: "Sign In",
  description: "Sign in to your Reamora account.",
};

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <ReamoraMagicScreen
          message="Opening your reading door..."
          submessage="Every page holds a world."
        />
      }
    >
      <LoginView />
    </Suspense>
  );
}
