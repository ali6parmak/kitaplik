import { getLanguage, localeCode } from './i18n';

const numberFormatters = {
  tr: new Intl.NumberFormat('tr-TR'),
  en: new Intl.NumberFormat('en-US'),
} as const;
const dateFormatters = {
  tr: new Intl.DateTimeFormat('tr-TR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }),
  en: new Intl.DateTimeFormat('en-US', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }),
} as const;

export function formatNumber(value: number): string {
  return numberFormatters[getLanguage()].format(value);
}

export function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return dateFormatters[getLanguage()].format(date);
}

/** Case- and diacritic-insensitive folding tuned for Turkish. */
export function foldForSearch(value: string): string {
  return value
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/u).filter(Boolean).length;
}

export function countWordsInHtml(html: string): number {
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  return countWords(parsed.body.textContent ?? '');
}

export function readingMinutes(words: number): number {
  return Math.max(1, Math.ceil(words / 200));
}

export function readingProgressPercent(progress: number | null): number {
  if (progress == null) return 0;
  return Math.round(Math.max(0, Math.min(1, progress)) * 100);
}

export function localeForLanguage(): string {
  return localeCode(getLanguage());
}
