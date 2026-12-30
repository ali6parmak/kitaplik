export type BookFormat = 'pdf' | 'epub' | 'cbz' | 'markdown' | 'txt' | 'written';

export const BOOK_FORMATS: readonly BookFormat[] = [
  'pdf',
  'epub',
  'cbz',
  'markdown',
  'txt',
  'written',
];

export function isBookFormat(value: unknown): value is BookFormat {
  return typeof value === 'string' && (BOOK_FORMATS as readonly string[]).includes(value);
}

export function isReflowableFormat(format: BookFormat): boolean {
  return format === 'epub' || format === 'markdown' || format === 'txt';
}

export function isPaginatedFormat(format: BookFormat): boolean {
  return format === 'pdf' || format === 'cbz';
}

export function isImportedFormat(format: BookFormat): boolean {
  return format !== 'written';
}

/** Short label used in cover imprints and compact badges. */
export function bookFormatCoverLabel(format: BookFormat): string {
  switch (format) {
    case 'pdf':
      return 'PDF';
    case 'epub':
      return 'EPUB';
    case 'cbz':
      return 'CBZ';
    case 'markdown':
      return 'MD';
    case 'txt':
      return 'TXT';
    case 'written':
      return 'KİTAPLIK';
  }
}

export const DEFAULT_LIBRARY_ID = 'genel';
export const DEFAULT_LIBRARY_NAME = 'Genel';

export interface Library {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export const MIN_LINE_HEIGHT = 0.8;
export const MAX_LINE_HEIGHT = 3;
export const DEFAULT_LINE_HEIGHT = 1.2;

export type LineHeightValue = number;

export function isLineHeightValue(value: unknown): value is LineHeightValue {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= MIN_LINE_HEIGHT &&
    value <= MAX_LINE_HEIGHT
  );
}

export function normalizeLineHeight(value: number): LineHeightValue {
  const clamped = Math.min(MAX_LINE_HEIGHT, Math.max(MIN_LINE_HEIGHT, value));
  return Math.round(clamped * 100) / 100;
}

export const MIN_PARAGRAPH_SPACING = 0;
export const MAX_PARAGRAPH_SPACING = 2;
export const DEFAULT_PARAGRAPH_SPACING = 0.65;

export type ParagraphSpacingValue = number;

export function isParagraphSpacingValue(value: unknown): value is ParagraphSpacingValue {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= MIN_PARAGRAPH_SPACING &&
    value <= MAX_PARAGRAPH_SPACING
  );
}

export function normalizeParagraphSpacing(value: number): ParagraphSpacingValue {
  const clamped = Math.min(MAX_PARAGRAPH_SPACING, Math.max(MIN_PARAGRAPH_SPACING, value));
  return Math.round(clamped * 100) / 100;
}

export const ANNOTATION_COLORS = [
  { id: 'yellow', label: 'Sarı', value: '#f6d55c' },
  { id: 'green', label: 'Yeşil', value: '#8ed49a' },
  { id: 'blue', label: 'Mavi', value: '#8bc4f2' },
  { id: 'pink', label: 'Pembe', value: '#f3a6c3' },
] as const;

export type AnnotationColor = (typeof ANNOTATION_COLORS)[number]['id'];

export const DEFAULT_ANNOTATION_COLOR: AnnotationColor = 'yellow';

export function isAnnotationColor(value: unknown): value is AnnotationColor {
  return (
    typeof value === 'string' && ANNOTATION_COLORS.some((color) => color.id === value)
  );
}

export function getAnnotationColor(value: string | null | undefined) {
  return ANNOTATION_COLORS.find((color) => color.id === value) ?? ANNOTATION_COLORS[0];
}

export type AnnotationKind = 'highlight' | 'note';

export const MAX_TRACKED_TERMS = 40;
export const MAX_TRACKED_TERM_LENGTH = 80;

/** A word or phrase highlighted throughout a book, in a chosen colour. */
export interface TrackedTerm {
  id: string;
  text: string;
  color: AnnotationColor;
  createdAt: string;
  updatedAt: string;
}

export function normalizeTrackedTermText(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_TRACKED_TERM_LENGTH)
    .trim();
}

/**
 * Validate a tracked-terms list received from a client or read from disk.
 * Returns null when the list or any entry is invalid.
 */
export function parseTrackedTerms(value: unknown): TrackedTerm[] | null {
  if (!Array.isArray(value) || value.length > MAX_TRACKED_TERMS) return null;
  const now = new Date().toISOString();
  const ids = new Set<string>();
  const texts = new Set<string>();
  const terms: TrackedTerm[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') return null;
    const record = item as Record<string, unknown>;
    const id = typeof record.id === 'string' ? record.id.trim().slice(0, 100) : '';
    const text = normalizeTrackedTermText(record.text);
    if (
      !id ||
      !text ||
      ids.has(id) ||
      !isAnnotationColor(record.color) ||
      texts.has(text.toLocaleLowerCase('tr-TR'))
    ) {
      return null;
    }
    ids.add(id);
    texts.add(text.toLocaleLowerCase('tr-TR'));
    terms.push({
      id,
      text,
      color: record.color,
      createdAt:
        typeof record.createdAt === 'string' && record.createdAt
          ? record.createdAt
          : now,
      updatedAt:
        typeof record.updatedAt === 'string' && record.updatedAt
          ? record.updatedAt
          : now,
    });
  }
  return terms;
}


export interface AnnotationRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PdfAnnotation {
  id: string;
  page: number;
  kind: AnnotationKind;
  color: AnnotationColor;
  text: string;
  note: string | null;
  rects: AnnotationRect[];
  createdAt: string;
  updatedAt: string;
}

export interface AnnotationInput {
  page: number;
  kind: AnnotationKind;
  color: AnnotationColor;
  text: string;
  note?: string | null;
  rects: AnnotationRect[];
}

export interface DocumentAnnotation {
  id: string;
  chapter: number;
  start: number;
  end: number;
  kind: AnnotationKind;
  color: AnnotationColor;
  text: string;
  note: string | null;
  createdAt: string;
  updatedAt: string;
}

export type BookAnnotation = PdfAnnotation | DocumentAnnotation;

export function isPdfAnnotation(annotation: BookAnnotation): annotation is PdfAnnotation {
  return 'page' in annotation;
}

export function isDocumentAnnotation(
  annotation: BookAnnotation,
): annotation is DocumentAnnotation {
  return 'chapter' in annotation;
}

export interface DocumentAnnotationInput {
  chapter: number;
  start: number;
  end: number;
  kind: AnnotationKind;
  color: AnnotationColor;
  text: string;
  note?: string | null;
}

export interface AnnotationPatch {
  color?: AnnotationColor;
  note?: string | null;
}

export const MAX_ANNOTATION_TEXT_LENGTH = 2000;
export const MAX_ANNOTATION_NOTE_LENGTH = 5000;
export const MAX_ANNOTATION_RECTS = 200;
export const MAX_BOOKMARKS = 200;
export const MAX_DOCUMENT_ANNOTATIONS = 500;
export const MAX_DOCUMENT_ANNOTATION_LENGTH = 20_000;
export const MAX_DOCUMENT_BOOKMARKS = 200;

export interface DocumentBookmark {
  id: string;
  chapter: number;
  offset: number;
  label: string;
  createdAt: string;
}

export interface DocumentTocItem {
  label: string;
  chapter: number;
  anchor: string | null;
  children: DocumentTocItem[];
}

export interface DocumentChapter {
  title: string;
  html: string;
}

export interface ReflowableDocument {
  format: 'epub' | 'markdown' | 'txt';
  chapters: DocumentChapter[];
  toc: DocumentTocItem[];
  wordCount: number;
}

export const BOOK_PAGE_SIZES = {
  A4: {
    label: 'A4',
    description: '210 × 297 mm',
    pageWidth: 794,
    pageHeight: 1123,
    marginTop: 95,
    marginBottom: 95,
    marginLeft: 76,
    marginRight: 76,
  },
  A5: {
    label: 'A5',
    description: '148 × 210 mm',
    pageWidth: 559,
    pageHeight: 794,
    marginTop: 68,
    marginBottom: 68,
    marginLeft: 57,
    marginRight: 57,
  },
} as const;

export type BookPageSize = keyof typeof BOOK_PAGE_SIZES;

export const DEFAULT_BOOK_PAGE_SIZE: BookPageSize = 'A4';

export function isBookPageSize(value: unknown): value is BookPageSize {
  return value === 'A4' || value === 'A5';
}

export const WRITER_PAGE_LAYOUT = {
  pageGap: 34,
  contentMarginTop: 10,
  contentMarginBottom: 10,
  footerLineHeight: 13,
} as const;

/** Print margins that mirror the pagination extension's header/footer areas. */
export function getWriterExportMargins(size: BookPageSize) {
  const page = BOOK_PAGE_SIZES[size];
  return {
    top: page.marginTop + WRITER_PAGE_LAYOUT.contentMarginTop,
    bottom:
      page.marginBottom +
      WRITER_PAGE_LAYOUT.contentMarginBottom +
      WRITER_PAGE_LAYOUT.footerLineHeight,
    left: page.marginLeft,
    right: page.marginRight,
  };
}

/**
 * Page geometry for printing a written book from the print window. Without an
 * explicit @page size the system print dialog defaults to A4 regardless of the
 * book's selected size. Must stay in sync with getWriterExportMargins, which
 * the server-side PDF export passes to Chromium.
 */
export function getWriterPrintPageCss(size: BookPageSize): string {
  const margins = getWriterExportMargins(size);
  return `@page {
  size: ${size} portrait;
  margin: ${margins.top}px ${margins.right}px ${margins.bottom}px ${margins.left}px;
}`;
}

export const COVER_THEMES = [
  { id: 'zeytin', label: 'Zeytin', background: '#3d5546', ink: '#f4ead4', accent: '#d8b36a' },
  { id: 'bordo', label: 'Bordo', background: '#6b2b33', ink: '#f6e9d3', accent: '#e2b777' },
  { id: 'gece', label: 'Gece', background: '#1f3049', ink: '#f2ecd9', accent: '#d7b56d' },
  { id: 'kum', label: 'Kum', background: '#d9c39c', ink: '#3d3023', accent: '#7f5c3a' },
  { id: 'gul', label: 'Gül', background: '#c48688', ink: '#3b2024', accent: '#6b2b34' },
  { id: 'deniz', label: 'Deniz', background: '#2d5d62', ink: '#f3ebd8', accent: '#e2bd7f' },
] as const;

export type CoverColor = (typeof COVER_THEMES)[number]['id'];

export const DEFAULT_COVER_COLOR: CoverColor = 'zeytin';

export function isCoverColor(value: unknown): value is CoverColor {
  return typeof value === 'string' && COVER_THEMES.some((theme) => theme.id === value);
}

export function getCoverTheme(value: string | null | undefined) {
  return COVER_THEMES.find((theme) => theme.id === value) ?? COVER_THEMES[0];
}

export const WRITER_FONTS = [
  { id: 'lora', label: 'Lora', css: "'Lora', Georgia, serif" },
  { id: 'fraunces', label: 'Fraunces', css: "'Fraunces Variable', Georgia, serif" },
  { id: 'manrope', label: 'Manrope', css: "'Manrope Variable', 'Segoe UI', sans-serif" },
  { id: 'caveat', label: 'Caveat', css: "'Caveat', 'Segoe Print', cursive" },
  { id: 'jetbrains', label: 'JetBrains Mono', css: "'JetBrains Mono Variable', 'Courier New', monospace" },
  { id: 'georgia', label: 'Georgia', css: "Georgia, 'Times New Roman', serif" },
] as const;

export type WriterFontId = (typeof WRITER_FONTS)[number]['id'];

export const FONT_SIZES = [14, 16, 18, 20, 22, 24, 28, 32, 40, 48] as const;

export const MAX_BOOK_TAGS = 12;
export const MAX_TAG_LENGTH = 24;

export function normalizeBookTags(values: readonly unknown[]): string[] {
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const value of values) {
    if (typeof value !== 'string') continue;
    const tag = value
      .replace(/[\u0000-\u001f\u007f]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^#+/, '')
      .trim()
      .slice(0, MAX_TAG_LENGTH)
      .trim();
    if (!tag) continue;
    const key = tag.toLocaleLowerCase('tr-TR');
    if (seen.has(key)) continue;
    seen.add(key);
    tags.push(tag);
    if (tags.length >= MAX_BOOK_TAGS) break;
  }
  return tags;
}

export interface BookMeta {
  id: string;
  format: BookFormat;
  libraryId: string;
  title: string;
  author: string;
  favorite: boolean;
  tags: string[];
  coverColor: CoverColor;
  createdAt: string;
  updatedAt: string;
  coverUrl: string | null;
  fileUrl: string | null;
  pageCount: number | null;
  currentPage: number;
  progress: number | null;
  originalFilename: string | null;
}

export interface BookDetail extends BookMeta {
  content: string | null;
  lineHeight: LineHeightValue | null;
  paragraphSpacing: ParagraphSpacingValue | null;
  pageSize: BookPageSize | null;
  annotations: BookAnnotation[];
  trackedTerms: TrackedTerm[];
  bookmarks: number[];
  documentBookmarks: DocumentBookmark[];
  /** Local/Tauri builds can supply ready-to-use CBZ page asset URLs. */
  cbzPageUrls?: string[];
}

export interface UploadResult {
  books: BookDetail[];
  errors: { filename: string; message: string }[];
}

export interface BooksResponse {
  books: BookMeta[];
}

export interface LibrariesResponse {
  libraries: Library[];
}
