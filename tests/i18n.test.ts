import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getLanguage,
  setLanguage,
  t,
  translate,
  translateRuntimeMessage,
} from '../src/lib/i18n';

test('translation falls back to Turkish keys and interpolates values', () => {
  assert.equal(translate('tr', 'Kitap bulunamadı.'), 'Kitap bulunamadı.');
  assert.equal(translate('en', 'Kitap bulunamadı.'), 'Book not found.');
  assert.equal(translate('en', 'Sayfa {0}', [3]), 'Page 3');
  assert.equal(
    translate('en', '{0} kelime · {1} dk okuma', ['120', '1']),
    '120 words · 1 min read',
  );
  assert.equal(translate('en', '“{0}” silinsin mi?', ['Kitap']), 'Delete “Kitap”?');
  assert.equal(translate('en', 'missing-key'), 'missing-key');
  assert.equal(translate('en', 'Sayfa {0}', ['{1}']), 'Page {1}');
  assert.equal(translate('en', '{0} kitap', ['1']), '1 book');
  assert.equal(translate('en', '{0} sayfa', [3]), '3 pages');
});

test('active language switches translations and runtime messages', () => {
  const original = getLanguage();
  try {
    setLanguage('en');
    assert.equal(getLanguage(), 'en');
    assert.equal(t('Kitap bulunamadı.'), 'Book not found.');
    assert.equal(t('“{0}” silinsin mi?', ['Kitap']), 'Delete “Kitap”?');
    assert.equal(t('Kitaplık'), 'Kitaplık');
    assert.equal(translateRuntimeMessage('Kitap bulunamadı.'), 'Book not found.');
    assert.equal(translateRuntimeMessage('Sayfa 7'), 'Page 7');
  } finally {
    setLanguage(original);
  }
});
