import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { services, type SaveProgressInput } from "@/services";

export const progressKeys = {
  all: ["progress"] as const,
  recent: () => [...progressKeys.all, "recent"] as const,
  book: (bookId: string) => [...progressKeys.all, "book", bookId] as const,
};

export function useRecentProgress() {
  return useQuery({
    queryKey: progressKeys.recent(),
    queryFn: () => services.progress.listRecentProgress(),
  });
}

export function useBookProgress(bookId: string) {
  return useQuery({
    queryKey: progressKeys.book(bookId),
    queryFn: () => services.progress.getProgressByBookId(bookId),
    enabled: Boolean(bookId),
  });
}

export function useSaveProgress() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SaveProgressInput) => services.progress.saveProgress(input),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: progressKeys.recent() });
      queryClient.invalidateQueries({ queryKey: progressKeys.book(data.bookId) });
    },
  });
}
