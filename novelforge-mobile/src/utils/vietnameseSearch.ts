const COMBINING_MARKS_RX = /[\u0300-\u036f]/g;
const COMBINING_ONLY_RX = /^[\u0300-\u036f]+$/;

export interface FoldedTextMap {
  folded: string;
  startMap: number[];
  endMap: number[];
}

export interface VietnameseSearchRange {
  start: number;
  end: number;
}

/**
 * Returns true if `s` contains explicit Vietnamese diacritics:
 * either `đ`/`Đ` or any combining mark after NFD decomposition.
 */
export function hasVietnameseDiacritics(s: string): boolean {
  if (!s) return false;
  if (/[đĐ]/.test(s)) return true;
  return /[\u0300-\u036f]/.test(s.normalize('NFD'));
}

/**
 * Folds Vietnamese characters to ASCII-like base letters:
 * handles `đ -> d`, `Đ -> D` (or `d` when `!caseSensitive`), decomposes NFD,
 * and removes combining diacritical marks.
 */
export function foldVietnamese(s: string, options?: { caseSensitive?: boolean }): string {
  if (!s) return '';
  const caseSensitive = Boolean(options?.caseSensitive);
  let out = s.normalize('NFD').replace(COMBINING_MARKS_RX, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
  if (!caseSensitive) {
    out = out.toLowerCase();
  }
  return out;
}

/**
 * Folds a string while keeping an exact UTF-16 offset map back to the original string `s`.
 * Handles both NFC ("Đêm") and NFD ("De\u0302m") so combining marks extend the preceding
 * character's `endMap` entry and highlights/replacements never leave orphan combining marks.
 */
export function foldedWithMap(
  s: string,
  options?: { caseSensitive?: boolean },
): FoldedTextMap {
  const caseSensitive = Boolean(options?.caseSensitive);
  const startMap: number[] = [];
  const endMap: number[] = [];
  let folded = '';

  let i = 0;
  while (i < s.length) {
    const cp = s.codePointAt(i);
    const step = cp !== undefined && cp > 0xffff ? 2 : 1;
    const ch = s.slice(i, i + step);

    // Combining mark following a base character in NFD: extend previous endMap only.
    if (COMBINING_ONLY_RX.test(ch) && endMap.length > 0) {
      endMap[endMap.length - 1] = i + step;
      i += step;
      continue;
    }

    const foldedUnit = foldVietnamese(ch, { caseSensitive });
    for (let k = 0; k < foldedUnit.length; k += 1) {
      folded += foldedUnit[k];
      startMap.push(i);
      endMap.push(i + step);
    }

    i += step;
  }

  return { folded, startMap, endMap };
}

/**
 * Normalizes a string to NFC while preserving an exact UTF-16 offset map back to `s`,
 * allowing Smart Diacritics exact-accent searches to match cleanly across NFC/NFD inputs.
 */
function nfcWithMap(
  s: string,
  options?: { caseSensitive?: boolean },
): FoldedTextMap {
  const caseSensitive = Boolean(options?.caseSensitive);
  const startMap: number[] = [];
  const endMap: number[] = [];
  let folded = '';

  let i = 0;
  while (i < s.length) {
    const cp = s.codePointAt(i);
    let step = cp !== undefined && cp > 0xffff ? 2 : 1;
    let end = i + step;
    while (end < s.length) {
      const nextCp = s.codePointAt(end);
      const nextStep = nextCp !== undefined && nextCp > 0xffff ? 2 : 1;
      if (COMBINING_ONLY_RX.test(s.slice(end, end + nextStep))) {
        end += nextStep;
      } else {
        break;
      }
    }
    const cluster = s.slice(i, end).normalize('NFC');
    const unit = caseSensitive ? cluster : cluster.toLowerCase();
    for (let k = 0; k < unit.length; k += 1) {
      folded += unit[k];
      startMap.push(i);
      endMap.push(end);
    }
    i = end;
  }

  return { folded, startMap, endMap };
}

/**
 * Smart Diacritics substring check for Vietnamese list filtering:
 * - Empty query -> true
 * - Query WITH diacritics -> exact accent match (NFC + lowercase)
 * - Query WITHOUT diacritics -> accent-insensitive match (folded, including đ/Đ)
 */
export function includesVietnamese(haystack: string, query: string): boolean {
  const q = query.trim();
  if (!q) return true;
  if (!haystack) return false;
  if (hasVietnameseDiacritics(q)) {
    return haystack.normalize('NFC').toLowerCase().includes(q.normalize('NFC').toLowerCase());
  }
  return foldVietnamese(haystack).includes(foldVietnamese(q));
}

/**
 * Finds all non-overlapping occurrences of `query` inside `text`.
 * - When `accentInsensitive !== true`: standard verbatim literal search.
 * - When `accentInsensitive === true`: Smart Diacritics —
 *   exact-accent match if `query` contains diacritics;
 *   accent-insensitive (including đ/Đ and NFD/NFC safe offset mapping) otherwise.
 */
export function findVietnameseOccurrences(
  text: string,
  query: string,
  options?: { caseSensitive?: boolean; accentInsensitive?: boolean },
): VietnameseSearchRange[] {
  if (!text || query.length === 0) return [];
  const caseSensitive = Boolean(options?.caseSensitive);
  const accentInsensitive = Boolean(options?.accentInsensitive);

  if (!accentInsensitive) {
    const haystack = caseSensitive ? text : text.toLowerCase();
    const needle = caseSensitive ? query : query.toLowerCase();
    if (needle.length === 0) return [];
    const matches: VietnameseSearchRange[] = [];
    let pos = 0;
    while (pos <= haystack.length - needle.length) {
      const idx = haystack.indexOf(needle, pos);
      if (idx === -1) break;
      matches.push({ start: idx, end: idx + query.length });
      pos = idx + query.length;
    }
    return matches;
  }

  if (hasVietnameseDiacritics(query)) {
    const { folded, startMap, endMap } = nfcWithMap(text, { caseSensitive });
    const needleRaw = query.normalize('NFC');
    const needle = caseSensitive ? needleRaw : needleRaw.toLowerCase();
    if (!needle) return [];
    const matches: VietnameseSearchRange[] = [];
    let pos = 0;
    while (pos <= folded.length - needle.length) {
      const idx = folded.indexOf(needle, pos);
      if (idx === -1) break;
      matches.push({
        start: startMap[idx],
        end: endMap[idx + needle.length - 1],
      });
      pos = idx + needle.length;
    }
    return matches;
  }

  const { folded, startMap, endMap } = foldedWithMap(text, { caseSensitive });
  const needle = foldVietnamese(query, { caseSensitive });
  if (!needle) return [];

  const matches: VietnameseSearchRange[] = [];
  let pos = 0;
  while (pos <= folded.length - needle.length) {
    const idx = folded.indexOf(needle, pos);
    if (idx === -1) break;
    matches.push({
      start: startMap[idx],
      end: endMap[idx + needle.length - 1],
    });
    pos = idx + needle.length;
  }
  return matches;
}
