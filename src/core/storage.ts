export interface StorageEntry {
  name: string;
  isFile: boolean;
  isDirectory: boolean;
}

export interface StorageStat {
  isFile: boolean;
  isDirectory: boolean;
  size: number;
  mtime: Date | null;
}

/**
 * All paths are relative to the app data directory. The data root itself is
 * the `data/` prefix, so the on-disk layout remains compatible with the
 * existing web/server version of Kitaplık.
 */
export interface AppStorage {
  exists(path: string): Promise<boolean>;
  readText(path: string): Promise<string | null>;
  writeText(path: string, text: string): Promise<void>;
  readBytes(path: string): Promise<Uint8Array | null>;
  writeBytes(path: string, bytes: Uint8Array): Promise<void>;
  mkdir(path: string): Promise<void>;
  remove(path: string): Promise<void>;
  readDir(path: string): Promise<StorageEntry[]>;
  rename(from: string, to: string): Promise<void>;
  copyFile(from: string, to: string): Promise<void>;
  stat(path: string): Promise<StorageStat | null>;
  absolutePath(path: string): Promise<string>;
}
