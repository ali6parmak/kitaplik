import path from 'node:path';
import yauzl from 'yauzl';

export class ImportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImportError';
  }
}

export const IMAGE_EXTENSIONS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.gif',
  '.avif',
  '.svg',
]);

export const RASTER_IMAGE_EXTENSIONS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.gif',
  '.avif',
]);

export function extensionOf(name: string): string {
  return path.posix.extname(name).toLowerCase();
}

export function imageMimeType(ext: string): string {
  switch (ext.toLowerCase()) {
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.png':
      return 'image/png';
    case '.webp':
      return 'image/webp';
    case '.gif':
      return 'image/gif';
    case '.avif':
      return 'image/avif';
    case '.svg':
      return 'image/svg+xml';
    default:
      return 'application/octet-stream';
  }
}

export function sourceFormatLabelForError(format: string): string {
  switch (format) {
    case 'pdf':
      return 'PDF';
    case 'epub':
      return 'EPUB';
    case 'cbz':
      return 'CBZ';
    case 'markdown':
      return 'Markdown';
    case 'txt':
      return 'TXT';
    default:
      return format.toUpperCase();
  }
}

export function decodeTextBuffer(buffer: Buffer): string {
  if (buffer.length >= 3 && buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf) {
    return new TextDecoder('utf-8').decode(buffer.subarray(3));
  }
  if (buffer.length >= 2 && buffer[0] === 0xff && buffer[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(buffer.subarray(2));
  }
  if (buffer.length >= 2 && buffer[0] === 0xfe && buffer[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(buffer.subarray(2));
  }
  return new TextDecoder('utf-8').decode(buffer);
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/u).filter(Boolean).length;
}

/** Resolve an href relative to the EPUB/archive file containing it. */
export function resolveArchivePath(baseFile: string, href: string): string {
  const cleaned = href.trim().replace(/\\/g, '/');
  let withoutFragment = cleaned;
  const hashIndex = cleaned.indexOf('#');
  if (hashIndex >= 0) withoutFragment = cleaned.slice(0, hashIndex);
  const queryIndex = withoutFragment.indexOf('?');
  if (queryIndex >= 0) withoutFragment = withoutFragment.slice(0, queryIndex);
  const segments = withoutFragment.split('/');
  const decodedSegments = segments.map((segment) => {
    try {
      return decodeURIComponent(segment);
    } catch {
      return segment;
    }
  });
  const decodedPath = decodedSegments.join('/');
  const result = decodedPath.startsWith('/')
    ? path.posix.normalize(decodedPath.slice(1))
    : path.posix.normalize(path.posix.join(path.posix.dirname(baseFile), decodedPath));
  return result.replace(/^\.\//, '');
}

export function splitHref(href: string): { pathPart: string; fragment: string | null } {
  const hashIndex = href.indexOf('#');
  if (hashIndex < 0) return { pathPart: href, fragment: null };
  let fragment = href.slice(hashIndex + 1);
  try {
    fragment = decodeURIComponent(fragment);
  } catch {
    // Keep the raw fragment when it is not valid percent-encoding.
  }
  return { pathPart: href.slice(0, hashIndex), fragment: fragment || null };
}

export function isExternalHref(href: string): boolean {
  return /^(?:https?:|mailto:|tel:)/i.test(href.trim());
}

export interface ZipLimits {
  maxEntries: number;
  maxTotalBytes: number;
}

/**
 * Reads selected entries of a ZIP archive into memory with strict size and
 * entry-count limits. Used for EPUB parsing, which needs random access to
 * package metadata before rendering chapters.
 */
export function readZipFiles(
  buffer: Buffer,
  limits: ZipLimits,
  filter: (name: string, size: number) => boolean,
): Promise<Map<string, Buffer>> {
  return new Promise((resolve, reject) => {
    yauzl.fromBuffer(buffer, { lazyEntries: true }, (openError, zipfile) => {
      if (openError || !zipfile) {
        reject(new ImportError('Arşiv açılamadı. Dosya bozuk olabilir.'));
        return;
      }

      const files = new Map<string, Buffer>();
      let entryCount = 0;
      let totalBytes = 0;
      let settled = false;

      const fail = (error: Error) => {
        if (settled) return;
        settled = true;
        try {
          zipfile.close();
        } catch {
          // Ignore close errors on a broken archive.
        }
        reject(error);
      };

      zipfile.on('error', () => fail(new ImportError('Arşiv okunamadı.')));
      zipfile.on('end', () => {
        if (settled) return;
        settled = true;
        resolve(files);
      });

      zipfile.on('entry', (entry) => {
        entryCount += 1;
        totalBytes += entry.uncompressedSize;
        if (entryCount > limits.maxEntries) {
          fail(new ImportError('Arşivdeki dosya sayısı beklenenden fazla.'));
          return;
        }
        if (totalBytes > limits.maxTotalBytes) {
          fail(new ImportError('Arşiv açıldığında beklenenden büyük oluyor.'));
          return;
        }

        const name = entry.fileName.replace(/\\/g, '/');
        if (name.endsWith('/') || name.startsWith('__MACOSX/')) {
          zipfile.readEntry();
          return;
        }
        if (!filter(name, entry.uncompressedSize)) {
          zipfile.readEntry();
          return;
        }

        zipfile.openReadStream(entry, (streamError, stream) => {
          if (streamError || !stream) {
            fail(new ImportError('Arşivdeki bir dosya okunamadı.'));
            return;
          }
          const chunks: Buffer[] = [];
          let size = 0;
          stream.on('data', (chunk: Buffer) => {
            size += chunk.length;
            if (size > limits.maxTotalBytes) {
              stream.destroy();
              fail(new ImportError('Arşiv açıldığında beklenenden büyük oluyor.'));
              return;
            }
            chunks.push(chunk);
          });
          stream.on('error', () => fail(new ImportError('Arşivdeki bir dosya okunamadı.')));
          stream.on('end', () => {
            if (settled) return;
            files.set(name, Buffer.concat(chunks));
            zipfile.readEntry();
          });
        });
      });

      zipfile.readEntry();
    });
  });
}

export class ZipFileLookup {
  private readonly lower = new Map<string, string>();

  constructor(private readonly files: Map<string, Buffer>) {
    for (const name of files.keys()) {
      const lowerName = name.toLocaleLowerCase('en-US');
      if (!this.lower.has(lowerName)) this.lower.set(lowerName, name);
    }
  }

  find(name: string): Buffer | null {
    const exact = this.files.get(name);
    if (exact) return exact;
    const alternate = this.lower.get(name.toLocaleLowerCase('en-US'));
    return alternate ? (this.files.get(alternate) ?? null) : null;
  }

  canonical(name: string): string | null {
    if (this.files.has(name)) return name;
    return this.lower.get(name.toLocaleLowerCase('en-US')) ?? null;
  }
}
