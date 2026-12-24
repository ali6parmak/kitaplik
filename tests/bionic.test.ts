import assert from 'node:assert/strict';
import test from 'node:test';
import { splitBionicWord, splitGraphemes } from '../src/lib/bionic';

test('splitGraphemes keeps combining marks with their base letter', () => {
  assert.deepEqual(splitGraphemes('a\u0301b'), ['a\u0301', 'b']);
  assert.deepEqual(splitGraphemes('İstanbul'), ['İ', 's', 't', 'a', 'n', 'b', 'u', 'l']);
  assert.deepEqual(splitGraphemes(''), []);
});

test('splitBionicWord bolds roughly the opening half of each word', () => {
  assert.deepEqual(splitBionicWord('Kitaplık'), { lead: 'Kita', rest: 'plık' });
  assert.deepEqual(splitBionicWord('Türkiye'), { lead: 'Türk', rest: 'iye' });
  assert.deepEqual(splitBionicWord('çiçek'), { lead: 'çiç', rest: 'ek' });
  assert.deepEqual(splitBionicWord('ve'), { lead: 'v', rest: 'e' });
  assert.deepEqual(splitBionicWord('a'), { lead: 'a', rest: '' });
  assert.deepEqual(splitBionicWord(''), { lead: '', rest: '' });
});

test('splitBionicWord respects grapheme clusters with diacritics', () => {
  const { lead, rest } = splitBionicWord('a\u0301bc');
  assert.equal(lead, 'a\u0301b');
  assert.equal(rest, 'c');
  assert.equal(lead + rest, 'a\u0301bc');
});
