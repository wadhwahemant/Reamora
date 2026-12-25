import type { Metadata } from "next";
import { LandingView } from "@/features/public";

export const metadata: Metadata = {
  title: "Reamora — Listen to more. Remember more.",
  description:
    "AI-powered personal audiobook sanctuary with Bulbul neural voices and a spoiler-shield Story Companion.",
};

export default function RootPage() {
  return <LandingView />;
}
