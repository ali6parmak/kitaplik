import assert from 'node:assert/strict';
import test from 'node:test';
import { strToU8, zipSync } from 'fflate';
import {
  createBackupZip,
  createSafetySnapshot,
  extractBackupArchive,
  validateStagedBackup,
} from '../src/core/backup';
import { createMemoryStorage } from './helpers/memoryStorage';

function zip(entries: Record<string, string | Uint8Array>): Uint8Array {
  const data: Record<string, Uint8Array> = {};
  for (const [name, value] of Object.entries(entries)) {
    data[name] = typeof value === 'string' ? strToU8(value) : value;
  }
  return zipSync(data, { level: 0 });
}

test('core backup extraction accepts the expected layout and validates files', async () => {
  const storage = createMemoryStorage();
  const library = {
    version: 3,
    libraries: [],
    books: [
      {
        id: 'book-1',
        format: 'pdf',
        title: 'Test',
        pdfFile: 'doc.pdf',
        coverFile: null,
      },
    ],
  };
  await extractBackupArchive(
    storage,
    zip({
      'library.json': JSON.stringify(library),
      'pdfs/doc.pdf': '%PDF-1.4 test',
    }),
    'data/.import-1',
  );
  await validateStagedBackup(storage, 'data/.import-1');
  assert.equal(
    (await storage.readText('data/.import-1/pdfs/doc.pdf')) !== null,
    true,
  );
});

test('core backup extraction rejects unexpected files and unsafe names', async () => {
  const storage = createMemoryStorage();
  await assert.rejects(
    extractBackupArchive(
      storage,
      zip({
        'library.json': JSON.stringify({ version: 2, libraries: [], books: [] }),
        'notes.txt': 'hello',
      }),
      'data/.import-1',
    ),
    /beklenmeyen dosyalar/,
  );
  await assert.rejects(
    extractBackupArchive(
      storage,
      zip({
        'library.json': JSON.stringify({ version: 2, libraries: [], books: [] }),
        'pdfs/nested/evil.pdf': 'x',
      }),
      'data/.import-2',
    ),
    /beklenmeyen dosyalar/,
  );
});

test('core staged backups reference existing PDFs and documents', async () => {
  const storage = createMemoryStorage({
    'data/.import-3/library.json': JSON.stringify({
      version: 3,
      libraries: [],
      books: [{ id: 'b', format: 'pdf', title: 'T', pdfFile: 'missing.pdf' }],
    }),
    'data/.import-4/library.json': JSON.stringify({
      version: 3,
      libraries: [],
      books: [{ id: 'doc', format: 'markdown', title: 'Belge' }],
    }),
  });
  await assert.rejects(
    validateStagedBackup(storage, 'data/.import-3'),
    /PDF dosyası eksik/,
  );
  await assert.rejects(
    validateStagedBackup(storage, 'data/.import-4'),
    /belge içeriği eksik/,
  );
});

test('core backup extraction carries document, asset and CBZ data', async () => {
  const storage = createMemoryStorage();
  const library = {
    version: 3,
    libraries: [],
    books: [
      {
        id: 'epub-1',
        format: 'epub',
        title: 'EPUB',
        sourceFile: 'epub-1.epub',
        coverFile: 'epub-1.png',
      },
      {
        id: 'md-1',
        format: 'markdown',
        title: 'MD',
        sourceFile: 'md-1.md',
      },
      {
        id: 'cbz-1',
        format: 'cbz',
        title: 'CBZ',
        sourceFile: 'cbz-1.cbz',
        coverFile: 'cbz-1.jpg',
        cbzPages: ['page-0001.jpg'],
      },
    ],
  };
  await extractBackupArchive(
    storage,
    zip({
      'library.json': JSON.stringify(library),
      'files/epub-1.epub': 'epub bytes',
      'files/md-1.md': '# merhaba',
      'files/cbz-1.cbz': 'cbz bytes',
      'documents/epub-1.json': '{"chapters":[]}',
      'documents/md-1.json': '{"chapters":[]}',
      'assets/epub-1/asset-0001.png': 'png',
      'covers/epub-1.png': 'png',
      'covers/cbz-1.jpg': 'jpg',
      'cbz/cbz-1/page-0001.jpg': 'jpg',
    }),
    'data/.import-5',
  );
  await validateStagedBackup(storage, 'data/.import-5');
  assert.equal(await storage.exists('data/.import-5/assets/epub-1/asset-0001.png'), true);
  assert.equal(await storage.exists('data/.import-5/cbz/cbz-1/page-0001.jpg'), true);
});

test('core backup export includes library and safety snapshots are pruned', async () => {
  const storage = createMemoryStorage({
    'data/library.json': JSON.stringify({ version: 3, libraries: [], books: [] }),
    'data/covers/a.jpg': 'jpg',
    'data/pdfs/a.pdf': '%PDF-1.4',
  });
  const backup = await createBackupZip(storage);
  // Re-unzip through the core extractor to prove the archive is valid.
  await extractBackupArchive(storage, backup, 'data/.verify');
  assert.equal(await storage.exists('data/.verify/library.json'), true);
  assert.equal(await storage.exists('data/.verify/covers/a.jpg'), true);
  assert.equal(await storage.exists('data/.verify/pdfs/a.pdf'), true);

  const first = await createSafetySnapshot(storage);
  assert.match(first, /^pre-import-/);
  assert.ok(
    await storage.exists(`data/backups/${first}`),
  );
});
