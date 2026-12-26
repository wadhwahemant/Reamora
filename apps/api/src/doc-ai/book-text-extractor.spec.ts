import { BadRequestException } from '@nestjs/common';
import { BooksService } from '../books/books.service.js';
import { extractEpubBook, extractTxtBook } from './book-text-extractor.util.js';

/**
 * Minimal uncompressed (STORE) ZIP builder for testing EPUB extraction without external deps.
 */
function buildTestZip(entries: Array<{ name: string; content: string }>): Buffer {
  const localChunks: Buffer[] = [];
  const centralChunks: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const dataBuf = Buffer.from(entry.content, 'utf8');

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 8); // compression: 0 (STORE)
    localHeader.writeUInt32LE(dataBuf.length, 18);
    localHeader.writeUInt32LE(dataBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);

    localChunks.push(localHeader, nameBuf, dataBuf);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 10); // compression: 0 (STORE)
    centralHeader.writeUInt32LE(dataBuf.length, 20);
    centralHeader.writeUInt32LE(dataBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt32LE(offset, 42);

    centralChunks.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + dataBuf.length;
  }

  const centralSize = centralChunks.reduce((sum, b) => sum + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...localChunks, ...centralChunks, eocd]);
}

describe('EPUB, TXT, and PDF Upload & Extraction', () => {
  it('extracts metadata, chapters, and readable paragraphs from an EPUB archive', () => {
    const epubBuffer = buildTestZip([
      {
        name: 'META-INF/container.xml',
        content:
          '<?xml version="1.0"?><container version="1.0"><rootfiles><rootfile full-path="OEBPS/content.opf"/></rootfiles></container>',
      },
      {
        name: 'OEBPS/content.opf',
        content: `<?xml version="1.0"?>
          <package>
            <metadata>
              <dc:title>The Starlight Almanac</dc:title>
              <dc:creator>Elena Vance</dc:creator>
              <dc:language>en-IN</dc:language>
            </metadata>
            <manifest>
              <item id="ch1" href="ch1.xhtml" media-type="application/xhtml+xml"/>
              <item id="ch2" href="ch2.xhtml" media-type="application/xhtml+xml"/>
            </manifest>
            <spine>
              <itemref idref="ch1"/>
              <itemref idref="ch2"/>
            </spine>
          </package>`,
      },
      {
        name: 'OEBPS/ch1.xhtml',
        content:
          '<html><body><h1>Chapter One: Harbor</h1><p>The tide rose quietly under the lantern.</p><p>Waves touched the stone pier.</p></body></html>',
      },
      {
        name: 'OEBPS/ch2.xhtml',
        content:
          '<html><body><h2>Chapter Two: Horizon</h2><p>Dawn arrived with salt &amp; light.</p></body></html>',
      },
    ]);

    const extracted = extractEpubBook(epubBuffer, 'fallback');
    expect(extracted.title).toBe('The Starlight Almanac');
    expect(extracted.author).toBe('Elena Vance');
    expect(extracted.language).toBe('en-IN');
    expect(extracted.sectionCount).toBe(2);
    expect(extracted.segments.some((s) => s.text.includes('tide rose quietly'))).toBe(true);
    expect(extracted.segments.some((s) => s.text.includes('salt & light'))).toBe(true);
  });

  it('extracts paragraphs and synthetic page numbers from TXT files', () => {
    const txtBuffer = Buffer.from(
      'Chapter 1\n\nFirst paragraph of the plain text book.\n\nSecond paragraph follows cleanly.',
      'utf8',
    );
    const extracted = extractTxtBook(txtBuffer, 'Plain Novel');
    expect(extracted.title).toBe('Plain Novel');
    expect(extracted.segments.length).toBeGreaterThanOrEqual(2);
    expect(extracted.segments[0].pageNumber).toBe(1);
  });

  it('validates PDF, EPUB, and TXT uploads in BooksService.uploadBookFile and rejects unsupported files', async () => {
    const uploadBookPdf = vi.fn().mockResolvedValue({
      storageKey: 'private/users/u/books/b/file',
    });
    const createMock = vi.fn().mockImplementation(async ({ data }) => ({
      ...data,
      description: null,
      isbn: null,
      publisher: null,
      coverUrl: null,
      totalPages: null,
      processingStatus: 'UPLOADED',
      processingError: null,
      accessTier: 'FREE',
      createdAt: new Date(),
      updatedAt: new Date(),
    }));

    const service = new BooksService(
      {
        ensureConfigured: vi.fn(),
        book: { create: createMock },
      } as never,
      {
        uploadBookPdf,
        deleteObject: vi.fn().mockResolvedValue(undefined),
      } as never,
    );

    const userId = '11111111-1111-4111-8111-111111111111';

    // 1. Valid PDF
    await service.uploadBookFile(
      userId,
      {
        originalname: 'sample.pdf',
        mimetype: 'application/pdf',
        size: 16,
        buffer: Buffer.from('%PDF-1.4 content'),
      },
      { language: 'en-IN' },
    );
    expect(uploadBookPdf).toHaveBeenLastCalledWith(
      expect.objectContaining({ contentType: 'application/pdf' }),
    );

    // 2. Valid EPUB
    const validEpubZip = buildTestZip([
      { name: 'mimetype', content: 'application/epub+zip' },
    ]);
    await service.uploadBookFile(
      userId,
      {
        originalname: 'novel.epub',
        mimetype: 'application/epub+zip',
        size: validEpubZip.length,
        buffer: validEpubZip,
      },
      { language: 'en-IN' },
    );
    expect(uploadBookPdf).toHaveBeenLastCalledWith(
      expect.objectContaining({ contentType: 'application/epub+zip' }),
    );

    // 3. Valid TXT
    await service.uploadBookFile(
      userId,
      {
        originalname: 'notes.txt',
        mimetype: 'text/plain',
        size: 20,
        buffer: Buffer.from('Readable text content', 'utf8'),
      },
      { language: 'en-IN' },
    );
    expect(uploadBookPdf).toHaveBeenLastCalledWith(
      expect.objectContaining({ contentType: 'text/plain' }),
    );

    // 4. Unsupported extension
    await expect(
      service.uploadBookFile(
        userId,
        {
          originalname: 'doc.docx',
          mimetype: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          size: 10,
          buffer: Buffer.from('PK\x03\x04'),
        },
        { language: 'en-IN' },
      ),
    ).rejects.toThrow(BadRequestException);
  });
});
