import { EN_MESSAGES } from './i18n-en';

export type Language = 'tr' | 'en';

export const LANGUAGE_OPTIONS = [
  {
    value: 'tr',
    label: 'Türkçe',
    description: 'Türkçe arayüz',
  },
  {
    value: 'en',
    label: 'English',
    description: 'English interface',
  },
] as const satisfies readonly { value: Language; label: string; description: string }[];

const LANGUAGE_STORAGE_KEY = 'kitaplik.language';

interface LocaleHost {
  localStorage?: {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
  };
  location?: {
    reload(): void;
  };
}

function localeHost(): LocaleHost {
  return globalThis as unknown as LocaleHost;
}

function readStoredLanguage(): Language {
  try {
    const raw = localeHost().localStorage?.getItem(LANGUAGE_STORAGE_KEY);
    if (raw === 'tr' || raw === 'en') return raw;
  } catch {
    // Storage may be unavailable; Turkish remains the default.
  }
  return 'tr';
}

let currentLanguage: Language = readStoredLanguage();

export function isLanguage(value: unknown): value is Language {
  return value === 'tr' || value === 'en';
}

export function getLanguage(): Language {
  return currentLanguage;
}

export function setLanguage(language: Language): void {
  currentLanguage = language;
  try {
    localeHost().localStorage?.setItem(LANGUAGE_STORAGE_KEY, language);
  } catch {
    // The interface language still applies for this session.
  }
  localeHost().location?.reload();
}

export function localeCode(language: Language = currentLanguage): string {
  return language === 'en' ? 'en-US' : 'tr-TR';
}

export type TranslationValues =
  | readonly unknown[]
  | Record<string, unknown>;

function interpolate(template: string, values?: TranslationValues): string {
  if (!values) return template;
  if (Array.isArray(values)) {
    return template.replace(/\{(\d+)\}/g, (match, index: string) => {
      const value = values[Number(index)];
      return value === undefined ? match : String(value);
    });
  }
  return template.replace(/\{([A-Za-z0-9_]+)\}/g, (match, key: string) => {
    const value = (values as Record<string, unknown>)[key];
    return value === undefined ? match : String(value);
  });
}

export function translate(
  language: Language,
  message: string,
  values?: TranslationValues,
): string {
  const template =
    language === 'en' ? (EN_MESSAGES[message] ?? message) : message;
  return interpolate(template, values);
}

/** Translate a Turkish source string into the active interface language. */
export function t(message: string, values?: TranslationValues): string {
  return translate(currentLanguage, message, values);
}

interface RuntimeTemplate {
  pattern: RegExp;
  translation: string;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function compileRuntimeTemplates(): RuntimeTemplate[] {
  return Object.entries(EN_MESSAGES)
    .filter(([source]) => /\{\d+\}/.test(source))
    .map(([source, translation]) => {
      const parts = source.split(/\{\d+\}/);
      const pattern = new RegExp(
        `^${parts.map(escapeRegExp).join('([\\s\\S]+?)')}$`,
      );
      return { pattern, translation };
    })
    .sort((left, right) => right.translation.length - left.translation.length);
}

let runtimeTemplates: RuntimeTemplate[] | null = null;

/**
 * Translate an already-interpolated message coming from the server or another
 * external source. Exact matches are preferred; template keys are matched as
 * patterns and their capture groups are fed back into the English template.
 */
export function translateRuntimeMessage(message: string): string {
  if (currentLanguage === 'tr') return message;
  const direct = EN_MESSAGES[message];
  if (direct) return direct;
  if (!runtimeTemplates) runtimeTemplates = compileRuntimeTemplates();
  for (const template of runtimeTemplates) {
    const match = template.pattern.exec(message);
    if (!match) continue;
    return template.translation.replace(/\{(\d+)\}/g, (token, index: string) => {
      return match[Number(index) + 1] ?? token;
    });
  }
  return message;
}
