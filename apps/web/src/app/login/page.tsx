import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginView } from "@/features/auth";

export const metadata: Metadata = {
  title: "Sign In",
  description: "Sign in to your Reamora account.",
};

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <LoginView />
    </Suspense>
  );
}
