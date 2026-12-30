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
  isAnnotationColor,
  isBookPageSize,
  isCoverColor,
  isLineHeightValue,
  isPaginatedFormat,
  isParagraphSpacingValue,
  isReflowableFormat,
  normalizeBookTags,
  parseTrackedTerms,
  type AnnotationInput,
  type AnnotationRect,
  type AnnotationPatch,
  type BookAnnotation,
  type BookDetail,
  type BookFormat,
  type BookMeta,
  type BookPageSize,
  type DocumentAnnotationInput,
  type DocumentAnnotation,
  type DocumentBookmark,
  type CoverColor,
  type Library,
  type LineHeightValue,
  type ParagraphSpacingValue,
  type PdfAnnotation,
  type ReflowableDocument,
  type UploadResult,
} from '../../shared/types';
import type { GlobalSearchResponse } from '../../shared/search';
import type {
  BackupImportResult,
  CreateBookInput,
  DocumentSource,
  DocumentSourceSaveResult,
  UpdateBookPatch,
} from '../../shared/api';
import { createSafetySnapshot, createBackupZip, extractBackupArchive, validateStagedBackup } from './backup';
import { cleanLine, sanitizeBookContent } from './content';
import { remapAnnotationsForEditedDocument } from './document-edit';
import { LocalApiError } from './errors';
import { importCbz } from './import-cbz';
import { buildTextDocument, importTextDocument } from './import-document';
import { importEpub } from './import-epub';
import {
  ImportError,
  decodeTextBuffer,
  encodeText,
  extensionOf,
} from './import-utils';
import {
  ASSETS_DIR,
  CBZ_DIR,
  COVER_DIR,
  DATA_DIRECTORIES,
  DATA_ROOT,
  DOCUMENTS_DIR,
  FILES_DIR,
  PDF_DIR,
  storageBasename,
  storageJoin,
  storageStem,
} from './paths';
import { searchLibrary, type SearchSegment } from './search';
import type { AppStorage } from './storage';
import {
  LibraryStore,
  toBookDetail,
  toBookMeta,
  type AssetUrlResolver,
  type StoredBook,
} from './store';

const MAX_WRITTEN_CONTENT_CHARS = 1_500_000;

function fail(status: number, message: string): never {
  throw new LocalApiError(message, status);
}

function cleanTitle(value: unknown): string {
  if (typeof value !== 'string') fail(400, 'Kitabına bir isim ver.');
  const title = cleanLine(value, 180);
  if (!title) fail(400, 'Kitabına bir isim ver.');
  return title;
}

function cleanAuthor(value: unknown): string {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') {
    fail(400, 'Yazar adı geçerli bir metin olmalı.');
  }
  return cleanLine(value, 120);
}

function cleanCoverColor(value: unknown): CoverColor {
  if (value === undefined || value === null) return DEFAULT_COVER_COLOR;
  if (!isCoverColor(value)) fail(400, 'Bu kapak rengi bilinmiyor.');
  return value;
}

function cleanWrittenContent(value: unknown): string {
  if (typeof value !== 'string') {
    fail(400, 'Kitap metni geçerli bir metin olmalı.');
  }
  if (value.length > MAX_WRITTEN_CONTENT_CHARS) {
    fail(413, 'Kitap metni çok büyük. Biraz kısaltıp tekrar dene.');
  }
  return sanitizeBookContent(value);
}

function cleanLibraryName(value: unknown): string {
  if (typeof value !== 'string') fail(400, 'Kütüphaneye bir ad ver.');
  const name = cleanLine(value, 60);
  if (!name) fail(400, 'Kütüphaneye bir ad ver.');
  return name;
}

function cleanLineHeight(
  value: unknown,
  fallback?: LineHeightValue,
): LineHeightValue {
  if (value === undefined || value === null) {
    if (fallback !== undefined) return fallback;
    fail(400, 'Satır aralığı seçilmedi.');
  }
  if (!isLineHeightValue(value)) {
    fail(400, 'Satır aralığı 0.8 ile 3 arasında bir sayı olmalı.');
  }
  return value;
}

function cleanParagraphSpacing(
  value: unknown,
  fallback?: ParagraphSpacingValue,
): ParagraphSpacingValue {
  if (value === undefined || value === null) {
    if (fallback !== undefined) return fallback;
    fail(400, 'Paragraf aralığı seçilmedi.');
  }
  if (!isParagraphSpacingValue(value)) {
    fail(400, 'Paragraf aralığı 0 ile 2 arasında bir sayı olmalı.');
  }
  return value;
}

function cleanBookPageSize(
  value: unknown,
  fallback?: BookPageSize,
): BookPageSize {
  if (value === undefined || value === null) {
    if (fallback !== undefined) return fallback;
    fail(400, 'Sayfa boyutu seçilmedi.');
  }
  if (!isBookPageSize(value)) fail(400, 'Sayfa boyutu A4 veya A5 olmalı.');
  return value;
}

function cleanAnnotationExcerpt(value: unknown): string {
  if (typeof value !== 'string') {
    fail(400, 'Vurgulamak için önce bir metin seç.');
  }
  const text = cleanLine(value, MAX_ANNOTATION_TEXT_LENGTH);
  if (!text) fail(400, 'Vurgulamak için önce bir metin seç.');
  return text;
}

function cleanAnnotationNote(value: unknown, required: boolean): string | null {
  if (value === undefined || value === null) {
    if (required) fail(400, 'Notuna bir şeyler yaz.');
    return null;
  }
  if (typeof value !== 'string') {
    fail(400, 'Not geçerli bir metin olmalı.');
  }
  const note = value
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .trim();
  if (!note) {
    if (required) fail(400, 'Notuna bir şeyler yaz.');
    return null;
  }
  if (note.length > MAX_ANNOTATION_NOTE_LENGTH) {
    fail(413, `Not en fazla ${MAX_ANNOTATION_NOTE_LENGTH} karakter olabilir.`);
  }
  return note;
}

function cleanAnnotationRects(value: unknown): AnnotationRect[] {
  if (!Array.isArray(value) || value.length === 0) {
    fail(400, 'Vurgu alanı bulunamadı.');
  }
  if (value.length > MAX_ANNOTATION_RECTS) {
    fail(400, 'Seçim çok dağınık. Daha kısa bir bölüm seç.');
  }
  const round = (number: number) => Math.round(number * 10000) / 10000;
  return value.map((item) => {
    if (typeof item !== 'object' || item === null) {
      fail(400, 'Vurgu konumu geçersiz.');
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
      fail(400, 'Vurgu konumu geçersiz.');
    }
    const left = Math.min(1, Math.max(0, x));
    const top = Math.min(1, Math.max(0, y));
    const right = Math.min(1, left + width);
    const bottom = Math.min(1, top + height);
    if (right - left <= 0.0005 || bottom - top <= 0.0005) {
      fail(400, 'Vurgu konumu geçersiz.');
    }
    return {
      x: round(left),
      y: round(top),
      width: round(right - left),
      height: round(bottom - top),
    };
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
    cleanLine(storageStem(originalFilename).replace(/[_]+/g, ' '), 180) ||
    'İsimsiz kitap'
  );
}

function hasPdfHeader(bytes: Uint8Array): boolean {
  const limit = Math.min(bytes.length, 1024);
  const signature = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-
  for (let start = 0; start <= limit - signature.length; start += 1) {
    let match = true;
    for (let index = 0; index < signature.length; index += 1) {
      if (bytes[start + index] !== signature[index]) {
        match = false;
        break;
      }
    }
    if (match) return true;
  }
  return false;
}

function imageExtension(bytes: Uint8Array): 'jpg' | 'png' | 'webp' | null {
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return 'jpg';
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'png';
  }
  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.subarray(0, 4)) === 'RIFF' &&
    String.fromCharCode(...bytes.subarray(8, 12)) === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

const SHA256_ROUND = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
  0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
  0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
  0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
  0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
  0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotateRight(value: number, bits: number): number {
  return (value >>> bits) | (value << (32 - bits));
}

function sha256Fallback(bytes: Uint8Array): string {
  const paddedLength = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLength);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const bitLength = bytes.length * 8;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLength - 8, Math.floor(bitLength / 0x100000000));
  view.setUint32(paddedLength - 4, bitLength >>> 0);

  const hash = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c,
    0x1f83d9ab, 0x5be0cd19,
  ]);
  const words = new Uint32Array(64);
  for (let offset = 0; offset < paddedLength; offset += 64) {
    for (let index = 0; index < 16; index += 1) {
      words[index] = view.getUint32(offset + index * 4);
    }
    for (let index = 16; index < 64; index += 1) {
      const w15 = words[index - 15];
      const w2 = words[index - 2];
      const s0 = rotateRight(w15, 7) ^ rotateRight(w15, 18) ^ (w15 >>> 3);
      const s1 = rotateRight(w2, 17) ^ rotateRight(w2, 19) ^ (w2 >>> 10);
      words[index] = (words[index - 16] + s0 + words[index - 7] + s1) >>> 0;
    }
    let a = hash[0];
    let b = hash[1];
    let c = hash[2];
    let d = hash[3];
    let e = hash[4];
    let f = hash[5];
    let g = hash[6];
    let h = hash[7];
    for (let index = 0; index < 64; index += 1) {
      const s1 = rotateRight(e, 6) ^ rotateRight(e, 11) ^ rotateRight(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + s1 + ch + SHA256_ROUND[index] + words[index]) >>> 0;
      const s0 = rotateRight(a, 2) ^ rotateRight(a, 13) ^ rotateRight(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (s0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }
    hash[0] = (hash[0] + a) >>> 0;
    hash[1] = (hash[1] + b) >>> 0;
    hash[2] = (hash[2] + c) >>> 0;
    hash[3] = (hash[3] + d) >>> 0;
    hash[4] = (hash[4] + e) >>> 0;
    hash[5] = (hash[5] + f) >>> 0;
    hash[6] = (hash[6] + g) >>> 0;
    hash[7] = (hash[7] + h) >>> 0;
  }
  return [...hash]
    .map((word) => word.toString(16).padStart(8, '0'))
    .join('');
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const subtle = (
    globalThis.crypto as unknown as {
      subtle?: {
        digest(algorithm: string, data: Uint8Array): Promise<ArrayBuffer>;
      };
    }
  )?.subtle;
  if (!subtle) return sha256Fallback(bytes);
  const digest = await subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

function randomId(): string {
  const cryptoHost = globalThis.crypto as unknown as {
    randomUUID?: () => string;
    getRandomValues?: (array: Uint8Array) => Uint8Array;
  };
  if (typeof cryptoHost?.randomUUID === 'function') {
    return cryptoHost.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof cryptoHost?.getRandomValues === 'function') {
    cryptoHost.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export interface LocalUploadFile {
  name: string;
  bytes: Uint8Array;
}

export interface LocalPdfInspection {
  title: string | null;
  author: string | null;
  pageCount: number | null;
}

export interface LocalPdfAdapter {
  inspect(bytes: Uint8Array): Promise<LocalPdfInspection>;
  extractSegments(bytes: Uint8Array): Promise<SearchSegment[]>;
}

export interface LocalCoreOptions {
  storage: AppStorage;
  assetUrl: AssetUrlResolver;
  pdf: LocalPdfAdapter;
  exportPdf?: (book: StoredBook) => Promise<Uint8Array>;
}

export class LocalCore {
  private store: LibraryStore;
  private readonly storage: AppStorage;
  private readonly assetUrl: AssetUrlResolver;
  private readonly pdf: LocalPdfAdapter;
  private readonly exportPdf?: (book: StoredBook) => Promise<Uint8Array>;

  private constructor(store: LibraryStore, options: LocalCoreOptions) {
    this.store = store;
    this.storage = options.storage;
    this.assetUrl = options.assetUrl;
    this.pdf = options.pdf;
    this.exportPdf = options.exportPdf;
  }

  static async open(options: LocalCoreOptions): Promise<LocalCore> {
    for (const directory of DATA_DIRECTORIES) {
      await options.storage.mkdir(directory).catch(() => undefined);
    }
    const store = await LibraryStore.open(options.storage);
    return new LocalCore(store, options);
  }

  private bookDetail(book: StoredBook): BookDetail {
    const detail = toBookDetail(book, this.assetUrl);
    if (book.format === 'cbz' && Array.isArray(book.cbzPages)) {
      detail.cbzPageUrls = book.cbzPages.map((page) =>
        this.assetUrl(storageJoin(CBZ_DIR, book.id, page)),
      );
    }
    return detail;
  }

  private resolveLibraryId(value: unknown, useDefaultWhenMissing: boolean): string {
    if (value === undefined || value === null || value === '') {
      if (useDefaultWhenMissing) return DEFAULT_LIBRARY_ID;
      fail(400, 'Kütüphane seçilmedi.');
    }
    if (typeof value !== 'string') fail(400, 'Kütüphane kimliği geçersiz.');
    if (!this.store.getLibrary(value)) fail(400, 'Kütüphane bulunamadı.');
    return value;
  }

  private async documentChapterCount(bookId: string): Promise<number | null> {
    try {
      const raw = await this.storage.readText(
        storageJoin(DOCUMENTS_DIR, `${storageBasename(bookId)}.json`),
      );
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { chapters?: unknown };
      return Array.isArray(parsed.chapters) ? parsed.chapters.length : null;
    } catch {
      return null;
    }
  }

  async listBooks(): Promise<BookMeta[]> {
    return this.store.list().map((book) => toBookMeta(book, this.assetUrl));
  }

  async listLibraries(): Promise<Library[]> {
    return this.store.listLibraries();
  }

  async getBook(id: string): Promise<BookDetail> {
    const book = this.store.get(id);
    if (!book) fail(404, 'Kitap bulunamadı.');
    return this.bookDetail(book);
  }

  async searchGlobal(query: string): Promise<GlobalSearchResponse> {
    return searchLibrary(this.store, query, {
      storage: this.storage,
      assetUrl: this.assetUrl,
      pdfSegments: async (book) => {
        if (!book.pdfFile) return [];
        try {
          const bytes = await this.storage.readBytes(
            storageJoin(PDF_DIR, storageBasename(book.pdfFile)),
          );
          if (!bytes) return [];
          return await this.pdf.extractSegments(bytes);
        } catch (error) {
          console.warn('[kitaplik] PDF metni aranamadı:', book.title, error);
          return [];
        }
      },
    });
  }

  async createLibrary(name: string): Promise<Library> {
    const cleaned = cleanLibraryName(name);
    if (this.store.findLibraryByName(cleaned)) {
      fail(409, `“${cleaned}” adında bir kütüphane zaten var.`);
    }
    const now = new Date().toISOString();
    const library: Library = {
      id: randomId(),
      name: cleaned,
      createdAt: now,
      updatedAt: now,
    };
    await this.store.addLibrary(library);
    return library;
  }

  async renameLibrary(id: string, name: string): Promise<Library> {
    const library = this.store.getLibrary(id);
    if (!library) fail(404, 'Kütüphane bulunamadı.');
    const cleaned = cleanLibraryName(name);
    if (this.store.findLibraryByName(cleaned, library.id)) {
      fail(409, `“${cleaned}” adında bir kütüphane zaten var.`);
    }
    const updated = await this.store.updateLibrary(library.id, (current) => {
      current.name = cleaned;
      current.updatedAt = new Date().toISOString();
    });
    if (!updated) fail(404, 'Kütüphane bulunamadı.');
    return updated;
  }

  async deleteLibrary(id: string): Promise<void> {
    const library = this.store.getLibrary(id);
    if (!library) fail(404, 'Kütüphane bulunamadı.');
    if (library.id === DEFAULT_LIBRARY_ID) {
      fail(400, 'Genel kütüphane silinemez.');
    }
    const count = this.store.countBooksInLibrary(library.id);
    if (count > 0) {
      fail(
        409,
        `“${library.name}” kütüphanesinde ${count} kitap var. Önce onları başka bir kütüphaneye taşı.`,
      );
    }
    await this.store.removeLibrary(library.id);
  }

  async createBook(input: CreateBookInput): Promise<BookDetail> {
    const now = new Date().toISOString();
    const book: StoredBook = {
      id: randomId(),
      format: 'written',
      libraryId: this.resolveLibraryId(input.libraryId, true),
      title: cleanTitle(input.title),
      author: cleanAuthor(input.author),
      coverColor: cleanCoverColor(input.coverColor),
      createdAt: now,
      updatedAt: now,
      content: cleanWrittenContent(input.content ?? ''),
      lineHeight: cleanLineHeight(input.lineHeight, DEFAULT_LINE_HEIGHT),
      paragraphSpacing: cleanParagraphSpacing(
        input.paragraphSpacing,
        DEFAULT_PARAGRAPH_SPACING,
      ),
      pageSize: cleanBookPageSize(input.pageSize, DEFAULT_BOOK_PAGE_SIZE),
      pageCount: null,
      currentPage: 1,
      pdfFile: null,
      sourceFile: null,
      coverFile: null,
      fileHash: null,
      originalFilename: null,
    };
    await this.store.add(book);
    return this.bookDetail(book);
  }

  async updateBook(id: string, body: UpdateBookPatch): Promise<BookDetail> {
    const book = this.store.get(id);
    if (!book) fail(404, 'Kitap bulunamadı.');
    const changes: Partial<StoredBook> = {};

    if ('title' in body) changes.title = cleanTitle(body.title);
    if ('author' in body) changes.author = cleanAuthor(body.author);
    if ('favorite' in body) {
      if (typeof body.favorite !== 'boolean') {
        fail(400, 'Favori değeri evet ya da hayır olmalı.');
      }
      changes.favorite = body.favorite;
    }
    if ('tags' in body) {
      if (!Array.isArray(body.tags) || body.tags.some((tag) => typeof tag !== 'string')) {
        fail(400, 'Etiketler geçerli bir liste olmalı.');
      }
      changes.tags = normalizeBookTags(body.tags);
    }
    if ('coverColor' in body) {
      changes.coverColor = cleanCoverColor(body.coverColor);
    }
    if ('libraryId' in body) {
      changes.libraryId = this.resolveLibraryId(body.libraryId, false);
    }
    if ('content' in body) {
      if (book.format !== 'written') {
        fail(400, 'Yalnızca kendi yazdığın kitapların metni düzenlenebilir.');
      }
      changes.content = cleanWrittenContent(body.content);
    }
    if ('lineHeight' in body) {
      if (book.format !== 'written') {
        fail(400, 'Satır aralığı yalnızca kendi yazdığın kitaplar için kaydedilir.');
      }
      changes.lineHeight = cleanLineHeight(body.lineHeight);
    }
    if ('paragraphSpacing' in body) {
      if (book.format !== 'written') {
        fail(
          400,
          'Paragraf aralığı yalnızca kendi yazdığın kitaplar için kaydedilir.',
        );
      }
      changes.paragraphSpacing = cleanParagraphSpacing(body.paragraphSpacing);
    }
    if ('pageSize' in body) {
      if (book.format !== 'written') {
        fail(400, 'Sayfa boyutu yalnızca kendi yazdığın kitaplar için kaydedilir.');
      }
      changes.pageSize = cleanBookPageSize(body.pageSize);
    }
    if ('currentPage' in body) {
      if (!isPaginatedFormat(book.format)) {
        fail(400, 'Okuma ilerlemesi bu kitap türünde kaydedilemez.');
      }
      const page = typeof body.currentPage === 'number' ? body.currentPage : Number.NaN;
      if (!Number.isInteger(page) || page < 1) {
        fail(400, 'Geçersiz sayfa numarası.');
      }
      const highestPage = book.pageCount && book.pageCount > 0 ? book.pageCount : page;
      changes.currentPage = Math.min(page, highestPage);
    }
    if ('pageCount' in body) {
      if (book.format !== 'pdf') {
        fail(400, 'Sayfa sayısı yalnızca PDF kitaplar için kaydedilir.');
      }
      const pageCount = typeof body.pageCount === 'number' ? body.pageCount : Number.NaN;
      if (!Number.isInteger(pageCount) || pageCount < 1) {
        fail(400, 'Geçersiz sayfa sayısı.');
      }
      changes.pageCount = pageCount;
    }
    if ('bookmarks' in body) {
      if (!isPaginatedFormat(book.format)) {
        fail(400, 'Yer imleri bu kitap türünde kaydedilemez.');
      }
      if (!Array.isArray(body.bookmarks)) fail(400, 'Yer imleri geçersiz.');
      if (body.bookmarks.length > MAX_BOOKMARKS) {
        fail(400, `En fazla ${MAX_BOOKMARKS} yer imi eklenebilir.`);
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
          fail(400, 'Yer imi sayfası geçersiz.');
        }
        if (maxPage != null && value > maxPage) {
          fail(400, `Yer imi sayfası 1 ile ${maxPage} arasında olmalı.`);
        }
        if (!pages.includes(value)) pages.push(value);
      }
      changes.bookmarks = pages.sort((a, b) => a - b);
    }
    if ('readingProgress' in body) {
      if (!isReflowableFormat(book.format)) {
        fail(400, 'Okuma ilerlemesi bu kitap türünde kaydedilemez.');
      }
      const value = body.readingProgress;
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1) {
        fail(400, 'Okuma ilerlemesi 0 ile 1 arasında bir sayı olmalı.');
      }
      changes.readingProgress = Math.round(value * 10_000) / 10_000;
    }
    if ('trackedTerms' in body) {
      if (book.format === 'cbz') {
        fail(400, 'Kelimeler bu kitap türünde izlenemez.');
      }
      const terms = parseTrackedTerms(body.trackedTerms);
      if (!terms) fail(400, 'İzlenen kelimeler geçersiz.');
      changes.trackedTerms = terms;
    }
    if ('documentBookmarks' in body) {
      if (!isReflowableFormat(book.format)) {
        fail(400, 'Belge yer imleri bu kitap türünde kaydedilemez.');
      }
      if (
        !Array.isArray(body.documentBookmarks) ||
        body.documentBookmarks.length > MAX_DOCUMENT_BOOKMARKS
      ) {
        fail(
          400,
          `Belge yer imleri geçersiz. En fazla ${MAX_DOCUMENT_BOOKMARKS} yer imi eklenebilir.`,
        );
      }
      const seen = new Set<string>();
      const bookmarks: DocumentBookmark[] = [];
      for (const item of body.documentBookmarks) {
        if (typeof item !== 'object' || item === null) {
          fail(400, 'Belge yer imleri geçersiz.');
        }
        const record = item as unknown as Record<string, unknown>;
        const bookmarkId =
          typeof record.id === 'string' ? cleanLine(record.id, 100) : '';
        if (
          !bookmarkId ||
          seen.has(bookmarkId) ||
          typeof record.chapter !== 'number' ||
          !Number.isInteger(record.chapter) ||
          record.chapter < 0 ||
          typeof record.offset !== 'number' ||
          !Number.isInteger(record.offset) ||
          record.offset < 0 ||
          typeof record.label !== 'string'
        ) {
          fail(400, 'Belge yer imleri geçersiz.');
        }
        seen.add(bookmarkId);
        bookmarks.push({
          id: bookmarkId,
          chapter: record.chapter,
          offset: Math.min(record.offset, 50_000_000),
          label: cleanLine(record.label, 200) || `Bölüm ${record.chapter + 1}`,
          createdAt:
            typeof record.createdAt === 'string' && record.createdAt
              ? record.createdAt
              : new Date().toISOString(),
        });
      }
      const chapterCount = await this.documentChapterCount(book.id);
      if (
        chapterCount !== null &&
        bookmarks.some((bookmark) => bookmark.chapter >= chapterCount)
      ) {
        fail(400, 'Belge yer imi bölümü geçersiz.');
      }
      changes.documentBookmarks = bookmarks;
    }

    if (book.format === 'pdf' && typeof changes.pageCount === 'number') {
      const existingPage = changes.currentPage ?? book.currentPage ?? 1;
      changes.currentPage = Math.min(existingPage, changes.pageCount);
      const bookmarks = changes.bookmarks ?? book.bookmarks ?? [];
      changes.bookmarks = bookmarks
        .filter(
          (page) =>
            Number.isInteger(page) && page >= 1 && page <= changes.pageCount!,
        )
        .sort((a, b) => a - b);
    }

    if (Object.keys(changes).length === 0) {
      fail(400, 'Güncellenecek bir alan gönderilmedi.');
    }

    const updated = await this.store.update(book.id, (current) => {
      Object.assign(current, changes);
      current.updatedAt = new Date().toISOString();
    });
    if (!updated) fail(404, 'Kitap bulunamadı.');
    return this.bookDetail(updated);
  }

  private async removeBookArtifacts(book: StoredBook): Promise<void> {
    const remove = (target: string) =>
      this.storage.remove(target).catch((error) => {
        console.warn('[kitaplik] Dosya silinemedi:', target, error);
      });
    if (book.pdfFile) await remove(storageJoin(PDF_DIR, storageBasename(book.pdfFile)));
    if (book.sourceFile) {
      await remove(storageJoin(FILES_DIR, storageBasename(book.sourceFile)));
    }
    if (book.coverFile) {
      await remove(storageJoin(COVER_DIR, storageBasename(book.coverFile)));
    }
    await remove(storageJoin(DOCUMENTS_DIR, `${book.id}.json`));
    await remove(storageJoin(ASSETS_DIR, book.id));
    await remove(storageJoin(CBZ_DIR, book.id));
  }

  private async cleanupNewBookArtifacts(id: string): Promise<void> {
    const remove = (target: string) =>
      this.storage.remove(target).catch(() => undefined);
    for (const directory of [COVER_DIR, FILES_DIR]) {
      const entries = await this.storage.readDir(directory).catch(() => []);
      for (const entry of entries) {
        if (entry.name === id || entry.name.startsWith(`${id}.`)) {
          await remove(storageJoin(directory, entry.name));
        }
      }
    }
    await remove(storageJoin(PDF_DIR, `${id}.pdf`));
    await remove(storageJoin(DOCUMENTS_DIR, `${id}.json`));
    await remove(storageJoin(ASSETS_DIR, id));
    await remove(storageJoin(CBZ_DIR, id));
  }

  async deleteBook(id: string): Promise<void> {
    const removed = await this.store.remove(id);
    if (!removed) fail(404, 'Kitap bulunamadı.');
    await this.removeBookArtifacts(removed);
  }

  async uploadFiles(
    files: LocalUploadFile[],
    libraryId: string,
    onProgress?: (fraction: number) => void,
  ): Promise<UploadResult> {
    if (files.length === 0) fail(400, 'Yüklenecek bir dosya seç.');
    let targetLibrary: string;
    try {
      targetLibrary = this.resolveLibraryId(libraryId, true);
    } catch (error) {
      throw error;
    }

    const created: BookDetail[] = [];
    const errors: UploadResult['errors'] = [];

    for (let fileIndex = 0; fileIndex < files.length; fileIndex += 1) {
      const file = files[fileIndex];
      const originalFilename = cleanLine(file.name, 255) || 'dosya';
      let idForCleanup: string | undefined;
      try {
        const detected = formatFromFilename(originalFilename);
        if (!detected) {
          errors.push({
            filename: originalFilename,
            message:
              'Desteklenmeyen dosya türü. PDF, EPUB, CBZ, Markdown veya TXT yükleyebilirsin.',
          });
          continue;
        }
        const { format, ext } = detected;
        const fileHash = await sha256Hex(file.bytes);
        const duplicate = this.store.findByFileHash(fileHash);
        if (duplicate) {
          errors.push({
            filename: originalFilename,
            message: `Bu dosya zaten kütüphanede: “${duplicate.title}”.`,
          });
          continue;
        }

        const id = randomId();
        idForCleanup = id;
        const now = new Date().toISOString();
        const fallbackTitle = fallbackTitleFromFilename(originalFilename);
        let book: StoredBook;

        if (format === 'pdf') {
          if (!hasPdfHeader(file.bytes)) {
            fail(400, 'Bu dosya geçerli bir PDF değil ya da bozuk.');
          }
          const metadata = await this.pdf.inspect(file.bytes);
          const pdfName = `${id}.pdf`;
          await this.storage.writeBytes(
            storageJoin(PDF_DIR, pdfName),
            file.bytes,
          );
          book = {
            id,
            format: 'pdf',
            libraryId: targetLibrary,
            title: cleanLine(metadata.title ?? '', 180) || fallbackTitle,
            author: cleanLine(metadata.author ?? '', 120),
            favorite: false,
            tags: [],
            coverColor: DEFAULT_COVER_COLOR,
            createdAt: now,
            updatedAt: now,
            pdfFile: pdfName,
            coverFile: null,
            pageCount: metadata.pageCount,
            currentPage: 1,
            annotations: [],
            bookmarks: [],
            originalFilename,
            fileHash,
          };
        } else if (format === 'epub') {
          const result = await importEpub({
            bytes: file.bytes,
            bookId: id,
            storage: this.storage,
          });
          await this.storage.writeText(
            storageJoin(DOCUMENTS_DIR, `${id}.json`),
            JSON.stringify(result.document),
          );
          const sourceFile = `${id}.epub`;
          await this.storage.writeBytes(
            storageJoin(FILES_DIR, sourceFile),
            file.bytes,
          );
          book = {
            id,
            format: 'epub',
            libraryId: targetLibrary,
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
            bytes: file.bytes,
            bookId: id,
            storage: this.storage,
          });
          const sourceFile = `${id}.cbz`;
          await this.storage.writeBytes(
            storageJoin(FILES_DIR, sourceFile),
            file.bytes,
          );
          book = {
            id,
            format: 'cbz',
            libraryId: targetLibrary,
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
            bytes: file.bytes,
            originalFilename,
          });
          await this.storage.writeText(
            storageJoin(DOCUMENTS_DIR, `${id}.json`),
            JSON.stringify(result.document),
          );
          const sourceFile = `${id}${ext}`;
          await this.storage.writeBytes(
            storageJoin(FILES_DIR, sourceFile),
            file.bytes,
          );
          book = {
            id,
            format,
            libraryId: targetLibrary,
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

        await this.store.add(book);
        created.push(this.bookDetail(book));
      } catch (error) {
        if (idForCleanup) await this.cleanupNewBookArtifacts(idForCleanup);
        if (error instanceof ImportError || error instanceof LocalApiError) {
          errors.push({ filename: originalFilename, message: error.message });
        } else {
          console.error('[kitaplik] Dosya içe aktarılamadı:', originalFilename, error);
          errors.push({
            filename: originalFilename,
            message: 'Dosya işlenirken beklenmeyen bir sorun oluştu.',
          });
        }
      } finally {
        onProgress?.((fileIndex + 1) / files.length);
      }
    }

    return { books: created, errors };
  }

  async uploadCover(id: string, bytes: Uint8Array): Promise<BookDetail> {
    const book = this.store.get(id);
    if (!book) fail(404, 'Kitap bulunamadı.');
    if (bytes.length === 0) {
      fail(415, 'Kapak için JPEG, PNG veya WebP bir görsel gönder.');
    }
    const extension = imageExtension(bytes);
    if (!extension) fail(415, 'Kapak görseli okunamadı.');
    const coverName = `${book.id}.${extension}`;
    await this.storage.writeBytes(storageJoin(COVER_DIR, coverName), bytes);
    const previousCover = book.coverFile;
    const updated = await this.store.update(book.id, (current) => {
      current.coverFile = coverName;
      current.updatedAt = new Date().toISOString();
    });
    if (!updated) fail(404, 'Kitap bulunamadı.');
    if (previousCover && previousCover !== coverName) {
      await this.storage
        .remove(storageJoin(COVER_DIR, storageBasename(previousCover)))
        .catch(() => undefined);
    }
    return this.bookDetail(updated);
  }

  async createAnnotation(
    bookId: string,
    input: AnnotationInput | DocumentAnnotationInput,
  ): Promise<BookAnnotation> {
    const book = this.store.get(bookId);
    if (!book) fail(404, 'Kitap bulunamadı.');
    const isPdf = book.format === 'pdf';
    const isReflowable = isReflowableFormat(book.format);
    if (!isPdf && !isReflowable) {
      fail(400, 'Notlar ve vurgular bu kitap türünde kullanılamaz.');
    }
    const body = input as unknown as Record<string, unknown>;
    const { kind } = body;
    if (kind !== 'highlight' && kind !== 'note') fail(400, 'Geçersiz not türü.');
    if (!isAnnotationColor(body.color)) fail(400, 'Bu vurgu rengi bilinmiyor.');
    const text = cleanAnnotationExcerpt(body.text);
    const note = kind === 'note' ? cleanAnnotationNote(body.note, false) : null;
    const now = new Date().toISOString();
    if ((book.annotations?.length ?? 0) >= MAX_DOCUMENT_ANNOTATIONS) {
      fail(400, `Bu kitapta en fazla ${MAX_DOCUMENT_ANNOTATIONS} not ve vurgu olabilir.`);
    }

    let annotation: BookAnnotation;
    if (isPdf) {
      const page = typeof body.page === 'number' ? body.page : Number.NaN;
      if (
        !Number.isInteger(page) ||
        page < 1 ||
        (book.pageCount != null && page > book.pageCount)
      ) {
        fail(400, 'Geçersiz sayfa numarası.');
      }
      const rects = cleanAnnotationRects(body.rects);
      annotation = {
        id: randomId(),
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
        fail(400, 'Geçersiz bölüm numarası.');
      }
      const chapterCount = await this.documentChapterCount(book.id);
      if (chapterCount !== null && chapter >= chapterCount) {
        fail(400, 'Geçersiz bölüm numarası.');
      }
      if (
        !Number.isInteger(start) ||
        !Number.isInteger(end) ||
        start < 0 ||
        end > 50_000_000 ||
        end <= start ||
        end - start > MAX_DOCUMENT_ANNOTATION_LENGTH
      ) {
        fail(400, 'Seçim aralığı geçersiz.');
      }
      annotation = {
        id: randomId(),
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

    await this.store.update(book.id, (current) => {
      current.annotations = Array.isArray(current.annotations)
        ? current.annotations
        : [];
      current.annotations.push(annotation);
    });
    return annotation;
  }

  async updateAnnotation(
    bookId: string,
    annotationId: string,
    patch: AnnotationPatch,
  ): Promise<BookAnnotation> {
    const book = this.store.get(bookId);
    if (!book) fail(404, 'Kitap bulunamadı.');
    if (book.format !== 'pdf' && !isReflowableFormat(book.format)) {
      fail(400, 'Notlar ve vurgular bu kitap türünde kullanılamaz.');
    }
    const existing = (book.annotations ?? []).find(
      (annotation) => annotation.id === annotationId,
    );
    if (!existing) fail(404, 'Not bulunamadı.');
    const body = patch as Record<string, unknown>;
    const changes: Partial<Pick<BookAnnotation, 'color' | 'note' | 'kind'>> = {};
    if ('color' in body) {
      if (!isAnnotationColor(body.color)) fail(400, 'Bu vurgu rengi bilinmiyor.');
      changes.color = body.color;
    }
    if ('note' in body) {
      const note = cleanAnnotationNote(body.note, false);
      changes.note = note;
      changes.kind = note ? 'note' : 'highlight';
    }
    if (Object.keys(changes).length === 0) {
      fail(400, 'Güncellenecek bir alan gönderilmedi.');
    }
    let updatedAnnotation: BookAnnotation | undefined;
    await this.store.update(book.id, (current) => {
      const target = (current.annotations ?? []).find(
        (annotation) => annotation.id === annotationId,
      );
      if (!target) return;
      Object.assign(target, changes, { updatedAt: new Date().toISOString() });
      updatedAnnotation = target;
    });
    if (!updatedAnnotation) fail(404, 'Not bulunamadı.');
    return updatedAnnotation;
  }

  async deleteAnnotation(bookId: string, annotationId: string): Promise<void> {
    const book = this.store.get(bookId);
    if (!book) fail(404, 'Kitap bulunamadı.');
    if (book.format !== 'pdf' && !isReflowableFormat(book.format)) {
      fail(400, 'Notlar ve vurgular bu kitap türünde kullanılamaz.');
    }
    const existing = (book.annotations ?? []).find(
      (annotation) => annotation.id === annotationId,
    );
    if (!existing) fail(404, 'Not bulunamadı.');
    await this.store.update(book.id, (current) => {
      current.annotations = (current.annotations ?? []).filter(
        (annotation) => annotation.id !== annotationId,
      );
    });
  }

  private rewriteDocumentAssets(
    book: StoredBook,
    document: ReflowableDocument,
  ): ReflowableDocument {
    if (book.format !== 'epub') return document;
    const prefix = `/api/books/${encodeURIComponent(book.id)}/assets/`;
    const pattern = new RegExp(`${escapeRegExp(prefix)}([A-Za-z0-9._-]+)`, 'g');
    return {
      ...document,
      chapters: document.chapters.map((chapter) => ({
        ...chapter,
        html: chapter.html.replace(pattern, (_match, name: string) => {
          let decoded = name;
          try {
            decoded = decodeURIComponent(name);
          } catch {
            // Keep the raw filename if it is not percent-encoded.
          }
          return this.assetUrl(storageJoin(ASSETS_DIR, book.id, decoded));
        }),
      })),
    };
  }

  async getDocument(id: string): Promise<ReflowableDocument> {
    const book = this.store.get(id);
    if (!book || !isReflowableFormat(book.format)) {
      fail(404, 'Belge içeriği bulunamadı.');
    }
    const raw = await this.storage.readText(
      storageJoin(DOCUMENTS_DIR, `${storageBasename(book.id)}.json`),
    );
    if (raw === null) fail(404, 'Belge içeriği diskte bulunamadı.');
    let parsed: ReflowableDocument;
    try {
      parsed = JSON.parse(raw) as ReflowableDocument;
    } catch {
      fail(500, 'Belge içeriği okunamadı.');
    }
    return this.rewriteDocumentAssets(book, parsed);
  }

  async getDocumentSource(id: string): Promise<DocumentSource> {
    const book = this.store.get(id);
    if (!book) fail(404, 'Kitap bulunamadı.');
    if (book.format !== 'markdown' && book.format !== 'txt') {
      fail(400, 'Yalnızca Markdown ve TXT belgeleri düzenlenebilir.');
    }
    if (!book.sourceFile) fail(404, 'Kaynak dosya bulunamadı.');
    const bytes = await this.storage.readBytes(
      storageJoin(FILES_DIR, storageBasename(book.sourceFile)),
    );
    if (!bytes) fail(404, 'Kaynak dosya diskte bulunamadı.');
    return {
      text: decodeTextBuffer(bytes),
      format: book.format,
      filename: book.originalFilename ?? book.sourceFile,
    };
  }

  async saveDocumentSource(
    id: string,
    text: string,
  ): Promise<DocumentSourceSaveResult> {
    const book = this.store.get(id);
    if (!book) fail(404, 'Kitap bulunamadı.');
    if (book.format !== 'markdown' && book.format !== 'txt') {
      fail(400, 'Yalnızca Markdown ve TXT belgeleri düzenlenebilir.');
    }
    if (!book.sourceFile) fail(404, 'Kaynak dosya bulunamadı.');
    if (!text.trim()) fail(400, 'Belge metni boş olamaz.');
    const originalFilename =
      book.originalFilename ||
      `${book.title}.${book.format === 'markdown' ? 'md' : 'txt'}`;
    let built: ReturnType<typeof buildTextDocument>;
    try {
      built = buildTextDocument({
        format: book.format,
        text,
        originalFilename,
      });
    } catch (error) {
      if (error instanceof ImportError) fail(400, error.message);
      throw error;
    }
    const nextDocument = built.document;
    const remapped = remapAnnotationsForEditedDocument(
      book.annotations ?? [],
      nextDocument,
    );
    const removedBookmarks = book.documentBookmarks?.length ?? 0;
    const sourcePath = storageJoin(FILES_DIR, storageBasename(book.sourceFile));
    const documentPath = storageJoin(DOCUMENTS_DIR, `${book.id}.json`);
    const [oldSource, oldDocument] = await Promise.all([
      this.storage.readBytes(sourcePath),
      this.storage.readText(documentPath),
    ]);
    if (!oldSource || oldDocument === null) {
      fail(404, 'Belge dosyaları diskte bulunamadı.');
    }
    const nextSource = encodeText(text);
    const nextHash = await sha256Hex(nextSource);
    const duplicate = this.store.findByFileHash(nextHash);
    if (duplicate && duplicate.id !== book.id) {
      fail(409, `Bu belge içeriği zaten kütüphanede: “${duplicate.title}”.`);
    }
    const tempSource = `${sourcePath}.${randomId()}.tmp`;
    const tempDocument = `${documentPath}.${randomId()}.tmp`;
    try {
      await this.storage.writeBytes(tempSource, nextSource);
      await this.storage.writeText(tempDocument, JSON.stringify(nextDocument));
      await this.storage.rename(tempSource, sourcePath);
      await this.storage.rename(tempDocument, documentPath);
      await this.store.update(book.id, (current) => {
        current.annotations = remapped.annotations;
        current.documentBookmarks = [];
        current.readingProgress = 0;
        current.currentPage = 1;
        current.fileHash = nextHash;
        current.updatedAt = new Date().toISOString();
      });
    } catch (error) {
      await this.storage.writeBytes(sourcePath, oldSource).catch(() => undefined);
      await this.storage.writeText(documentPath, oldDocument).catch(() => undefined);
      throw error;
    } finally {
      await this.storage.remove(tempSource).catch(() => undefined);
      await this.storage.remove(tempDocument).catch(() => undefined);
    }
    const updated = this.store.get(book.id);
    if (!updated) fail(404, 'Kitap bulunamadı.');
    return {
      book: this.bookDetail(updated),
      removedAnnotations: remapped.removedAnnotations,
      removedBookmarks,
    };
  }

  async exportBackup(): Promise<Uint8Array> {
    return createBackupZip(this.storage);
  }

  async importBackup(input: { name: string; bytes: Uint8Array }): Promise<BackupImportResult> {
    if (!/\.zip$/i.test(input.name)) {
      fail(400, 'Geri yüklenecek dosya bir .zip yedeği olmalı.');
    }
    const stagingDir = `${DATA_ROOT}/.import-${randomId()}`;
    await this.storage.mkdir(stagingDir);
    try {
      try {
        await extractBackupArchive(this.storage, input.bytes, stagingDir);
        await validateStagedBackup(this.storage, stagingDir);
      } catch (error) {
        fail(
          400,
          error instanceof Error ? error.message : 'Yedek dosyası geçersiz.',
        );
      }

      let safetySnapshot: string;
      try {
        safetySnapshot = await createSafetySnapshot(this.storage);
      } catch (error) {
        console.error('[kitaplik] Güvenlik yedeği oluşturulamadı:', error);
        fail(
          500,
          'Geri yükleme öncesi güvenlik yedeği oluşturulamadı. Mevcut kitaplık değiştirilmedi.',
        );
      }

      const directories = ['pdfs', 'files', 'covers', 'documents', 'assets', 'cbz'];
      const livePaths: Record<string, string> = {
        pdfs: PDF_DIR,
        files: FILES_DIR,
        covers: COVER_DIR,
        documents: DOCUMENTS_DIR,
        assets: ASSETS_DIR,
        cbz: CBZ_DIR,
      };
      const stagedPaths: Record<string, string> = {};
      for (const directory of directories) {
        stagedPaths[directory] = storageJoin(stagingDir, directory);
        await this.storage.mkdir(stagedPaths[directory]);
      }
      const oldPaths: Record<string, string> = {};
      const had: Record<string, boolean> = {};
      for (const directory of directories) {
        had[directory] = await this.storage.exists(livePaths[directory]);
        oldPaths[directory] = storageJoin(stagingDir, `old-${directory}`);
      }
      had.library = await this.storage.exists(storageJoin(DATA_ROOT, 'library.json'));
      const oldLibrary = storageJoin(stagingDir, 'old-library.json');
      const stagedLibrary = storageJoin(stagingDir, 'library.json');
      const liveLibrary = storageJoin(DATA_ROOT, 'library.json');

      const restorePrevious = async () => {
        for (const directory of directories) {
          await this.storage
            .remove(livePaths[directory])
            .catch(() => undefined);
          if (had[directory]) {
            await this.storage
              .rename(oldPaths[directory], livePaths[directory])
              .catch(() => undefined);
          }
        }
        await this.storage.remove(liveLibrary).catch(() => undefined);
        if (had.library) {
          await this.storage.rename(oldLibrary, liveLibrary).catch(() => undefined);
        }
      };

      try {
        for (const directory of directories) {
          if (had[directory]) {
            await this.storage.rename(livePaths[directory], oldPaths[directory]);
          }
        }
        if (had.library) {
          await this.storage.rename(liveLibrary, oldLibrary);
        }
        for (const directory of directories) {
          await this.storage.rename(stagedPaths[directory], livePaths[directory]);
        }
        await this.storage.rename(stagedLibrary, liveLibrary);
        this.store = await LibraryStore.open(this.storage);
      } catch (error) {
        console.error('[kitaplik] Yedek geri yüklenemedi, önceki veri korunuyor:', error);
        await restorePrevious();
        fail(500, 'Yedek geri yüklenemedi. Önceki kitaplığın korundu.');
      }

      return {
        ok: true,
        books: this.store.list().length,
        libraries: this.store.listLibraries().length,
        safetySnapshot,
      };
    } finally {
      await this.storage.remove(stagingDir).catch(() => undefined);
    }
  }

  async exportBookPdf(bookId: string): Promise<Uint8Array> {
    const book = this.store.get(bookId);
    if (!book) fail(404, 'Kitap bulunamadı.');
    if (book.format !== 'written') {
      fail(400, 'Yalnızca kendi yazdığın kitaplar PDF olarak dışa aktarılabilir.');
    }
    if (!this.exportPdf) {
      fail(503, 'PDF dışa aktarma bu ortamda kullanılamıyor.');
    }
    try {
      return await this.exportPdf(book);
    } catch (error) {
      if (error instanceof LocalApiError) throw error;
      console.error('[kitaplik] PDF dışa aktarılamadı:', error);
      fail(500, 'PDF oluşturulamadı.');
    }
  }
}
