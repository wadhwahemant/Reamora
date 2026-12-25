import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { services } from "@/services";

export const narratorKeys = {
  all: ["narrators"] as const,
  list: () => [...narratorKeys.all, "list"] as const,
  detail: (id: string) => [...narratorKeys.all, "detail", id] as const,
};

export function useNarrators() {
  return useQuery({
    queryKey: narratorKeys.list(),
    queryFn: () => services.narrators.listNarrators(),
  });
}

export function useToggleFavouriteNarrator() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (narratorId: string) => services.narrators.toggleFavourite(narratorId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: narratorKeys.all });
    },
  });
}
