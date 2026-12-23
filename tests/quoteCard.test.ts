import assert from 'node:assert/strict';
import test from 'node:test';
import {
  QUOTE_CARD_STYLES,
  fitWrappedText,
  getQuoteCardStyle,
  layoutQuoteCardText,
  normalizeQuoteCardText,
  truncateQuoteCardText,
  wrapQuoteCardText,
} from '../src/lib/quoteCard';

const measure = (text: string, fontSize: number) => text.length * fontSize * 0.55;

test('quote card text normalises whitespace and truncates at word boundaries', () => {
  assert.equal(normalizeQuoteCardText('  bir   iki\nüç  '), 'bir iki üç');
  const long = Array.from({ length: 80 }, (_, index) => `kelime${index}`).join(' ');
  const truncated = truncateQuoteCardText(long, 60);
  assert.ok(truncated.endsWith('…'));
  assert.ok(Array.from(truncated).length <= 60);
  assert.equal(truncateQuoteCardText('Kısa bir alıntı.', 60), 'Kısa bir alıntı.');
});

test('quote card wrapping respects the width and keeps every word', () => {
  const text = 'Kitaplıkta sakin bir akşam geçirmek iyi gelir';
  const lines = wrapQuoteCardText(text, 300, measure, 24);
  assert.ok(lines.length >= 2);
  assert.equal(lines.join(' '), text);
  for (const line of lines) {
    assert.ok(measure(line, 24) <= 300, `Satır çok geniş: ${line}`);
  }
});

test('quote card layout shrinks long quotes to fit the text area', () => {
  const long = Array.from({ length: 70 }, (_, index) => `kelime${index}`).join(' ');
  const layout = layoutQuoteCardText(long, 600, 300, measure);
  assert.ok(layout.fontSize < 78);
  assert.ok(layout.lines.length * layout.lineHeight <= 300);
  for (const line of layout.lines) {
    assert.ok(measure(line, layout.fontSize) <= 600);
  }
});

test('fitWrappedText limits titles and adds an ellipsis', () => {
  const title =
    'Çok uzun bir kitap adı buraya kadar sığmayabilir ve birkaç satıra bölünmesi gerekir';
  const lines = fitWrappedText(title, 260, 2, measure, 24);
  assert.equal(lines.length, 2);
  assert.ok(lines[1].endsWith('…'));
  for (const line of lines) {
    assert.ok(measure(line, 24) <= 260);
  }
});

test('quote card styles are complete and addressable by id', () => {
  assert.equal(QUOTE_CARD_STYLES.length, 4);
  assert.deepEqual(
    QUOTE_CARD_STYLES.map((style) => style.id),
    ['cream', 'night', 'sakura', 'forest'],
  );
  for (const style of QUOTE_CARD_STYLES) {
    assert.ok(style.label);
    assert.ok(style.ink);
    assert.ok(style.inkSoft);
    assert.ok(style.accent);
    assert.equal(getQuoteCardStyle(style.id).id, style.id);
  }
});
