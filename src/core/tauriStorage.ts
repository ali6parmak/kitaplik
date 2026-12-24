import { convertFileSrc } from '@tauri-apps/api/core';
import { appDataDir } from '@tauri-apps/api/path';
import {
  BaseDirectory,
  copyFile,
  exists,
  mkdir,
  readDir,
  readFile,
  readTextFile,
  remove,
  rename,
  stat,
  writeFile,
  writeTextFile,
} from '@tauri-apps/plugin-fs';
import type { AppStorage, StorageEntry, StorageStat } from './storage';
import { DATA_DIRECTORIES, storageDirname } from './paths';

const options = { baseDir: BaseDirectory.AppData };

async function ensureParent(path: string): Promise<void> {
  const parent = storageDirname(path);
  if (!parent) return;
  await mkdir(parent, { ...options, recursive: true }).catch(() => undefined);
}

export class TauriStorage implements AppStorage {
  private absoluteBase: string | null = null;

  async exists(path: string): Promise<boolean> {
    try {
      return await exists(path, options);
    } catch {
      return false;
    }
  }

  async readText(path: string): Promise<string | null> {
    if (!(await this.exists(path))) return null;
    try {
      return await readTextFile(path, options);
    } catch {
      return null;
    }
  }

  async writeText(path: string, text: string): Promise<void> {
    await ensureParent(path);
    await writeTextFile(path, text, options);
  }

  async readBytes(path: string): Promise<Uint8Array | null> {
    if (!(await this.exists(path))) return null;
    try {
      return await readFile(path, options);
    } catch {
      return null;
    }
  }

  async writeBytes(path: string, bytes: Uint8Array): Promise<void> {
    await ensureParent(path);
    await writeFile(path, bytes, options);
  }

  async mkdir(path: string): Promise<void> {
    await mkdir(path, { ...options, recursive: true });
  }

  async remove(path: string): Promise<void> {
    if (!(await this.exists(path))) return;
    await remove(path, { ...options, recursive: true });
  }

  async readDir(path: string): Promise<StorageEntry[]> {
    if (!(await this.exists(path))) return [];
    try {
      const entries = await readDir(path, options);
      return entries.map((entry) => ({
        name: entry.name,
        isFile: entry.isFile,
        isDirectory: entry.isDirectory,
      }));
    } catch {
      return [];
    }
  }

  async rename(from: string, to: string): Promise<void> {
    await ensureParent(to);
    await rename(from, to, {
      oldPathBaseDir: BaseDirectory.AppData,
      newPathBaseDir: BaseDirectory.AppData,
    });
  }

  async copyFile(from: string, to: string): Promise<void> {
    await ensureParent(to);
    await copyFile(from, to, {
      fromPathBaseDir: BaseDirectory.AppData,
      toPathBaseDir: BaseDirectory.AppData,
    });
  }

  async stat(path: string): Promise<StorageStat | null> {
    if (!(await this.exists(path))) return null;
    try {
      const info = await stat(path, options);
      return {
        isFile: info.isFile,
        isDirectory: info.isDirectory,
        size: info.size,
        mtime: info.mtime ?? null,
      };
    } catch {
      return null;
    }
  }

  async absolutePath(path: string): Promise<string> {
    if (!this.absoluteBase) {
      this.absoluteBase = (await appDataDir()).replace(/[\\/]+$/, '');
    }
    return `${this.absoluteBase}/${path.replace(/^\/+/, '')}`;
  }
}

export async function prepareTauriStorage(): Promise<{
  storage: TauriStorage;
  assetUrl: (path: string) => string;
}> {
  const storage = new TauriStorage();
  for (const directory of DATA_DIRECTORIES) {
    await storage.mkdir(directory).catch(() => undefined);
  }
  const base = (await appDataDir()).replace(/[\\/]+$/, '');
  return {
    storage,
    assetUrl: (path: string) =>
      convertFileSrc(`${base}/${path.replace(/^\/+/, '')}`),
  };
}
