import { beforeEach, describe, expect, it } from "vitest";
import { resolveNarratorUuid } from "@/features/narrators/mocks/narrators.mock";
import { useSettingsStore } from "./settings.store";

describe("useSettingsStore persistence", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("defaults theme to dark and migrates pre-v2 system default to dark", async () => {
    expect(useSettingsStore.getState().theme).toBe("dark");

    window.localStorage.setItem(
      "reamora-settings-v1",
      JSON.stringify({ state: { theme: "system" }, version: 0 })
    );
    await useSettingsStore.persist.rehydrate();
    expect(useSettingsStore.getState().theme).toBe("dark");
  });

  it("persists updated settings into localStorage across store updates and rehydration", async () => {
    const store = useSettingsStore.getState();
    store.setLanguage("hi-IN");
    store.setNarrationSpeed(1.5);
    store.setTheme("dark");
    store.setDefaultNarratorId("narrator-rohan");
    store.setCompanionVoiceId("narrator-meera");

    const raw = window.localStorage.getItem("reamora-settings-v1");
    expect(raw).not.toBeNull();
    const parsed = JSON.parse(raw!) as {
      state: {
        language: string;
        narrationSpeed: number;
        theme: string;
        defaultNarratorId: string;
        companionVoiceId: string;
      };
    };

    expect(parsed.state.language).toBe("hi-IN");
    expect(parsed.state.narrationSpeed).toBe(1.5);
    expect(parsed.state.theme).toBe("dark");
    expect(parsed.state.defaultNarratorId).toBe(resolveNarratorUuid("narrator-rohan"));
    expect(parsed.state.companionVoiceId).toBe(resolveNarratorUuid("narrator-meera"));
    expect(document.documentElement.classList.contains("dark")).toBe(true);

    // Simulate browser page reload: capture persisted snapshot, reset memory, restore storage, rehydrate
    const savedSnapshot = window.localStorage.getItem("reamora-settings-v1")!;
    useSettingsStore.setState({
      language: "en-IN",
      narrationSpeed: 1.0,
      theme: "light",
    });
    window.localStorage.setItem("reamora-settings-v1", savedSnapshot);
    await useSettingsStore.persist.rehydrate();

    const rehydrated = useSettingsStore.getState();
    expect(rehydrated.language).toBe("hi-IN");
    expect(rehydrated.narrationSpeed).toBe(1.5);
    expect(rehydrated.theme).toBe("dark");
  });
});
