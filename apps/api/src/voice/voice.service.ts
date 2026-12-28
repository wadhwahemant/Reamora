import {
  BadGatewayException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import { buildReadableBookWhere } from '../books/book-access.util.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { DictateService } from '../sarvam/dictate/dictate.service.js';
import { SarvamLlmService } from '../sarvam/llm/sarvam-llm.service.js';
import { SaarasService } from '../sarvam/saaras/saaras.service.js';
import type {
  DictateAudioResult,
  SaarasTranscribeResult,
} from '../sarvam/sarvam.types.js';
import { SpeechRateLimiterService } from './speech-rate-limiter.service.js';
import {
  type DictateBodyInput,
  type InterpretCommandBodyInput,
  type InterpretCommandResponse,
  MAX_AUDIO_UPLOAD_BYTES,
  type TranscribeBodyInput,
  type UploadedAudioFile,
  type VoiceCommandClassification,
  validateUploadedAudioFile,
} from './voice.schemas.js';

const ALLOWED_PLAYER_ACTIONS = new Set([
  'play',
  'pause',
  'resume',
  'next_page',
  'previous_page',
  'seek_segment',
  'adjust_volume',
  'set_volume',
  'adjust_speed',
  'set_speed',
  'change_narrator',
  'enter_fullscreen',
  'exit_fullscreen',
  'go_to_dashboard',
]);

const ALLOWED_NAVIGATION_ACTIONS = new Set([
  'go_to_page',
  'jump_to_line',
  'jump_to_paragraph',
  'jump_to_chapter',
  'find_passage',
]);

const ALLOWED_APPEARANCE_ACTIONS = new Set([
  'change_font',
  'change_font_size',
  'change_theme',
  'change_highlight_color',
  'adjust_line_height',
  'open_appearance_studio',
]);

const ALLOWED_SETTING_HISTORY_ACTIONS = new Set([
  'undo_setting',
  'reset_setting',
  'restore_preference',
]);

const SETTING_HISTORY_TARGETS = [
  'latest',
  'all',
  'background',
  'highlight',
  'fontFamily',
  'fontSize',
  'lineHeight',
  'pageWarmth',
  'narrator',
  'playbackSpeed',
  'volume',
] as const;

const jsonEnvelopeSchema = z.object({
  classification: z.enum([
    'PLAYER_ACTION',
    'BOOK_NAVIGATION',
    'APPEARANCE_ACTION',
    'COMPANION_QUESTION',
    'CLARIFICATION_REQUIRED',
  ]),
  actionName: z.string().trim().min(1),
  args: z.record(z.string(), z.unknown()).default({}),
  feedbackText: z.string().trim().optional(),
  clarificationPrompt: z.string().trim().nullable().optional(),
  question: z.string().trim().nullable().optional(),
});

function parseCommaOrJsonTerms(raw?: string): string[] | undefined {
  if (!raw || !raw.trim()) {
    return undefined;
  }
  const trimmed = raw.trim();
  if (trimmed.startsWith('[')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (item): item is string => typeof item === 'string' && item.trim().length > 0,
        );
      }
    } catch {
      // Fallback to comma split
    }
  }
  const parts = trimmed
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts : undefined;
}

@Injectable()
export class VoiceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly saaras: SaarasService,
    private readonly dictate: DictateService,
    @Optional() private readonly speechRateLimiter?: SpeechRateLimiterService,
    @Optional() private readonly configService?: ConfigService,
    @Optional() private readonly sarvamLlm?: SarvamLlmService,
  ) {}

  async transcribe(
    userId: string,
    file: UploadedAudioFile | undefined,
    body: TranscribeBodyInput,
  ): Promise<SaarasTranscribeResult> {
    this.speechRateLimiter?.checkAndRecord(userId);

    const maxBytes =
      this.configService?.get<number>('SPEECH_MAX_AUDIO_BYTES') ?? MAX_AUDIO_UPLOAD_BYTES;
    const validated = validateUploadedAudioFile(file, maxBytes);

    if (body.bookId) {
      await this.assertOwnedBook(userId, body.bookId);
    }

    const languageCode = body.languageCode ?? body.language_code;
    const inputAudioCodec =
      body.inputAudioCodec ?? body.input_audio_codec ?? validated.inferredCodec;

    return this.saaras.transcribeAudio({
      fileBuffer: validated.fileBuffer,
      fileName: validated.fileName,
      mimeType: validated.mimeType,
      mode: body.mode,
      languageCode,
      prompt: body.prompt,
      keyterms: parseCommaOrJsonTerms(body.keyterms),
      inputAudioCodec,
      userId,
      bookId: body.bookId,
    });
  }
  async runDictate(
    userId: string,
    file: UploadedAudioFile | undefined,
    body: DictateBodyInput,
  ): Promise<DictateAudioResult> {
    this.speechRateLimiter?.checkAndRecord(userId);

    const maxBytes =
      this.configService?.get<number>('SPEECH_MAX_AUDIO_BYTES') ?? MAX_AUDIO_UPLOAD_BYTES;
    const validated = validateUploadedAudioFile(file, maxBytes);

    if (body.bookId) {
      await this.assertOwnedBook(userId, body.bookId);
    }

    return this.dictate.dictateAudio({
      fileBuffer: validated.fileBuffer,
      fileName: validated.fileName,
      mimeType: validated.mimeType,
      languageCode: body.languageCode,
      mode: body.mode,
      vocabulary: parseCommaOrJsonTerms(body.vocabulary),
      style: body.style,
      context: body.context,
      userId,
      bookId: body.bookId,
    });
  }

  async interpretPlayerCommand(
    userId: string,
    body: InterpretCommandBodyInput,
  ): Promise<InterpretCommandResponse> {
    this.speechRateLimiter?.checkAndRecord(userId);

    if (!this.sarvamLlm) {
      throw new BadGatewayException({
        code: 'SARVAM_LLM_UNAVAILABLE',
        message: 'Sarvam LLM service is not available.',
      });
    }

    const systemPrompt = [
      'You are Reamora Global Voice Control, an intent router for an audiobook reader.',
      'Always respond by calling ONE of the provided tools. Never invent tools or actions.',
      'CRITICAL DISTINCTIONS:',
      '- "Go to page N" / "Read from page N" / "Go to page N, line L and read from there" / "Read line L of page N" -> navigate_book with actionName="go_to_page", pageNumber=N, optional lineNumber=L, and autoPlay=true if user asks to read/continue/start.',
      '- "Start reading from line L on the next page" -> execute_player_action with actionName="next_page", lineNumber=L, autoPlay=true.',
      '- "Go to the previous page and read from line L" -> execute_player_action with actionName="previous_page", lineNumber=L, autoPlay=true.',
      '- "Go to line N" (without a page) -> navigate_book with actionName="jump_to_line", lineNumber=N.',
      '- "Go to chapter N" -> navigate_book with actionName="jump_to_chapter" and chapterNumber=N.',
      '- "Go to segment N" -> execute_player_action with actionName="seek_segment" and segmentIndex=N-1.',
      '- "Change background color to red" -> update_appearance with actionName="change_theme", themeQuery="red".',
      '- "Change highlight color to red" -> update_appearance with actionName="change_highlight_color", colorQuery="red".',
      '- "Full screen" / "make it full screen" -> execute_player_action with actionName="enter_fullscreen".',
      '- "Exit full screen" -> execute_player_action with actionName="exit_fullscreen".',
      '- "Go back to dashboard" / "exit player" -> execute_player_action with actionName="go_to_dashboard".',
      '- UNDO / RESTORE PREVIOUS SETTING ("Go back to the previous colour", "Go back to the color which we\'ve previously had", "Restore the previous background", "Undo my font change", "Go back to my previous font", "Restore the previous font size", "Undo the last narrator change", "Switch back to my previous narrator", "Restore the previous reading theme", "Undo the last change", "Undo that", "Go back to how it was before") -> manage_setting_history with actionName="undo_setting" and matching target ("background", "highlight", "fontFamily", "fontSize", "lineHeight", "pageWarmth", "narrator", "playbackSpeed", "volume", or "latest"). Never ask the user to re-specify a colour or value when they ask to go back to the previous one.',
      '- CONTEXTUAL "Go back": if recentSettingChanges is non-empty and the user says "Go back" without mentioning dashboard or page, use manage_setting_history with actionName="undo_setting", target="latest".',
      '- RESET TO DEFAULT ("Reset this setting", "Reset background to default", "Reset all settings") -> manage_setting_history with actionName="reset_setting" and target.',
      '- RESTORE SAVED PREFERENCE ("Restore my saved preference", "Restore my saved narrator/font") -> manage_setting_history with actionName="restore_preference" and target.',
      'Resolve relative commands (like "increase volume by one", "speak a little faster", "make the font bigger", "make the page warmer") using the current player state.',
      'If a request is a question about the book, characters, plot, or asks to explain/define/summarize content, call ask_story_companion.',
      'If a request is genuinely ambiguous (e.g., unclear narrator or chapter name), call request_clarification.',
      `Context: book="${body.bookTitle ?? 'Current Book'}", chapter="${body.currentChapter ?? 'Unknown'}", segment=${body.currentSegmentIndex + 1}/${Math.max(1, body.totalSegments)}, isPlaying=${body.isPlaying}, volume=${Math.round(body.volume * 100)}%, speed=${body.playbackSpeed}x, narrator="${body.currentNarratorName ?? 'Default'}", font="${body.currentFont ?? 'literata'}", fontSize=${body.currentFontSize ?? 20}px, warmth="${body.currentPageWarmth ?? 'ivory'}".`,
      `Recent setting changes (most recent first): ${body.recentSettingChanges?.map((c) => `${c.settingType} (${c.label})`).join(', ') || 'none'}.`,
      `Available narrators: ${body.availableNarrators.map((n) => n.name).join(', ') || 'Default'}.`,
      `Available fonts: ${body.availableFonts.map((f) => `${f.id} (${f.label})`).join(', ') || 'literata, lora, merriweather, source-serif-4, georgia, system'}.`,
      `Available themes: ${body.availableThemes.map((t) => `${t.id} (${t.name})`).join(', ') || 'noir-detective, crime-mystery, dark-fantasy'}.`,
    ].join('\n');

    const llmResult = await this.sarvamLlm.generateCompletion({
      userId,
      bookId: body.bookId && z.uuid().safeParse(body.bookId).success ? body.bookId : undefined,
      temperature: 0.1,
      maxTokens: 320,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: body.transcript },
      ],
      tools: [
        {
          type: 'function',
          function: {
            name: 'execute_player_action',
            description:
              'Control audio playback, volume, speed, narrator, fullscreen, or dashboard exit. Allowed actionName: play, pause, resume, next_page, previous_page, seek_segment, adjust_volume (delta steps, e.g. 1 or -1), set_volume (0..100), adjust_speed (delta steps, e.g. 1 or -1), set_speed (0.75..2), change_narrator (narratorName), enter_fullscreen, exit_fullscreen, go_to_dashboard.',
            parameters: {
              type: 'object',
              properties: {
                actionName: {
                  type: 'string',
                  enum: Array.from(ALLOWED_PLAYER_ACTIONS),
                },
                segmentIndex: { type: 'number' },
                lineNumber: { type: 'number' },
                autoPlay: { type: 'boolean' },
                delta: { type: 'number' },
                volumePercent: { type: 'number' },
                speed: { type: 'number' },
                narratorName: { type: 'string' },
                feedbackText: { type: 'string' },
              },
              required: ['actionName'],
            },
          },
        },
        {
          type: 'function',
          function: {
            name: 'navigate_book',
            description:
              'Navigate within the book. Allowed actionName: go_to_page (pageNumber 1-based displayed reader page, optional lineNumber 1-based, optional autoPlay boolean), jump_to_line (lineNumber 1-based on current page), jump_to_paragraph (paragraphNumber 1-based), jump_to_chapter (chapterNumber or chapterQuery), find_passage (query).',
            parameters: {
              type: 'object',
              properties: {
                actionName: {
                  type: 'string',
                  enum: Array.from(ALLOWED_NAVIGATION_ACTIONS),
                },
                pageNumber: { type: 'number' },
                lineNumber: { type: 'number' },
                autoPlay: { type: 'boolean' },
                paragraphNumber: { type: 'number' },
                chapterNumber: { type: 'number' },
                chapterQuery: { type: 'string' },
                query: { type: 'string' },
                feedbackText: { type: 'string' },
              },
              required: ['actionName'],
            },
          },
        },
        {
          type: 'function',
          function: {
            name: 'update_appearance',
            description:
              'Update reader font, font size, background theme/color, highlight color, or line spacing. Allowed actionName: change_font (fontQuery), change_font_size (delta or sizePx), change_theme (themeQuery: theme name or color like "red", or pageWarmth: warmer/cooler/ivory/sepia/crisp), change_highlight_color (colorQuery: preset name or color like "red"), adjust_line_height (delta or lineHeight), open_appearance_studio.',
            parameters: {
              type: 'object',
              properties: {
                actionName: {
                  type: 'string',
                  enum: Array.from(ALLOWED_APPEARANCE_ACTIONS),
                },
                fontQuery: { type: 'string' },
                delta: { type: 'number' },
                sizePx: { type: 'number' },
                themeQuery: { type: 'string' },
                colorQuery: { type: 'string' },
                pageWarmth: { type: 'string' },
                lineHeight: { type: 'number' },
                feedbackText: { type: 'string' },
              },
              required: ['actionName'],
            },
          },
        },
        {
          type: 'function',
          function: {
            name: 'manage_setting_history',
            description:
              'Undo a previous setting change, reset a setting to app default, or restore saved user preferences. undo_setting restores the immediately previous value; reset_setting restores application defaults; restore_preference restores saved user preferences.',
            parameters: {
              type: 'object',
              properties: {
                actionName: {
                  type: 'string',
                  enum: Array.from(ALLOWED_SETTING_HISTORY_ACTIONS),
                },
                target: {
                  type: 'string',
                  enum: Array.from(SETTING_HISTORY_TARGETS),
                },
                feedbackText: { type: 'string' },
              },
              required: ['actionName'],
            },
          },
        },
        {
          type: 'function',
          function: {
            name: 'ask_story_companion',
            description:
              'Ask a question about the book, characters, plot, word definition, paragraph explanation, or chapter summary using Story Companion.',
            parameters: {
              type: 'object',
              properties: {
                question: { type: 'string' },
                helpAction: {
                  type: 'string',
                  enum: ['NONE', 'EXPLAIN_PARAGRAPH', 'SUMMARIZE_CHAPTER', 'DEFINE_WORD'],
                },
                feedbackText: { type: 'string' },
              },
              required: ['question'],
            },
          },
        },
        {
          type: 'function',
          function: {
            name: 'request_clarification',
            description: 'Ask the user for clarification when the voice command is ambiguous.',
            parameters: {
              type: 'object',
              properties: {
                clarificationPrompt: { type: 'string' },
              },
              required: ['clarificationPrompt'],
            },
          },
        },
      ],
      toolChoice: 'auto',
    });

    const toolCall = llmResult.toolCalls?.[0];
    if (toolCall) {
      let parsedArgs: Record<string, unknown> = {};
      try {
        const raw = JSON.parse(toolCall.function.arguments || '{}');
        if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
          parsedArgs = raw as Record<string, unknown>;
        }
      } catch {
        parsedArgs = {};
      }

      const fnName = toolCall.function.name;
      if (fnName === 'execute_player_action') {
        const actionName = String(parsedArgs.actionName ?? '');
        if (ALLOWED_PLAYER_ACTIONS.has(actionName)) {
          return {
            classification: 'PLAYER_ACTION',
            actionName,
            args: parsedArgs,
            feedbackText:
              typeof parsedArgs.feedbackText === 'string' && parsedArgs.feedbackText.trim()
                ? parsedArgs.feedbackText.trim()
                : 'Executing player action...',
            clarificationPrompt: null,
            question: null,
            model: llmResult.model,
          };
        }
      }

      if (fnName === 'navigate_book') {
        const actionName = String(parsedArgs.actionName ?? '');
        if (ALLOWED_NAVIGATION_ACTIONS.has(actionName)) {
          return {
            classification: 'BOOK_NAVIGATION',
            actionName,
            args: parsedArgs,
            feedbackText:
              typeof parsedArgs.feedbackText === 'string' && parsedArgs.feedbackText.trim()
                ? parsedArgs.feedbackText.trim()
                : 'Navigating book...',
            clarificationPrompt: null,
            question: null,
            model: llmResult.model,
          };
        }
      }

      if (fnName === 'update_appearance') {
        const actionName = String(parsedArgs.actionName ?? '');
        if (ALLOWED_APPEARANCE_ACTIONS.has(actionName)) {
          return {
            classification: 'APPEARANCE_ACTION',
            actionName,
            args: parsedArgs,
            feedbackText:
              typeof parsedArgs.feedbackText === 'string' && parsedArgs.feedbackText.trim()
                ? parsedArgs.feedbackText.trim()
                : 'Updating appearance...',
            clarificationPrompt: null,
            question: null,
            model: llmResult.model,
          };
        }
      }

      if (fnName === 'manage_setting_history') {
        const actionName = String(parsedArgs.actionName ?? '');
        if (ALLOWED_SETTING_HISTORY_ACTIONS.has(actionName)) {
          return {
            classification: 'APPEARANCE_ACTION',
            actionName,
            args: parsedArgs,
            feedbackText:
              typeof parsedArgs.feedbackText === 'string' && parsedArgs.feedbackText.trim()
                ? parsedArgs.feedbackText.trim()
                : actionName === 'reset_setting'
                  ? 'Resetting setting...'
                  : actionName === 'restore_preference'
                    ? 'Restoring saved preference...'
                    : 'Restoring previous setting...',
            clarificationPrompt: null,
            question: null,
            model: llmResult.model,
          };
        }
      }

      if (fnName === 'ask_story_companion') {
        const question =
          typeof parsedArgs.question === 'string' && parsedArgs.question.trim()
            ? parsedArgs.question.trim()
            : body.transcript;
        return {
          classification: 'COMPANION_QUESTION',
          actionName: 'ask_companion',
          args: parsedArgs,
          feedbackText:
            typeof parsedArgs.feedbackText === 'string' && parsedArgs.feedbackText.trim()
              ? parsedArgs.feedbackText.trim()
              : 'Opening Story Companion...',
          clarificationPrompt: null,
          question,
          model: llmResult.model,
        };
      }

      if (fnName === 'request_clarification') {
        const prompt =
          typeof parsedArgs.clarificationPrompt === 'string' &&
          parsedArgs.clarificationPrompt.trim()
            ? parsedArgs.clarificationPrompt.trim()
            : 'Could you please clarify what you would like me to do?';
        return {
          classification: 'CLARIFICATION_REQUIRED',
          actionName: 'clarify',
          args: {},
          feedbackText: prompt,
          clarificationPrompt: prompt,
          question: null,
          model: llmResult.model,
        };
      }
    }

    // Fallback: parse structured JSON if returned in content
    if (llmResult.content) {
      try {
        const jsonMatch = llmResult.content.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = jsonEnvelopeSchema.safeParse(JSON.parse(jsonMatch[0]));
          if (parsed.success) {
            const { classification, actionName, args, feedbackText, clarificationPrompt, question } =
              parsed.data;
            const validAction =
              (classification === 'PLAYER_ACTION' && ALLOWED_PLAYER_ACTIONS.has(actionName)) ||
              (classification === 'BOOK_NAVIGATION' &&
                ALLOWED_NAVIGATION_ACTIONS.has(actionName)) ||
              (classification === 'APPEARANCE_ACTION' &&
                (ALLOWED_APPEARANCE_ACTIONS.has(actionName) ||
                  ALLOWED_SETTING_HISTORY_ACTIONS.has(actionName))) ||
              classification === 'COMPANION_QUESTION' ||
              classification === 'CLARIFICATION_REQUIRED';

            if (validAction) {
              return {
                classification: classification as VoiceCommandClassification,
                actionName,
                args,
                feedbackText: feedbackText || 'Done.',
                clarificationPrompt: clarificationPrompt ?? null,
                question: question ?? (classification === 'COMPANION_QUESTION' ? body.transcript : null),
                model: llmResult.model,
              };
            }
          }
        }
      } catch {
        // Fall through to clarification
      }
    }

    return {
      classification: 'CLARIFICATION_REQUIRED',
      actionName: 'clarify',
      args: {},
      feedbackText: 'I did not catch a clear command. Could you rephrase?',
      clarificationPrompt: 'I did not catch a clear command. Could you rephrase?',
      question: null,
      model: llmResult.model,
    };
  }

  private async assertOwnedBook(userId: string, bookId: string): Promise<void> {
    this.prisma.ensureConfigured();
    const book = await this.prisma.book.findFirst({
      where: buildReadableBookWhere(userId, bookId),
      select: { id: true },
    });
    if (!book) {
      throw new NotFoundException({
        code: 'BOOK_NOT_FOUND',
        message: 'Referenced book not found.',
      });
    }
  }
}
