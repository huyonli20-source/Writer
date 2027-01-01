import { getCodexScanConfig } from '../engines/codexScanner';
import type { CodexCategory, CodexEntry } from '../types/database';

export interface TextRange {
  start: number;
  end: number;
}

export interface CodexHighlightSpan {
  start: number;
  end: number;
  text: string;
  entryId: string;
  entryCode: string;
  entryName: string;
  category: CodexCategory;
}

function escapeRegExp(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function rangesOverlap(a: TextRange, b: TextRange): boolean {
  return a.start < b.end && b.start < a.end;
}

function computeExcludedTermRanges(
  text: string,
  excludeTerms: string[],
  flags: string,
): TextRange[] {
  const ranges: TextRange[] = [];
  for (const rawEx of excludeTerms) {
    const ex = rawEx.trim();
    if (!ex) continue;
    try {
      const rx = new RegExp(escapeRegExp(ex), flags);
      let m: RegExpExecArray | null;
      while ((m = rx.exec(text)) !== null) {
        if (m[0].length === 0) {
          rx.lastIndex += 1;
          continue;
        }
        ranges.push({ start: m.index, end: m.index + m[0].length });
      }
    } catch {
      // Ignore invalid exclude pattern
    }
  }
  return ranges;
}

/**
 * Pure TypeScript scanner (0 DOM dependency) that finds non-overlapping Codex
 * entity mentions in manuscript text while respecting:
 * - active/dormant entities only (skips archived, relationship, REL_MATRIX)
 * - getCodexScanConfig smart-case & exclude_terms rules
 * - Unicode Vietnamese word boundaries (?<![\p{L}\p{N}])...(?![\p{L}\p{N}])
 * - Tier-1 Linter priority (drops any span overlapping `excludedRanges`)
 * - Longest-match-first conflict resolution between Codex entries
 */
export function findCodexSpansInText(
  text: string,
  codexEntries: CodexEntry[],
  excludedRanges: TextRange[] = [],
): CodexHighlightSpan[] {
  if (!text || codexEntries.length === 0) return [];

  const candidates: CodexHighlightSpan[] = [];

  for (const entry of codexEntries) {
    if (
      entry.status === 'archived' ||
      entry.category === 'relationship' ||
      entry.code.trim().toUpperCase() === 'REL_MATRIX'
    ) {
      continue;
    }

    const config = getCodexScanConfig(entry);
    const flags = config.case_sensitive ? 'gu' : 'giu';
    const seenTerms = new Set<string>();
    const rawTerms = [entry.name, ...(entry.aliases ?? [])];

    const terms: string[] = [];
    for (const raw of rawTerms) {
      if (typeof raw !== 'string') continue;
      const trimmed = raw.trim();
      if (trimmed.length < 2) continue;
      const dedupeKey = config.case_sensitive ? trimmed : trimmed.toLowerCase();
      if (seenTerms.has(dedupeKey)) continue;
      seenTerms.add(dedupeKey);
      terms.push(trimmed);
    }

    if (terms.length === 0) continue;

    const termExcludedRanges =
      config.exclude_terms.length > 0
        ? computeExcludedTermRanges(text, config.exclude_terms, flags)
        : [];

    for (const term of terms) {
      let rx: RegExp;
      try {
        rx = new RegExp(
          `(?<![\\p{L}\\p{N}])${escapeRegExp(term)}(?![\\p{L}\\p{N}])`,
          flags,
        );
      } catch {
        continue;
      }

      let match: RegExpExecArray | null;
      while ((match = rx.exec(text)) !== null) {
        if (match[0].length === 0) {
          rx.lastIndex += 1;
          continue;
        }
        const start = match.index;
        const end = start + match[0].length;
        const spanRange: TextRange = { start, end };

        // Respect entry-level exclude_terms (e.g. "phương Bắc")
        const insideEntryExclude = termExcludedRanges.some(
          (ex) => start >= ex.start && end <= ex.end,
        );
        if (insideEntryExclude) continue;

        // Tier-1 Linter always wins: never overlap excludedRanges
        if (excludedRanges.some((ex) => rangesOverlap(spanRange, ex))) {
          continue;
        }

        candidates.push({
          start,
          end,
          text: match[0],
          entryId: entry.id,
          entryCode: entry.code,
          entryName: entry.name,
          category: entry.category,
        });
      }
    }
  }

  if (candidates.length === 0) return [];

  // Longest match wins, then earliest start position
  candidates.sort((a, b) => {
    const lenDiff = (b.end - b.start) - (a.end - a.start);
    if (lenDiff !== 0) return lenDiff;
    if (a.start !== b.start) return a.start - b.start;
    return a.entryCode.localeCompare(b.entryCode);
  });

  const accepted: CodexHighlightSpan[] = [];
  for (const cand of candidates) {
    if (accepted.some((existing) => rangesOverlap(cand, existing))) {
      continue;
    }
    accepted.push(cand);
  }

  // Sort ascending by start for single-pass linear rendering
  accepted.sort((a, b) => a.start - b.start);
  return accepted;
}
