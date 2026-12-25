import type { Metadata } from "next";
import { OnboardingView } from "@/features/onboarding";

export const metadata: Metadata = {
  title: "Welcome to Reamora",
  description: "Personalize your narrators and Story Companion settings.",
};

export default function OnboardingPage() {
  return <OnboardingView />;
}
