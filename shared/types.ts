export type BookKind = 'pdf' | 'written';

export const DEFAULT_LIBRARY_ID = 'genel';
export const DEFAULT_LIBRARY_NAME = 'Genel';

export interface Library {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export const LINE_HEIGHT_OPTIONS = [
  { value: 1.2, label: 'Çok sıkı' },
  { value: 1.35, label: 'Sıkı' },
  { value: 1.5, label: 'Normal' },
  { value: 1.65, label: 'Rahat' },
  { value: 1.85, label: 'Geniş' },
] as const;

export type LineHeightValue = (typeof LINE_HEIGHT_OPTIONS)[number]['value'];

export const DEFAULT_LINE_HEIGHT: LineHeightValue = 1.2;

export function isLineHeightValue(value: unknown): value is LineHeightValue {
  return (
    typeof value === 'number' && LINE_HEIGHT_OPTIONS.some((option) => option.value === value)
  );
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
