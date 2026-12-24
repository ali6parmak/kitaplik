
import { t } from './i18n';
export type QuoteCardStyleId = 'cream' | 'night' | 'sakura' | 'forest';

export interface QuoteCardStyle {
  id: QuoteCardStyleId;
  label: string;
  backgroundStart: string;
  backgroundEnd: string;
  ink: string;
  inkSoft: string;
  accent: string;
  border: string;
  glow: string;
}

export const QUOTE_CARD_WIDTH = 1080;
export const QUOTE_CARD_HEIGHT = 1350;
export const QUOTE_CARD_TALL_HEIGHT = 1920;
export const QUOTE_CARD_MAX_CHARS = 1600;
export const QUOTE_CARD_FONT_SIZES = [78, 70, 62, 55, 48, 42, 37, 33, 30] as const;
export const QUOTE_CARD_SHORT_QUOTE_HEIGHT = 690;
export const QUOTE_CARD_TALL_QUOTE_HEIGHT = 1160;
export const QUOTE_CARD_MIN_SHORT_FONT_SIZE = 36;

export const QUOTE_CARD_STYLES: readonly QuoteCardStyle[] = [
  {
    id: 'cream',
    label: t("Krem"),
    backgroundStart: '#fbf4e8',
    backgroundEnd: '#eddfca',
    ink: '#2c2218',
    inkSoft: '#6b5946',
    accent: '#b4552f',
    border: 'rgba(44, 34, 24, 0.14)',
    glow: 'rgba(189, 149, 88, 0.22)',
  },
  {
    id: 'night',
    label: t("Gece"),
    backgroundStart: '#18222e',
    backgroundEnd: '#0a1018',
    ink: '#f4ead7',
    inkSoft: '#b9ac98',
    accent: '#d9b16c',
    border: 'rgba(244, 234, 215, 0.16)',
    glow: 'rgba(217, 177, 108, 0.16)',
  },
  {
    id: 'sakura',
    label: 'Sakura',
    backgroundStart: '#fff4f7',
    backgroundEnd: '#f5dbe4',
    ink: '#3b2730',
    inkSoft: '#7c5e6b',
    accent: '#c76b84',
    border: 'rgba(102, 55, 76, 0.15)',
    glow: 'rgba(244, 180, 200, 0.28)',
  },
  {
    id: 'forest',
    label: t("Orman"),
    backgroundStart: '#223e33',
    backgroundEnd: '#11271f',
    ink: '#f4ead4',
    inkSoft: '#b6c2b0',
    accent: '#d7b77a',
    border: 'rgba(244, 234, 212, 0.16)',
    glow: 'rgba(215, 183, 122, 0.15)',
  },
];

export function getQuoteCardStyle(id: QuoteCardStyleId): QuoteCardStyle {
  return QUOTE_CARD_STYLES.find((style) => style.id === id) ?? QUOTE_CARD_STYLES[0];
}

export function normalizeQuoteCardText(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

export function truncateQuoteCardText(
  value: string,
  maxChars = QUOTE_CARD_MAX_CHARS,
): string {
  const normalized = normalizeQuoteCardText(value);
  const chars = Array.from(normalized);
  if (chars.length <= maxChars) return normalized;
  let cut = chars.slice(0, Math.max(1, maxChars - 1)).join('').trimEnd();
  const lastSpace = cut.lastIndexOf(' ');
  if (lastSpace >= Math.floor((maxChars - 1) * 0.6)) {
    cut = cut.slice(0, lastSpace).trimEnd();
  }
  return `${cut.replace(/[\s,.;:!?…-]+$/u, '')}…`;
}

export type QuoteCardMeasure = (text: string, fontSize: number) => number;

function splitLongWord(
  word: string,
  maxWidth: number,
  measure: QuoteCardMeasure,
  fontSize: number,
): string[] {
  const pieces: string[] = [];
  let current = '';
  for (const char of Array.from(word)) {
    const candidate = `${current}${char}`;
    if (current && measure(candidate, fontSize) > maxWidth) {
      pieces.push(current);
      current = char;
    } else {
      current = candidate;
    }
  }
  if (current) pieces.push(current);
  return pieces;
}

export function wrapQuoteCardText(
  text: string,
  maxWidth: number,
  measure: QuoteCardMeasure,
  fontSize: number,
): string[] {
  const normalized = normalizeQuoteCardText(text);
  if (!normalized) return [];
  const lines: string[] = [];
  let current = '';

  for (const word of normalized.split(' ')) {
    const pieces =
      measure(word, fontSize) > maxWidth
        ? splitLongWord(word, maxWidth, measure, fontSize)
        : [word];
    for (const piece of pieces) {
      const candidate = current ? `${current} ${piece}` : piece;
      if (!current || measure(candidate, fontSize) <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = piece;
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

export interface QuoteCardTextLayout {
  text: string;
  fontSize: number;
  lineHeight: number;
  lines: string[];
}

export type QuoteCardFormat = 'short' | 'tall';

export interface QuoteCardRenderLayout extends QuoteCardTextLayout {
  format: QuoteCardFormat;
  cardHeight: number;
  quoteHeight: number;
}

function tryLayoutQuoteText(
  text: string,
  maxWidth: number,
  maxHeight: number,
  measure: QuoteCardMeasure,
  minFontSize = 0,
): Omit<QuoteCardTextLayout, 'text'> | null {
  for (const fontSize of QUOTE_CARD_FONT_SIZES) {
    if (fontSize < minFontSize) continue;
    const lines = wrapQuoteCardText(text, maxWidth, measure, fontSize);
    const lineHeight = Math.round(fontSize * 1.3);
    if (lines.length * lineHeight <= maxHeight) {
      return { fontSize, lines, lineHeight };
    }
  }
  return null;
}

function fallbackLayout(
  text: string,
  maxWidth: number,
  maxHeight: number,
  measure: QuoteCardMeasure,
): Omit<QuoteCardTextLayout, 'text'> {
  const fontSize = QUOTE_CARD_FONT_SIZES[QUOTE_CARD_FONT_SIZES.length - 1];
  const lineHeight = Math.round(fontSize * 1.3);
  const allLines = wrapQuoteCardText(text, maxWidth, measure, fontSize);
  const maxLines = Math.max(1, Math.floor(maxHeight / lineHeight));
  const lines = allLines.slice(0, maxLines);
  let last = lines[lines.length - 1] ?? '';
  while (last.length > 0 && measure(`${last}…`, fontSize) > maxWidth) {
    last = Array.from(last).slice(0, -1).join('').trimEnd();
  }
  lines[lines.length - 1] = `${last.replace(/[\s,.;:!?…-]+$/u, '')}…`;
  return { fontSize, lines, lineHeight };
}

export function layoutQuoteCardText(
  rawText: string,
  maxWidth: number,
  maxHeight: number,
  measure: QuoteCardMeasure,
): QuoteCardTextLayout {
  const text = truncateQuoteCardText(rawText);
  const fitted = tryLayoutQuoteText(text, maxWidth, maxHeight, measure);
  if (fitted) return { text, ...fitted };
  return { text, ...fallbackLayout(text, maxWidth, maxHeight, measure) };
}

export function layoutQuoteCard(
  rawText: string,
  maxWidth: number,
  measure: QuoteCardMeasure,
): QuoteCardRenderLayout {
  const text = truncateQuoteCardText(rawText);
  const shortFit = tryLayoutQuoteText(
    text,
    maxWidth,
    QUOTE_CARD_SHORT_QUOTE_HEIGHT,
    measure,
    QUOTE_CARD_MIN_SHORT_FONT_SIZE,
  );
  if (shortFit) {
    return {
      text,
      ...shortFit,
      format: 'short',
      cardHeight: QUOTE_CARD_HEIGHT,
      quoteHeight: QUOTE_CARD_SHORT_QUOTE_HEIGHT,
    };
  }

  const tallFit = tryLayoutQuoteText(
    text,
    maxWidth,
    QUOTE_CARD_TALL_QUOTE_HEIGHT,
    measure,
  );
  if (tallFit) {
    return {
      text,
      ...tallFit,
      format: 'tall',
      cardHeight: QUOTE_CARD_TALL_HEIGHT,
      quoteHeight: QUOTE_CARD_TALL_QUOTE_HEIGHT,
    };
  }

  return {
    text,
    ...fallbackLayout(
      text,
      maxWidth,
      QUOTE_CARD_TALL_QUOTE_HEIGHT,
      measure,
    ),
    format: 'tall',
    cardHeight: QUOTE_CARD_TALL_HEIGHT,
    quoteHeight: QUOTE_CARD_TALL_QUOTE_HEIGHT,
  };
}

export function fitWrappedText(
  rawText: string,
  maxWidth: number,
  maxLines: number,
  measure: QuoteCardMeasure,
  fontSize: number,
): string[] {
  const lines = wrapQuoteCardText(rawText, maxWidth, measure, fontSize);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  let last = kept[kept.length - 1];
  while (last.length > 0 && measure(`${last}…`, fontSize) > maxWidth) {
    last = Array.from(last).slice(0, -1).join('').trimEnd();
  }
  kept[kept.length - 1] = `${last.replace(/[\s,.;:!?…-]+$/u, '')}…`;
  return kept;
}
