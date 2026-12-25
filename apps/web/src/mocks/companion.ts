import type {
  CompanionConversation,
  CompanionMessage,
  SuggestedQuestion,
} from "@/types";

export const mockConversations: CompanionConversation[] = [
  {
    id: "conv-1",
    userId: "user-1",
    bookId: "book-1",
    title: "About the uncatalogued charts",
    companionMode: "BALANCED",
    spoilerPermission: false,
    createdAt: "2026-12-24T21:05:00.000Z",
    updatedAt: "2026-12-24T21:12:00.000Z",
  },
];

export const mockMessages: CompanionMessage[] = [
  {
    id: "msg-1",
    conversationId: "conv-1",
    role: "USER",
    content: "Why are the notes on the maps written as times of day?",
    inputType: "TEXT",
    createdAt: "2026-12-24T21:06:00.000Z",
  },
  {
    id: "msg-2",
    conversationId: "conv-1",
    role: "ASSISTANT",
    content:
      "Based on Chapters 1 and 2, the pencilled times suggest the mapmaker was recording moments tied to specific places rather than navigational coordinates—almost like an index of memories anchored to the harbour.",
    inputType: "TEXT",
    contextReferences: [
      {
        textSegmentId: "seg-1-3",
        chapterTitle: "Chapter 1: The Salt-Stained Drawer",
        pageNumber: 2,
        excerpt:
          "Along the margins, someone had pencilled times of day instead of compass bearings: six minutes past dusk, before the ferry bell.",
        relevanceScore: 0.94,
      },
    ],
    createdAt: "2026-12-24T21:06:04.000Z",
  },
];

export const mockSuggestedQuestions: SuggestedQuestion[] = [
  {
    id: "sq-1",
    bookId: "book-1",
    chapterId: "ch-1-2",
    prompt: "What makes the inland streets on Julian's map unusual?",
    category: "plot",
  },
  {
    id: "sq-2",
    bookId: "book-1",
    chapterId: "ch-1-1",
    prompt: "What do we know about Julian's role at the archive so far?",
    category: "character",
  },
  {
    id: "sq-3",
    bookId: "book-2",
    chapterId: "ch-2-1",
    prompt: "How does the author define a calm software system?",
    category: "theme",
  },
];
