import {
  ImportError,
  RASTER_IMAGE_EXTENSIONS,
  extensionOf,
  readZipFiles,
} from './import-utils';
import { CBZ_DIR, COVER_DIR, storageBasename, storageJoin } from './paths';
import type { AppStorage } from './storage';

const naturalCollator = new Intl.Collator('tr', {
  numeric: true,
  sensitivity: 'base',
});

export interface ImportCbzResult {
  coverFile: string;
  pageCount: number;
  cbzPages: string[];
}

export async function importCbz(input: {
  bytes: Uint8Array;
  bookId: string;
  storage: AppStorage;
  coverDir?: string;
  cbzDir?: string;
}): Promise<ImportCbzResult> {
  const { bookId, storage } = input;
  const coverDir = input.coverDir ?? COVER_DIR;
  const cbzDir = input.cbzDir ?? CBZ_DIR;

  let files: Map<string, Uint8Array>;
  try {
    files = readZipFiles(input.bytes, (name, size) => {
      if (size <= 0) return false;
      const base = storageBasename(name);
      return (
        Boolean(base) &&
        !base.startsWith('.') &&
        !name.startsWith('__MACOSX/') &&
        RASTER_IMAGE_EXTENSIONS.has(extensionOf(name))
      );
    });
  } catch {
    throw new ImportError('Bu dosya geçerli bir CBZ arşivi değil.');
  }

  const seenNames = new Set<string>();
  const images: {
    normalizedName: string;
    ext: string;
    data: Uint8Array;
  }[] = [];
  for (const [name, data] of files) {
    const normalizedName = name.replace(/\\/g, '/');
    const lowerName = normalizedName.toLocaleLowerCase('en-US');
    if (seenNames.has(lowerName)) continue;
    seenNames.add(lowerName);
    images.push({
      normalizedName,
      ext: extensionOf(normalizedName),
      data,
    });
  }

  if (images.length === 0) {
    throw new ImportError(
      'CBZ arşivinde desteklenen bir görüntü sayfası (JPG, PNG, WebP, GIF veya AVIF) bulunamadı.',
    );
  }

  const sorted = images.sort((a, b) =>
    naturalCollator.compare(a.normalizedName, b.normalizedName),
  );
  const pageFiles = sorted.map(
    (entry, index) =>
      `page-${String(index + 1).padStart(4, '0')}${entry.ext}`,
  );
  const pageDir = storageJoin(cbzDir, bookId);
  await storage.remove(pageDir);
  await storage.mkdir(pageDir);

  try {
    for (let index = 0; index < sorted.length; index += 1) {
      await storage.writeBytes(
        storageJoin(pageDir, pageFiles[index]),
        sorted[index].data,
      );
    }
    const coverFile = `${bookId}${sorted[0].ext}`;
    await storage.copyFile(
      storageJoin(pageDir, pageFiles[0]),
      storageJoin(coverDir, coverFile),
    );
    return { coverFile, pageCount: pageFiles.length, cbzPages: pageFiles };
  } catch (error) {
    await storage.remove(pageDir).catch(() => undefined);
    throw error;
  }
}
