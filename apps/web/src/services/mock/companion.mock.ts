import { AppError } from "@/lib/errors";
import { mockConversations, mockMessages, mockSuggestedQuestions } from "@/mocks";
import type { CompanionConversation, CompanionMessage, SuggestedQuestion } from "@/types";
import type {
  ICompanionService,
  SendCompanionMessageInput,
} from "../interfaces/companion.service";

const delay = (ms = 350) => new Promise((resolve) => setTimeout(resolve, ms));

export class MockCompanionService implements ICompanionService {
  private conversations: CompanionConversation[] = [...mockConversations];
  private messages: CompanionMessage[] = [...mockMessages];

  async listConversations(bookId: string): Promise<CompanionConversation[]> {
    await delay(150);
    return this.conversations.filter((c) => c.bookId === bookId);
  }

  async getMessages(conversationId: string): Promise<CompanionMessage[]> {
    await delay(150);
    return this.messages
      .filter((m) => m.conversationId === conversationId)
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  }

  async getSuggestedQuestions(bookId: string, chapterId?: string): Promise<SuggestedQuestion[]> {
    await delay(120);
    return mockSuggestedQuestions.filter(
      (q) => q.bookId === bookId && (!chapterId || !q.chapterId || q.chapterId === chapterId)
    );
  }

  async sendMessage(input: SendCompanionMessageInput): Promise<{
    userMessage: CompanionMessage;
    assistantMessage: CompanionMessage;
  }> {
    await delay(450);
    const now = new Date();
    const userMessage: CompanionMessage = {
      id: `msg-${now.getTime()}-u`,
      conversationId: input.conversationId,
      role: "USER",
      content: input.content,
      inputType: input.inputType ?? "TEXT",
      createdAt: now.toISOString(),
    };

    const spoilerNotice = input.spoilerPermission
      ? "Spoiler protection is off, so later chapters may be referenced."
      : `Answering safely within your current reading position${
          input.currentChapterNumber ? ` (Chapter ${input.currentChapterNumber})` : ""
        }.`;

    const assistantMessage: CompanionMessage = {
      id: `msg-${now.getTime() + 1}-a`,
      conversationId: input.conversationId,
      role: "ASSISTANT",
      content: `[Mock Story Companion] ${spoilerNotice} Regarding "${input.content}": this simulated response reflects the themes and details available in the mock book context.`,
      inputType: "TEXT",
      createdAt: new Date(now.getTime() + 50).toISOString(),
    };

    this.messages.push(userMessage, assistantMessage);
    return { userMessage, assistantMessage };
  }

  async updateSpoilerPermission(
    conversationId: string,
    spoilerPermission: boolean
  ): Promise<CompanionConversation> {
    await delay(120);
    const index = this.conversations.findIndex((c) => c.id === conversationId);
    if (index === -1) {
      throw new AppError("Conversation not found.", "NOT_FOUND", 404);
    }
    this.conversations[index] = {
      ...this.conversations[index],
      spoilerPermission,
      updatedAt: new Date().toISOString(),
    };
    return { ...this.conversations[index] };
  }
}
