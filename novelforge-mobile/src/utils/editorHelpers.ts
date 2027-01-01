export const WORD_COUNT_MIN_TARGET = 1500;
export const WORD_COUNT_MAX_TARGET = 2000;
export const DEFAULT_CHAPTER_PREMISE = 'Khởi tạo nhịp mới từ đề cương.';

export type WordGoalState = 'empty' | 'below' | 'optimal' | 'over';

export interface WordGoalStatus {
  state: WordGoalState;
  progressPct: number;
  minMarkerPct: number;
  remainingToMin: number;
  overMaxBy: number;
  label: string;
}

export function getWordGoalStatus(
  wordCount: number,
  minTarget = WORD_COUNT_MIN_TARGET,
  maxTarget = WORD_COUNT_MAX_TARGET,
): WordGoalStatus {
  const safeCount = Number.isFinite(wordCount) ? Math.max(0, Math.floor(wordCount)) : 0;
  const safeMax = Math.max(1, maxTarget);
  const safeMin = Math.min(Math.max(0, minTarget), safeMax);
  const progressPct = Math.min(100, Math.max(0, Math.round((safeCount / safeMax) * 100)));
  const minMarkerPct = Math.round((safeMin / safeMax) * 100);

  if (safeCount <= 0) {
    return {
      state: 'empty',
      progressPct,
      minMarkerPct,
      remainingToMin: safeMin,
      overMaxBy: 0,
      label: `Mục tiêu ${safeMin.toLocaleString('vi-VN')}–${safeMax.toLocaleString('vi-VN')} chữ`,
    };
  }

  if (safeCount < safeMin) {
    const remainingToMin = safeMin - safeCount;
    return {
      state: 'below',
      progressPct,
      minMarkerPct,
      remainingToMin,
      overMaxBy: 0,
      label: `Còn ${remainingToMin.toLocaleString('vi-VN')} chữ đạt mốc`,
    };
  }

  if (safeCount <= safeMax) {
    return {
      state: 'optimal',
      progressPct,
      minMarkerPct,
      remainingToMin: 0,
      overMaxBy: 0,
      label: 'Đạt chuẩn đăng',
    };
  }

  const overMaxBy = safeCount - safeMax;
  return {
    state: 'over',
    progressPct,
    minMarkerPct,
    remainingToMin: 0,
    overMaxBy,
    label: `Vượt +${overMaxBy.toLocaleString('vi-VN')} chữ`,
  };
}

export function mergeChapterPremise(
  currentPremise: string | undefined,
  incomingText: string,
  mode: 'append' | 'replace',
): string {
  const cleanIncoming = incomingText.trim();
  const cleanCurrent = (currentPremise ?? '').trim();

  if (!cleanIncoming) {
    return cleanCurrent;
  }

  if (mode === 'replace') {
    return cleanIncoming;
  }

  if (!cleanCurrent || cleanCurrent === DEFAULT_CHAPTER_PREMISE) {
    return cleanIncoming;
  }

  return `${cleanCurrent}\n\n${cleanIncoming}`;
}

import { findVietnameseOccurrences } from './vietnameseSearch';

export interface TextMatchRange {
  start: number;
  end: number;
}

/**
 * Finds all non-overlapping literal occurrences of `query` inside `text`.
 * Avoids RegExp so special characters like `[`, `(`, `*` are matched safely verbatim.
 * Set `accentInsensitive: true` to enable Vietnamese Smart Diacritics matching.
 */
export function findTextOccurrences(
  text: string,
  query: string,
  options?: { caseSensitive?: boolean; accentInsensitive?: boolean },
): TextMatchRange[] {
  if (!text || query.length === 0) return [];
  if (options?.accentInsensitive) {
    return findVietnameseOccurrences(text, query, options);
  }
  const caseSensitive = Boolean(options?.caseSensitive);
  const haystack = caseSensitive ? text : text.toLowerCase();
  const needle = caseSensitive ? query : query.toLowerCase();
  if (needle.length === 0) return [];

  const matches: TextMatchRange[] = [];
  let pos = 0;
  while (pos <= haystack.length - needle.length) {
    const idx = haystack.indexOf(needle, pos);
    if (idx === -1) break;
    matches.push({ start: idx, end: idx + query.length });
    pos = idx + query.length;
  }
  return matches;
}

export function replaceOccurrenceAt(
  text: string,
  match: TextMatchRange,
  replacement: string,
): string {
  if (match.start < 0 || match.end > text.length || match.start >= match.end) {
    return text;
  }
  return `${text.slice(0, match.start)}${replacement}${text.slice(match.end)}`;
}

/**
 * Replaces all literal occurrences in a single left-to-right pass so a replacement
 * containing `query` (e.g. "An" -> "An Nhiên") can never cause an infinite loop.
 */
export function replaceAllOccurrences(
  text: string,
  query: string,
  replacement: string,
  options?: { caseSensitive?: boolean; accentInsensitive?: boolean },
): { text: string; count: number } {
  const matches = findTextOccurrences(text, query, options);
  if (matches.length === 0) {
    return { text, count: 0 };
  }
  let out = '';
  let cursor = 0;
  for (const m of matches) {
    out += text.slice(cursor, m.start);
    out += replacement;
    cursor = m.end;
  }
  out += text.slice(cursor);
  return { text: out, count: matches.length };
}
