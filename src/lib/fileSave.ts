import { t } from './i18n';
import { isTauriRuntime } from './runtime';

export interface SaveFileResult {
  name: string;
  mode: 'saved' | 'downloaded';
}

interface SavePickerWritable {
  write(data: Blob): Promise<void>;
  close(): Promise<void>;
}

interface SavePickerHandle {
  name: string;
  createWritable(): Promise<SavePickerWritable>;
}

type SavePicker = (options: {
  suggestedName?: string;
  types?: { description?: string; accept: Record<string, string[]> }[];
}) => Promise<SavePickerHandle>;

function getSavePicker(): SavePicker | undefined {
  if (typeof window === 'undefined') return undefined;
  const host = window as unknown as { showSaveFilePicker?: SavePicker };
  return typeof host.showSaveFilePicker === 'function'
    ? host.showSaveFilePicker.bind(host)
    : undefined;
}

function isAbortError(error: unknown): boolean {
  return (error as { name?: string } | null)?.name === 'AbortError';
}

function isSecurityError(error: unknown): boolean {
  return (error as { name?: string } | null)?.name === 'SecurityError';
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    const chunk = bytes.subarray(offset, offset + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function downloadInBrowser(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

function dialogFilters(
  description: string | undefined,
  accept?: Record<string, string[]>,
): { name: string; extensions: string[] }[] | undefined {
  if (!accept) return undefined;
  const extensions = Object.values(accept)
    .flat()
    .map((extension) => extension.replace(/^\./, ''))
    .filter(Boolean);
  return extensions.length > 0
    ? [{ name: description ?? t("Dosya"), extensions }]
    : undefined;
}

export async function saveFile(
  blob: Blob,
  filename: string,
  options?: {
    usePicker?: boolean;
    description?: string;
    accept?: Record<string, string[]>;
  },
): Promise<SaveFileResult | null> {
  if (isTauriRuntime()) {
    const [{ save }, { invoke }] = await Promise.all([
      import('@tauri-apps/plugin-dialog'),
      import('@tauri-apps/api/core'),
    ]);
    let path: string | null;
    try {
      path = await save({
        defaultPath: filename,
        filters: dialogFilters(options?.description, options?.accept),
      });
    } catch {
      throw new Error(t("Dosya kaydedilemedi."));
    }
    if (!path) return null;
    const bytes = new Uint8Array(await blob.arrayBuffer());
    try {
      await invoke('write_user_file', {
        path,
        base64Data: toBase64(bytes),
      });
    } catch {
      throw new Error(t("Dosya kaydedilemedi."));
    }
    const name = path.split(/[\\/]/).pop() || filename;
    return { name, mode: 'saved' };
  }

  if (options?.usePicker) {
    const picker = getSavePicker();
    if (picker) {
      let handle: SavePickerHandle | undefined;
      try {
        handle = await picker({
          suggestedName: filename,
          types: options.accept
            ? [
                {
                  description: options.description,
                  accept: options.accept,
                },
              ]
            : undefined,
        });
      } catch (pickerError) {
        if (isAbortError(pickerError)) return null;
        if (!isSecurityError(pickerError)) throw pickerError;
      }
      if (handle) {
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
        return { name: handle.name, mode: 'saved' };
      }
    }
  }

  downloadInBrowser(blob, filename);
  return { name: filename, mode: 'downloaded' };
}
