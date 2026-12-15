import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT_DIR = path.resolve(fileURLToPath(new URL('../', import.meta.url)));

const customDataDir = process.env.KITAPLIK_DATA_DIR?.trim();
export const DATA_DIR = customDataDir ? path.resolve(customDataDir) : path.join(ROOT_DIR, 'data');
export const PDF_DIR = path.join(DATA_DIR, 'pdfs');
export const COVER_DIR = path.join(DATA_DIR, 'covers');
export const DATA_FILE = path.join(DATA_DIR, 'library.json');
export const DIST_DIR = path.join(ROOT_DIR, 'dist');

export function ensureDataDirs(): void {
  mkdirSync(PDF_DIR, { recursive: true });
  mkdirSync(COVER_DIR, { recursive: true });
}
