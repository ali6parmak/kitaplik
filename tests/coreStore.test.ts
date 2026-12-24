import assert from 'node:assert/strict';
import test from 'node:test';
import {
  LibraryStore,
  toBookDetail,
  toBookMeta,
  type StoredBook,
} from '../src/core/store';
import { DEFAULT_LIBRARY_ID } from '../shared/types';
import { createMemoryStorage } from './helpers/memoryStorage';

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

test('core store migrates a version 1 library into the default library', async () => {
  const storage = createMemoryStorage({
    'data/library.json': JSON.stringify({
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
  });
  const store = await LibraryStore.open(storage);
  assert.deepEqual(
    store.listLibraries().map((library) => library.id),
    [DEFAULT_LIBRARY_ID],
  );
  assert.equal(store.get('old-book')?.libraryId, DEFAULT_LIBRARY_ID);
  const persisted = JSON.parse((await storage.readText('data/library.json'))!) as {
    version: number;
    books: StoredBook[];
  };
  assert.equal(persisted.version, 3);
  assert.equal(persisted.books[0].libraryId, DEFAULT_LIBRARY_ID);
});

test('core store keeps progress, bookmarks, tags and URL resolution', async () => {
  const storage = createMemoryStorage();
  const store = await LibraryStore.open(storage);
  const book = makePdf('book-1', 'Deneme');
  book.tags = ['linux', 'kaynak'];
  book.bookmarks = [12, 3, 3, 101];
  book.coverFile = 'book-1.jpg';
  book.currentPage = 25;
  await store.add(book);
  const meta = toBookMeta(store.get('book-1')!, (path) => `asset://${path}`);
  assert.equal(meta.currentPage, 25);
  assert.equal(meta.progress, 0.25);
  assert.match(meta.coverUrl ?? '', /^asset:\/\/data\/covers\/book-1\.jpg\?v=\d+$/);
  assert.equal(meta.fileUrl, 'asset://data/pdfs/book-1.pdf');
  assert.deepEqual(meta.tags, ['linux', 'kaynak']);
  assert.deepEqual(toBookDetail(store.get('book-1')!).bookmarks, [3, 12]);
});

test('core store finds library names case- and diacritic-insensitively', async () => {
  const storage = createMemoryStorage();
  const store = await LibraryStore.open(storage);
  await store.addLibrary({
    id: 'teknik',
    name: 'Teknik',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
  assert.equal(store.findLibraryByName('TEKNİK')?.id, 'teknik');
  assert.equal(store.findLibraryByName('teknik')?.id, 'teknik');
  assert.equal(store.findLibraryByName('Teknik', 'teknik'), undefined);
});

test('core store recovers a corrupt index from a backup snapshot', async () => {
  const storage = createMemoryStorage();
  const first = await LibraryStore.open(storage);
  await first.add(makePdf('book-a', 'A'));
  const second = await LibraryStore.open(storage);
  await second.add(makePdf('book-b', 'B'));
  assert.ok(
    [...storage.files.keys()].some((path) =>
      path.startsWith('data/backups/library-'),
    ),
  );
  await storage.writeText('data/library.json', '{ this is not json');
  const recovered = await LibraryStore.open(storage);
  assert.deepEqual(
    recovered.list().map((book) => book.title).sort(),
    ['A'],
  );
  assert.equal(recovered.get('book-b'), undefined);
  assert.ok(
    [...storage.files.keys()].some((path) =>
      path.startsWith('data/backups/corrupt-library-'),
    ),
  );
});

test('core store migrates legacy kind/pdfHash and exposes format metadata', async () => {
  const storage = createMemoryStorage({
    'data/library.json': JSON.stringify({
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
      ],
    }),
  });
  const store = await LibraryStore.open(storage);
  const pdf = toBookMeta(store.get('legacy-pdf')!, (path) => `asset://${path}`);
  assert.equal(pdf.format, 'pdf');
  assert.equal(pdf.progress, 0.1);
  assert.equal(store.findByFileHash('abc123')?.id, 'legacy-pdf');
  const persisted = JSON.parse((await storage.readText('data/library.json'))!) as {
    books: Array<Record<string, unknown>>;
  };
  assert.equal('kind' in persisted.books[0], false);
  assert.equal('pdfHash' in persisted.books[0], false);
  assert.equal(persisted.books[0].fileHash, 'abc123');
});
