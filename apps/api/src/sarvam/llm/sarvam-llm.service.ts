import { BadGatewayException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SarvamHttpService } from '../sarvam-http.service.js';
import type {
  SarvamLlmCompletionInput,
  SarvamLlmCompletionResult,
  SarvamToolCall,
} from '../sarvam.types.js';

interface ChatCompletionsResponse {
  model?: string;
  choices?: Array<{
    message?: {
      role?: string;
      content?: string | null;
      reasoning_content?: string | null;
      tool_calls?: SarvamToolCall[];
    };
    delta?: {
      content?: string | null;
      reasoning_content?: string | null;
    };
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
}

export interface StreamCompletionHandle {
  model: string;
  stream: AsyncIterable<string>;
}

@Injectable()
export class SarvamLlmService {
  constructor(
    private readonly sarvamHttp: SarvamHttpService,
    private readonly configService: ConfigService,
  ) {}

  getDefaultModel(): string {
    return this.configService.get<string>('SARVAM_LLM_MODEL') ?? 'sarvam-105b';
  }

  private buildReasoningOptions(
    model: string,
    effort?: SarvamLlmCompletionInput['reasoningEffort'],
  ): Record<string, unknown> {
    if (effort) {
      return { reasoning_effort: effort };
    }
    // Disable hidden chain-of-thought on sarvam-105b by default so max_tokens is never
    // exhausted inside reasoning_content before final answer tokens are emitted.
    if (model.startsWith('sarvam-105b')) {
      return { reasoning_effort: 'none' };
    }
    return {};
  }

  async generateCompletion(
    input: SarvamLlmCompletionInput,
  ): Promise<SarvamLlmCompletionResult> {
    const model = input.model ?? this.getDefaultModel();
    const startedAt = Date.now();

    try {
      const response = await this.sarvamHttp.postJson<ChatCompletionsResponse>(
        '/v2/chat/completions',
        {
          model,
          messages: input.messages,
          ...(input.tools && input.tools.length > 0 ? { tools: input.tools } : {}),
          ...(input.toolChoice ? { tool_choice: input.toolChoice } : {}),
          temperature: input.temperature ?? 0.5,
          ...this.buildReasoningOptions(model, input.reasoningEffort),
          ...(input.maxTokens ? { max_tokens: input.maxTokens } : {}),
          stream: false,
        },
      );

      const message = response.choices?.[0]?.message;
      const content = message?.content?.trim() ?? '';
      const toolCalls = Array.isArray(message?.tool_calls) ? message.tool_calls : undefined;
      if (!content && (!toolCalls || toolCalls.length === 0)) {
        throw new BadGatewayException({
          code: 'SARVAM_EMPTY_COMPLETION',
          message: 'Sarvam LLM returned an empty completion.',
        });
      }

      const latencyMs = Date.now() - startedAt;
      await this.sarvamHttp.recordAiLog({
        userId: input.userId,
        bookId: input.bookId,
        feature: 'COMPANION_CHAT',
        model: response.model ?? model,
        status: 'SUCCESS',
        inputUnits: response.usage?.prompt_tokens ?? undefined,
        outputUnits: response.usage?.completion_tokens ?? undefined,
        latencyMs,
        metadata: {
          totalTokens: response.usage?.total_tokens ?? null,
        },
      });

      return {
        content,
        ...(toolCalls && toolCalls.length > 0 ? { toolCalls } : {}),
        model: response.model ?? model,
        promptTokens: response.usage?.prompt_tokens ?? null,
        completionTokens: response.usage?.completion_tokens ?? null,
        totalTokens: response.usage?.total_tokens ?? null,
        latencyMs,
      };
    } catch (error) {
      await this.sarvamHttp.recordAiLog({
        userId: input.userId,
        bookId: input.bookId,
        feature: 'COMPANION_CHAT',
        model,
        status: 'FAILED',
        latencyMs: Date.now() - startedAt,
        errorMessage: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  async streamCompletion(input: SarvamLlmCompletionInput): Promise<StreamCompletionHandle> {
    const model = input.model ?? this.getDefaultModel();
    const response = await this.sarvamHttp.postJsonStream('/v2/chat/completions', {
      model,
      messages: input.messages,
      temperature: input.temperature ?? 0.5,
      ...this.buildReasoningOptions(model, input.reasoningEffort),
      ...(input.maxTokens ? { max_tokens: input.maxTokens } : {}),
      stream: true,
    });

    const streamBody = response.body;
    if (!streamBody) {
      throw new BadGatewayException({
        code: 'SARVAM_STREAM_UNAVAILABLE',
        message: 'Sarvam LLM did not return a readable stream.',
      });
    }

    async function* iterateTokens(
      readable: NonNullable<typeof streamBody>,
    ): AsyncGenerator<string> {
      const reader = readable.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      const extractDeltaFromLine = (rawLine: string): { delta?: string; done?: boolean } => {
        const line = rawLine.trim();
        if (!line || !line.startsWith('data:')) {
          return {};
        }
        const data = line.slice(5).trim();
        if (data === '[DONE]') {
          return { done: true };
        }
        try {
          const parsed = JSON.parse(data) as ChatCompletionsResponse;
          const delta =
            parsed.choices?.[0]?.delta?.content ?? parsed.choices?.[0]?.message?.content;
          if (typeof delta === 'string' && delta.length > 0) {
            return { delta };
          }
        } catch {
          // Ignore malformed heartbeat/comment chunks from upstream SSE
        }
        return {};
      };

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) {
            buffer += decoder.decode();
            if (buffer.trim()) {
              const tail = extractDeltaFromLine(buffer);
              if (tail.delta) {
                yield tail.delta;
              }
            }
            break;
          }

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() ?? '';

          for (const rawLine of lines) {
            const parsed = extractDeltaFromLine(rawLine);
            if (parsed.done) {
              return;
            }
            if (parsed.delta) {
              yield parsed.delta;
            }
          }
        }
      } finally {
        reader.releaseLock();
      }
    }

    return {
      model,
      stream: iterateTokens(streamBody),
    };
  }
}
