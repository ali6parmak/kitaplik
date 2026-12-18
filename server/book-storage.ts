import { existsSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import {
  ASSETS_DIR,
  CBZ_DIR,
  COVER_DIR,
  DOCUMENTS_DIR,
  FILES_DIR,
  PDF_DIR,
} from './paths';
import { isReflowableFormat, type BookFormat } from '../shared/types';

export interface BookFileRefs {
  id: string;
  format: BookFormat;
  pdfFile?: string | null;
  sourceFile?: string | null;
  coverFile?: string | null;
}

function safeBase(name: string): string {
  return path.basename(name);
}

/** Remove every storage artifact belonging to a book record. */
export function removeBookArtifacts(book: BookFileRefs): void {
  const remove = (target: string, recursive = false) => {
    try {
      rmSync(target, { recursive, force: true });
    } catch (error) {
      console.warn('[kitaplik] Dosya silinemedi:', target, error);
    }
  };

  if (book.pdfFile) remove(path.join(PDF_DIR, safeBase(book.pdfFile)));
  if (book.sourceFile) remove(path.join(FILES_DIR, safeBase(book.sourceFile)));
  if (book.coverFile) remove(path.join(COVER_DIR, safeBase(book.coverFile)));
  remove(path.join(DOCUMENTS_DIR, `${book.id}.json`));
  remove(path.join(ASSETS_DIR, book.id), true);
  remove(path.join(CBZ_DIR, book.id), true);
}

/**
 * Clean up partially written files for a freshly generated book id after an
 * import fails. The id is new, so no existing library file can be affected.
 */
export function cleanupNewBookArtifacts(id: string): void {
  const remove = (target: string, recursive = false) => {
    try {
      rmSync(target, { recursive, force: true });
    } catch {
      // Best-effort cleanup.
    }
  };
  for (const directory of [COVER_DIR, FILES_DIR]) {
    if (!existsSync(directory)) continue;
    for (const name of readdirSync(directory)) {
      if (name === id || name.startsWith(`${id}.`)) {
        remove(path.join(directory, name));
      }
    }
  }
  remove(path.join(PDF_DIR, `${id}.pdf`));
  remove(path.join(DOCUMENTS_DIR, `${id}.json`));
  remove(path.join(ASSETS_DIR, id), true);
  remove(path.join(CBZ_DIR, id), true);
}

export function fileNamesForFormat(format: BookFormat): string {
  switch (format) {
    case 'epub':
      return 'epub';
    case 'cbz':
      return 'cbz';
    case 'markdown':
      return 'md';
    case 'txt':
      return 'txt';
    case 'pdf':
      return 'pdf';
    case 'written':
      return '';
  }
}

export function isTextDocumentFormat(format: BookFormat): boolean {
  return format === 'markdown' || format === 'txt';
}

export function isReflowableBookFormat(format: BookFormat): boolean {
  return isReflowableFormat(format);
}
