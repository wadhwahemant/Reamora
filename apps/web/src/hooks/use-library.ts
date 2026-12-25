import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { services, type ListBooksParams, type UploadBookInput } from "@/services";

export const libraryKeys = {
  all: ["library"] as const,
  books: (params?: ListBooksParams) => [...libraryKeys.all, "books", params] as const,
  book: (bookId: string) => [...libraryKeys.all, "book", bookId] as const,
  chapters: (bookId: string) => [...libraryKeys.all, "chapters", bookId] as const,
  segments: (bookId: string, chapterId?: string) =>
    [...libraryKeys.all, "segments", bookId, chapterId] as const,
};

export function useBooks(params?: ListBooksParams) {
  return useQuery({
    queryKey: libraryKeys.books(params),
    queryFn: () => services.library.listBooks(params),
  });
}

export function useBook(bookId: string) {
  return useQuery({
    queryKey: libraryKeys.book(bookId),
    queryFn: () => services.library.getBookById(bookId),
    enabled: Boolean(bookId),
  });
}

export function useBookChapters(bookId: string) {
  return useQuery({
    queryKey: libraryKeys.chapters(bookId),
    queryFn: () => services.library.getBookChapters(bookId),
    enabled: Boolean(bookId),
  });
}

export function useBookSegments(bookId: string, chapterId?: string) {
  return useQuery({
    queryKey: libraryKeys.segments(bookId, chapterId),
    queryFn: () => services.library.getBookSegments(bookId, chapterId),
    enabled: Boolean(bookId),
  });
}

export function useUploadBook() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UploadBookInput) => services.library.uploadBook(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: libraryKeys.all });
    },
  });
}

export function useDeleteBook() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (bookId: string) => services.library.deleteBook(bookId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: libraryKeys.all });
    },
  });
}
