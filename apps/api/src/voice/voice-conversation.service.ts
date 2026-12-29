import crypto from 'node:crypto';
import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnApplicationBootstrap,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { buildReadableBookWhere } from '../books/book-access.util.js';
import type { AuthenticatedUser } from '../common/decorators/current-user.decorator.js';
import { CompanionService } from '../companion/companion.service.js';
import { DEFAULT_NARRATOR_ID, DEFAULT_NARRATORS } from '../narrators/narrators.seed.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { BulbulService, splitTextForBulbul } from '../sarvam/bulbul/bulbul.service.js';
import { SarvamLlmService } from '../sarvam/llm/sarvam-llm.service.js';
import { SaarasService } from '../sarvam/saaras/saaras.service.js';
import type { SarvamChatMessage } from '../sarvam/sarvam.types.js';
import { SpeechRateLimiterService } from './speech-rate-limiter.service.js';
import {
  AUTHORISED_DEV_VOICE_EMAILS,
  DEV_ONLY_TEST_VOICE_EMAILS,
  parseEphemeralRecentTurns,
  type StartVoiceSessionInput,
  type StartVoiceSessionResponse,
  VOICE_CONVERSATION_PLANS,
  type VoiceConversationAccessStatus,
  type VoiceConversationTurnBodyInput,
  type VoiceConversationTurnResponse,
} from './voice-conversation.schemas.js';
import {
  MAX_AUDIO_UPLOAD_BYTES,
  type UploadedAudioFile,
  validateUploadedAudioFile,
} from './voice.schemas.js';

const STOP_VOICE_COMMAND_REGEX =
  /\b(stop speaking|stop talking|please stop|stop now|be quiet|quiet down|end conversation|end the conversation|stop voice|pause voice|stop reading|silence please|shut up|bas karo|chup ho jao|chup raho|bolna band karo|baat band karo|ab bas|band karo)\b/i;

export function isStopSpeakingCommand(transcript: string): boolean {
  const normalized = transcript.trim().toLowerCase();
  if (!normalized) return false;
  if (normalized === 'stop' || normalized === 'stop.') return true;
  return STOP_VOICE_COMMAND_REGEX.test(normalized);
}

@Injectable()
export class VoiceConversationService implements OnApplicationBootstrap {
  private readonly logger = new Logger(VoiceConversationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly companionService: CompanionService,
    private readonly saaras: SaarasService,
    private readonly llm: SarvamLlmService,
    private readonly bulbul: BulbulService,
    @Optional() private readonly speechRateLimiter?: SpeechRateLimiterService,
    @Optional() private readonly configService?: ConfigService,
  ) {}

  private isProductionEnv(): boolean {
    const nodeEnv =
      this.configService?.get<string>('NODE_ENV') ?? process.env.NODE_ENV ?? 'development';
    return nodeEnv.trim().toLowerCase() === 'production';
  }

  async onApplicationBootstrap(): Promise<void> {
    if (
      !this.prisma.isDatabaseConfigured() ||
      typeof this.prisma.voiceConversationAccess?.upsert !== 'function'
    ) {
      return;
    }

    try {
      await this.seedDeveloperAccessAllowlist({
        includeTestAccounts: !this.isProductionEnv(),
      });
    } catch (error) {
      this.logger.warn(
        `Voice conversation access bootstrap seed skipped: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  async seedDeveloperAccessAllowlist(options?: {
    includeTestAccounts?: boolean;
  }): Promise<void> {
    const includeTestAccounts =
      options?.includeTestAccounts ?? !this.isProductionEnv();
    const allowlist = includeTestAccounts
      ? [...AUTHORISED_DEV_VOICE_EMAILS, ...DEV_ONLY_TEST_VOICE_EMAILS]
      : [...AUTHORISED_DEV_VOICE_EMAILS];

    for (const rawEmail of allowlist) {
      const email = rawEmail.trim().toLowerCase();
      const matchingUser =
        typeof this.prisma.user?.findFirst === 'function'
          ? await this.prisma.user.findFirst({
              where: { email: { equals: email, mode: 'insensitive' } },
              select: { id: true },
            })
          : null;

      await this.prisma.voiceConversationAccess.upsert({
        where: { email },
        create: {
          id: crypto.randomUUID(),
          email,
          userId: matchingUser?.id ?? null,
          accessRole: 'DEVELOPER',
          planCode: 'DEV_TEAM',
          status: 'ACTIVE',
          notes: 'Authorised Reamora developer team access',
        },
        update: {
          ...(matchingUser?.id ? { userId: matchingUser.id } : {}),
          accessRole: 'DEVELOPER',
          planCode: 'DEV_TEAM',
          status: 'ACTIVE',
        },
      });
    }
  }

  async getAccessStatus(user: AuthenticatedUser): Promise<VoiceConversationAccessStatus> {
    this.prisma.ensureConfigured();
    const normalizedEmail = user.email?.trim().toLowerCase() ?? '';

    const accessRow =
      typeof this.prisma.voiceConversationAccess?.findFirst === 'function'
        ? await this.prisma.voiceConversationAccess.findFirst({
            where: {
              OR: [
                { userId: user.id },
                ...(normalizedEmail
                  ? [{ email: { equals: normalizedEmail, mode: 'insensitive' as const } }]
                  : []),
              ],
            },
          })
        : null;

    const notExpired = !accessRow?.expiresAt || accessRow.expiresAt.getTime() > Date.now();
    const hasAccess = Boolean(accessRow && accessRow.status === 'ACTIVE' && notExpired);

    if (hasAccess && accessRow && !accessRow.userId) {
      await this.prisma.voiceConversationAccess
        .update({
          where: { id: accessRow.id },
          data: { userId: user.id },
        })
        .catch(() => undefined);
    }

    return {
      hasAccess,
      accessRole: hasAccess ? (accessRow?.accessRole ?? null) : null,
      planCode: hasAccess ? (accessRow?.planCode ?? null) : null,
      status: hasAccess ? (accessRow?.status ?? 'ACTIVE') : 'PAYMENT_REQUIRED',
      expiresAt: accessRow?.expiresAt ? accessRow.expiresAt.toISOString() : null,
      paymentsEnabled: false,
      plans: VOICE_CONVERSATION_PLANS,
      notice: hasAccess
        ? 'Authorised developer team access active for interactive live voice conversation.'
        : 'Interactive Conversation Mode is a paid feature (₹200/month, ₹500/3 months, ₹2,000/year). Payment checkout is coming soon — currently unlocked only for authorised developer team members.',
    };
  }

  async assertHasAccess(user: AuthenticatedUser): Promise<VoiceConversationAccessStatus> {
    const access = await this.getAccessStatus(user);
    if (!access.hasAccess) {
      throw new ForbiddenException({
        code: 'VOICE_CONVERSATION_PAYMENT_REQUIRED',
        message:
          'Interactive Voice Conversation Mode is a paid feature (₹200 / 1 month, ₹500 / 3 months, ₹2,000 / 1 year). Online payment is not open yet; access is limited to authorised developer accounts.',
      });
    }
    return access;
  }

  async startSession(
    user: AuthenticatedUser,
    input: StartVoiceSessionInput,
  ): Promise<StartVoiceSessionResponse> {
    await this.assertHasAccess(user);

    const book = await this.prisma.book.findFirst({
      where: buildReadableBookWhere(user.id, input.bookId),
      select: { id: true, title: true, author: true, language: true },
    });

    if (!book) {
      throw new NotFoundException({
        code: 'BOOK_NOT_FOUND',
        message: 'Book not found.',
      });
    }

    const boundary = await this.companionService.resolveReadingBoundary({
      userId: user.id,
      bookId: book.id,
      conversationSpoilerPermission: input.spoilerPermission,
      requestedSegmentId: input.currentSegmentId,
    });

    const { passages } = await this.companionService.retrievePassages({
      userId: user.id,
      bookId: book.id,
      query: 'Summarize the starting context of what the listener is currently reading.',
      boundary,
      topK: 4,
      contextScope: 'CURRENT_PASSAGE',
    });

    const sectionLabel = boundary.currentSectionTitle || 'Current Section';
    const fallbackSummary = `Voice session started for "${book.title}" around ${sectionLabel} (up to Segment ${Math.max(
      1,
      boundary.currentSegmentIndex + 1,
    )}).`;

    let openingSummary = fallbackSummary;
    if (passages.length > 0) {
      try {
        const excerptText = passages
          .slice(0, 3)
          .map((p) => p.text)
          .join(' ')
          .slice(0, 1800);
        const completion = await this.llm.generateCompletion({
          userId: user.id,
          bookId: book.id,
          temperature: 0.3,
          maxTokens: 250,
          reasoningEffort: 'none',
          messages: [
            {
              role: 'system',
              content:
                'Write a brief 2-sentence plain-text opening session summary noting the book section and key idea where the reader began their voice conversation. No markdown.',
            },
            {
              role: 'user',
              content: `Book: ${book.title} (${sectionLabel}). Excerpt: ${excerptText}`,
            },
          ],
        });
        if (completion.content.trim()) {
          openingSummary = completion.content.trim();
        }
      } catch {
        openingSummary = fallbackSummary;
      }
    }

    const session = await this.prisma.voiceConversationSession.create({
      data: {
        userId: user.id,
        bookId: book.id,
        openingSummary,
        languageCode: input.languageCode ?? book.language ?? 'en-IN',
        spoilerPermission: input.spoilerPermission,
        turnCount: 0,
      },
    });

    return {
      sessionId: session.id,
      bookId: session.bookId,
      bookTitle: book.title,
      openingSummary: session.openingSummary,
      languageCode: session.languageCode,
      spoilerPermission: session.spoilerPermission,
      turnCount: session.turnCount,
      createdAt: session.createdAt.toISOString(),
    };
  }

  async processTurn(
    user: AuthenticatedUser,
    file: UploadedAudioFile | undefined,
    body: VoiceConversationTurnBodyInput,
  ): Promise<VoiceConversationTurnResponse> {
    await this.assertHasAccess(user);
    this.speechRateLimiter?.checkAndRecord(user.id);

    const maxBytes =
      this.configService?.get<number>('SPEECH_MAX_AUDIO_BYTES') ?? MAX_AUDIO_UPLOAD_BYTES;
    const validatedAudio = validateUploadedAudioFile(file, maxBytes);

    const session = await this.prisma.voiceConversationSession.findFirst({
      where: {
        id: body.sessionId,
        userId: user.id,
        bookId: body.bookId,
        book: { isDeleted: false },
      },
      include: {
        book: {
          select: { id: true, title: true, author: true, language: true },
        },
      },
    });

    if (!session) {
      throw new NotFoundException({
        code: 'VOICE_SESSION_NOT_FOUND',
        message: 'Live voice session not found. Please start a new voice session.',
      });
    }

    // 1. Speech -> Text (Sarvam Saaras saaras:v4, in-memory only)
    const sttResult = await this.saaras.transcribeAudio({
      fileBuffer: validatedAudio.fileBuffer,
      fileName: validatedAudio.fileName,
      mimeType: validatedAudio.mimeType,
      mode: body.mode,
      languageCode: body.languageCode ?? 'unknown',
      inputAudioCodec: validatedAudio.inferredCodec,
      userId: user.id,
      bookId: session.bookId,
    });

    // 2. Book RAG + Sarvam 105B conversational answer (no transcript persistence)
    const effectiveSpoilerPermission =
      body.spoilerPermission !== undefined ? body.spoilerPermission : session.spoilerPermission;

    const boundary = await this.companionService.resolveReadingBoundary({
      userId: user.id,
      bookId: session.bookId,
      conversationSpoilerPermission: effectiveSpoilerPermission,
      requestedSegmentId: body.currentSegmentId,
    });

    const { passages, retrievalMode, effectiveScope } =
      await this.companionService.retrievePassages({
        userId: user.id,
        bookId: session.bookId,
        query: sttResult.transcript,
        boundary,
        topK: 5,
        contextScope: body.contextScope,
      });

    const contextBlocks =
      passages.length > 0
        ? passages
            .map(
              (p) =>
                `[Segment ${p.segmentIndex + 1}${
                  p.chapterTitle ? ` | ${p.chapterTitle}` : ''
                }]\n${p.text}`,
            )
            .join('\n\n')
        : 'No matching excerpts found in current reading scope.';

    const ephemeralHistory = parseEphemeralRecentTurns(body.recentTurns).map(
      (item): SarvamChatMessage => ({
        role: item.role,
        content: item.text,
      }),
    );

    const spoilerRule = boundary.allowSpoilers
      ? 'Full book context is unlocked.'
      : `Spoiler Protection is ON up to Segment ${
          boundary.permittedMaxSegmentIndex + 1
        } of ${boundary.totalSegments}. Never reveal future events beyond these excerpts.`;

    const messages: SarvamChatMessage[] = [
      {
        role: 'system',
        content: [
          `You are Reamora's Premium Interactive Voice Companion discussing "${session.book.title}"${
            session.book.author ? ` by ${session.book.author}` : ''
          }.`,
          `Opening Session Anchor: ${session.openingSummary}`,
          'Interactive Paid-Mode Style: Respond like an engaging, thoughtful live reading partner (ChatGPT Voice / Gemini Live). Acknowledge the listener naturally, explain clearly in 2 to 4 warm conversational sentences (zero markdown, bullets, symbols, or URLs), and end with a brief inviting conversational follow-up question unless stopping.',
          'Stop Command Protocol: If the listener explicitly asks you to stop speaking, be quiet, stop talking, pause voice mode, or end the conversation (in English, Hindi, or Hinglish), start your reply with the exact marker [[STOP_VOICE]] followed by one brief polite sign-off sentence confirming voice output is paused until they tap to speak again.',
          spoilerRule,
          `--- RELEVANT EXCERPTS (${effectiveScope}) ---\n${contextBlocks}`,
        ].join('\n\n'),
      },
      ...ephemeralHistory,
      { role: 'user', content: sttResult.transcript },
    ];

    const completion = await this.llm.generateCompletion({
      messages,
      temperature: 0.55,
      maxTokens: 700,
      reasoningEffort: 'none',
      userId: user.id,
      bookId: session.bookId,
    });

    const rawReply = completion.content.trim();
    const shouldStopSpeaking =
      rawReply.includes('[[STOP_VOICE]]') || isStopSpeakingCommand(sttResult.transcript);
    const cleanReplyText =
      rawReply.replace(/\[\[STOP_VOICE\]\]/g, '').trim() ||
      (shouldStopSpeaking
        ? 'Okay, pausing voice replies now. Tap Speak whenever you want to continue.'
        : 'I heard you clearly — could you say that once more?');

    // 3. Spoken Reply -> Expressive Bulbul TTS (skip completely when user asked to stop speaking)
    const prefs = await this.prisma.userPreference.findUnique({
      where: { userId: user.id },
      select: { narratorId: true },
    });

    const preferredNarratorId = body.narratorId ?? prefs?.narratorId ?? DEFAULT_NARRATOR_ID;
    const narratorRow = await this.prisma.narrator.findUnique({
      where: { id: preferredNarratorId },
    });

    const isHindiDetected = (sttResult.languageCode ?? '').toLowerCase().startsWith('hi');
    const fallbackHindiNarrator = DEFAULT_NARRATORS.find((n) => n.language === 'hi-IN');

    const chosenVoice =
      isHindiDetected && narratorRow?.language !== 'hi-IN' && fallbackHindiNarrator
        ? {
            id: fallbackHindiNarrator.id,
            name: fallbackHindiNarrator.name,
            speaker: fallbackHindiNarrator.providerVoiceId,
            language: fallbackHindiNarrator.language,
          }
        : {
            id: narratorRow?.id ?? DEFAULT_NARRATORS[0].id,
            name: narratorRow?.name ?? DEFAULT_NARRATORS[0].name,
            speaker: narratorRow?.providerVoiceId ?? DEFAULT_NARRATORS[0].providerVoiceId,
            language: narratorRow?.language ?? session.book.language ?? 'en-IN',
          };

    let audioBase64 = '';
    if (!shouldStopSpeaking) {
      const spokenReply =
        splitTextForBulbul(cleanReplyText, 2400)[0] ?? cleanReplyText.slice(0, 2400);

      const tts = await this.bulbul.synthesizeSpeech({
        text: spokenReply,
        speaker: chosenVoice.speaker,
        targetLanguageCode: chosenVoice.language,
        pace: 1.02,
        temperature: 0.78,
        speechSampleRate: 24000,
        userId: user.id,
        bookId: session.bookId,
      });
      audioBase64 = tts.audioBuffer.toString('base64');
    }

    // Only track turn count; never store full chat transcripts in DB
    const updatedSession = await this.prisma.voiceConversationSession.update({
      where: { id: session.id },
      data: {
        turnCount: { increment: 1 },
        spoilerPermission: effectiveSpoilerPermission,
      },
    });

    return {
      sessionId: session.id,
      turnCount: updatedSession.turnCount,
      transcript: sttResult.transcript,
      language_code: sttResult.languageCode,
      replyText: cleanReplyText,
      shouldStopSpeaking,
      narratorId: chosenVoice.id,
      narratorName: chosenVoice.name,
      audioBase64,
      contentType: 'audio/mpeg',
      spoilerShield: {
        active: !boundary.allowSpoilers,
        permittedMaxSegmentIndex: boundary.permittedMaxSegmentIndex,
        totalSegments: boundary.totalSegments,
        restrictedFutureContent: boundary.restrictedFutureContent,
        effectiveScope,
        retrievalMode,
      },
    };
  }
}
