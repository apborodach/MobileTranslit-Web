import type { GlossaryMatchSpan, GlossaryTermDoc, TextRange } from '../types/models';

const WORD_CHAR_REGEX = /[\p{L}\p{N}_]/u;

function isWordChar(ch: string): boolean {
  return WORD_CHAR_REGEX.test(ch);
}

/**
 * Находит непересекающиеся совпадения терминов глоссария без учёта регистра с проверкой границ слова.
 * Более длинные фразы имеют приоритет над короткими; диапазоны игровых тегов автоматически пропускаются.
 */
export function findGlossaryMatches(
  text: string,
  terms: GlossaryTermDoc[],
  excludedRanges: TextRange[] = []
): GlossaryMatchSpan[] {
  if (!text.trim() || terms.length === 0) return [];

  const sortedTerms = terms
    .filter((t) => t.term.trim().length > 0)
    .sort((a, b) => b.term.trim().length - a.term.trim().length);

  if (sortedTerms.length === 0) return [];

  const textLower = text.toLowerCase();
  const occupied = new Uint8Array(text.length);

  for (const range of excludedRanges) {
    const s = Math.max(0, Math.min(text.length, range.start));
    const e = Math.max(0, Math.min(text.length, range.end));
    for (let i = s; i < e; i++) occupied[i] = 1;
  }

  const matches: GlossaryMatchSpan[] = [];

  for (const termDoc of sortedTerms) {
    const needle = termDoc.term.trim().toLowerCase();
    if (!needle || needle.length > textLower.length) continue;

    let searchFrom = 0;
    while (searchFrom <= textLower.length - needle.length) {
      const idx = textLower.indexOf(needle, searchFrom);
      if (idx < 0) break;

      const end = idx + needle.length;
      const startOk = idx === 0 || !isWordChar(text[idx - 1]);
      const endOk = end === text.length || !isWordChar(text[end]);

      let busy = false;
      if (startOk && endOk) {
        for (let i = idx; i < end; i++) {
          if (occupied[i]) {
            busy = true;
            break;
          }
        }
      }

      if (startOk && endOk && !busy) {
        for (let i = idx; i < end; i++) occupied[i] = 1;
        matches.push({ start: idx, end, termDoc });
        searchFrom = end;
      } else {
        searchFrom = idx + 1;
      }
    }
  }

  return matches.sort((a, b) => a.start - b.start);
}
