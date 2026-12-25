import type { UserPreferences } from "@/types";

export type UpdatePreferencesInput = Partial<
  Omit<UserPreferences, "id" | "userId" | "updatedAt">
>;

export interface ISettingsService {
  getPreferences(): Promise<UserPreferences>;
  updatePreferences(input: UpdatePreferencesInput): Promise<UserPreferences>;
}
