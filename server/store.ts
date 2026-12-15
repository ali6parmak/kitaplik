import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import type { BookDetail, BookKind, BookMeta, CoverColor } from '../shared/types';
import { getCoverTheme, isCoverColor } from '../shared/types';

export interface StoredBook {
  id: string;
  kind: BookKind;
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
  originalFilename?: string | null;
}

interface LibraryFile {
  version: 1;
  books: StoredBook[];
}

export class LibraryStore {
  private books: StoredBook[];

  constructor(private readonly filePath: string) {
    this.books = this.load();
  }

  private load(): StoredBook[] {
    if (!existsSync(this.filePath)) return [];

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

    return (parsed as LibraryFile).books.filter(
      (book): book is StoredBook =>
        typeof book?.id === 'string' &&
        (book.kind === 'pdf' || book.kind === 'written') &&
        typeof book.title === 'string',
    );
  }

  private persist(): void {
    const payload: LibraryFile = { version: 1, books: this.books };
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
    title: book.title,
    author: book.author,
    coverColor: isCoverColor(book.coverColor) ? book.coverColor : getCoverTheme(book.coverColor).id,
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
  };
}
