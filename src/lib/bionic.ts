export const BIONIC_WORD_RATIO = 0.45;

/**
 * Split a word into grapheme-like units without breaking combining marks
 * away from their base letter (important for diacritics).
 */
export function splitGraphemes(word: string): string[] {
  const graphemes: string[] = [];
  for (const char of word) {
    if (/\p{M}/u.test(char) && graphemes.length > 0) {
      graphemes[graphemes.length - 1] += char;
    } else {
      graphemes.push(char);
    }
  }
  return graphemes;
}

export interface BionicWordParts {
  lead: string;
  rest: string;
}

/**
 * Bionic reading: bold the opening share of each word while leaving the
 * remaining letters as normal text. Single-letter words stay fully bold.
 */
export function splitBionicWord(
  word: string,
  ratio = BIONIC_WORD_RATIO,
): BionicWordParts {
  const graphemes = splitGraphemes(word);
  if (graphemes.length === 0) return { lead: '', rest: '' };
  const safeRatio = Math.min(0.8, Math.max(0.1, ratio));
  const leadCount = Math.max(
    1,
    Math.min(graphemes.length, Math.ceil(graphemes.length * safeRatio)),
  );
  return {
    lead: graphemes.slice(0, leadCount).join(''),
    rest: graphemes.slice(leadCount).join(''),
  };
}
