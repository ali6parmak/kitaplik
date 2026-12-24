export interface LocalHttpRuntimeConfig {
  mode: 'http';
}

declare global {
  interface Window {
    __KITAPLIK_LOCAL__?: LocalHttpRuntimeConfig;
  }
}

export function isTauriRuntime(): boolean {
  return (
    typeof window !== 'undefined' &&
    '__TAURI_INTERNALS__' in window
  );
}

/** True when the UI is served by the small Linux launcher and talks to its
 * local storage/asset bridge instead of the Tauri IPC layer. */
export function isHttpLocalRuntime(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.__KITAPLIK_LOCAL__?.mode === 'http'
  );
}

export function isLocalAppRuntime(): boolean {
  return isTauriRuntime() || isHttpLocalRuntime();
}

export function isLinuxTauriRuntime(): boolean {
  return (
    isTauriRuntime() &&
    typeof navigator !== 'undefined' &&
    /Linux/i.test(navigator.userAgent) &&
    !/Android/i.test(navigator.userAgent)
  );
}
