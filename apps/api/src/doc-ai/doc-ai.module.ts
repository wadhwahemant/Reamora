import {
  BadGatewayException,
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Injectable,
  Logger,
  Module,
  NotFoundException,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { z } from 'zod';
import {
  type AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator.js';
import { ResponseMessage } from '../common/decorators/response-message.decorator.js';
import { NarrationModule } from '../narration/narration.module.js';
import { NarrationService } from '../narration/narration.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SarvamHttpService } from '../sarvam/sarvam-http.service.js';
import { SarvamModule } from '../sarvam/sarvam.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { StorageService } from '../storage/storage.service.js';
import {
  parseMarkdownToBookSegments,
  sanitizeExtractedMarkdown,
} from './markdown-parser.util.js';
import { extractZipEntries } from './zip.util.js';

const docAiBookIdParamSchema = z.uuid({
  message: 'bookId must be a valid UUID.',
});

const parseBookBodySchema = z.object({
  language: z.string().trim().min(2).max(32).default('en-IN'),
});

const finalizeParseBodySchema = z.object({
  bookId: z.uuid({ message: 'bookId must be a valid UUID.' }),
  generateEmbeddings: z.boolean().default(false),
});

export type DocAiJobStatus =
  | 'queued'
  | 'pending'
  | 'processing'
  | 'running'
  | 'completed'
  | 'partially_completed'
  | 'failed'
  | 'rejected';

function normalizeStatus(raw: string | undefined): DocAiJobStatus {
  const val = (raw ?? 'processing').toLowerCase();
  switch (val) {
    case 'queued':
    case 'pending':
    case 'processing':
    case 'running':
    case 'completed':
    case 'partially_completed':
    case 'failed':
    case 'rejected':
      return val;
    default:
      return 'processing';
  }
}

function countMarkdownSections(markdown: string): number {
  const headings = markdown.match(/^#{1,6}\s+.+$/gm);
  return headings ? headings.length : 0;
}

function extractTitleFromMarkdown(markdown: string, fallback: string): string {
  const match = markdown.match(/^#\s+(.+)$/m);
  return match?.[1]?.trim() || fallback;
}

@Injectable()
export class DocumentAiService {
  private readonly logger = new Logger(DocumentAiService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly sarvamHttp: SarvamHttpService,
    private readonly narrationService: NarrationService,
  ) {}

  async submitBookForParsing(
    userId: string,
    bookId: string,
    language: string,
  ): Promise<{ jobId: string; status: DocAiJobStatus; bookId: string; language: string }> {
    this.prisma.ensureConfigured();

    const book = await this.prisma.book.findFirst({
      where: { id: bookId, userId, isDeleted: false },
    });

    if (!book) {
      throw new NotFoundException({
        code: 'BOOK_NOT_FOUND',
        message: 'Book not found.',
      });
    }

    const { data, contentType } = await this.storage.downloadOwnedObject(
      userId,
      book.originalFileKey,
    );

    if (data.length === 0) {
      throw new BadRequestException({
        code: 'EMPTY_BOOK_PDF',
        message: 'Stored PDF file is empty.',
      });
    }

    const formData = new FormData();
    formData.append(
      'file',
      new Blob([new Uint8Array(data)], { type: contentType || 'application/pdf' }),
      book.fileName,
    );
    formData.append('language', language || book.language || 'en-IN');
    formData.append('output_format', 'md');

    const startedAt = Date.now();
    const payload = await this.sarvamHttp.postFormData<Record<string, unknown>>(
      '/doc-ai/v1/job/parse',
      formData,
    );

    const jobId =
      (typeof payload.job_id === 'string' && payload.job_id) ||
      (typeof payload.id === 'string' && payload.id) ||
      '';

    if (!jobId) {
      throw new BadGatewayException({
        code: 'DOC_AI_MISSING_JOB_ID',
        message: 'Sarvam Document AI did not return a job_id.',
      });
    }

    const status = normalizeStatus(typeof payload.status === 'string' ? payload.status : undefined);

    await Promise.all([
      this.prisma.book.update({
        where: { id: book.id },
        data: { processingStatus: 'PROCESSING', processingError: null },
      }),
      this.prisma.processingJob.create({
        data: {
          bookId: book.id,
          userId,
          jobType: 'DOCUMENT_PARSING',
          status: 'RUNNING',
          externalJobId: jobId,
          startedAt: new Date(),
        },
      }),
      this.sarvamHttp.recordAiLog({
        userId,
        bookId: book.id,
        feature: 'DOC_AI_SUBMIT',
        model: 'doc-ai-v1',
        status: 'SUCCESS',
        inputUnits: data.length,
        latencyMs: Date.now() - startedAt,
        metadata: { externalJobId: jobId, language },
      }),
    ]);

    return {
      jobId,
      status,
      bookId: book.id,
      language,
    };
  }

  async getJobStatus(
    userId: string,
    jobId: string,
  ): Promise<{
    jobId: string;
    status: DocAiJobStatus;
    progressPercentage?: number;
    totalPages?: number;
    processedPages?: number;
    errorMessage?: string;
  }> {
    const ownedJob = await this.prisma.processingJob.findFirst({
      where: { userId, externalJobId: jobId },
      select: { id: true },
    });

    if (!ownedJob) {
      throw new NotFoundException({
        code: 'PARSE_JOB_NOT_FOUND',
        message: 'Document parsing job not found.',
      });
    }

    const apiKey = this.sarvamHttp.requireApiKey();
    const baseUrl = this.sarvamHttp.getBaseUrl();
    const response = await fetch(
      `${baseUrl}/doc-ai/v1/job/${encodeURIComponent(jobId)}/status`,
      {
        method: 'GET',
        headers: { 'api-subscription-key': apiKey },
        signal: AbortSignal.timeout(this.sarvamHttp.getTimeoutMs()),
      },
    );

    const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok) {
      throw new BadGatewayException({
        code: 'DOC_AI_STATUS_FAILED',
        message:
          (typeof payload.message === 'string' && payload.message) ||
          `Failed to check Document AI status (${response.status}).`,
      });
    }

    return {
      jobId,
      status: normalizeStatus(typeof payload.status === 'string' ? payload.status : undefined),
      progressPercentage:
        typeof payload.progress === 'number'
          ? payload.progress
          : typeof payload.progress_percentage === 'number'
            ? payload.progress_percentage
            : undefined,
      totalPages: typeof payload.total_pages === 'number' ? payload.total_pages : undefined,
      processedPages:
        typeof payload.processed_pages === 'number' ? payload.processed_pages : undefined,
      errorMessage:
        typeof payload.error_message === 'string'
          ? payload.error_message
          : typeof payload.error === 'string'
            ? payload.error
            : undefined,
    };
  }

  async finalizeJob(
    userId: string,
    jobId: string,
    bookId: string,
    generateEmbeddings: boolean,
  ): Promise<{
    jobId: string;
    bookId: string;
    title: string;
    markdown: string;
    pageCount: number | null;
    sectionCount: number;
    segmentsSaved: number;
    embeddingsGenerated: number;
  }> {
    this.prisma.ensureConfigured();

    const book = await this.prisma.book.findFirst({
      where: { id: bookId, userId, isDeleted: false },
    });

    if (!book) {
      throw new NotFoundException({
        code: 'BOOK_NOT_FOUND',
        message: 'Book not found.',
      });
    }

    const ownedJob = await this.prisma.processingJob.findFirst({
      where: { userId, bookId: book.id, externalJobId: jobId },
      select: { id: true },
    });

    if (!ownedJob) {
      throw new NotFoundException({
        code: 'PARSE_JOB_NOT_FOUND',
        message: 'Document parsing job not found for this book.',
      });
    }

    const extracted = await this.fetchParsedMarkdown(jobId, book.title);
    const cleanedMarkdown = sanitizeExtractedMarkdown(extracted.markdown);
    const segments = parseMarkdownToBookSegments(cleanedMarkdown, extracted.title || book.title);

    let segmentsSaved = 0;
    let embeddingsGenerated = 0;

    if (segments.length > 0) {
      const ingested = await this.narrationService.ingestBookSegments(userId, book.id, {
        segments: segments.map((s) => ({
          segmentIndex: s.segmentIndex,
          text: s.text,
          pageNumber: s.pageNumber,
          chapterNumber: s.chapterNumber,
          chapterTitle: s.chapterTitle,
        })),
        generateEmbeddings,
        asyncEmbeddings: true,
      });
      segmentsSaved = ingested.segmentsSaved;
      embeddingsGenerated = ingested.embeddingsGenerated;
    }

    await Promise.all([
      this.prisma.book.update({
        where: { id: book.id },
        data: {
          processingStatus: 'READY',
          processingError: null,
          ...(extracted.pageCount ? { totalPages: extracted.pageCount } : {}),
        },
      }),
      this.prisma.processingJob.update({
        where: { id: ownedJob.id },
        data: {
          status: 'COMPLETED',
          progressPercentage: 100,
          completedAt: new Date(),
        },
      }),
    ]);

    return {
      jobId,
      bookId: book.id,
      title: extracted.title || book.title,
      markdown: cleanedMarkdown,
      pageCount: extracted.pageCount,
      sectionCount: extracted.sectionCount,
      segmentsSaved,
      embeddingsGenerated,
    };
  }

  private async fetchParsedMarkdown(
    jobId: string,
    fallbackTitle: string,
  ): Promise<{ title: string; markdown: string; pageCount: number | null; sectionCount: number }> {
    const apiKey = this.sarvamHttp.requireApiKey();
    const baseUrl = this.sarvamHttp.getBaseUrl();

    const dlResponse = await fetch(
      `${baseUrl}/doc-ai/v1/job/${encodeURIComponent(jobId)}/download-url`,
      {
        method: 'GET',
        headers: { 'api-subscription-key': apiKey },
        signal: AbortSignal.timeout(this.sarvamHttp.getTimeoutMs()),
      },
    );

    if (dlResponse.ok) {
      const dlData = (await dlResponse.json().catch(() => ({}))) as {
        url?: string;
        headers?: Record<string, string>;
      };

      if (dlData.url) {
        const archiveRes = await fetch(dlData.url, {
          method: 'GET',
          headers: dlData.headers ?? {},
        });

        if (archiveRes.ok) {
          const buf = Buffer.from(await archiveRes.arrayBuffer());
          if (buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b) {
            const entries = extractZipEntries(buf);
            const mdEntry = entries.find((e) => e.fileName.toLowerCase().endsWith('.md'));
            const manifestEntry = entries.find((e) =>
              e.fileName.toLowerCase().endsWith('manifest.json'),
            );
            const pageMetaEntries = entries.filter((e) =>
              /metadata\/page_\d+\.json$/i.test(e.fileName),
            );

            let pageCount: number | null = pageMetaEntries.length > 0 ? pageMetaEntries.length : null;
            if (manifestEntry) {
              try {
                const manifest = JSON.parse(manifestEntry.content.toString('utf8')) as Record<
                  string,
                  unknown
                >;
                if (typeof manifest.total_pages === 'number') pageCount = manifest.total_pages;
                else if (typeof manifest.page_count === 'number') pageCount = manifest.page_count;
              } catch {
                // Ignore invalid manifest
              }
            }

            if (mdEntry) {
              const markdown = mdEntry.content.toString('utf8').trim();
              return {
                title: extractTitleFromMarkdown(markdown, fallbackTitle),
                markdown,
                pageCount,
                sectionCount: countMarkdownSections(markdown),
              };
            }
          }
        }
      }
    }

    const resultsRes = await fetch(
      `${baseUrl}/doc-ai/v1/job/${encodeURIComponent(jobId)}/results?format=md`,
      {
        method: 'GET',
        headers: { 'api-subscription-key': apiKey },
        signal: AbortSignal.timeout(this.sarvamHttp.getTimeoutMs()),
      },
    );

    if (!resultsRes.ok) {
      throw new BadGatewayException({
        code: 'DOC_AI_RESULTS_FAILED',
        message: `Failed to retrieve Sarvam Document AI results (${resultsRes.status}).`,
      });
    }

    const ct = resultsRes.headers.get('content-type') ?? '';
    let markdown = '';
    let totalPages: number | null = null;
    if (ct.includes('application/json')) {
      const json = (await resultsRes.json()) as Record<string, unknown>;
      markdown =
        typeof json.markdown === 'string'
          ? json.markdown
          : typeof json.content === 'string'
            ? json.content
            : '';
      totalPages = typeof json.total_pages === 'number' ? json.total_pages : null;
    } else {
      markdown = (await resultsRes.text()).trim();
    }

    if (!markdown) {
      this.logger.warn(`Document AI job ${jobId} produced empty markdown.`);
    }

    return {
      title: extractTitleFromMarkdown(markdown, fallbackTitle),
      markdown,
      pageCount: totalPages,
      sectionCount: countMarkdownSections(markdown),
    };
  }
}

@Controller()
export class DocumentAiController {
  constructor(private readonly docAiService: DocumentAiService) {}

  @Post('books/:bookId/parse')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Book submitted to Sarvam Document AI')
  submitParse(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: docAiBookIdParamSchema }) bookId: string,
    @Body({ schema: parseBookBodySchema }) body: z.infer<typeof parseBookBodySchema>,
  ) {
    return this.docAiService.submitBookForParsing(user.id, bookId, body.language);
  }

  @Get('doc-ai/jobs/:jobId/status')
  @ResponseMessage('Document AI job status retrieved')
  getStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('jobId') jobId: string,
  ) {
    return this.docAiService.getJobStatus(user.id, jobId);
  }

  @Post('doc-ai/jobs/:jobId/finalize')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Parsed book segments saved')
  finalize(
    @CurrentUser() user: AuthenticatedUser,
    @Param('jobId') jobId: string,
    @Body({ schema: finalizeParseBodySchema }) body: z.infer<typeof finalizeParseBodySchema>,
    @Query('generateEmbeddings') _unused?: string,
  ) {
    return this.docAiService.finalizeJob(user.id, jobId, body.bookId, body.generateEmbeddings);
  }
}

@Module({
  imports: [SarvamModule, StorageModule, NarrationModule],
  controllers: [DocumentAiController],
  providers: [DocumentAiService],
  exports: [DocumentAiService],
})
export class DocumentAiModule {}
