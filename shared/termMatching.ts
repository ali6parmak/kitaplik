import {
  normalizeTrackedTermText,
  type AnnotationColor,
  type TrackedTerm,
} from './types';

export interface TrackedTermMatch {
  start: number;
  end: number;
  termId: string;
  color: AnnotationColor;
  text: string;
}

export const DEFAULT_MAX_TERM_MATCHES = 600;

const WORD_CHARACTER = /[\p{L}\p{N}]/u;

function foldCharacter(character: string): string {
  return character
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');
}

/** Fold a tracked term the same way text is folded for matching. */
export function normalizeTrackedTermKey(value: string): string {
  return foldCharacters(normalizeTrackedTermText(value));
}

function foldCharacters(value: string): string {
  let folded = '';
  let pendingSpace = false;
  for (const character of value) {
    if (/\s/.test(character)) {
      if (folded.length > 0) pendingSpace = true;
      continue;
    }
    if (pendingSpace) {
      folded += ' ';
      pendingSpace = false;
    }
    folded += foldCharacter(character);
  }
  return folded;
}

function foldTextWithMap(rawText: string): { folded: string; map: number[] } {
  let folded = '';
  const map: number[] = [];
  let pendingSpace = false;
  for (let index = 0; index < rawText.length; index += 1) {
    const character = rawText[index];
    if (/\s/.test(character)) {
      if (folded.length > 0) pendingSpace = true;
      continue;
    }
    if (pendingSpace) {
      folded += ' ';
      map.push(index);
      pendingSpace = false;
    }
    const part = foldCharacter(character);
    for (let offset = 0; offset < part.length; offset += 1) {
      folded += part[offset];
      map.push(index);
    }
  }
  return { folded, map };
}

/**
 * Find whole-word, Turkish-aware case-insensitive matches for tracked terms.
 * Longer terms win when two phrases overlap; at most `limit` matches are
 * returned in raw-text order.
 */
export function findTrackedTermMatches(
  rawText: string,
  terms: readonly TrackedTerm[],
  limit = DEFAULT_MAX_TERM_MATCHES,
): TrackedTermMatch[] {
  if (!rawText || terms.length === 0 || limit <= 0) return [];
  const { folded, map } = foldTextWithMap(rawText);
  if (!folded) return [];

  const queries = terms
    .map((term, termIndex) => ({
      term,
      termIndex,
      query: normalizeTrackedTermKey(term.text),
    }))
    .filter(({ query }) => query.length > 0)
    .sort(
      (a, b) =>
        b.query.length - a.query.length ||
        a.termIndex - b.termIndex,
    );

  const occupied = new Uint8Array(folded.length);
  const matches: TrackedTermMatch[] = [];

  for (const { term, query } of queries) {
    if (matches.length >= limit) break;
    const checkStart = WORD_CHARACTER.test(query[0]);
    const checkEnd = WORD_CHARACTER.test(query[query.length - 1]);
    let from = 0;
    while (matches.length < limit) {
      const hit = folded.indexOf(query, from);
      if (hit === -1) break;
      from = hit + 1;

      if (checkStart && hit > 0 && WORD_CHARACTER.test(folded[hit - 1])) {
        continue;
      }
      const end = hit + query.length;
      if (checkEnd && end < folded.length && WORD_CHARACTER.test(folded[end])) {
        continue;
      }
      let overlaps = false;
      for (let index = hit; index < end; index += 1) {
        if (occupied[index]) {
          overlaps = true;
          break;
        }
      }
      if (overlaps) continue;

      const rawStart = map[hit];
      const rawEnd = map[end - 1];
      if (rawStart === undefined || rawEnd === undefined) continue;
      for (let index = hit; index < end; index += 1) occupied[index] = 1;
      matches.push({
        start: rawStart,
        end: rawEnd + 1,
        termId: term.id,
        color: term.color,
        text: term.text,
      });
    }
  }

  return matches.sort((a, b) => a.start - b.start);
}
