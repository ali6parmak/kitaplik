import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT_DIR = path.resolve(fileURLToPath(new URL('../', import.meta.url)));

const customDataDir = process.env.KITAPLIK_DATA_DIR?.trim();
export const DATA_DIR = customDataDir ? path.resolve(customDataDir) : path.join(ROOT_DIR, 'data');
export const PDF_DIR = path.join(DATA_DIR, 'pdfs');
export const FILES_DIR = path.join(DATA_DIR, 'files');
export const DOCUMENTS_DIR = path.join(DATA_DIR, 'documents');
export const ASSETS_DIR = path.join(DATA_DIR, 'assets');
export const CBZ_DIR = path.join(DATA_DIR, 'cbz');
export const UPLOAD_DIR = path.join(DATA_DIR, '.uploads');
export const COVER_DIR = path.join(DATA_DIR, 'covers');
export const BACKUP_DIR = path.join(DATA_DIR, 'backups');
export const DATA_FILE = path.join(DATA_DIR, 'library.json');
export const DIST_DIR = path.join(ROOT_DIR, 'dist');

export function ensureDataDirs(): void {
  mkdirSync(PDF_DIR, { recursive: true });
  mkdirSync(FILES_DIR, { recursive: true });
  mkdirSync(DOCUMENTS_DIR, { recursive: true });
  mkdirSync(ASSETS_DIR, { recursive: true });
  mkdirSync(CBZ_DIR, { recursive: true });
  mkdirSync(UPLOAD_DIR, { recursive: true });
  mkdirSync(COVER_DIR, { recursive: true });
  mkdirSync(BACKUP_DIR, { recursive: true });
}
