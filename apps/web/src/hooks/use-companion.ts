import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { services, type SendCompanionMessageInput } from "@/services";

export const companionKeys = {
  all: ["companion"] as const,
  conversations: (bookId: string) => [...companionKeys.all, "conversations", bookId] as const,
  messages: (conversationId: string) =>
    [...companionKeys.all, "messages", conversationId] as const,
  suggestions: (bookId: string, chapterId?: string) =>
    [...companionKeys.all, "suggestions", bookId, chapterId] as const,
};

export function useConversations(bookId: string) {
  return useQuery({
    queryKey: companionKeys.conversations(bookId),
    queryFn: () => services.companion.listConversations(bookId),
    enabled: Boolean(bookId),
  });
}

export function useConversationMessages(conversationId: string) {
  return useQuery({
    queryKey: companionKeys.messages(conversationId),
    queryFn: () => services.companion.getMessages(conversationId),
    enabled: Boolean(conversationId),
  });
}

export function useSuggestedQuestions(bookId: string, chapterId?: string) {
  return useQuery({
    queryKey: companionKeys.suggestions(bookId, chapterId),
    queryFn: () => services.companion.getSuggestedQuestions(bookId, chapterId),
    enabled: Boolean(bookId),
  });
}

export function useSendCompanionMessage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SendCompanionMessageInput) => services.companion.sendMessage(input),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({
        queryKey: companionKeys.messages(variables.conversationId),
      });
    },
  });
}
