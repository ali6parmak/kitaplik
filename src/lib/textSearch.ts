export interface TextMatch {
  start: number;
  end: number;
  before: string;
  match: string;
  after: string;
}

function foldChar(value: string): string {
  return value
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');
}

export function foldQuery(value: string): string {
  return value
    .trim()
    .split(/\s+/)
    .map((part) => foldChar(part))
    .join(' ')
    .trim();
}

/** Fold text for Turkish-aware matching while retaining source indexes. */
export function foldTextWithMap(text: string): { folded: string; map: number[] } {
  let folded = '';
  const map: number[] = [];
  let pendingSpace = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (/\s/.test(char)) {
      if (folded.length > 0) pendingSpace = true;
      continue;
    }
    if (pendingSpace) {
      folded += ' ';
      map.push(index);
      pendingSpace = false;
    }
    const part = foldChar(char);
    for (let offset = 0; offset < part.length; offset += 1) {
      folded += part[offset];
      map.push(index);
    }
  }
  return { folded, map };
}

export function findTextMatches(
  rawText: string,
  foldedQuery: string,
  maxMatches: number,
): TextMatch[] {
  if (!foldedQuery || rawText.length === 0) return [];
  const { folded, map } = foldTextWithMap(rawText);
  const matches: TextMatch[] = [];
  let fromIndex = 0;

  while (matches.length < maxMatches) {
    const hit = folded.indexOf(foldedQuery, fromIndex);
    if (hit === -1) break;
    const start = map[hit];
    const endIndex = map[hit + foldedQuery.length - 1];
    if (start !== undefined && endIndex !== undefined) {
      const end = endIndex + 1;
      matches.push({
        start,
        end,
        before: rawText
          .slice(Math.max(0, start - 70), start)
          .replace(/\s+/g, ' ')
          .trim(),
        match: rawText.slice(start, end).replace(/\s+/g, ' ').trim(),
        after: rawText
          .slice(end, Math.min(rawText.length, end + 110))
          .replace(/\s+/g, ' ')
          .trim(),
      });
    }
    fromIndex = hit + Math.max(1, foldedQuery.length);
  }
  return matches;
}
