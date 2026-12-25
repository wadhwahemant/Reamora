import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { VoiceModePromoCard } from "@/features/dashboard/components/VoiceModePromoCard";
import { services } from "@/services";
import { VoiceConversationPanel } from "./VoiceConversationPanel";

describe("VoiceConversationPanel & Home VoiceModePromoCard", () => {
  const bookId = "22222222-2222-4222-8222-222222222222";
  const plans = [
    {
      code: "MONTHLY_200_INR" as const,
      label: "1 Month",
      priceInr: 200,
      durationMonths: 1,
      billingLabel: "₹200 / 1 month",
    },
    {
      code: "QUARTERLY_500_INR" as const,
      label: "3 Months",
      priceInr: 500,
      durationMonths: 3,
      billingLabel: "₹500 / 3 months",
    },
    {
      code: "ANNUAL_2000_INR" as const,
      label: "1 Year",
      priceInr: 2000,
      durationMonths: 12,
      billingLabel: "₹2,000 / 1 year",
    },
  ];

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("displays INR 200 / 500 / 2000 pricing plans and locks live session for unpaid users", async () => {
    vi.spyOn(services.companion, "getVoiceConversationAccess").mockResolvedValue({
      hasAccess: false,
      accessRole: null,
      planCode: null,
      status: "PAYMENT_REQUIRED",
      expiresAt: null,
      paymentsEnabled: false,
      plans,
      notice: "Paid mode restricted right now.",
    });

    render(
      <VoiceConversationPanel
        open={true}
        onOpenChange={vi.fn()}
        bookId={bookId}
        bookTitle="Field Notes"
      />
    );

    await waitFor(() => {
      expect(screen.getByText("₹200")).toBeInTheDocument();
    });
    expect(screen.getByText("₹500")).toBeInTheDocument();
    expect(screen.getByText("₹2000")).toBeInTheDocument();
    expect(screen.getByText(/Paid Mode/i)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Start Live Voice Conversation/i })
    ).not.toBeInTheDocument();
  });

  it("hides saved opening summary in UI and pauses auto-scroll on user mouse wheel interruption", async () => {
    vi.spyOn(services.companion, "getVoiceConversationAccess").mockResolvedValue({
      hasAccess: true,
      accessRole: "DEVELOPER",
      planCode: "DEV_TEAM",
      status: "ACTIVE",
      expiresAt: null,
      paymentsEnabled: false,
      plans,
      notice: "Developer access active.",
    });

    const startSpy = vi
      .spyOn(services.companion, "startVoiceConversationSession")
      .mockResolvedValue({
        sessionId: "77777777-7777-4777-8777-777777777777",
        bookId,
        bookTitle: "Field Notes",
        openingSummary: "Hidden backend summary anchor for Chapter 1.",
        languageCode: "en-IN",
        spoilerPermission: false,
        turnCount: 0,
        createdAt: new Date().toISOString(),
      });

    render(
      <VoiceConversationPanel
        open={true}
        onOpenChange={vi.fn()}
        bookId={bookId}
        bookTitle="Field Notes"
      />
    );

    const startBtn = await screen.findByRole("button", {
      name: /Start Live Voice Conversation/i,
    });
    fireEvent.click(startBtn);

    await waitFor(() => {
      expect(startSpy).toHaveBeenCalledWith(
        expect.objectContaining({ bookId, spoilerPermission: false })
      );
    });

    const viewport = await screen.findByTestId("voice-transcript-scroll");
    expect(
      screen.queryByText(/Hidden backend summary anchor for Chapter 1\./i)
    ).not.toBeInTheDocument();

    // User interrupts auto-scroll with mouse wheel upward
    fireEvent.wheel(viewport, { deltaY: -120 });
    expect(
      await screen.findByRole("button", { name: /Follow live voice/i })
    ).toBeInTheDocument();
  });

  it("shows interactive Voice Mode pricing tiers on HomeDashboard promo card and opens player voice mode", async () => {
    vi.spyOn(services.companion, "getVoiceConversationAccess").mockResolvedValue({
      hasAccess: true,
      accessRole: "DEVELOPER",
      planCode: "DEV_TEAM",
      status: "ACTIVE",
      expiresAt: null,
      paymentsEnabled: false,
      plans,
      notice: "Developer access active.",
    });
    const onOpenVoiceInPlayer = vi.fn();

    render(
      <VoiceModePromoCard
        targetBookId={bookId}
        targetBookTitle="Field Notes"
        onOpenVoiceInPlayer={onOpenVoiceInPlayer}
        onUploadBook={vi.fn()}
      />
    );

    expect(await screen.findByText("₹200")).toBeInTheDocument();
    expect(screen.getByText("₹500")).toBeInTheDocument();
    expect(screen.getByText("₹2000")).toBeInTheDocument();

    const openBtn = await screen.findByRole("button", { name: /Open Live Voice/i });
    fireEvent.click(openBtn);
    expect(onOpenVoiceInPlayer).toHaveBeenCalledWith(bookId);
  });
});
