import assert from 'node:assert/strict';
import test from 'node:test';
import { cleanLine, sanitizeBookContent } from '../server/content';

test('sanitizeBookContent removes scripts, frames and event handlers', () => {
  const result = sanitizeBookContent(
    '<script>alert(1)</script><iframe src="https://example.test"></iframe>' +
      '<p onclick="alert(2)" style="color:#123456">Merhaba <strong>dünya</strong></p>',
  );

  assert.equal(result.includes('<script'), false);
  assert.equal(result.includes('<iframe'), false);
  assert.equal(result.includes('onclick'), false);
  assert.match(result, /<p style="color:#123456">Merhaba <strong>dünya<\/strong><\/p>/);
});

test('sanitizeBookContent strips unsafe CSS values but keeps safe formatting', () => {
  const result = sanitizeBookContent(
    '<p style="color:red;background-image:url(javascript:alert(1));text-align:justify;' +
      'font-family:\'Lora\', serif"><em style="color:rgb(10, 20, 30)">metin</em></p>',
  );

  assert.equal(result.includes('background-image'), false);
  assert.equal(result.includes('javascript:'), false);
  assert.match(result, /text-align:justify/);
  assert.match(result, /font-family:'Lora', serif/);
  assert.match(result, /color:rgb\(10, 20, 30\)/);
});

test('cleanLine collapses whitespace and removes control characters', () => {
  assert.equal(cleanLine('  Bir\u0000  iki\nüç\t ', 50), 'Bir iki üç');
  assert.equal(cleanLine('abcdef', 3), 'abc');
});
