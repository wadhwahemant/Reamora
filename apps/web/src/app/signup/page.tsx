import type { Metadata } from "next";
import { Suspense } from "react";
import { SignupView } from "@/features/auth";

export const metadata: Metadata = {
  title: "Create Account",
  description: "Create a private Reamora library and begin listening.",
};

export default function SignupPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <SignupView />
    </Suspense>
  );
}
