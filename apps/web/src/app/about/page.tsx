import type { Metadata } from "next";
import { AboutView } from "@/features/public";

export const metadata: Metadata = {
  title: "About",
  description:
    "Learn about Reamora's literary philosophy and privacy-first AI audiobook architecture.",
};

export default function AboutPage() {
  return <AboutView />;
}
