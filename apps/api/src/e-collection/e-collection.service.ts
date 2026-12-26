import { createReadStream, existsSync, mkdirSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  StreamableFile,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MAX_BOOK_PDF_BYTES } from '../books/books.schemas.js';
import { BooksService, type UploadedBookFile } from '../books/books.service.js';
import type { EnvConfig } from '../config/env.schema.js';
import { DocumentAiService } from '../doc-ai/doc-ai.module.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  type ECollectionBookItem,
  isSafePdfFileName,
  type ListECollectionResponse,
  type ParseCollectionPdfInput,
  type ParseECollectionResponse,
} from './e-collection.schemas.js';

export function formatPdfDisplayTitle(fileName: string): string {
  const withoutExt = fileName.replace(/\.pdf$/i, '');
  const normalized = withoutExt.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
  return normalized || 'Untitled PDF';
}

export function resolveDefaultCollectionDir(): string {
  const cwd = process.cwd();
  const candidates = [
    path.resolve(cwd, 'collections'),
    path.resolve(cwd, '..', '..', 'collections'),
  ];

  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }

  const workspaceRoot = existsSync(path.resolve(cwd, '..', '..', 'pnpm-workspace.yaml'))
    ? path.resolve(cwd, '..', '..')
    : cwd;

  return path.resolve(workspaceRoot, 'collections');
}

async function hasPdfMagicHeader(filePath: string): Promise<boolean> {
  let handle: fs.FileHandle | null = null;
  try {
    handle = await fs.open(filePath, 'r');
    const buf = Buffer.alloc(5);
    const { bytesRead } = await handle.read(buf, 0, 5, 0);
    return bytesRead === 5 && buf.toString('ascii') === '%PDF-';
  } catch {
    return false;
  } finally {
    await handle?.close().catch(() => undefined);
  }
}

@Injectable()
export class ECollectionService {
  private readonly logger = new Logger(ECollectionService.name);
  private readonly collectionDir: string;

  constructor(
    private readonly configService: ConfigService<EnvConfig, true>,
    private readonly prisma: PrismaService,
    private readonly booksService: BooksService,
    private readonly docAiService: DocumentAiService,
  ) {
    const configuredDir = this.configService.get('E_COLLECTION_DIR', { infer: true })?.trim();
    this.collectionDir = configuredDir
      ? path.resolve(configuredDir)
      : resolveDefaultCollectionDir();

    try {
      mkdirSync(this.collectionDir, { recursive: true });
    } catch (err) {
      this.logger.warn(
        `Could not ensure E-Collection directory "${this.collectionDir}": ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }

  getCollectionDir(): string {
    return this.collectionDir;
  }

  private resolveSafePdfPath(fileName: string): string {
    if (!isSafePdfFileName(fileName)) {
      throw new BadRequestException({
        code: 'INVALID_PDF_FILENAME',
        message: 'Invalid PDF file name.',
      });
    }
    const cleanName = path.basename(fileName.trim());
    const resolved = path.resolve(this.collectionDir, cleanName);
    const dirWithSep = this.collectionDir.endsWith(path.sep)
      ? this.collectionDir
      : `${this.collectionDir}${path.sep}`;

    if (!resolved.startsWith(dirWithSep)) {
      throw new BadRequestException({
        code: 'INVALID_PDF_PATH',
        message: 'PDF file path must stay inside the collections directory.',
      });
    }

    return resolved;
  }

  async listCollectionPdfs(userId: string): Promise<ListECollectionResponse> {
    await fs.mkdir(this.collectionDir, { recursive: true });
    const entries = await fs.readdir(this.collectionDir, { withFileTypes: true });
    const pdfNames = entries
      .filter((entry) => entry.isFile() && isSafePdfFileName(entry.name))
      .map((entry) => entry.name)
      .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));

    const userBooksByFile = new Map<
      string,
      {
        id: string;
        title: string;
        author: string | null;
        language: string;
        processingStatus: string;
        processingError: string | null;
        totalPages: number | null;
        segmentsCount: number;
      }
    >();

    if (this.prisma.isDatabaseConfigured() && pdfNames.length > 0) {
      const books = await this.prisma.book.findMany({
        where: { userId, isDeleted: false },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          title: true,
          author: true,
          fileName: true,
          language: true,
          processingStatus: true,
          processingError: true,
          totalPages: true,
          _count: { select: { textSegments: true } },
        },
      });

      for (const b of books) {
        const key = b.fileName.trim().toLowerCase();
        if (!userBooksByFile.has(key)) {
          userBooksByFile.set(key, {
            id: b.id,
            title: b.title,
            author: b.author,
            language: b.language,
            processingStatus: b.processingStatus,
            processingError: b.processingError,
            totalPages: b.totalPages,
            segmentsCount: b._count?.textSegments ?? 0,
          });
        }
      }
    }

    const items: ECollectionBookItem[] = [];
    for (const fileName of pdfNames) {
      const fullPath = this.resolveSafePdfPath(fileName);
      const stat = await fs.stat(fullPath).catch(() => null);
      if (!stat || !stat.isFile()) continue;

      const isValidPdf = stat.size > 0 && (await hasPdfMagicHeader(fullPath));
      const matched = userBooksByFile.get(fileName.toLowerCase());
      const segmentsCount = matched?.segmentsCount ?? 0;
      const isParsed = matched?.processingStatus === 'READY' && segmentsCount > 0;

      items.push({
        fileName,
        title: matched?.title || formatPdfDisplayTitle(fileName),
        fileSize: stat.size,
        modifiedAt: stat.mtime.toISOString(),
        isValidPdf,
        bookId: matched?.id ?? null,
        author: matched?.author ?? null,
        language: matched?.language ?? null,
        processingStatus: matched?.processingStatus ?? null,
        processingError: matched?.processingError ?? null,
        totalPages: matched?.totalPages ?? null,
        segmentsCount,
        isParsed,
      });
    }

    return {
      folderPath: this.collectionDir,
      totalCount: items.length,
      items,
    };
  }

  async uploadPdfToCollection(
    userId: string,
    file: UploadedBookFile | undefined,
  ): Promise<ECollectionBookItem> {
    if (!file) {
      throw new BadRequestException({
        code: 'MISSING_FILE',
        message: 'A PDF file must be uploaded.',
      });
    }

    if (file.size <= 0 || file.buffer.length <= 0) {
      throw new BadRequestException({
        code: 'EMPTY_FILE',
        message: 'The uploaded PDF file is empty.',
      });
    }

    if (file.size > MAX_BOOK_PDF_BYTES) {
      throw new BadRequestException({
        code: 'FILE_TOO_LARGE',
        message: 'PDF file exceeds the 100 MiB upload limit.',
      });
    }

    const rawBase = path.basename(file.originalname.trim());
    const sanitizedName = Array.from(rawBase)
      .map((ch) => (ch.charCodeAt(0) < 32 || '<>:"/\\|?*'.includes(ch) ? '_' : ch))
      .join('');
    const finalFileName = sanitizedName.toLowerCase().endsWith('.pdf')
      ? sanitizedName
      : `${sanitizedName}.pdf`;

    if (!isSafePdfFileName(finalFileName)) {
      throw new BadRequestException({
        code: 'UNSUPPORTED_FILE_TYPE',
        message: 'Only valid PDF files (.pdf) are supported.',
      });
    }

    if (file.buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
      throw new BadRequestException({
        code: 'INVALID_PDF',
        message: 'Uploaded file does not have a valid PDF signature.',
      });
    }

    await fs.mkdir(this.collectionDir, { recursive: true });
    const destination = this.resolveSafePdfPath(finalFileName);
    await fs.writeFile(destination, file.buffer);

    const list = await this.listCollectionPdfs(userId);
    const createdItem = list.items.find(
      (item) => item.fileName.toLowerCase() === finalFileName.toLowerCase(),
    );

    if (!createdItem) {
      const stat = await fs.stat(destination);
      return {
        fileName: finalFileName,
        title: formatPdfDisplayTitle(finalFileName),
        fileSize: stat.size,
        modifiedAt: stat.mtime.toISOString(),
        isValidPdf: true,
        bookId: null,
        author: null,
        language: null,
        processingStatus: null,
        processingError: null,
        totalPages: null,
        segmentsCount: 0,
        isParsed: false,
      };
    }

    return createdItem;
  }

  async parseCollectionPdf(
    userId: string,
    fileName: string,
    input: ParseCollectionPdfInput,
  ): Promise<ParseECollectionResponse> {
    const fullPath = this.resolveSafePdfPath(fileName);
    const exists = existsSync(fullPath);
    if (!exists) {
      throw new NotFoundException({
        code: 'COLLECTION_PDF_NOT_FOUND',
        message: `PDF "${fileName}" was not found in the E-Collection folder.`,
      });
    }

    const buffer = await fs.readFile(fullPath);
    if (buffer.length === 0) {
      throw new BadRequestException({
        code: 'EMPTY_FILE',
        message: 'The PDF file in the collection folder is empty.',
      });
    }

    if (buffer.length > MAX_BOOK_PDF_BYTES) {
      throw new BadRequestException({
        code: 'FILE_TOO_LARGE',
        message: 'PDF file exceeds the 100 MiB limit.',
      });
    }

    if (buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
      throw new BadRequestException({
        code: 'INVALID_PDF',
        message: 'File in collections folder does not have a valid PDF signature.',
      });
    }

    if (!input.forceReparse && this.prisma.isDatabaseConfigured()) {
      const existing = await this.prisma.book.findFirst({
        where: {
          userId,
          isDeleted: false,
          fileName: { equals: path.basename(fullPath), mode: 'insensitive' },
          processingStatus: 'READY',
        },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          title: true,
          language: true,
          _count: { select: { textSegments: true } },
        },
      });

      if (existing && existing._count.textSegments > 0) {
        return {
          alreadyParsed: true,
          bookId: existing.id,
          jobId: null,
          status: 'completed',
          fileName: path.basename(fullPath),
          title: existing.title,
          language: existing.language,
        };
      }
    }

    const safeFileName = path.basename(fullPath);
    const uploadedBook = await this.booksService.uploadBookFile(
      userId,
      {
        originalname: safeFileName,
        mimetype: 'application/pdf',
        size: buffer.length,
        buffer,
      },
      {
        title: input.title?.trim() || formatPdfDisplayTitle(safeFileName),
        author: input.author?.trim() || undefined,
        language: input.language,
      },
    );

    const job = await this.docAiService.submitBookForParsing(
      userId,
      uploadedBook.id,
      input.language,
    );

    return {
      alreadyParsed: false,
      bookId: uploadedBook.id,
      jobId: job.jobId,
      status: job.status,
      fileName: safeFileName,
      title: uploadedBook.title,
      language: job.language,
    };
  }

  async streamCollectionPdf(fileName: string): Promise<StreamableFile> {
    const fullPath = this.resolveSafePdfPath(fileName);
    if (!existsSync(fullPath)) {
      throw new NotFoundException({
        code: 'COLLECTION_PDF_NOT_FOUND',
        message: `PDF "${fileName}" was not found in the E-Collection folder.`,
      });
    }

    const stat = await fs.stat(fullPath);
    return new StreamableFile(createReadStream(fullPath), {
      type: 'application/pdf',
      length: stat.size,
      disposition: `inline; filename="${encodeURIComponent(path.basename(fullPath))}"`,
    });
  }
}
