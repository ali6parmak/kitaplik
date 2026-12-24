import { unzipSync, zipSync } from 'fflate';
import { isBookFormat, isReflowableFormat } from '../../shared/types';
import {
  ASSETS_DIR,
  BACKUP_DIR,
  CBZ_DIR,
  COVER_DIR,
  DOCUMENTS_DIR,
  FILES_DIR,
  LIBRARY_FILE,
  PDF_DIR,
  storageBasename,
  storageJoin,
} from './paths';
import type { AppStorage } from './storage';

const MAX_SAFETY_SNAPSHOTS = 5;

const BACKUP_DIRECTORIES: [string, string][] = [
  [PDF_DIR, 'pdfs'],
  [FILES_DIR, 'files'],
  [COVER_DIR, 'covers'],
  [DOCUMENTS_DIR, 'documents'],
  [ASSETS_DIR, 'assets'],
  [CBZ_DIR, 'cbz'],
];

async function addDirectoryToZip(
  storage: AppStorage,
  directory: string,
  prefix: string,
  entries: Record<string, Uint8Array>,
): Promise<void> {
  const listing = await storage.readDir(directory);
  for (const entry of [...listing].sort((a, b) => a.name.localeCompare(b.name))) {
    const fullPath = storageJoin(directory, entry.name);
    if (entry.isDirectory) {
      await addDirectoryToZip(storage, fullPath, `${prefix}/${entry.name}`, entries);
    } else if (entry.isFile) {
      const bytes = await storage.readBytes(fullPath);
      if (bytes) entries[`${prefix}/${entry.name}`] = bytes;
    }
  }
}

async function addBackupEntries(
  storage: AppStorage,
  entries: Record<string, Uint8Array>,
): Promise<void> {
  const library = await storage.readBytes(LIBRARY_FILE);
  if (library) entries['library.json'] = library;
  for (const [directory, prefix] of BACKUP_DIRECTORIES) {
    await addDirectoryToZip(storage, directory, prefix, entries);
  }
}

/** Build the same ZIP layout as the previous server-side backup download. */
export async function createBackupZip(storage: AppStorage): Promise<Uint8Array> {
  const entries: Record<string, Uint8Array> = {};
  await addBackupEntries(storage, entries);
  return zipSync(entries);
}

async function writeBackupZip(
  storage: AppStorage,
  outputPath: string,
): Promise<void> {
  await storage.writeBytes(outputPath, await createBackupZip(storage));
}

async function pruneSafetySnapshots(storage: AppStorage): Promise<void> {
  const listing = await storage.readDir(BACKUP_DIR);
  const snapshots = listing
    .filter((entry) => entry.isFile && /^pre-import-.*\.zip$/.test(entry.name))
    .map((entry) => entry.name)
    .sort()
    .reverse();
  for (const old of snapshots.slice(MAX_SAFETY_SNAPSHOTS)) {
    await storage.remove(storageJoin(BACKUP_DIR, old)).catch(() => undefined);
  }
}

/** Snapshot the current library before an import replaces it. */
export async function createSafetySnapshot(
  storage: AppStorage,
  backupDir = BACKUP_DIR,
): Promise<string> {
  await storage.mkdir(backupDir);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `pre-import-${stamp}.zip`;
  await writeBackupZip(storage, storageJoin(backupDir, filename));
  await pruneSafetySnapshots(storage);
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
    if (
      segments.length === 1 &&
      [...FILE_PREFIXES, ...TREE_PREFIXES].includes(segments[0])
    ) {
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
 * Extract an uploaded backup into a staging directory. Only the files this app
 * writes itself are accepted; anything else rejects the archive.
 */
export async function extractBackupArchive(
  storage: AppStorage,
  bytes: Uint8Array,
  stagingDir: string,
): Promise<void> {
  await storage.mkdir(storageJoin(stagingDir, 'pdfs'));
  await storage.mkdir(storageJoin(stagingDir, 'covers'));

  let invalidEntry = false;
  let libraryCount = 0;
  let duplicateLibrary = false;
  let duplicateFile = false;
  const seenFiles = new Set<string>();

  let unzipped: Record<string, Uint8Array>;
  try {
    unzipped = unzipSync(bytes, {
      filter: (file) => {
        const classified = classifyEntry(file.name);
        if (classified === null) {
          invalidEntry = true;
          return false;
        }
        if (classified === 'directory') return false;
        if (classified.kind === 'library') {
          libraryCount += 1;
          if (libraryCount > 1) duplicateLibrary = true;
          return libraryCount === 1;
        }
        const destination = classified.segments.join('/');
        if (seenFiles.has(destination)) {
          duplicateFile = true;
          return false;
        }
        seenFiles.add(destination);
        return true;
      },
    });
  } catch {
    throw new Error('Yedek arşivi açılamadı. Dosya bozuk olabilir.');
  }

  if (invalidEntry) {
    throw new Error('Yedek arşivi beklenmeyen dosyalar içeriyor.');
  }
  if (duplicateFile) {
    throw new Error('Yedek arşivinde aynı dosya birden fazla kez var.');
  }
  if (duplicateLibrary) {
    throw new Error('Yedekteki kitaplık verisi geçersiz.');
  }
  if (libraryCount !== 1) {
    throw new Error('Yedekte kitaplık verisi (library.json) bulunamadı.');
  }

  for (const [archiveName, data] of Object.entries(unzipped)) {
    await storage.writeBytes(storageJoin(stagingDir, archiveName), data);
  }
}

/** Validate the extracted backup before it replaces the live library. */
export async function validateStagedBackup(
  storage: AppStorage,
  stagingDir: string,
): Promise<void> {
  const libraryPath = storageJoin(stagingDir, 'library.json');
  const raw = await storage.readText(libraryPath);
  if (raw === null) {
    if (!(await storage.exists(libraryPath))) {
      throw new Error('Yedekte kitaplık verisi (library.json) bulunamadı.');
    }
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw ?? '');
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
      const name = storageBasename(book.pdfFile);
      if (!(await storage.exists(storageJoin(stagingDir, 'pdfs', name)))) {
        throw new Error('Yedekte bir kitabın PDF dosyası eksik.');
      }
    }
    if (typeof book.sourceFile === 'string' && book.sourceFile.trim()) {
      const name = storageBasename(book.sourceFile);
      if (!(await storage.exists(storageJoin(stagingDir, 'files', name)))) {
        throw new Error('Yedekte bir kitabın kaynak dosyası eksik.');
      }
    }
    if (typeof book.coverFile === 'string' && book.coverFile.trim()) {
      const name = storageBasename(book.coverFile);
      if (!(await storage.exists(storageJoin(stagingDir, 'covers', name)))) {
        throw new Error('Yedekte bir kitabın kapak dosyası eksik.');
      }
    }
    const safeId = (value: unknown): value is string =>
      typeof value === 'string' &&
      value.length > 0 &&
      value !== '.' &&
      value !== '..' &&
      !value.includes('/') &&
      !value.includes('\\') &&
      storageBasename(value) === value;
    if (format && isReflowableFormat(format)) {
      const id = typeof book.id === 'string' ? book.id : '';
      if (!safeId(id)) {
        throw new Error('Yedekte bir belgenin kimliği geçersiz.');
      }
      if (
        !(await storage.exists(
          storageJoin(stagingDir, 'documents', `${id}.json`),
        ))
      ) {
        throw new Error('Yedekte bir kitabın belge içeriği eksik.');
      }
    }
    if (format === 'cbz') {
      const id = typeof book.id === 'string' ? book.id : '';
      const pages = Array.isArray(book.cbzPages) ? book.cbzPages : [];
      if (!safeId(id) || pages.length === 0) {
        throw new Error('Yedekte bir CBZ kitabının sayfaları eksik.');
      }
      for (const page of pages) {
        if (!safeId(page)) {
          throw new Error('Yedekte bir CBZ sayfası geçersiz.');
        }
        if (
          !(await storage.exists(
            storageJoin(stagingDir, 'cbz', id, page),
          ))
        ) {
          throw new Error('Yedekte bir CBZ sayfası eksik.');
        }
      }
    }
  }
}
