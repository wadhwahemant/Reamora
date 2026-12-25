import type { CompanionMode } from "./user";

export type CompanionMessageRole = "USER" | "ASSISTANT";

export type CompanionInputType = "TEXT" | "VOICE";

export interface CompanionContextReference {
  textSegmentId: string;
  chapterTitle: string;
  pageNumber: number;
  excerpt: string;
  relevanceScore: number;
}

export interface CompanionConversation {
  id: string;
  userId: string;
  bookId: string;
  title: string;
  companionMode: CompanionMode;
  spoilerPermission: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CompanionMessage {
  id: string;
  conversationId: string;
  role: CompanionMessageRole;
  content: string;
  inputType: CompanionInputType;
  contextReferences?: CompanionContextReference[];
  createdAt: string;
}

export interface SuggestedQuestion {
  id: string;
  bookId: string;
  chapterId?: string;
  prompt: string;
  category: "character" | "plot" | "theme" | "vocabulary";
}
