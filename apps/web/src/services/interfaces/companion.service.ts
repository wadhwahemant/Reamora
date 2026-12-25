import type {
  CompanionConversation,
  CompanionInputType,
  CompanionMessage,
  SuggestedQuestion,
} from "@/types";

export interface SendCompanionMessageInput {
  conversationId: string;
  bookId: string;
  content: string;
  inputType?: CompanionInputType;
  currentChapterNumber?: number;
  spoilerPermission?: boolean;
}

export interface ICompanionService {
  listConversations(bookId: string): Promise<CompanionConversation[]>;
  getMessages(conversationId: string): Promise<CompanionMessage[]>;
  getSuggestedQuestions(bookId: string, chapterId?: string): Promise<SuggestedQuestion[]>;
  sendMessage(input: SendCompanionMessageInput): Promise<{
    userMessage: CompanionMessage;
    assistantMessage: CompanionMessage;
  }>;
  updateSpoilerPermission(
    conversationId: string,
    spoilerPermission: boolean
  ): Promise<CompanionConversation>;
}
