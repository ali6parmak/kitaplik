import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import {
  DEFAULT_BOOK_PAGE_SIZE,
  DEFAULT_COVER_COLOR,
  DEFAULT_LIBRARY_ID,
  DEFAULT_LIBRARY_NAME,
  DEFAULT_LINE_HEIGHT,
  DEFAULT_PARAGRAPH_SPACING,
  getCoverTheme,
  isBookPageSize,
  isCoverColor,
  isLineHeightValue,
  isParagraphSpacingValue,
  type BookDetail,
  type BookKind,
  type BookMeta,
  type BookPageSize,
  type CoverColor,
  type Library,
  type PdfAnnotation,
} from '../shared/types';

export interface StoredBook {
  id: string;
  kind: BookKind;
  libraryId: string;
  title: string;
  author: string;
  coverColor: CoverColor;
  createdAt: string;
  updatedAt: string;
  pdfFile?: string | null;
  coverFile?: string | null;
  pageCount?: number | null;
  currentPage?: number;
  content?: string | null;
  lineHeight?: number | null;
  paragraphSpacing?: number | null;
  pageSize?: BookPageSize | null;
  annotations?: PdfAnnotation[] | null;
  originalFilename?: string | null;
}

interface LibraryFile {
  version: 2;
  libraries: Library[];
  books: StoredBook[];
}

interface LoadedState {
  libraries: Library[];
  books: StoredBook[];
  needsPersist: boolean;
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
  private books: StoredBook[];
  private libraries: Library[];

  constructor(private readonly filePath: string) {
    const loaded = this.load();
    this.books = loaded.books;
    this.libraries = loaded.libraries;
    if (loaded.needsPersist) this.persist();
  }

  private load(): LoadedState {
    if (!existsSync(this.filePath)) {
      return { libraries: [createDefaultLibrary()], books: [], needsPersist: false };
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(readFileSync(this.filePath, 'utf8'));
    } catch {
      throw new Error(
        `Kitaplık verisi okunamadı: ${this.filePath}. Dosya bozuk olabilir; yedekten geri yükleyin.`,
      );
    }

    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      !Array.isArray((parsed as { books?: unknown }).books)
    ) {
      throw new Error(`Kitaplık verisi beklenen biçimde değil: ${this.filePath}`);
    }

    const raw = parsed as { version?: unknown; libraries?: unknown; books: unknown[] };
    let needsPersist = raw.version !== 2;

    const libraries: Library[] = [];
    const rawLibraries = Array.isArray(raw.libraries) ? raw.libraries : [];
    if (!Array.isArray(raw.libraries)) needsPersist = true;

    for (const candidate of rawLibraries) {
      if (isLibraryRecord(candidate) && !libraries.some((library) => library.id === candidate.id)) {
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

    const rawBooks = raw.books.filter(
      (book): book is StoredBook =>
        typeof book === 'object' &&
        book !== null &&
        typeof (book as StoredBook).id === 'string' &&
        ((book as StoredBook).kind === 'pdf' || (book as StoredBook).kind === 'written') &&
        typeof (book as StoredBook).title === 'string',
    );
    if (rawBooks.length !== raw.books.length) needsPersist = true;

    for (const book of rawBooks) {
      if (typeof book.libraryId !== 'string' || !libraryIds.has(book.libraryId)) {
        book.libraryId = DEFAULT_LIBRARY_ID;
        needsPersist = true;
      }
      if (book.kind === 'written' && book.lineHeight != null && !isLineHeightValue(book.lineHeight)) {
        book.lineHeight = DEFAULT_LINE_HEIGHT;
        needsPersist = true;
      }
      if (
        book.kind === 'written' &&
        book.paragraphSpacing != null &&
        !isParagraphSpacingValue(book.paragraphSpacing)
      ) {
        book.paragraphSpacing = DEFAULT_PARAGRAPH_SPACING;
        needsPersist = true;
      }
      if (book.kind === 'written' && book.pageSize != null && !isBookPageSize(book.pageSize)) {
        book.pageSize = DEFAULT_BOOK_PAGE_SIZE;
        needsPersist = true;
      }
      if (book.annotations !== undefined && !Array.isArray(book.annotations)) {
        book.annotations = [];
        needsPersist = true;
      }
    }

    return { libraries: sortedLibraries, books: rawBooks, needsPersist };
  }

  private persist(): void {
    const payload: LibraryFile = {
      version: 2,
      libraries: sortLibraries(this.libraries),
      books: this.books,
    };
    const tempPath = `${this.filePath}.${process.pid}.tmp`;
    writeFileSync(tempPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
    renameSync(tempPath, this.filePath);
  }

  list(): StoredBook[] {
    return [...this.books].sort((a, b) => {
      const delta = Date.parse(b.createdAt) - Date.parse(a.createdAt);
      return delta !== 0 ? delta : b.id.localeCompare(a.id);
    });
  }

  get(id: string): StoredBook | undefined {
    return this.books.find((book) => book.id === id);
  }

  add(book: StoredBook): void {
    this.books.push(book);
    this.persist();
  }

  update(id: string, mutate: (book: StoredBook) => void): StoredBook | undefined {
    const book = this.get(id);
    if (!book) return undefined;
    mutate(book);
    this.persist();
    return book;
  }

  remove(id: string): StoredBook | undefined {
    const index = this.books.findIndex((book) => book.id === id);
    if (index === -1) return undefined;
    const [removed] = this.books.splice(index, 1);
    this.persist();
    return removed;
  }

  listLibraries(): Library[] {
    return sortLibraries(this.libraries);
  }

  getLibrary(id: string): Library | undefined {
    return this.libraries.find((library) => library.id === id);
  }

  findLibraryByName(name: string, excludeId?: string): Library | undefined {
    // Turkish lowercasing maps ASCII "I" to "ı", so fold dotless / dotted i
    // variants and diacritics before comparing. This keeps "TECHNICAL" and
    // "technical" from becoming two separate libraries.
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
    return this.books.reduce((count, book) => count + (book.libraryId === id ? 1 : 0), 0);
  }

  addLibrary(library: Library): void {
    this.libraries.push(library);
    this.persist();
  }

  updateLibrary(id: string, mutate: (library: Library) => void): Library | undefined {
    const library = this.getLibrary(id);
    if (!library) return undefined;
    mutate(library);
    this.persist();
    return library;
  }

  removeLibrary(id: string): Library | undefined {
    const index = this.libraries.findIndex((library) => library.id === id);
    if (index === -1) return undefined;
    const [removed] = this.libraries.splice(index, 1);
    this.persist();
    return removed;
  }
}

export function toBookMeta(book: StoredBook): BookMeta {
  const pageCount = book.pageCount ?? null;
  const currentPage = book.currentPage ?? 1;
  const progress =
    book.kind === 'pdf' && pageCount && pageCount > 0
      ? Math.max(0, Math.min(1, currentPage / pageCount))
      : null;
  const version = Date.parse(book.updatedAt) || Date.now();

  return {
    id: book.id,
    kind: book.kind,
    libraryId: book.libraryId || DEFAULT_LIBRARY_ID,
    title: book.title,
    author: book.author,
    coverColor: isCoverColor(book.coverColor)
      ? book.coverColor
      : book.coverColor
        ? getCoverTheme(book.coverColor).id
        : DEFAULT_COVER_COLOR,
    createdAt: book.createdAt,
    updatedAt: book.updatedAt,
    coverUrl: book.coverFile ? `/api/books/${book.id}/cover?v=${version}` : null,
    fileUrl: book.kind === 'pdf' ? `/api/books/${book.id}/file` : null,
    pageCount,
    currentPage,
    progress,
    originalFilename: book.originalFilename ?? null,
  };
}

export function toBookDetail(book: StoredBook): BookDetail {
  return {
    ...toBookMeta(book),
    content: book.kind === 'written' ? (book.content ?? '') : null,
    lineHeight:
      book.kind === 'written'
        ? isLineHeightValue(book.lineHeight)
          ? book.lineHeight
          : DEFAULT_LINE_HEIGHT
        : null,
    paragraphSpacing:
      book.kind === 'written'
        ? isParagraphSpacingValue(book.paragraphSpacing)
          ? book.paragraphSpacing
          : DEFAULT_PARAGRAPH_SPACING
        : null,
    pageSize:
      book.kind === 'written'
        ? isBookPageSize(book.pageSize)
          ? book.pageSize
          : DEFAULT_BOOK_PAGE_SIZE
        : null,
    annotations: book.kind === 'pdf' && Array.isArray(book.annotations) ? book.annotations : [],
  };
}
