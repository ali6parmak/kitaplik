import type {
  TrackedTerm,
  BookDetail,
  BookPageSize,
  CoverColor,
  DocumentBookmark,
  LineHeightValue,
} from './types';

export interface CreateBookInput {
  title: string;
  author: string;
  content: string;
  coverColor: CoverColor;
  libraryId?: string;
  lineHeight?: LineHeightValue;
  paragraphSpacing?: number;
  pageSize?: BookPageSize;
}

export interface UpdateBookPatch {
  title?: string;
  author?: string;
  content?: string;
  coverColor?: CoverColor;
  libraryId?: string;
  lineHeight?: LineHeightValue;
  paragraphSpacing?: number;
  pageSize?: BookPageSize;
  currentPage?: number;
  pageCount?: number;
  bookmarks?: number[];
  favorite?: boolean;
  tags?: string[];
  readingProgress?: number;
  documentBookmarks?: DocumentBookmark[];
  trackedTerms?: TrackedTerm[];
}

export interface BackupImportResult {
  ok: boolean;
  books: number;
  libraries: number;
  safetySnapshot?: string;
}

export interface DocumentSource {
  text: string;
  format: 'markdown' | 'txt';
  filename: string;
}

export interface DocumentSourceSaveResult {
  book: BookDetail;
  removedAnnotations: number;
  removedBookmarks: number;
}
