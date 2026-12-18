import {
  copyFileSync,
  createWriteStream,
  mkdirSync,
  rmSync,
} from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import yauzl, { type Entry } from 'yauzl';
import {
  ImportError,
  RASTER_IMAGE_EXTENSIONS,
  extensionOf,
} from './import-utils';

const MAX_CBZ_ENTRIES = 10_000;
const MAX_CBZ_PAGES = 3_000;
const MAX_CBZ_PAGE_BYTES = 100 * 1024 * 1024;
const MAX_CBZ_UNCOMPRESSED_BYTES = 2 * 1024 * 1024 * 1024;

interface CbzImageEntry {
  rawName: string;
  normalizedName: string;
  ext: string;
}

const naturalCollator = new Intl.Collator('tr', {
  numeric: true,
  sensitivity: 'base',
});

function listCbzImages(filePath: string): Promise<CbzImageEntry[]> {
  return new Promise((resolve, reject) => {
    yauzl.open(filePath, { lazyEntries: true }, (openError, zipfile) => {
      if (openError || !zipfile) {
        reject(new ImportError('Bu dosya geçerli bir CBZ arşivi değil.'));
        return;
      }

      const images: CbzImageEntry[] = [];
      const seenNames = new Set<string>();
      let entryCount = 0;
      let totalBytes = 0;
      let settled = false;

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

      zipfile.on('error', () => fail(new ImportError('CBZ arşivi okunamadı.')));
      zipfile.on('end', () => {
        if (settled) return;
        settled = true;
        resolve(images);
      });
      zipfile.on('entry', (entry: Entry) => {
        entryCount += 1;
        if (entryCount > MAX_CBZ_ENTRIES) {
          fail(new ImportError('CBZ arşivindeki dosya sayısı çok fazla.'));
          return;
        }

        const normalizedName = entry.fileName.replace(/\\/g, '/');
        const base = path.posix.basename(normalizedName);
        const ext = extensionOf(base);
        if (
          !base ||
          base.startsWith('.') ||
          normalizedName.startsWith('__MACOSX/') ||
          !RASTER_IMAGE_EXTENSIONS.has(ext)
        ) {
          zipfile.readEntry();
          return;
        }

        if (entry.uncompressedSize > MAX_CBZ_PAGE_BYTES) {
          fail(new ImportError('CBZ içindeki bir görüntü çok büyük.'));
          return;
        }
        totalBytes += entry.uncompressedSize;
        if (totalBytes > MAX_CBZ_UNCOMPRESSED_BYTES) {
          fail(new ImportError('CBZ arşivi açıldığında çok büyük.'));
          return;
        }
        if (images.length >= MAX_CBZ_PAGES) {
          fail(new ImportError(`CBZ en fazla ${MAX_CBZ_PAGES} sayfa içerebilir.`));
          return;
        }
        const lowerName = normalizedName.toLowerCase();
        if (seenNames.has(lowerName)) {
          zipfile.readEntry();
          return;
        }
        seenNames.add(lowerName);
        images.push({ rawName: entry.fileName, normalizedName, ext });
        zipfile.readEntry();
      });

      zipfile.readEntry();
    });
  });
}

function extractCbzPages(
  filePath: string,
  sorted: CbzImageEntry[],
  pageDir: string,
  pageFiles: string[],
): Promise<void> {
  return new Promise((resolve, reject) => {
    const byRawName = new Map<string, number>();
    sorted.forEach((entry, index) => byRawName.set(entry.rawName, index));
    const extracted = new Set<number>();

    yauzl.open(filePath, { lazyEntries: true }, (openError, zipfile) => {
      if (openError || !zipfile) {
        reject(new ImportError('CBZ arşivi açılamadı.'));
        return;
      }
      let settled = false;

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

      zipfile.on('error', () => fail(new ImportError('CBZ arşivi okunamadı.')));
      zipfile.on('end', () => {
        if (settled) return;
        if (extracted.size !== pageFiles.length) {
          fail(new ImportError('CBZ sayfaları arşivden çıkarılamadı.'));
          return;
        }
        settled = true;
        resolve();
      });
      zipfile.on('entry', (entry: Entry) => {
        const index = byRawName.get(entry.fileName);
        if (index === undefined || extracted.has(index)) {
          zipfile.readEntry();
          return;
        }
        zipfile.openReadStream(entry, (streamError, stream) => {
          if (streamError || !stream) {
            fail(new ImportError('CBZ içindeki bir görüntü okunamadı.'));
            return;
          }
          const destination = path.join(pageDir, pageFiles[index]);
          pipeline(stream, createWriteStream(destination))
            .then(() => {
              extracted.add(index);
              zipfile.readEntry();
            })
            .catch(() => fail(new ImportError('CBZ sayfası diske yazılamadı.')));
        });
      });

      zipfile.readEntry();
    });
  });
}

export interface ImportCbzResult {
  coverFile: string;
  pageCount: number;
  cbzPages: string[];
}

export async function importCbz(input: {
  filePath: string;
  bookId: string;
  coverDir: string;
  cbzDir: string;
}): Promise<ImportCbzResult> {
  const { bookId, coverDir, cbzDir } = input;
  const images = await listCbzImages(input.filePath);
  if (images.length === 0) {
    throw new ImportError(
      'CBZ arşivinde desteklenen bir görüntü sayfası (JPG, PNG, WebP, GIF veya AVIF) bulunamadı.',
    );
  }

  const sorted = [...images].sort((a, b) =>
    naturalCollator.compare(a.normalizedName, b.normalizedName),
  );
  const pageFiles = sorted.map(
    (entry, index) => `page-${String(index + 1).padStart(4, '0')}${entry.ext}`,
  );
  const pageDir = path.join(cbzDir, bookId);
  rmSync(pageDir, { recursive: true, force: true });
  mkdirSync(pageDir, { recursive: true });

  try {
    await extractCbzPages(input.filePath, sorted, pageDir, pageFiles);
    const coverFile = `${bookId}${sorted[0].ext}`;
    copyFileSync(path.join(pageDir, pageFiles[0]), path.join(coverDir, coverFile));
    return { coverFile, pageCount: pageFiles.length, cbzPages: pageFiles };
  } catch (error) {
    rmSync(pageDir, { recursive: true, force: true });
    throw error;
  }
}
