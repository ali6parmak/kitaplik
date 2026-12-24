import { LocalApiError } from '../core/errors';
import type { LocalPdfAdapter } from '../core/localApi';
import type { SearchSegment } from '../core/search';
import { loadPdfJs } from './pdf';

async function openPdfBytes(bytes: Uint8Array) {
  const pdfjs = await loadPdfJs();
  const task = pdfjs.getDocument({
    data: bytes.slice(),
    useSystemFonts: true,
    disableFontFace: true,
    verbosity: 0,
  });
  return { task, document: await task.promise };
}

export const browserPdfAdapter: LocalPdfAdapter = {
  async inspect(bytes) {
    let task: Awaited<ReturnType<typeof openPdfBytes>>['task'] | undefined;
    try {
      const opened = await openPdfBytes(bytes);
      task = opened.task;
      let title: string | null = null;
      let author: string | null = null;
      try {
        const metadata = await opened.document.getMetadata();
        const info = metadata.info as Record<string, unknown>;
        if (typeof info.Title === 'string' && info.Title.trim()) {
          title = info.Title.replace(/\s+/g, ' ').trim();
        }
        if (typeof info.Author === 'string' && info.Author.trim()) {
          author = info.Author.replace(/\s+/g, ' ').trim();
        }
      } catch {
        // Documents without metadata are still readable.
      }
      return { title, author, pageCount: opened.document.numPages };
    } catch (error) {
      if ((error as { name?: string } | null)?.name === 'PasswordException') {
        throw new LocalApiError(
          'Bu PDF parola korumalı. Şimdilik yalnızca parolasız PDF’ler destekleniyor.',
          400,
        );
      }
      throw new LocalApiError(
        'PDF okunamadı. Dosya bozuk veya desteklenmeyen bir biçimde olabilir.',
        400,
      );
    } finally {
      await task?.destroy().catch(() => undefined);
    }
  },

  async extractSegments(bytes): Promise<SearchSegment[]> {
    const { task, document } = await openPdfBytes(bytes);
    try {
      const segments: SearchSegment[] = [];
      for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
        const page = await document.getPage(pageNumber);
        const content = await page.getTextContent();
        const text = content.items
          .map((item) => ('str' in item ? item.str : ''))
          .join(' ');
        segments.push({
          page: pageNumber,
          label: `Sayfa ${pageNumber}`,
          text,
        });
      }
      return segments;
    } finally {
      await task.destroy().catch(() => undefined);
    }
  },
};
