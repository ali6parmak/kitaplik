import type { BookAnnotation, BookMeta } from './types';

export const MIN_GLOBAL_SEARCH_QUERY_LENGTH = 2;

export interface SearchSnippet {
  before: string;
  match: string;
  after: string;
}

export interface GlobalSearchBookResult {
  book: BookMeta;
  libraryName: string;
  matchedFields: string[];
}

export type GlobalSearchAnnotationField = 'text' | 'note';

export interface GlobalSearchAnnotationResult {
  book: BookMeta;
  libraryName: string;
  annotation: BookAnnotation;
  locationLabel: string;
  matchedFields: GlobalSearchAnnotationField[];
  textSnippet: SearchSnippet | null;
  noteSnippet: SearchSnippet | null;
}

export interface GlobalSearchContentResult {
  book: BookMeta;
  libraryName: string;
  locationLabel: string;
  chapter?: number;
  page?: number;
  start?: number;
  end?: number;
  snippet: SearchSnippet;
}

export interface GlobalSearchResponse {
  query: string;
  books: GlobalSearchBookResult[];
  annotations: GlobalSearchAnnotationResult[];
  content: GlobalSearchContentResult[];
  totals: {
    books: number;
    annotations: number;
    content: number;
  };
}
