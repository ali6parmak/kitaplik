import assert from 'node:assert/strict';
import test from 'node:test';
import { strToU8 } from 'fflate';
import { LocalCore } from '../src/core/localApi';
import type { LocalPdfAdapter } from '../src/core/localApi';
import { DEFAULT_LIBRARY_ID } from '../shared/types';
import { createMemoryStorage, type MemoryStorage } from './helpers/memoryStorage';

const pdfAdapter: LocalPdfAdapter = {
  async inspect() {
    return { title: 'PDF Başlığı', author: 'PDF Yazarı', pageCount: 5 };
  },
  async extractSegments() {
    return [{ page: 1, label: 'Sayfa 1', text: 'pdf içinde merhaba dünya' }];
  },
};

async function openCore(storage: MemoryStorage): Promise<LocalCore> {
  return LocalCore.open({
    storage,
    assetUrl: (path) => `asset://${path}`,
    pdf: pdfAdapter,
  });
}

test('local core manages libraries and written books', async () => {
  const storage = createMemoryStorage();
  const core = await openCore(storage);
  const library = await core.createLibrary('Deneme');
  assert.equal(library.name, 'Deneme');
  await assert.rejects(() => core.createLibrary('Deneme'), /zaten var/);
  await assert.rejects(
    () => core.deleteLibrary(DEFAULT_LIBRARY_ID),
    /Genel kütüphane silinemez/,
  );

  const book = await core.createBook({
    title: 'Yeni Kitap',
    author: 'Yazar',
    content: '<p>Merhaba dünya</p><script>alert(1)</script>',
    coverColor: 'zeytin',
    libraryId: library.id,
  });
  assert.equal(book.format, 'written');
  assert.equal(book.libraryId, library.id);
  assert.doesNotMatch(book.content ?? '', /<script/);
  const updated = await core.updateBook(book.id, {
    title: 'Güncel Kitap',
    favorite: true,
    tags: [' deneme ', 'deneme'],
  });
  assert.equal(updated.title, 'Güncel Kitap');
  assert.equal(updated.favorite, true);
  assert.deepEqual(updated.tags, ['deneme']);
  assert.equal((await core.listBooks()).length, 1);
  assert.deepEqual((await core.listLibraries()).map((item) => item.name), [
    'Genel',
    'Deneme',
  ]);
  await core.deleteBook(book.id);
  assert.equal((await core.listBooks()).length, 0);
});

test('local core imports markdown, reads documents and searches content', async () => {
  const storage = createMemoryStorage();
  const core = await openCore(storage);
  const upload = await core.uploadFiles(
    [
      {
        name: 'notlar.md',
        bytes: strToU8('# Giriş\n\nMerhaba dünya.'),
      },
    ],
    DEFAULT_LIBRARY_ID,
  );
  assert.equal(upload.books.length, 1);
  assert.equal(upload.errors.length, 0);
  const book = upload.books[0];
  assert.equal(book.format, 'markdown');
  assert.equal(book.title, 'Giriş');
  assert.equal(book.fileUrl, `asset://data/files/${book.id}.md`);

  const document = await core.getDocument(book.id);
  assert.equal(document.chapters.length, 1);
  assert.match(document.chapters[0].html, /Merhaba dünya/);

  const annotation = await core.createAnnotation(book.id, {
    kind: 'highlight',
    color: 'yellow',
    text: 'Merhaba',
    chapter: 0,
    start: 0,
    end: 7,
  });
  assert.equal(annotation.kind, 'highlight');
  const detail = await core.getBook(book.id);
  assert.equal(detail.annotations.length, 1);

  const search = await core.searchGlobal('dünya');
  assert.equal(search.totals.content, 1);
  assert.equal(search.totals.annotations, 0);
  const annotationSearch = await core.searchGlobal('merhaba');
  assert.equal(annotationSearch.totals.annotations, 1);

  const source = await core.getDocumentSource(book.id);
  assert.equal(source.format, 'markdown');
  const saved = await core.saveDocumentSource(
    book.id,
    '# Giriş\n\nMerhaba dünya yeniden.',
  );
  assert.equal(saved.book.format, 'markdown');
  assert.equal(saved.removedAnnotations, 0);
  assert.equal(saved.removedBookmarks, 0);
  assert.equal((await core.getBook(book.id)).annotations.length, 1);
});

test('local core persists tracked terms and validates them', async () => {
  const storage = createMemoryStorage();
  const core = await openCore(storage);
  const upload = await core.uploadFiles(
    [{ name: 'karakterler.md', bytes: strToU8('# Karakterler\n\nAli ve Ayşe.') }],
    DEFAULT_LIBRARY_ID,
  );
  const book = upload.books[0];
  const terms = [
    {
      id: 'term-ali',
      text: 'Ali',
      color: 'blue' as const,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'term-ayse',
      text: 'Ayşe',
      color: 'pink' as const,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
  ];
  const updated = await core.updateBook(book.id, { trackedTerms: terms });
  assert.deepEqual(updated.trackedTerms, terms);

  const reopened = await openCore(storage);
  assert.deepEqual((await reopened.getBook(book.id)).trackedTerms, terms);

  await assert.rejects(
    () =>
      core.updateBook(book.id, {
        trackedTerms: [terms[0], { ...terms[1], text: 'ali' }],
      }),
    /İzlenen kelimeler geçersiz/,
  );
  assert.deepEqual((await core.getBook(book.id)).trackedTerms, terms);
});

test('local core imports PDF metadata and rejects duplicate files', async () => {
  const storage = createMemoryStorage();
  const core = await openCore(storage);
  const bytes = strToU8('%PDF-1.4 test');
  const upload = await core.uploadFiles(
    [{ name: 'kitap.pdf', bytes }],
    DEFAULT_LIBRARY_ID,
  );
  assert.equal(upload.books.length, 1);
  const book = upload.books[0];
  assert.equal(book.title, 'PDF Başlığı');
  assert.equal(book.author, 'PDF Yazarı');
  assert.equal(book.pageCount, 5);
  assert.equal(book.coverUrl, null);
  assert.equal(book.fileUrl, `asset://data/pdfs/${book.id}.pdf`);

  const duplicate = await core.uploadFiles(
    [{ name: 'kopya.pdf', bytes }],
    DEFAULT_LIBRARY_ID,
  );
  assert.equal(duplicate.books.length, 0);
  assert.match(duplicate.errors[0].message, /zaten kütüphanede/);
  const search = await core.searchGlobal('merhaba');
  assert.equal(search.totals.content, 1);
});

test('local core exports and restores backups atomically', async () => {
  const storage = createMemoryStorage();
  const core = await openCore(storage);
  const first = await core.createBook({
    title: 'Birinci',
    author: '',
    content: '<p>ilk</p>',
    coverColor: 'zeytin',
  });
  const backup = await core.exportBackup();
  await core.createBook({
    title: 'İkinci',
    author: '',
    content: '<p>ikinci</p>',
    coverColor: 'zeytin',
  });
  assert.equal((await core.listBooks()).length, 2);

  const result = await core.importBackup({ name: 'yedek.zip', bytes: backup });
  assert.equal(result.ok, true);
  assert.equal(result.books, 1);
  assert.equal(result.libraries, 1);
  assert.match(result.safetySnapshot ?? '', /^pre-import-/);
  const books = await core.listBooks();
  assert.equal(books.length, 1);
  assert.equal(books[0].id, first.id);
});

test('local core uploads covers and updates annotations', async () => {
  const storage = createMemoryStorage();
  const core = await openCore(storage);
  const book = await core.createBook({
    title: 'Kapaklı',
    author: '',
    content: '<p>metin</p>',
    coverColor: 'zeytin',
  });
  // Minimal PNG header is enough for the local cover validator.
  const png = Uint8Array.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3,
  ]);
  const withCover = await core.uploadCover(book.id, png);
  assert.match(
    withCover.coverUrl ?? '',
    new RegExp(`^asset://data/covers/${book.id}\\.png\\?v=\\d+$`),
  );

  const docUpload = await core.uploadFiles(
    [{ name: 'metin.md', bytes: strToU8('# Metin\n\nBir cümle.') }],
    DEFAULT_LIBRARY_ID,
  );
  const docBook = docUpload.books[0];
  const annotation = await core.createAnnotation(docBook.id, {
    kind: 'note',
    color: 'yellow',
    text: 'Bir cümle',
    note: 'Not',
    chapter: 0,
    start: 0,
    end: 9,
  });
  const updated = await core.updateAnnotation(docBook.id, annotation.id, {
    note: 'Güncel not',
  });
  assert.equal(updated.note, 'Güncel not');
  assert.equal(updated.kind, 'note');
  await core.deleteAnnotation(docBook.id, annotation.id);
  assert.equal((await core.getBook(docBook.id)).annotations.length, 0);
});
