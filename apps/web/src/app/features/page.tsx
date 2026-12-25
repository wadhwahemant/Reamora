import type { Metadata } from "next";
import { FeaturesView } from "@/features/public";

export const metadata: Metadata = {
  title: "Features",
  description:
    "Discover Document AI ingestion, cached Bulbul neural voices, pgvector Spoiler Shield, and Mayura translation.",
};

export default function FeaturesPage() {
  return <FeaturesView />;
}
