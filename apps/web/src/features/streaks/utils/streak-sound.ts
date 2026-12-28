/**
 * Optional, disabled-by-default subtle harp/crystal chimes via Web Audio API.
 * Never throws in headless tests or browsers that restrict autoplay audio.
 */
export function playEnchantedChime(
  kind: "goal" | "milestone" | "protect",
  enabled: boolean
): void {
  if (!enabled || typeof window === "undefined") return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    const notes =
      kind === "milestone"
        ? [523.25, 659.25, 783.99, 1046.5]
        : kind === "protect"
          ? [440, 554.37, 659.25]
          : [587.33, 739.99, 880];

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = ctx.currentTime + idx * 0.08;
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.045, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.48);
    });

    setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 900);
  } catch {
    // Ignore audio context restrictions cleanly
  }
}
