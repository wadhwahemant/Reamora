import { BadRequestException } from '@nestjs/common';
import {
  extractEpubBook,
  extractTxtBook,
  generateFallbackCoverSvg,
  inspectBookFile,
  normalizeAuthorDisplayName,
} from '../doc-ai/book-text-extractor.util.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../storage/storage.service.js';
import type { StorageProvider } from '../storage/storage.types.js';
import { BooksService } from './books.service.js';

function buildStoredZip(files: Array<{ name: string; data: Buffer }>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBuf = Buffer.from(file.name, 'utf8');
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(0, 8); // stored
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(0, 14);
    localHeader.writeUInt32LE(file.data.length, 18);
    localHeader.writeUInt32LE(file.data.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, file.data);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(0, 16);
    centralHeader.writeUInt32LE(file.data.length, 20);
    centralHeader.writeUInt32LE(file.data.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + file.data.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

function buildMinimalEpub(options: {
  title?: string;
  author?: string;
  language?: string;
  includeCover?: boolean;
}): Buffer {
  const pngHeader = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    0x49, 0x48, 0x44, 0x52,
  ]);
  const opf = `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    ${options.title ? `<dc:title>${options.title}</dc:title>` : ''}
    ${options.author ? `<dc:creator>${options.author}</dc:creator>` : ''}
    ${options.language ? `<dc:language>${options.language}</dc:language>` : ''}
    ${options.includeCover ? '<meta name="cover" content="cover-img" />' : ''}
  </metadata>
  <manifest>
    ${options.includeCover ? '<item id="cover-img" href="images/cover.png" media-type="image/png" properties="cover-image" />' : ''}
    <item id="ch1" href="ch1.xhtml" media-type="application/xhtml+xml" />
  </manifest>
  <spine><itemref idref="ch1" /></spine>
</package>`;

  const files: Array<{ name: string; data: Buffer }> = [
    { name: 'mimetype', data: Buffer.from('application/epub+zip', 'utf8') },
    {
      name: 'META-INF/container.xml',
      data: Buffer.from(
        '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
        'utf8',
      ),
    },
    { name: 'OEBPS/content.opf', data: Buffer.from(opf, 'utf8') },
    {
      name: 'OEBPS/ch1.xhtml',
      data: Buffer.from(
        '<html><body><h1>Chapter One</h1><p>It was a dark and stormy night.</p></body></html>',
        'utf8',
      ),
    },
  ];

  if (options.includeCover) {
    files.push({ name: 'OEBPS/images/cover.png', data: pngHeader });
  }

  return buildStoredZip(files);
}

function makeStorageMock(): StorageService {
  const provider: StorageProvider = {
    providerName: 'mock-storage',
    isConfigured: () => true,
    uploadObject: vi.fn().mockImplementation(async ({ key }) => ({
      storageKey: key,
      fullPath: key,
      provider: 'mock-storage',
    })),
    createSignedUploadUrl: vi.fn().mockResolvedValue({
      signedUrl: 'https://storage.local/up',
      storageKey: 'k',
      token: 't',
      expiresInSeconds: 300,
    }),
    createSignedDownloadUrl: vi.fn().mockImplementation(async ({ key }) => ({
      downloadUrl: `https://storage.local/signed/${encodeURIComponent(key)}`,
      storageKey: key,
      expiresAt: new Date(Date.now() + 900_000).toISOString(),
    })),
    downloadObject: vi.fn(),
    streamObject: vi.fn(),
    deleteObject: vi.fn().mockResolvedValue(undefined),
    deleteObjects: vi.fn().mockResolvedValue(undefined),
  };
  return new StorageService(provider);
}

describe('Complete Book Upload, Metadata Extraction & Cover Persistence', () => {
  const userId = '11111111-1111-4111-8111-111111111111';

  it('extracts title, author, language, and embedded cover from EPUB even with generic MIME type', () => {
    const epubBuf = buildMinimalEpub({
      title: 'Frankenstein',
      author: 'Mary Shelley',
      language: 'en',
      includeCover: true,
    });

    const meta = inspectBookFile(epubBuf, 'pg84-images-3.epub');
    expect(meta.format).toBe('EPUB');
    expect(meta.title).toBe('Frankenstein');
    expect(meta.author).toBe('Mary Shelley');
    expect(meta.language).toBe('en');
    expect(meta.cover?.source).toBe('embedded');
    expect(meta.cover?.mimeType).toBe('image/png');

    const extracted = extractEpubBook(epubBuf, 'pg84 images 3');
    expect(extracted.title).toBe('Frankenstein');
    expect(extracted.author).toBe('Mary Shelley');
    expect(extracted.segments.length).toBeGreaterThan(0);
  });

  it('handles EPUB without embedded cover or metadata and generates fallback cover', () => {
    const epubBuf = buildMinimalEpub({ includeCover: false });
    const meta = inspectBookFile(epubBuf, 'mystery-file.epub');
    expect(meta.title).toBeNull();
    expect(meta.author).toBeNull();
    expect(meta.cover).toBeNull();

    const fallback = generateFallbackCoverSvg({
      title: 'Mystery File',
      author: null,
      format: 'EPUB',
    });
    expect(fallback.mimeType).toBe('image/svg+xml');
    expect(fallback.buffer.toString('utf8')).toContain('Mystery File');
  });

  it('extracts PDF metadata, detects encrypted PDFs, and flags image-only PDFs', () => {
    const pdfWithMeta = Buffer.from(
      '%PDF-1.4\n1 0 obj << /Title (The Time Machine) /Author (H. G. Wells) >> endobj\n2 0 obj << /Type /Pages /Count 12 >> endobj\nBT /F1 12 Tf (Hello) Tj ET\n%%EOF',
      'latin1',
    );
    const meta = inspectBookFile(pdfWithMeta, 'raw-scan-01.pdf');
    expect(meta.format).toBe('PDF');
    expect(meta.title).toBe('The Time Machine');
    expect(meta.author).toBe('H. G. Wells');
    expect(meta.pageCount).toBe(12);
    expect(meta.hasExtractableText).toBe(true);

    const pdfNoMetaNoText = Buffer.from(
      '%PDF-1.4\n1 0 obj << /Type /Pages /Count 3 >> endobj\n%%EOF',
      'latin1',
    );
    const noMeta = inspectBookFile(pdfNoMetaNoText, 'scan.pdf');
    expect(noMeta.title).toBeNull();
    expect(noMeta.author).toBeNull();
    expect(noMeta.hasExtractableText).toBe(false);

    const encryptedPdf = Buffer.from(
      '%PDF-1.4\n1 0 obj << /Encrypt 2 0 R >> endobj\n%%EOF',
      'latin1',
    );
    expect(() => inspectBookFile(encryptedPdf, 'locked.pdf')).toThrow(BadRequestException);
  });

  it('extracts TXT metadata when present and never invents an author when absent', () => {
    const txtWithHeader = Buffer.from(
      'Title: Notes from Underground\nAuthor: Fyodor Dostoevsky\nLanguage: en\n\nI am a sick man.',
      'utf8',
    );
    const parsedWithHeader = extractTxtBook(txtWithHeader, 'notes');
    expect(parsedWithHeader.title).toBe('Notes from Underground');
    expect(parsedWithHeader.author).toBe('Fyodor Dostoevsky');
    expect(parsedWithHeader.language).toBe('en');

    const plainTxt = Buffer.from('Just a plain story without headers.', 'utf8');
    const parsedPlain = extractTxtBook(plainTxt, 'My Story');
    expect(parsedPlain.title).toBe('My Story');
    expect(parsedPlain.author).toBeNull();
  });

  it('rejects invalid files renamed to .epub, .pdf, or .txt', async () => {
    const prisma = { ensureConfigured: vi.fn() } as unknown as PrismaService;
    const service = new BooksService(prisma, makeStorageMock());

    expect(() =>
      service.inspectBookUpload({
        originalname: 'fake.pdf',
        mimetype: 'application/pdf',
        size: 16,
        buffer: Buffer.from('not-a-pdf-content'),
      }),
    ).toThrow(BadRequestException);

    expect(() =>
      service.inspectBookUpload({
        originalname: 'fake.epub',
        mimetype: 'application/epub+zip',
        size: 16,
        buffer: Buffer.from('not-a-zip-archive'),
      }),
    ).toThrow(BadRequestException);

    expect(() =>
      service.inspectBookUpload({
        originalname: 'fake.txt',
        mimetype: 'text/plain',
        size: 8,
        buffer: Buffer.from([0x00, 0x01, 0x02, 0x03]),
      }),
    ).toThrow(BadRequestException);
  });

  it('persists EPUB metadata + cover in storage, accepts application/octet-stream, deduplicates retries, and signs coverUrl in listBooks', async () => {
    const epubBuf = buildMinimalEpub({
      title: 'Frankenstein',
      author: 'Mary Shelley',
      language: 'en',
      includeCover: true,
    });
    const storage = makeStorageMock();
    const now = new Date('2026-12-26T00:00:00.000Z');
    let savedRow: Record<string, unknown> | null = null;

    const prisma = {
      ensureConfigured: vi.fn(),
      book: {
        findFirst: vi.fn().mockImplementation(async () => savedRow),
        create: vi.fn().mockImplementation(async ({ data }) => {
          savedRow = {
            ...data,
            description: data.description ?? null,
            isbn: null,
            publisher: data.publisher ?? null,
            processingStatus: 'UPLOADED',
            processingError: null,
            accessTier: 'FREE',
            isDeleted: false,
            createdAt: now,
            updatedAt: now,
          };
          return savedRow;
        }),
        findMany: vi.fn().mockImplementation(async () => (savedRow ? [savedRow] : [])),
        count: vi.fn().mockResolvedValue(1),
      },
      $transaction: vi.fn().mockImplementation(async (ops: Promise<unknown>[]) => Promise.all(ops)),
    } as unknown as PrismaService;

    const service = new BooksService(prisma, storage);

    const uploaded = await service.uploadBookFile(
      userId,
      {
        originalname: 'pg84-images-3.epub',
        mimetype: 'application/octet-stream',
        size: epubBuf.length,
        buffer: epubBuf,
      },
      { language: 'en-IN' },
    );

    expect(uploaded.title).toBe('Frankenstein');
    expect(uploaded.author).toBe('Mary Shelley');
    expect(uploaded.format).toBe('EPUB');
    expect(uploaded.fileName).toBe('pg84-images-3.epub');
    expect(uploaded.coverUrl).toContain('https://storage.local/signed/');

    // Mark as READY and retry identical upload -> deduplicated without creating duplicate Book
    savedRow!.processingStatus = 'READY';
    const retried = await service.uploadBookFile(
      userId,
      {
        originalname: 'pg84-images-3.epub',
        mimetype: 'application/epub+zip',
        size: epubBuf.length,
        buffer: epubBuf,
      },
      { language: 'en-IN' },
    );
    expect(retried.id).toBe(uploaded.id);
    expect(prisma.book.create).toHaveBeenCalledTimes(1);

    // Library listing returns signed cover URL and real metadata
    const listed = await service.listBooks(userId, { page: 1, limit: 20, sort: 'recent' });
    expect(listed.books[0]?.title).toBe('Frankenstein');
    expect(listed.books[0]?.author).toBe('Mary Shelley');
    expect(listed.books[0]?.coverUrl).toContain('https://storage.local/signed/');
  });

  it('rolls back uploaded storage file when database insert fails', async () => {
    const storage = makeStorageMock();
    const deleteSpy = vi.spyOn(storage, 'deleteObject').mockResolvedValue(undefined);
    const prisma = {
      ensureConfigured: vi.fn(),
      book: {
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockRejectedValue(new Error('DB write failure')),
      },
    } as unknown as PrismaService;

    const service = new BooksService(prisma, storage);
    const txtBuf = Buffer.from('Title: Test\n\nBody text.', 'utf8');

    await expect(
      service.uploadBookFile(
        userId,
        {
          originalname: 'test.txt',
          mimetype: 'text/plain',
          size: txtBuf.length,
          buffer: txtBuf,
        },
        { language: 'en-IN' },
      ),
    ).rejects.toThrow('DB write failure');

    expect(deleteSpy).toHaveBeenCalledTimes(1);
  });

  it('normalizes author display names without hardcoding and updates metadata via updateBookMetadata', async () => {
    expect(normalizeAuthorDisplayName('Shelley, Mary')).toBe('Mary Shelley');
    expect(normalizeAuthorDisplayName('Mary Wollstonecraft Shelley (1797-1851)')).toBe(
      'Mary Wollstonecraft Shelley',
    );
    expect(normalizeAuthorDisplayName('Martin Luther King, Jr.')).toBe(
      'Martin Luther King, Jr.',
    );

    const storage = makeStorageMock();
    const now = new Date('2026-12-26T00:00:00.000Z');
    const existingRow = {
      id: 'book-edit-1',
      userId,
      title: 'Frankenstein; or, The Modern Prometheus',
      author: 'Mary Wollstonecraft Shelley',
      description: null,
      isbn: null,
      publisher: null,
      language: 'en-IN',
      coverUrl: `private/users/${userId}/covers/book-edit-1/cover.svg`,
      originalFileKey: `private/users/${userId}/books/book-edit-1/pg84.epub`,
      fileName: 'pg84.epub',
      fileSize: BigInt(1000),
      totalPages: 10,
      processingStatus: 'READY',
      processingError: null,
      accessTier: 'FREE',
      isDeleted: false,
      createdAt: now,
      updatedAt: now,
    };

    const prisma = {
      ensureConfigured: vi.fn(),
      book: {
        findFirst: vi.fn().mockResolvedValue(existingRow),
        update: vi.fn().mockImplementation(async ({ data }) => ({
          ...existingRow,
          ...data,
        })),
      },
    } as unknown as PrismaService;

    const service = new BooksService(prisma, storage);
    const updated = await service.updateBookMetadata(userId, 'book-edit-1', {
      title: 'Frankenstein',
      author: 'Mary Shelley',
    });

    expect(updated.title).toBe('Frankenstein');
    expect(updated.author).toBe('Mary Shelley');
    expect(updated.coverUrl).toContain('https://storage.local/signed/');
  });
});
