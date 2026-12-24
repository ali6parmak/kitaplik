import * as cheerio from 'cheerio';
import {
  isDocumentAnnotation,
  type BookAnnotation,
  type DocumentAnnotation,
  type ReflowableDocument,
} from '../../shared/types';

interface NormalizedText {
  text: string;
  map: number[];
}

/** Collapse whitespace while retaining the original index of every character. */
function normalizeWithMap(raw: string): NormalizedText {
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
    text += char;
    map.push(index);
  }
  return { text, map };
}

function normalizeQuery(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function chapterTextContent(document: ReflowableDocument): string {
  const html = document.chapters[0]?.html ?? '';
  if (!html) return '';
  const $ = cheerio.load(html);
  return $('body').length > 0 ? $('body').text() : $.root().text();
}

export interface RemappedAnnotations {
  annotations: DocumentAnnotation[];
  removedAnnotations: number;
}

/**
 * Relocate highlights and notes after a Markdown/TXT source edit. A quote that
 * still exists in the new text is kept at its new character offsets (preferring
 * the occurrence nearest its old position); a quote that was edited away is
 * dropped instead of silently pointing at the wrong passage.
 */
export function remapAnnotationsForEditedDocument(
  annotations: BookAnnotation[],
  document: ReflowableDocument,
): RemappedAnnotations {
  const raw = chapterTextContent(document);
  const normalized = normalizeWithMap(raw);
  const results: Array<DocumentAnnotation | null> = annotations.map(() => null);
  let removedAnnotations = 0;
  const pending: Array<{ index: number; annotation: DocumentAnnotation; query: string }> = [];

  annotations.forEach((annotation, index) => {
    if (!isDocumentAnnotation(annotation) || annotation.chapter !== 0) {
      removedAnnotations += 1;
      return;
    }
    const query = normalizeQuery(annotation.text);
    if (!query || normalized.text.length === 0) {
      removedAnnotations += 1;
      return;
    }
    pending.push({ index, annotation, query });
  });

  // Process in reading order and keep repeated quotes from collapsing onto the
  // same occurrence. Overlapping annotations (for example a note on top of an
  // existing highlight) may share the same relocated occurrence.
  pending.sort(
    (a, b) =>
      a.annotation.start - b.annotation.start ||
      a.annotation.end - b.annotation.end ||
      a.index - b.index,
  );
  const hitsByQuery = new Map<string, number[]>();
  const usedOccurrences = new Map<string, Map<number, Array<{ start: number; end: number }>>>();

  for (const { index, annotation, query } of pending) {
    let hits = hitsByQuery.get(query);
    if (!hits) {
      hits = [];
      let from = 0;
      while (true) {
        const hit = normalized.text.indexOf(query, from);
        if (hit === -1) break;
        hits.push(hit);
        from = hit + 1;
      }
      hitsByQuery.set(query, hits);
    }
    const used = usedOccurrences.get(query) ?? new Map<number, Array<{ start: number; end: number }>>();
    usedOccurrences.set(query, used);

    let bestHit = -1;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const hit of hits) {
      const assigned = used.get(hit);
      if (
        assigned &&
        assigned.length > 0 &&
        !assigned.some(
          (range) => annotation.start < range.end && range.start < annotation.end,
        )
      ) {
        continue;
      }
      const originalStart = normalized.map[hit];
      const distance = Math.abs(originalStart - annotation.start);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestHit = hit;
      }
    }

    if (bestHit === -1) {
      removedAnnotations += 1;
      continue;
    }
    const start = normalized.map[bestHit];
    const endIndex = normalized.map[bestHit + query.length - 1];
    if (start === undefined || endIndex === undefined) {
      removedAnnotations += 1;
      continue;
    }
    const end = endIndex + 1;
    if (end <= start || end > raw.length) {
      removedAnnotations += 1;
      continue;
    }
    const assigned = used.get(bestHit) ?? [];
    assigned.push({ start: annotation.start, end: annotation.end });
    used.set(bestHit, assigned);
    results[index] = { ...annotation, chapter: 0, start, end };
  }

  return {
    annotations: results.filter(
      (annotation): annotation is DocumentAnnotation => annotation !== null,
    ),
    removedAnnotations,
  };
}
