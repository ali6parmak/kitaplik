import { unzipSync } from 'fflate';
import { storageDirname, storageExtension } from './paths';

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
  return storageExtension(name);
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

export function decodeTextBuffer(buffer: Uint8Array): string {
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

export function encodeText(text: string): Uint8Array {
  return new TextEncoder().encode(text);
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

function normalizePosixPath(value: string): string {
  const absolute = value.startsWith('/');
  const parts: string[] = [];
  for (const segment of value.split('/')) {
    if (!segment || segment === '.') continue;
    if (segment === '..') {
      if (parts.length > 0 && parts[parts.length - 1] !== '..') parts.pop();
      else if (!absolute) parts.push('..');
    } else {
      parts.push(segment);
    }
  }
  return `${absolute ? '/' : ''}${parts.join('/')}`;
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
  const baseDirectory = storageDirname(baseFile);
  const joined = decodedPath.startsWith('/')
    ? normalizePosixPath(decodedPath.slice(1))
    : normalizePosixPath(
        baseDirectory ? `${baseDirectory}/${decodedPath}` : decodedPath,
      );
  const result = joined;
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

/**
 * Reads selected entries of a ZIP archive into memory. Used for EPUB parsing,
 * which needs random access to package metadata before rendering chapters.
 */
export function readZipFiles(
  buffer: Uint8Array,
  filter: (name: string, size: number) => boolean,
): Map<string, Uint8Array> {
  let unzipped: Record<string, Uint8Array>;
  try {
    unzipped = unzipSync(buffer, {
      filter: (file) => {
        const name = file.name.replace(/\\/g, '/');
        if (name.endsWith('/') || name.startsWith('__MACOSX/')) return false;
        return filter(name, file.originalSize);
      },
    });
  } catch {
    throw new ImportError('Arşiv açılamadı. Dosya bozuk olabilir.');
  }
  const files = new Map<string, Uint8Array>();
  for (const [name, data] of Object.entries(unzipped)) {
    files.set(name.replace(/\\/g, '/'), data);
  }
  return files;
}

export class ZipFileLookup {
  private readonly lower = new Map<string, string>();

  constructor(private readonly files: Map<string, Uint8Array>) {
    for (const name of files.keys()) {
      const lowerName = name.toLocaleLowerCase('en-US');
      if (!this.lower.has(lowerName)) this.lower.set(lowerName, name);
    }
  }

  find(name: string): Uint8Array | null {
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
