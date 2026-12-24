import type { PDFDocumentLoadingTask, PDFDocumentProxy } from 'pdfjs-dist';
import { t } from './i18n';


let pdfjsPromise: Promise<typeof import('pdfjs-dist')> | null = null;

/**
 * Loads PDF.js and its worker on demand so the library page stays light.
 * The worker is bundled by Vite through the `?url` import.
 */
export function loadPdfJs(): Promise<typeof import('pdfjs-dist')> {
  if (!pdfjsPromise) {
    pdfjsPromise = (async () => {
      const [pdfjs, worker] = await Promise.all([
        import('pdfjs-dist'),
        import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
      ]);
      pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
      return pdfjs;
    })().catch((error) => {
      pdfjsPromise = null;
      throw error;
    });
  }
  return pdfjsPromise;
}

export async function openPdfDocument(
  url: string,
  onProgress?: (fraction: number) => void,
): Promise<{ task: PDFDocumentLoadingTask; document: PDFDocumentProxy }> {
  const pdfjs = await loadPdfJs();
  const task = pdfjs.getDocument({ url });
  task.onProgress = ({ loaded, total }: { loaded: number; total: number }) => {
    if (total > 0) onProgress?.(Math.min(1, loaded / total));
  };
  const document = await task.promise;
  return { task, document };
}

export interface GeneratedCover {
  blob: Blob;
  pageCount: number;
}

/**
 * Browser fallback for cover generation when Poppler is not installed on the
 * machine running the server. Also reports the real page count.
 */
export async function generatePdfCover(url: string): Promise<GeneratedCover> {
  const { task, document } = await openPdfDocument(url);

  try {
    const page = await document.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const scale = Math.min(900 / base.width, 900 / base.height);
    const viewport = page.getViewport({ scale });
    const canvas = globalThis.document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));

    const context = canvas.getContext('2d', {
      alpha: true,
      willReadFrequently: true,
    });
    if (!context) throw new Error('Canvas 2D context is unavailable.');
    await page.render({
      canvas: null,
      canvasContext: context,
      viewport,
      background: '#ffffff',
    }).promise;

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, 'image/jpeg', 0.86);
    });

    if (!blob) throw new Error(t("Kapak görseli oluşturulamadı."));
    return { blob, pageCount: document.numPages };
  } finally {
    await task.destroy();
  }
}

export function describePdfError(error: unknown): string {
  const name = (error as { name?: string } | null)?.name;
  if (name === 'PasswordException') {
    return t("Bu PDF parola korumalı. Şimdilik yalnızca parolasız PDF’ler açılabiliyor.");
  }
  if (name === 'InvalidPDFException') {
    return t("Bu dosya geçerli bir PDF olarak açılamadı.");
  }
  if (name === 'MissingPDFException') {
    return t("PDF dosyası bulunamadı. Rafından kaldırılmış olabilir.");
  }
  return t("PDF açılırken bir sorun oluştu.");
}
