import {
  DEFAULT_BOOK_PAGE_SIZE,
  DEFAULT_COVER_COLOR,
  DEFAULT_LIBRARY_ID,
  DEFAULT_LIBRARY_NAME,
  DEFAULT_LINE_HEIGHT,
  DEFAULT_PARAGRAPH_SPACING,
  MAX_BOOKMARKS,
  MAX_DOCUMENT_BOOKMARKS,
  getCoverTheme,
  isAnnotationColor,
  isBookFormat,
  isBookPageSize,
  isCoverColor,
  isImportedFormat,
  isLineHeightValue,
  isPaginatedFormat,
  isParagraphSpacingValue,
  isReflowableFormat,
  normalizeBookTags,
  parseTrackedTerms,
  type BookAnnotation,
  type BookDetail,
  type BookFormat,
  type BookMeta,
  type BookPageSize,
  type CoverColor,
  type DocumentBookmark,
  type Library,
  type TrackedTerm,
} from '../../shared/types';
import {
  BACKUP_DIR,
  COVER_DIR,
  FILES_DIR,
  LIBRARY_FILE,
  PDF_DIR,
  storageBasename,
  storageJoin,
} from './paths';
import type { AppStorage } from './storage';

export interface StoredBook {
  id: string;
  format: BookFormat;
  libraryId: string;
  title: string;
  author: string;
  favorite?: boolean;
  tags?: string[];
  coverColor: CoverColor;
  createdAt: string;
  updatedAt: string;
  pdfFile?: string | null;
  sourceFile?: string | null;
  coverFile?: string | null;
  pageCount?: number | null;
  currentPage?: number;
  readingProgress?: number | null;
  content?: string | null;
  lineHeight?: number | null;
  paragraphSpacing?: number | null;
  pageSize?: BookPageSize | null;
  annotations?: BookAnnotation[] | null;
  trackedTerms?: TrackedTerm[] | null;
  bookmarks?: number[] | null;
  documentBookmarks?: DocumentBookmark[] | null;
  cbzPages?: string[] | null;
  originalFilename?: string | null;
  fileHash?: string | null;
}

interface LibraryFile {
  version: 3;
  libraries: Library[];
  books: StoredBook[];
}

interface LoadedState {
  libraries: Library[];
  books: StoredBook[];
  needsPersist: boolean;
}

export interface LibraryStoreOptions {
  filePath?: string;
  backupDir?: string;
}

function createDefaultLibrary(createdAt = new Date().toISOString()): Library {
  return {
    id: DEFAULT_LIBRARY_ID,
    name: DEFAULT_LIBRARY_NAME,
    createdAt,
    updatedAt: createdAt,
  };
}

function sortLibraries(libraries: Library[]): Library[] {
  return [...libraries].sort((a, b) => {
    if (a.id === DEFAULT_LIBRARY_ID) return -1;
    if (b.id === DEFAULT_LIBRARY_ID) return 1;
    const delta = Date.parse(a.createdAt) - Date.parse(b.createdAt);
    return delta !== 0 ? delta : a.name.localeCompare(b.name, 'tr');
  });
}

function isLibraryRecord(value: unknown): value is Library {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === 'string' &&
    record.id.length > 0 &&
    typeof record.name === 'string' &&
    record.name.trim().length > 0 &&
    typeof record.createdAt === 'string' &&
    typeof record.updatedAt === 'string'
  );
}

export class LibraryStore {
  private books: StoredBook[] = [];
  private libraries: Library[] = [];
  private recoveredFromBackup = false;
  private lastBackupAt = 0;
  private readonly storage: AppStorage;
  private readonly filePath: string;
  private readonly backupDir: string;

  private constructor(
    storage: AppStorage,
    options: LibraryStoreOptions = {},
  ) {
    this.storage = storage;
    this.filePath = options.filePath ?? LIBRARY_FILE;
    this.backupDir = options.backupDir ?? BACKUP_DIR;
  }

  static async open(
    storage: AppStorage,
    options: LibraryStoreOptions = {},
  ): Promise<LibraryStore> {
    const store = new LibraryStore(storage, options);
    const loaded = await store.load();
    store.books = loaded.books;
    store.libraries = loaded.libraries;
    if (loaded.needsPersist) await store.persist();
    return store;
  }

  private async listBackupFiles(): Promise<string[]> {
    const entries = await this.storage.readDir(this.backupDir);
    return entries
      .filter(
        (entry) =>
          entry.isFile && /^library-.*\.json$/.test(entry.name),
      )
      .map((entry) => entry.name)
      .sort()
      .reverse()
      .map((name) => storageJoin(this.backupDir, name));
  }

  private async tryRecoverFromBackup(): Promise<unknown | null> {
    for (const backupFile of await this.listBackupFiles()) {
      try {
        const raw = await this.storage.readText(backupFile);
        if (!raw) continue;
        const parsed: unknown = JSON.parse(raw);
        if (
          typeof parsed === 'object' &&
          parsed !== null &&
          Array.isArray((parsed as { books?: unknown }).books)
        ) {
          console.warn(`[kitaplik] Kitaplık verisi yedekten kurtarılıyor: ${backupFile}`);
          return parsed;
        }
      } catch {
        // Try the next, older backup.
      }
    }
    return null;
  }

  private async load(): Promise<LoadedState> {
    if (!(await this.storage.exists(this.filePath))) {
      return { libraries: [createDefaultLibrary()], books: [], needsPersist: false };
    }

    const rawText = await this.storage.readText(this.filePath);
    let parsed: unknown;
    try {
      if (rawText === null) throw new Error('missing library file');
      parsed = JSON.parse(rawText);
    } catch {
      const recovered = await this.tryRecoverFromBackup();
      if (!recovered) {
        throw new Error(
          `Kitaplık verisi okunamadı: ${this.filePath}. Dosya bozuk olabilir; ${this.backupDir} klasöründeki yedekleri kontrol edin.`,
        );
      }

      try {
        await this.storage.mkdir(this.backupDir);
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        await this.storage.copyFile(
          this.filePath,
          storageJoin(this.backupDir, `corrupt-library-${stamp}.json`),
        );
      } catch (error) {
        console.warn('[kitaplik] Bozuk veri dosyası ayrılamadı:', error);
      }
      this.recoveredFromBackup = true;
      parsed = recovered;
    }

    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      !Array.isArray((parsed as { books?: unknown }).books)
    ) {
      throw new Error(`Kitaplık verisi beklenen biçimde değil: ${this.filePath}`);
    }

    const raw = parsed as { version?: unknown; libraries?: unknown; books: unknown[] };
    let needsPersist = raw.version !== 3;

    const libraries: Library[] = [];
    const rawLibraries = Array.isArray(raw.libraries) ? raw.libraries : [];
    if (!Array.isArray(raw.libraries)) needsPersist = true;

    for (const candidate of rawLibraries) {
      if (
        isLibraryRecord(candidate) &&
        !libraries.some((library) => library.id === candidate.id)
      ) {
        libraries.push({
          id: candidate.id,
          name: candidate.name,
          createdAt: candidate.createdAt,
          updatedAt: candidate.updatedAt,
        });
      } else {
        needsPersist = true;
      }
    }

    if (!libraries.some((library) => library.id === DEFAULT_LIBRARY_ID)) {
      libraries.unshift(createDefaultLibrary());
      needsPersist = true;
    }

    const sortedLibraries = sortLibraries(libraries);
    const libraryIds = new Set(sortedLibraries.map((library) => library.id));

    const rawBooks: StoredBook[] = [];
    for (const rawBook of raw.books) {
      if (typeof rawBook !== 'object' || rawBook === null) {
        needsPersist = true;
        continue;
      }
      const candidate = rawBook as Record<string, unknown>;
      if (typeof candidate.id !== 'string' || typeof candidate.title !== 'string') {
        needsPersist = true;
        continue;
      }

      let format: BookFormat | null = isBookFormat(candidate.format)
        ? candidate.format
        : null;
      if (!format) {
        if (candidate.kind === 'pdf') format = 'pdf';
        else if (candidate.kind === 'written') format = 'written';
      }
      if (!format) {
        needsPersist = true;
        continue;
      }
      if (candidate.format !== format) {
        candidate.format = format;
        needsPersist = true;
      }
      if ('kind' in candidate) {
        delete candidate.kind;
        needsPersist = true;
      }
      if (typeof candidate.pdfHash === 'string') {
        if (typeof candidate.fileHash !== 'string') {
          candidate.fileHash = candidate.pdfHash;
        }
        delete candidate.pdfHash;
        needsPersist = true;
      }
      if (typeof candidate.author !== 'string') {
        candidate.author = '';
        needsPersist = true;
      }
      rawBooks.push(candidate as unknown as StoredBook);
    }
    if (rawBooks.length !== raw.books.length) needsPersist = true;

    for (const book of rawBooks) {
      if (typeof book.libraryId !== 'string' || !libraryIds.has(book.libraryId)) {
        book.libraryId = DEFAULT_LIBRARY_ID;
        needsPersist = true;
      }
      if (
        book.format === 'written' &&
        book.lineHeight != null &&
        !isLineHeightValue(book.lineHeight)
      ) {
        book.lineHeight = DEFAULT_LINE_HEIGHT;
        needsPersist = true;
      }
      if (
        book.format === 'written' &&
        book.paragraphSpacing != null &&
        !isParagraphSpacingValue(book.paragraphSpacing)
      ) {
        book.paragraphSpacing = DEFAULT_PARAGRAPH_SPACING;
        needsPersist = true;
      }
      if (
        book.format === 'written' &&
        book.pageSize != null &&
        !isBookPageSize(book.pageSize)
      ) {
        book.pageSize = DEFAULT_BOOK_PAGE_SIZE;
        needsPersist = true;
      }
      if (book.annotations !== undefined && !Array.isArray(book.annotations)) {
        book.annotations = [];
        needsPersist = true;
      }
      if (book.trackedTerms !== undefined && !Array.isArray(book.trackedTerms)) {
        book.trackedTerms = [];
        needsPersist = true;
      }
      if (
        book.bookmarks !== undefined &&
        book.bookmarks !== null &&
        !Array.isArray(book.bookmarks)
      ) {
        book.bookmarks = [];
        needsPersist = true;
      }
      if (
        book.documentBookmarks !== undefined &&
        book.documentBookmarks !== null &&
        !Array.isArray(book.documentBookmarks)
      ) {
        book.documentBookmarks = [];
        needsPersist = true;
      }
      if (
        book.cbzPages !== undefined &&
        book.cbzPages !== null &&
        !Array.isArray(book.cbzPages)
      ) {
        book.cbzPages = null;
        needsPersist = true;
      }
    }

    return {
      libraries: sortedLibraries,
      books: rawBooks,
      needsPersist: needsPersist || this.recoveredFromBackup,
    };
  }

  private async backupCurrentFile(): Promise<void> {
    if (!(await this.storage.exists(this.filePath))) return;
    const now = Date.now();
    if (now - this.lastBackupAt < 10 * 60 * 1000) return;

    try {
      await this.storage.mkdir(this.backupDir);
      const stamp = new Date(now).toISOString().replace(/[:.]/g, '-');
      await this.storage.copyFile(
        this.filePath,
        storageJoin(this.backupDir, `library-${stamp}.json`),
      );
      this.lastBackupAt = now;

      const backups = await this.listBackupFiles();
      for (const old of backups.slice(20)) {
        await this.storage.remove(old).catch(() => undefined);
      }
    } catch (error) {
      console.warn('[kitaplik] Yedek oluşturulamadı:', error);
    }
  }

  private async persist(): Promise<void> {
    const payload: LibraryFile = {
      version: 3,
      libraries: sortLibraries(this.libraries),
      books: this.books,
    };
    if (this.recoveredFromBackup) {
      this.recoveredFromBackup = false;
    } else {
      await this.backupCurrentFile();
    }
    const tempPath = `${this.filePath}.${Date.now()}.${Math.random()
      .toString(36)
      .slice(2)}.tmp`;
    await this.storage.writeText(tempPath, `${JSON.stringify(payload, null, 2)}\n`);
    await this.storage.rename(tempPath, this.filePath);
  }

  list(): StoredBook[] {
    return [...this.books].sort((a, b) => {
      const delta = Date.parse(b.createdAt) - Date.parse(a.createdAt);
      return delta !== 0 ? delta : b.id.localeCompare(a.id);
    });
  }

  findByFileHash(hash: string): StoredBook | undefined {
    return this.books.find(
      (book) => typeof book.fileHash === 'string' && book.fileHash === hash,
    );
  }

  get(id: string): StoredBook | undefined {
    return this.books.find((book) => book.id === id);
  }

  async add(book: StoredBook): Promise<void> {
    this.books.push(book);
    await this.persist();
  }

  async update(
    id: string,
    mutate: (book: StoredBook) => void,
  ): Promise<StoredBook | undefined> {
    const book = this.get(id);
    if (!book) return undefined;
    mutate(book);
    await this.persist();
    return book;
  }

  async remove(id: string): Promise<StoredBook | undefined> {
    const index = this.books.findIndex((book) => book.id === id);
    if (index === -1) return undefined;
    const [removed] = this.books.splice(index, 1);
    await this.persist();
    return removed;
  }

  listLibraries(): Library[] {
    return sortLibraries(this.libraries);
  }

  getLibrary(id: string): Library | undefined {
    return this.libraries.find((library) => library.id === id);
  }

  findLibraryByName(name: string, excludeId?: string): Library | undefined {
    const fold = (value: string) =>
      value
        .trim()
        .toLocaleLowerCase('tr-TR')
        .replace(/ı/g, 'i')
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '');
    const needle = fold(name);
    return this.libraries.find(
      (library) => library.id !== excludeId && fold(library.name) === needle,
    );
  }

  countBooksInLibrary(id: string): number {
    return this.books.reduce(
      (count, book) => count + (book.libraryId === id ? 1 : 0),
      0,
    );
  }

  async addLibrary(library: Library): Promise<void> {
    this.libraries.push(library);
    await this.persist();
  }

  async updateLibrary(
    id: string,
    mutate: (library: Library) => void,
  ): Promise<Library | undefined> {
    const library = this.getLibrary(id);
    if (!library) return undefined;
    mutate(library);
    await this.persist();
    return library;
  }

  async removeLibrary(id: string): Promise<Library | undefined> {
    const index = this.libraries.findIndex((library) => library.id === id);
    if (index === -1) return undefined;
    const [removed] = this.libraries.splice(index, 1);
    await this.persist();
    return removed;
  }
}

export type AssetUrlResolver = (storagePath: string) => string;

function resolveBookFile(book: StoredBook, assetUrl?: AssetUrlResolver): string | null {
  if (!assetUrl || book.format === 'written') return null;
  const fileName =
    book.format === 'pdf' ? book.pdfFile : book.sourceFile;
  if (!fileName) return null;
  const directory = book.format === 'pdf' ? PDF_DIR : FILES_DIR;
  return assetUrl(storageJoin(directory, storageBasename(fileName)));
}

export function toBookMeta(
  book: StoredBook,
  assetUrl?: AssetUrlResolver,
): BookMeta {
  const format = book.format;
  const pageCount = isPaginatedFormat(format) ? (book.pageCount ?? null) : null;
  const currentPage = book.currentPage ?? 1;
  const progress =
    format === 'written'
      ? null
      : isReflowableFormat(format)
        ? Math.max(
            0,
            Math.min(
              1,
              typeof book.readingProgress === 'number' &&
                Number.isFinite(book.readingProgress)
                ? book.readingProgress
                : 0,
            ),
          )
        : pageCount && pageCount > 0
          ? Math.max(0, Math.min(1, currentPage / pageCount))
          : null;
  const version = Date.parse(book.updatedAt) || Date.now();

  return {
    id: book.id,
    format,
    libraryId: book.libraryId || DEFAULT_LIBRARY_ID,
    title: book.title,
    author: book.author,
    favorite: book.favorite === true,
    tags: Array.isArray(book.tags) ? normalizeBookTags(book.tags) : [],
    coverColor: isCoverColor(book.coverColor)
      ? book.coverColor
      : book.coverColor
        ? getCoverTheme(book.coverColor).id
        : DEFAULT_COVER_COLOR,
    createdAt: book.createdAt,
    updatedAt: book.updatedAt,
    coverUrl:
      book.coverFile && assetUrl
        ? `${assetUrl(storageJoin(COVER_DIR, storageBasename(book.coverFile)))}?v=${version}`
        : null,
    fileUrl: isImportedFormat(format) ? resolveBookFile(book, assetUrl) : null,
    pageCount,
    currentPage,
    progress,
    originalFilename: book.originalFilename ?? null,
  };
}

function validAnnotation(value: unknown, format: BookFormat): value is BookAnnotation {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  if (
    typeof record.id !== 'string' ||
    (record.kind !== 'highlight' && record.kind !== 'note') ||
    !isAnnotationColor(record.color) ||
    typeof record.text !== 'string'
  ) {
    return false;
  }
  if (format === 'pdf') {
    return (
      typeof record.page === 'number' &&
      Number.isInteger(record.page) &&
      record.page >= 1 &&
      Array.isArray(record.rects)
    );
  }
  if (isReflowableFormat(format)) {
    return (
      typeof record.chapter === 'number' &&
      Number.isInteger(record.chapter) &&
      record.chapter >= 0 &&
      typeof record.start === 'number' &&
      Number.isInteger(record.start) &&
      record.start >= 0 &&
      typeof record.end === 'number' &&
      Number.isInteger(record.end) &&
      record.end > record.start
    );
  }
  return false;
}

function normalizeDocumentBookmarks(value: unknown): DocumentBookmark[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const bookmarks: DocumentBookmark[] = [];
  for (const item of value) {
    if (typeof item !== 'object' || item === null) continue;
    const record = item as Record<string, unknown>;
    if (
      typeof record.id !== 'string' ||
      !record.id.trim() ||
      seen.has(record.id) ||
      typeof record.chapter !== 'number' ||
      !Number.isInteger(record.chapter) ||
      record.chapter < 0 ||
      typeof record.offset !== 'number' ||
      !Number.isInteger(record.offset) ||
      record.offset < 0 ||
      typeof record.label !== 'string'
    ) {
      continue;
    }
    seen.add(record.id);
    bookmarks.push({
      id: record.id,
      chapter: record.chapter,
      offset: record.offset,
      label: record.label.replace(/\s+/g, ' ').trim().slice(0, 200),
      createdAt:
        typeof record.createdAt === 'string'
          ? record.createdAt
          : new Date().toISOString(),
    });
    if (bookmarks.length >= MAX_DOCUMENT_BOOKMARKS) break;
  }
  return bookmarks;
}

export function toBookDetail(
  book: StoredBook,
  assetUrl?: AssetUrlResolver,
): BookDetail {
  const format = book.format;
  const pageCount = isPaginatedFormat(format) ? (book.pageCount ?? null) : null;
  const bookmarks =
    isPaginatedFormat(format) && Array.isArray(book.bookmarks)
      ? [
          ...new Set(
            book.bookmarks.filter(
              (page): page is number =>
                Number.isInteger(page) &&
                page >= 1 &&
                (pageCount == null || pageCount <= 0 || page <= pageCount),
            ),
          ),
        ]
          .sort((a, b) => a - b)
          .slice(0, MAX_BOOKMARKS)
      : [];
  const annotations =
    (format === 'pdf' || isReflowableFormat(format)) && Array.isArray(book.annotations)
      ? book.annotations.filter((annotation) => validAnnotation(annotation, format))
      : [];
  const trackedTerms =
    format !== 'cbz' && Array.isArray(book.trackedTerms)
      ? parseTrackedTerms(book.trackedTerms) ?? []
      : [];

  return {
    ...toBookMeta(book, assetUrl),
    content: format === 'written' ? (book.content ?? '') : null,
    lineHeight:
      format === 'written'
        ? isLineHeightValue(book.lineHeight)
          ? book.lineHeight
          : DEFAULT_LINE_HEIGHT
        : null,
    paragraphSpacing:
      format === 'written'
        ? isParagraphSpacingValue(book.paragraphSpacing)
          ? book.paragraphSpacing
          : DEFAULT_PARAGRAPH_SPACING
        : null,
    pageSize:
      format === 'written'
        ? isBookPageSize(book.pageSize)
          ? book.pageSize
          : DEFAULT_BOOK_PAGE_SIZE
        : null,
    annotations,
    trackedTerms,
    bookmarks,
    documentBookmarks: isReflowableFormat(format)
      ? normalizeDocumentBookmarks(book.documentBookmarks)
      : [],
  };
}
