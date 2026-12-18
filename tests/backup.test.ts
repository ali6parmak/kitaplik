import assert from 'node:assert/strict';
import {
  createWriteStream,
  existsSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import test from 'node:test';
import yazl from 'yazl';
import { extractBackupArchive, validateStagedBackup } from '../server/backup';

async function writeZip(filePath: string, entries: Record<string, string | Buffer>) {
  const zip = new yazl.ZipFile();
  for (const [name, content] of Object.entries(entries)) {
    zip.addBuffer(Buffer.isBuffer(content) ? content : Buffer.from(content), name);
  }
  zip.end();
  await pipeline(zip.outputStream, createWriteStream(filePath));
}

test('backup extraction accepts the expected layout and validates files', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'kitaplik-backup-'));
  try {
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
    const zipPath = path.join(dir, 'backup.zip');
    await writeZip(zipPath, {
      'library.json': JSON.stringify(library),
      'pdfs/doc.pdf': '%PDF-1.4 test',
    });

    const staging = path.join(dir, 'staging');
    await extractBackupArchive(zipPath, staging);
    assert.doesNotThrow(() => validateStagedBackup(staging));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('backup extraction rejects unexpected files and unsafe names', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'kitaplik-backup-'));
  try {
    const zipPath = path.join(dir, 'unexpected.zip');
    await writeZip(zipPath, {
      'library.json': JSON.stringify({ version: 2, libraries: [], books: [] }),
      'notes.txt': 'hello',
    });
    await assert.rejects(
      extractBackupArchive(zipPath, path.join(dir, 'staging-1')),
      /beklenmeyen dosyalar/,
    );

    const traversalZip = path.join(dir, 'traversal.zip');
    await writeZip(traversalZip, {
      'library.json': JSON.stringify({ version: 2, libraries: [], books: [] }),
      'pdfs/nested/evil.pdf': 'x',
    });
    await assert.rejects(
      extractBackupArchive(traversalZip, path.join(dir, 'staging-2')),
      /beklenmeyen dosyalar/,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('staged backups referencing missing PDF files are rejected', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'kitaplik-backup-'));
  try {
    writeFileSync(
      path.join(dir, 'library.json'),
      JSON.stringify({
        version: 3,
        libraries: [],
        books: [{ id: 'b', format: 'pdf', title: 'T', pdfFile: 'missing.pdf' }],
      }),
    );
    assert.throws(() => validateStagedBackup(dir), /PDF dosyası eksik/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('backup extraction carries document, asset and CBZ data', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'kitaplik-backup-'));
  try {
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
    const zipPath = path.join(dir, 'full.zip');
    await writeZip(zipPath, {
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
    });

    const staging = path.join(dir, 'staging');
    await extractBackupArchive(zipPath, staging);
    assert.doesNotThrow(() => validateStagedBackup(staging));
    assert.ok(existsSync(path.join(staging, 'assets', 'epub-1', 'asset-0001.png')));
    assert.ok(existsSync(path.join(staging, 'cbz', 'cbz-1', 'page-0001.jpg')));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('staged backups reject missing document content', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'kitaplik-backup-'));
  try {
    writeFileSync(
      path.join(dir, 'library.json'),
      JSON.stringify({
        version: 3,
        libraries: [],
        books: [{ id: 'doc', format: 'markdown', title: 'Belge' }],
      }),
    );
    assert.throws(() => validateStagedBackup(dir), /belge içeriği eksik/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
