const ACTIVE_LIBRARY_KEY = 'kitaplik.activeLibrary';

export function libraryHref(libraryId: string | null | undefined): string {
  if (!libraryId) return '/';
  return `/?library=${encodeURIComponent(libraryId)}`;
}

export function writeHref(libraryId: string | null | undefined): string {
  if (!libraryId) return '/write';
  return `/write?library=${encodeURIComponent(libraryId)}`;
}

export function rememberActiveLibrary(libraryId: string): void {
  try {
    window.localStorage.setItem(ACTIVE_LIBRARY_KEY, libraryId);
  } catch {
    // Storage can be unavailable in private windows; the URL still works.
  }
}

export function loadRememberedActiveLibrary(): string | null {
  try {
    return window.localStorage.getItem(ACTIVE_LIBRARY_KEY);
  } catch {
    return null;
  }
}
