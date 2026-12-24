export const LIBRARY_VIEW_MODES = ['shelf', 'grid', 'list'] as const;
export type LibraryViewMode = (typeof LIBRARY_VIEW_MODES)[number];

export const LIBRARY_DENSITIES = ['compact', 'normal', 'comfortable'] as const;
export type LibraryDensity = (typeof LIBRARY_DENSITIES)[number];

export interface LibraryViewSettings {
  viewMode: LibraryViewMode;
  density: LibraryDensity;
}

export const DEFAULT_LIBRARY_VIEW_SETTINGS: LibraryViewSettings = {
  viewMode: 'shelf',
  density: 'normal',
};

const LIBRARY_VIEW_STORAGE_KEY = 'kitaplik.libraryView';

interface BrowserHost {
  window?: unknown;
  localStorage?: {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
  };
}

function browserStorage(): BrowserHost['localStorage'] | undefined {
  const host = globalThis as unknown as BrowserHost;
  return host.window === undefined ? undefined : host.localStorage;
}

export function normalizeLibraryViewSettings(value: unknown): LibraryViewSettings {
  const record =
    value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  return {
    viewMode: LIBRARY_VIEW_MODES.includes(record.viewMode as LibraryViewMode)
      ? (record.viewMode as LibraryViewMode)
      : DEFAULT_LIBRARY_VIEW_SETTINGS.viewMode,
    density: LIBRARY_DENSITIES.includes(record.density as LibraryDensity)
      ? (record.density as LibraryDensity)
      : DEFAULT_LIBRARY_VIEW_SETTINGS.density,
  };
}

export function loadLibraryViewSettings(): LibraryViewSettings {
  try {
    const raw = browserStorage()?.getItem(LIBRARY_VIEW_STORAGE_KEY);
    if (raw) return normalizeLibraryViewSettings(JSON.parse(raw));
  } catch {
    // Use defaults if storage is unavailable or contains invalid JSON.
  }
  return { ...DEFAULT_LIBRARY_VIEW_SETTINGS };
}

export function saveLibraryViewSettings(settings: LibraryViewSettings): void {
  try {
    browserStorage()?.setItem(
      LIBRARY_VIEW_STORAGE_KEY,
      JSON.stringify(normalizeLibraryViewSettings(settings)),
    );
  } catch {
    // The view still changes for this session if storage is unavailable.
  }
}

const COLUMN_THRESHOLDS: Record<
  LibraryDensity,
  readonly (readonly [number, number])[]
> = {
  compact: [
    [1240, 8],
    [1040, 7],
    [860, 6],
    [680, 5],
    [500, 4],
    [360, 3],
  ],
  normal: [
    [1140, 6],
    [920, 5],
    [710, 4],
    [500, 3],
  ],
  comfortable: [
    [1240, 5],
    [920, 4],
    [680, 3],
  ],
};

export function columnsForWidth(
  width: number,
  viewMode: LibraryViewMode,
  density: LibraryDensity,
): number {
  if (viewMode === 'list') return 1;
  for (const [threshold, columns] of COLUMN_THRESHOLDS[density]) {
    if (width >= threshold) return columns;
  }
  return 2;
}
