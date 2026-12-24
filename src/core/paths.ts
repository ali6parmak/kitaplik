export const DATA_ROOT = 'data';
export const PDF_DIR = `${DATA_ROOT}/pdfs`;
export const FILES_DIR = `${DATA_ROOT}/files`;
export const DOCUMENTS_DIR = `${DATA_ROOT}/documents`;
export const ASSETS_DIR = `${DATA_ROOT}/assets`;
export const CBZ_DIR = `${DATA_ROOT}/cbz`;
export const COVER_DIR = `${DATA_ROOT}/covers`;
export const BACKUP_DIR = `${DATA_ROOT}/backups`;
export const LIBRARY_FILE = `${DATA_ROOT}/library.json`;

export const DATA_DIRECTORIES = [
  PDF_DIR,
  FILES_DIR,
  DOCUMENTS_DIR,
  ASSETS_DIR,
  CBZ_DIR,
  COVER_DIR,
  BACKUP_DIR,
];

export function storageDirname(path: string): string {
  const normalized = path.replace(/\\/g, '/').replace(/\/+$/g, '');
  const slash = normalized.lastIndexOf('/');
  return slash === -1 ? '' : normalized.slice(0, slash);
}

export function storageBasename(path: string): string {
  const normalized = path.replace(/\\/g, '/').replace(/\/+$/g, '');
  const slash = normalized.lastIndexOf('/');
  return slash === -1 ? normalized : normalized.slice(slash + 1);
}

export function storageJoin(...parts: string[]): string {
  return parts
    .flatMap((part) => part.replace(/\\/g, '/').split('/'))
    .filter((part) => part.length > 0 && part !== '.')
    .join('/');
}

export function storageExtension(name: string): string {
  const base = storageBasename(name);
  const dot = base.lastIndexOf('.');
  return dot <= 0 ? '' : base.slice(dot).toLocaleLowerCase('en-US');
}

export function storageStem(name: string): string {
  const base = storageBasename(name);
  const dot = base.lastIndexOf('.');
  return dot <= 0 ? base : base.slice(0, dot);
}
