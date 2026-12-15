const WRITER_ANIMATIONS_KEY = 'kitaplik.writerAnimations';

export function loadWriterAnimations(): boolean {
  try {
    const stored = window.localStorage.getItem(WRITER_ANIMATIONS_KEY);
    if (stored === '1') return true;
    if (stored === '0') return false;
  } catch {
    // Storage can be unavailable; fall through to the system preference.
  }
  return !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

export function saveWriterAnimations(enabled: boolean): void {
  try {
    window.localStorage.setItem(WRITER_ANIMATIONS_KEY, enabled ? '1' : '0');
  } catch {
    // Not being able to remember the preference is harmless.
  }
}
