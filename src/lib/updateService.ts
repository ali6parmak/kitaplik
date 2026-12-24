import { isLinuxTauriRuntime, isTauriRuntime } from './runtime';

export interface LocalUpdateStatus {
  currentVersion: string;
  latestVersion: string | null;
  available: boolean;
  downloading: boolean;
  ready: boolean;
  error: string | null;
  releaseUrl: string | null;
}

export interface PreparedTauriUpdate {
  version: string;
  installAndRestart: () => Promise<void>;
  discard: () => Promise<void>;
}

export async function fetchLocalUpdateStatus(): Promise<LocalUpdateStatus | null> {
  try {
    const response = await fetch('/update/status', {
      credentials: 'same-origin',
      cache: 'no-store',
    });
    if (!response.ok) return null;
    const data = (await response.json()) as Partial<LocalUpdateStatus>;
    return {
      currentVersion: String(data.currentVersion ?? ''),
      latestVersion:
        typeof data.latestVersion === 'string' ? data.latestVersion : null,
      available: data.available === true,
      downloading: data.downloading === true,
      ready: data.ready === true,
      error: typeof data.error === 'string' ? data.error : null,
      releaseUrl: typeof data.releaseUrl === 'string' ? data.releaseUrl : null,
    };
  } catch {
    return null;
  }
}

/** The Tauri updater is used for Windows and macOS only. On Linux the
 * Chromium launcher has its own GitHub Releases-based AppImage updater. */
export function shouldUseTauriUpdater(): boolean {
  if (import.meta.env.DEV) return false;
  if (!isTauriRuntime() || isLinuxTauriRuntime()) return false;
  const userAgent =
    typeof navigator === 'undefined' ? '' : navigator.userAgent;
  return !/Android|iPhone|iPad|iPod/i.test(userAgent);
}

/** Check for a Windows/macOS update, download it, and keep it ready to install
 * when the user chooses to restart. */
export async function prepareTauriUpdate(
  onDownloading?: (version: string) => void,
): Promise<PreparedTauriUpdate | null> {
  const [{ check }, { relaunch }] = await Promise.all([
    import('@tauri-apps/plugin-updater'),
    import('@tauri-apps/plugin-process'),
  ]);
  const update = await check();
  if (!update) return null;

  onDownloading?.(update.version);
  await update.download();

  let closed = false;
  const isWindows =
    typeof navigator !== 'undefined' && /Windows/i.test(navigator.userAgent);
  return {
    version: update.version,
    async installAndRestart() {
      await update.install();
      if (!closed) {
        closed = true;
        try {
          await update.close();
        } catch {
          // The resource may already be gone after installation.
        }
      }
      // On Windows Tauri launches the installer and exits the app, and the
      // installer restarts it. On macOS we have to relaunch explicitly.
      if (isWindows) return;
      await relaunch();
    },
    async discard() {
      if (closed) return;
      closed = true;
      try {
        await update.close();
      } catch {
        // Nothing to release.
      }
    },
  };
}
