/**
 * Application themes.
 *
 * To add a new theme:
 *  1. Copy one of the objects in `APP_THEMES`.
 *  2. Change its `id`, copy, `tokens` and optional `effect`.
 *  3. That's it — the theme picker, persistence and background effects pick it
 *     up automatically.
 *
 * Every theme provides the same token list so a new theme always gets a full
 * palette. Effects are selected by `theme.effect.type` and rendered by
 * `ThemeAtmosphere`; existing theme effects can be reused with different
 * colours, density and speed.
 */

const DEFAULT_TOKENS = {
  '--bg': '#f1e9db',
  '--surface': '#fffbf4',
  '--paper': '#fffdf8',
  '--ink': '#2c2218',
  '--ink-soft': '#635446',
  '--ink-faint': '#8a7b69',
  '--line': 'rgba(63, 45, 28, 0.13)',
  '--line-strong': 'rgba(63, 45, 28, 0.24)',
  '--forest': '#203a30',
  '--forest-deep': '#142a21',
  '--forest-soft': '#3b5f4f',
  '--terracotta': '#b4552f',
  '--terracotta-deep': '#8f3f1e',
  '--gold': '#bd9558',
  '--gold-soft': '#e3cc9f',
  '--gold-pale': '#f5ead5',
  '--danger': '#a33a2b',
  '--danger-deep': '#84291d',
  '--wood-light': '#aa7448',
  '--wood': '#744523',
  '--wood-dark': '#452714',
  '--shadow-sm': '0 2px 6px rgba(50, 34, 18, 0.08)',
  '--shadow-md': '0 14px 34px -12px rgba(50, 34, 18, 0.28)',
  '--shadow-lg': '0 30px 70px -20px rgba(50, 34, 18, 0.42)',
  '--on-primary': '#f7f0e0',
  '--on-danger': '#fff7ee',
  '--overlay-ink': '#f7f0e0',
  '--overlay-background': 'rgba(21, 42, 34, 0.95)',
  '--on-gold': '#2b2016',
  '--success': '#4d6b50',
  '--warning': '#98682c',
  '--background-glow-one': 'rgba(255, 250, 238, 0.92)',
  '--background-glow-two': 'rgba(189, 149, 88, 0.12)',
  '--background-start': '#f3ecdf',
  '--background-end': '#eee4d5',
  '--header-background': 'rgba(244, 237, 225, 0.86)',
  '--surface-soft': 'rgba(255, 252, 245, 0.64)',
  '--page-gap-background': '#f2eadc',
  '--page-upper-glow': 'rgba(255, 255, 255, 0.55)',
  '--page-corner-tint': 'rgba(224, 206, 177, 0.22)',
  '--scrim': 'rgba(24, 33, 27, 0.55)',
  '--reader-background': '#1b1510',
  '--reader-stage-background': '#1d1712',
  '--reader-stage-glow': 'rgba(93, 66, 42, 0.45)',
  '--reader-ink': '#f4ead4',
  '--reader-ink-strong': '#fff7e9',
  '--reader-top-background': 'rgba(20, 16, 12, 0.9)',
  '--reader-panel-background': '#241b14',
  '--reader-control-background': 'rgba(24, 18, 13, 0.95)',
  '--reader-elevated-background': 'rgba(36, 28, 21, 0.82)',
} as const;

export type ThemeTokenName = keyof typeof DEFAULT_TOKENS;
export type ThemeTokens = Record<ThemeTokenName, string>;

export interface ThemeEffect {
  /** Existing renderers: `petals` (sakura) and `rain`. */
  type: 'petals' | 'rain';
  label: string;
  description: string;
  density: number;
  /** Duration multiplier; values below 1 are slower. */
  speed: number;
  opacity: number;
  colors: string[];
}

export interface AppTheme {
  id: string;
  name: string;
  tagline: string;
  colorScheme: 'light' | 'dark';
  tokens: ThemeTokens;
  effect: ThemeEffect | null;
}

export const APP_THEMES: AppTheme[] = [
  {
    id: 'default',
    name: 'Klasik',
    tagline: 'Sıcak kâğıt, orman yeşili',
    colorScheme: 'light',
    tokens: DEFAULT_TOKENS,
    effect: null,
  },
  {
    id: 'sakura',
    name: 'Sakura',
    tagline: 'Saniyede beş santimetre',
    colorScheme: 'light',
    tokens: {
      '--bg': '#f8ebef',
      '--surface': '#fff8fb',
      '--paper': '#fffafc',
      '--ink': '#3b2730',
      '--ink-soft': '#6c5360',
      '--ink-faint': '#9a828d',
      '--line': 'rgba(102, 55, 76, 0.14)',
      '--line-strong': 'rgba(102, 55, 76, 0.26)',
      '--forest': '#874560',
      '--forest-deep': '#673149',
      '--forest-soft': '#b1748c',
      '--terracotta': '#c76b84',
      '--terracotta-deep': '#a44c65',
      '--gold': '#c99a86',
      '--gold-soft': '#f1c8d4',
      '--gold-pale': '#fae5eb',
      '--danger': '#a84052',
      '--danger-deep': '#882f43',
      '--wood-light': '#cfa18e',
      '--wood': '#a67363',
      '--wood-dark': '#68433b',
      '--shadow-sm': '0 2px 6px rgba(85, 40, 55, 0.08)',
      '--shadow-md': '0 14px 34px -12px rgba(85, 40, 55, 0.24)',
      '--shadow-lg': '0 30px 70px -20px rgba(85, 40, 55, 0.4)',
      '--on-primary': '#fff7fa',
      '--on-danger': '#fff7f8',
      '--overlay-ink': '#fff7fa',
      '--overlay-background': 'rgba(103, 49, 73, 0.95)',
      '--on-gold': '#43222e',
      '--success': '#5a725d',
      '--warning': '#9a6a42',
      '--background-glow-one': 'rgba(255, 252, 252, 0.92)',
      '--background-glow-two': 'rgba(222, 143, 166, 0.18)',
      '--background-start': '#fdf3f6',
      '--background-end': '#f3e0e7',
      '--header-background': 'rgba(253, 244, 247, 0.86)',
      '--surface-soft': 'rgba(255, 250, 252, 0.68)',
      '--page-gap-background': '#f7e3e9',
      '--page-upper-glow': 'rgba(255, 255, 255, 0.6)',
      '--page-corner-tint': 'rgba(238, 179, 199, 0.24)',
      '--scrim': 'rgba(52, 28, 38, 0.5)',
      '--reader-background': '#21151b',
      '--reader-stage-background': '#291a22',
      '--reader-stage-glow': 'rgba(160, 94, 118, 0.42)',
      '--reader-ink': '#f7e8ee',
      '--reader-ink-strong': '#fff7fa',
      '--reader-top-background': 'rgba(30, 18, 24, 0.9)',
      '--reader-panel-background': '#2d1c25',
      '--reader-control-background': 'rgba(35, 22, 29, 0.95)',
      '--reader-elevated-background': 'rgba(48, 31, 41, 0.84)',
    },
    effect: {
      type: 'petals',
      label: 'Sakura yaprakları',
      description: 'Pembe taç yaprakları usulca düşsün.',
      density: 26,
      speed: 0.8,
      opacity: 0.85,
      colors: ['#f3b6c8', '#f8d3dd', '#e79bb3', '#fce7ed'],
    },
  },
  {
    id: 'rain',
    name: 'Yağmur',
    tagline: 'Camda ince yağmur',
    colorScheme: 'dark',
    tokens: {
      '--bg': '#0d1a22',
      '--surface': '#14232d',
      '--paper': '#182a35',
      '--ink': '#e7f0f4',
      '--ink-soft': '#b7c7cf',
      '--ink-faint': '#8399a5',
      '--line': 'rgba(196, 219, 228, 0.14)',
      '--line-strong': 'rgba(196, 219, 228, 0.26)',
      '--forest': '#70a3b6',
      '--forest-deep': '#4d7f91',
      '--forest-soft': '#9dc0cd',
      '--terracotta': '#c1926c',
      '--terracotta-deep': '#a57651',
      '--gold': '#9fbccb',
      '--gold-soft': '#d6e4eb',
      '--gold-pale': '#20313c',
      '--danger': '#e07c75',
      '--danger-deep': '#bf5f58',
      '--wood-light': '#7f8d94',
      '--wood': '#596970',
      '--wood-dark': '#374750',
      '--shadow-sm': '0 2px 6px rgba(0, 8, 12, 0.22)',
      '--shadow-md': '0 14px 34px -12px rgba(0, 8, 12, 0.36)',
      '--shadow-lg': '0 30px 70px -20px rgba(0, 8, 12, 0.5)',
      '--on-primary': '#06151d',
      '--on-danger': '#1b0d0b',
      '--overlay-ink': '#f5fbff',
      '--overlay-background': 'rgba(77, 127, 145, 0.95)',
      '--on-gold': '#192a34',
      '--success': '#93c6a4',
      '--warning': '#e0b273',
      '--background-glow-one': 'rgba(104, 163, 190, 0.16)',
      '--background-glow-two': 'rgba(62, 110, 138, 0.18)',
      '--background-start': '#0f1e28',
      '--background-end': '#09141b',
      '--header-background': 'rgba(12, 26, 35, 0.86)',
      '--surface-soft': 'rgba(29, 48, 61, 0.7)',
      '--page-gap-background': '#0b161e',
      '--page-upper-glow': 'rgba(255, 255, 255, 0.04)',
      '--page-corner-tint': 'rgba(50, 86, 104, 0.28)',
      '--scrim': 'rgba(2, 9, 14, 0.66)',
      '--reader-background': '#07131b',
      '--reader-stage-background': '#0a1822',
      '--reader-stage-glow': 'rgba(79, 132, 158, 0.35)',
      '--reader-ink': '#e4eff5',
      '--reader-ink-strong': '#f5fbff',
      '--reader-top-background': 'rgba(8, 20, 28, 0.9)',
      '--reader-panel-background': '#0d1e29',
      '--reader-control-background': 'rgba(11, 25, 35, 0.95)',
      '--reader-elevated-background': 'rgba(20, 38, 50, 0.85)',
    },
    effect: {
      type: 'rain',
      label: 'Yağmur damlaları',
      description: 'Camda ince yağmur çizgileri.',
      density: 44,
      speed: 1,
      opacity: 0.55,
      colors: ['#9cc8db', '#c7e1ec', '#73a5bb'],
    },
  },
  {
    id: 'catppuccin-mocha',
    name: 'Catppuccin Mocha',
    tagline: 'Pastel mocha tonları',
    colorScheme: 'dark',
    tokens: {
      '--bg': '#1e1e2e',
      '--surface': '#313244',
      '--paper': '#313244',
      '--ink': '#cdd6f4',
      '--ink-soft': '#bac2de',
      '--ink-faint': '#a6adc8',
      '--line': 'rgba(205, 214, 244, 0.14)',
      '--line-strong': 'rgba(205, 214, 244, 0.26)',
      '--forest': '#cba6f7',
      '--forest-deep': '#b4befe',
      '--forest-soft': '#94e2d5',
      '--terracotta': '#fab387',
      '--terracotta-deep': '#fab387',
      '--gold': '#f9e2af',
      '--gold-soft': '#f5c2e7',
      '--gold-pale': '#45475a',
      '--danger': '#f38ba8',
      '--danger-deep': '#eba0ac',
      '--wood-light': '#6c7086',
      '--wood': '#585b70',
      '--wood-dark': '#45475a',
      '--shadow-sm': '0 2px 6px rgba(17, 17, 27, 0.24)',
      '--shadow-md': '0 14px 34px -12px rgba(17, 17, 27, 0.38)',
      '--shadow-lg': '0 30px 70px -20px rgba(17, 17, 27, 0.52)',
      '--on-primary': '#11111b',
      '--on-danger': '#11111b',
      '--overlay-ink': '#f5e0dc',
      '--overlay-background': 'rgba(17, 17, 27, 0.95)',
      '--on-gold': '#1e1e2e',
      '--success': '#a6e3a1',
      '--warning': '#f9e2af',
      '--background-glow-one': 'rgba(203, 166, 247, 0.12)',
      '--background-glow-two': 'rgba(137, 220, 235, 0.07)',
      '--background-start': '#1e1e2e',
      '--background-end': '#181825',
      '--header-background': 'rgba(24, 24, 37, 0.86)',
      '--surface-soft': 'rgba(49, 50, 68, 0.72)',
      '--page-gap-background': '#181825',
      '--page-upper-glow': 'rgba(205, 214, 244, 0.04)',
      '--page-corner-tint': 'rgba(203, 166, 247, 0.1)',
      '--scrim': 'rgba(17, 17, 27, 0.66)',
      '--reader-background': '#11111b',
      '--reader-stage-background': '#181825',
      '--reader-stage-glow': 'rgba(203, 166, 247, 0.24)',
      '--reader-ink': '#cdd6f4',
      '--reader-ink-strong': '#f5e0dc',
      '--reader-top-background': 'rgba(17, 17, 27, 0.92)',
      '--reader-panel-background': '#181825',
      '--reader-control-background': 'rgba(24, 24, 37, 0.96)',
      '--reader-elevated-background': 'rgba(49, 50, 68, 0.85)',
    },
    effect: null,
  },
];

export const DEFAULT_THEME_ID = 'default';

export function getTheme(id: string | null | undefined): AppTheme {
  return APP_THEMES.find((theme) => theme.id === id) ?? APP_THEMES[0];
}

export function isThemeId(value: string): boolean {
  return APP_THEMES.some((theme) => theme.id === value);
}
