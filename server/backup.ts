import {
  createWriteStream,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
} from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import type { Response } from 'express';
import yauzl from 'yauzl';
import yazl from 'yazl';
import {
  ASSETS_DIR,
  BACKUP_DIR,
  CBZ_DIR,
  COVER_DIR,
  DATA_FILE,
  DOCUMENTS_DIR,
  FILES_DIR,
  PDF_DIR,
} from './paths';
import { isBookFormat, isReflowableFormat } from '../shared/types';

export const MAX_BACKUP_ZIP_BYTES = 4 * 1024 * 1024 * 1024;
const MAX_ARCHIVE_ENTRIES = 10_000;
const MAX_UNCOMPRESSED_BYTES = 8 * 1024 * 1024 * 1024;
const MAX_LIBRARY_JSON_BYTES = 150 * 1024 * 1024;
const MAX_SAFETY_SNAPSHOTS = 5;

function addDirectoryToZip(zip: yazl.ZipFile, directory: string, prefix: string): void {
  if (!existsSync(directory)) return;
  for (const name of readdirSync(directory).sort()) {
    const fullPath = path.join(directory, name);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) addDirectoryToZip(zip, fullPath, `${prefix}/${name}`);
    else if (stat.isFile()) zip.addFile(fullPath, `${prefix}/${name}`);
  }
}

function addBackupEntries(zip: yazl.ZipFile): void {
  if (existsSync(DATA_FILE)) zip.addFile(DATA_FILE, 'library.json');
  addDirectoryToZip(zip, PDF_DIR, 'pdfs');
  addDirectoryToZip(zip, FILES_DIR, 'files');
  addDirectoryToZip(zip, COVER_DIR, 'covers');
  addDirectoryToZip(zip, DOCUMENTS_DIR, 'documents');
  addDirectoryToZip(zip, ASSETS_DIR, 'assets');
  addDirectoryToZip(zip, CBZ_DIR, 'cbz');
}

/** Stream the whole library (index, PDFs and covers) as a ZIP download. */
export function sendBackupZip(res: Response): void {
  const zip = new yazl.ZipFile();
  addBackupEntries(zip);
  const date = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="kitaplik-yedek-${date}.zip"`,
  );
  zip.outputStream.on('error', (error) => {
    console.error('[kitaplik] Yedek akışı oluşturulamadı:', error);
    res.destroy(error);
  });
  zip.outputStream.pipe(res);
  zip.end();
}

function writeBackupZip(outputPath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    let zip: yazl.ZipFile;
    try {
      zip = new yazl.ZipFile();
      addBackupEntries(zip);
    } catch (error) {
      reject(error);
      return;
    }

    const output = createWriteStream(outputPath);
    let settled = false;
    const fail = (error: Error) => {
      if (settled) return;
      settled = true;
      output.destroy();
      reject(error);
    };
    output.on('close', () => {
      if (settled) return;
      settled = true;
      resolve();
    });
    output.on('error', fail);
    zip.outputStream.on('error', fail);
    zip.outputStream.pipe(output);
    zip.end();
  });
}

function pruneSafetySnapshots(): void {
  if (!existsSync(BACKUP_DIR)) return;
  const snapshots = readdirSync(BACKUP_DIR)
    .filter((name) => /^pre-import-.*\.zip$/.test(name))
    .sort()
    .reverse();
  for (const old of snapshots.slice(MAX_SAFETY_SNAPSHOTS)) {
    rmSync(path.join(BACKUP_DIR, old), { force: true });
  }
}

/** Snapshot the current library before an import replaces it. */
export async function createSafetySnapshot(): Promise<string> {
  mkdirSync(BACKUP_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `pre-import-${stamp}.zip`;
  await writeBackupZip(path.join(BACKUP_DIR, filename));
  pruneSafetySnapshots();
  return filename;
}

type BackupEntryClass =
  | { kind: 'library' }
  | { kind: 'file'; prefix: string; segments: string[] }
  | 'directory';

const FILE_PREFIXES = new Set(['pdfs', 'files', 'covers', 'documents']);
const TREE_PREFIXES = new Set(['assets', 'cbz']);

function hasSafeSegments(segments: string[]): boolean {
  return (
    segments.length > 0 &&
    segments.every(
      (segment) =>
        segment.length > 0 &&
        segment !== '.' &&
        segment !== '..' &&
        !segment.includes('\\') &&
        !segment.includes('\0'),
    )
  );
}

function classifyEntry(entryName: string): BackupEntryClass | null {
  if (entryName.endsWith('/')) {
    const segments = entryName.slice(0, -1).split('/');
    if (segments.length === 1 && [...FILE_PREFIXES, ...TREE_PREFIXES].includes(segments[0])) {
      return 'directory';
    }
    if (
      segments.length > 1 &&
      TREE_PREFIXES.has(segments[0]) &&
      hasSafeSegments(segments)
    ) {
      return 'directory';
    }
    return null;
  }
  if (entryName === 'library.json') return { kind: 'library' };
  const segments = entryName.split('/');
  if (!hasSafeSegments(segments)) return null;
  const [prefix, ...rest] = segments;
  if (FILE_PREFIXES.has(prefix) && rest.length === 1) {
    return { kind: 'file', prefix, segments };
  }
  if (TREE_PREFIXES.has(prefix) && rest.length >= 1) {
    return { kind: 'file', prefix, segments };
  }
  return null;
}

/**
 * Extract an uploaded backup into a staging directory. Only the files this
 * app writes itself are accepted; anything else rejects the archive.
 */
export function extractBackupArchive(zipPath: string, stagingDir: string): Promise<void> {
  mkdirSync(path.join(stagingDir, 'pdfs'), { recursive: true });
  mkdirSync(path.join(stagingDir, 'covers'), { recursive: true });

  return new Promise((resolve, reject) => {
    yauzl.open(
      zipPath,
      { lazyEntries: true, autoClose: true },
      (openError, zipfile) => {
        if (openError || !zipfile) {
          reject(new Error('Yedek arşivi açılamadı. Dosya bozuk olabilir.'));
          return;
        }

        let entryCount = 0;
        let totalBytes = 0;
        let libraryCount = 0;
        let settled = false;
        const seenFiles = new Set<string>();

        const fail = (error: Error) => {
          if (settled) return;
          settled = true;
          try {
            zipfile.close();
          } catch {
            // Ignore close failures on a broken archive.
          }
          reject(error);
        };

        zipfile.on('error', () => fail(new Error('Yedek arşivi okunamadı.')));
        zipfile.on('end', () => {
          if (settled) return;
          settled = true;
          if (libraryCount !== 1) {
            reject(new Error('Yedekte kitaplık verisi (library.json) bulunamadı.'));
            return;
          }
          resolve();
        });

        zipfile.on('entry', (entry) => {
          entryCount += 1;
          totalBytes += entry.uncompressedSize;
          if (entryCount > MAX_ARCHIVE_ENTRIES || totalBytes > MAX_UNCOMPRESSED_BYTES) {
            fail(new Error('Yedek arşivi beklenenden büyük.'));
            return;
          }

          const classified = classifyEntry(entry.fileName);
          if (classified === null) {
            fail(new Error('Yedek arşivi beklenmeyen dosyalar içeriyor.'));
            return;
          }
          if (classified === 'directory') {
            mkdirSync(path.join(stagingDir, ...entry.fileName.slice(0, -1).split('/')), {
              recursive: true,
            });
            zipfile.readEntry();
            return;
          }

          const destination =
            classified.kind === 'library'
              ? path.join(stagingDir, 'library.json')
              : path.join(stagingDir, ...classified.segments);

          if (classified.kind === 'library') {
            libraryCount += 1;
            if (libraryCount > 1 || entry.uncompressedSize > MAX_LIBRARY_JSON_BYTES) {
              fail(new Error('Yedekteki kitaplık verisi geçersiz.'));
              return;
            }
          } else if (seenFiles.has(destination)) {
            fail(new Error('Yedek arşivinde aynı dosya birden fazla kez var.'));
            return;
          } else {
            seenFiles.add(destination);
          }

          zipfile.openReadStream(entry, (streamError, stream) => {
            if (streamError || !stream) {
              fail(new Error('Yedekteki bir dosya okunamadı.'));
              return;
            }
            mkdirSync(path.dirname(destination), { recursive: true });
            const output = createWriteStream(destination);
            pipeline(stream, output)
              .then(() => {
                if (!settled) zipfile.readEntry();
              })
              .catch(() => fail(new Error('Yedekteki bir dosya çıkarılamadı.')));
          });
        });

        zipfile.readEntry();
      },
    );
  });
}

/** Validate the extracted backup before it replaces the live library. */
export function validateStagedBackup(stagingDir: string): void {
  const libraryPath = path.join(stagingDir, 'library.json');
  if (!existsSync(libraryPath)) {
    throw new Error('Yedekte kitaplık verisi (library.json) bulunamadı.');
  }
  if (statSync(libraryPath).size > MAX_LIBRARY_JSON_BYTES) {
    throw new Error('Yedekteki kitaplık verisi çok büyük.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(libraryPath, 'utf8'));
  } catch {
    throw new Error('Yedekteki kitaplık verisi okunamadı.');
  }

  if (
    typeof parsed !== 'object' ||
    parsed === null ||
    !Array.isArray((parsed as { books?: unknown }).books)
  ) {
    throw new Error('Yedekteki kitaplık verisi beklenen biçimde değil.');
  }

  const books = (parsed as { books: unknown[] }).books;
  for (const rawBook of books) {
    if (typeof rawBook !== 'object' || rawBook === null) continue;
    const book = rawBook as Record<string, unknown>;
    const format = isBookFormat(book.format)
      ? book.format
      : book.kind === 'pdf'
        ? 'pdf'
        : book.kind === 'written'
          ? 'written'
          : null;
    if (typeof book.pdfFile === 'string' && book.pdfFile.trim()) {
      const name = path.basename(book.pdfFile);
      if (!existsSync(path.join(stagingDir, 'pdfs', name))) {
        throw new Error('Yedekte bir kitabın PDF dosyası eksik.');
      }
    }
    if (typeof book.sourceFile === 'string' && book.sourceFile.trim()) {
      const name = path.basename(book.sourceFile);
      if (!existsSync(path.join(stagingDir, 'files', name))) {
        throw new Error('Yedekte bir kitabın kaynak dosyası eksik.');
      }
    }
    if (typeof book.coverFile === 'string' && book.coverFile.trim()) {
      const name = path.basename(book.coverFile);
      if (!existsSync(path.join(stagingDir, 'covers', name))) {
        throw new Error('Yedekte bir kitabın kapak dosyası eksik.');
      }
    }
    if (format && isReflowableFormat(format)) {
      const id = typeof book.id === 'string' ? book.id : '';
      if (!id || path.basename(id) !== id) {
        throw new Error('Yedekte bir belgenin kimliği geçersiz.');
      }
      if (!existsSync(path.join(stagingDir, 'documents', `${id}.json`))) {
        throw new Error('Yedekte bir kitabın belge içeriği eksik.');
      }
    }
    if (format === 'cbz') {
      const id = typeof book.id === 'string' ? book.id : '';
      const pages = Array.isArray(book.cbzPages) ? book.cbzPages : [];
      if (!id || path.basename(id) !== id || pages.length === 0) {
        throw new Error('Yedekte bir CBZ kitabının sayfaları eksik.');
      }
      for (const page of pages) {
        if (typeof page !== 'string' || path.basename(page) !== page) {
          throw new Error('Yedekte bir CBZ sayfası geçersiz.');
        }
        if (!existsSync(path.join(stagingDir, 'cbz', id, page))) {
          throw new Error('Yedekte bir CBZ sayfası eksik.');
        }
      }
    }
  }
}
