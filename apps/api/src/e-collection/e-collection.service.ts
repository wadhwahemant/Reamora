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

  private getUserCollectionDir(userId: string): string {
    const trimmed = userId.trim();
    if (!/^[0-9a-zA-Z_-]{1,128}$/.test(trimmed)) {
      throw new BadRequestException({
        code: 'INVALID_USER_ID',
        message: 'Invalid user identifier.',
      });
    }
    const usersRoot = path.resolve(this.collectionDir, 'users');
    const resolved = path.resolve(usersRoot, trimmed);
    const rootWithSep = usersRoot.endsWith(path.sep) ? usersRoot : `${usersRoot}${path.sep}`;
    if (!resolved.startsWith(rootWithSep)) {
      throw new BadRequestException({
        code: 'INVALID_USER_PATH',
        message: 'Invalid user collection directory.',
      });
    }
    return resolved;
  }

  private resolveSafePdfPath(fileName: string, baseDir: string): string {
    if (!isSafePdfFileName(fileName)) {
      throw new BadRequestException({
        code: 'INVALID_PDF_FILENAME',
        message: 'Invalid PDF file name.',
      });
    }
    const cleanName = path.basename(fileName.trim());
    const resolved = path.resolve(baseDir, cleanName);
    const dirWithSep = baseDir.endsWith(path.sep) ? baseDir : `${baseDir}${path.sep}`;

    if (!resolved.startsWith(dirWithSep)) {
      throw new BadRequestException({
        code: 'INVALID_PDF_PATH',
        message: 'PDF file path must stay inside the collections directory.',
      });
    }

    return resolved;
  }

  private findReadablePdfPath(
    userId: string,
    fileName: string,
    userRole?: 'USER' | 'ADMIN',
  ): string | null {
    const userDir = this.getUserCollectionDir(userId);
    const userPath = this.resolveSafePdfPath(fileName, userDir);
    if (existsSync(userPath)) {
      return userPath;
    }

    if (userRole === 'ADMIN') {
      const adminPath = this.resolveSafePdfPath(fileName, this.collectionDir);
      if (existsSync(adminPath)) {
        return adminPath;
      }
    }

    return null;
  }

  private async readPdfNamesInDir(dirPath: string): Promise<string[]> {
    if (!existsSync(dirPath)) return [];
    const entries = await fs.readdir(dirPath, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isFile() && isSafePdfFileName(entry.name))
      .map((entry) => entry.name)
      .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
  }

  async listCollectionPdfs(
    userId: string,
    userRole?: 'USER' | 'ADMIN',
  ): Promise<ListECollectionResponse> {
    const userDir = this.getUserCollectionDir(userId);
    await fs.mkdir(userDir, { recursive: true });

    const userPdfNames = await this.readPdfNamesInDir(userDir);
    const adminPdfNames =
      userRole === 'ADMIN' ? await this.readPdfNamesInDir(this.collectionDir) : [];

    const pdfCandidates: Array<{ fileName: string; fullPath: string }> = [];
    const seen = new Set<string>();

    for (const fileName of userPdfNames) {
      seen.add(fileName.toLowerCase());
      pdfCandidates.push({
        fileName,
        fullPath: this.resolveSafePdfPath(fileName, userDir),
      });
    }
    for (const fileName of adminPdfNames) {
      if (!seen.has(fileName.toLowerCase())) {
        pdfCandidates.push({
          fileName,
          fullPath: this.resolveSafePdfPath(fileName, this.collectionDir),
        });
      }
    }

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

    if (this.prisma.isDatabaseConfigured() && pdfCandidates.length > 0) {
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
    for (const { fileName, fullPath } of pdfCandidates) {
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
      folderPath: userDir,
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

    const userDir = this.getUserCollectionDir(userId);
    await fs.mkdir(userDir, { recursive: true });
    const destination = this.resolveSafePdfPath(finalFileName, userDir);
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
    userRole?: 'USER' | 'ADMIN',
  ): Promise<ParseECollectionResponse> {
    const fullPath = this.findReadablePdfPath(userId, fileName, userRole);
    if (!fullPath) {
      throw new NotFoundException({
        code: 'COLLECTION_PDF_NOT_FOUND',
        message: `PDF "${fileName}" was not found in your E-Collection folder.`,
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

    const safeFileName = path.basename(fullPath);
    const existing = this.prisma.isDatabaseConfigured()
      ? await this.prisma.book.findFirst({
          where: {
            userId,
            isDeleted: false,
            fileName: { equals: safeFileName, mode: 'insensitive' },
          },
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            title: true,
            language: true,
            processingStatus: true,
            _count: { select: { textSegments: true } },
          },
        })
      : null;

    if (existing) {
      if (
        !input.forceReparse &&
        existing.processingStatus === 'READY' &&
        existing._count.textSegments > 0
      ) {
        return {
          alreadyParsed: true,
          bookId: existing.id,
          jobId: null,
          status: 'completed',
          fileName: safeFileName,
          title: existing.title,
          language: existing.language,
        };
      }

      if (!input.forceReparse && existing.processingStatus === 'PROCESSING') {
        const runningJob = await this.prisma.processingJob?.findFirst?.({
          where: {
            userId,
            bookId: existing.id,
            jobType: 'DOCUMENT_PARSING',
            status: 'RUNNING',
          },
          orderBy: { createdAt: 'desc' },
          select: { externalJobId: true },
        });
        if (runningJob?.externalJobId) {
          return {
            alreadyParsed: false,
            bookId: existing.id,
            jobId: runningJob.externalJobId,
            status: 'processing',
            fileName: safeFileName,
            title: existing.title,
            language: existing.language,
          };
        }
      }

      const job = await this.docAiService.submitBookForParsing(
        userId,
        existing.id,
        input.language,
        {
          contentType: input.contentType,
          digitalText: input.digitalText,
        },
      );

      return {
        alreadyParsed: false,
        bookId: existing.id,
        jobId: job.jobId,
        status: job.status,
        fileName: safeFileName,
        title: existing.title,
        language: job.language,
      };
    }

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
      {
        contentType: input.contentType,
        digitalText: input.digitalText,
      },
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

  async streamCollectionPdf(
    userId: string,
    fileName: string,
    userRole?: 'USER' | 'ADMIN',
  ): Promise<StreamableFile> {
    const fullPath = this.findReadablePdfPath(userId, fileName, userRole);
    if (!fullPath) {
      throw new NotFoundException({
        code: 'COLLECTION_PDF_NOT_FOUND',
        message: `PDF "${fileName}" was not found in your E-Collection folder.`,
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
