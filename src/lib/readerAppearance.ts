import {
  DEFAULT_READER_APPEARANCE_MODE,
  DEFAULT_READER_APPEARANCE_STRENGTH,
  DEFAULT_READER_TYPOGRAPHY,
  MIN_READER_APPEARANCE_STRENGTH,
  isReaderAppearanceMode,
  normalizeReaderTypographySettings,
  recolorPdfImageData,
  resolveReaderAppearancePalette,
  type ReaderAppearanceMode,
  type ReaderAppearanceThemeColors,
  type ReaderTypographySettings,
} from '../../shared/readerAppearance';

const MODE_STORAGE_KEY = 'kitaplik.readerAppearance';
const STRENGTH_STORAGE_KEY = 'kitaplik.readerAppearanceStrength';
const LEGACY_MODE_STORAGE_KEY = 'kitaplik.pdfAppearance';
const LEGACY_STRENGTH_STORAGE_KEY = 'kitaplik.pdfAppearanceStrength';
const TYPOGRAPHY_STORAGE_KEY = 'kitaplik.readerTypography';

export interface ReaderAppearanceSettings {
  mode: ReaderAppearanceMode;
  strength: number;
}

export function clampReaderAppearanceStrength(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_READER_APPEARANCE_STRENGTH;
  const clamped = Math.max(
    MIN_READER_APPEARANCE_STRENGTH,
    Math.min(1, value),
  );
  return Math.round(clamped * 100) / 100;
}

function readStorage(key: string, legacyKey: string): string | null {
  const current = window.localStorage.getItem(key);
  if (current !== null) return current;
  return window.localStorage.getItem(legacyKey);
}

export function loadReaderAppearanceSettings(): ReaderAppearanceSettings {
  let mode: ReaderAppearanceMode = DEFAULT_READER_APPEARANCE_MODE;
  let strength = DEFAULT_READER_APPEARANCE_STRENGTH;
  try {
    const storedMode = readStorage(MODE_STORAGE_KEY, LEGACY_MODE_STORAGE_KEY);
    if (isReaderAppearanceMode(storedMode)) mode = storedMode;
    const storedStrength = readStorage(
      STRENGTH_STORAGE_KEY,
      LEGACY_STRENGTH_STORAGE_KEY,
    );
    if (storedStrength !== null) {
      strength = clampReaderAppearanceStrength(Number(storedStrength));
    }
  } catch {
    // Storage can be unavailable; use the original document appearance.
  }
  return { mode, strength };
}

export function saveReaderAppearanceMode(mode: ReaderAppearanceMode): void {
  try {
    window.localStorage.setItem(MODE_STORAGE_KEY, mode);
    window.localStorage.removeItem(LEGACY_MODE_STORAGE_KEY);
  } catch {
    // Not being able to remember the preference is harmless.
  }
}

export function saveReaderAppearanceStrength(strength: number): void {
  try {
    window.localStorage.setItem(
      STRENGTH_STORAGE_KEY,
      String(clampReaderAppearanceStrength(strength)),
    );
    window.localStorage.removeItem(LEGACY_STRENGTH_STORAGE_KEY);
  } catch {
    // Not being able to remember the preference is harmless.
  }
}

export function loadReaderTypographySettings(): ReaderTypographySettings {
  try {
    const raw = window.localStorage.getItem(TYPOGRAPHY_STORAGE_KEY);
    if (raw) {
      return normalizeReaderTypographySettings(JSON.parse(raw));
    }
  } catch {
    // Use defaults if storage is unavailable or contains invalid JSON.
  }
  return { ...DEFAULT_READER_TYPOGRAPHY };
}

export function saveReaderTypographySettings(
  settings: ReaderTypographySettings,
): void {
  try {
    window.localStorage.setItem(
      TYPOGRAPHY_STORAGE_KEY,
      JSON.stringify(normalizeReaderTypographySettings(settings)),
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
  mode: ReaderAppearanceMode,
  strength: number,
  themeColors: ReaderAppearanceThemeColors,
): boolean {
  if (mode === 'original' || strength <= 0 || canvas.width <= 0 || canvas.height <= 0) {
    return false;
  }

  let context: CanvasRenderingContext2D | null = null;
  try {
    context = canvas.getContext('2d', { willReadFrequently: true });
  } catch {
    context = canvas.getContext('2d');
  }
  if (!context) return false;

  try {
    const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
    const palette = resolveReaderAppearancePalette(mode, themeColors);
    const recolored = recolorPdfImageData(imageData.data, {
      strength,
      paperRgb: palette.paperRgb,
      inkRgb: palette.inkRgb,
      width: canvas.width,
      height: canvas.height,
    });
    if (!recolored) {
      // Illustration-heavy pages stay in their original colours, but the PDF
      // page itself is white even though the render canvas has a transparent
      // background.
      context.save();
      context.globalCompositeOperation = 'destination-over';
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.restore();
      return false;
    }
    context.putImageData(imageData, 0, 0);
    return true;
  } catch (error) {
    console.warn('[kitaplik] Belge görünümü sayfaya uygulanamadı:', error);
    return false;
  }
}
