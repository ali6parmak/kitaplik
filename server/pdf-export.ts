import { existsSync } from 'node:fs';
import { rename, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { chromium, type Browser } from 'playwright-core';
import { getWriterExportMargins, type BookPageSize } from '../shared/types';

export class ChromiumUnavailableError extends Error {
  constructor() {
    super(
      'PDF dışa aktarmak için bu bilgisayarda Chromium veya Chrome bulunmalı. ' +
        'Kurduktan sonra tekrar dene; farklı bir konumdaysa KITAPLIK_CHROMIUM_PATH ortam değişkenini kullan.',
    );
    this.name = 'ChromiumUnavailableError';
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function findChromiumExecutable(): string | null {
  const candidates: string[] = [];
  const configured = process.env.KITAPLIK_CHROMIUM_PATH?.trim();
  if (configured) candidates.push(configured);

  if (process.platform === 'linux') {
    candidates.push(
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser',
      '/usr/bin/google-chrome',
      '/usr/bin/google-chrome-stable',
      '/snap/bin/chromium',
      '/opt/google/chrome/chrome',
    );
  } else if (process.platform === 'darwin') {
    candidates.push(
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    );
  } else if (process.platform === 'win32') {
    const programFiles = process.env.PROGRAMFILES ?? 'C:\\Program Files';
    const localAppData = process.env.LOCALAPPDATA;
    candidates.push(
      `${programFiles}\\Google\\Chrome\\Application\\chrome.exe`,
      `${programFiles} (x86)\\Google\\Chrome\\Application\\chrome.exe`,
      `${programFiles}\\Microsoft\\Edge\\Application\\msedge.exe`,
      `${programFiles} (x86)\\Microsoft\\Edge\\Application\\msedge.exe`,
    );
    if (localAppData) {
      candidates.push(
        `${localAppData}\\Google\\Chrome\\Application\\chrome.exe`,
        `${localAppData}\\Microsoft\\Edge\\Application\\msedge.exe`,
      );
    }
  }

  try {
    const bundled = chromium.executablePath();
    if (bundled) candidates.push(bundled);
  } catch {
    // playwright-core has no bundled browser; system browsers above are enough.
  }

  for (const candidate of candidates) {
    if (candidate && existsSync(candidate)) return candidate;
  }
  return null;
}

interface RenderBookPdfOptions {
  url: string;
  outputPath: string;
  pageSize: BookPageSize;
  title: string;
  author: string;
}

function headerTemplate(
  title: string,
  author: string,
  sideMargin: { left: number; right: number },
): string {
  return `<div style="width:100%; box-sizing:border-box; padding:22px ${sideMargin.right}px 0 ${sideMargin.left}px; color:#8a7b69; font-family:Georgia,'Times New Roman',serif; font-size:8px; line-height:1.3; display:flex; justify-content:space-between; gap:16px;">
    <span>${escapeHtml(title)}</span>
    <span style="text-align:right;">${escapeHtml(author)}</span>
  </div>`;
}

function footerTemplate(sideMargin: { left: number; right: number }): string {
  return `<div style="width:100%; box-sizing:border-box; padding:0 ${sideMargin.right}px 18px ${sideMargin.left}px; color:#8a7b69; font-family:'Segoe UI',Arial,sans-serif; font-size:8px; line-height:1.2; text-align:right;">
    Sayfa <span class="pageNumber"></span> / <span class="totalPages"></span>
  </div>`;
}

/**
 * Print a written book with headless Chromium using the same fonts and
 * typography as the app. Returns the absolute path that was written.
 */
export async function renderBookPdf({
  url,
  outputPath,
  pageSize,
  title,
  author,
}: RenderBookPdfOptions): Promise<void> {
  const executablePath = findChromiumExecutable();
  if (!executablePath) throw new ChromiumUnavailableError();

  const margins = getWriterExportMargins(pageSize);
  const temporaryPath = `${outputPath}.${randomUUID()}.tmp`;
  let browser: Browser | undefined;

  try {
    browser = await chromium.launch({
      executablePath,
      headless: true,
      args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
    });
    const context = await browser.newContext({
      viewport: { width: 1280, height: 900 },
      locale: 'tr-TR',
    });
    const page = await context.newPage();

    await page.goto(url, { waitUntil: 'networkidle', timeout: 45_000 });
    await page.waitForSelector('.print-prose', { state: 'attached', timeout: 30_000 });
    await page.evaluate('document.fonts.ready.then(() => undefined)');

    await page.pdf({
      path: temporaryPath,
      format: pageSize,
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: headerTemplate(title, author, margins),
      footerTemplate: footerTemplate(margins),
      margin: {
        top: `${margins.top}px`,
        bottom: `${margins.bottom}px`,
        left: `${margins.left}px`,
        right: `${margins.right}px`,
      },
    });

    await context.close();

    try {
      await rename(temporaryPath, outputPath);
    } catch {
      // Windows refuses to rename over an existing file.
      await rm(outputPath, { force: true });
      await rename(temporaryPath, outputPath);
    }
  } catch (error) {
    await rm(temporaryPath, { force: true }).catch(() => undefined);
    throw error;
  } finally {
    await browser?.close().catch(() => undefined);
  }
}
