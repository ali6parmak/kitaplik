import assert from 'node:assert/strict';
import test from 'node:test';
import {
  findTrackedTermMatches,
  normalizeTrackedTermKey,
} from '../shared/termMatching';
import {
  MAX_TRACKED_TERMS,
  parseTrackedTerms,
  type TrackedTerm,
} from '../shared/types';

function term(id: string, text: string, color: TrackedTerm['color'] = 'blue'): TrackedTerm {
  return {
    id,
    text,
    color,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

test('findTrackedTermMatches matches whole words case-insensitively', () => {
  const text = "Ali, ALİ'nin ve Alice'in yanında; ayşe değil Ayşe.";
  const matches = findTrackedTermMatches(text, [
    term('ali', 'Ali', 'blue'),
    term('ayse', 'Ayşe', 'green'),
  ]);
  assert.deepEqual(
    matches.map((match) => text.slice(match.start, match.end)),
    ['Ali', 'ALİ', 'ayşe', 'Ayşe'],
  );
  assert.deepEqual(
    matches.map((match) => match.color),
    ['blue', 'blue', 'green', 'green'],
  );
});

test('findTrackedTermMatches handles multi-word phrases across whitespace', () => {
  const text = 'Bilge Kağan konuştu. Bilge\nKağan yine konuştu. Bilge Kağanlık yok.';
  const matches = findTrackedTermMatches(text, [term('bk', 'Bilge Kağan')]);
  assert.deepEqual(
    matches.map((match) => text.slice(match.start, match.end)),
    ['Bilge Kağan', 'Bilge\nKağan'],
  );
});

test('findTrackedTermMatches prefers longer overlapping phrases', () => {
  const text = 'Ali Veli geldi; Ali gitti.';
  const matches = findTrackedTermMatches(text, [
    term('ali', 'Ali'),
    term('ali-veli', 'Ali Veli'),
  ]);
  assert.deepEqual(
    matches.map((match) => [match.termId, text.slice(match.start, match.end)]),
    [
      ['ali-veli', 'Ali Veli'],
      ['ali', 'Ali'],
    ],
  );
});

test('findTrackedTermMatches respects the match limit', () => {
  const text = 'Ali '.repeat(10);
  const matches = findTrackedTermMatches(text, [term('ali', 'Ali')], 3);
  assert.equal(matches.length, 3);
});

test('Turkish folding normalizes case and diacritics', () => {
  assert.equal(normalizeTrackedTermKey('  İSTANBUL  '), 'istanbul');
  assert.equal(normalizeTrackedTermKey('Ayşe  Nur'), 'ayse nur');
});

test('parseTrackedTerms validates shape, colours, duplicates and limits', () => {
  const parsed = parseTrackedTerms([term('a', 'Ali'), term('b', 'Ayşe', 'green')]);
  assert.equal(parsed?.length, 2);
  assert.equal(parseTrackedTerms([{ ...term('a', 'Ali'), color: 'orange' }]), null);
  assert.equal(parseTrackedTerms([term('a', 'Ali'), term('b', 'ali')]), null);
  assert.equal(parseTrackedTerms([term('a', '   ')]), null);
  assert.equal(parseTrackedTerms('not-an-array'), null);
  assert.equal(
    parseTrackedTerms(Array.from({ length: MAX_TRACKED_TERMS + 1 }, (_, index) => term(`t${index}`, `Term ${index}`))),
    null,
  );
});
