"use client";

import { ArrowRight, CheckCircle2, Lock, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { VoiceModeIcon } from "@/components/shared/VoiceModeIcon";
import { Button } from "@/components/ui/button";
import { VOICE_CONVERSATION_PLANS_FALLBACK } from "@/features/companion/components/VoiceConversationPanel";
import { cn } from "@/lib/utils";
import { services } from "@/services";
import type { VoiceConversationAccessInfo } from "@/services/rest/companion.rest";

interface VoiceModePromoCardProps {
  targetBookId?: string | null;
  targetBookTitle?: string | null;
  onOpenVoiceInPlayer: (bookId: string) => void;
  onUploadBook: () => void;
}

export function VoiceModePromoCard({
  targetBookId,
  targetBookTitle,
  onOpenVoiceInPlayer,
  onUploadBook,
}: VoiceModePromoCardProps) {
  const [accessInfo, setAccessInfo] = useState<VoiceConversationAccessInfo | null>(null);
  const [selectedPlanCode, setSelectedPlanCode] = useState<string>("QUARTERLY_500_INR");

  useEffect(() => {
    let active = true;
    void services.companion
      .getVoiceConversationAccess()
      .then((res) => {
        if (active) setAccessInfo(res);
      })
      .catch(() => {
        // Fallback to static display of the 3 plans on /home
      });
    return () => {
      active = false;
    };
  }, []);

  const plans = accessInfo?.plans?.length ? accessInfo.plans : VOICE_CONVERSATION_PLANS_FALLBACK;
  const hasAccess = Boolean(accessInfo?.hasAccess);
  const selectedPlan = plans.find((p) => p.code === selectedPlanCode) ?? plans[1] ?? plans[0];

  const handlePlanSelect = (code: string, label: string, priceInr: number) => {
    setSelectedPlanCode(code);
    if (!hasAccess) {
      toast.info(`${label} Interactive Voice Pass (₹${priceInr})`, {
        description:
          "Online payment integration is coming soon. Currently unlocked for authorised developer accounts.",
      });
    }
  };

  return (
    <section
      aria-label="Interactive Voice Conversation Mode"
      className="rounded-2xl border border-border bg-card p-5 sm:p-6"
    >
      <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
        {/* Left Info */}
        <div className="max-w-[540px] space-y-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-primary/25 bg-primary text-primary-foreground shadow-sm">
              <VoiceModeIcon size={21} />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-serif text-2xl font-medium text-foreground">
                  Interactive Voice &amp; Reading Mode
                </h2>
                {hasAccess ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2.5 py-0.5 text-[11px] font-medium text-primary">
                    <CheckCircle2 className="h-3 w-3" /> Developer Access
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-medium text-foreground/85">
                    <Lock className="h-3 w-3 text-primary" /> Paid Pass
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                Real-time two-way book conversations with synchronized captions · Sarvam Saaras, 105B
                &amp; Bulbul
              </p>
            </div>
          </div>

          <p className="text-[13px] leading-relaxed text-muted-foreground">
            Speak naturally mid-chapter just like live voice mode: your voice is transcribed live,
            answered by Sarvam 105B within your reading scope, and spoken back with real-time
            text sync.
          </p>
        </div>

        {/* Right Plan Selector & Action */}
        <div className="flex flex-1 flex-col gap-3 lg:max-w-[490px]">
          <div className="grid grid-cols-1 gap-2.5 min-[420px]:grid-cols-3">
            {plans.map((plan) => {
              const selected = plan.code === selectedPlanCode;
              return (
                <button
                  key={plan.code}
                  type="button"
                  onClick={() => handlePlanSelect(plan.code, plan.label, plan.priceInr)}
                  className={cn(
                    "rounded-xl border px-3 py-2.5 text-left transition-all",
                    selected
                      ? "border-primary bg-secondary/75 shadow-sm"
                      : "border-border bg-background hover:border-primary/40"
                  )}
                >
                  <p className="text-[11px] font-medium text-muted-foreground">{plan.label}</p>
                  <p className="mt-0.5 font-serif text-xl font-semibold text-foreground">
                    ₹{plan.priceInr}
                  </p>
                  <p className="mt-0.5 text-[10px] text-primary">
                    {plan.durationMonths === 12
                      ? "Best Value"
                      : plan.durationMonths === 3
                        ? "Popular"
                        : "Starter"}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/80 bg-background/70 px-3.5 py-2.5">
            <span className="text-[11.5px] text-muted-foreground">
              {hasAccess
                ? targetBookId
                  ? `Ready to talk about "${targetBookTitle || "your book"}"`
                  : "Upload a PDF, EPUB, or TXT book to start live voice conversation."
                : `Selected: ${selectedPlan.label} (₹${selectedPlan.priceInr}) · Online checkout coming soon`}
            </span>

            {hasAccess ? (
              targetBookId ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => onOpenVoiceInPlayer(targetBookId)}
                  className="rounded-full bg-primary text-xs text-primary-foreground hover:bg-[var(--reamora-accent-hover)]"
                >
                  <VoiceModeIcon size={15} className="mr-1.5" />
                  <span>Open Live Voice</span>
                  <ArrowRight className="ml-1 h-3.5 w-3.5" />
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  onClick={onUploadBook}
                  className="rounded-full bg-primary text-xs text-primary-foreground hover:bg-[var(--reamora-accent-hover)]"
                >
                  <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                  <span>Upload PDF First</span>
                </Button>
              )
            ) : (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  toast.info(
                    `${selectedPlan.label} Plan — ₹${selectedPlan.priceInr}`,
                    {
                      description:
                        "Online payments (PayPal / UPI) are coming soon. Currently unlocked for authorised developer team accounts.",
                    }
                  )
                }
                className="rounded-full border-primary/40 text-xs text-foreground hover:bg-secondary/60"
              >
                <Lock className="mr-1.5 h-3 w-3 text-primary" />
                <span>Pass Info · ₹{selectedPlan.priceInr}</span>
              </Button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
