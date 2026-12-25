import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { services, type UpdatePreferencesInput } from "@/services";

export const settingsKeys = {
  preferences: ["settings", "preferences"] as const,
};

export function useUserPreferences() {
  return useQuery({
    queryKey: settingsKeys.preferences,
    queryFn: () => services.settings.getPreferences(),
  });
}

export function useUpdateUserPreferences() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdatePreferencesInput) => services.settings.updatePreferences(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: settingsKeys.preferences });
    },
  });
}
