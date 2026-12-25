"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { useState } from "react";
import { Logo } from "@/components/shared/Logo";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ROUTES } from "@/constants";
import { useAuthStore } from "@/stores";

interface MakerProfile {
  name: string;
  role: string;
  githubUrl: string;
  handle: string;
}

const MAKER_CREDITS: readonly MakerProfile[] = [
  {
    name: "Hemant Wadhwa",
    role: "Co-Creator & Developer",
    githubUrl: "https://github.com/wadhwahemant",
    handle: "@wadhwahemant",
  },
  {
    name: "Tathagat Aryan",
    role: "Co-Creator & Developer",
    githubUrl: "https://github.com/Aryan689t",
    handle: "@Aryan689t",
  },
] as const;

type PlaceholderTopicKey =
  | "help"
  | "faqs"
  | "contact"
  | "privacy"
  | "terms"
  | "copyright";

const PLACEHOLDER_INFO: Record<
  PlaceholderTopicKey,
  { title: string; badge: string; summary: string }
> = {
  help: {
    title: "Help & Support",
    badge: "Documentation Preview",
    summary:
      "Need help uploading PDFs, switching Bulbul voices, or using Story Companion? Guided support docs and in-app troubleshooting guides are being prepared for this space.",
  },
  faqs: {
    title: "Frequently Asked Questions",
    badge: "Documentation Preview",
    summary:
      "Reamora preserves your original book wording via Sarvam Document AI, synthesizes natural multi-voice narration via Bulbul, and protects future chapters via our server-enforced Spoiler Shield.",
  },
  contact: {
    title: "Contact Us",
    badge: "Team Directory",
    summary:
      "Questions, feedback, or collaboration notes can be shared directly with the Reamora co-creators on GitHub (@wadhwahemant and @Aryan689t) until our dedicated support portal opens.",
  },
  privacy: {
    title: "Privacy Policy",
    badge: "Policy Placeholder",
    summary:
      "Uploaded books and generated narration audio are stored privately per user in scoped cloud storage, API keys remain strictly server-side, and live Voice Mode turns are never persisted in full chat logs.",
  },
  terms: {
    title: "Terms of Service",
    badge: "Policy Placeholder",
    summary:
      "Reamora is designed for personal reading, study, and accessible listening of documents you are authorised to read. Full legal terms are currently being finalised.",
  },
  copyright: {
    title: "Copyright Policy",
    badge: "Policy Placeholder",
    summary:
      "Reamora respects authors and publishers. Users retain ownership of their personal documents, and private libraries are never shared publicly or surfaced to other accounts.",
  },
};

interface ReamoraFooterProps {
  className?: string;
}

export function ReamoraFooter({ className }: ReamoraFooterProps) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const [activeTopic, setActiveTopic] = useState<PlaceholderTopicKey | null>(null);

  const homeHref = isAuthenticated ? ROUTES.APP_HOME : ROUTES.HOME_PUBLIC;
  const activePlaceholder = activeTopic ? PLACEHOLDER_INFO[activeTopic] : null;

  return (
    <footer
      aria-label="Reamora footer"
      className={`border-t border-zinc-800 bg-[#121215] text-zinc-200 transition-colors ${className ?? ""}`}
    >
      <div className="mx-auto max-w-[1160px] px-5 py-10 sm:px-8 sm:py-12">
        {/* Top Row: Branding + Navigation Columns */}
        <div className="grid grid-cols-1 gap-9 sm:grid-cols-2 lg:grid-cols-[1.45fr_1fr_1fr_1fr]">
          {/* Branding Column */}
          <div className="max-w-[320px] space-y-3">
            <Logo compact href={homeHref} className="text-zinc-100" />
            <p className="font-serif text-[15px] italic text-zinc-300">
              Listen to more. Remember more.
            </p>
            <p className="text-xs leading-relaxed text-zinc-400">
              Your books, reimagined through intelligent narration and AI-powered storytelling.
            </p>
          </div>

          {/* Explore Links (Real routes only) */}
          <nav aria-label="Explore links" className="space-y-3">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-200">
              Explore
            </h3>
            <ul className="space-y-2.5 text-xs text-zinc-400">
              <li>
                <Link
                  href={homeHref}
                  className="transition-colors hover:text-zinc-100"
                >
                  Home
                </Link>
              </li>
              <li>
                <Link
                  href={ROUTES.LIBRARY}
                  className="transition-colors hover:text-zinc-100"
                >
                  My Library
                </Link>
              </li>
              <li>
                <Link
                  href={ROUTES.EXPLORE}
                  className="transition-colors hover:text-zinc-100"
                >
                  Discover
                </Link>
              </li>
              <li>
                <Link
                  href={ROUTES.FEATURES}
                  className="transition-colors hover:text-zinc-100"
                >
                  Story Companion
                </Link>
              </li>
            </ul>
          </nav>

          {/* Resources Links */}
          <nav aria-label="Resource links" className="space-y-3">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-200">
              Resources
            </h3>
            <ul className="space-y-2.5 text-xs text-zinc-400">
              <li>
                <Link
                  href={ROUTES.ABOUT}
                  className="transition-colors hover:text-zinc-100"
                >
                  About Reamora
                </Link>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setActiveTopic("help")}
                  className="text-left transition-colors hover:text-zinc-100"
                >
                  Help &amp; Support
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setActiveTopic("faqs")}
                  className="text-left transition-colors hover:text-zinc-100"
                >
                  FAQs
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setActiveTopic("contact")}
                  className="text-left transition-colors hover:text-zinc-100"
                >
                  Contact Us
                </button>
              </li>
            </ul>
          </nav>

          {/* Legal Links (Accessible informational placeholders until dedicated legal pages launch) */}
          <nav aria-label="Legal links" className="space-y-3">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-200">
              Legal
            </h3>
            <ul className="space-y-2.5 text-xs text-zinc-400">
              <li>
                <button
                  type="button"
                  onClick={() => setActiveTopic("privacy")}
                  className="text-left transition-colors hover:text-zinc-100"
                >
                  Privacy Policy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setActiveTopic("terms")}
                  className="text-left transition-colors hover:text-zinc-100"
                >
                  Terms of Service
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setActiveTopic("copyright")}
                  className="text-left transition-colors hover:text-zinc-100"
                >
                  Copyright Policy
                </button>
              </li>
            </ul>
          </nav>
        </div>

        {/* Dedicated Maker Credits Section */}
        <div className="mt-9 rounded-xl border border-zinc-800 bg-[#19191d] px-4 py-4 sm:px-5">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-200">
                Built with passion by
              </p>
              <p className="text-xs text-zinc-400">
                Crafted independently to bring thoughtful listening back to long-form reading.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {MAKER_CREDITS.map((maker) => (
                <a
                  key={maker.githubUrl}
                  href={maker.githubUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-[#212126] px-3.5 py-2.5 transition-colors hover:border-zinc-500/60 hover:bg-[#27272d]"
                >
                  <div>
                    <p className="font-serif text-[15px] font-medium text-zinc-100 group-hover:text-white">
                      {maker.name}
                    </p>
                    <p className="text-[11px] text-zinc-400">{maker.role}</p>
                  </div>
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-zinc-400 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-zinc-100" />
                </a>
              ))}
            </div>
          </div>
        </div>

        {/* Bottom Copyright Row */}
        <div className="mt-7 flex flex-col items-start justify-between gap-2 border-t border-zinc-800/90 pt-5 text-[11.5px] text-zinc-400 sm:flex-row sm:items-center">
          <p>© 2026 Reamora. All rights reserved.</p>
          <p>Designed and developed with care by Hemant Wadhwa &amp; Tathagat Aryan.</p>
        </div>
      </div>

      {/* Placeholder Dialog for Support & Legal Details */}
      <Dialog
        open={Boolean(activePlaceholder)}
        onOpenChange={(open) => {
          if (!open) setActiveTopic(null);
        }}
      >
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <p className="text-[10.5px] font-medium uppercase tracking-[0.16em] text-primary">
              {activePlaceholder?.badge}
            </p>
            <DialogTitle className="font-serif text-xl font-medium text-foreground">
              {activePlaceholder?.title}
            </DialogTitle>
            <DialogDescription className="pt-1 text-xs leading-relaxed text-muted-foreground">
              {activePlaceholder?.summary}
            </DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>
    </footer>
  );
}
