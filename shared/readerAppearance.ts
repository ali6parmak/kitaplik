export type ReaderAppearanceMode = 'original' | 'theme' | 'sepia' | 'night';

export const READER_APPEARANCE_MODES: readonly ReaderAppearanceMode[] = [
  'original',
  'theme',
  'sepia',
  'night',
];

export function isReaderAppearanceMode(value: unknown): value is ReaderAppearanceMode {
  return (
    typeof value === 'string' &&
    (READER_APPEARANCE_MODES as readonly string[]).includes(value)
  );
}

export const READER_APPEARANCE_STRENGTH_OPTIONS = [
  { value: 0.55, label: 'Yumuşak' },
  { value: 0.8, label: 'Dengeli' },
  { value: 1, label: 'Tam' },
] as const;

export const DEFAULT_READER_APPEARANCE_MODE: ReaderAppearanceMode = 'original';
export const DEFAULT_READER_APPEARANCE_STRENGTH = 1;
export const MIN_READER_APPEARANCE_STRENGTH = 0.35;

export const SEPIA_PALETTE = {
  paper: '#f2e4c9',
  ink: '#3a2a1c',
} as const;

export const NIGHT_PALETTE = {
  paper: '#181a1f',
  ink: '#d9dde3',
} as const;

const FALLBACK_THEME_PALETTE = {
  paper: '#fffdf8',
  ink: '#2c2218',
} as const;

export type RgbColor = [number, number, number];

export interface ReaderAppearanceThemeColors {
  paper: string;
  ink: string;
}

export interface ReaderAppearancePalette {
  paper: string;
  ink: string;
  paperRgb: RgbColor;
  inkRgb: RgbColor;
}

function clampChannel(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

/** Parse the CSS colours used by theme tokens (#rgb/#rgba/#rrggbb/#rrggbbaa or rgb()/rgba()). */
export function parseColorToRgb(value: string): RgbColor | null {
  const normalized = value.trim().toLowerCase();
  if (!normalized) return null;

  const hex = /^#([0-9a-f]{3,8})$/i.exec(normalized);
  if (hex) {
    const digits = hex[1];
    if (digits.length === 3 || digits.length === 4) {
      return [
        Number.parseInt(`${digits[0]}${digits[0]}`, 16),
        Number.parseInt(`${digits[1]}${digits[1]}`, 16),
        Number.parseInt(`${digits[2]}${digits[2]}`, 16),
      ];
    }
    if (digits.length === 6 || digits.length === 8) {
      return [
        Number.parseInt(digits.slice(0, 2), 16),
        Number.parseInt(digits.slice(2, 4), 16),
        Number.parseInt(digits.slice(4, 6), 16),
      ];
    }
    return null;
  }

  const rgb = /^rgba?\(([^)]+)\)$/i.exec(normalized);
  if (!rgb) return null;
  const parts = rgb[1].split(/[\s,/]+/).filter(Boolean);
  if (parts.length < 3) return null;
  const channels = parts.slice(0, 3).map((part) => {
    if (part.endsWith('%')) {
      return (Number.parseFloat(part) / 100) * 255;
    }
    return Number.parseFloat(part);
  });
  if (channels.some((channel) => !Number.isFinite(channel))) return null;
  return [
    clampChannel(channels[0]),
    clampChannel(channels[1]),
    clampChannel(channels[2]),
  ];
}

export function resolveReaderAppearancePalette(
  mode: ReaderAppearanceMode,
  themeColors: ReaderAppearanceThemeColors,
): ReaderAppearancePalette {
  let paper: string;
  let ink: string;

  switch (mode) {
    case 'sepia':
      paper = SEPIA_PALETTE.paper;
      ink = SEPIA_PALETTE.ink;
      break;
    case 'night':
      paper = NIGHT_PALETTE.paper;
      ink = NIGHT_PALETTE.ink;
      break;
    case 'theme': {
      const parsedPaper = parseColorToRgb(themeColors.paper);
      const parsedInk = parseColorToRgb(themeColors.ink);
      paper = parsedPaper ? themeColors.paper : FALLBACK_THEME_PALETTE.paper;
      ink = parsedInk ? themeColors.ink : FALLBACK_THEME_PALETTE.ink;
      break;
    }
    case 'original':
    default:
      paper = '#ffffff';
      ink = '#000000';
      break;
  }

  const paperRgb =
    parseColorToRgb(paper) ?? parseColorToRgb(FALLBACK_THEME_PALETTE.paper)!;
  const inkRgb =
    parseColorToRgb(ink) ?? parseColorToRgb(FALLBACK_THEME_PALETTE.ink)!;

  return { paper, ink, paperRgb, inkRgb };
}

export type ReaderFontFamily = 'serif' | 'sans' | 'editorial';
export type ReaderFontSize = 'small' | 'normal' | 'large' | 'xlarge';
export type ReaderLineHeight = 'compact' | 'normal' | 'relaxed';
export type ReaderMeasure = 'narrow' | 'normal' | 'wide';

export interface ReaderTypographySettings {
  fontFamily: ReaderFontFamily;
  fontSize: ReaderFontSize;
  lineHeight: ReaderLineHeight;
  measure: ReaderMeasure;
  bionicReading: boolean;
}

export const READER_FONT_FAMILY_OPTIONS = [
  { value: 'serif', label: 'Serif' },
  { value: 'sans', label: 'Sans' },
  { value: 'editorial', label: 'Editoryal' },
] as const satisfies readonly { value: ReaderFontFamily; label: string }[];

export const READER_FONT_SIZE_OPTIONS = [
  { value: 'small', label: 'Küçük', scale: 0.9 },
  { value: 'normal', label: 'Normal', scale: 1 },
  { value: 'large', label: 'Büyük', scale: 1.14 },
  { value: 'xlarge', label: 'Çok büyük', scale: 1.28 },
] as const satisfies readonly {
  value: ReaderFontSize;
  label: string;
  scale: number;
}[];

export const READER_LINE_HEIGHT_OPTIONS = [
  { value: 'compact', label: 'Sık', lineHeight: 1.55 },
  { value: 'normal', label: 'Normal', lineHeight: 1.72 },
  { value: 'relaxed', label: 'Geniş', lineHeight: 1.9 },
] as const satisfies readonly {
  value: ReaderLineHeight;
  label: string;
  lineHeight: number;
}[];

export const READER_MEASURE_OPTIONS = [
  { value: 'narrow', label: 'Dar', width: 620 },
  { value: 'normal', label: 'Normal', width: 780 },
  { value: 'wide', label: 'Geniş', width: 940 },
] as const satisfies readonly { value: ReaderMeasure; label: string; width: number }[];

export const DEFAULT_READER_TYPOGRAPHY: ReaderTypographySettings = {
  fontFamily: 'serif',
  fontSize: 'normal',
  lineHeight: 'normal',
  measure: 'normal',
  bionicReading: false,
};

function isOptionValue<T extends string>(
  value: unknown,
  options: readonly { value: T }[],
): value is T {
  return typeof value === 'string' && options.some((option) => option.value === value);
}

export function normalizeReaderTypographySettings(
  value: unknown,
): ReaderTypographySettings {
  const record =
    value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  return {
    fontFamily: isOptionValue(record.fontFamily, READER_FONT_FAMILY_OPTIONS)
      ? record.fontFamily
      : DEFAULT_READER_TYPOGRAPHY.fontFamily,
    fontSize: isOptionValue(record.fontSize, READER_FONT_SIZE_OPTIONS)
      ? record.fontSize
      : DEFAULT_READER_TYPOGRAPHY.fontSize,
    lineHeight: isOptionValue(record.lineHeight, READER_LINE_HEIGHT_OPTIONS)
      ? record.lineHeight
      : DEFAULT_READER_TYPOGRAPHY.lineHeight,
    measure: isOptionValue(record.measure, READER_MEASURE_OPTIONS)
      ? record.measure
      : DEFAULT_READER_TYPOGRAPHY.measure,
    bionicReading: record.bionicReading === true,
  };
}

export function readerFontFamilyCss(fontFamily: ReaderFontFamily): string {
  switch (fontFamily) {
    case 'sans':
      return 'var(--font-ui)';
    case 'editorial':
      return 'var(--font-display)';
    case 'serif':
    default:
      return 'var(--font-serif)';
  }
}

export function readerFontScale(fontSize: ReaderFontSize): number {
  return (
    READER_FONT_SIZE_OPTIONS.find((option) => option.value === fontSize)?.scale ?? 1
  );
}

export function readerLineHeight(lineHeight: ReaderLineHeight): number {
  return (
    READER_LINE_HEIGHT_OPTIONS.find((option) => option.value === lineHeight)
      ?.lineHeight ?? 1.72
  );
}

export function readerMeasureWidth(measure: ReaderMeasure): number {
  return (
    READER_MEASURE_OPTIONS.find((option) => option.value === measure)?.width ?? 780
  );
}

export interface ReaderAppearanceAccents {
  link: string;
  gold: string;
  goldSoft: string;
  terracotta: string;
  terracottaDeep: string;
}

const APPEARANCE_ACCENTS: Record<'original' | 'sepia' | 'night', ReaderAppearanceAccents> = {
  original: {
    link: '#1e5f8a',
    gold: '#a97a35',
    goldSoft: '#d9b982',
    terracotta: '#a85032',
    terracottaDeep: '#834026',
  },
  sepia: {
    link: '#7a5230',
    gold: '#8a6a3d',
    goldSoft: '#d5b98a',
    terracotta: '#9a5230',
    terracottaDeep: '#743b22',
  },
  night: {
    link: '#8fc7e8',
    gold: '#d8b879',
    goldSoft: '#e3cd9f',
    terracotta: '#d99a75',
    terracottaDeep: '#edb89b',
  },
};

export function resolveReaderAppearanceAccents(
  mode: ReaderAppearanceMode,
): ReaderAppearanceAccents | null {
  if (mode === 'theme') return null;
  return APPEARANCE_ACCENTS[mode];
}

function clampColor(value: number): number {
  return value <= 0 ? 0 : value >= 255 ? 255 : Math.round(value);
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

const NEUTRAL_CHROMA_LOW = 14;
const NEUTRAL_CHROMA_HIGH = 56;

export interface PdfAppearanceRecolorOptions {
  strength: number;
  paperRgb: RgbColor;
  inkRgb: RgbColor;
  width: number;
  height: number;
}

/**
 * Recolour neutral (paper/ink/grayscale) pixels in place while leaving
 * saturated pixels — coloured illustrations, links, highlights — untouched.
 * Pages dominated by colour (photo covers, full-page illustrations) and
 * strongly coloured regions (white type on a coloured callout) are protected
 * from remapping. The operation is deterministic and works on a copy of
 * rendered PDF pixels, never on the original file.
 */
export function recolorPdfImageData(
  data: Uint8ClampedArray,
  options: PdfAppearanceRecolorOptions,
): boolean {
  const strength = Math.max(0, Math.min(1, options.strength));
  if (strength <= 0) return false;

  const width = Math.max(0, Math.floor(options.width));
  const height = Math.max(0, Math.floor(options.height));
  if (width <= 0 || height <= 0 || data.length < width * height * 4) return false;

  const [paperR, paperG, paperB] = options.paperRgb;
  const [inkR, inkG, inkB] = options.inkRgb;
  const paperLuma = paperR * 0.299 + paperG * 0.587 + paperB * 0.114;
  const inkLuma = inkR * 0.299 + inkG * 0.587 + inkB * 0.114;
  const softness = 1 - strength;

  // For light palettes reduce the amount of tint applied. For dark palettes
  // (night mode, dark app themes) blending towards a white original would
  // collapse contrast into middle grey, so instead soften the contrast of the
  // dark palette itself while keeping paper darker than ink.
  const darkTarget = paperLuma < inkLuma;
  let effectivePaperR: number;
  let effectivePaperG: number;
  let effectivePaperB: number;
  let effectiveInkR: number;
  let effectiveInkG: number;
  let effectiveInkB: number;
  if (darkTarget) {
    const factor = softness * 0.35;
    effectivePaperR = Math.round(paperR + (inkR - paperR) * factor);
    effectivePaperG = Math.round(paperG + (inkG - paperG) * factor);
    effectivePaperB = Math.round(paperB + (inkB - paperB) * factor);
    effectiveInkR = Math.round(inkR + (paperR - inkR) * factor);
    effectiveInkG = Math.round(inkG + (paperG - inkG) * factor);
    effectiveInkB = Math.round(inkB + (paperB - inkB) * factor);
  } else {
    effectivePaperR = Math.round(paperR + (255 - paperR) * softness);
    effectivePaperG = Math.round(paperG + (255 - paperG) * softness);
    effectivePaperB = Math.round(paperB + (255 - paperB) * softness);
    effectiveInkR = Math.round(inkR * strength);
    effectiveInkG = Math.round(inkG * strength);
    effectiveInkB = Math.round(inkB * strength);
  }
  const toneR = new Uint8ClampedArray(256);
  const toneG = new Uint8ClampedArray(256);
  const toneB = new Uint8ClampedArray(256);

  for (let level = 0; level < 256; level += 1) {
    const t = level / 255;
    toneR[level] = Math.round(effectiveInkR + (effectivePaperR - effectiveInkR) * t);
    toneG[level] = Math.round(effectiveInkG + (effectivePaperG - effectiveInkG) * t);
    toneB[level] = Math.round(effectiveInkB + (effectivePaperB - effectiveInkB) * t);
  }

  const coloredMask = new Uint8Array(width * height);
  let pageColored = 0;
  let opaqueLightPixels = 0;

  // First pass: locate strongly coloured pixels and detect PDFs whose page
  // content paints an opaque (usually white) paper background. On those pages
  // Chromium bakes glyph antialiasing into RGB instead of alpha, so coloured
  // text edges arrive blended with white even when the reader theme is dark.
  for (let y = 0; y < height; y += 1) {
    const rowIndex = y * width * 4;
    const maskRow = y * width;
    for (let x = 0; x < width; x += 1) {
      const index = rowIndex + x * 4;
      const r = data[index];
      const g = data[index + 1];
      const b = data[index + 2];
      if (data[index + 3] === 255 && Math.min(r, g, b) >= 230) {
        opaqueLightPixels += 1;
      }
      if (isStronglyColored(r, g, b)) {
        coloredMask[maskRow + x] = 1;
        pageColored += 1;
      }
    }
  }

  const totalPixels = width * height;

  // A true illustration or photo cover already carries its own palette — keep
  // it untouched so white lettering on a coloured background stays readable.
  if (pageColored / totalPixels >= COLORFUL_PAGE_RATIO) return false;

  const paintedPaper = opaqueLightPixels / totalPixels >= 0.3;

  // White lettering (or dark type) printed over coloured artwork must keep its
  // original contrast. Build a summed-area table over strong colour so a pixel
  // is protected only when its neighbourhood is dominated by colour. Sparse
  // coloured text on white paper therefore does not get a white halo.
  const stride = width + 1;
  const coloredIntegral = new Uint32Array(stride * (height + 1));
  for (let y = 0; y < height; y += 1) {
    const maskRow = y * width;
    const aboveRow = y * stride;
    const currentRow = (y + 1) * stride;
    let rowSum = 0;
    for (let x = 0; x < width; x += 1) {
      rowSum += coloredMask[maskRow + x];
      coloredIntegral[currentRow + x + 1] =
        coloredIntegral[aboveRow + x + 1] + rowSum;
    }
  }

  // LCD/subpixel text antialiasing produces strongly coloured edge pixels,
  // but their hue direction alternates (for example orange on one side of a
  // stroke and blue on the other). If those pixels are treated as illustration
  // colours they are kept unchanged and the themed PDF text looks outlined and
  // miscoloured. Only preserve strongly coloured pixels when their neighbours
  // mostly point in the same hue direction; that keeps actual coloured figures
  // and coloured text while letting antialiasing fringes be remapped as ink.
  let coherenceCandidateMask = coloredMask;
  if (paintedPaper) {
    // On an opaque paper page the antialiasing of coloured text lives in RGB
    // at every chroma level, not only in the strongly coloured pixels. Include
    // all chromatic pixels so moderate-coverage glyph edges keep the same hue.
    const chromaticMask = new Uint8Array(width * height);
    for (let index = 0; index < totalPixels; index += 1) {
      const dataIndex = index * 4;
      if (data[dataIndex + 3] === 0) continue;
      const chroma =
        Math.max(data[dataIndex], data[dataIndex + 1], data[dataIndex + 2]) -
        Math.min(data[dataIndex], data[dataIndex + 1], data[dataIndex + 2]);
      if (chroma > NEUTRAL_CHROMA_LOW) chromaticMask[index] = 1;
    }
    coherenceCandidateMask = chromaticMask;
  }

  const coherentMask = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const maskIndex = y * width + x;
      if (!coherenceCandidateMask[maskIndex]) continue;
      const x0 = Math.max(0, x - COLOR_COHERENCE_RADIUS);
      const x1 = Math.min(width - 1, x + COLOR_COHERENCE_RADIUS);
      const y0 = Math.max(0, y - COLOR_COHERENCE_RADIUS);
      const y1 = Math.min(height - 1, y + COLOR_COHERENCE_RADIUS);
      let sumRG = 0;
      let sumBG = 0;
      let count = 0;
      for (let ny = y0; ny <= y1; ny += 1) {
        const row = ny * width;
        for (let nx = x0; nx <= x1; nx += 1) {
          const neighbour = row + nx;
          if (!coherenceCandidateMask[neighbour]) continue;
          const dataIndex = neighbour * 4;
          const rg = data[dataIndex] - data[dataIndex + 1];
          const bg = data[dataIndex + 2] - data[dataIndex + 1];
          const magnitude = Math.sqrt(rg * rg + bg * bg);
          if (magnitude === 0) continue;
          sumRG += rg / magnitude;
          sumBG += bg / magnitude;
          count += 1;
        }
      }
      if (
        count > 0 &&
        Math.sqrt(sumRG * sumRG + sumBG * sumBG) / count >=
          COLOR_COHERENCE_THRESHOLD
      ) {
        coherentMask[maskIndex] = 1;
      }
    }
  }

  for (let y = 0; y < height; y += 1) {
    const rowIndex = y * width * 4;
    for (let x = 0; x < width; x += 1) {
      const index = rowIndex + x * 4;
      const alpha = data[index + 3];
      if (alpha === 0) {
        data[index] = effectivePaperR;
        data[index + 1] = effectivePaperG;
        data[index + 2] = effectivePaperB;
        data[index + 3] = 255;
        continue;
      }
      if (
        coloredShare(
          coloredIntegral,
          stride,
          width,
          height,
          x,
          y,
          PROTECTED_COLOR_RADIUS,
        ) >= LOCAL_PROTECTED_COLOR_RATIO
      ) {
        continue;
      }

      let r = data[index];
      let g = data[index + 1];
      let b = data[index + 2];

      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const chroma = max - min;
      const luma = r * 0.299 + g * 0.587 + b * 0.114;
      const level = luma <= 0 ? 0 : luma >= 255 ? 255 : Math.round(luma);
      let weight = 0;

      if (paintedPaper && alpha === 255) {
        if (chroma > NEUTRAL_CHROMA_LOW && coherentMask[y * width + x]) {
          // The page has an opaque paper background, so antialiased coloured
          // text is blended with white in RGB. Keeping those pixels verbatim
          // leaves pale halos and low-contrast cores on dark themes. Map the
          // pixel through the theme tone curve and carry its hue as chroma,
          // preserving the foreground colour while letting edges fade into the
          // themed paper.
          const tone = [toneR[level], toneG[level], toneB[level]];
          r = clampColor(tone[0] + (r - luma));
          g = clampColor(tone[1] + (g - luma));
          b = clampColor(tone[2] + (b - luma));
          data[index] = r;
          data[index + 1] = g;
          data[index + 2] = b;
          data[index + 3] = 255;
          continue;
        }
        weight = 1;
      } else if (chroma < NEUTRAL_CHROMA_HIGH) {
        const chromaWeight =
          chroma <= NEUTRAL_CHROMA_LOW
            ? 1
            : 1 - smoothstep(NEUTRAL_CHROMA_LOW, NEUTRAL_CHROMA_HIGH, chroma);
        weight = chromaWeight;
      } else {
        // Strongly coloured pixels from illustrations/coloured text keep
        // their colour; strongly coloured antialiasing fringes are remapped
        // through the neutral tone curve on luma.
        weight = coherentMask[y * width + x] ? 0 : 1;
      }

      if (weight > 0) {
        const inverse = 1 - weight;
        r = Math.round(r * inverse + toneR[level] * weight);
        g = Math.round(g * inverse + toneG[level] * weight);
        b = Math.round(b * inverse + toneB[level] * weight);
      }

      if (alpha < 255) {
        // Transparent PDF pages carry glyph coverage in the alpha channel.
        // Blend the resulting themed foreground over the theme paper instead
        // of compositing over the original white page, otherwise coloured
        // text gets dark halos and hollow edges on dark themes.
        const alphaFraction = alpha / 255;
        const inverse = 1 - alphaFraction;
        r = Math.round(r * alphaFraction + effectivePaperR * inverse);
        g = Math.round(g * alphaFraction + effectivePaperG * inverse);
        b = Math.round(b * alphaFraction + effectivePaperB * inverse);
      }

      data[index] = r;
      data[index + 1] = g;
      data[index + 2] = b;
      data[index + 3] = 255;
    }
  }

  return true;
}

const COLORFUL_PAGE_RATIO = 0.3;
const PROTECTED_COLOR_RADIUS = 12;
const LOCAL_PROTECTED_COLOR_RATIO = 0.55;
const COLOR_COHERENCE_RADIUS = 4;
const COLOR_COHERENCE_THRESHOLD = 0.65;
const STRONG_COLOR_CHROMA = 48;
const STRONG_COLOR_SATURATION = 0.25;

function coloredShare(
  integral: Uint32Array,
  stride: number,
  width: number,
  height: number,
  x: number,
  y: number,
  radius: number,
): number {
  const x0 = Math.max(0, x - radius);
  const x1 = Math.min(width, x + radius + 1);
  const y0 = Math.max(0, y - radius);
  const y1 = Math.min(height, y + radius + 1);
  const sum =
    integral[y1 * stride + x1] -
    integral[y0 * stride + x1] -
    integral[y1 * stride + x0] +
    integral[y0 * stride + x0];
  return sum / ((x1 - x0) * (y1 - y0));
}

function isStronglyColored(r: number, g: number, b: number): boolean {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const chroma = max - min;
  if (chroma < STRONG_COLOR_CHROMA) return false;
  return max > 0 && chroma / max >= STRONG_COLOR_SATURATION;
}
