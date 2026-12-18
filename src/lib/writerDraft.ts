import {
  DEFAULT_BOOK_PAGE_SIZE,
  DEFAULT_COVER_COLOR,
  DEFAULT_LINE_HEIGHT,
  DEFAULT_PARAGRAPH_SPACING,
  isBookPageSize,
  isCoverColor,
  isLineHeightValue,
  isParagraphSpacingValue,
  type BookPageSize,
  type CoverColor,
  type LineHeightValue,
  type ParagraphSpacingValue,
} from '../../shared/types';

const DRAFT_KEY = 'kitaplik.newBookDraft.v1';

export interface NewBookDraft {
  title: string;
  author: string;
  content: string;
  coverColor: CoverColor;
  lineHeight: LineHeightValue;
  paragraphSpacing: ParagraphSpacingValue;
  pageSize: BookPageSize;
  savedAt: string;
}

type NewBookDraftInput = Omit<NewBookDraft, 'savedAt'>;

export function loadNewBookDraft(): NewBookDraft | null {
  let parsed: unknown;
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }

  if (typeof parsed !== 'object' || parsed === null) return null;
  const record = parsed as Record<string, unknown>;
  const title = typeof record.title === 'string' ? record.title : '';
  const author = typeof record.author === 'string' ? record.author : '';
  const content = typeof record.content === 'string' ? record.content : '';

  // Ignore empty drafts and drafts that only contain an empty paragraph.
  if (!title.trim() && !content.replace(/<[^>]+>/g, '').trim()) return null;

  return {
    title,
    author,
    content,
    coverColor: isCoverColor(record.coverColor) ? record.coverColor : DEFAULT_COVER_COLOR,
    lineHeight: isLineHeightValue(record.lineHeight) ? record.lineHeight : DEFAULT_LINE_HEIGHT,
    paragraphSpacing: isParagraphSpacingValue(record.paragraphSpacing)
      ? record.paragraphSpacing
      : DEFAULT_PARAGRAPH_SPACING,
    pageSize: isBookPageSize(record.pageSize) ? record.pageSize : DEFAULT_BOOK_PAGE_SIZE,
    savedAt: typeof record.savedAt === 'string' ? record.savedAt : new Date().toISOString(),
  };
}

export function saveNewBookDraft(draft: NewBookDraftInput): void {
  try {
    window.localStorage.setItem(
      DRAFT_KEY,
      JSON.stringify({ ...draft, savedAt: new Date().toISOString() }),
    );
  } catch {
    // Storage may be unavailable; autosave to the server is unaffected.
  }
}

export function clearNewBookDraft(): void {
  try {
    window.localStorage.removeItem(DRAFT_KEY);
  } catch {
    // Ignore unavailable storage.
  }
}
