import assert from 'node:assert/strict';
import {
  createWriteStream,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import test from 'node:test';
import yazl from 'yazl';
import { importCbz } from '../server/import-cbz';
import { importTextDocument } from '../server/import-document';
import { importEpub } from '../server/import-epub';
import { ImportError } from '../server/import-utils';
import type { ReflowableDocument } from '../shared/types';

const PNG_PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=',
  'base64',
);

function tempDir(): string {
  return mkdtempSync(path.join(tmpdir(), 'kitaplik-import-'));
}

async function writeZip(filePath: string, entries: Record<string, string | Buffer>) {
  const zip = new yazl.ZipFile();
  for (const [name, content] of Object.entries(entries)) {
    zip.addBuffer(Buffer.isBuffer(content) ? content : Buffer.from(content), name);
  }
  zip.end();
  await pipeline(zip.outputStream, createWriteStream(filePath));
}

function buildEpubZip(): Record<string, string | Buffer> {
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

test('EPUB importer extracts metadata, chapters, TOC, cover and sanitized assets', async () => {
  const dir = tempDir();
  try {
    const source = path.join(dir, 'book.epub');
    await writeZip(source, buildEpubZip());
    const coverDir = path.join(dir, 'covers');
    const assetsDir = path.join(dir, 'assets');
    const documentFile = path.join(dir, 'documents', 'book-1.json');
    const { mkdirSync } = await import('node:fs');
    mkdirSync(coverDir, { recursive: true });
    mkdirSync(path.dirname(documentFile), { recursive: true });

    const result = await importEpub({
      filePath: source,
      bookId: 'book-1',
      coverDir,
      assetsDir,
      documentFile,
    });

    assert.equal(result.title, 'Deneme EPUB');
    assert.equal(result.author, 'Ada Lovelace');
    assert.equal(result.coverFile, 'book-1.png');
    assert.equal(existsSync(path.join(coverDir, 'book-1.png')), true);
    assert.equal(result.document.chapters.length, 2);
    assert.equal(result.document.toc.length, 2);
    assert.deepEqual(result.document.toc[0].children.map((item) => item.label), [
      'Alt Başlık',
    ]);
    assert.equal(result.document.toc[0].children[0].anchor, 'alt');
    assert.equal(result.document.toc[1].chapter, 1);
    assert.ok(result.document.wordCount > 0);

    const firstHtml = result.document.chapters[0].html;
    assert.doesNotMatch(firstHtml, /<script|onclick|display:\s*none/i);
    assert.match(firstHtml, /data-kitaplik-jump="1"/);
    assert.match(firstHtml, /data-kitaplik-anchor="hedef"/);
    assert.match(firstHtml, /target="_blank"/);
    assert.match(firstHtml, /\/api\/books\/book-1\/assets\/asset-0001\.png/);
    assert.doesNotMatch(firstHtml, /srcset/);
    assert.equal(
      existsSync(path.join(assetsDir, 'book-1', 'asset-0001.png')),
      true,
    );

    const stored = JSON.parse(readFileSync(documentFile, 'utf8')) as ReflowableDocument;
    assert.equal(stored.format, 'epub');
    assert.equal(stored.chapters.length, 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('EPUB importer rejects DRM-protected and broken packages', async () => {
  const dir = tempDir();
  try {
    const drmPath = path.join(dir, 'drm.epub');
    await writeZip(drmPath, {
      ...buildEpubZip(),
      'META-INF/rights.xml': '<rights/>',
    });
    await assert.rejects(
      importEpub({
        filePath: drmPath,
        bookId: 'drm',
        coverDir: path.join(dir, 'covers'),
        assetsDir: path.join(dir, 'assets'),
        documentFile: path.join(dir, 'drm.json'),
      }),
      /DRM korumalı/,
    );

    const brokenPath = path.join(dir, 'broken.epub');
    writeFileSync(brokenPath, 'not a zip');
    await assert.rejects(
      importEpub({
        filePath: brokenPath,
        bookId: 'broken',
        coverDir: path.join(dir, 'covers'),
        assetsDir: path.join(dir, 'assets'),
        documentFile: path.join(dir, 'broken.json'),
      }),
      ImportError,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Markdown importer builds TOC and sanitizes HTML', () => {
  const dir = tempDir();
  try {
    const filePath = path.join(dir, 'notlar.md');
    writeFileSync(
      filePath,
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
        '- Madde bir',
        '- Madde iki',
        '',
        '[Bağlantı](https://example.com)',
        '',
        '[Giriş bağlantısı](#giris)',
        '',
        '[Yerel dosya](foo.md)',
        '',
        '![Kedi](cat.png)',
        '',
        '## Sonuç',
      ].join('\n'),
    );
    const result = importTextDocument({
      format: 'markdown',
      filePath,
      originalFilename: 'notlar.md',
    });
    assert.equal(result.title, 'Markdown Denemesi');
    assert.equal(result.author, 'Yazar Kişi');
    assert.equal(result.document.format, 'markdown');
    assert.equal(result.document.chapters.length, 1);
    assert.equal(result.document.toc.length, 1);
    assert.equal(result.document.toc[0].label, 'Giriş');
    assert.deepEqual(result.document.toc[0].children.map((item) => item.label), [
      'Detaylar',
      'Sonuç',
    ]);
    const html = result.document.chapters[0].html;
    assert.doesNotMatch(html, /<script/i);
    assert.match(html, /&lt;script&gt;/);
    assert.match(html, /target="_blank"/);
    assert.match(
      html,
      /href="#"[^>]*data-kitaplik-jump="0"[^>]*data-kitaplik-anchor="giris"/,
    );
    assert.match(html, /<a>Yerel dosya<\/a>/);
    assert.match(html, /\[Görsel: Kedi\]/);
    assert.match(html, /<h1 id="giris">/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('TXT importer escapes paragraphs and decodes UTF-8 BOM', () => {
  const dir = tempDir();
  try {
    const filePath = path.join(dir, 'gunluk.txt');
    writeFileSync(
      filePath,
      Buffer.concat([
        Buffer.from([0xef, 0xbb, 0xbf]),
        Buffer.from('İlk satır <b>kalın değil</b>\naynı paragraf\n\nİkinci paragraf', 'utf8'),
      ]),
    );
    const result = importTextDocument({
      format: 'txt',
      filePath,
      originalFilename: 'gunluk.txt',
    });
    assert.equal(result.title, 'gunluk');
    assert.equal(result.document.format, 'txt');
    assert.equal(result.document.toc.length, 0);
    const html = result.document.chapters[0].html;
    assert.match(html, /<p>İlk satır &lt;b&gt;kalın değil&lt;\/b&gt;<br>aynı paragraf<\/p>/);
    assert.match(html, /<p>İkinci paragraf<\/p>/);
    assert.equal(result.document.wordCount, 8);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('CBZ importer natural-sorts pages, extracts cover and ignores extras', async () => {
  const dir = tempDir();
  try {
    const source = path.join(dir, 'manga.cbz');
    await writeZip(source, {
      '0010.jpg': PNG_PIXEL,
      '0002.jpg': PNG_PIXEL,
      '0001.jpg': PNG_PIXEL,
      'notes.txt': 'ignore',
      '__MACOSX/._ghost.jpg': 'ignore',
    });
    const coverDir = path.join(dir, 'covers');
    const cbzDir = path.join(dir, 'cbz');
    const { mkdirSync } = await import('node:fs');
    mkdirSync(coverDir, { recursive: true });
    mkdirSync(cbzDir, { recursive: true });
    const result = await importCbz({
      filePath: source,
      bookId: 'comic-1',
      coverDir,
      cbzDir,
    });
    assert.equal(result.pageCount, 3);
    assert.deepEqual(result.cbzPages, ['page-0001.jpg', 'page-0002.jpg', 'page-0003.jpg']);
    assert.equal(result.coverFile, 'comic-1.jpg');
    for (const page of result.cbzPages) {
      assert.equal(existsSync(path.join(cbzDir, 'comic-1', page)), true);
    }
    assert.equal(existsSync(path.join(coverDir, 'comic-1.jpg')), true);
    assert.equal(existsSync(path.join(cbzDir, 'comic-1', 'notes.txt')), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('CBZ importer rejects archives without supported images', async () => {
  const dir = tempDir();
  try {
    const source = path.join(dir, 'empty.cbz');
    await writeZip(source, { 'readme.txt': 'no images' });
    await assert.rejects(
      importCbz({
        filePath: source,
        bookId: 'empty',
        coverDir: path.join(dir, 'covers'),
        cbzDir: path.join(dir, 'cbz'),
      }),
      /görüntü sayfası/,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('CBZ importer has no page-count cap', async () => {
  const dir = tempDir();
  try {
    const source = path.join(dir, 'long.cbz');
    const entries: Record<string, Buffer> = {};
    for (let index = 1; index <= 3001; index += 1) {
      entries[`${String(index).padStart(5, '0')}.jpg`] = PNG_PIXEL;
    }
    await writeZip(source, entries);
    const coverDir = path.join(dir, 'covers');
    const cbzDir = path.join(dir, 'cbz');
    const { mkdirSync } = await import('node:fs');
    mkdirSync(coverDir, { recursive: true });
    mkdirSync(cbzDir, { recursive: true });
    const result = await importCbz({
      filePath: source,
      bookId: 'long-comic',
      coverDir,
      cbzDir,
    });
    assert.equal(result.pageCount, 3001);
    assert.equal(result.cbzPages.length, 3001);
    assert.equal(
      existsSync(path.join(cbzDir, 'long-comic', 'page-3001.jpg')),
      true,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
