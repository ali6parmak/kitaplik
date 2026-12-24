import type { AppStorage, StorageEntry, StorageStat } from '../../src/core/storage';
import { storageDirname, storageJoin } from '../../src/core/paths';

function parentDirs(path: string): string[] {
  const result: string[] = [];
  let current = storageDirname(path);
  while (current) {
    result.push(current);
    current = storageDirname(current);
  }
  return result;
}

export class MemoryStorage implements AppStorage {
  readonly files = new Map<string, Uint8Array>();
  readonly directories = new Set<string>();
  private readonly encoder = new TextEncoder();
  private readonly decoder = new TextDecoder();

  constructor(initialFiles: Record<string, string | Uint8Array> = {}) {
    for (const [path, value] of Object.entries(initialFiles)) {
      this.files.set(
        path,
        typeof value === 'string' ? this.encoder.encode(value) : value,
      );
      for (const directory of parentDirs(path)) this.directories.add(directory);
    }
  }

  async exists(path: string): Promise<boolean> {
    return this.files.has(path) || this.directories.has(path);
  }

  async readText(path: string): Promise<string | null> {
    const value = this.files.get(path);
    return value ? this.decoder.decode(value) : null;
  }

  async writeText(path: string, text: string): Promise<void> {
    await this.writeBytes(path, this.encoder.encode(text));
  }

  async readBytes(path: string): Promise<Uint8Array | null> {
    return this.files.get(path)?.slice() ?? null;
  }

  async writeBytes(path: string, bytes: Uint8Array): Promise<void> {
    for (const directory of parentDirs(path)) this.directories.add(directory);
    this.files.set(path, bytes.slice());
  }

  async mkdir(path: string): Promise<void> {
    this.directories.add(path);
    for (const directory of parentDirs(path)) this.directories.add(directory);
  }

  async remove(path: string): Promise<void> {
    this.files.delete(path);
    this.directories.delete(path);
    for (const file of [...this.files.keys()]) {
      if (file.startsWith(`${path}/`)) this.files.delete(file);
    }
    for (const dir of [...this.directories]) {
      if (dir.startsWith(`${path}/`)) this.directories.delete(dir);
    }
  }

  async readDir(path: string): Promise<StorageEntry[]> {
    if (!this.directories.has(path)) return [];
    const prefix = path ? `${path}/` : '';
    const entries = new Map<string, StorageEntry>();
    for (const file of this.files.keys()) {
      if (!file.startsWith(prefix)) continue;
      const rest = file.slice(prefix.length);
      if (!rest || rest.includes('/')) continue;
      entries.set(rest, { name: rest, isFile: true, isDirectory: false });
    }
    for (const dir of this.directories) {
      if (!dir.startsWith(prefix) || dir === path) continue;
      const rest = dir.slice(prefix.length);
      if (!rest || rest.includes('/')) continue;
      entries.set(rest, { name: rest, isFile: false, isDirectory: true });
    }
    return [...entries.values()];
  }

  async rename(from: string, to: string): Promise<void> {
    const value = this.files.get(from);
    if (value) {
      await this.writeBytes(to, value);
      this.files.delete(from);
      return;
    }
    if (!this.directories.has(from)) throw new Error(`missing path: ${from}`);
    const prefix = `${from}/`;
    const movedFiles = [...this.files.entries()].filter(([file]) =>
      file.startsWith(prefix),
    );
    const movedDirs = [...this.directories].filter(
      (directory) => directory === from || directory.startsWith(prefix),
    );
    await this.mkdir(to);
    for (const directory of movedDirs) {
      await this.mkdir(`${to}${directory.slice(from.length)}`);
    }
    for (const [file, bytes] of movedFiles) {
      const destination = `${to}${file.slice(from.length)}`;
      for (const directory of parentDirs(destination)) {
        this.directories.add(directory);
      }
      this.files.set(destination, bytes);
      this.files.delete(file);
    }
    for (const directory of movedDirs) this.directories.delete(directory);
  }

  async copyFile(from: string, to: string): Promise<void> {
    const value = this.files.get(from);
    if (!value) throw new Error(`missing file: ${from}`);
    await this.writeBytes(to, value);
  }

  async stat(path: string): Promise<StorageStat | null> {
    const bytes = this.files.get(path);
    if (bytes) {
      return { isFile: true, isDirectory: false, size: bytes.length, mtime: null };
    }
    if (this.directories.has(path)) {
      return { isFile: false, isDirectory: true, size: 0, mtime: null };
    }
    return null;
  }

  async absolutePath(path: string): Promise<string> {
    return `memory:///${storageJoin(path)}`;
  }
}

export function createMemoryStorage(
  initialFiles: Record<string, string | Uint8Array> = {},
): MemoryStorage {
  return new MemoryStorage(initialFiles);
}
