import type { Metadata } from "next";
import { Suspense } from "react";
import { ReamoraMagicScreen } from "@/components/shared/ReamoraMagicScreen";
import { SignupView } from "@/features/auth";

export const metadata: Metadata = {
  title: "Create Account",
  description: "Create a private Reamora library and begin listening.",
};

export default function SignupPage() {
  return (
    <Suspense
      fallback={
        <ReamoraMagicScreen
          message="Preparing your sanctuary..."
          submessage="Every page holds a world."
        />
      }
    >
      <SignupView />
    </Suspense>
  );
}
