import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import { access, mkdir, open, readFile, rename, rm, writeFile } from 'node:fs/promises';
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
  ASSETS_DIR,
  BACKUP_DIR,
  CBZ_DIR,
  COVER_DIR,
  DATA_DIR,
  DATA_FILE,
  DIST_DIR,
  DOCUMENTS_DIR,
  FILES_DIR,
  PDF_DIR,
  UPLOAD_DIR,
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
  MAX_BOOKMARKS,
  MAX_DOCUMENT_ANNOTATION_LENGTH,
  MAX_DOCUMENT_ANNOTATIONS,
  MAX_DOCUMENT_BOOKMARKS,
  type AnnotationRect,
  type BookAnnotation,
  type BookDetail,
  type BookFormat,
  type BookPageSize,
  type CoverColor,
  type DocumentAnnotation,
  type DocumentBookmark,
  type Library,
  type LineHeightValue,
  type ParagraphSpacingValue,
  type PdfAnnotation,
  isAnnotationColor,
  isBookPageSize,
  isCoverColor,
  isLineHeightValue,
  isParagraphSpacingValue,
  isPaginatedFormat,
  isReflowableFormat,
  normalizeBookTags,
  parseTrackedTerms,
  type UploadResult,
} from '../shared/types';
import { LibraryStore, toBookDetail, toBookMeta, type StoredBook } from './store';
import { cleanLine, sanitizeBookContent } from './content';
import { inspectPdf, PdfInspectionError, renderPdfCover } from './pdf-tools';
import { ChromiumUnavailableError, renderBookPdf } from './pdf-export';
import {
  createSafetySnapshot,
  extractBackupArchive,
  sendBackupZip,
  validateStagedBackup,
} from './backup';
import { cleanupNewBookArtifacts, removeBookArtifacts } from './book-storage';
import { importCbz } from './import-cbz';
import { buildTextDocument, importTextDocument } from './import-document';
import { importEpub } from './import-epub';
import { remapAnnotationsForEditedDocument } from './document-edit';
import { searchLibrary } from './search';
import {
  ImportError,
  decodeTextBuffer,
  extensionOf,
  imageMimeType,
} from './import-utils';

const PORT = Number.parseInt(process.env.PORT ?? '', 10) || 3001;
const HOST = process.env.HOST?.trim() || '127.0.0.1';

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

function hashFile(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    const stream = createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
}

type ImportedFormat = Exclude<BookFormat, 'written'>;

function formatFromFilename(
  originalFilename: string,
): { format: ImportedFormat; ext: string } | null {
  const ext = extensionOf(originalFilename);
  switch (ext) {
    case '.pdf':
      return { format: 'pdf', ext };
    case '.epub':
      return { format: 'epub', ext };
    case '.cbz':
      return { format: 'cbz', ext };
    case '.md':
    case '.markdown':
      return { format: 'markdown', ext };
    case '.txt':
      return { format: 'txt', ext };
    default:
      return null;
  }
}

function fallbackTitleFromFilename(originalFilename: string): string {
  return (
    cleanLine(
      path
        .basename(originalFilename, path.extname(originalFilename))
        .replace(/[_]+/g, ' '),
      180,
    ) || 'İsimsiz kitap'
  );
}

function mimeTypeForFormat(format: ImportedFormat): string {
  switch (format) {
    case 'pdf':
      return 'application/pdf';
    case 'epub':
      return 'application/epub+zip';
    case 'cbz':
      return 'application/vnd.comicbook+zip';
    case 'markdown':
      return 'text/markdown; charset=utf-8';
    case 'txt':
      return 'text/plain; charset=utf-8';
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
let store = new LibraryStore(DATA_FILE, BACKUP_DIR);
let restoreInProgress = false;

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

async function documentChapterCount(bookId: string): Promise<number | null> {
  try {
    const raw = await readFile(
      path.join(DOCUMENTS_DIR, `${safeName(bookId)}.json`),
      'utf8',
    );
    const parsed = JSON.parse(raw) as { chapters?: unknown };
    return Array.isArray(parsed.chapters) ? parsed.chapters.length : null;
  } catch {
    return null;
  }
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
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'DENY');
  next();
});
app.use(express.json({ limit: '4mb' }));
app.use('/api', (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');

  if (restoreInProgress && req.path !== '/backup/import') {
    res
      .status(503)
      .json({ error: 'Yedek geri yükleniyor. Lütfen bitmesini bekle ve tekrar dene.' });
    return;
  }

  // State-changing requests must come from this app's own origin. Requests
  // without an Origin header (curl, native clients) keep working.
  if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
    const origin = req.headers.origin;
    const fetchSite = req.headers['sec-fetch-site'];
    // Modern browsers describe the relationship directly. This also works
    // behind Vite's dev proxy, where the Host header points at the API server.
    // When the header is absent (older browsers, curl), fall back to comparing
    // the Origin with the request Host.
    let sameOrigin = fetchSite !== 'cross-site';
    if (origin && fetchSite !== 'same-origin') {
      try {
        sameOrigin = new URL(origin).host === req.headers.host;
      } catch {
        sameOrigin = false;
      }
    }
    if (!sameOrigin) {
      res.status(403).json({ error: 'Bu istek başka bir kaynaktan geldiği için reddedildi.' });
      return;
    }
  }
  next();
});

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, callback) => callback(null, UPLOAD_DIR),
    filename: (_req, _file, callback) => callback(null, `${randomUUID()}.upload`),
  }),
  defParamCharset: 'utf8',
});

const backupUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, callback) => callback(null, BACKUP_DIR),
    filename: (_req, _file, callback) => callback(null, `upload-${randomUUID()}.zip`),
  }),
  defParamCharset: 'utf8',
  fileFilter: (_req, file, callback) => {
    const looksLikeZip =
      /\.zip$/i.test(file.originalname) || file.mimetype === 'application/zip';
    if (!looksLikeZip) {
      callback(new HttpError(400, 'Geri yüklenecek dosya bir .zip yedeği olmalı.'));
      return;
    }
    callback(null, true);
  },
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, name: 'kitaplik' });
});

app.get('/api/backup/export', (_req, res) => {
  sendBackupZip(res);
});

app.post(
  '/api/backup/import',
  backupUpload.single('file'),
  asyncRoute(async (req, res) => {
    const file = req.file;
    if (!file) {
      throw new HttpError(400, 'Geri yüklenecek bir yedek (.zip) dosyası seç.');
    }

    const stagingDir = path.join(DATA_DIR, `.import-${randomUUID()}`);
    restoreInProgress = true;
    try {
      await mkdir(stagingDir, { recursive: true });
      try {
        await extractBackupArchive(file.path, stagingDir);
        validateStagedBackup(stagingDir);
      } catch (error) {
        throw new HttpError(
          400,
          error instanceof Error ? error.message : 'Yedek dosyası geçersiz.',
        );
      }

      let safetySnapshot: string;
      try {
        safetySnapshot = await createSafetySnapshot();
      } catch (error) {
        console.error('[kitaplik] Güvenlik yedeği oluşturulamadı:', error);
        throw new HttpError(
          500,
          'Geri yükleme öncesi güvenlik yedeği oluşturulamadı. Mevcut kitaplık değiştirilmedi.',
        );
      }

      const hadPdfs = existsSync(PDF_DIR);
      const hadFiles = existsSync(FILES_DIR);
      const hadCovers = existsSync(COVER_DIR);
      const hadDocuments = existsSync(DOCUMENTS_DIR);
      const hadAssets = existsSync(ASSETS_DIR);
      const hadCbz = existsSync(CBZ_DIR);
      const hadLibrary = existsSync(DATA_FILE);
      const oldPdfs = path.join(stagingDir, 'old-pdfs');
      const oldFiles = path.join(stagingDir, 'old-files');
      const oldCovers = path.join(stagingDir, 'old-covers');
      const oldDocuments = path.join(stagingDir, 'old-documents');
      const oldAssets = path.join(stagingDir, 'old-assets');
      const oldCbz = path.join(stagingDir, 'old-cbz');
      const oldLibrary = path.join(stagingDir, 'old-library.json');

      for (const dir of ['pdfs', 'files', 'covers', 'documents', 'assets', 'cbz']) {
        await mkdir(path.join(stagingDir, dir), { recursive: true });
      }

      const restorePrevious = async () => {
        for (const dir of [
          PDF_DIR,
          FILES_DIR,
          COVER_DIR,
          DOCUMENTS_DIR,
          ASSETS_DIR,
          CBZ_DIR,
        ]) {
          await rm(dir, { recursive: true, force: true }).catch(() => undefined);
        }
        await rm(DATA_FILE, { force: true }).catch(() => undefined);
        if (hadPdfs) await rename(oldPdfs, PDF_DIR).catch(() => undefined);
        if (hadFiles) await rename(oldFiles, FILES_DIR).catch(() => undefined);
        if (hadCovers) await rename(oldCovers, COVER_DIR).catch(() => undefined);
        if (hadDocuments) await rename(oldDocuments, DOCUMENTS_DIR).catch(() => undefined);
        if (hadAssets) await rename(oldAssets, ASSETS_DIR).catch(() => undefined);
        if (hadCbz) await rename(oldCbz, CBZ_DIR).catch(() => undefined);
        if (hadLibrary) await rename(oldLibrary, DATA_FILE).catch(() => undefined);
      };

      try {
        if (hadPdfs) await rename(PDF_DIR, oldPdfs);
        if (hadFiles) await rename(FILES_DIR, oldFiles);
        if (hadCovers) await rename(COVER_DIR, oldCovers);
        if (hadDocuments) await rename(DOCUMENTS_DIR, oldDocuments);
        if (hadAssets) await rename(ASSETS_DIR, oldAssets);
        if (hadCbz) await rename(CBZ_DIR, oldCbz);
        if (hadLibrary) await rename(DATA_FILE, oldLibrary);
        await rename(path.join(stagingDir, 'pdfs'), PDF_DIR);
        await rename(path.join(stagingDir, 'files'), FILES_DIR);
        await rename(path.join(stagingDir, 'covers'), COVER_DIR);
        await rename(path.join(stagingDir, 'documents'), DOCUMENTS_DIR);
        await rename(path.join(stagingDir, 'assets'), ASSETS_DIR);
        await rename(path.join(stagingDir, 'cbz'), CBZ_DIR);
        await rename(path.join(stagingDir, 'library.json'), DATA_FILE);
        store = new LibraryStore(DATA_FILE, BACKUP_DIR);
      } catch (error) {
        console.error('[kitaplik] Yedek geri yüklenemedi, önceki veri korunuyor:', error);
        await restorePrevious();
        throw new HttpError(500, 'Yedek geri yüklenemedi. Önceki kitaplığın korundu.');
      }

      res.json({
        ok: true,
        books: store.list().length,
        libraries: store.listLibraries().length,
        safetySnapshot,
      });
    } finally {
      restoreInProgress = false;
      await rm(file.path, { force: true }).catch(() => undefined);
      await rm(stagingDir, { recursive: true, force: true }).catch(() => undefined);
    }
  }),
);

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
  '/api/search',
  asyncRoute(async (req, res) => {
    const rawQuery = Array.isArray(req.query.q) ? req.query.q[0] : req.query.q;
    const query = typeof rawQuery === 'string' ? rawQuery : '';
    res.json(await searchLibrary(store, query));
  }),
);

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
  upload.array('files'),
  asyncRoute(async (req, res) => {
    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    if (files.length === 0) throw new HttpError(400, 'Yüklenecek bir dosya seç.');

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
      const originalFilename = cleanLine(file.originalname, 255) || 'dosya';
      const detected = formatFromFilename(originalFilename);
      if (!detected) {
        await rm(file.path, { force: true }).catch(() => undefined);
        errors.push({
          filename: originalFilename,
          message:
            'Desteklenmeyen dosya türü. PDF, EPUB, CBZ, Markdown veya TXT yükleyebilirsin.',
        });
        continue;
      }
      const { format, ext } = detected;

      let idForCleanup: string | undefined;
      try {
        const fileHash = await hashFile(file.path);
        const duplicate = store.findByFileHash(fileHash);
        if (duplicate) {
          await rm(file.path, { force: true }).catch(() => undefined);
          errors.push({
            filename: originalFilename,
            message: `Bu dosya zaten kütüphanede: “${duplicate.title}”.`,
          });
          continue;
        }

        const id = randomUUID();
        idForCleanup = id;
        const now = new Date().toISOString();
        const fallbackTitle = fallbackTitleFromFilename(originalFilename);
        let book: StoredBook;

        if (format === 'pdf') {
          if (!(await hasPdfHeader(file.path))) {
            throw new PdfInspectionError(
              'Bu dosya geçerli bir PDF değil ya da bozuk.',
              'unreadable',
            );
          }
          const metadata = await inspectPdf(file.path);
          const coverName = `${id}.jpg`;
          const hasCover = await renderPdfCover(file.path, path.join(COVER_DIR, id));
          const pdfName = `${id}.pdf`;
          await rename(file.path, path.join(PDF_DIR, pdfName));
          book = {
            id,
            format: 'pdf',
            libraryId,
            title: cleanLine(metadata.title ?? '', 180) || fallbackTitle,
            author: cleanLine(metadata.author ?? '', 120),
            favorite: false,
            tags: [],
            coverColor: DEFAULT_COVER_COLOR,
            createdAt: now,
            updatedAt: now,
            pdfFile: pdfName,
            coverFile: hasCover ? coverName : null,
            pageCount: metadata.pageCount,
            currentPage: 1,
            annotations: [],
            bookmarks: [],
            originalFilename,
            fileHash,
          };
        } else if (format === 'epub') {
          const result = await importEpub({
            filePath: file.path,
            bookId: id,
            coverDir: COVER_DIR,
            assetsDir: ASSETS_DIR,
            documentFile: path.join(DOCUMENTS_DIR, `${id}.json`),
          });
          const sourceFile = `${id}.epub`;
          await rename(file.path, path.join(FILES_DIR, sourceFile));
          book = {
            id,
            format: 'epub',
            libraryId,
            title: cleanLine(result.title, 180) || fallbackTitle,
            author: cleanLine(result.author, 120),
            favorite: false,
            tags: [],
            coverColor: DEFAULT_COVER_COLOR,
            createdAt: now,
            updatedAt: now,
            sourceFile,
            coverFile: result.coverFile,
            pageCount: null,
            currentPage: 1,
            readingProgress: 0,
            annotations: [],
            documentBookmarks: [],
            originalFilename,
            fileHash,
          };
        } else if (format === 'cbz') {
          const result = await importCbz({
            filePath: file.path,
            bookId: id,
            coverDir: COVER_DIR,
            cbzDir: CBZ_DIR,
          });
          const sourceFile = `${id}.cbz`;
          await rename(file.path, path.join(FILES_DIR, sourceFile));
          book = {
            id,
            format: 'cbz',
            libraryId,
            title: fallbackTitle,
            author: '',
            favorite: false,
            tags: [],
            coverColor: DEFAULT_COVER_COLOR,
            createdAt: now,
            updatedAt: now,
            sourceFile,
            coverFile: result.coverFile,
            pageCount: result.pageCount,
            currentPage: 1,
            cbzPages: result.cbzPages,
            annotations: [],
            bookmarks: [],
            originalFilename,
            fileHash,
          };
        } else {
          const result = importTextDocument({
            format,
            filePath: file.path,
            originalFilename,
          });
          await writeFile(
            path.join(DOCUMENTS_DIR, `${id}.json`),
            JSON.stringify(result.document),
            'utf8',
          );
          const sourceFile = `${id}${ext}`;
          await rename(file.path, path.join(FILES_DIR, sourceFile));
          book = {
            id,
            format,
            libraryId,
            title: cleanLine(result.title, 180) || fallbackTitle,
            author: cleanLine(result.author, 120),
            favorite: false,
            tags: [],
            coverColor: DEFAULT_COVER_COLOR,
            createdAt: now,
            updatedAt: now,
            sourceFile,
            coverFile: null,
            pageCount: null,
            currentPage: 1,
            readingProgress: 0,
            annotations: [],
            documentBookmarks: [],
            originalFilename,
            fileHash,
          };
        }

        store.add(book);
        created.push(toBookDetail(book));
      } catch (error) {
        await rm(file.path, { force: true }).catch(() => undefined);
        if (idForCleanup) cleanupNewBookArtifacts(idForCleanup);

        if (error instanceof ImportError || error instanceof PdfInspectionError) {
          errors.push({ filename: originalFilename, message: error.message });
        } else {
          console.error('[kitaplik] Dosya içe aktarılamadı:', originalFilename, error);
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
      format: 'written',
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
      sourceFile: null,
      coverFile: null,
      fileHash: null,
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
    if ('favorite' in body) {
      if (typeof body.favorite !== 'boolean') {
        throw new HttpError(400, 'Favori değeri evet ya da hayır olmalı.');
      }
      changes.favorite = body.favorite;
    }
    if ('tags' in body) {
      if (!Array.isArray(body.tags) || body.tags.some((tag) => typeof tag !== 'string')) {
        throw new HttpError(400, 'Etiketler geçerli bir liste olmalı.');
      }
      changes.tags = normalizeBookTags(body.tags);
    }
    if ('coverColor' in body) changes.coverColor = cleanCoverColor(body.coverColor);
    if ('libraryId' in body) changes.libraryId = resolveLibraryId(body.libraryId, false);

    if ('content' in body) {
      if (book.format !== 'written') {
        throw new HttpError(400, 'Yalnızca kendi yazdığın kitapların metni düzenlenebilir.');
      }
      changes.content = cleanWrittenContent(body.content);
    }

    if ('lineHeight' in body) {
      if (book.format !== 'written') {
        throw new HttpError(400, 'Satır aralığı yalnızca kendi yazdığın kitaplar için kaydedilir.');
      }
      changes.lineHeight = cleanLineHeight(body.lineHeight);
    }

    if ('paragraphSpacing' in body) {
      if (book.format !== 'written') {
        throw new HttpError(
          400,
          'Paragraf aralığı yalnızca kendi yazdığın kitaplar için kaydedilir.',
        );
      }
      changes.paragraphSpacing = cleanParagraphSpacing(body.paragraphSpacing);
    }

    if ('pageSize' in body) {
      if (book.format !== 'written') {
        throw new HttpError(
          400,
          'Sayfa boyutu yalnızca kendi yazdığın kitaplar için kaydedilir.',
        );
      }
      changes.pageSize = cleanBookPageSize(body.pageSize);
    }

    if ('currentPage' in body) {
      if (!isPaginatedFormat(book.format)) {
        throw new HttpError(400, 'Okuma ilerlemesi bu kitap türünde kaydedilemez.');
      }
      const page = typeof body.currentPage === 'number' ? body.currentPage : Number.NaN;
      if (!Number.isInteger(page) || page < 1) {
        throw new HttpError(400, 'Geçersiz sayfa numarası.');
      }
      const highestPage = book.pageCount && book.pageCount > 0 ? book.pageCount : page;
      changes.currentPage = Math.min(page, highestPage);
    }

    if ('pageCount' in body) {
      if (book.format !== 'pdf') {
        throw new HttpError(400, 'Sayfa sayısı yalnızca PDF kitaplar için kaydedilir.');
      }
      const pageCount = typeof body.pageCount === 'number' ? body.pageCount : Number.NaN;
      if (!Number.isInteger(pageCount) || pageCount < 1) {
        throw new HttpError(400, 'Geçersiz sayfa sayısı.');
      }
      changes.pageCount = pageCount;
    }

    if ('bookmarks' in body) {
      if (!isPaginatedFormat(book.format)) {
        throw new HttpError(400, 'Yer imleri bu kitap türünde kaydedilemez.');
      }
      if (!Array.isArray(body.bookmarks)) {
        throw new HttpError(400, 'Yer imleri geçersiz.');
      }
      if (body.bookmarks.length > MAX_BOOKMARKS) {
        throw new HttpError(400, `En fazla ${MAX_BOOKMARKS} yer imi eklenebilir.`);
      }
      const maxPage =
        typeof changes.pageCount === 'number'
          ? changes.pageCount
          : book.pageCount && book.pageCount > 0
            ? book.pageCount
            : null;
      const pages: number[] = [];
      for (const value of body.bookmarks) {
        if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
          throw new HttpError(400, 'Yer imi sayfası geçersiz.');
        }
        if (maxPage != null && value > maxPage) {
          throw new HttpError(400, `Yer imi sayfası 1 ile ${maxPage} arasında olmalı.`);
        }
        if (!pages.includes(value)) pages.push(value);
      }
      changes.bookmarks = pages.sort((a, b) => a - b);
    }

    if ('readingProgress' in body) {
      if (!isReflowableFormat(book.format)) {
        throw new HttpError(400, 'Okuma ilerlemesi bu kitap türünde kaydedilemez.');
      }
      const value = body.readingProgress;
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1) {
        throw new HttpError(400, 'Okuma ilerlemesi 0 ile 1 arasında bir sayı olmalı.');
      }
      changes.readingProgress = Math.round(value * 10_000) / 10_000;
    }

    if ('trackedTerms' in body) {
      if (book.format === 'cbz') {
        throw new HttpError(400, 'Kelimeler bu kitap türünde izlenemez.');
      }
      const terms = parseTrackedTerms(body.trackedTerms);
      if (!terms) throw new HttpError(400, 'İzlenen kelimeler geçersiz.');
      changes.trackedTerms = terms;
    }
    if ('documentBookmarks' in body) {
      if (!isReflowableFormat(book.format)) {
        throw new HttpError(400, 'Belge yer imleri bu kitap türünde kaydedilemez.');
      }
      if (
        !Array.isArray(body.documentBookmarks) ||
        body.documentBookmarks.length > MAX_DOCUMENT_BOOKMARKS
      ) {
        throw new HttpError(
          400,
          `Belge yer imleri geçersiz. En fazla ${MAX_DOCUMENT_BOOKMARKS} yer imi eklenebilir.`,
        );
      }
      const seen = new Set<string>();
      const bookmarks: DocumentBookmark[] = [];
      for (const item of body.documentBookmarks) {
        if (typeof item !== 'object' || item === null) {
          throw new HttpError(400, 'Belge yer imleri geçersiz.');
        }
        const record = item as Record<string, unknown>;
        const id = typeof record.id === 'string' ? cleanLine(record.id, 100) : '';
        if (
          !id ||
          seen.has(id) ||
          typeof record.chapter !== 'number' ||
          !Number.isInteger(record.chapter) ||
          record.chapter < 0 ||
          typeof record.offset !== 'number' ||
          !Number.isInteger(record.offset) ||
          record.offset < 0 ||
          typeof record.label !== 'string'
        ) {
          throw new HttpError(400, 'Belge yer imleri geçersiz.');
        }
        seen.add(id);
        bookmarks.push({
          id,
          chapter: record.chapter,
          offset: Math.min(record.offset, 50_000_000),
          label: cleanLine(record.label, 200) || `Bölüm ${record.chapter + 1}`,
          createdAt:
            typeof record.createdAt === 'string' && record.createdAt
              ? record.createdAt
              : new Date().toISOString(),
        });
      }
      const chapterCount = await documentChapterCount(book.id);
      if (chapterCount !== null && bookmarks.some((bookmark) => bookmark.chapter >= chapterCount)) {
        throw new HttpError(400, 'Belge yer imi bölümü geçersiz.');
      }
      changes.documentBookmarks = bookmarks;
    }

    if (book.format === 'pdf' && typeof changes.pageCount === 'number') {
      const existingPage = changes.currentPage ?? book.currentPage ?? 1;
      changes.currentPage = Math.min(existingPage, changes.pageCount);
      const bookmarks = changes.bookmarks ?? book.bookmarks ?? [];
      changes.bookmarks = bookmarks
        .filter((page) => Number.isInteger(page) && page >= 1 && page <= changes.pageCount!)
        .sort((a, b) => a - b);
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

    removeBookArtifacts(removed);

    res.json({ ok: true });
  }),
);

app.get(
  '/api/books/:id/file',
  asyncRoute(async (req, res) => {
    const book = store.get(routeIdFrom(req));
    if (!book || book.format === 'written') {
      throw new HttpError(404, 'Dosya bulunamadı.');
    }

    const fileName = book.format === 'pdf' ? book.pdfFile : book.sourceFile;
    const directory = book.format === 'pdf' ? PDF_DIR : FILES_DIR;
    if (!fileName) {
      throw new HttpError(404, 'Kaynak dosya bulunamadı.');
    }

    const filePath = path.join(directory, safeName(fileName));
    try {
      await access(filePath);
    } catch {
      throw new HttpError(404, 'Kaynak dosya diskte bulunamadı.');
    }

    const format = book.format;
    res.setHeader('Content-Type', mimeTypeForFormat(format));
    res.setHeader(
      'Content-Disposition',
      `inline; filename*=UTF-8''${encodeURIComponent(
        book.originalFilename || `${book.title}.${format === 'markdown' ? 'md' : format}`,
      )}`,
    );
    res.sendFile(filePath, { dotfiles: 'allow' });
  }),
);

app.get(
  '/api/books/:id/document',
  asyncRoute(async (req, res) => {
    const book = store.get(routeIdFrom(req));
    if (!book || !isReflowableFormat(book.format)) {
      throw new HttpError(404, 'Belge içeriği bulunamadı.');
    }
    const filePath = path.join(DOCUMENTS_DIR, `${safeName(book.id)}.json`);
    let raw: string;
    try {
      raw = await readFile(filePath, 'utf8');
    } catch {
      throw new HttpError(404, 'Belge içeriği diskte bulunamadı.');
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new HttpError(500, 'Belge içeriği okunamadı.');
    }
    res.json({ document: parsed });
  }),
);

app.get(
  '/api/books/:id/source',
  asyncRoute(async (req, res) => {
    const book = store.get(routeIdFrom(req));
    if (!book) throw new HttpError(404, 'Kitap bulunamadı.');
    if (book.format !== 'markdown' && book.format !== 'txt') {
      throw new HttpError(
        400,
        'Yalnızca Markdown ve TXT belgeleri düzenlenebilir.',
      );
    }
    if (!book.sourceFile) {
      throw new HttpError(404, 'Kaynak dosya bulunamadı.');
    }
    const filePath = path.join(FILES_DIR, safeName(book.sourceFile));
    let buffer: Buffer;
    try {
      buffer = await readFile(filePath);
    } catch {
      throw new HttpError(404, 'Kaynak dosya diskte bulunamadı.');
    }
    res.json({
      text: decodeTextBuffer(buffer),
      format: book.format,
      filename: book.originalFilename ?? book.sourceFile,
    });
  }),
);

app.put(
  '/api/books/:id/source',
  express.raw({
    type: ['text/plain', 'text/markdown', 'text/x-markdown'],
    limit: Infinity,
  }),
  asyncRoute(async (req, res) => {
    const book = store.get(routeIdFrom(req));
    if (!book) throw new HttpError(404, 'Kitap bulunamadı.');
    if (book.format !== 'markdown' && book.format !== 'txt') {
      throw new HttpError(
        400,
        'Yalnızca Markdown ve TXT belgeleri düzenlenebilir.',
      );
    }
    if (!book.sourceFile) {
      throw new HttpError(404, 'Kaynak dosya bulunamadı.');
    }
    const body: unknown = req.body;
    if (!Buffer.isBuffer(body)) {
      throw new HttpError(415, 'Belge içeriği metin olarak gönderilmeli.');
    }
    const text = decodeTextBuffer(body);
    if (!text.trim()) {
      throw new HttpError(400, 'Belge metni boş olamaz.');
    }

    const originalFilename =
      book.originalFilename || `${book.title}.${book.format === 'markdown' ? 'md' : 'txt'}`;
    let built: ReturnType<typeof buildTextDocument>;
    try {
      built = buildTextDocument({
        format: book.format,
        text,
        originalFilename,
      });
    } catch (error) {
      if (error instanceof ImportError) {
        throw new HttpError(400, error.message);
      }
      throw error;
    }
    const nextDocument = built.document;
    const remapped = remapAnnotationsForEditedDocument(
      book.annotations ?? [],
      nextDocument,
    );
    const removedBookmarks = book.documentBookmarks?.length ?? 0;
    const sourcePath = path.join(FILES_DIR, safeName(book.sourceFile));
    const documentPath = path.join(DOCUMENTS_DIR, `${book.id}.json`);

    let oldSource: Buffer;
    let oldDocument: Buffer;
    try {
      [oldSource, oldDocument] = await Promise.all([
        readFile(sourcePath),
        readFile(documentPath),
      ]);
    } catch {
      throw new HttpError(404, 'Belge dosyaları diskte bulunamadı.');
    }

    const nextSource = Buffer.from(text, 'utf8');
    const nextHash = createHash('sha256').update(nextSource).digest('hex');
    const duplicate = store.findByFileHash(nextHash);
    if (duplicate && duplicate.id !== book.id) {
      throw new HttpError(
        409,
        `Bu belge içeriği zaten kütüphanede: “${duplicate.title}”.`,
      );
    }

    const tempSource = `${sourcePath}.${randomUUID()}.tmp`;
    const tempDocument = `${documentPath}.${randomUUID()}.tmp`;
    try {
      await writeFile(tempSource, nextSource);
      await writeFile(tempDocument, JSON.stringify(nextDocument), 'utf8');
      await rename(tempSource, sourcePath);
      await rename(tempDocument, documentPath);
      store.update(book.id, (current) => {
        current.annotations = remapped.annotations;
        current.documentBookmarks = [];
        current.readingProgress = 0;
        current.currentPage = 1;
        current.fileHash = nextHash;
        current.updatedAt = new Date().toISOString();
      });
    } catch (error) {
      await writeFile(sourcePath, oldSource).catch(() => undefined);
      await writeFile(documentPath, oldDocument).catch(() => undefined);
      throw error;
    } finally {
      await rm(tempSource, { force: true }).catch(() => undefined);
      await rm(tempDocument, { force: true }).catch(() => undefined);
    }

    const updated = store.get(book.id);
    if (!updated) throw new HttpError(404, 'Kitap bulunamadı.');
    res.json({
      book: toBookDetail(updated),
      removedAnnotations: remapped.removedAnnotations,
      removedBookmarks,
    });
  }),
);

app.get(
  '/api/books/:id/assets/:assetName',
  asyncRoute(async (req, res) => {
    const book = store.get(routeIdFrom(req));
    if (!book || book.format !== 'epub') {
      throw new HttpError(404, 'Görsel bulunamadı.');
    }
    const rawName = req.params.assetName;
    const assetName = Array.isArray(rawName) ? (rawName[0] ?? '') : (rawName ?? '');
    if (
      !assetName ||
      path.basename(assetName) !== assetName ||
      assetName === '.' ||
      assetName === '..' ||
      assetName.includes('\\')
    ) {
      throw new HttpError(404, 'Görsel bulunamadı.');
    }
    const filePath = path.join(ASSETS_DIR, safeName(book.id), assetName);
    try {
      await access(filePath);
    } catch {
      throw new HttpError(404, 'Görsel bulunamadı.');
    }
    const ext = extensionOf(assetName);
    res.setHeader('Content-Type', imageMimeType(ext));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    if (ext === '.svg') {
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'none'; style-src 'unsafe-inline'; img-src data:",
      );
    }
    res.sendFile(filePath, { dotfiles: 'allow' });
  }),
);

app.get(
  '/api/books/:id/pages/:pageNumber',
  asyncRoute(async (req, res) => {
    const book = store.get(routeIdFrom(req));
    if (!book || book.format !== 'cbz' || !Array.isArray(book.cbzPages)) {
      throw new HttpError(404, 'Sayfa bulunamadı.');
    }
    const rawPage = req.params.pageNumber;
    const pageText = Array.isArray(rawPage) ? (rawPage[0] ?? '') : (rawPage ?? '');
    const pageNumber = Number(pageText);
    if (
      !pageText ||
      !Number.isInteger(pageNumber) ||
      pageNumber < 1 ||
      pageNumber > book.cbzPages.length
    ) {
      throw new HttpError(404, 'Sayfa bulunamadı.');
    }
    const fileName = safeName(book.cbzPages[pageNumber - 1] ?? '');
    if (!fileName) throw new HttpError(404, 'Sayfa bulunamadı.');
    const filePath = path.join(CBZ_DIR, safeName(book.id), fileName);
    try {
      await access(filePath);
    } catch {
      throw new HttpError(404, 'Sayfa diskte bulunamadı.');
    }
    res.setHeader('Content-Type', imageMimeType(extensionOf(fileName)));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=3600');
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
  express.raw({
    type: ['image/jpeg', 'image/png', 'image/webp'],
    limit: Infinity,
  }),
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
    const isPdf = book.format === 'pdf';
    const isReflowable = isReflowableFormat(book.format);
    if (!isPdf && !isReflowable) {
      throw new HttpError(400, 'Notlar ve vurgular bu kitap türünde kullanılamaz.');
    }

    const body = expectObjectBody(req);
    const { kind } = body;
    if (kind !== 'highlight' && kind !== 'note') {
      throw new HttpError(400, 'Geçersiz not türü.');
    }

    if (!isAnnotationColor(body.color)) {
      throw new HttpError(400, 'Bu vurgu rengi bilinmiyor.');
    }

    const text = cleanAnnotationExcerpt(body.text);
    const note = kind === 'note' ? cleanAnnotationNote(body.note, false) : null;
    const now = new Date().toISOString();
    if ((book.annotations?.length ?? 0) >= MAX_DOCUMENT_ANNOTATIONS) {
      throw new HttpError(
        400,
        `Bu kitapta en fazla ${MAX_DOCUMENT_ANNOTATIONS} not ve vurgu olabilir.`,
      );
    }

    let annotation: BookAnnotation;
    if (isPdf) {
      const page = typeof body.page === 'number' ? body.page : Number.NaN;
      if (
        !Number.isInteger(page) ||
        page < 1 ||
        (book.pageCount != null && page > book.pageCount)
      ) {
        throw new HttpError(400, 'Geçersiz sayfa numarası.');
      }
      const rects = cleanAnnotationRects(body.rects);
      annotation = {
        id: randomUUID(),
        page,
        kind,
        color: body.color,
        text,
        note,
        rects,
        createdAt: now,
        updatedAt: now,
      } satisfies PdfAnnotation;
    } else {
      const chapter = typeof body.chapter === 'number' ? body.chapter : Number.NaN;
      const start = typeof body.start === 'number' ? body.start : Number.NaN;
      const end = typeof body.end === 'number' ? body.end : Number.NaN;
      if (!Number.isInteger(chapter) || chapter < 0) {
        throw new HttpError(400, 'Geçersiz bölüm numarası.');
      }
      const chapterCount = await documentChapterCount(book.id);
      if (chapterCount !== null && chapter >= chapterCount) {
        throw new HttpError(400, 'Geçersiz bölüm numarası.');
      }
      if (
        !Number.isInteger(start) ||
        !Number.isInteger(end) ||
        start < 0 ||
        end > 50_000_000 ||
        end <= start ||
        end - start > MAX_DOCUMENT_ANNOTATION_LENGTH
      ) {
        throw new HttpError(400, 'Seçim aralığı geçersiz.');
      }
      annotation = {
        id: randomUUID(),
        chapter,
        start,
        end,
        kind,
        color: body.color,
        text,
        note,
        createdAt: now,
        updatedAt: now,
      } satisfies DocumentAnnotation;
    }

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
    if (book.format !== 'pdf' && !isReflowableFormat(book.format)) {
      throw new HttpError(400, 'Notlar ve vurgular bu kitap türünde kullanılamaz.');
    }

    const annotationId = annotationIdFrom(req);
    const existing = (book.annotations ?? []).find((annotation) => annotation.id === annotationId);
    if (!existing) throw new HttpError(404, 'Not bulunamadı.');

    const body = expectObjectBody(req);
    const changes: Partial<Pick<BookAnnotation, 'color' | 'note' | 'kind'>> = {};

    if ('color' in body) {
      if (!isAnnotationColor(body.color)) {
        throw new HttpError(400, 'Bu vurgu rengi bilinmiyor.');
      }
      changes.color = body.color;
    }

    if ('note' in body) {
      const note = cleanAnnotationNote(body.note, false);
      changes.note = note;
      changes.kind = note ? 'note' : 'highlight';
    }

    if (Object.keys(changes).length === 0) {
      throw new HttpError(400, 'Güncellenecek bir alan gönderilmedi.');
    }

    let updatedAnnotation: BookAnnotation | undefined;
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
    if (book.format !== 'pdf' && !isReflowableFormat(book.format)) {
      throw new HttpError(400, 'Notlar ve vurgular bu kitap türünde kullanılamaz.');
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
    if (book.format !== 'written') {
      throw new HttpError(
        400,
        'Yalnızca kendi yazdığın kitaplar PDF olarak dışa aktarılabilir.',
      );
    }

    pdfExportInProgress = true;
    try {
      let pdf: Buffer;
      try {
        pdf = await renderBookPdf({
          url: printPageUrl(book.id),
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

      const filename = suggestedExportFilename(book.title);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="kitap.pdf"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      );
      res.setHeader('Content-Length', String(pdf.length));
      res.send(pdf);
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
      (req.method === 'GET' || req.method === 'HEAD') &&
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
    res.status(400).json({ error: 'Dosya yüklenemedi.' });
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
// Local single-user app: large books and backups may take as long as they need.
server.requestTimeout = 0;
server.headersTimeout = 0;

function shutdown(signal: string): void {
  console.log(`[kitaplik] ${signal} alındı, kapanıyor…`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
