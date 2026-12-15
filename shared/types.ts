export type BookKind = 'pdf' | 'written';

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

export interface AnnotationPatch {
  color?: AnnotationColor;
  note?: string;
}

export const MAX_ANNOTATION_TEXT_LENGTH = 2000;
export const MAX_ANNOTATION_NOTE_LENGTH = 5000;
export const MAX_ANNOTATION_RECTS = 200;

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
  gapBackground: '#f2eadc',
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

export interface BookMeta {
  id: string;
  kind: BookKind;
  libraryId: string;
  title: string;
  author: string;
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
  annotations: PdfAnnotation[];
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
