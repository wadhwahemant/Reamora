export const SARVAM_PROVIDER = 'SARVAM';
export const BULBUL_MAX_CHARS = 2500;
export const EMBEDDING_DIMENSIONS = 768;

export type SarvamChatRole = 'system' | 'user' | 'assistant';

export interface SarvamChatMessage {
  role: SarvamChatRole;
  content: string;
}

export interface SarvamToolCall {
  id?: string;
  type?: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

export interface SarvamLlmCompletionInput {
  messages: SarvamChatMessage[];
  tools?: Array<{
    type: 'function';
    function: {
      name: string;
      description: string;
      parameters: Record<string, unknown>;
    };
  }>;
  toolChoice?: 'auto' | 'none' | { type: 'function'; function: { name: string } };
  temperature?: number;
  maxTokens?: number;
  reasoningEffort?: 'none' | 'low' | 'medium' | 'high';
  model?: string;
  userId?: string;
  bookId?: string;
}

export interface SarvamLlmCompletionResult {
  content: string;
  toolCalls?: SarvamToolCall[];
  model: string;
  promptTokens: number | null;
  completionTokens: number | null;
  totalTokens: number | null;
  latencyMs: number;
}

export interface BulbulSynthesizeInput {
  text: string;
  speaker: string;
  targetLanguageCode?: string;
  pace?: number;
  pitch?: number;
  loudness?: number;
  temperature?: number;
  enablePreprocessing?: boolean;
  speechSampleRate?: number;
  model?: string;
  userId?: string;
  bookId?: string;
}

export interface BulbulSynthesizeResult {
  audioBuffer: Buffer;
  contentType: 'audio/mpeg';
  model: string;
  speaker: string;
  languageCode: string;
  characterCount: number;
  latencyMs: number;
}

export interface SarvamEmbeddingInput {
  text: string;
  title?: string;
  isQuery?: boolean;
  model?: string;
  userId?: string;
  bookId?: string;
}

export interface SarvamEmbeddingResult {
  embedding: number[];
  model: string;
  latencyMs: number;
}

export type SaarasMode = 'transcribe' | 'translate' | 'verbatim' | 'translit' | 'codemix';

export interface SaarasTranscribeInput {
  fileBuffer: Buffer;
  fileName: string;
  mimeType: string;
  mode?: SaarasMode;
  languageCode?: string;
  prompt?: string;
  keyterms?: string[];
  inputAudioCodec?: 'pcm_s16le';
  model?: string;
  userId?: string;
  bookId?: string;
}

export interface SaarasTranscribeResult {
  transcript: string;
  languageCode: string | null;
  languageProbability?: number | null;
  mode: SaarasMode;
  model: string;
  requestId: string | null;
  latencyMs: number;
}

export interface DictateAudioInput {
  fileBuffer: Buffer;
  fileName: string;
  mimeType: string;
  languageCode?: string;
  mode?: string;
  vocabulary?: string[];
  style?: string;
  context?: string;
  model?: string;
  userId?: string;
  bookId?: string;
}

export interface DictateAudioResult {
  transcript: string;
  text: string;
  languageCode: string | null;
  model: string;
  requestId: string | null;
  latencyMs: number;
}

export type MayuraTranslationMode =
  | 'formal'
  | 'modern-colloquial'
  | 'classic-colloquial'
  | 'code-mixed';

export interface SarvamTranslateInput {
  text: string;
  sourceLanguageCode: string;
  targetLanguageCode: string;
  mode?: MayuraTranslationMode;
  speakerGender?: 'Male' | 'Female';
  model?: string;
  userId?: string;
  bookId?: string;
}

export interface SarvamTranslateResult {
  translatedText: string;
  sourceLanguageCode: string;
  targetLanguageCode: string;
  model: string;
  latencyMs: number;
}

export interface SarvamPrismClassifyInput {
  taskPrompt: string;
  inputText: string;
  labels?: string[];
  temperature?: number;
  model?: string;
  userId?: string;
  bookId?: string;
}

export interface SarvamPrismClassifyResult {
  rawOutput: string;
  parsedJson: Record<string, unknown> | null;
  model: string;
  latencyMs: number;
}
