import { z } from 'zod';

export const companionBookIdParamSchema = z.uuid({
  message: 'bookId must be a valid UUID.',
});

export const conversationIdParamSchema = z.uuid({
  message: 'conversationId must be a valid UUID.',
});

export const messageIdParamSchema = z.uuid({
  message: 'messageId must be a valid UUID.',
});

export type CompanionContextScope =
  | 'AUTO'
  | 'CURRENT_PASSAGE'
  | 'READ_SUMMARY'
  | 'FULL_BOOK';

export type ReaderHelpAction =
  | 'DEFINE_WORD'
  | 'EXPLAIN_PARAGRAPH'
  | 'SUMMARIZE_CHAPTER';

export const createConversationSchema = z.object({
  title: z.string().trim().min(1).max(255).default('Story Companion'),
  companionMode: z.enum(['SILENT', 'BALANCED', 'TALKATIVE']).optional(),
  spoilerPermission: z.boolean().default(false),
});

export type CreateConversationInput = z.infer<typeof createConversationSchema>;

export const updateConversationSchema = z.object({
  title: z.string().trim().min(1).max(255).optional(),
  companionMode: z.enum(['SILENT', 'BALANCED', 'TALKATIVE']).optional(),
  spoilerPermission: z.boolean().optional(),
});

export type UpdateConversationInput = z.infer<typeof updateConversationSchema>;

export const sendCompanionMessageSchema = z.object({
  content: z.string().trim().min(1, 'Message content cannot be empty.').max(4000),
  inputType: z.enum(['TEXT', 'VOICE']).default('TEXT'),
  responseMode: z.enum(['TEXT', 'VOICE']).default('TEXT'),
  contextScope: z
    .enum(['AUTO', 'CURRENT_PASSAGE', 'READ_SUMMARY', 'FULL_BOOK'])
    .default('AUTO'),
  interactionMode: z.enum(['COMPANION', 'NARRATOR_ASK']).default('COMPANION'),
  chattinessLevel: z.enum(['NONE', 'MEDIUM', 'MORE']).optional(),
  helpAction: z
    .enum(['DEFINE_WORD', 'EXPLAIN_PARAGRAPH', 'SUMMARIZE_CHAPTER'])
    .optional(),
  targetText: z.string().trim().max(2000).optional(),
  narratorId: z.uuid().optional(),
  currentSegmentId: z.uuid().optional(),
  targetLanguage: z.string().trim().min(2).max(16).optional(),
  topK: z.coerce.number().int().min(1).max(12).default(5),
});

export type SendCompanionMessageInput = z.infer<typeof sendCompanionMessageSchema>;

export interface RetrievedPassage {
  textSegmentId: string;
  segmentIndex: number;
  pageNumber: number | null;
  chapterTitle: string | null;
  text: string;
  relevanceScore: number;
  retrievalMode: 'semantic' | 'keyword';
}

export interface CompanionContextCitation {
  textSegmentId: string;
  segmentIndex?: number;
  pageNumber?: number | null;
  snippet?: string;
  relevanceScore: number | null;
}

export interface ConversationResponse {
  id: string;
  bookId: string;
  userId: string;
  title: string;
  companionMode: 'SILENT' | 'BALANCED' | 'TALKATIVE';
  spoilerPermission: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CompanionMessageResponse {
  id: string;
  conversationId: string;
  role: 'USER' | 'ASSISTANT';
  content: string;
  inputType: 'TEXT' | 'VOICE';
  audioStorageKey: string | null;
  audioUrl: string | null;
  audioStreamUrl: string | null;
  modelProvider: string | null;
  modelName: string | null;
  tokenUsage: number | null;
  contexts: CompanionContextCitation[];
  createdAt: string;
}

export interface CompanionReplyResponse {
  conversationId: string;
  userMessage: CompanionMessageResponse;
  assistantMessage: CompanionMessageResponse;
  spoilerShield: {
    active: boolean;
    permittedMaxSegmentIndex: number;
    eligibleSegmentCount?: number;
    currentSegmentOrdinal?: number;
    totalSegments: number;
    restrictedFutureContent: boolean;
    requiresSpoilerUnlock?: boolean;
    effectiveScope?: CompanionContextScope;
    retrievalMode: 'semantic' | 'keyword';
  };
}
