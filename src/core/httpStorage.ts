import type { AppStorage, StorageEntry, StorageStat } from './storage';

interface RawEntry {
  name: string;
  isFile: boolean;
  isDirectory: boolean;
}

interface RawStat {
  isFile: boolean;
  isDirectory: boolean;
  size: number;
  mtime: number | null;
}

function storageUrl(operation: string, path: string): string {
  return `/storage/${operation}?path=${encodeURIComponent(path)}`;
}

function encodeAssetPath(path: string): string {
  return path
    .split('/')
    .filter((segment) => segment.length > 0)
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

async function responseError(response: Response): Promise<Error> {
  let message = '';
  try {
    message = (await response.text()).trim();
  } catch {
    // Ignore an unreadable error body.
  }
  return new Error(message || `Storage request failed (${response.status}).`);
}

async function request(
  operation: string,
  path: string,
  init?: RequestInit,
): Promise<Response> {
  return fetch(storageUrl(operation, path), {
    credentials: 'same-origin',
    ...init,
  });
}

async function expectOk(response: Response): Promise<void> {
  if (!response.ok) throw await responseError(response);
}

/**
 * Browser-side AppStorage backed by the Linux launcher's localhost bridge.
 * The bridge keeps data in the same app-data `data/` layout as the Tauri build.
 */
export class HttpStorage implements AppStorage {
  async exists(path: string): Promise<boolean> {
    const response = await request('exists', path);
    if (!response.ok) return false;
    const data = (await response.json()) as { exists?: unknown };
    return data.exists === true;
  }

  async readText(path: string): Promise<string | null> {
    const response = await request('readText', path);
    if (response.status === 404) return null;
    await expectOk(response);
    return response.text();
  }

  async writeText(path: string, text: string): Promise<void> {
    const response = await request('writeText', path, {
      method: 'PUT',
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      body: text,
    });
    await expectOk(response);
  }

  async readBytes(path: string): Promise<Uint8Array | null> {
    const response = await request('readBytes', path);
    if (response.status === 404) return null;
    await expectOk(response);
    return new Uint8Array(await response.arrayBuffer());
  }

  async writeBytes(path: string, bytes: Uint8Array): Promise<void> {
    const response = await request('writeBytes', path, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: bytes.slice().buffer,
    });
    await expectOk(response);
  }

  async mkdir(path: string): Promise<void> {
    const response = await request('mkdir', '', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path }),
    });
    await expectOk(response);
  }

  async remove(path: string): Promise<void> {
    const response = await request('remove', '', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path }),
    });
    if (response.status !== 404) await expectOk(response);
  }

  async readDir(path: string): Promise<StorageEntry[]> {
    const response = await request('readDir', path);
    if (response.status === 404) return [];
    await expectOk(response);
    const entries = (await response.json()) as RawEntry[];
    if (!Array.isArray(entries)) return [];
    return entries.map((entry) => ({
      name: String(entry.name),
      isFile: entry.isFile === true,
      isDirectory: entry.isDirectory === true,
    }));
  }

  async rename(from: string, to: string): Promise<void> {
    const response = await request('rename', '', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to }),
    });
    await expectOk(response);
  }

  async copyFile(from: string, to: string): Promise<void> {
    const response = await request('copy', '', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to }),
    });
    await expectOk(response);
  }

  async stat(path: string): Promise<StorageStat | null> {
    const response = await request('stat', path);
    if (response.status === 404) return null;
    await expectOk(response);
    const data = (await response.json()) as RawStat;
    return {
      isFile: data.isFile === true,
      isDirectory: data.isDirectory === true,
      size: typeof data.size === 'number' ? data.size : 0,
      mtime: typeof data.mtime === 'number' ? new Date(data.mtime) : null,
    };
  }

  async absolutePath(path: string): Promise<string> {
    return `/files/${encodeAssetPath(path)}`;
  }
}

export function httpAssetUrl(path: string): string {
  return `/files/${encodeAssetPath(path)}`;
}
