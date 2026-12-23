import { readFile } from 'node:fs/promises';
import path from 'node:path';
import * as cheerio from 'cheerio';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import {
  MIN_GLOBAL_SEARCH_QUERY_LENGTH,
  type GlobalSearchAnnotationField,
  type GlobalSearchAnnotationResult,
  type GlobalSearchBookResult,
  type GlobalSearchContentResult,
  type GlobalSearchResponse,
  type SearchSnippet,
} from '../shared/search';
import {
  isPdfAnnotation,
  isReflowableFormat,
  type BookAnnotation,
  type BookMeta,
} from '../shared/types';
import { DOCUMENTS_DIR, PDF_DIR } from './paths';
import { toBookDetail, toBookMeta, type LibraryStore, type StoredBook } from './store';

const MAX_BOOKS = 30;
const MAX_ANNOTATIONS = 60;
const MAX_CONTENT = 60;
const MAX_CONTENT_PER_BOOK = 4;

export interface TextMatch {
  start: number;
  end: number;
}

interface SearchSegment {
  label: string;
  text: string;
  chapter?: number;
  page?: number;
}

interface CachedContent {
  key: string;
  segments: SearchSegment[];
}

const contentCache = new Map<string, CachedContent>();

export function clearSearchCache(): void {
  contentCache.clear();
}

/** Keep this folding identical to `foldForSearch` in src/lib/format.ts. */
export function foldForSearch(value: string): string {
  return value
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');
}

export function normalizeSearchQuery(value: string): string {
  return foldForSearch(value.trim().replace(/\s+/g, ' '));
}

interface FoldedText {
  text: string;
  map: number[];
}

function createFoldedText(raw: string): FoldedText {
  let text = '';
  const map: number[] = [];
  let pendingSpace = false;

  for (let index = 0; index < raw.length; index += 1) {
    const char = raw[index];
    if (/\s/.test(char)) {
      if (text.length > 0) pendingSpace = true;
      continue;
    }
    if (pendingSpace) {
      text += ' ';
      map.push(index);
      pendingSpace = false;
    }
    const folded = foldForSearch(char);
    for (const outputChar of folded) {
      text += outputChar;
      map.push(index);
    }
  }
  return { text, map };
}

export function findTextMatches(raw: string, normalizedQuery: string): TextMatch[] {
  if (!normalizedQuery) return [];
  const haystack = createFoldedText(raw);
  if (!haystack.text) return [];

  const matches: TextMatch[] = [];
  let from = 0;
  while (from <= haystack.text.length - normalizedQuery.length) {
    const hit = haystack.text.indexOf(normalizedQuery, from);
    if (hit === -1) break;
    const start = haystack.map[hit];
    const endIndex = haystack.map[hit + normalizedQuery.length - 1];
    if (start !== undefined && endIndex !== undefined && endIndex + 1 > start) {
      matches.push({ start, end: endIndex + 1 });
    }
    from = hit + Math.max(1, normalizedQuery.length);
  }
  return matches;
}

export function makeSearchSnippet(
  raw: string,
  start: number,
  end: number,
  context = 72,
): SearchSnippet {
  const beforeStart = Math.max(0, start - context);
  const afterEnd = Math.min(raw.length, end + context);
  const before =
    (beforeStart > 0 ? '… ' : '') +
    raw.slice(beforeStart, start).replace(/\s+/g, ' ').trimStart();
  const match = raw.slice(start, end).replace(/\s+/g, ' ');
  const after =
    raw.slice(end, afterEnd).replace(/\s+/g, ' ').trimEnd() +
    (afterEnd < raw.length ? ' …' : '');
  return { before, match, after };
}

function htmlToText(html: string): string {
  if (!html) return '';
  const $ = cheerio.load(html);
  return $('body').length > 0 ? $('body').text() : $.root().text();
}

function contentCacheKey(book: StoredBook): string {
  return [
    book.format,
    book.updatedAt,
    book.fileHash ?? '',
    book.pdfFile ?? '',
    book.sourceFile ?? '',
  ].join('|');
}

async function extractPdfSegments(book: StoredBook): Promise<SearchSegment[]> {
  if (!book.pdfFile) return [];
  try {
    const filePath = path.join(PDF_DIR, path.basename(book.pdfFile));
    const buffer = await readFile(filePath);
    const loadingTask = pdfjs.getDocument({
      data: new Uint8Array(buffer),
      useSystemFonts: true,
      disableFontFace: true,
      verbosity: 0,
    });
    try {
      const pdf = await loadingTask.promise;
      const segments: SearchSegment[] = [];
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
        const page = await pdf.getPage(pageNumber);
        const content = await page.getTextContent();
        const text = content.items
          .map((item) => ('str' in item ? item.str : ''))
          .join(' ');
        segments.push({
          page: pageNumber,
          label: `Sayfa ${pageNumber}`,
          text,
        });
      }
      return segments;
    } finally {
      await loadingTask.destroy().catch(() => undefined);
    }
  } catch (error) {
    console.warn('[kitaplik] PDF metni aranamadı:', book.title, error);
    return [];
  }
}

async function extractReflowableSegments(book: StoredBook): Promise<SearchSegment[]> {
  try {
    const filePath = path.join(DOCUMENTS_DIR, `${path.basename(book.id)}.json`);
    const parsed = JSON.parse(await readFile(filePath, 'utf8')) as {
      chapters?: unknown;
    };
    if (!Array.isArray(parsed.chapters)) return [];
    const segments: SearchSegment[] = [];
    parsed.chapters.forEach((candidate, index) => {
      if (typeof candidate !== 'object' || candidate === null) return;
      const chapter = candidate as { title?: unknown; html?: unknown };
      segments.push({
        chapter: index,
        label:
          typeof chapter.title === 'string' && chapter.title.trim()
            ? chapter.title.trim()
            : `Bölüm ${index + 1}`,
        text: htmlToText(typeof chapter.html === 'string' ? chapter.html : ''),
      });
    });
    return segments;
  } catch {
    return [];
  }
}

async function loadContentSegments(book: StoredBook): Promise<SearchSegment[]> {
  const key = contentCacheKey(book);
  const cached = contentCache.get(book.id);
  if (cached && cached.key === key) return cached.segments;

  let segments: SearchSegment[] = [];
  if (book.format === 'pdf') {
    segments = await extractPdfSegments(book);
  } else if (isReflowableFormat(book.format)) {
    segments = await extractReflowableSegments(book);
  } else if (book.format === 'written') {
    segments = [
      {
        label: 'Kendi kitabın',
        text: htmlToText(book.content ?? ''),
      },
    ];
  }

  contentCache.set(book.id, { key, segments });
  return segments;
}

function annotationLocation(
  annotation: BookAnnotation,
  segments: SearchSegment[],
): string {
  if (isPdfAnnotation(annotation)) return `Sayfa ${annotation.page}`;
  const chapter = segments.find((segment) => segment.chapter === annotation.chapter);
  return chapter?.label ?? `Bölüm ${annotation.chapter + 1}`;
}

function bookMatchedFields(book: BookMeta, foldedQuery: string): string[] {
  const fields: string[] = [];
  if (foldForSearch(book.title).includes(foldedQuery)) fields.push('Başlık');
  if (book.author && foldForSearch(book.author).includes(foldedQuery)) {
    fields.push('Yazar');
  }
  for (const tag of book.tags) {
    if (foldForSearch(tag).includes(foldedQuery)) fields.push(`Etiket: ${tag}`);
  }
  return fields;
}

export async function searchLibrary(
  store: Pick<LibraryStore, 'list' | 'listLibraries'>,
  rawQuery: string,
): Promise<GlobalSearchResponse> {
  const query = rawQuery.trim().replace(/\s+/g, ' ');
  const foldedQuery = normalizeSearchQuery(query);
  const empty: GlobalSearchResponse = {
    query,
    books: [],
    annotations: [],
    content: [],
    totals: { books: 0, annotations: 0, content: 0 },
  };
  if (foldedQuery.length < MIN_GLOBAL_SEARCH_QUERY_LENGTH) return empty;

  const libraryNames = new Map(
    store.listLibraries().map((library) => [library.id, library.name]),
  );
  const books: GlobalSearchBookResult[] = [];
  const annotations: GlobalSearchAnnotationResult[] = [];
  const content: GlobalSearchContentResult[] = [];
  let bookTotal = 0;
  let annotationTotal = 0;
  let contentTotal = 0;

  for (const stored of store.list()) {
    const book = toBookMeta(stored);
    const libraryName = libraryNames.get(book.libraryId) ?? 'Genel';

    const matchedFields = bookMatchedFields(book, foldedQuery);
    if (matchedFields.length > 0) {
      bookTotal += 1;
      if (books.length < MAX_BOOKS) {
        books.push({ book, libraryName, matchedFields });
      }
    }

    const segments = await loadContentSegments(stored);
    let bookContentCount = 0;
    for (const annotation of toBookDetail(stored).annotations) {
      const textMatches = findTextMatches(annotation.text, foldedQuery);
      const noteMatches = annotation.note
        ? findTextMatches(annotation.note, foldedQuery)
        : [];
      if (textMatches.length === 0 && noteMatches.length === 0) continue;

      annotationTotal += 1;
      if (annotations.length >= MAX_ANNOTATIONS) continue;

      const fields: GlobalSearchAnnotationField[] = [];
      if (textMatches.length > 0) fields.push('text');
      if (noteMatches.length > 0) fields.push('note');
      const textMatch = textMatches[0];
      const noteMatch = noteMatches[0];
      annotations.push({
        book,
        libraryName,
        annotation,
        locationLabel: annotationLocation(annotation, segments),
        matchedFields: fields,
        textSnippet: textMatch
          ? makeSearchSnippet(annotation.text, textMatch.start, textMatch.end, 60)
          : null,
        noteSnippet:
          noteMatch && annotation.note
            ? makeSearchSnippet(annotation.note, noteMatch.start, noteMatch.end, 60)
            : null,
      });
    }

    for (const segment of segments) {
      const matches = findTextMatches(segment.text, foldedQuery);
      for (const match of matches) {
        contentTotal += 1;
        if (content.length >= MAX_CONTENT || bookContentCount >= MAX_CONTENT_PER_BOOK) {
          continue;
        }
        content.push({
          book,
          libraryName,
          locationLabel: segment.label,
          chapter: segment.chapter,
          page: segment.page,
          start: segment.chapter !== undefined ? match.start : undefined,
          end: segment.chapter !== undefined ? match.end : undefined,
          snippet: makeSearchSnippet(segment.text, match.start, match.end),
        });
        bookContentCount += 1;
      }
    }
  }

  return {
    query,
    books,
    annotations,
    content,
    totals: {
      books: bookTotal,
      annotations: annotationTotal,
      content: contentTotal,
    },
  };
}
