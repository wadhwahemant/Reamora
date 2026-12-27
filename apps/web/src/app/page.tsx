import type { Metadata } from "next";
import { CinematicLandingView } from "@/features/landing";

export const metadata: Metadata = {
  title: "Reamora — Read More. Remember More.",
  description:
    "Your books. Your stories. Your world — brought to life through AI-powered reading, narration, and a spoiler-protected Story Companion.",
};

export default function RootPage() {
  return <CinematicLandingView />;
}
