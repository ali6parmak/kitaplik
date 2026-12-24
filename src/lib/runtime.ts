export function isTauriRuntime(): boolean {
  return (
    typeof window !== 'undefined' &&
    '__TAURI_INTERNALS__' in window
  );
}

export function isLinuxTauriRuntime(): boolean {
  return (
    isTauriRuntime() &&
    typeof navigator !== 'undefined' &&
    /Linux/i.test(navigator.userAgent) &&
    !/Android/i.test(navigator.userAgent)
  );
}
