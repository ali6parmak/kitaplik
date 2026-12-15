export type PdfViewMode = 'single' | 'continuous' | 'spread';

const VIEW_MODE_KEY = 'kitaplik.pdfViewMode';

export function loadPdfViewMode(): PdfViewMode {
  try {
    const stored = window.localStorage.getItem(VIEW_MODE_KEY);
    if (stored === 'single' || stored === 'continuous' || stored === 'spread') return stored;
  } catch {
    // Storage can be unavailable; fall back to the default mode.
  }
  return 'single';
}

export function savePdfViewMode(mode: PdfViewMode): void {
  try {
    window.localStorage.setItem(VIEW_MODE_KEY, mode);
  } catch {
    // Not being able to remember the preference is harmless.
  }
}
