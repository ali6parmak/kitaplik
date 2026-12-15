import { randomUUID } from 'node:crypto';
import { homedir } from 'node:os';
import { existsSync, statSync } from 'node:fs';
import { access, open, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import express, {
  type ErrorRequestHandler,
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';
import multer from 'multer';
import {
  COVER_DIR,
  DATA_FILE,
  DIST_DIR,
  PDF_DIR,
  ensureDataDirs,
} from './paths';
import {
  DEFAULT_BOOK_PAGE_SIZE,
  DEFAULT_COVER_COLOR,
  DEFAULT_LIBRARY_ID,
  DEFAULT_LINE_HEIGHT,
  DEFAULT_PARAGRAPH_SPACING,
  MAX_ANNOTATION_NOTE_LENGTH,
  MAX_ANNOTATION_RECTS,
  MAX_ANNOTATION_TEXT_LENGTH,
  type AnnotationRect,
  type BookDetail,
  type BookPageSize,
  type CoverColor,
  type Library,
  type LineHeightValue,
  type ParagraphSpacingValue,
  type PdfAnnotation,
  isAnnotationColor,
  isBookPageSize,
  isCoverColor,
  isLineHeightValue,
  isParagraphSpacingValue,
  type UploadResult,
} from '../shared/types';
import { LibraryStore, toBookDetail, toBookMeta, type StoredBook } from './store';
import { cleanLine, sanitizeBookContent } from './content';
import { inspectPdf, PdfInspectionError, renderPdfCover } from './pdf-tools';
import { ChromiumUnavailableError, renderBookPdf } from './pdf-export';

const PORT = Number.parseInt(process.env.PORT ?? '', 10) || 3001;
const HOST = process.env.HOST?.trim() || '127.0.0.1';

const MAX_PDF_BYTES = 200 * 1024 * 1024;
const MAX_PDFS_PER_UPLOAD = 20;
const MAX_WRITTEN_CONTENT_CHARS = 1_500_000;

class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

type AsyncRoute = (req: Request, res: Response, next: NextFunction) => Promise<void>;

function asyncRoute(handler: AsyncRoute): RequestHandler {
  return (req, res, next) => {
    handler(req, res, next).catch(next);
  };
}

function cleanTitle(value: unknown): string {
  if (typeof value !== 'string') throw new HttpError(400, 'Kitabına bir isim ver.');
  const title = cleanLine(value, 180);
  if (!title) throw new HttpError(400, 'Kitabına bir isim ver.');
  return title;
}

function cleanAuthor(value: unknown): string {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') throw new HttpError(400, 'Yazar adı geçerli bir metin olmalı.');
  return cleanLine(value, 120);
}

function cleanCoverColor(value: unknown): CoverColor {
  if (value === undefined || value === null) return DEFAULT_COVER_COLOR;
  if (!isCoverColor(value)) throw new HttpError(400, 'Bu kapak rengi bilinmiyor.');
  return value;
}

function cleanWrittenContent(value: unknown): string {
  if (typeof value !== 'string') throw new HttpError(400, 'Kitap metni geçerli bir metin olmalı.');
  if (value.length > MAX_WRITTEN_CONTENT_CHARS) {
    throw new HttpError(413, 'Kitap metni çok büyük. Biraz kısaltıp tekrar dene.');
  }
  return sanitizeBookContent(value);
}

function expectObjectBody(req: Request): Record<string, unknown> {
  const body: unknown = req.body;
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new HttpError(400, 'İstek gövdesi geçersiz.');
  }
  return body as Record<string, unknown>;
}

function safeName(name: string): string {
  return path.basename(name);
}

function routeIdFrom(req: Request): string {
  const value = req.params.id;
  return Array.isArray(value) ? (value[0] ?? '') : (value ?? '');
}

async function hasPdfHeader(filePath: string): Promise<boolean> {
  const handle = await open(filePath, 'r');
  try {
    const buffer = Buffer.alloc(1024);
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
    return buffer.subarray(0, bytesRead).includes(Buffer.from('%PDF-', 'latin1'));
  } finally {
    await handle.close();
  }
}

function imageExtension(buffer: Buffer): 'jpg' | 'png' | 'webp' | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpg';
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'png';
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('latin1') === 'RIFF' &&
    buffer.subarray(8, 12).toString('latin1') === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

ensureDataDirs();
const store = new LibraryStore(DATA_FILE);

function cleanLibraryName(value: unknown): string {
  if (typeof value !== 'string') throw new HttpError(400, 'Kütüphaneye bir ad ver.');
  const name = cleanLine(value, 60);
  if (!name) throw new HttpError(400, 'Kütüphaneye bir ad ver.');
  return name;
}

function resolveLibraryId(value: unknown, useDefaultWhenMissing: boolean): string {
  if (value === undefined || value === null || value === '') {
    if (useDefaultWhenMissing) return DEFAULT_LIBRARY_ID;
    throw new HttpError(400, 'Kütüphane seçilmedi.');
  }
  if (typeof value !== 'string') throw new HttpError(400, 'Kütüphane kimliği geçersiz.');
  if (!store.getLibrary(value)) throw new HttpError(400, 'Kütüphane bulunamadı.');
  return value;
}

function cleanLineHeight(value: unknown, fallback?: LineHeightValue): LineHeightValue {
  if (value === undefined || value === null) {
    if (fallback !== undefined) return fallback;
    throw new HttpError(400, 'Satır aralığı seçilmedi.');
  }
  if (!isLineHeightValue(value)) {
    throw new HttpError(400, 'Satır aralığı 0.8 ile 3 arasında bir sayı olmalı.');
  }
  return value;
}

function cleanParagraphSpacing(
  value: unknown,
  fallback?: ParagraphSpacingValue,
): ParagraphSpacingValue {
  if (value === undefined || value === null) {
    if (fallback !== undefined) return fallback;
    throw new HttpError(400, 'Paragraf aralığı seçilmedi.');
  }
  if (!isParagraphSpacingValue(value)) {
    throw new HttpError(400, 'Paragraf aralığı 0 ile 2 arasında bir sayı olmalı.');
  }
  return value;
}

function cleanBookPageSize(value: unknown, fallback?: BookPageSize): BookPageSize {
  if (value === undefined || value === null) {
    if (fallback !== undefined) return fallback;
    throw new HttpError(400, 'Sayfa boyutu seçilmedi.');
  }
  if (!isBookPageSize(value)) {
    throw new HttpError(400, 'Sayfa boyutu A4 veya A5 olmalı.');
  }
  return value;
}

function cleanAnnotationExcerpt(value: unknown): string {
  if (typeof value !== 'string') {
    throw new HttpError(400, 'Vurgulamak için önce bir metin seç.');
  }
  const text = cleanLine(value, MAX_ANNOTATION_TEXT_LENGTH);
  if (!text) throw new HttpError(400, 'Vurgulamak için önce bir metin seç.');
  return text;
}

function cleanAnnotationNote(value: unknown, required: boolean): string | null {
  if (value === undefined || value === null) {
    if (required) throw new HttpError(400, 'Notuna bir şeyler yaz.');
    return null;
  }
  if (typeof value !== 'string') {
    throw new HttpError(400, 'Not geçerli bir metin olmalı.');
  }
  const note = value
    // eslint-disable-next-line no-control-regex
    .replace(/\r\n?/g, '\n')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .trim();
  if (!note) {
    if (required) throw new HttpError(400, 'Notuna bir şeyler yaz.');
    return null;
  }
  if (note.length > MAX_ANNOTATION_NOTE_LENGTH) {
    throw new HttpError(413, `Not en fazla ${MAX_ANNOTATION_NOTE_LENGTH} karakter olabilir.`);
  }
  return note;
}

function cleanAnnotationRects(value: unknown): AnnotationRect[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new HttpError(400, 'Vurgu alanı bulunamadı.');
  }
  if (value.length > MAX_ANNOTATION_RECTS) {
    throw new HttpError(400, 'Seçim çok dağınık. Daha kısa bir bölüm seç.');
  }

  const round = (number: number) => Math.round(number * 10000) / 10000;

  return value.map((item) => {
    if (typeof item !== 'object' || item === null) {
      throw new HttpError(400, 'Vurgu konumu geçersiz.');
    }
    const record = item as Record<string, unknown>;
    const { x, y, width, height } = record;
    const valid =
      typeof x === 'number' &&
      typeof y === 'number' &&
      typeof width === 'number' &&
      typeof height === 'number' &&
      Number.isFinite(x) &&
      Number.isFinite(y) &&
      Number.isFinite(width) &&
      Number.isFinite(height);

    if (
      !valid ||
      x < -0.002 ||
      y < -0.002 ||
      width <= 0 ||
      height <= 0 ||
      x + width > 1.002 ||
      y + height > 1.002
    ) {
      throw new HttpError(400, 'Vurgu konumu geçersiz.');
    }

    const left = Math.min(1, Math.max(0, x));
    const top = Math.min(1, Math.max(0, y));
    const right = Math.min(1, left + width);
    const bottom = Math.min(1, top + height);
    if (right - left <= 0.0005 || bottom - top <= 0.0005) {
      throw new HttpError(400, 'Vurgu konumu geçersiz.');
    }

    return {
      x: round(left),
      y: round(top),
      width: round(right - left),
      height: round(bottom - top),
    };
  });
}

function annotationIdFrom(req: Request): string {
  const value = req.params.annotationId;
  return Array.isArray(value) ? (value[0] ?? '') : (value ?? '');
}

function suggestedExportFilename(title: string): string {
  const cleaned = title
    // eslint-disable-next-line no-control-regex
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[. ]+|[. ]+$/g, '')
    .slice(0, 80)
    .trim();
  return `${cleaned || 'kitap'}.pdf`;
}

function resolveExportPath(value: unknown, title: string): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new HttpError(400, 'Dışa aktarılacak dosya yolunu yaz.');
  }

  let raw = value.trim();
  if (raw === '~') raw = homedir();
  else if (raw.startsWith('~/') || raw.startsWith('~\\')) {
    raw = path.join(homedir(), raw.slice(2));
  }
  if (!path.isAbsolute(raw)) raw = path.join(homedir(), raw);

  let resolved = path.resolve(raw);
  let isDirectory = raw.endsWith('/') || raw.endsWith('\\');
  if (!isDirectory) {
    try {
      isDirectory = existsSync(resolved) && statSync(resolved).isDirectory();
    } catch {
      isDirectory = false;
    }
  }

  if (isDirectory) {
    resolved = path.join(resolved, suggestedExportFilename(title));
  } else {
    const extension = path.extname(resolved);
    if (!extension) resolved = `${resolved}.pdf`;
    else if (extension.toLowerCase() !== '.pdf') {
      throw new HttpError(400, 'Dışa aktarılan dosya .pdf uzantılı olmalı.');
    }
  }

  const directory = path.dirname(resolved);
  let directoryExists = false;
  try {
    directoryExists = statSync(directory).isDirectory();
  } catch {
    directoryExists = false;
  }
  if (!directoryExists) throw new HttpError(400, `Klasör bulunamadı: ${directory}`);
  return resolved;
}

function printPageUrl(bookId: string): string {
  const configured = process.env.KITAPLIK_APP_URL?.trim();
  if (configured) {
    return `${configured.replace(/\/+$/, '')}/print/${encodeURIComponent(bookId)}`;
  }
  const host = !HOST || HOST === '0.0.0.0' || HOST === '::' ? '127.0.0.1' : HOST;
  const authority = host.includes(':') && !host.startsWith('[') ? `[${host}]` : host;
  return `http://${authority}:${PORT}/print/${encodeURIComponent(bookId)}`;
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '4mb' }));
app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, callback) => callback(null, PDF_DIR),
    filename: (_req, _file, callback) => callback(null, `${randomUUID()}.pdf`),
  }),
  defParamCharset: 'utf8',
  limits: { fileSize: MAX_PDF_BYTES, files: MAX_PDFS_PER_UPLOAD },
  fileFilter: (_req, file, callback) => {
    const looksLikePdf = /\.pdf$/i.test(file.originalname) || file.mimetype === 'application/pdf';
    if (!looksLikePdf) {
      callback(new HttpError(400, `“${cleanLine(file.originalname, 80)}” bir PDF değil.`));
      return;
    }
    callback(null, true);
  },
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, name: 'kitaplik' });
});

app.get('/api/libraries', (_req, res) => {
  res.json({ libraries: store.listLibraries() });
});

app.post(
  '/api/libraries',
  asyncRoute(async (req, res) => {
    const body = expectObjectBody(req);
    const name = cleanLibraryName(body.name);
    if (store.findLibraryByName(name)) {
      throw new HttpError(409, `“${name}” adında bir kütüphane zaten var.`);
    }

    const now = new Date().toISOString();
    const library: Library = {
      id: randomUUID(),
      name,
      createdAt: now,
      updatedAt: now,
    };

    store.addLibrary(library);
    res.status(201).json({ library });
  }),
);

app.patch(
  '/api/libraries/:id',
  asyncRoute(async (req, res) => {
    const library = store.getLibrary(routeIdFrom(req));
    if (!library) throw new HttpError(404, 'Kütüphane bulunamadı.');

    const body = expectObjectBody(req);
    const name = cleanLibraryName(body.name);
    if (store.findLibraryByName(name, library.id)) {
      throw new HttpError(409, `“${name}” adında bir kütüphane zaten var.`);
    }

    const updated = store.updateLibrary(library.id, (current) => {
      current.name = name;
      current.updatedAt = new Date().toISOString();
    });

    res.json({ library: updated! });
  }),
);

app.delete(
  '/api/libraries/:id',
  asyncRoute(async (req, res) => {
    const library = store.getLibrary(routeIdFrom(req));
    if (!library) throw new HttpError(404, 'Kütüphane bulunamadı.');
    if (library.id === DEFAULT_LIBRARY_ID) {
      throw new HttpError(400, 'Genel kütüphane silinemez.');
    }

    const count = store.countBooksInLibrary(library.id);
    if (count > 0) {
      throw new HttpError(
        409,
        `“${library.name}” kütüphanesinde ${count} kitap var. Önce onları başka bir kütüphaneye taşı.`,
      );
    }

    store.removeLibrary(library.id);
    res.json({ ok: true });
  }),
);

app.get('/api/books', (_req, res) => {
  res.json({ books: store.list().map(toBookMeta) });
});

app.get(
  '/api/books/:id',
  asyncRoute(async (req, res) => {
    const book = store.get(routeIdFrom(req));
    if (!book) throw new HttpError(404, 'Kitap bulunamadı.');
    res.json({ book: toBookDetail(book) });
  }),
);

app.post(
  '/api/books/upload',
  upload.array('files', MAX_PDFS_PER_UPLOAD),
  asyncRoute(async (req, res) => {
    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    if (files.length === 0) throw new HttpError(400, 'Yüklenecek bir PDF seç');

    const uploadBody: Record<string, unknown> =
      typeof req.body === 'object' && req.body !== null
        ? (req.body as Record<string, unknown>)
        : {};

    let libraryId: string;
    try {
      libraryId = resolveLibraryId(uploadBody.libraryId, true);
    } catch (error) {
      await Promise.all(
        files.map((file) => rm(file.path, { force: true }).catch(() => undefined)),
      );
      throw error;
    }

    const created: BookDetail[] = [];
    const errors: UploadResult['errors'] = [];

    for (const file of files) {
      const originalFilename = cleanLine(file.originalname, 255) || 'belge.pdf';
      const fallbackTitle =
        cleanLine(originalFilename.replace(/\.pdf$/i, '').replace(/[_]+/g, ' '), 180) ||
        'İsimsiz PDF';

      try {
        if (!(await hasPdfHeader(file.path))) {
          throw new PdfInspectionError(
            'Bu dosya geçerli bir PDF değil ya da bozuk.',
            'unreadable',
          );
        }

        const metadata = await inspectPdf(file.path);
        const id = randomUUID();
        const now = new Date().toISOString();
        const coverName = `${id}.jpg`;
        const hasCover = await renderPdfCover(file.path, path.join(COVER_DIR, id));

        const book: StoredBook = {
          id,
          kind: 'pdf',
          libraryId,
          title: cleanLine(metadata.title ?? '', 180) || fallbackTitle,
          author: cleanLine(metadata.author ?? '', 120),
          coverColor: DEFAULT_COVER_COLOR,
          createdAt: now,
          updatedAt: now,
          pdfFile: file.filename,
          coverFile: hasCover ? coverName : null,
          pageCount: metadata.pageCount,
          currentPage: 1,
          content: null,
          lineHeight: null,
          paragraphSpacing: null,
          pageSize: null,
          originalFilename,
        };

        store.add(book);
        created.push(toBookDetail(book));
      } catch (error) {
        await rm(file.path, { force: true }).catch(() => undefined);

        if (error instanceof PdfInspectionError) {
          errors.push({ filename: originalFilename, message: error.message });
        } else {
          console.error('[kitaplik] PDF yüklenemedi:', error);
          errors.push({
            filename: originalFilename,
            message: 'Dosya işlenirken beklenmeyen bir sorun oluştu.',
          });
        }
      }
    }

    const result: UploadResult = { books: created, errors };
    res.json(result);
  }),
);

app.post(
  '/api/books',
  asyncRoute(async (req, res) => {
    const body = expectObjectBody(req);
    const now = new Date().toISOString();

    const book: StoredBook = {
      id: randomUUID(),
      kind: 'written',
      libraryId: resolveLibraryId(body.libraryId, true),
      title: cleanTitle(body.title),
      author: cleanAuthor(body.author),
      coverColor: cleanCoverColor(body.coverColor),
      createdAt: now,
      updatedAt: now,
      content: cleanWrittenContent(body.content ?? ''),
      lineHeight: cleanLineHeight(body.lineHeight, DEFAULT_LINE_HEIGHT),
      paragraphSpacing: cleanParagraphSpacing(
        body.paragraphSpacing,
        DEFAULT_PARAGRAPH_SPACING,
      ),
      pageSize: cleanBookPageSize(body.pageSize, DEFAULT_BOOK_PAGE_SIZE),
      pageCount: null,
      currentPage: 1,
      pdfFile: null,
      coverFile: null,
      originalFilename: null,
    };

    store.add(book);
    res.status(201).json({ book: toBookDetail(book) });
  }),
);

app.patch(
  '/api/books/:id',
  asyncRoute(async (req, res) => {
    const book = store.get(routeIdFrom(req));
    if (!book) throw new HttpError(404, 'Kitap bulunamadı.');
    const body = expectObjectBody(req);

    const changes: Partial<StoredBook> = {};

    if ('title' in body) changes.title = cleanTitle(body.title);
    if ('author' in body) changes.author = cleanAuthor(body.author);
    if ('coverColor' in body) changes.coverColor = cleanCoverColor(body.coverColor);
    if ('libraryId' in body) changes.libraryId = resolveLibraryId(body.libraryId, false);

    if ('content' in body) {
      if (book.kind !== 'written') {
        throw new HttpError(400, 'Yalnızca kendi yazdığın kitapların metni düzenlenebilir.');
      }
      changes.content = cleanWrittenContent(body.content);
    }

    if ('lineHeight' in body) {
      if (book.kind !== 'written') {
        throw new HttpError(400, 'Satır aralığı yalnızca kendi yazdığın kitaplar için kaydedilir.');
      }
      changes.lineHeight = cleanLineHeight(body.lineHeight);
    }

    if ('paragraphSpacing' in body) {
      if (book.kind !== 'written') {
        throw new HttpError(
          400,
          'Paragraf aralığı yalnızca kendi yazdığın kitaplar için kaydedilir.',
        );
      }
      changes.paragraphSpacing = cleanParagraphSpacing(body.paragraphSpacing);
    }

    if ('pageSize' in body) {
      if (book.kind !== 'written') {
        throw new HttpError(
          400,
          'Sayfa boyutu yalnızca kendi yazdığın kitaplar için kaydedilir.',
        );
      }
      changes.pageSize = cleanBookPageSize(body.pageSize);
    }

    if ('currentPage' in body) {
      if (book.kind !== 'pdf') {
        throw new HttpError(400, 'Okuma ilerlemesi yalnızca PDF kitaplar için kaydedilir.');
      }
      const page = typeof body.currentPage === 'number' ? body.currentPage : Number.NaN;
      if (!Number.isInteger(page) || page < 1) {
        throw new HttpError(400, 'Geçersiz sayfa numarası.');
      }
      const highestPage = book.pageCount && book.pageCount > 0 ? book.pageCount : page;
      changes.currentPage = Math.min(page, highestPage);
    }

    if ('pageCount' in body) {
      if (book.kind !== 'pdf') {
        throw new HttpError(400, 'Sayfa sayısı yalnızca PDF kitaplar için kaydedilir.');
      }
      const pageCount = typeof body.pageCount === 'number' ? body.pageCount : Number.NaN;
      if (!Number.isInteger(pageCount) || pageCount < 1) {
        throw new HttpError(400, 'Geçersiz sayfa sayısı.');
      }
      changes.pageCount = pageCount;
    }

    if (book.kind === 'pdf' && typeof changes.pageCount === 'number') {
      const existingPage = changes.currentPage ?? book.currentPage ?? 1;
      changes.currentPage = Math.min(existingPage, changes.pageCount);
    }

    if (Object.keys(changes).length === 0) {
      throw new HttpError(400, 'Güncellenecek bir alan gönderilmedi.');
    }

    const updated = store.update(book.id, (current) => {
      Object.assign(current, changes);
      current.updatedAt = new Date().toISOString();
    });

    res.json({ book: toBookDetail(updated!) });
  }),
);

app.delete(
  '/api/books/:id',
  asyncRoute(async (req, res) => {
    const removed = store.remove(routeIdFrom(req));
    if (!removed) throw new HttpError(404, 'Kitap bulunamadı.');

    const filesToRemove = [removed.pdfFile, removed.coverFile].filter(
      (name): name is string => typeof name === 'string' && name.length > 0,
    );

    for (const name of filesToRemove) {
      const folder = name === removed.pdfFile ? PDF_DIR : COVER_DIR;
      await rm(path.join(folder, safeName(name)), { force: true }).catch((error) => {
        console.warn('[kitaplik] Dosya silinemedi:', name, error);
      });
    }

    res.json({ ok: true });
  }),
);

app.get(
  '/api/books/:id/file',
  asyncRoute(async (req, res) => {
    const book = store.get(routeIdFrom(req));
    if (!book || book.kind !== 'pdf' || !book.pdfFile) {
      throw new HttpError(404, 'PDF dosyası bulunamadı.');
    }

    const filePath = path.join(PDF_DIR, safeName(book.pdfFile));
    try {
      await access(filePath);
    } catch {
      throw new HttpError(404, 'PDF dosyası diskte bulunamadı.');
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `inline; filename*=UTF-8''${encodeURIComponent(`${book.title}.pdf`)}`,
    );
    res.sendFile(filePath, { dotfiles: 'allow' });
  }),
);

app.get(
  '/api/books/:id/cover',
  asyncRoute(async (req, res) => {
    const book = store.get(routeIdFrom(req));
    if (!book?.coverFile) throw new HttpError(404, 'Kapak bulunamadı.');

    const filePath = path.join(COVER_DIR, safeName(book.coverFile));
    try {
      await access(filePath);
    } catch {
      throw new HttpError(404, 'Kapak bulunamadı.');
    }

    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.sendFile(filePath, { dotfiles: 'allow' });
  }),
);

app.put(
  '/api/books/:id/cover',
  express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: '6mb' }),
  asyncRoute(async (req, res) => {
    const book = store.get(routeIdFrom(req));
    if (!book) throw new HttpError(404, 'Kitap bulunamadı.');

    const body: unknown = req.body;
    if (!Buffer.isBuffer(body) || body.length === 0) {
      throw new HttpError(415, 'Kapak için JPEG, PNG veya WebP bir görsel gönder.');
    }

    const extension = imageExtension(body);
    if (!extension) {
      throw new HttpError(415, 'Kapak görseli okunamadı.');
    }

    const coverName = `${book.id}.${extension}`;
    await writeFile(path.join(COVER_DIR, coverName), body);

    const previousCover = book.coverFile;
    const updated = store.update(book.id, (current) => {
      current.coverFile = coverName;
      current.updatedAt = new Date().toISOString();
    });

    if (previousCover && previousCover !== coverName) {
      await rm(path.join(COVER_DIR, safeName(previousCover)), { force: true }).catch(() => undefined);
    }

    res.json({ book: toBookDetail(updated!) });
  }),
);


app.post(
  '/api/books/:id/annotations',
  asyncRoute(async (req, res) => {
    const book = store.get(routeIdFrom(req));
    if (!book) throw new HttpError(404, 'Kitap bulunamadı.');
    if (book.kind !== 'pdf') {
      throw new HttpError(400, 'Notlar ve vurgular yalnızca PDF kitaplarda kullanılabilir.');
    }

    const body = expectObjectBody(req);
    const { kind } = body;
    if (kind !== 'highlight' && kind !== 'note') {
      throw new HttpError(400, 'Geçersiz not türü.');
    }

    const page = typeof body.page === 'number' ? body.page : Number.NaN;
    if (
      !Number.isInteger(page) ||
      page < 1 ||
      (book.pageCount != null && page > book.pageCount)
    ) {
      throw new HttpError(400, 'Geçersiz sayfa numarası.');
    }

    if (!isAnnotationColor(body.color)) {
      throw new HttpError(400, 'Bu vurgu rengi bilinmiyor.');
    }

    const text = cleanAnnotationExcerpt(body.text);
    const note = kind === 'note' ? cleanAnnotationNote(body.note, true) : null;
    const rects = cleanAnnotationRects(body.rects);
    const now = new Date().toISOString();
    const annotation: PdfAnnotation = {
      id: randomUUID(),
      page,
      kind,
      color: body.color,
      text,
      note,
      rects,
      createdAt: now,
      updatedAt: now,
    };

    store.update(book.id, (current) => {
      current.annotations = Array.isArray(current.annotations) ? current.annotations : [];
      current.annotations.push(annotation);
    });

    res.status(201).json({ annotation });
  }),
);

app.patch(
  '/api/books/:id/annotations/:annotationId',
  asyncRoute(async (req, res) => {
    const book = store.get(routeIdFrom(req));
    if (!book) throw new HttpError(404, 'Kitap bulunamadı.');
    if (book.kind !== 'pdf') {
      throw new HttpError(400, 'Notlar ve vurgular yalnızca PDF kitaplarda kullanılabilir.');
    }

    const annotationId = annotationIdFrom(req);
    const existing = (book.annotations ?? []).find((annotation) => annotation.id === annotationId);
    if (!existing) throw new HttpError(404, 'Not bulunamadı.');

    const body = expectObjectBody(req);
    const changes: Partial<Pick<PdfAnnotation, 'color' | 'note'>> = {};

    if ('color' in body) {
      if (!isAnnotationColor(body.color)) {
        throw new HttpError(400, 'Bu vurgu rengi bilinmiyor.');
      }
      changes.color = body.color;
    }

    if ('note' in body) {
      if (existing.kind !== 'note') {
        throw new HttpError(400, 'Yalnızca notların metni düzenlenebilir.');
      }
      changes.note = cleanAnnotationNote(body.note, true);
    }

    if (Object.keys(changes).length === 0) {
      throw new HttpError(400, 'Güncellenecek bir alan gönderilmedi.');
    }

    let updatedAnnotation: PdfAnnotation | undefined;
    store.update(book.id, (current) => {
      const target = (current.annotations ?? []).find(
        (annotation) => annotation.id === annotationId,
      );
      if (!target) return;
      Object.assign(target, changes, { updatedAt: new Date().toISOString() });
      updatedAnnotation = target;
    });

    if (!updatedAnnotation) throw new HttpError(404, 'Not bulunamadı.');
    res.json({ annotation: updatedAnnotation });
  }),
);

app.delete(
  '/api/books/:id/annotations/:annotationId',
  asyncRoute(async (req, res) => {
    const book = store.get(routeIdFrom(req));
    if (!book) throw new HttpError(404, 'Kitap bulunamadı.');
    if (book.kind !== 'pdf') {
      throw new HttpError(400, 'Notlar ve vurgular yalnızca PDF kitaplarda kullanılabilir.');
    }

    const annotationId = annotationIdFrom(req);
    const existing = (book.annotations ?? []).find((annotation) => annotation.id === annotationId);
    if (!existing) throw new HttpError(404, 'Not bulunamadı.');

    store.update(book.id, (current) => {
      current.annotations = (current.annotations ?? []).filter(
        (annotation) => annotation.id !== annotationId,
      );
    });

    res.json({ ok: true });
  }),
);


let pdfExportInProgress = false;

app.post(
  '/api/books/:id/export-pdf',
  asyncRoute(async (req, res) => {
    if (pdfExportInProgress) {
      throw new HttpError(
        429,
        'Şu anda başka bir PDF dışa aktarılıyor. Lütfen bitmesini bekle.',
      );
    }

    const book = store.get(routeIdFrom(req));
    if (!book) throw new HttpError(404, 'Kitap bulunamadı.');
    if (book.kind !== 'written') {
      throw new HttpError(
        400,
        'Yalnızca kendi yazdığın kitaplar PDF olarak dışa aktarılabilir.',
      );
    }

    const body = expectObjectBody(req);
    const outputPath = resolveExportPath(body.path, book.title);
    const overwrite = body.overwrite === true;
    if (!overwrite && existsSync(outputPath)) {
      throw new HttpError(
        409,
        `Bu konumda zaten bir dosya var: ${outputPath}. Üzerine yazmak için onayla.`,
      );
    }

    pdfExportInProgress = true;
    try {
      try {
        await renderBookPdf({
          url: printPageUrl(book.id),
          outputPath,
          pageSize: book.pageSize ?? DEFAULT_BOOK_PAGE_SIZE,
          title: book.title,
          author: book.author,
        });
      } catch (error) {
        if (error instanceof ChromiumUnavailableError) {
          throw new HttpError(503, error.message);
        }
        console.error('[kitaplik] PDF dışa aktarılamadı:', error);
        throw new HttpError(500, 'PDF oluşturulamadı. Sunucu günlüğünü kontrol et.');
      }
      res.json({ path: outputPath });
    } finally {
      pdfExportInProgress = false;
    }
  }),
);

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'İşlem bulunamadı.' });
});

if (existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR, { index: false, maxAge: '1h' }));
  app.use((req, res, next) => {
    if (
      req.method === 'GET' &&
      !req.path.startsWith('/api') &&
      !path.extname(req.path) &&
      req.accepts('html')
    ) {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(DIST_DIR, 'index.html'));
      return;
    }
    next();
  });
} else {
  app.get('/', (_req, res) => {
    res
      .type('text/plain; charset=utf-8')
      .send('Kitaplık API çalışıyor. Geliştirme arayüzü için `npm run dev` komutunu kullanın.');
  });
}

const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (res.headersSent) {
    console.error('[kitaplik] Yanıt zaten gönderildi:', error);
    return;
  }

  if (error instanceof HttpError) {
    res.status(error.status).json({ error: error.message });
    return;
  }

  if (error instanceof multer.MulterError) {
    const messages: Record<string, string> = {
      LIMIT_FILE_SIZE: 'Bir PDF 200 MB sınırını aşıyor.',
      LIMIT_FILE_COUNT: `Tek seferde en fazla ${MAX_PDFS_PER_UPLOAD} PDF yükleyebilirsin.`,
      LIMIT_UNEXPECTED_FILE: `Tek seferde en fazla ${MAX_PDFS_PER_UPLOAD} PDF yükleyebilirsin.`,
    };
    res.status(error.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({
      error: messages[error.code] ?? 'Dosya yüklenemedi.',
    });
    return;
  }

  if ((error as { type?: string }).type === 'entity.too.large') {
    res.status(413).json({ error: 'Gönderilen içerik çok büyük.' });
    return;
  }

  console.error('[kitaplik] Beklenmeyen hata:', error);
  res.status(500).json({ error: 'Beklenmeyen bir hata oluştu.' });
};
app.use(errorHandler);

const server = app.listen(PORT, HOST, () => {
  const hasUi = existsSync(path.join(DIST_DIR, 'index.html'));
  const label = hasUi ? 'Kitaplık' : 'Kitaplık API';
  console.log(`[kitaplik] ${label} hazır → http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`);
  console.log(`[kitaplik] Veriler: ${DATA_FILE}`);
  if (!hasUi) {
    console.log(
      '[kitaplik] Arayüz derlemesi bulunamadı. Geliştirme için `npm run dev`, üretim için önce `npm run build` çalıştırın.',
    );
  }
});

function shutdown(signal: string): void {
  console.log(`[kitaplik] ${signal} alındı, kapanıyor…`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
