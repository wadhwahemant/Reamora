import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Injectable,
  Module,
  NotFoundException,
  Post,
} from '@nestjs/common';
import { z } from 'zod';
import { CompanionModule } from '../companion/companion.module.js';
import { CompanionService } from '../companion/companion.service.js';
import {
  type AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator.js';
import { ResponseMessage } from '../common/decorators/response-message.decorator.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SarvamPrismService } from '../sarvam/prism/sarvam-prism.service.js';
import { SarvamModule } from '../sarvam/sarvam.module.js';
import { SarvamVoiceAgentsService } from '../sarvam/voice-agents/sarvam-voice-agents.service.js';

const prismClassifySchema = z.object({
  task: z.enum(['book_category', 'spoiler_risk', 'custom']).default('book_category'),
  inputText: z.string().trim().min(1).max(8000),
  labels: z.array(z.string().trim().min(1)).max(20).optional(),
  customPrompt: z.string().trim().min(1).max(1000).optional(),
  bookId: z.uuid().optional(),
});

const voiceAgentContextSchema = z.object({
  bookId: z.uuid({ message: 'bookId must be a valid UUID.' }),
  query: z.string().trim().max(500).optional(),
  knowledgeBaseId: z.string().trim().min(1).max(128).optional(),
  maxExcerpts: z.coerce.number().int().min(1).max(10).default(5),
});

@Injectable()
export class ExtendedAiService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly prism: SarvamPrismService,
    private readonly voiceAgents: SarvamVoiceAgentsService,
    private readonly companionService: CompanionService,
  ) {}

  async classifyWithPrism(
    userId: string,
    input: z.infer<typeof prismClassifySchema>,
  ) {
    if (input.bookId) {
      await this.assertOwnedBook(userId, input.bookId);
    }

    let taskPrompt = input.customPrompt;
    let labels = input.labels;

    if (input.task === 'book_category') {
      taskPrompt =
        taskPrompt ??
        'Classify the book passage or blurb into a primary genre, secondary theme, and tone. Return JSON fields { "genre": string, "themes": string[], "tone": string, "confidence": number }.';
      labels = labels ?? ['Fiction', 'Non-Fiction', 'Philosophy', 'Science', 'Biography', 'History', 'Self-Help', 'Poetry'];
    } else if (input.task === 'spoiler_risk') {
      taskPrompt =
        taskPrompt ??
        'Evaluate whether the user question or draft response poses a plot spoiler risk given earlier chapters. Return JSON fields { "spoilerRisk": "LOW" | "MEDIUM" | "HIGH", "reason": string }. Note: database retrieval filters remain server-enforced regardless of score.';
    } else if (!taskPrompt) {
      throw new BadRequestException({
        code: 'MISSING_CUSTOM_PROMPT',
        message: 'customPrompt is required when task is "custom".',
      });
    }

    const decision = await this.prism.classifyOrScore({
      taskPrompt,
      inputText: input.inputText,
      labels,
      userId,
      bookId: input.bookId,
    });

    return {
      task: input.task,
      model: decision.model,
      parsedJson: decision.parsedJson,
      rawOutput: decision.rawOutput,
      latencyMs: decision.latencyMs,
      serverSpoilerBoundsNote:
        input.task === 'spoiler_risk'
          ? 'Advisory only; pgvector retrieval remains strictly bounded in PostgreSQL.'
          : undefined,
    };
  }

  getVoiceAgentsStatus() {
    return this.voiceAgents.getConfigurationStatus();
  }

  async prepareVoiceAgentContext(
    userId: string,
    input: z.infer<typeof voiceAgentContextSchema>,
  ) {
    const book = await this.assertOwnedBook(userId, input.bookId);

    const boundary = await this.companionService.resolveReadingBoundary({
      userId,
      bookId: book.id,
      conversationSpoilerPermission: false,
    });

    const { passages, retrievalMode } = await this.companionService.retrievePassages({
      userId,
      bookId: book.id,
      query: input.query?.trim() || `${book.title} summary characters setting`,
      boundary,
      topK: input.maxExcerpts,
    });

    const contextDocument = [
      `Book: ${book.title}${book.author ? ` by ${book.author}` : ''}`,
      `Spoiler Shield: ${boundary.allowSpoilers ? 'OFF' : `STRICT (capped at segment ${boundary.permittedMaxSegmentIndex + 1} of ${boundary.totalSegments})`}`,
      ...passages.map(
        (p) =>
          `[Segment ${p.segmentIndex + 1}${p.chapterTitle ? ` | ${p.chapterTitle}` : ''}] ${p.text}`,
      ),
    ].join('\n\n');

    let remoteDocument: Record<string, unknown> | null = null;
    if (input.knowledgeBaseId) {
      remoteDocument = await this.voiceAgents.createKnowledgeDocument({
        knowledgeBaseId: input.knowledgeBaseId,
        title: `${book.title} (Spoiler-Safe Reader Context)`,
        content: contextDocument,
        metadata: {
          bookId: book.id,
          userId,
          permittedMaxSegmentIndex: boundary.permittedMaxSegmentIndex,
        },
      });
    }

    return {
      bookId: book.id,
      title: book.title,
      retrievalMode,
      spoilerShield: {
        active: !boundary.allowSpoilers,
        permittedMaxSegmentIndex: boundary.permittedMaxSegmentIndex,
        totalSegments: boundary.totalSegments,
        restrictedFutureContent: boundary.restrictedFutureContent,
      },
      excerpts: passages,
      publishedToSarvamKb: Boolean(remoteDocument),
      remoteDocument,
    };
  }

  private async assertOwnedBook(userId: string, bookId: string) {
    this.prisma.ensureConfigured();
    const book = await this.prisma.book.findFirst({
      where: { id: bookId, userId, isDeleted: false },
      select: { id: true, title: true, author: true },
    });
    if (!book) {
      throw new NotFoundException({
        code: 'BOOK_NOT_FOUND',
        message: 'Book not found.',
      });
    }
    return book;
  }
}

@Controller('ai')
export class ExtendedAiController {
  constructor(private readonly extendedAi: ExtendedAiService) {}

  @Post('prism/classify')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Prism structured evaluation completed')
  classify(
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: prismClassifySchema }) body: z.infer<typeof prismClassifySchema>,
  ) {
    return this.extendedAi.classifyWithPrism(user.id, body);
  }

  @Get('voice-agents/status')
  @ResponseMessage('Sarvam Voice Agents status retrieved')
  getVoiceAgentStatus() {
    return this.extendedAi.getVoiceAgentsStatus();
  }

  @Post('voice-agents/context')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Spoiler-safe Voice Agent context prepared')
  prepareVoiceAgentContext(
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: voiceAgentContextSchema }) body: z.infer<typeof voiceAgentContextSchema>,
  ) {
    return this.extendedAi.prepareVoiceAgentContext(user.id, body);
  }
}

@Module({
  imports: [SarvamModule, CompanionModule],
  controllers: [ExtendedAiController],
  providers: [ExtendedAiService],
  exports: [ExtendedAiService],
})
export class ExtendedAiModule {}
