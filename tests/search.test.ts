import assert from 'node:assert/strict';
import test from 'node:test';
import type { Library } from '../shared/types';
import type { LibraryStore, StoredBook } from '../server/store';
import {
  clearSearchCache,
  findTextMatches,
  makeSearchSnippet,
  normalizeSearchQuery,
  searchLibrary,
} from '../server/search';

const NOW = '2026-01-02T03:04:05.000Z';

test('findTextMatches folds Turkish case, diacritics and whitespace while keeping offsets', () => {
  const text =
    'Kitaplık belgelerini okumak için sakin bir alan sunar.\n\nİkinci satır burada.';
  const matches = findTextMatches(text, normalizeSearchQuery('KITAPLIK\n  BELGELERINI'));
  assert.equal(matches.length, 1);
  assert.equal(
    text.slice(matches[0].start, matches[0].end).replace(/\s+/g, ' '),
    'Kitaplık belgelerini',
  );

  const accentMatches = findTextMatches(text, normalizeSearchQuery('ikinci'));
  assert.equal(accentMatches.length, 1);
  assert.equal(text.slice(accentMatches[0].start, accentMatches[0].end), 'İkinci');

  assert.equal(findTextMatches(text, normalizeSearchQuery('x')).length, 0);
});

test('makeSearchSnippet highlights the matched slice with context', () => {
  const text = 'Bir cümle burada başlar ve aranan kelime ortada geçer, sonra devam eder.';
  const query = normalizeSearchQuery('ARANAN KELIME');
  const [match] = findTextMatches(text, query);
  const snippet = makeSearchSnippet(text, match.start, match.end, 10);
  assert.equal(snippet.match, 'aranan kelime');
  assert.match(snippet.before, /…/);
  assert.match(snippet.after, /…/);
  assert.match(snippet.before, /başlar ve/);
});

test('searchLibrary finds metadata, annotations and written-book content together', async () => {
  clearSearchCache();
  const libraries: Library[] = [
    { id: 'genel', name: 'Genel', createdAt: NOW, updatedAt: NOW },
  ];
  const written: StoredBook = {
    id: 'written-1',
    format: 'written',
    libraryId: 'genel',
    title: 'Bahar Notları',
    author: 'Deniz Yazar',
    favorite: false,
    tags: ['bahar', 'not'],
    coverColor: 'zeytin',
    createdAt: NOW,
    updatedAt: NOW,
    content:
      '<h1>Bahar</h1><p>Kitaplık içinde mutlu bir gün geçti. Mutlu anlar burada.</p>',
  };
  const markdown: StoredBook = {
    id: 'markdown-1',
    format: 'markdown',
    libraryId: 'genel',
    title: 'Eylül Günlüğü',
    author: '',
    favorite: false,
    tags: [],
    coverColor: 'gece',
    createdAt: NOW,
    updatedAt: NOW,
    annotations: [
      {
        id: 'annotation-1',
        chapter: 0,
        start: 0,
        end: 14,
        kind: 'highlight',
        color: 'yellow',
        text: 'Merhaba dünya',
        note: 'Bu notta bahar geçiyor.',
        createdAt: NOW,
        updatedAt: NOW,
      },
    ],
  };
  const store = {
    list: () => [written, markdown],
    listLibraries: () => libraries,
  } as Pick<LibraryStore, 'list' | 'listLibraries'>;

  const bahar = await searchLibrary(store, 'BAHAR');
  assert.ok(bahar.books.some((result) => result.book.id === 'written-1'));
  assert.ok(bahar.books.some((result) => result.book.id === 'markdown-1') === false);
  const writtenContent = bahar.content.filter(
    (result) => result.book.id === 'written-1',
  );
  assert.equal(writtenContent.length, 1);
  assert.equal(writtenContent[0].snippet.match, 'Bahar');
  assert.equal(bahar.annotations.length, 1);
  assert.deepEqual(bahar.annotations[0].matchedFields, ['note']);
  assert.equal(bahar.annotations[0].noteSnippet?.match, 'bahar');
  assert.equal(bahar.annotations[0].locationLabel, 'Bölüm 1');

  const mutlu = await searchLibrary(store, 'mutlu');
  assert.equal(mutlu.totals.content, 2);
  assert.equal(mutlu.content[0].snippet.match, 'mutlu');
  assert.equal(mutlu.annotations.length, 0);

  const textMatch = await searchLibrary(store, 'DUNYA');
  assert.equal(textMatch.annotations.length, 1);
  assert.deepEqual(textMatch.annotations[0].matchedFields, ['text']);
  assert.equal(textMatch.annotations[0].textSnippet?.match, 'dünya');
  assert.equal(textMatch.annotations[0].noteSnippet, null);

  const short = await searchLibrary(store, 'a');
  assert.deepEqual(short.totals, { books: 0, annotations: 0, content: 0 });
});
