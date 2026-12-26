import type { Metadata } from "next";
import { ECollectionView } from "@/features/e-collection";

export const metadata: Metadata = {
  title: "E-Collection",
  description: "Browse downloaded PDFs, parse chapters with AI, and open books for reading.",
};

export default function ECollectionPage() {
  return <ECollectionView />;
}

