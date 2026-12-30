import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
} from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser } from 'playwright-core';
import yazl from 'yazl';

const projectRoot = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));

interface LibraryDto {
  id: string;
  name: string;
}

interface BookDto {
  id: string;
  format: string;
  title: string;
  author: string;
  libraryId: string;
  favorite: boolean;
  tags: string[];
  bookmarks: number[];
  documentBookmarks: Array<{ id: string; chapter: number; offset: number }>;
  annotations: Array<{
    id: string;
    kind: string;
    text: string;
    note?: string | null;
    color?: string;
    chapter?: number;
    start?: number;
    end?: number;
  }>;
  progress: number | null;
  pageCount: number | null;
  currentPage: number;
  coverUrl: string | null;
  content: string | null;
  originalFilename: string | null;
}

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=',
  'base64',
);

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function findChromium(): string | null {
  const configured = process.env.KITAPLIK_CHROMIUM_PATH?.trim();
  if (configured && existsSync(configured)) return configured;

  const candidates = [
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/snap/bin/chromium',
    '/opt/google/chrome/chrome',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  for (const directory of (process.env.PATH ?? '').split(path.delimiter)) {
    if (!directory) continue;
    for (const name of ['chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable', 'chrome']) {
      const candidate = path.join(directory, name);
      if (existsSync(candidate)) return candidate;
    }
  }
  return null;
}

function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (!address || typeof address === 'string') {
        reject(new Error('Boş port bulunamadı.'));
        return;
      }
      const { port } = address;
      server.close(() => resolve(port));
    });
  });
}

async function waitForValue<T>(
  read: () => Promise<T | null | undefined | false>,
  label: string,
  timeoutMs = 12_000,
): Promise<T> {
  const started = Date.now();
  let lastError: unknown;
  while (Date.now() - started < timeoutMs) {
    try {
      const value = await read();
      if (value) return value;
    } catch (error) {
      lastError = error;
    }
    await delay(150);
  }
  throw new Error(
    `Zaman aşımı: ${label}${lastError instanceof Error ? ` (${lastError.message})` : ''}`,
  );
}

async function api<T>(
  base: string,
  pathname: string,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(`${base}${pathname}`, init);
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`${init?.method ?? 'GET'} ${pathname} -> ${response.status}: ${text}`);
  }
  return JSON.parse(text) as T;
}

function jsonBody(method: string, body: unknown): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  };
}

function buildBookHtml(): string {
  const paragraph =
    'Kitaplık, yazdığın ve biriktirdiğin sayfaları tek bir yerde toplayan sakin bir okuma ve yazma alanıdır. ' +
    'Bu deneme metni, sayfalara bölünen uzun bir kitabın okuma görünümünü ve düzenleyiciyle aynı sayfa sayısını ' +
    'korumasını sınamak için hazırlandı. Her paragraf birkaç cümle içerir ve kendi başına anlamlı bir bütün oluşturur.';
  return Array.from(
    { length: 8 },
    (_, index) => `<p>${paragraph} Bu, ${index + 1}. paragraftır ve metnin akışını sürdürür.</p>`,
  ).join('');
}

interface TestPdfLink {
  page: number;
  rect: [number, number, number, number];
  url: string;
}

function buildTestPdf(texts: string[], links: TestPdfLink[] = []): Buffer {
  const pageCount = texts.length;
  const fontId = 3 + pageCount * 2;
  const annotations = links.map((link, index) => ({
    id: fontId + 1 + index,
    page: link.page,
    body:
      `<< /Type /Annot /Subtype /Link /Rect [${link.rect.join(' ')}] ` +
      `/Border [0 0 0] /A << /S /URI /URI (${link.url
        .replace(/\\/g, '\\\\')
        .replace(/\(/g, '\\(')
        .replace(/\)/g, '\\)')}) >> >>`,
  }));
  const objects: string[] = [];
  objects[0] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[1] = `<< /Type /Pages /Kids [${texts
    .map((_, index) => `${3 + index} 0 R`)
    .join(' ')}] /Count ${pageCount} >>`;

  texts.forEach((_, index) => {
    const streamId = 3 + pageCount + index;
    const pageLinks = annotations
      .filter((annotation) => annotation.page === index + 1)
      .map((annotation) => `${annotation.id} 0 R`);
    objects[2 + index] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] ` +
      `/Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${streamId} 0 R` +
      `${pageLinks.length ? ` /Annots [${pageLinks.join(' ')}]` : ''} >>`;
  });
  texts.forEach((text, index) => {
    const escaped = text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
    const stream = `BT /F1 24 Tf 72 700 Td (${escaped}) Tj ET`;
    objects[2 + pageCount + index] =
      `<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`;
  });
  objects[fontId - 1] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
  annotations.forEach((annotation) => {
    objects[annotation.id - 1] = annotation.body;
  });

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((body, index) => {
    offsets.push(Buffer.byteLength(pdf, 'latin1'));
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefOffset = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let index = 1; index <= objects.length; index += 1) {
    pdf += `${String(offsets[index]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}

async function buildZipBuffer(
  entries: Record<string, string | Buffer>,
): Promise<Buffer> {
  const zip = new yazl.ZipFile();
  for (const [name, content] of Object.entries(entries)) {
    zip.addBuffer(Buffer.isBuffer(content) ? content : Buffer.from(content), name);
  }
  zip.end();
  const chunks: Buffer[] = [];
  for await (const chunk of zip.outputStream as AsyncIterable<Buffer>) {
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

function buildEpubFixture(): Promise<Buffer> {
  return buildZipBuffer({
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
          <dc:title>E2E EPUB Kitabı</dc:title>
          <dc:creator>EPUB Yazarı</dc:creator>
          <meta name="cover" content="kapak"/>
        </metadata>
        <manifest>
          <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
          <item id="c1" href="metin/bir.xhtml" media-type="application/xhtml+xml"/>
          <item id="c2" href="metin/iki.xhtml" media-type="application/xhtml+xml"/>
          <item id="kapak" href="gorseller/kapak.png" media-type="image/png" properties="cover-image"/>
          <item id="sekiz" href="gorseller/sekiz.png" media-type="image/png"/>
        </manifest>
        <spine>
          <itemref idref="c1"/>
          <itemref idref="c2"/>
        </spine>
      </package>`,
    'OEBPS/nav.xhtml': `<?xml version="1.0" encoding="utf-8"?>
      <html xmlns="http://www.w3.org/1999/xhtml"><body>
        <nav epub:type="toc"><ol>
          <li><a href="metin/bir.xhtml">Birinci Bölüm</a>
            <ol><li><a href="metin/bir.xhtml#alt">Alt Başlık</a></li></ol>
          </li>
          <li><a href="metin/iki.xhtml">İkinci Bölüm</a></li>
        </ol></nav>
      </body></html>`,
    'OEBPS/metin/bir.xhtml': `<?xml version="1.0" encoding="utf-8"?>
      <html xmlns="http://www.w3.org/1999/xhtml"><body>
        <h1>Birinci Bölüm</h1>
        <p onclick="alert(1)">EPUB içeriği güvenle gösterilir.</p>
        <script>window.__epubScript = true;</script>
        <p><a href="iki.xhtml#son">İkinci bölüme git</a></p>
        <p><img src="../gorseller/sekiz.png" alt="EPUB iç görsel"/></p>
        <h2 id="alt">Alt Başlık</h2>
      </body></html>`,
    'OEBPS/metin/iki.xhtml': `<?xml version="1.0" encoding="utf-8"?>
      <html xmlns="http://www.w3.org/1999/xhtml"><body>
        <h2 id="son">İkinci Bölüm</h2>
        <p>EPUB ikinci bölüm sonu.</p>
      </body></html>`,
    'OEBPS/gorseller/kapak.png': TINY_PNG,
    'OEBPS/gorseller/sekiz.png': TINY_PNG,
  });
}

function buildMarkdownFixture(): string {
  const paragraphs = Array.from(
    { length: 28 },
    (_, index) =>
      `Bu, uzun belge metninin ${index + 1}. paragrafıdır. KitaplikBelgeAramasi burada geçer ve kaydırma ile okuma ilerlemesi sınanır.`,
  ).join('\n\n');
  return [
    '---',
    'title: E2E Markdown Belgesi',
    'author: Belge Yazarı',
    '---',
    '',
    '# Giriş',
    '',
    'Kitaplık belgelerini okumak için sakin bir alan sunar. Bu paragraf seçim ve vurgu sınaması için hazırlandı.',
    '',
    '## Bölümler',
    '',
    paragraphs,
    '',
    '## Sonuç',
    '',
    'Belge burada sona erer.',
  ].join('\n');
}

test('Kitaplık browser end-to-end', { timeout: 240_000 }, async (t) => {
  const chromiumPath = findChromium();
  assert.ok(
    chromiumPath,
    'Chromium bulunamadı. KITAPLIK_CHROMIUM_PATH ayarla veya chromium kur.',
  );
  assert.ok(
    existsSync(path.join(projectRoot, 'dist', 'index.html')),
    'Önce `npm run build` çalıştırılmalı; dist/index.html bulunamadı.',
  );

  const dataDir = mkdtempSync(path.join(os.tmpdir(), 'kitaplik-e2e-'));
  const port = await getFreePort();
  const base = `http://127.0.0.1:${port}`;
  let server: ChildProcess | undefined;
  let browser: Browser | undefined;
  let serverLogs = '';

  try {
    server = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], {
      cwd: projectRoot,
      env: {
        ...process.env,
        PORT: String(port),
        HOST: '127.0.0.1',
        KITAPLIK_DATA_DIR: dataDir,
        KITAPLIK_APP_URL: base,
        KITAPLIK_CHROMIUM_PATH: chromiumPath,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    server.stdout?.on('data', (chunk: Buffer) => {
      serverLogs += chunk.toString();
    });
    server.stderr?.on('data', (chunk: Buffer) => {
      serverLogs += chunk.toString();
    });

    await waitForValue(
      async () => {
        if (server && server.exitCode !== null) {
          throw new Error(`Sunucu erken kapandı:\n${serverLogs}`);
        }
        try {
          const response = await fetch(`${base}/api/health`);
          return response.ok;
        } catch {
          return false;
        }
      },
      'sunucunun açılması',
      20_000,
    );

    const libraries = (
      await api<{ libraries: LibraryDto[] }>(base, '/api/libraries')
    ).libraries;
    const genel = libraries.find((library) => library.id === 'genel');
    assert.ok(genel, 'Genel kütüphanesi yok.');
    const teknik = (
      await api<{ library: LibraryDto }>(
        base,
        '/api/libraries',
        jsonBody('POST', { name: 'Teknik' }),
      )
    ).library;

    const written = (
      await api<{ book: BookDto }>(
        base,
        '/api/books',
        jsonBody('POST', {
          title: 'Deneme Kitabı',
          author: 'E2E Yazarı',
          content: buildBookHtml(),
          coverColor: 'zeytin',
          libraryId: teknik.id,
          lineHeight: 1.2,
          paragraphSpacing: 0.65,
          pageSize: 'A4',
        }),
      )
    ).book;
    await api<{ book: BookDto }>(
      base,
      '/api/books',
      jsonBody('POST', {
        title: 'Genel Deneme',
        author: '',
        content: '<p>Genel kütüphanedeki deneme kitabı.</p>',
        coverColor: 'bordo',
        libraryId: genel.id,
        lineHeight: 1.2,
        paragraphSpacing: 0.65,
        pageSize: 'A4',
      }),
    );
    for (const index of [1, 2]) {
      await api<{ book: BookDto }>(
        base,
        '/api/books',
        jsonBody('POST', {
          title: `Toplu E2E ${index}`,
          author: '',
          content: '<p>Toplu işlem kitabı.</p>',
          coverColor: 'gece',
          libraryId: teknik.id,
          lineHeight: 1.2,
          paragraphSpacing: 0.65,
          pageSize: 'A4',
        }),
      );
    }

    const getBooks = async () =>
      (await api<{ books: BookDto[] }>(base, '/api/books')).books;
    const getBook = async (id: string) =>
      (await api<{ book: BookDto }>(base, `/api/books/${id}`)).book;

    browser = await chromium.launch({
      executablePath: chromiumPath,
      headless: true,
      args: ['--no-sandbox', '--disable-dev-shm-usage'],
    });
    const context = await browser.newContext({
      viewport: { width: 1280, height: 900 },
      locale: 'tr-TR',
      acceptDownloads: true,
    });
    const page = await context.newPage();
    const browserErrors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') browserErrors.push(message.text());
    });
    page.on('pageerror', (error) => browserErrors.push(`pageerror: ${error.message}`));

    await t.test('kitaplık: favori, etiket, arama, sıralama ve toplu silme', async () => {
      await page.goto(`${base}/?library=${teknik.id}`, { waitUntil: 'networkidle' });
      await page.waitForSelector('.shelf-book');

      await page
        .getByRole('button', { name: `${written.title} için seçenekler` })
        .click();
      await page.getByRole('menuitem', { name: 'Favorilere ekle' }).click();
      await waitForValue(
        async () => (await getBook(written.id)).favorite,
        'favorinin kaydedilmesi',
      );
      await page.waitForSelector('.shelf-book__favorite');

      await page
        .getByRole('button', { name: `${written.title} için seçenekler` })
        .click();
      await page.getByRole('menuitem', { name: 'Etiketler' }).click();
      await page.waitForSelector('.tags-dialog');
      await page.locator('.tags-dialog__input').fill('denemeetiketi');
      await page.locator('.tags-dialog__input').press('Enter');
      await page.locator('.tags-dialog').getByRole('button', { name: 'Kaydet' }).click();
      await waitForValue(
        async () => (await page.locator('dialog[open]').count()) === 0,
        'etiket penceresinin kapanması',
      );
      await waitForValue(
        async () => (await getBook(written.id)).tags.includes('denemeetiketi'),
        'etiketi kaydetmesi',
      );

      const search = page.locator('.search-field input');
      await search.fill('denemeetiketi');
      await waitForValue(
        async () => (await page.locator('.shelf-book').count()) === 1,
        'etiket aramasının tek sonuç döndürmesi',
      );
      await search.fill('Deneme');
      await page.getByRole('button', { name: 'Tüm kütüphaneler' }).click();
      await waitForValue(
        async () => (await page.locator('.shelf-book').count()) === 2,
        'tüm kütüphanelerde arama',
      );
      const globalTitles = await page.locator('.shelf-book__title').allInnerTexts();
      assert.ok(globalTitles.some((title) => title.includes('Deneme Kitabı')));
      assert.ok(globalTitles.some((title) => title.includes('Genel Deneme')));
      await page.locator('.search-field__clear').click();

      await page.locator('.sort-field select').selectOption('title');
      await delay(250);
      const sortedTitles = (await page.locator('.shelf-book__title').allInnerTexts()).map(
        (title) => title.trim(),
      );
      assert.deepEqual([...sortedTitles].sort((a, b) => a.localeCompare(b, 'tr')), sortedTitles);

      await search.fill('Toplu E2E');
      await waitForValue(
        async () => (await page.locator('.shelf-book').count()) === 2,
        'toplu kitapların bulunması',
      );
      await page.getByRole('button', { name: 'Seç', exact: true }).click();
      await page.getByRole('button', { name: 'Görünenleri seç' }).click();
      await waitForValue(
        async () => (await page.locator('.shelf-book.is-selected').count()) === 2,
        'iki kitabın seçilmesi',
      );
      await page.locator('.bulk-bar').getByRole('button', { name: 'Sil' }).click();
      await page.waitForSelector('dialog[open]');
      await page
        .locator('dialog[open]')
        .getByRole('button', { name: 'Kitapları sil' })
        .click();
      await waitForValue(async () => {
        const remaining = (await getBooks()).filter((book) =>
          book.title.startsWith('Toplu E2E'),
        );
        return remaining.length === 0;
      }, 'toplu silmenin tamamlanması');
      await waitForValue(
        async () => (await page.locator('.bulk-bar').count()) === 0,
        'toplu seçim çubuğunun kapanması',
      );
      await page.locator('.search-field__clear').click();
    });

    await t.test(
      'temalar: kış, sakura, sonbahar, günbatımı, bahar ve gece manzaraları',
      async () => {
      await page.goto(base, { waitUntil: 'networkidle' });
      await page.waitForSelector('.shelf-book');

      const openThemeDialog = async () => {
        await page.getByRole('button', { name: 'Temayı değiştir' }).click();
        await page.waitForSelector('dialog[open] .theme-option');
      };
      const closeThemeDialog = async () => {
        await page.keyboard.press('Escape');
        await waitForValue(
          async () => (await page.locator('dialog[open]').count()) === 0,
          'tema penceresinin kapanması',
        );
      };
      const chooseTheme = async (name: string, id: string) => {
        await openThemeDialog();
        const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        await page
          .locator('.theme-option')
          .filter({
            has: page.locator('.theme-option__text strong', {
              hasText: new RegExp(`^${escaped}$`),
            }),
          })
          .click();
        await closeThemeDialog();
        await waitForValue(
          async () =>
            await page.evaluate(
              (themeId) => document.documentElement.dataset.theme === themeId,
              id,
            ),
          `${name} temasının uygulanması`,
        );
      };
      const visiblePlantBounds = async () =>
        await page.evaluate(() => {
          const field = document.querySelector('.theme-dandelion-field');
          if (!field) return null;
          const fieldRect = field.getBoundingClientRect();
          const plants = Array.from(
            document.querySelectorAll('.theme-field-plant'),
          ).filter((element) => getComputedStyle(element).display !== 'none');
          const outside = plants.filter((element) => {
            const rect = element.getBoundingClientRect();
            return (
              rect.left < fieldRect.left - 0.5 ||
              rect.right > fieldRect.right + 0.5 ||
              rect.top < fieldRect.top - 0.5 ||
              rect.bottom > fieldRect.bottom + 0.5
            );
          }).length;
          return { count: plants.length, outside };
        });
      const visibleTreeBounds = async (selector: string) =>
        await page.evaluate((treeSelector) => {
          const trees = Array.from(
            document.querySelectorAll(treeSelector),
          ).filter((element) => getComputedStyle(element).display !== 'none');
          const clipped = trees.filter((element) => {
            const rect = element.getBoundingClientRect();
            return (
              rect.left < -0.5 ||
              rect.right > window.innerWidth + 0.5 ||
              rect.top < -0.5 ||
              rect.bottom > window.innerHeight + 0.5
            );
          }).length;
          return { count: trees.length, clipped };
        }, selector);

      await chooseTheme('Kış', 'winter');
      await waitForValue(
        async () => (await page.locator('.theme-snow-landscape').count()) === 1,
        'kış manzarasının görünmesi',
      );
      await waitForValue(
        async () => (await page.locator('.theme-snowflake').count()) > 0,
        'kar tanelerinin görünmesi',
      );
      await waitForValue(
        async () => (await page.locator('.theme-winter-forest').count()) === 1,
        'kış ağaçlarının görünmesi',
      );
      await waitForValue(
        async () => {
          const info = await visibleTreeBounds('.theme-winter-tree');
          return info.count >= 10 && info.clipped === 0;
        },
        'kış ağaçlarının geniş ekranda tam görünmesi',
      );
      assert.equal(
        await page.evaluate(() =>
          getComputedStyle(document.documentElement)
            .getPropertyValue('--background-start')
            .trim(),
        ),
        '#9bc2df',
      );

      await openThemeDialog();
      await page.getByRole('switch').click();
      await closeThemeDialog();
      await waitForValue(
        async () => (await page.locator('.theme-snowflake').count()) === 0,
        'kar tanelerinin kapatılması',
      );
      assert.equal(await page.locator('.theme-snow-landscape').count(), 1);
      assert.equal(await page.locator('.theme-winter-forest').count(), 1);

      await openThemeDialog();
      await page.getByRole('switch').click();
      await closeThemeDialog();
      await waitForValue(
        async () => (await page.locator('.theme-snowflake').count()) > 0,
        'kar tanelerinin yeniden açılması',
      );
      await page.setViewportSize({ width: 390, height: 844 });
      await waitForValue(
        async () => {
          const info = await visibleTreeBounds('.theme-winter-tree');
          return info.count >= 4 && info.clipped === 0;
        },
        'kış ağaçlarının dar ekranda tam görünmesi',
      );
      await page.setViewportSize({ width: 1280, height: 900 });
      await waitForValue(
        async () => {
          const info = await visibleTreeBounds('.theme-winter-tree');
          return info.count >= 10 && info.clipped === 0;
        },
        'kış ağaçlarının geniş görünüme dönmesi',
      );

      await chooseTheme('Sakura', 'sakura');
      await waitForValue(
        async () => (await page.locator('.theme-sakura-scene').count()) === 1,
        'sakura manzarasının görünmesi',
      );
      await waitForValue(
        async () =>
          (await page.locator('.theme-sakura-main-tree').count()) === 1 &&
          (await page.locator('.theme-sakura-hill').count()) === 1 &&
          (await page.locator('.theme-sakura-path').count()) === 1,
        'sakura ağacının tepe ve patika ile görünmesi',
      );
      await waitForValue(
        async () => (await page.locator('.theme-petal').count()) > 0,
        'sakura yapraklarının görünmesi',
      );
      await waitForValue(
        async () => {
          const info = await visibleTreeBounds('.theme-sakura-hill');
          return info.count === 1 && info.clipped === 0;
        },
        'sakura tepesinin geniş ekranda tam görünmesi',
      );
      await page.setViewportSize({ width: 390, height: 844 });
      await waitForValue(
        async () => {
          const info = await visibleTreeBounds('.theme-sakura-hill');
          return info.count === 1 && info.clipped === 0;
        },
        'sakura tepesinin dar ekranda tam görünmesi',
      );
      await page.setViewportSize({ width: 1280, height: 900 });
      await openThemeDialog();
      await page.getByRole('switch').click();
      await closeThemeDialog();
      await waitForValue(
        async () => (await page.locator('.theme-petal').count()) === 0,
        'sakura yapraklarının kapatılması',
      );
      assert.equal(await page.locator('.theme-sakura-scene').count(), 1);
      assert.equal(await page.locator('.theme-sakura-main-tree').count(), 1);
      await openThemeDialog();
      await page.getByRole('switch').click();
      await closeThemeDialog();
      await waitForValue(
        async () => (await page.locator('.theme-petal').count()) > 0,
        'sakura yapraklarının yeniden açılması',
      );

      await chooseTheme('Sonbahar', 'autumn');
      await waitForValue(
        async () =>
          (await page.locator('.theme-autumn-scene').count()) === 1 &&
          (await page.locator('.theme-autumn-path').count()) === 1,
        'sonbahar manzarasının patika ile görünmesi',
      );
      await waitForValue(
        async () => (await page.locator('.theme-leaf').count()) > 0,
        'sonbahar yapraklarının görünmesi',
      );
      await waitForValue(
        async () => {
          const info = await visibleTreeBounds('.theme-autumn-tree');
          return info.count >= 4 && info.clipped === 0;
        },
        'sonbahar ağaçlarının tam görünmesi',
      );

      await chooseTheme('Günbatımı', 'sunset');
      await waitForValue(
        async () =>
          (await page.locator('.theme-sunset-scene').count()) === 1 &&
          (await page.locator('.theme-sunset-sun').count()) === 1 &&
          (await page.locator('.theme-sunset-sea').count()) === 1 &&
          (await page.locator('.theme-sunset-mountain').count()) === 2,
        'günbatımı manzarasının görünmesi',
      );
      await openThemeDialog();
      assert.equal(
        await page.locator('dialog[open]').getByRole('switch').count(),
        1,
      );
      await closeThemeDialog();
      await waitForValue(
        async () =>
          (await page.locator('.theme-sunset-scene.is-animated').count()) === 1 &&
          (await page
            .locator('.theme-sunset-reflection')
            .evaluate((element) => getComputedStyle(element).animationName)) ===
            'themeSunsetReflection' &&
          (await page
            .locator('.theme-sunset-swell')
            .first()
            .evaluate((element) => getComputedStyle(element).animationName)) ===
            'themeSunsetSwell',
        'günbatımı dalga ve ışık animasyonlarının çalışması',
      );
      await openThemeDialog();
      await page.getByRole('switch').click();
      await closeThemeDialog();
      await waitForValue(
        async () =>
          (await page.locator('.theme-sunset-scene.is-animated').count()) === 0 &&
          (await page
            .locator('.theme-sunset-reflection')
            .evaluate((element) => getComputedStyle(element).animationName)) ===
            'none' &&
          (await page
            .locator('.theme-sunset-swell')
            .first()
            .evaluate((element) => getComputedStyle(element).animationName)) ===
            'none',
        'günbatımı animasyonlarının kapatılması',
      );
      assert.equal(await page.locator('.theme-sunset-scene').count(), 1);
      await openThemeDialog();
      await page.getByRole('switch').click();
      await closeThemeDialog();
      await waitForValue(
        async () =>
          (await page
            .locator('.theme-sunset-swell')
            .first()
            .evaluate((element) => getComputedStyle(element).animationName)) ===
          'themeSunsetSwell',
        'günbatımı animasyonlarının yeniden açılması',
      );

      await chooseTheme('Bahar', 'spring');
      await waitForValue(
        async () =>
          (await page.locator('.theme-spring-scene').count()) === 1 &&
          (await page.locator('.theme-spring-tree').count()) === 2 &&
          (await page.locator('.theme-spring-flower').count()) === 12,
        'bahar manzarasının ağaç ve çiçeklerle görünmesi',
      );
      await waitForValue(
        async () => (await page.locator('.theme-petal').count()) > 0,
        'bahar yapraklarının görünmesi',
      );

      await chooseTheme('Başka Bir Gökyüzünün Altında', 'other-sky');
      await waitForValue(
        async () =>
          (await page.locator('.theme-other-sky-scene--moon').count()) === 1 &&
          (await page.locator('.theme-other-sky-moon').count()) === 1 &&
          (await page.locator('.theme-other-sky-skyglow').count()) === 1 &&
          (await page.locator('.theme-other-sky-child').count()) === 1 &&
          (await page.locator('.theme-other-sky-girl').count()) === 0 &&
          (await page.locator('.theme-other-sky-bird').count()) === 0,
        'aylı gece manzarasının görünmesi',
      );
      await waitForValue(
        async () => (await page.locator('.theme-sky-star').count()) >= 80,
        'gece yıldızlarının görünmesi',
      );
      await waitForValue(
        async () =>
          (await page
            .locator('.theme-sky-star')
            .first()
            .evaluate((element) => getComputedStyle(element).animationName)) ===
          'themeSkyTwinkle',
        'yıldızların parlayıp solması',
      );
      await openThemeDialog();
      await page.getByRole('switch').click();
      await closeThemeDialog();
      await waitForValue(
        async () => (await page.locator('.theme-petal').count()) === 0,
        'gece yapraklarının kapatılması',
      );
      assert.equal(
        await page
          .locator('.theme-sky-star')
          .first()
          .evaluate((element) => getComputedStyle(element).animationName),
        'none',
      );
      assert.equal(await page.locator('.theme-other-sky-moon').count(), 1);
      assert.equal(await page.locator('.theme-other-sky-child').count(), 1);
      await openThemeDialog();
      await page.getByRole('switch').click();
      await closeThemeDialog();
      await waitForValue(
        async () =>
          (await page
            .locator('.theme-sky-star')
            .first()
            .evaluate((element) => getComputedStyle(element).animationName)) ===
          'themeSkyTwinkle',
        'yıldızların yeniden parlaması',
      );

      await chooseTheme('Başka Bir Gökyüzünün Altında 2', 'other-sky-2');
      await waitForValue(
        async () =>
          (await page.locator('.theme-other-sky-scene--pair').count()) === 1 &&
          (await page.locator('.theme-other-sky-child').count()) === 1 &&
          (await page.locator('.theme-other-sky-girl').count()) === 1 &&
          (await page.locator('.theme-other-sky-bird').count()) === 1 &&
          (await page.locator('.theme-other-sky-moon').count()) === 0 &&
          (await page.locator('.theme-other-sky-skyglow').count()) === 0,
        'iki kişinin ve mavi kuşun görünmesi',
      );
      await waitForValue(
        async () => (await page.locator('.theme-petal').count()) > 0,
        'gece sakura yapraklarının görünmesi',
      );

      await chooseTheme('Yaz', 'summer');
      await waitForValue(
        async () => (await page.locator('.theme-summer-sun').count()) === 1,
        'yaz güneşinin görünmesi',
      );
      await waitForValue(
        async () => (await page.locator('.theme-dandelion-field').count()) === 1,
        'karahindiba tarlasının görünmesi',
      );
      await waitForValue(
        async () => (await page.locator('.theme-dandelion').count()) > 0,
        'karahindiba tüylerinin görünmesi',
      );
      assert.equal(
        await page.locator('.theme-snow-landscape').count(),
        0,
      );
      await waitForValue(
        async () => {
          const info = await visiblePlantBounds();
          return Boolean(info && info.count >= 10 && info.outside === 0);
        },
        'karahindibaların geniş ekranda tam görünmesi',
      );
      await page.setViewportSize({ width: 390, height: 844 });
      await waitForValue(
        async () => {
          const info = await visiblePlantBounds();
          return Boolean(info && info.count >= 4 && info.outside === 0);
        },
        'karahindibaların dar ekranda tam görünmesi',
      );
      await page.setViewportSize({ width: 1280, height: 900 });
      await waitForValue(
        async () => {
          const info = await visiblePlantBounds();
          return Boolean(info && info.count >= 10 && info.outside === 0);
        },
        'karahindiba tarlasının geniş görünüme dönmesi',
      );

      await chooseTheme('Klasik', 'default');
      await waitForValue(
        async () => (await page.locator('.theme-atmosphere').count()) === 0,
        'klasik temaya dönülmesi',
      );
    });

    await t.test('yazıcı: otomatik kayıt, gezinme koruması ve sayfalı okuma', async () => {
      await page.goto(`${base}/?library=${teknik.id}`, { waitUntil: 'networkidle' });
      await page
        .getByRole('button', { name: `${written.title}, ${written.author} — oku` })
        .click();
      await page.waitForSelector('.written-page-editor', { timeout: 20_000 });
      await page.waitForSelector('.written-reader__nav');
      const readerTotalText = await page
        .locator('.written-reader__nav .writer-page-nav__total')
        .innerText();
      const readerPages = Number.parseInt(readerTotalText.replace(/\D/g, ''), 10);
      assert.ok(readerPages >= 2, `Okuma görünümü en az 2 sayfa olmalı (${readerPages}).`);

      await page.getByRole('link', { name: 'Düzenle' }).click();
      await page.waitForSelector('.writer-editor');
      await waitForValue(
        async () => {
          const text = await page.locator('.page-size-settings__count').innerText();
          return Number.parseInt(text.replace(/\D/g, ''), 10) === readerPages;
        },
        'yazıcı sayfa sayısının okuma görünümüyle eşleşmesi',
      );
      const writerPages = Number.parseInt(
        (await page.locator('.page-size-settings__count').innerText()).replace(/\D/g, ''),
        10,
      );
      assert.equal(writerPages, readerPages, 'Yazıcı ve okuma sayfa sayıları eşit olmalı.');

      await page.locator('.writer-editor').click();
      await delay(100);
      await page.keyboard.press('Control+End');
      await page.keyboard.type(' E2E-AUTOSAVE');
      await waitForValue(async () => {
        const book = await getBook(written.id);
        return Boolean(book.content?.includes('E2E-AUTOSAVE'));
      }, 'otomatik kaydın sunucuya yazılması');

      await page.keyboard.type(' E2E-GUARD');
      await page.locator('.writer-back').click();
      await page.waitForSelector('dialog[open]');
      assert.match(await page.locator('dialog[open]').innerText(), /Kaydedilmemiş değişiklikler var/);
      await page.getByRole('button', { name: 'Yazmaya devam et' }).click();
      assert.ok(page.url().includes('/write/'));

      await page.goBack();
      await page.waitForSelector('dialog[open]');
      await page.getByRole('button', { name: 'Kaydet ve çık' }).click();
      await waitForValue(
        async () => page.url().includes(`/read/${written.id}`),
        'kaydet ve çık sonrası okuyucuya dönüş',
      );
      await page.waitForSelector('.written-page-editor', { timeout: 20_000 });
      const saved = await getBook(written.id);
      assert.ok(saved.content?.includes('E2E-AUTOSAVE'));
      assert.ok(saved.content?.includes('E2E-GUARD'));

      await page.waitForSelector('.written-reader__nav');
      await page
        .locator('.written-reader__nav')
        .getByRole('button', { name: 'Sonraki sayfa' })
        .click();
      await waitForValue(
        async () => (await page.locator('.written-reader__nav input').inputValue()) === '2',
        'okuma görünümünde ikinci sayfaya geçiş',
      );
      const zoomBefore = await page
        .locator('.written-reader__nav .writer-page-nav__zoom')
        .innerText();
      await page
        .locator('.written-reader__nav')
        .locator('.writer-page-nav__btn[aria-label="Yakınlaştır"]')
        .click();
      await waitForValue(
        async () =>
          (await page.locator('.written-reader__nav .writer-page-nav__zoom').innerText()) !==
          zoomBefore,
        'okuma görünümünde yakınlaştırma',
      );

      const writtenTextBeforeBionic = await page
        .locator('.written-page-editor')
        .innerText();
      const writtenStrongBefore = await page
        .locator('.written-page-editor strong')
        .count();
      const writtenBionic = page.getByRole('button', {
        name: 'Bionic okumayı aç veya kapat',
      });
      await writtenBionic.click();
      await waitForValue(
        async () =>
          (await page.locator('.written-reader').getAttribute('data-bionic')) ===
            'true' &&
          (await page.locator('.written-page-editor strong').count()) >
            writtenStrongBefore,
        'yazılı kitapta bionic okumanın uygulanması',
        15_000,
      );
      assert.equal(
        (
          await page.locator('.written-page-editor').innerText()
        ).replace(/\s+/g, ' '),
        writtenTextBeforeBionic.replace(/\s+/g, ' '),
        'Bionic okuma yazılı kitabın metnini değiştirmemeli.',
      );
      await writtenBionic.click();
      await waitForValue(
        async () =>
          (await page.locator('.written-reader').getAttribute('data-bionic')) ===
            'false' &&
          (await page.locator('.written-page-editor strong').count()) ===
            writtenStrongBefore,
        'yazılı kitapta bionic okumanın kapatılması',
        15_000,
      );
    });

    let pdfBookId = '';
    let markdownBookId = '';
    let cbzBookId = '';
    await t.test('PDF: yükleme, arama, yer imi ve yinelenen dosya reddi', async () => {
      const pdfBuffer = buildTestPdf(
        [
          'Kitaplik E2E PDF test metni',
          'Ikinci sayfa test metni',
          'Ucuncu sayfa test metni',
        ],
        [
          {
            page: 1,
            rect: [60, 640, 260, 670],
            url: 'https://example.com/kitaplik-link',
          },
        ],
      );
      await page.goto(`${base}/?library=${teknik.id}`, { waitUntil: 'networkidle' });
      await page
        .locator('input[type="file"][accept*=".epub"]')
        .setInputFiles({
          name: 'kitaplik-e2e.pdf',
          mimeType: 'application/pdf',
          buffer: pdfBuffer,
        });
      const uploaded = await waitForValue(
        async () =>
          (await getBooks()).find((book) => book.originalFilename === 'kitaplik-e2e.pdf'),
        'PDF yüklemesinin tamamlanması',
        20_000,
      );
      pdfBookId = uploaded.id;

      await page.locator('.search-field input').fill('kitaplik-e2e');
      await page.waitForSelector('.shelf-book');
      await page
        .getByRole('button', { name: /kitaplik-e2e.*oku/i })
        .click();
      await page.waitForSelector('.pdf-page .textLayer span', { timeout: 20_000 });

      const readPdfCorner = () =>
        page.evaluate(() => {
          const canvas = document.querySelector<HTMLCanvasElement>(
            '.pdf-page__canvas',
          );
          const context = canvas?.getContext('2d');
          if (!canvas || !context) return null;
          return Array.from(context.getImageData(2, 2, 1, 1).data);
        });
      const initialCorner = await readPdfCorner();
      assert.ok(
        initialCorner &&
          initialCorner[0] > 248 &&
          initialCorner[1] > 248 &&
          initialCorner[2] > 248,
        'PDF sayfası başlangıçta beyaz olmalı.',
      );
      const pdfCanvasContext = await page.evaluate(() => {
        const canvas = document.querySelector<HTMLCanvasElement>(
          '.pdf-page__canvas',
        );
        return canvas?.getContext('2d')?.getContextAttributes?.() ?? null;
      });
      assert.equal(
        pdfCanvasContext?.alpha,
        true,
        'PDF canvas saydam zeminli olmalı; böylece ClearType/LCD alt-piksel metin kapalı kalır.',
      );
      const clippedReaderActions = await page.evaluate(() => {
        const viewportWidth = window.innerWidth;
        return [...document.querySelectorAll<HTMLElement>(
          '.reader-top__actions > *',
        )]
          .filter((element) => element.getBoundingClientRect().width > 0)
          .map((element) => ({
            label:
              element.getAttribute('aria-label') ||
              element.textContent?.trim() ||
              element.tagName,
            left: element.getBoundingClientRect().left,
            right: element.getBoundingClientRect().right,
          }))
          .filter(
            ({ left, right }) =>
              left < 0 || right > viewportWidth + 0.5,
          );
      });
      assert.deepEqual(
        clippedReaderActions,
        [],
        'Okuma ekranı üst menüleri pencere genişliğine sığmalı.',
      );
      await page.waitForSelector('.pdf-link', { timeout: 15_000 });
      assert.equal(
        await page.locator('.pdf-link').first().getAttribute('href'),
        'https://example.com/kitaplik-link',
      );
      await page.evaluate(() => {
        const testWindow = window as typeof window & {
          __kitaplikOpenedLink?: string;
          __kitaplikOriginalOpen?: typeof window.open;
        };
        testWindow.__kitaplikOriginalOpen = window.open;
        window.open = ((url?: string | URL) => {
          testWindow.__kitaplikOpenedLink = String(url);
          return {} as Window;
        }) as typeof window.open;
      });
      await page.locator('.pdf-link').first().click({ force: true });
      await waitForValue(
        async () =>
          page.evaluate(
            () =>
              (window as typeof window & { __kitaplikOpenedLink?: string })
                .__kitaplikOpenedLink ?? null,
          ),
        'PDF bağlantısının açılması',
      );
      assert.equal(
        await page.evaluate(
          () =>
            (window as typeof window & { __kitaplikOpenedLink?: string })
              .__kitaplikOpenedLink,
        ),
        'https://example.com/kitaplik-link',
      );
      await page.evaluate(() => {
        const testWindow = window as typeof window & {
          __kitaplikOriginalOpen?: typeof window.open;
        };
        if (testWindow.__kitaplikOriginalOpen) {
          window.open = testWindow.__kitaplikOriginalOpen;
        }
      });

      await page
        .getByRole('button', { name: 'İzlenen kelimeleri aç' })
        .click();
      await page.waitForSelector('dialog[open] .tracked-terms-dialog');
      await page
        .locator('dialog[open] .tracked-terms-dialog input[type="text"]')
        .fill('Kitaplik');
      await page
        .locator(
          'dialog[open] .tracked-terms-color-picker .tracked-term-swatch[title="Yeşil"]',
        )
        .click();
      await page.locator('dialog[open] .tracked-terms-dialog__add').click();
      await page
        .locator('dialog[open]')
        .getByRole('button', { name: 'Kaydet', exact: true })
        .click();
      await waitForValue(
        async () =>
          (await page.locator('dialog[open] .tracked-terms-dialog').count()) === 0,
        'izlenen kelimeler penceresinin kapanması',
      );
      await page.waitForSelector('.pdf-term-highlight', { timeout: 15_000 });
      assert.ok(
        (await page.locator('.pdf-term-highlight').count()) > 0,
        'İzlenen kelime PDF sayfasında işaretlenmeli.',
      );
      assert.equal(
        await page.locator('.reader-terms-btn .reader-notes-btn__count').innerText(),
        '1',
      );
      await page
        .getByRole('button', { name: 'İzlenen kelimeleri aç' })
        .click();
      await page.waitForSelector('dialog[open] .tracked-term-row');
      assert.equal(
        await page.locator('dialog[open] .tracked-term-row').first().innerText().then((text) => text.includes('Kitaplik')),
        true,
      );
      await page
        .locator('dialog[open]')
        .getByRole('button', { name: 'Vazgeç', exact: true })
        .click();
      await waitForValue(
        async () =>
          (await page.locator('dialog[open] .tracked-terms-dialog').count()) === 0,
        'izlenen kelimeler penceresinin kapatılması',
      );

      await page
        .getByRole('button', { name: 'Görsel alıntı için bölge seç' })
        .click();
      await page.waitForSelector('dialog[open] .visual-quote-dialog');
      await waitForValue(
        async () =>
          await page
            .locator('dialog[open] .visual-quote__preview')
            .evaluate((canvas) => {
              const preview = canvas as HTMLCanvasElement;
              return preview.width > 0 && preview.height > 0;
            }),
        'görsel alıntı sayfa görüntüsünün hazırlanması',
        15_000,
      );
      const visualQuoteSource = await page
        .locator('dialog[open] .visual-quote__preview')
        .evaluate((canvas) => {
          const preview = canvas as HTMLCanvasElement;
          return { width: preview.width, height: preview.height };
        });
      assert.equal(
        await page
          .locator('dialog[open] .visual-quote__caption-toggle input')
          .isChecked(),
        false,
        'Görsel alıntıda kitap/yazar şeridi varsayılan olarak kapalı olmalı.',
      );
      const visualQuoteStage = await page
        .locator('dialog[open] .visual-quote__stage')
        .boundingBox();
      assert.ok(visualQuoteStage, 'Görsel alıntı alanı bulunamadı.');
      await page.mouse.move(
        visualQuoteStage.x + visualQuoteStage.width * 0.1,
        visualQuoteStage.y + visualQuoteStage.height * 0.1,
      );
      await page.mouse.down();
      await page.mouse.move(
        visualQuoteStage.x + visualQuoteStage.width * 0.6,
        visualQuoteStage.y + visualQuoteStage.height * 0.5,
        { steps: 5 },
      );
      await page.mouse.up();
      await waitForValue(
        async () => {
          const selection = page.locator(
            'dialog[open] .visual-quote__selection',
          );
          if ((await selection.count()) === 0) return false;
          const width = await selection.evaluate((element) =>
            Number.parseFloat((element as HTMLElement).style.width),
          );
          const height = await selection.evaluate((element) =>
            Number.parseFloat((element as HTMLElement).style.height),
          );
          return width > 20 && width < 80 && height > 20 && height < 80;
        },
        'görsel alıntı bölgesinin seçilmesi',
      );
      const [visualDownload] = await Promise.all([
        page.waitForEvent('download'),
        page.getByRole('button', { name: 'PNG indir', exact: true }).click(),
      ]);
      assert.match(visualDownload.suggestedFilename(), /-gorsel-alinti\.png$/);
      const visualPath = await visualDownload.path();
      assert.ok(visualPath, 'Görsel alıntı indirilemedi.');
      const visualBuffer = readFileSync(visualPath);
      assert.equal(
        visualBuffer.subarray(0, 8).toString('hex'),
        '89504e470d0a1a0a',
      );
      const visualWidth = visualBuffer.readUInt32BE(16);
      const visualHeight = visualBuffer.readUInt32BE(20);
      assert.ok(visualWidth > 10 && visualHeight > 10);
      assert.ok(visualWidth < visualQuoteSource.width);
      assert.ok(visualHeight < visualQuoteSource.height + 200);
      await page
        .getByRole('button', { name: 'Görsel alıntıyı kapat' })
        .click();
      await waitForValue(
        async () => (await page.locator('dialog[open]').count()) === 0,
        'görsel alıntı penceresinin kapanması',
      );

      await page
        .getByRole('button', { name: /^Belge görünümü:/ })
        .click();
      await page.waitForSelector('.pdf-appearance-menu');
      assert.equal(
        await page.locator('.pdf-appearance-menu [role="radio"]').count(),
        4,
      );

      await page.getByRole('radio', { name: /Sepya/ }).click();
      await waitForValue(
        async () => {
          const pixel = await readPdfCorner();
          return Boolean(
            pixel &&
              pixel[0] > 220 &&
              pixel[0] < 252 &&
              pixel[1] > 205 &&
              pixel[1] < 240 &&
              pixel[2] > 175 &&
              pixel[2] < 220 &&
              pixel[2] < pixel[0],
          );
        },
        'Sepya belge görünümünün uygulanması',
        15_000,
      );
      assert.equal(
        await page.locator('.pdf-reader').getAttribute('data-appearance'),
        'sepia',
      );
      assert.equal(
        await page.evaluate(() => localStorage.getItem('kitaplik.readerAppearance')),
        'sepia',
      );
      await page.getByRole('radio', { name: 'Yumuşak' }).click();
      assert.equal(
        await page.evaluate(() =>
          localStorage.getItem('kitaplik.readerAppearanceStrength'),
        ),
        '0.55',
      );
      await page.getByRole('radio', { name: 'Tam' }).click();
      assert.equal(
        await page.evaluate(() =>
          localStorage.getItem('kitaplik.readerAppearanceStrength'),
        ),
        '1',
      );

      await page.getByRole('radio', { name: /Temaya uyumlu/ }).click();
      await waitForValue(
        async () => {
          const pixel = await readPdfCorner();
          return Boolean(
            pixel &&
              pixel[0] === 255 &&
              pixel[1] === 253 &&
              pixel[2] === 248,
          );
        },
        'tema uyumlu belge görünümünün uygulanması',
        15_000,
      );
      await page.getByRole('radio', { name: /Gece/ }).click();
      await waitForValue(
        async () => {
          const pixel = await readPdfCorner();
          return Boolean(
            pixel &&
              pixel[0] < 60 &&
              pixel[1] < 60 &&
              pixel[2] < 60 &&
              pixel[0] > 5,
          );
        },
        'gece belge görünümünün uygulanması',
        15_000,
      );
      await page.getByRole('radio', { name: /^Belge / }).click();
      await waitForValue(
        async () => {
          const pixel = await readPdfCorner();
          return Boolean(
            pixel &&
              pixel[0] > 248 &&
              pixel[1] > 248 &&
              pixel[2] > 248,
          );
        },
        'belge görünümüne geri dönülmesi',
        15_000,
      );
      assert.equal(
        await page.locator('.pdf-reader').getAttribute('data-appearance'),
        'original',
      );
      await page.keyboard.press('Escape');
      await waitForValue(
        async () => (await page.locator('.pdf-appearance-menu').count()) === 0,
        'belge görünümü menüsünün kapanması',
      );

      await page
        .getByRole('button', { name: 'Görüntüleme biçimi: Tek sayfa' })
        .click();
      await page.getByRole('menuitemradio', { name: /Çift sayfa/ }).click();
      await page.waitForSelector('.pdf-reader--spread');
      const rangeBefore = (await page.locator('.pdf-page-range').innerText()).replace(
        /\s+/g,
        ' ',
      );
      const spreadBox = await page.locator('.pdf-spread').boundingBox();
      assert.ok(spreadBox, 'Çift sayfa alanı bulunamadı.');
      await page.mouse.click(spreadBox.x + spreadBox.width * 0.8, spreadBox.y + 300);
      await delay(600);
      const rangeAfterClick = (await page.locator('.pdf-page-range').innerText()).replace(
        /\s+/g,
        ' ',
      );
      assert.equal(
        rangeAfterClick,
        rangeBefore,
        'Çift sayfa görünümünde sayfaya tıklamak sayfayı değiştirmemeli.',
      );
      await page.locator('.pdf-side--next').click();
      await waitForValue(
        async () =>
          (await page.locator('.pdf-page-range').innerText()).replace(/\s+/g, ' ') === '3 / 3',
        'çift sayfa görünümünde ok düğmesiyle ilerleme',
      );
      await page
        .getByRole('button', { name: 'Görüntüleme biçimi: Çift sayfa' })
        .click();
      await page.getByRole('menuitemradio', { name: /Tek sayfa/ }).click();
      await page.waitForSelector('.pdf-reader--single');

      await page.getByRole('button', { name: 'PDF içinde ara' }).click();
      await page.locator('.pdf-search__input').fill('Kitaplik');
      await page.locator('.pdf-search__input').press('Enter');
      await page.waitForSelector('.pdf-search__panel .study-result', { timeout: 15_000 });
      assert.match(
        await page.locator('.pdf-search__panel .study-result').first().innerText(),
        /Kitaplik/,
      );
      await page.locator('.pdf-search__panel .study-result').first().click();
      await waitForValue(
        async () => (await page.locator('.pdf-search__form').count()) === 0,
        'arama sonucundan sayfaya atlama',
      );

      await page
        .getByRole('button', { name: 'İçindekiler ve yer imlerini aç' })
        .click();
      await page.waitForSelector('.study-panel');
      await waitForValue(
        async () =>
          (await page.locator('.study-panel__empty h3').innerText().catch(() => '')).includes(
            'içindekiler yok',
        ),
        'içindekiler olmaması mesajı',
      );
      assert.equal(await page.locator('.study-panel').getByRole('tab', { name: /Ara/ }).count(), 0);
      await page.getByRole('tab', { name: /Yer imleri/ }).click();
      await page.locator('.bookmark-toggle').click();
      await waitForValue(
        async () => (await getBook(pdfBookId)).bookmarks.includes(1),
        'yer iminin kaydedilmesi',
      );

      const duplicateForm = new FormData();
      const pdfArrayBuffer = pdfBuffer.buffer.slice(
        pdfBuffer.byteOffset,
        pdfBuffer.byteOffset + pdfBuffer.byteLength,
      ) as ArrayBuffer;
      duplicateForm.append(
        'files',
        new Blob([pdfArrayBuffer], { type: 'application/pdf' }),
        'kitaplik-e2e-copy.pdf',
      );
      duplicateForm.append('libraryId', teknik.id);
      const duplicateResponse = await fetch(`${base}/api/books/upload`, {
        method: 'POST',
        body: duplicateForm,
      });
      const duplicateResult = (await duplicateResponse.json()) as {
        books: unknown[];
        errors: { message: string }[];
      };
      assert.equal(duplicateResult.books.length, 0);
      assert.match(duplicateResult.errors[0]?.message ?? '', /zaten kütüphanede/);
    });

    await t.test(
      'belgeler: Markdown, TXT, EPUB ve CBZ yükleme, okuma, not ve ilerleme',
      async () => {
        const markdownFixture = buildMarkdownFixture();
        const epubBuffer = await buildEpubFixture();
        const cbzBuffer = await buildZipBuffer({
          '0001.png': TINY_PNG,
          '0002.png': TINY_PNG,
          '0003.png': TINY_PNG,
          'bilgi.txt': 'ignore me',
        });

        await page.goto(`${base}/?library=${teknik.id}`, {
          waitUntil: 'networkidle',
        });
        await page.waitForSelector('.shelf-book');
        await page
          .locator('input[type="file"][accept*=".epub"]')
          .setInputFiles([
            {
              name: 'e2e-belge.md',
              mimeType: 'text/markdown',
              buffer: Buffer.from(markdownFixture, 'utf8'),
            },
            {
              name: 'kisa-not.txt',
              mimeType: 'text/plain',
              buffer: Buffer.from('Kısa not <b>kalın değil</b>\n\nİkinci paragraf.', 'utf8'),
            },
            {
              name: 'e2e-kitap.epub',
              mimeType: 'application/epub+zip',
              buffer: epubBuffer,
            },
            {
              name: 'e2e-cizgi.cbz',
              mimeType: 'application/vnd.comicbook+zip',
              buffer: cbzBuffer,
            },
          ]);

        const uploadedNames = ['e2e-belge.md', 'kisa-not.txt', 'e2e-kitap.epub', 'e2e-cizgi.cbz'];
        const allUploaded = await waitForValue(
          async () => {
            const books = await getBooks();
            const found = uploadedNames.map((name) =>
              books.find((book) => book.originalFilename === name),
            );
            return found.every((book) => book) ? found : null;
          },
          'çok biçimli dosya yüklemesinin tamamlanması',
          30_000,
        );
        const [markdownMeta, txtMeta, epubMeta, cbzMeta] = allUploaded as BookDto[];
        markdownBookId = markdownMeta.id;
        cbzBookId = cbzMeta.id;
        assert.equal(markdownMeta.format, 'markdown');
        assert.equal(markdownMeta.title, 'E2E Markdown Belgesi');
        assert.equal(txtMeta.format, 'txt');
        assert.equal(txtMeta.title, 'kisa-not');
        assert.equal(epubMeta.format, 'epub');
        assert.equal(epubMeta.title, 'E2E EPUB Kitabı');
        assert.equal(epubMeta.author, 'EPUB Yazarı');
        assert.equal(cbzMeta.format, 'cbz');
        assert.equal(cbzMeta.pageCount, 3);

        const coverResponse = await fetch(`${base}${epubMeta.coverUrl}`);
        assert.equal(coverResponse.status, 200);
        assert.match(coverResponse.headers.get('content-type') ?? '', /image\/png/);
        assert.equal(
          (await fetch(`${base}/api/books/${epubMeta.id}/file`)).status,
          200,
        );
        assert.equal(
          (await fetch(`${base}/api/books/${cbzMeta.id}/pages/2`)).status,
          200,
        );
        assert.equal(
          (await fetch(`${base}/api/books/${cbzMeta.id}/pages/9`)).status,
          404,
        );

        // Library UI reflects the new formats and filters.
        await page.goto(`${base}/?library=${teknik.id}`, {
          waitUntil: 'networkidle',
        });
        await waitForValue(
          async () => (await page.locator('.shelf-book').count()) === 6,
          'kitaplığın çok biçimli kitaplarla yenilenmesi',
        );
        await page.locator('.filter-tab').filter({ hasText: 'Kitaplar' }).click();
        await waitForValue(
          async () => (await page.locator('.shelf-book').count()) === 3,
          'Kitaplar süzgecinin PDF, EPUB ve CBZ göstermesi',
        );
        await page.locator('.filter-tab').filter({ hasText: 'Belgeler' }).click();
        await waitForValue(
          async () => (await page.locator('.shelf-book').count()) === 2,
          'Belgeler süzgecinin Markdown ve TXT göstermesi',
        );
        await page.locator('.filter-tab').filter({ hasText: 'Tümü' }).click();
        await waitForValue(
          async () => (await page.locator('.shelf-book').count()) === 6,
          'Tümü süzgecine dönüş',
        );

        // Duplicate hashes are rejected for imported text documents too.
        const duplicateForm = new FormData();
        duplicateForm.append(
          'files',
          new Blob([Buffer.from(markdownFixture, 'utf8')], { type: 'text/markdown' }),
          'kopya.md',
        );
        duplicateForm.append('libraryId', teknik.id);
        const duplicateResponse = await fetch(`${base}/api/books/upload`, {
          method: 'POST',
          body: duplicateForm,
        });
        const duplicateResult = (await duplicateResponse.json()) as {
          books: unknown[];
          errors: { message: string }[];
        };
        assert.equal(duplicateResult.books.length, 0);
        assert.match(duplicateResult.errors[0]?.message ?? '', /zaten kütüphanede/);

        // Markdown: rendering, selection highlight, note, bookmark, search, progress.
        await page.goto(`${base}/read/${markdownBookId}`, {
          waitUntil: 'networkidle',
        });
        await page.waitForSelector('.reflow-chapter__body p');
        assert.equal(await page.locator('.reflow-chapter').count(), 1);
        assert.match(
          await page.locator('.reflow-content').innerText(),
          /Kitaplık belgelerini okumak/,
        );

        await page.getByRole('button', { name: /^Belge görünümü:/ }).click();
        await page.waitForSelector('.pdf-appearance-menu');
        await page.waitForSelector('.reader-appearance-typography');
        assert.equal(
          await page.locator('.reader-appearance-section__label').count(),
          5,
        );
        assert.equal(
          await page
            .locator('.reader-appearance-section__label')
            .first()
            .textContent(),
          'Bionic okuma',
        );
        const paperBackground = () =>
          page
            .locator('.reflow-paper')
            .evaluate((element) => getComputedStyle(element).backgroundColor);
        await page.locator('.pdf-appearance-option').filter({ hasText: 'Sepya' }).click();
        await waitForValue(
          async () => (await paperBackground()) === 'rgb(242, 228, 201)',
          'Sepya belge görünümünün reflow belgesine uygulanması',
        );
        const fontSizeBefore = await page
          .locator('.reflow-content')
          .evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize));
        const paperWidthBefore = await page
          .locator('.reflow-paper')
          .evaluate((element) => element.getBoundingClientRect().width);
        await page
          .getByRole('radiogroup', { name: 'Yazı tipi' })
          .getByRole('radio', { name: 'Sans' })
          .click();
        await waitForValue(
          async () =>
            await page
              .locator('.reflow-content')
              .evaluate((element) =>
                getComputedStyle(element).fontFamily.includes('Manrope'),
              ),
          'yazı tipinin değişmesi',
        );
        await page
          .getByRole('radiogroup', { name: 'Yazı boyutu' })
          .getByRole('radio', { name: 'Büyük', exact: true })
          .click();
        await waitForValue(
          async () =>
            (await page
              .locator('.reflow-content')
              .evaluate((element) =>
                Number.parseFloat(getComputedStyle(element).fontSize),
              )) > fontSizeBefore,
          'yazı boyutunun büyümesi',
        );
        await page
          .getByRole('radiogroup', { name: 'Sayfa genişliği' })
          .getByRole('radio', { name: 'Geniş' })
          .click();
        await waitForValue(
          async () =>
            (await page
              .locator('.reflow-paper')
              .evaluate((element) => element.getBoundingClientRect().width)) >
            paperWidthBefore,
          'okuma genişliğinin artması',
        );
        const typography = await page.evaluate(() =>
          JSON.parse(localStorage.getItem('kitaplik.readerTypography') ?? '{}'),
        );
        assert.equal(typography.fontFamily, 'sans');
        assert.equal(typography.fontSize, 'large');
        assert.equal(typography.measure, 'wide');

        await page
          .locator('.pdf-appearance-option')
          .filter({ hasText: 'Temaya uyumlu' })
          .click();
        await waitForValue(
          async () => (await paperBackground()) === 'rgb(255, 253, 248)',
          'tema kâğıdının reflow belgesine uygulanması',
        );
        await page.locator('.pdf-appearance-option').filter({ hasText: 'Belge' }).click();
        await waitForValue(
          async () => (await paperBackground()) === 'rgb(255, 255, 255)',
          'temasız belge kâğıdına dönülmesi',
        );
        assert.equal(
          await page.evaluate(() => localStorage.getItem('kitaplik.readerAppearance')),
          'original',
        );
        await page.getByRole('button', { name: 'Varsayılana dön' }).click();
        await waitForValue(
          async () => {
            const raw = await page.evaluate(() =>
              localStorage.getItem('kitaplik.readerTypography'),
            );
            const saved = JSON.parse(raw ?? '{}') as Record<string, unknown>;
            return (
              saved.fontFamily === 'serif' &&
              saved.fontSize === 'normal' &&
              saved.lineHeight === 'normal' &&
              saved.measure === 'normal'
            );
          },
          'yazı ayarlarının varsayılana dönmesi',
        );
        await page.keyboard.press('Escape');
        await waitForValue(
          async () => (await page.locator('.pdf-appearance-menu').count()) === 0,
          'belge görünümü menüsünün kapanması',
        );

        const selectParagraph = async (index: number) => {
          await page.evaluate((paragraphIndex) => {
            const paragraphs = document.querySelectorAll<HTMLParagraphElement>(
              '.reflow-chapter__body p',
            );
            const paragraph = paragraphs[paragraphIndex];
            if (!paragraph) throw new Error('Paragraf bulunamadı.');
            const walker = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT);
            const textNode = walker.nextNode();
            if (!textNode?.textContent) throw new Error('Metin düğümü bulunamadı.');
            const range = document.createRange();
            range.setStart(textNode, 0);
            range.setEnd(textNode, Math.min(18, textNode.textContent.length));
            const selection = window.getSelection();
            if (!selection) throw new Error('Seçim bulunamadı.');
            selection.removeAllRanges();
            selection.addRange(range);
            document
              .querySelector('.reflow-content')
              ?.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
          }, index);
          await page.waitForSelector('.pdf-selection-toolbar');
        };

        await selectParagraph(0);
        await page.locator('.pdf-selection-color').first().click();
        await waitForValue(
          async () =>
            (await getBook(markdownBookId)).annotations.some(
              (annotation) => annotation.kind === 'highlight',
            ),
          'belge vurgusunun kaydedilmesi',
          15_000,
        );
        const highlightAnnotation = (await getBook(markdownBookId)).annotations.find(
          (annotation) => annotation.kind === 'highlight',
        );
        if (!highlightAnnotation) throw new Error('Belge vurgusu bulunamadı.');
        const highlightId = highlightAnnotation.id;
        await waitForValue(
          async () =>
            await page.evaluate(() => {
              const registry = (
                CSS as unknown as { highlights?: { has(name: string): boolean } }
              ).highlights;
              return Boolean(registry?.has('kitaplik-yellow'));
            }),
          'belge vurgusunun CSS ile çizilmesi',
        );

        const chapterTextBeforeBionic = await page
          .locator('.reflow-content')
          .innerText();
        await page
          .getByRole('button', { name: /^Belge görünümü:/ })
          .click();
        await page.waitForSelector('.pdf-appearance-menu');
        const bionicSwitch = page.getByRole('switch', {
          name: 'Bionic okumayı aç veya kapat',
        });
        assert.equal(await bionicSwitch.getAttribute('aria-checked'), 'false');
        await bionicSwitch.click();
        await waitForValue(
          async () =>
            (await page
              .locator('.reflow-chapter__body .bionic-lead')
              .count()) > 0,
          'bionic okuma harflerinin kalınlaştırılması',
        );
        assert.equal(
          await page
            .locator('.reflow-paper')
            .getAttribute('data-bionic'),
          'true',
        );
        assert.equal(
          (
            await page.locator('.reflow-content').innerText()
          ).replace(/\s+/g, ' '),
          chapterTextBeforeBionic.replace(/\s+/g, ' '),
          'Bionic okuma metin içeriğini değiştirmemeli.',
        );
        assert.equal(
          await page.evaluate(() => {
            const registry = (
              CSS as unknown as {
                highlights?: { has(name: string): boolean };
              }
            ).highlights;
            return Boolean(registry?.has('kitaplik-yellow'));
          }),
          true,
          'Bionic okuma açıkken mevcut vurgu çizilmeye devam etmeli.',
        );
        assert.equal(
          await page.evaluate(() => {
            const raw = window.localStorage.getItem('kitaplik.readerTypography');
            if (!raw) return null;
            return (JSON.parse(raw) as { bionicReading?: boolean }).bionicReading;
          }),
          true,
          'Bionic okuma tercihi kalıcı olmalı.',
        );
        await bionicSwitch.click();
        await waitForValue(
          async () =>
            (await page
              .locator('.reflow-chapter__body .bionic-lead')
              .count()) === 0,
          'bionic okumanın kapatılması',
        );
        assert.equal(
          await page
            .locator('.reflow-paper')
            .getAttribute('data-bionic'),
          'false',
        );
        await page.keyboard.press('Escape');
        await waitForValue(
          async () =>
            (await page.locator('.pdf-appearance-menu').count()) === 0,
          'görünüm menüsünün kapanması',
        );

        await selectParagraph(2);
        const annotationCountBeforeQuote = (await getBook(markdownBookId))
          .annotations.length;
        await page.locator('.pdf-selection-quote').click();
        await page.waitForSelector('dialog[open] .quote-card-dialog');
        await waitForValue(
          async () => {
            const download = page
              .locator('dialog[open] .quote-card-dialog')
              .getByRole('button', { name: 'PNG indir', exact: true });
            return (
              (await page
                .locator('dialog[open] .quote-card-dialog__canvas')
                .count()) === 1 &&
              !(await download.isDisabled())
            );
          },
          'seçili metinden doğrudan alıntı kartı hazırlanması',
          15_000,
        );
        assert.equal(
          (await getBook(markdownBookId)).annotations.length,
          annotationCountBeforeQuote,
          'Alıntı kartı açmak yeni bir not veya vurgu kaydetmemeli.',
        );
        await page
          .getByRole('button', { name: 'Alıntı kartını kapat' })
          .click();
        await waitForValue(
          async () => (await page.locator('dialog[open]').count()) === 0,
          'doğrudan alıntı kartının kapanması',
        );

        await selectParagraph(3);
        await page.locator('.pdf-selection-note').click();
        await page.waitForSelector('dialog[open] .note-editor__textarea');
        await waitForValue(
          async () =>
            (await page.locator('dialog[open] .note-editor__hint').innerText())
              .includes('boş bir not'),
          'boş not ipucunun gösterilmesi',
        );
        await page
          .locator('dialog[open]')
          .getByRole('button', { name: 'Notu kaydet', exact: true })
          .click();
        const blankNote = await waitForValue(
          async () =>
            (await getBook(markdownBookId)).annotations.find(
              (annotation) =>
                annotation.kind === 'note' && annotation.note === null,
            ),
          'boş notun kaydedilmesi',
          15_000,
        );
        await waitForValue(
          async () => (await page.locator('dialog[open]').count()) === 0,
          'boş not penceresinin kapanması',
        );
        const blankDeleteResponse = await fetch(
          `${base}/api/books/${markdownBookId}/annotations/${blankNote.id}`,
          { method: 'DELETE' },
        );
        assert.equal(blankDeleteResponse.status, 200);
        await waitForValue(
          async () =>
            !(await getBook(markdownBookId)).annotations.some(
              (annotation) => annotation.id === blankNote.id,
            ),
          'geçici boş notun temizlenmesi',
        );
        await page.reload({ waitUntil: 'networkidle' });
        await page.waitForSelector('.reflow-chapter__body p');

        await selectParagraph(1);
        await page.locator('.pdf-selection-note').click();
        await page.waitForSelector('dialog[open] .note-editor__textarea');
        await page
          .locator('dialog[open] .note-editor__textarea')
          .fill('E2E belge notu');
        await page
          .locator('dialog[open]')
          .getByRole('button', { name: 'Notu kaydet' })
          .click();
        await waitForValue(
          async () =>
            (await getBook(markdownBookId)).annotations.some(
              (annotation) =>
                annotation.kind === 'note' && annotation.note === 'E2E belge notu',
            ),
          'belge notunun kaydedilmesi',
          15_000,
        );
        await waitForValue(
          async () => (await page.locator('dialog[open]').count()) === 0,
          'not penceresinin kapanması',
        );

        await page
          .getByRole('button', { name: /Notlar ve vurguları aç/ })
          .click();
        await page.waitForSelector('#reader-notes-panel .note-card');
        assert.equal(await page.locator('#reader-notes-panel .note-card').count(), 2);
        const highlightCard = page.locator(
          `#reader-notes-panel [data-note-id="${highlightId}"]`,
        );
        await highlightCard.locator('.note-card__action').first().click();
        await page.waitForSelector('dialog[open] .note-editor__textarea');
        assert.equal(
          await page.locator('dialog[open] h2').innerText(),
          'Vurguyu düzenle',
        );
        await page
          .locator('dialog[open] .note-editor__textarea')
          .fill('Vurguya eklenen not');
        await page
          .locator('dialog[open]')
          .getByRole('button', { name: 'Yeşil', exact: true })
          .click();
        await page
          .locator('dialog[open]')
          .getByRole('button', { name: 'Kaydet', exact: true })
          .click();
        await waitForValue(
          async () => {
            const annotation = (await getBook(markdownBookId)).annotations.find(
              (item) => item.id === highlightId,
            );
            return (
              annotation?.kind === 'note' &&
              annotation.note === 'Vurguya eklenen not' &&
              annotation.color === 'green'
            );
          },
          'vurguya not ve renk eklenmesi',
          15_000,
        );
        await waitForValue(
          async () => (await page.locator('dialog[open]').count()) === 0,
          'vurgu düzenleme penceresinin kapanması',
        );

        await highlightCard.locator('.note-card__action').first().click();
        await page.waitForSelector('dialog[open] .note-editor__textarea');
        assert.equal(
          await page.locator('dialog[open] h2').innerText(),
          'Notu düzenle',
        );
        assert.equal(
          await page.locator('dialog[open] .note-editor__textarea').inputValue(),
          'Vurguya eklenen not',
        );
        await page.locator('dialog[open] .note-editor__textarea').fill('');
        await page
          .locator('dialog[open]')
          .getByRole('button', { name: 'Mavi', exact: true })
          .click();
        await page
          .locator('dialog[open]')
          .getByRole('button', { name: 'Notu güncelle', exact: true })
          .click();
        await waitForValue(
          async () => {
            const annotation = (await getBook(markdownBookId)).annotations.find(
              (item) => item.id === highlightId,
            );
            return (
              annotation?.kind === 'highlight' &&
              !annotation.note &&
              annotation.color === 'blue'
            );
          },
          'notun kaldırılıp vurguya dönülmesi',
          15_000,
        );
        await waitForValue(
          async () => (await page.locator('dialog[open]').count()) === 0,
          'not düzenleme penceresinin kapanması',
        );
        await page
          .locator('#reader-notes-panel .notes-panel__header-actions .notes-panel__close')
          .last()
          .click();
        await waitForValue(
          async () => (await page.locator('#reader-notes-panel').count()) === 0,
          'notlar panelinin kapanması',
        );

        await page
          .getByRole('button', { name: 'İçindekiler ve yer imlerini aç' })
          .click();
        await page.waitForSelector('#reader-study-panel');
        assert.match(await page.locator('#reader-study-panel').innerText(), /Giriş/);
        assert.match(await page.locator('#reader-study-panel').innerText(), /Bölümler/);
        await page.getByRole('tab', { name: /Yer imleri/ }).click();
        await page.locator('#reader-study-panel .bookmark-toggle').click();
        await waitForValue(
          async () =>
            (await getBook(markdownBookId)).documentBookmarks.length === 1,
          'belge yer iminin kaydedilmesi',
          15_000,
        );
        await page.locator('#reader-study-panel .notes-panel__close').click();
        await waitForValue(
          async () => (await page.locator('#reader-study-panel').count()) === 0,
          'çalışma panelinin kapanması',
        );

        await page.getByRole('button', { name: 'Belge içinde ara' }).click();
        await page.locator('.pdf-search__input').fill('KitaplikBelgeAramasi');
        await page.locator('.pdf-search__input').press('Enter');
        await page.waitForSelector('.pdf-search__panel .study-result', {
          timeout: 15_000,
        });
        assert.match(
          await page.locator('.pdf-search__panel .study-result').first().innerText(),
          /KitaplikBelgeAramasi/,
        );
        await page.locator('.pdf-search__panel .study-result').first().click();
        await waitForValue(
          async () => (await page.locator('.pdf-search__form').count()) === 0,
          'belge araması sonucuna atlama',
        );
        await waitForValue(
          async () =>
            await page
              .locator('.reflow-reader')
              .evaluate((element) => (element as HTMLElement).scrollTop > 100),
          'belge aramasında eşleşen metne kaydırma',
          15_000,
        );

        await page.evaluate(() => {
          const reader = document.querySelector<HTMLElement>('.reflow-reader');
          if (reader) reader.scrollTop = reader.scrollHeight;
        });
        await waitForValue(
          async () => {
            const book = await getBook(markdownBookId);
            return typeof book.progress === 'number' && book.progress > 0.1;
          },
          'belge okuma ilerlemesinin kaydedilmesi',
          15_000,
        );
        await page.reload({ waitUntil: 'networkidle' });
        await page.waitForSelector('.reflow-chapter');
        await waitForValue(
          async () =>
            await page
              .locator('.reflow-reader')
              .evaluate((element) => (element as HTMLElement).scrollTop > 40),
          'okuma konumunun geri yüklenmesi',
          20_000,
        );
        await waitForValue(
          async () =>
            await page.evaluate(() => {
              const registry = (
                CSS as unknown as { highlights?: { has(name: string): boolean } }
              ).highlights;
              return Boolean(registry?.has('kitaplik-yellow'));
            }),
          'vurgunun yeniden çizilmesi',
        );

        // TXT: escaped plain text.
        await page.goto(`${base}/read/${txtMeta.id}`, {
          waitUntil: 'networkidle',
        });
        await page.waitForSelector('.reflow-chapter__body p');
        const txtText = await page.locator('.reflow-content').innerText();
        assert.match(txtText, /Kısa not <b>kalın değil<\/b>/);
        assert.match(txtText, /İkinci paragraf\./);

        await api(
          base,
          `/api/books/${txtMeta.id}/annotations`,
          jsonBody('POST', {
            chapter: 0,
            start: 0,
            end: 8,
            kind: 'highlight',
            color: 'yellow',
            text: 'Kısa not',
          }),
        );
        await api(
          base,
          `/api/books/${txtMeta.id}`,
          jsonBody('PATCH', {
            documentBookmarks: [
              {
                id: 'txt-bookmark',
                chapter: 0,
                offset: 2,
                label: 'Kısa not',
                createdAt: new Date().toISOString(),
              },
            ],
          }),
        );
        await page.getByRole('link', { name: 'Belgeyi düzenle' }).click();
        await page.waitForSelector('.document-editor-textarea');
        assert.ok(page.url().endsWith(`/edit/${txtMeta.id}`));
        const originalTxtSource = await page
          .locator('.document-editor-textarea')
          .inputValue();
        assert.match(originalTxtSource, /Kısa not/);
        await page
          .locator('.document-editor-textarea')
          .fill(
            'Yeni giriş.\n\nKısa not <b>kalın değil</b>\n\nİkinci paragraf.\n\nÜçüncü paragraf eklendi.',
          );
        await page.getByRole('link', { name: 'Okuyucuya dön' }).click();
        await page.waitForSelector('dialog[open]');
        assert.match(
          await page.locator('dialog[open]').innerText(),
          /Kaydedilmemiş değişiklikler var/,
        );
        await page.getByRole('button', { name: 'Yazmaya devam et' }).click();
        await waitForValue(
          async () => (await page.locator('dialog[open]').count()) === 0,
          'belge düzenlemede kalma',
        );
        await page.getByRole('button', { name: 'Kaydet', exact: true }).click();
        await waitForValue(
          async () => {
            const response = await fetch(`${base}/api/books/${txtMeta.id}/source`);
            const data = (await response.json()) as { text?: string };
            return Boolean(data.text?.includes('Üçüncü paragraf eklendi.'));
          },
          'düzenlenen belge kaynağının sunucuya yazılması',
          15_000,
        );
        await waitForValue(
          async () => (await page.locator('.save-state--saved').count()) === 1,
          'belge düzenleyicinin kaydedildi durumuna geçmesi',
        );
        const editedTxtBook = await getBook(txtMeta.id);
        assert.equal(editedTxtBook.annotations.length, 1);
        assert.equal(editedTxtBook.annotations[0].text, 'Kısa not');
        assert.ok((editedTxtBook.annotations[0].start ?? 0) > 0);
        assert.equal(editedTxtBook.documentBookmarks.length, 0);
        assert.equal(editedTxtBook.progress, 0);

        await page.getByRole('link', { name: 'Okuyucuya dön' }).click();
        await waitForValue(
          async () => page.url().includes(`/read/${txtMeta.id}`),
          'düzenleme sonrası okuyucuya dönüş',
        );
        await page.waitForSelector('.reflow-chapter__body p');
        const editedTxtText = await page.locator('.reflow-content').innerText();
        assert.match(editedTxtText, /Yeni giriş\./);
        assert.match(editedTxtText, /Üçüncü paragraf eklendi\./);

        // EPUB: chapters, sanitization, image assets and TOC navigation.
        await page.goto(`${base}/read/${epubMeta.id}`, {
          waitUntil: 'networkidle',
        });
        await page.waitForSelector('.reflow-chapter__body p');
        assert.equal(await page.locator('.reflow-chapter').count(), 2);
        const epubText = await page.locator('.reflow-content').innerText();
        assert.match(epubText, /EPUB içeriği güvenle gösterilir/);
        assert.match(epubText, /İkinci Bölüm/);
        assert.equal(
          await page.evaluate(
            () => Boolean((window as unknown as { __epubScript?: boolean }).__epubScript),
          ),
          false,
        );
        await waitForValue(
          async () =>
            await page
              .locator('.reflow-chapter img')
              .first()
              .evaluate(
                (image) =>
                  (image as HTMLImageElement).complete &&
                  (image as HTMLImageElement).naturalWidth > 0,
              ),
          'EPUB görselinin yüklenmesi',
          15_000,
        );
        await page
          .getByRole('button', { name: 'İçindekiler ve yer imlerini aç' })
          .click();
        await page.waitForSelector('#reader-study-panel');
        const studyText = await page.locator('#reader-study-panel').innerText();
        assert.match(studyText, /Birinci Bölüm/);
        assert.match(studyText, /Alt Başlık/);
        assert.match(studyText, /İkinci Bölüm/);
        await page
          .locator('#reader-study-panel .outline-link')
          .filter({ hasText: 'İkinci Bölüm' })
          .click();
        await waitForValue(
          async () => (await page.locator('#reader-study-panel').count()) === 0,
          'EPUB içindekiler atlamasının kapanması',
        );
        await waitForValue(
          async () =>
            await page
              .locator('.reflow-reader')
              .evaluate((element) => (element as HTMLElement).scrollTop > 20),
          'EPUB ikinci bölüme atlama',
          15_000,
        );

        // CBZ: page images, navigation, bookmark and reading modes.
        await page.goto(`${base}/read/${cbzMeta.id}`, {
          waitUntil: 'networkidle',
        });
        await page.waitForSelector('.cbz-page img');
        await waitForValue(
          async () =>
            await page
              .locator('.cbz-page img')
              .first()
              .evaluate(
                (image) =>
                  (image as HTMLImageElement).complete &&
                  (image as HTMLImageElement).naturalWidth > 0,
              ),
          'CBZ sayfa görselinin yüklenmesi',
          15_000,
        );
        await page
          .getByRole('button', { name: 'Görsel alıntı için bölge seç' })
          .click();
        await page.waitForSelector('dialog[open] .visual-quote-dialog');
        await waitForValue(
          async () =>
            await page
              .locator('dialog[open] .visual-quote__preview')
              .evaluate((canvas) => {
                const preview = canvas as HTMLCanvasElement;
                return preview.width > 0 && preview.height > 0;
              }),
          'CBZ sayfasından görsel alıntı görüntüsünün hazırlanması',
          15_000,
        );
        await page
          .getByRole('button', { name: 'Görsel alıntıyı kapat' })
          .click();
        await waitForValue(
          async () => (await page.locator('dialog[open]').count()) === 0,
          'CBZ görsel alıntı penceresinin kapanması',
        );
        assert.equal(await page.locator('.pdf-page-input input').inputValue(), '1');
        await page.locator('.pdf-side--next').click();
        await waitForValue(
          async () =>
            (await page.locator('.pdf-page-input input').inputValue()) === '2',
          'CBZ ikinci sayfaya geçiş',
        );
        await page.getByRole('button', { name: 'Yer imlerini aç' }).click();
        await page.waitForSelector('#reader-study-panel');
        await page.locator('#reader-study-panel .bookmark-toggle').click();
        await waitForValue(
          async () => (await getBook(cbzMeta.id)).bookmarks.includes(2),
          'CBZ sayfa yer iminin kaydedilmesi',
          15_000,
        );
        await page.locator('#reader-study-panel .notes-panel__close').click();
        await waitForValue(
          async () => (await page.locator('#reader-study-panel').count()) === 0,
          'CBZ yer imleri panelinin kapanması',
        );

        await page
          .getByRole('button', { name: /Görüntüleme biçimi:/ })
          .click();
        await page.getByRole('menuitemradio', { name: /Kesintisiz kaydırma/ }).click();
        await page.waitForSelector('.cbz-reader.pdf-reader--continuous');
        await waitForValue(
          async () => (await page.locator('.cbz-page').count()) === 3,
          'CBZ kaydırma modunda tüm sayfaların oluşması',
        );
        await page
          .getByRole('button', { name: /Görüntüleme biçimi:/ })
          .click();
        await page.getByRole('menuitemradio', { name: /Çift sayfa/ }).click();
        await page.waitForSelector('.cbz-reader.pdf-reader--spread');
        await waitForValue(
          async () => {
            const range = await page.locator('.pdf-page-range').innerText();
            return range.includes('1–2');
          },
          'CBZ çift sayfa görünümü',
        );
      },
    );

    await t.test('arama: global arama ve not filtreleri', async () => {
      await page.goto(base, { waitUntil: 'networkidle' });
      await page.waitForSelector('.shelf-book');
      await page.getByRole('button', { name: 'Tüm içerikte ara' }).click();
      await page.waitForSelector('dialog[open] .global-search');
      const searchInput = page.locator('.global-search__input');

      await searchInput.fill('E2E Markdown Belgesi');
      await waitForValue(
        async () =>
          (await page
            .locator('.global-search-result--book')
            .filter({ hasText: 'E2E Markdown Belgesi' })
            .count()) > 0,
        'kitap metadata sonucunun bulunması',
        15_000,
      );

      await searchInput.fill('KitaplikBelgeAramasi');
      await waitForValue(
        async () => {
          const result = page
            .locator('.global-search-result--content')
            .filter({ hasText: 'E2E Markdown Belgesi' })
            .first();
          return (
            (await result.count()) > 0 &&
            (await result.innerText()).includes('KitaplikBelgeAramasi')
          );
        },
        'belge metni sonucunun bulunması',
        15_000,
      );
      await page
        .locator('.global-search-result--content')
        .filter({ hasText: 'E2E Markdown Belgesi' })
        .first()
        .click();
      await waitForValue(
        async () =>
          page.url().includes(`/read/${markdownBookId}`) &&
          page.url().includes('chapter=0') &&
          page.url().includes('offset='),
        'metin sonucundan belge konumuna gidilmesi',
      );
      await page.waitForSelector('.reflow-chapter__body p');

      await page.goto(base, { waitUntil: 'networkidle' });
      await page.waitForSelector('.shelf-book');
      await page.getByRole('button', { name: 'Tüm içerikte ara' }).click();
      await page.waitForSelector('dialog[open] .global-search');
      await page.locator('.global-search__input').fill('E2E belge notu');
      await waitForValue(
        async () =>
          (await page
            .locator('.global-search-result--annotation')
            .filter({ hasText: 'E2E belge notu' })
            .count()) > 0,
        'not sonucunun bulunması',
        15_000,
      );
      await page
        .locator('.global-search-result--annotation')
        .filter({ hasText: 'E2E belge notu' })
        .first()
        .click();
      await waitForValue(
        async () =>
          page.url().includes(`/read/${markdownBookId}`) &&
          page.url().includes('annotation='),
        'not sonucundan kayda gidilmesi',
      );
      await page.waitForSelector('#reader-notes-panel .note-card.is-focused', {
        timeout: 15_000,
      });

      const noteCards = page.locator('#reader-notes-panel .note-card');
      assert.equal(await noteCards.count(), 2);
      await page.locator('.notes-filter-search input').fill('E2E belge notu');
      await waitForValue(
        async () =>
          (await noteCards.count()) === 1 &&
          (await page.locator('.notes-filter-meta').innerText()).includes('1 / 2'),
        'not metni filtresinin uygulanması',
      );
      await page.getByRole('button', { name: 'Vurgular', exact: true }).click();
      await waitForValue(
        async () =>
          (await page.locator('#reader-notes-panel').innerText()).includes(
            'Eşleşen kayıt yok',
          ),
        'not türü filtresinin boş sonuç vermesi',
      );
      await page
        .locator('#reader-notes-panel')
        .getByRole('button', { name: 'Filtreleri temizle' })
        .click();
      await waitForValue(
        async () => (await noteCards.count()) === 2,
        'not filtrelerinin temizlenmesi',
      );
      await page.getByRole('button', { name: 'Vurgular', exact: true }).click();
      await waitForValue(
        async () => (await noteCards.count()) === 1,
        'vurgu filtresinin uygulanması',
      );
      await page.getByRole('button', { name: 'Mavi rengi', exact: true }).click();
      await waitForValue(
        async () => (await noteCards.count()) === 1,
        'renk filtresinin uygulanması',
      );
      await page.getByRole('button', { name: 'Notlar', exact: true }).click();
      await waitForValue(
        async () => (await noteCards.count()) === 0,
        'tür ve renk filtresinin birlikte çalışması',
      );
      await page
        .locator('#reader-notes-panel')
        .getByRole('button', { name: 'Filtreleri temizle' })
        .click();
      await waitForValue(
        async () => (await noteCards.count()) === 2,
        'not filtrelerinin sıfırlanması',
      );
      await page
        .getByRole('button', { name: /alıntı kartı oluştur/i })
        .first()
        .click();
      await page.waitForSelector('dialog[open] .quote-card-dialog');
      const downloadButton = page.getByRole('button', {
        name: 'PNG indir',
        exact: true,
      });
      await waitForValue(
        async () =>
          (await page.locator('.quote-card-dialog__canvas').count()) === 1 &&
          !(await downloadButton.isDisabled()),
        'alıntı kartının hazırlanması',
        15_000,
      );
      assert.equal(
        await page.locator('.quote-card-dialog__canvas').getAttribute('width'),
        '1080',
      );
      assert.equal(
        await page.locator('.quote-card-dialog__canvas').getAttribute('height'),
        '1350',
      );
      await page
        .getByRole('radio', { name: 'Gece', exact: true })
        .click();
      await waitForValue(
        async () =>
          (await page
            .getByRole('radio', { name: 'Gece', exact: true })
            .getAttribute('aria-checked')) === 'true' &&
          !(await downloadButton.isDisabled()),
        'gece stilinin uygulanması',
        15_000,
      );
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        downloadButton.click(),
      ]);
      assert.match(download.suggestedFilename(), /-alinti\.png$/);
      const downloadedPath = await download.path();
      assert.ok(downloadedPath, 'Alıntı kartı indirilemedi.');
      const cardBuffer = readFileSync(downloadedPath);
      assert.equal(cardBuffer.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
      assert.ok(cardBuffer.length > 10_000);
      await page
        .getByRole('button', { name: 'Alıntı kartını kapat' })
        .click();
      await waitForValue(
        async () => (await page.locator('dialog[open]').count()) === 0,
        'alıntı kartı penceresinin kapanması',
      );
      await page
        .locator('#reader-notes-panel .notes-panel__header-actions .notes-panel__close')
        .last()
        .click();

      await page.goto(base, { waitUntil: 'networkidle' });
      await page.waitForSelector('.shelf-book');
      await page.getByRole('button', { name: 'Tüm içerikte ara' }).click();
      await page.waitForSelector('dialog[open] .global-search');
      await page.locator('.global-search__input').fill('Ucuncu sayfa test metni');
      await waitForValue(
        async () =>
          (await page.locator('.global-search-result--content').count()) > 0,
        'PDF sayfa metninin global aramada bulunması',
        20_000,
      );
      await page.locator('.global-search-result--content').first().click();
      await waitForValue(
        async () =>
          page.url().includes(`/read/${pdfBookId}`) &&
          page.url().includes('page=3'),
        'PDF metin sonucundan sayfaya gidilmesi',
      );
      await waitForValue(
        async () => {
          if ((await page.locator('.pdf-page-input input').count()) > 0) {
            return (
              (await page.locator('.pdf-page-input input').inputValue()) === '3'
            );
          }
          if ((await page.locator('.pdf-page-range').count()) > 0) {
            return (await page.locator('.pdf-page-range').innerText())
              .replace(/\s+/g, ' ')
              .includes('3 / 3');
          }
          return false;
        },
        'PDF üçüncü sayfasının açılması',
        20_000,
      );
    });

    await t.test('yedek: dışa aktarma ve geri yükleme', async () => {
      const exportResponse = await fetch(`${base}/api/backup/export`);
      assert.equal(exportResponse.status, 200);
      assert.match(exportResponse.headers.get('content-type') ?? '', /application\/zip/);
      const backupBuffer = Buffer.from(await exportResponse.arrayBuffer());
      assert.equal(backupBuffer.subarray(0, 2).toString('latin1'), 'PK');

      await api(
        base,
        `/api/books/${written.id}`,
        jsonBody('PATCH', { title: 'GEÇİCİ BOZUK BAŞLIK' }),
      );
      assert.equal((await getBook(written.id)).title, 'GEÇİCİ BOZUK BAŞLIK');

      await page.goto(`${base}/?library=${teknik.id}`, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'Yedek', exact: true }).click();
      await page.waitForSelector('.library-backup-menu');
      const [chooser] = await Promise.all([
        page.waitForEvent('filechooser'),
        page.getByRole('menuitem', { name: 'Yedekten geri yükle…' }).click(),
      ]);
      await chooser.setFiles({
        name: 'kitaplik-yedek.zip',
        mimeType: 'application/zip',
        buffer: backupBuffer,
      });
      await page.waitForSelector('dialog[open]');
      await page
        .locator('dialog[open]')
        .getByRole('button', { name: 'Yedekten geri yükle' })
        .click();
      await waitForValue(
        async () => (await getBook(written.id)).title === 'Deneme Kitabı',
        'yedeğin geri yüklenmesi',
        30_000,
      );
      const restoredMarkdown = await getBook(markdownBookId);
      assert.equal(restoredMarkdown.format, 'markdown');
      assert.ok(restoredMarkdown.annotations.length >= 2);
      assert.ok(restoredMarkdown.documentBookmarks.length >= 1);
      const restoredDocument = await api<{
        document: { chapters: unknown[] };
      }>(base, `/api/books/${markdownBookId}/document`);
      assert.ok(restoredDocument.document.chapters.length > 0);
      assert.equal(
        (await fetch(`${base}/api/books/${cbzBookId}/pages/1`)).status,
        200,
      );
      assert.ok(
        readdirSync(path.join(dataDir, 'backups')).some((name) =>
          name.startsWith('pre-import-'),
        ),
        'Geri yükleme öncesi güvenlik yedeği oluşmadı.',
      );
      await waitForValue(
        async () =>
          (await page.locator('.toast').allInnerTexts()).some((text) =>
            text.includes('Yedek geri yüklendi'),
          ),
        'geri yükleme bildirimi',
      );
    });

    await t.test('yazılan kitabın PDF dışa aktarımı', async () => {
      const response = await fetch(`${base}/api/books/${written.id}/export-pdf`, {
        method: 'POST',
      });
      assert.equal(response.status, 200);
      const buffer = Buffer.from(await response.arrayBuffer());
      assert.equal(buffer.subarray(0, 5).toString('latin1'), '%PDF-');
    });

    await t.test('kitaplık görünümü: raf, ızgara, liste ve yoğunluk', async () => {
      await page.goto(base, { waitUntil: 'networkidle' });
      await page.waitForSelector('.shelf-book');
      assert.equal(
        await page.locator('.shelves').getAttribute('data-view'),
        'shelf',
      );
      await page.locator('.library-view-trigger').click();
      await page.getByRole('radio', { name: 'Izgara', exact: true }).click();
      await waitForValue(
        async () => (await page.locator('.shelves--grid').count()) === 1,
        'ızgara görünümüne geçiş',
      );
      assert.equal(await page.locator('.shelf').count(), 0);
      await page.getByRole('radio', { name: 'Liste', exact: true }).click();
      await waitForValue(
        async () => (await page.locator('.shelves--list').count()) === 1,
        'liste görünümüne geçiş',
      );
      await page.getByRole('radio', { name: 'Ferah', exact: true }).click();
      await waitForValue(
        async () =>
          (await page.locator('.shelves--list[data-density="comfortable"]').count()) ===
          1,
        'ferah yoğunluğa geçiş',
      );
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForSelector('.shelves--list[data-density="comfortable"]');
      assert.equal(
        await page
          .locator('.shelves')
          .evaluate((element) => element.classList.contains('shelves--list')),
        true,
      );

      await page.locator('.library-view-trigger').click();
      await page.getByRole('radio', { name: 'Raf', exact: true }).click();
      await waitForValue(
        async () => (await page.locator('.shelves--shelf').count()) === 1,
        'varsayılan raf görünümüne dönüş',
      );
      await page.getByRole('radio', { name: 'Normal', exact: true }).click();
      await waitForValue(
        async () =>
          (await page.locator('.shelves--shelf[data-density="normal"]').count()) ===
          1,
        'normal yoğunluğa dönüş',
      );
    });

    await t.test('dil: İngilizce arayüz ve Türkçeye dönüş', async () => {
      await page.goto(base, { waitUntil: 'networkidle' });
      await page.waitForSelector('.shelf-book');
      assert.equal(
        await page.evaluate(() => document.documentElement.lang),
        'tr',
      );
      await page.locator('.theme-trigger--library').click();
      await page.waitForSelector('dialog[open] .theme-dialog');
      await page.getByRole('radio', { name: 'English', exact: true }).click();
      await waitForValue(
        async () =>
          await page.evaluate(
            () =>
              document.documentElement.lang === 'en' &&
              window.localStorage.getItem('kitaplik.language') === 'en',
          ),
        'İngilizce dil tercihinin uygulanması',
        15_000,
      );
      await page.waitForSelector('.shelf-book');
      assert.match(await page.locator('.site-header').innerText(), /Search/);
      assert.match(await page.locator('.library-nav').innerText(), /LIBRARIES/i);
      assert.match(
        await page.locator('.library-chip__name').first().innerText(),
        /General/,
      );

      await page.goto(`${base}/read/${markdownBookId}`, {
        waitUntil: 'networkidle',
      });
      await page.waitForSelector('.reflow-chapter__body p');
      assert.match(
        await page.locator('.reader-top__actions').innerText(),
        /Appearance/,
      );

      await page.goto(base, { waitUntil: 'networkidle' });
      await page.waitForSelector('.shelf-book');
      await page.locator('.theme-trigger--library').click();
      await page.waitForSelector('dialog[open] .theme-dialog');
      assert.equal(
        await page.locator('dialog[open] .theme-dialog h2').innerText(),
        'Theme',
      );
      await page.getByRole('button', { name: 'Done', exact: true }).click();
      await waitForValue(
        async () => (await page.locator('dialog[open]').count()) === 0,
        'İngilizce tema penceresinin kapanması',
      );

      await page.locator('.theme-trigger--library').click();
      await page.waitForSelector('dialog[open] .theme-dialog');
      await page.getByRole('radio', { name: 'Türkçe', exact: true }).click();
      await waitForValue(
        async () =>
          await page.evaluate(
            () =>
              document.documentElement.lang === 'tr' &&
              window.localStorage.getItem('kitaplik.language') === 'tr',
          ),
        'Türkçe dil tercihine dönüş',
        15_000,
      );
      await page.waitForSelector('.shelf-book');
      assert.match(await page.locator('.site-header').innerText(), /Ara/);
    });

    assert.deepEqual(browserErrors, [], `Tarayıcı hataları:\n${browserErrors.join('\n')}`);
  } finally {
    await browser?.close().catch(() => undefined);
    if (server && server.exitCode === null) {
      const exited = new Promise<void>((resolve) => {
        server!.once('exit', () => resolve());
      });
      server.kill('SIGTERM');
      await Promise.race([exited, delay(3000)]);
      if (server.exitCode === null) server.kill('SIGKILL');
    }
    rmSync(dataDir, { recursive: true, force: true });
  }
});
