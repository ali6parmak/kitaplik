import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeExternalUrl } from '../shared/pdfLinks';

test('normalizeExternalUrl only accepts safe externally-openable protocols', () => {
  assert.equal(
    normalizeExternalUrl('https://example.com/a b?q=1#x'),
    'https://example.com/a%20b?q=1#x',
  );
  assert.equal(
    normalizeExternalUrl('http://www.nostarch.com/'),
    'http://www.nostarch.com/',
  );
  assert.equal(
    normalizeExternalUrl('mailto:reader@example.com'),
    'mailto:reader@example.com',
  );
  assert.equal(normalizeExternalUrl('tel:+905551112233'), 'tel:+905551112233');
  assert.equal(
    normalizeExternalUrl('/docs/readme', 'https://example.com/library/'),
    'https://example.com/docs/readme',
  );

  assert.equal(normalizeExternalUrl('javascript:alert(1)'), null);
  assert.equal(normalizeExternalUrl('file:///etc/passwd'), null);
  assert.equal(normalizeExternalUrl('data:text/html,hello'), null);
  assert.equal(normalizeExternalUrl('tauri://localhost/'), null);
  assert.equal(normalizeExternalUrl('   '), null);
});

test('normalizeExternalUrl rejects relative URLs when no base is provided', () => {
  assert.equal(normalizeExternalUrl('/relative/path'), null);
});
