import { apiFetch, apiStreamRequest } from "@/lib/api/client";
import { getNarratorProfileById, resolveNarratorUuid } from "@/features/narrators/mocks/narrators.mock";
import type {
  CompanionConversation,
  CompanionMessage,
  SuggestedQuestion,
} from "@/types";
import type {
  ICompanionService,
  SendCompanionMessageInput,
} from "../interfaces/companion.service";

interface ApiConversationResponse {
  id: string;
  bookId: string;
  userId: string;
  title: string;
  companionMode: "SILENT" | "BALANCED" | "TALKATIVE";
  spoilerPermission: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ApiCompanionContextCitation {
  textSegmentId: string;
  segmentIndex?: number;
  pageNumber?: number | null;
  snippet?: string;
  relevanceScore: number | null;
}

export interface ApiCompanionMessageResponse {
  id: string;
  conversationId: string;
  role: "USER" | "ASSISTANT";
  content: string;
  inputType: "TEXT" | "VOICE";
  audioStorageKey: string | null;
  audioUrl: string | null;
  audioStreamUrl: string | null;
  modelProvider: string | null;
  modelName: string | null;
  tokenUsage: number | null;
  contexts: ApiCompanionContextCitation[];
  createdAt: string;
}

export type CompanionContextScope =
  | "AUTO"
  | "CURRENT_PASSAGE"
  | "READ_SUMMARY"
  | "FULL_BOOK";

export interface VoicePlanOption {
  code: "MONTHLY_200_INR" | "QUARTERLY_500_INR" | "ANNUAL_2000_INR";
  label: string;
  priceInr: number;
  durationMonths: number;
  billingLabel: string;
}

export interface VoiceConversationAccessInfo {
  hasAccess: boolean;
  accessRole: string | null;
  planCode: string | null;
  status: string;
  expiresAt: string | null;
  paymentsEnabled: false;
  plans: VoicePlanOption[];
  notice: string;
}

export interface VoiceConversationSessionStart {
  sessionId: string;
  bookId: string;
  bookTitle: string;
  openingSummary: string;
  languageCode: string | null;
  spoilerPermission: boolean;
  turnCount: number;
  createdAt: string;
}

export interface VoiceConversationTurnOutput {
  sessionId: string;
  turnCount: number;
  transcript: string;
  language_code: string | null;
  replyText: string;
  shouldStopSpeaking?: boolean;
  narratorId: string;
  narratorName: string;
  audioBase64: string;
  contentType: "audio/mpeg";
  spoilerShield: ApiSpoilerShieldInfo;
}

export interface ApiSpoilerShieldInfo {
  active: boolean;
  permittedMaxSegmentIndex: number;
  eligibleSegmentCount?: number;
  currentSegmentOrdinal?: number;
  totalSegments: number;
  restrictedFutureContent: boolean;
  requiresSpoilerUnlock?: boolean;
  effectiveScope?: CompanionContextScope;
  retrievalMode: "semantic" | "keyword";
}

function mapMessage(msg: ApiCompanionMessageResponse): CompanionMessage & {
  audioUrl?: string | null;
  audioStreamUrl?: string | null;
} {
  return {
    id: msg.id,
    conversationId: msg.conversationId,
    role: msg.role,
    content: msg.content,
    inputType: msg.inputType,
    audioUrl: msg.audioUrl,
    audioStreamUrl: msg.audioStreamUrl,
    contextReferences: msg.contexts.map((ctx) => ({
      textSegmentId: ctx.textSegmentId,
      chapterTitle:
        typeof ctx.segmentIndex === "number" ? `Segment ${ctx.segmentIndex + 1}` : "Passage",
      pageNumber: ctx.pageNumber ?? 1,
      excerpt: ctx.snippet ?? "",
      relevanceScore: ctx.relevanceScore ?? 0,
    })),
    createdAt: msg.createdAt,
  };
}

export class CompanionRestService implements ICompanionService {
  async listConversations(bookId: string): Promise<CompanionConversation[]> {
    return apiFetch<ApiConversationResponse[]>(
      `/books/${encodeURIComponent(bookId)}/conversations`
    );
  }

  async createConversation(
    bookId: string,
    input: { title?: string; spoilerPermission?: boolean } = {}
  ): Promise<CompanionConversation> {
    return apiFetch<ApiConversationResponse>(
      `/books/${encodeURIComponent(bookId)}/conversations`,
      {
        method: "POST",
        body: {
          title: input.title ?? "Story Companion",
          spoilerPermission: input.spoilerPermission ?? false,
        },
      }
    );
  }

  async deleteConversation(conversationId: string): Promise<void> {
    await apiFetch(`/conversations/${encodeURIComponent(conversationId)}`, {
      method: "DELETE",
    });
  }

  async getMessages(conversationId: string): Promise<
    Array<CompanionMessage & { audioUrl?: string | null; audioStreamUrl?: string | null }>
  > {
    const rows = await apiFetch<ApiCompanionMessageResponse[]>(
      `/conversations/${encodeURIComponent(conversationId)}/messages`
    );
    return rows.map(mapMessage);
  }

  async getSuggestedQuestions(bookId: string, chapterId?: string): Promise<SuggestedQuestion[]> {
    return [
      { id: `${bookId}-q1`, bookId, chapterId, prompt: "Explain this paragraph", category: "theme" },
      { id: `${bookId}-q2`, bookId, chapterId, prompt: "Summarize what I've read so far", category: "plot" },
      { id: `${bookId}-q3`, bookId, chapterId, prompt: "Who are the main characters?", category: "character" },
      { id: `${bookId}-q4`, bookId, chapterId, prompt: "What themes are emerging?", category: "theme" },
    ];
  }

  async sendMessage(
    input: SendCompanionMessageInput & {
      responseMode?: "TEXT" | "VOICE";
      contextScope?: CompanionContextScope;
      narratorId?: string;
      currentSegmentId?: string;
    }
  ): Promise<{
    userMessage: CompanionMessage;
    assistantMessage: CompanionMessage & { audioUrl?: string | null };
  }> {
    const res = await apiFetch<{
      conversationId: string;
      userMessage: ApiCompanionMessageResponse;
      assistantMessage: ApiCompanionMessageResponse;
    }>(`/conversations/${encodeURIComponent(input.conversationId)}/messages`, {
      method: "POST",
      body: {
        content: input.content,
        inputType: input.inputType ?? "TEXT",
        responseMode: input.responseMode ?? "TEXT",
        ...(input.contextScope ? { contextScope: input.contextScope } : {}),
        ...(input.narratorId ? { narratorId: resolveNarratorUuid(input.narratorId) } : {}),
        ...(input.currentSegmentId ? { currentSegmentId: input.currentSegmentId } : {}),
      },
    });

    return {
      userMessage: mapMessage(res.userMessage),
      assistantMessage: mapMessage(res.assistantMessage),
    };
  }

  async streamMessage(params: {
    conversationId: string;
    content: string;
    inputType?: "TEXT" | "VOICE";
    responseMode?: "TEXT" | "VOICE";
    contextScope?: CompanionContextScope;
    narratorId?: string;
    currentSegmentId?: string;
    signal?: AbortSignal;
    onMeta?: (meta: { spoilerShield: ApiSpoilerShieldInfo }) => void;
    onToken: (delta: string) => void;
  }): Promise<{
    userMessage: CompanionMessage & { audioUrl?: string | null };
    assistantMessage: CompanionMessage & { audioUrl?: string | null };
  }> {
    const response = await apiStreamRequest(
      `/conversations/${encodeURIComponent(params.conversationId)}/messages/stream`,
      {
        content: params.content,
        inputType: params.inputType ?? "TEXT",
        responseMode: params.responseMode ?? "TEXT",
        ...(params.contextScope ? { contextScope: params.contextScope } : {}),
        ...(params.narratorId ? { narratorId: resolveNarratorUuid(params.narratorId) } : {}),
        ...(params.currentSegmentId ? { currentSegmentId: params.currentSegmentId } : {}),
      },
      params.signal
    );

    if (!response.body) {
      throw new Error("Empty response stream from Story Companion.");
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let currentEvent = "message";
    let finalPayload: {
      userMessage: ApiCompanionMessageResponse;
      assistantMessage: ApiCompanionMessageResponse;
    } | null = null;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? "";

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) {
          currentEvent = "message";
          continue;
        }
        if (line.startsWith("event:")) {
          currentEvent = line.slice(6).trim();
          continue;
        }
        if (!line.startsWith("data:")) {
          continue;
        }
        const dataStr = line.slice(5).trim();
        const parsed = JSON.parse(dataStr) as Record<string, unknown>;

        if (currentEvent === "meta" && parsed.spoilerShield) {
          params.onMeta?.({
            spoilerShield: parsed.spoilerShield as ApiSpoilerShieldInfo,
          });
        } else if (currentEvent === "token" && typeof parsed.delta === "string") {
          params.onToken(parsed.delta);
        } else if (currentEvent === "done") {
          finalPayload = parsed as unknown as {
            userMessage: ApiCompanionMessageResponse;
            assistantMessage: ApiCompanionMessageResponse;
          };
        } else if (currentEvent === "error") {
          throw new Error(
            (typeof parsed.message === "string" && parsed.message) ||
              "Story Companion stream failed."
          );
        }
      }
    }

    if (!finalPayload) {
      throw new Error("Story Companion stream ended unexpectedly.");
    }

    return {
      userMessage: mapMessage(finalPayload.userMessage),
      assistantMessage: mapMessage(finalPayload.assistantMessage),
    };
  }

  async updateSpoilerPermission(
    conversationId: string,
    spoilerPermission: boolean
  ): Promise<CompanionConversation> {
    return apiFetch<ApiConversationResponse>(
      `/conversations/${encodeURIComponent(conversationId)}`,
      {
        method: "PATCH",
        body: { spoilerPermission },
      }
    );
  }

  /**
   * Checks paid / authorised developer-team access for Interactive Voice Conversation Mode.
   */
  async getVoiceConversationAccess(): Promise<VoiceConversationAccessInfo> {
    return apiFetch<VoiceConversationAccessInfo>("/speech/conversation/access");
  }

  /**
   * Starts a live voice conversation session, storing only an opening summary in Postgres.
   */
  async startVoiceConversationSession(params: {
    bookId: string;
    currentSegmentId?: string;
    spoilerPermission?: boolean;
    languageCode?: string;
  }): Promise<VoiceConversationSessionStart> {
    return apiFetch<VoiceConversationSessionStart>("/speech/conversation/start", {
      method: "POST",
      body: params,
    });
  }

  /**
   * Sends a live spoken turn (Saaras STT -> Sarvam 105B -> Bulbul TTS) without saving full chat transcripts.
   */
  async sendVoiceConversationTurn(params: {
    audioBlob: Blob;
    fileName?: string;
    sessionId: string;
    bookId: string;
    currentSegmentId?: string;
    narratorId?: string;
    spoilerPermission?: boolean;
    contextScope?: CompanionContextScope;
    recentTurns?: Array<{ role: "user" | "assistant"; text: string }>;
  }): Promise<VoiceConversationTurnOutput> {
    const formData = new FormData();
    formData.append("file", params.audioBlob, params.fileName ?? "voice-turn.webm");
    formData.append("sessionId", params.sessionId);
    formData.append("bookId", params.bookId);
    formData.append("contextScope", params.contextScope ?? "AUTO");
    if (params.currentSegmentId) {
      formData.append("currentSegmentId", params.currentSegmentId);
    }
    if (params.narratorId) {
      formData.append("narratorId", resolveNarratorUuid(params.narratorId));
    }
    if (params.spoilerPermission !== undefined) {
      formData.append("spoilerPermission", String(params.spoilerPermission));
    }
    if (params.recentTurns && params.recentTurns.length > 0) {
      formData.append("recentTurns", JSON.stringify(params.recentTurns.slice(-4)));
    }

    return apiFetch<VoiceConversationTurnOutput>("/speech/conversation/turn", {
      method: "POST",
      body: formData,
    });
  }

  /**
   * Generates Bulbul TTS audio using the user's selected `companionVoiceId`.
   */
  async speakWithCompanionVoice(
    companionVoiceId: string,
    text: string
  ): Promise<{ audioUrl: string; narratorName: string }> {
    const profile = getNarratorProfileById(companionVoiceId);
    const trimmed = text.trim().slice(0, 595);
    const res = await apiFetch<{ audioUrl: string }>(
      `/narrators/${encodeURIComponent(profile.dbId)}/preview`,
      {
        method: "POST",
        body: {
          text: trimmed,
          languageCode: profile.languageCode,
        },
      }
    );

    return {
      audioUrl: res.audioUrl,
      narratorName: profile.name,
    };
  }
}
