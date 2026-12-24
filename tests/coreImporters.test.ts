import assert from 'node:assert/strict';
import test from 'node:test';
import { strToU8, zipSync } from 'fflate';
import { importCbz } from '../src/core/import-cbz';
import { importTextDocument } from '../src/core/import-document';
import { importEpub } from '../src/core/import-epub';
import { ImportError } from '../src/core/import-utils';
import { createMemoryStorage } from './helpers/memoryStorage';

const PNG_PIXEL = Uint8Array.from(
  Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=',
    'base64',
  ),
);

function zip(entries: Record<string, string | Uint8Array>): Uint8Array {
  const data: Record<string, Uint8Array> = {};
  for (const [name, value] of Object.entries(entries)) {
    data[name] = typeof value === 'string' ? strToU8(value) : value;
  }
  return zipSync(data, { level: 0 });
}

function buildEpub(): Record<string, string | Uint8Array> {
  return {
    mimetype: 'application/epub+zip',
    'META-INF/container.xml': `<?xml version="1.0"?>
      <container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
        <rootfiles>
          <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
        </rootfiles>
      </container>`,
    'OEBPS/content.opf': `<?xml version="1.0" encoding="utf-8"?>
      <package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id">
        <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
          <dc:title>Deneme EPUB</dc:title>
          <dc:creator>Ada Lovelace</dc:creator>
          <meta name="cover" content="cover-img"/>
        </metadata>
        <manifest>
          <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
          <item id="ch1" href="text/ch1.xhtml" media-type="application/xhtml+xml"/>
          <item id="ch2" href="text/ch2.xhtml" media-type="application/xhtml+xml"/>
          <item id="cover-img" href="images/cover.png" media-type="image/png" properties="cover-image"/>
          <item id="pic" href="images/pic.png" media-type="image/png"/>
        </manifest>
        <spine>
          <itemref idref="ch1"/>
          <itemref idref="ch2"/>
        </spine>
      </package>`,
    'OEBPS/nav.xhtml': `<?xml version="1.0" encoding="utf-8"?>
      <html xmlns="http://www.w3.org/1999/xhtml">
        <body>
          <nav epub:type="toc">
            <ol>
              <li><a href="text/ch1.xhtml">Birinci Bölüm</a>
                <ol><li><a href="text/ch1.xhtml#alt">Alt Başlık</a></li></ol>
              </li>
              <li><a href="text/ch2.xhtml">İkinci Bölüm</a></li>
            </ol>
          </nav>
        </body>
      </html>`,
    'OEBPS/text/ch1.xhtml': `<?xml version="1.0" encoding="utf-8"?>
      <html xmlns="http://www.w3.org/1999/xhtml"><body>
        <h1>Birinci Bölüm</h1>
        <p onclick="alert(1)"><script>alert("x")</script>Merhaba <a href="ch2.xhtml#hedef">ikinciye git</a></p>
        <p><a href="https://example.com">dış bağlantı</a></p>
        <p><img src="../images/pic.png" srcset="x.png 2x" alt="Resim"/></p>
        <h2 id="alt">Alt Başlık</h2>
      </body></html>`,
    'OEBPS/text/ch2.xhtml': `<?xml version="1.0" encoding="utf-8"?>
      <html xmlns="http://www.w3.org/1999/xhtml"><body>
        <h2 id="hedef">İkinci Bölüm</h2>
        <p>Son söz.</p>
      </body></html>`,
    'OEBPS/images/cover.png': PNG_PIXEL,
    'OEBPS/images/pic.png': PNG_PIXEL,
    'OEBPS/styles/style.css': 'body { display: none; }',
  };
}

test('core EPUB importer extracts metadata, TOC, cover and sanitized assets', async () => {
  const storage = createMemoryStorage();
  const result = await importEpub({
    bytes: zip(buildEpub()),
    bookId: 'book-1',
    storage,
  });
  assert.equal(result.title, 'Deneme EPUB');
  assert.equal(result.author, 'Ada Lovelace');
  assert.equal(result.coverFile, 'book-1.png');
  assert.equal(await storage.exists('data/covers/book-1.png'), true);
  assert.equal(result.document.chapters.length, 2);
  assert.equal(result.document.toc.length, 2);
  assert.deepEqual(
    result.document.toc[0].children.map((item) => item.label),
    ['Alt Başlık'],
  );
  assert.equal(result.document.toc[0].children[0].anchor, 'alt');
  assert.equal(result.document.toc[1].chapter, 1);
  const firstHtml = result.document.chapters[0].html;
  assert.doesNotMatch(firstHtml, /<script|onclick|display:\s*none/i);
  assert.match(firstHtml, /data-kitaplik-jump="1"/);
  assert.match(firstHtml, /data-kitaplik-anchor="hedef"/);
  assert.match(firstHtml, /target="_blank"/);
  assert.match(firstHtml, /\/api\/books\/book-1\/assets\/asset-0001\.png/);
  assert.doesNotMatch(firstHtml, /srcset/);
  assert.equal(await storage.exists('data/assets/book-1/asset-0001.png'), true);
});

test('core EPUB importer rejects DRM and broken packages', async () => {
  const storage = createMemoryStorage();
  await assert.rejects(
    importEpub({
      bytes: zip({ ...buildEpub(), 'META-INF/rights.xml': '<rights/>' }),
      bookId: 'drm',
      storage,
    }),
    /DRM korumalı/,
  );
  await assert.rejects(
    importEpub({
      bytes: strToU8('not a zip'),
      bookId: 'broken',
      storage,
    }),
    ImportError,
  );
});

test('core markdown importer builds TOC and sanitizes HTML', () => {
  const result = importTextDocument({
    format: 'markdown',
    bytes: strToU8(
      [
        '---',
        'title: "Markdown Denemesi"',
        'author: "Yazar Kişi"',
        '---',
        '',
        '# Giriş',
        '',
        'Merhaba **dünya**. <script>alert(1)</script>',
        '',
        '## Detaylar',
        '',
        '## Sonuç',
      ].join('\n'),
    ),
    originalFilename: 'notlar.md',
  });
  assert.equal(result.title, 'Markdown Denemesi');
  assert.equal(result.author, 'Yazar Kişi');
  assert.equal(result.document.format, 'markdown');
  assert.equal(result.document.toc[0].label, 'Giriş');
  assert.deepEqual(
    result.document.toc[0].children.map((item) => item.label),
    ['Detaylar', 'Sonuç'],
  );
  const html = result.document.chapters[0].html;
  assert.doesNotMatch(html, /<script/i);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /<h1 id="giris">/);
});

test('core TXT importer decodes BOM and escapes HTML', () => {
  const body = strToU8('İlk satır <b>kalın değil</b>\naynı paragraf\n\nİkinci paragraf');
  const bytes = new Uint8Array(3 + body.length);
  bytes.set([0xef, 0xbb, 0xbf]);
  bytes.set(body, 3);
  const result = importTextDocument({
    format: 'txt',
    bytes,
    originalFilename: 'gunluk.txt',
  });
  assert.equal(result.title, 'gunluk');
  assert.equal(result.document.toc.length, 0);
  const html = result.document.chapters[0].html;
  assert.match(html, /<p>İlk satır &lt;b&gt;kalın değil&lt;\/b&gt;<br>aynı paragraf<\/p>/);
  assert.equal(result.document.wordCount, 8);
});

test('core CBZ importer natural-sorts pages, extracts cover and ignores extras', async () => {
  const storage = createMemoryStorage();
  const result = await importCbz({
    bytes: zip({
      '0010.jpg': PNG_PIXEL,
      '0002.jpg': PNG_PIXEL,
      '0001.jpg': PNG_PIXEL,
      'notes.txt': 'ignore',
      '__MACOSX/._ghost.jpg': 'ignore',
    }),
    bookId: 'comic-1',
    storage,
  });
  assert.equal(result.pageCount, 3);
  assert.deepEqual(result.cbzPages, ['page-0001.jpg', 'page-0002.jpg', 'page-0003.jpg']);
  assert.equal(result.coverFile, 'comic-1.jpg');
  for (const page of result.cbzPages) {
    assert.equal(await storage.exists(`data/cbz/comic-1/${page}`), true);
  }
  assert.equal(await storage.exists('data/covers/comic-1.jpg'), true);
  assert.equal(await storage.exists('data/cbz/comic-1/notes.txt'), false);
});

test('core CBZ importer rejects archives without supported images', async () => {
  const storage = createMemoryStorage();
  await assert.rejects(
    importCbz({
      bytes: zip({ 'readme.txt': 'no images' }),
      bookId: 'empty',
      storage,
    }),
    /görüntü sayfası/,
  );
});

test('core CBZ importer has no page-count cap', async () => {
  const storage = createMemoryStorage();
  const entries: Record<string, Uint8Array> = {};
  for (let index = 1; index <= 3001; index += 1) {
    entries[`${String(index).padStart(5, '0')}.jpg`] = PNG_PIXEL;
  }
  const result = await importCbz({
    bytes: zip(entries),
    bookId: 'long-comic',
    storage,
  });
  assert.equal(result.pageCount, 3001);
  assert.equal(result.cbzPages.length, 3001);
  assert.equal(await storage.exists('data/cbz/long-comic/page-3001.jpg'), true);
});
