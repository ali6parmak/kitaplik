import assert from 'node:assert/strict';
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { LibraryStore, toBookDetail, toBookMeta, type StoredBook } from '../server/store';
import { DEFAULT_LIBRARY_ID, normalizeBookTags } from '../shared/types';

function tempDir(): string {
  return mkdtempSync(path.join(tmpdir(), 'kitaplik-store-'));
}

function makePdf(id: string, title: string): StoredBook {
  const now = new Date().toISOString();
  return {
    id,
    format: 'pdf',
    libraryId: DEFAULT_LIBRARY_ID,
    title,
    author: '',
    coverColor: 'zeytin',
    createdAt: now,
    updatedAt: now,
    pdfFile: `${id}.pdf`,
    coverFile: null,
    pageCount: 100,
    currentPage: 1,
  };
}

test('a version 1 library file migrates into the default library', () => {
  const dir = tempDir();
  try {
    const file = path.join(dir, 'library.json');
    writeFileSync(
      file,
      JSON.stringify({
        version: 1,
        books: [
          {
            id: 'old-book',
            kind: 'pdf',
            title: 'Eski Kitap',
            author: 'Yazar',
            coverColor: 'bordo',
            createdAt: '2025-01-01T00:00:00.000Z',
            updatedAt: '2025-01-02T00:00:00.000Z',
          },
        ],
      }),
    );

    const store = new LibraryStore(file);
    assert.deepEqual(
      store.listLibraries().map((library) => library.id),
      [DEFAULT_LIBRARY_ID],
    );
    assert.equal(store.get('old-book')?.libraryId, DEFAULT_LIBRARY_ID);

    const persisted = JSON.parse(readFileSync(file, 'utf8')) as {
      version: number;
      books: StoredBook[];
    };
    assert.equal(persisted.version, 3);
    assert.equal(persisted.books[0].libraryId, DEFAULT_LIBRARY_ID);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('books preserve progress and fall back to defaults for invalid values', () => {
  const dir = tempDir();
  try {
    const store = new LibraryStore(path.join(dir, 'library.json'));
    const book = makePdf('book-1', 'Deneme');
    store.add(book);
    store.update('book-1', (current) => {
      current.currentPage = 25;
    });

    const meta = toBookMeta(store.get('book-1')!);
    assert.equal(meta.currentPage, 25);
    assert.equal(meta.progress, 0.25);
    assert.equal(meta.title, 'Deneme');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('library names match case- and diacritic-insensitively in Turkish', () => {
  const dir = tempDir();
  try {
    const store = new LibraryStore(path.join(dir, 'library.json'));
    store.addLibrary({
      id: 'teknik',
      name: 'Teknik',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    assert.equal(store.findLibraryByName('TEKNİK')?.id, 'teknik');
    assert.equal(store.findLibraryByName('teknik')?.id, 'teknik');
    assert.equal(store.findLibraryByName('Teknik', 'teknik'), undefined);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('book tags are trimmed, deduplicated and bounded', () => {
  const tags = normalizeBookTags([
    '  #Linux  ',
    'linux',
    'LİNUX',
    '',
    'kaynak',
    ...Array.from({ length: 20 }, (_, index) => `etiket-${index}`),
  ]);
  assert.deepEqual(tags.slice(0, 2), ['Linux', 'kaynak']);
  assert.equal(tags.length, 12);
  assert.equal(new Set(tags.map((tag) => tag.toLocaleLowerCase('tr-TR'))).size, tags.length);
});

test('toBookDetail keeps valid sorted bookmarks and drops out-of-range pages', () => {
  const dir = tempDir();
  try {
    const store = new LibraryStore(path.join(dir, 'library.json'));
    store.add({
      ...makePdf('book-b', 'Yer imli'),
      favorite: true,
      tags: ['linux', 'linux', 'kaynak'],
      bookmarks: [12, 3, 3, 0, -2, 101],
    });
    const meta = toBookMeta(store.get('book-b')!);
    assert.equal(meta.favorite, true);
    assert.deepEqual(meta.tags, ['linux', 'kaynak']);
    assert.deepEqual(toBookDetail(store.get('book-b')!).bookmarks, [3, 12]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('legacy kind/pdfHash records migrate to format/fileHash and persist version 3', () => {
  const dir = tempDir();
  try {
    const file = path.join(dir, 'library.json');
    writeFileSync(
      file,
      JSON.stringify({
        version: 2,
        libraries: [],
        books: [
          {
            id: 'legacy-pdf',
            kind: 'pdf',
            libraryId: DEFAULT_LIBRARY_ID,
            title: 'Eski PDF',
            author: '',
            coverColor: 'zeytin',
            createdAt: '2025-01-01T00:00:00.000Z',
            updatedAt: '2025-01-01T00:00:00.000Z',
            pdfFile: 'legacy.pdf',
            pdfHash: 'abc123',
            pageCount: 100,
            currentPage: 10,
          },
          {
            id: 'legacy-written',
            kind: 'written',
            libraryId: DEFAULT_LIBRARY_ID,
            title: 'Eski Yazı',
            author: '',
            coverColor: 'bordo',
            createdAt: '2025-01-02T00:00:00.000Z',
            updatedAt: '2025-01-02T00:00:00.000Z',
            content: '<p>metin</p>',
            lineHeight: 1.4,
            paragraphSpacing: 0.5,
            pageSize: 'A5',
          },
        ],
      }),
    );

    const store = new LibraryStore(file);
    const pdf = toBookMeta(store.get('legacy-pdf')!);
    assert.equal(pdf.format, 'pdf');
    assert.equal(pdf.progress, 0.1);
    assert.equal(store.findByFileHash('abc123')?.id, 'legacy-pdf');
    assert.equal(toBookDetail(store.get('legacy-written')!).format, 'written');

    const persisted = JSON.parse(readFileSync(file, 'utf8')) as {
      version: number;
      books: Array<Record<string, unknown>>;
    };
    assert.equal(persisted.version, 3);
    assert.equal('kind' in persisted.books[0], false);
    assert.equal('pdfHash' in persisted.books[0], false);
    assert.equal(persisted.books[0].format, 'pdf');
    assert.equal(persisted.books[0].fileHash, 'abc123');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('format-specific metadata exposes reflowable progress and document bookmarks', () => {
  const dir = tempDir();
  try {
    const store = new LibraryStore(path.join(dir, 'library.json'));
    const now = new Date().toISOString();
    store.add({
      id: 'doc-1',
      format: 'markdown',
      libraryId: DEFAULT_LIBRARY_ID,
      title: 'Belge',
      author: '',
      coverColor: 'zeytin',
      createdAt: now,
      updatedAt: now,
      sourceFile: 'doc-1.md',
      pageCount: null,
      currentPage: 1,
      readingProgress: 0.42,
      annotations: [
        {
          id: 'a1',
          chapter: 0,
          start: 2,
          end: 8,
          kind: 'highlight',
          color: 'yellow',
          text: 'merhaba',
          note: null,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: 'bad',
          page: 1,
          kind: 'highlight',
          color: 'yellow',
          text: 'pdf',
          note: null,
          rects: [],
          createdAt: now,
          updatedAt: now,
        },
      ],
      documentBookmarks: [
        { id: 'b1', chapter: 0, offset: 20, label: 'Giriş', createdAt: now },
        { id: 'b2', chapter: -1, offset: 20, label: 'Boş', createdAt: now },
      ],
    });

    const meta = toBookMeta(store.get('doc-1')!);
    assert.equal(meta.format, 'markdown');
    assert.equal(meta.progress, 0.42);
    assert.equal(meta.pageCount, null);
    assert.equal(meta.fileUrl, '/api/books/doc-1/file');

    const detail = toBookDetail(store.get('doc-1')!);
    assert.equal(detail.annotations.length, 1);
    assert.equal(detail.documentBookmarks.length, 1);
    assert.equal(detail.documentBookmarks[0].label, 'Giriş');
    assert.deepEqual(detail.bookmarks, []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('valid backups are created and a corrupt library recovers from them', () => {
  const dir = tempDir();
  try {
    const file = path.join(dir, 'library.json');
    const backups = path.join(dir, 'backups');

    const first = new LibraryStore(file, backups);
    first.add(makePdf('book-a', 'A'));

    // The second session snapshots the previous good file before writing.
    const second = new LibraryStore(file, backups);
    second.add(makePdf('book-b', 'B'));
    assert.equal(existsSync(backups), true);

    // Corrupt the live index; the next startup should restore the snapshot.
    writeFileSync(file, '{ this is not json');
    const recovered = new LibraryStore(file, backups);
    const titles = recovered.list().map((book) => book.title).sort();
    assert.deepEqual(titles, ['A']);
    assert.equal(recovered.get('book-b'), undefined);

    const repaired = JSON.parse(readFileSync(file, 'utf8')) as { books: StoredBook[] };
    assert.deepEqual(
      repaired.books.map((book) => book.id),
      ['book-a'],
    );

    const preserved = readdirSync(backups);
    assert.ok(preserved.some((name) => name.startsWith('corrupt-library-')));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
