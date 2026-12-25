import { mockUserPreferences } from "@/mocks";
import type { UserPreferences } from "@/types";
import type { ISettingsService, UpdatePreferencesInput } from "../interfaces/settings.service";

const delay = (ms = 120) => new Promise((resolve) => setTimeout(resolve, ms));

export class MockSettingsService implements ISettingsService {
  private preferences: UserPreferences = { ...mockUserPreferences };

  async getPreferences(): Promise<UserPreferences> {
    await delay(100);
    return { ...this.preferences };
  }

  async updatePreferences(input: UpdatePreferencesInput): Promise<UserPreferences> {
    await delay(150);
    this.preferences = {
      ...this.preferences,
      ...input,
      updatedAt: new Date().toISOString(),
    };
    return { ...this.preferences };
  }
}
