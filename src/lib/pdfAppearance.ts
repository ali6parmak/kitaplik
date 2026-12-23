import {
  DEFAULT_PDF_APPEARANCE_MODE,
  DEFAULT_PDF_APPEARANCE_STRENGTH,
  MIN_PDF_APPEARANCE_STRENGTH,
  isPdfAppearanceMode,
  recolorPdfImageData,
  resolvePdfAppearancePalette,
  type PdfAppearanceMode,
  type PdfAppearanceThemeColors,
} from '../../shared/pdfAppearance';

const MODE_STORAGE_KEY = 'kitaplik.pdfAppearance';
const STRENGTH_STORAGE_KEY = 'kitaplik.pdfAppearanceStrength';

export interface PdfAppearanceSettings {
  mode: PdfAppearanceMode;
  strength: number;
}

export function clampPdfAppearanceStrength(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_PDF_APPEARANCE_STRENGTH;
  const clamped = Math.max(
    MIN_PDF_APPEARANCE_STRENGTH,
    Math.min(1, value),
  );
  return Math.round(clamped * 100) / 100;
}

export function loadPdfAppearanceSettings(): PdfAppearanceSettings {
  let mode: PdfAppearanceMode = DEFAULT_PDF_APPEARANCE_MODE;
  let strength = DEFAULT_PDF_APPEARANCE_STRENGTH;
  try {
    const storedMode = window.localStorage.getItem(MODE_STORAGE_KEY);
    if (isPdfAppearanceMode(storedMode)) mode = storedMode;
    const storedStrength = window.localStorage.getItem(STRENGTH_STORAGE_KEY);
    if (storedStrength !== null) {
      strength = clampPdfAppearanceStrength(Number(storedStrength));
    }
  } catch {
    // Storage can be unavailable; use the original document appearance.
  }
  return { mode, strength };
}

export function savePdfAppearanceMode(mode: PdfAppearanceMode): void {
  try {
    window.localStorage.setItem(MODE_STORAGE_KEY, mode);
  } catch {
    // Not being able to remember the preference is harmless.
  }
}

export function savePdfAppearanceStrength(strength: number): void {
  try {
    window.localStorage.setItem(
      STRENGTH_STORAGE_KEY,
      String(clampPdfAppearanceStrength(strength)),
    );
  } catch {
    // Not being able to remember the preference is harmless.
  }
}

/**
 * Apply the selected reading palette to a rendered PDF.js canvas. Returns
 * false for the original appearance or when the canvas cannot be processed.
 */
export function applyPdfAppearanceToCanvas(
  canvas: HTMLCanvasElement,
  mode: PdfAppearanceMode,
  strength: number,
  themeColors: PdfAppearanceThemeColors,
): boolean {
  if (mode === 'original' || canvas.width <= 0 || canvas.height <= 0) return false;

  let context: CanvasRenderingContext2D | null = null;
  try {
    context = canvas.getContext('2d', { willReadFrequently: true });
  } catch {
    context = canvas.getContext('2d');
  }
  if (!context) return false;

  try {
    const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
    const palette = resolvePdfAppearancePalette(mode, themeColors);
    recolorPdfImageData(imageData.data, {
      strength,
      paperRgb: palette.paperRgb,
      inkRgb: palette.inkRgb,
      width: canvas.width,
      height: canvas.height,
    });
    context.putImageData(imageData, 0, 0);
    return true;
  } catch (error) {
    console.warn('[kitaplik] Belge görünümü sayfaya uygulanamadı:', error);
    return false;
  }
}
