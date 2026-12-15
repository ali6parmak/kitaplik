import { execFile } from 'node:child_process';
import { access, rm } from 'node:fs/promises';
import { promisify } from 'node:util';

const run = promisify(execFile);

const childEnv = { ...process.env, LC_ALL: 'C', LANG: 'C' };

export interface PdfMetadata {
  title: string | null;
  author: string | null;
  pageCount: number | null;
}

export class PdfInspectionError extends Error {
  constructor(
    message: string,
    readonly code: 'unreadable' | 'password',
  ) {
    super(message);
    this.name = 'PdfInspectionError';
  }
}

function isMissingExecutable(error: unknown): boolean {
  return (error as NodeJS.ErrnoException | undefined)?.code === 'ENOENT';
}

function stderrOf(error: unknown): string {
  const value = (error as { stderr?: unknown } | undefined)?.stderr;
  return typeof value === 'string' ? value : '';
}

/**
 * Reads page count and document metadata with Poppler when it is available.
 * If Poppler is not installed we still accept the PDF; the browser-side reader
 * and cover generator take over, and the page count is filled in by the client.
 */
export async function inspectPdf(pdfPath: string): Promise<PdfMetadata> {
  let stdout: string;

  try {
    ({ stdout } = await run('pdfinfo', ['-enc', 'UTF-8', pdfPath], {
      timeout: 25_000,
      maxBuffer: 4 * 1024 * 1024,
      env: childEnv,
    }));
  } catch (error) {
    if (isMissingExecutable(error)) {
      return { title: null, author: null, pageCount: null };
    }

    const detail = stderrOf(error);
    if (/password/i.test(detail)) {
      throw new PdfInspectionError(
        'Bu PDF parola korumalı. Şimdilik yalnızca parolasız PDF’ler destekleniyor.',
        'password',
      );
    }

    throw new PdfInspectionError(
      'PDF okunamadı. Dosya bozuk veya desteklenmeyen bir biçimde olabilir.',
      'unreadable',
    );
  }

  const fields = new Map<string, string>();
  for (const line of stdout.split(/\r?\n/)) {
    const colon = line.indexOf(':');
    if (colon <= 0) continue;
    const key = line.slice(0, colon).trim();
    const value = line.slice(colon + 1).replace(/\s+/g, ' ').trim();
    fields.set(key, value);
  }

  const title = fields.get('Title') || null;
  const author = fields.get('Author') || null;
  const parsedPages = Number.parseInt(fields.get('Pages') ?? '', 10);
  const pageCount = Number.isInteger(parsedPages) && parsedPages > 0 ? parsedPages : null;

  return { title, author, pageCount };
}

/**
 * Renders page one as a JPEG with Poppler. Returns false when Poppler is not
 * available or the page cannot be rendered; the client generates a cover then.
 */
export async function renderPdfCover(pdfPath: string, outputBase: string): Promise<boolean> {
  const outputFile = `${outputBase}.jpg`;

  try {
    await run(
      'pdftoppm',
      ['-f', '1', '-l', '1', '-scale-to', '1000', '-jpeg', '-singlefile', pdfPath, outputBase],
      {
        timeout: 45_000,
        maxBuffer: 4 * 1024 * 1024,
        env: childEnv,
      },
    );
    await access(outputFile);
    return true;
  } catch (error) {
    await rm(outputFile, { force: true }).catch(() => undefined);
    if (!isMissingExecutable(error)) {
      console.warn('[kitaplik] Kapak oluşturulamadı:', stderrOf(error).trim() || String(error));
    }
    return false;
  }
}
