import { BadGatewayException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SarvamHttpService } from '../sarvam-http.service.js';
import type {
  SarvamPrismClassifyInput,
  SarvamPrismClassifyResult,
} from '../sarvam.types.js';

interface PrismResponse {
  model?: string;
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
  output_text?: string;
}

@Injectable()
export class SarvamPrismService {
  constructor(
    private readonly sarvamHttp: SarvamHttpService,
    private readonly configService: ConfigService,
  ) {}

  getDefaultModel(): string {
    return this.configService.get<string>('SARVAM_PRISM_MODEL') ?? 'sarvam-prism';
  }

  async classifyOrScore(
    input: SarvamPrismClassifyInput,
  ): Promise<SarvamPrismClassifyResult> {
    const model = input.model ?? this.getDefaultModel();
    const labelInstruction =
      input.labels && input.labels.length > 0
        ? `Candidate labels: ${input.labels.join(', ')}. `
        : '';
    const systemMessage =
      `${input.taskPrompt} ${labelInstruction}` +
      'Respond strictly with a concise JSON object.';

    const startedAt = Date.now();
    try {
      const response = await this.sarvamHttp.postJson<PrismResponse>('/v2/systemone', {
        model,
        temperature: input.temperature ?? 0.1,
        messages: [
          { role: 'system', content: systemMessage },
          { role: 'user', content: input.inputText },
        ],
      });

      const rawOutput = (
        response.choices?.[0]?.message?.content ??
        response.output_text ??
        ''
      ).trim();

      if (!rawOutput) {
        throw new BadGatewayException({
          code: 'PRISM_EMPTY_OUTPUT',
          message: 'Sarvam Prism returned an empty decision payload.',
        });
      }

      const parsedJson = this.tryParseJsonObject(rawOutput);
      const latencyMs = Date.now() - startedAt;

      await this.sarvamHttp.recordAiLog({
        userId: input.userId,
        bookId: input.bookId,
        feature: 'PRISM',
        model: response.model ?? model,
        status: 'SUCCESS',
        inputUnits: input.inputText.length,
        outputUnits: rawOutput.length,
        latencyMs,
      });

      return {
        rawOutput,
        parsedJson,
        model: response.model ?? model,
        latencyMs,
      };
    } catch (error) {
      await this.sarvamHttp.recordAiLog({
        userId: input.userId,
        bookId: input.bookId,
        feature: 'PRISM',
        model,
        status: 'FAILED',
        inputUnits: input.inputText.length,
        latencyMs: Date.now() - startedAt,
        errorMessage: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  private tryParseJsonObject(raw: string): Record<string, unknown> | null {
    const fencedMatch = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const candidate = fencedMatch?.[1]?.trim() ?? raw;
    try {
      const parsed: unknown = JSON.parse(candidate);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
      return null;
    } catch {
      return null;
    }
  }
}
