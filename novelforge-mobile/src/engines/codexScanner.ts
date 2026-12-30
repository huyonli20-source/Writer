import type { CodexEntry, CodexScanConfig, CodexTrackingMode } from '../types/database';
import type { CodexScanMatchItem, CodexScanMatchReason, CodexScanTrace } from '../types/pipeline';
import { estimateTokensAccurate } from '../utils/tokenCounter';

const DEFAULT_TOKEN_BUDGET = 4500;
const DEFAULT_PRIORITY = 50;

const REASON_WEIGHT: Record<CodexScanMatchReason, number> = {
  pinned: 4,
  outline: 3,
  always: 2,
  direct: 1,
  linked: 0,
};

function escapeRegExp(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeCodeKey(raw: string): string {
  return raw.trim().toUpperCase();
}

function isIgnoredEntry(entry: CodexEntry): boolean {
  return (
    entry.status === 'archived' ||
    entry.category === 'relationship' ||
    normalizeCodeKey(entry.code) === 'REL_MATRIX'
  );
}

export function isLawEntry(entry: CodexEntry): boolean {
  return entry.category === 'mechanic_law' || /^LAW_/i.test(entry.code.trim());
}

function estimateCodexEntryTokens(entry: CodexEntry): number {
  const combined =
    (entry.name || '') +
    (entry.public_layer || '') +
    (entry.current_state || '') +
    (entry.voice_speech || '') +
    (entry.secret_layer || '');
  return estimateTokensAccurate(combined);
}

/**
 * Safely reads scan configuration from CodexEntry.metadata with clean defaults.
 */
export function getCodexScanConfig(entry: CodexEntry): Required<CodexScanConfig> {
  const meta = (entry.metadata ?? {}) as Record<string, unknown>;

  const rawMode = meta.tracking_mode;
  const tracking_mode: CodexTrackingMode =
    rawMode === 'always' || rawMode === 'manual' || rawMode === 'tracked'
      ? rawMode
      : 'tracked';

  const trimmedName = (entry.name || '').trim();
  const isShortSingleWord =
    !trimmedName.includes(' ') && trimmedName.length >= 2 && trimmedName.length <= 6;
  const case_sensitive =
    typeof meta.case_sensitive === 'boolean'
      ? meta.case_sensitive
      : !isLawEntry(entry) && isShortSingleWord;

  const exclude_terms = Array.isArray(meta.exclude_terms)
    ? Array.from(
        new Set(
          meta.exclude_terms
            .filter((t): t is string => typeof t === 'string')
            .map((t) => t.trim())
            .filter(Boolean),
        ),
      )
    : [];

  const selfCodeUpper = normalizeCodeKey(entry.code || '');
  const linked_codes = Array.isArray(meta.linked_codes)
    ? Array.from(
        new Set(
          meta.linked_codes
            .filter((c): c is string => typeof c === 'string')
            .map((c) => normalizeCodeKey(c))
            .filter((c) => c.length > 0 && c !== selfCodeUpper),
        ),
      )
    : [];

  const rawPriority = typeof meta.priority === 'number' && Number.isFinite(meta.priority)
    ? Math.round(meta.priority)
    : DEFAULT_PRIORITY;
  const priority = Math.max(1, Math.min(100, rawPriority));

  return {
    tracking_mode,
    case_sensitive,
    exclude_terms,
    linked_codes,
    priority,
  };
}

/**
 * Matches a term using Unicode word boundaries suited for Vietnamese diacritics.
 * Any hit that falls completely inside an excludeTerm range [start, end] is ignored.
 */
export function matchTermWithBoundaries(
  text: string,
  term: string,
  options: { caseSensitive: boolean; excludeTerms?: string[] },
): boolean {
  const trimmedTerm = term.trim();
  if (!text || !trimmedTerm) return false;

  const flags = options.caseSensitive ? 'gu' : 'giu';
  let termRx: RegExp;
  try {
    termRx = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(trimmedTerm)}(?![\\p{L}\\p{N}])`, flags);
  } catch {
    return false;
  }

  const excludedRanges: Array<[number, number]> = [];
  const rawExcludes = options.excludeTerms ?? [];
  for (const rawEx of rawExcludes) {
    const ex = rawEx.trim();
    if (!ex) continue;
    try {
      const exRx = new RegExp(escapeRegExp(ex), flags);
      let exMatch: RegExpExecArray | null;
      while ((exMatch = exRx.exec(text)) !== null) {
        if (exMatch[0].length === 0) {
          exRx.lastIndex += 1;
          continue;
        }
        excludedRanges.push([exMatch.index, exMatch.index + exMatch[0].length]);
      }
    } catch {
      // Ignore malformed exclude pattern
    }
  }

  let match: RegExpExecArray | null;
  while ((match = termRx.exec(text)) !== null) {
    if (match[0].length === 0) {
      termRx.lastIndex += 1;
      continue;
    }
    const start = match.index;
    const end = start + match[0].length;
    const isExcluded = excludedRanges.some(([exStart, exEnd]) => start >= exStart && end <= exEnd);
    if (!isExcluded) {
      return true;
    }
  }

  return false;
}

export interface ScanCodexContextParams {
  text: string;
  codexEntries: CodexEntry[];
  baseSelectedCodes?: string[];
  pinnedCodes?: string[];
  excludedCodes?: string[];
  maxTokenBudget?: number;
  includeLaws?: boolean;
}

export interface ScanCodexContextResult {
  matchedEntities: CodexEntry[];
  matchedLaws: CodexEntry[];
  trace: CodexScanTrace;
}

interface CandidateMatch {
  entry: CodexEntry;
  config: Required<CodexScanConfig>;
  reason: CodexScanMatchReason;
  matchedTerm?: string;
  linkedFrom?: string;
  estimatedTokens: number;
}

function findDirectMatchTerm(
  text: string,
  entry: CodexEntry,
  config: Required<CodexScanConfig>,
): string | null {
  if (!text.trim()) return null;

  const opts = {
    caseSensitive: config.case_sensitive,
    excludeTerms: config.exclude_terms,
  };

  if (isLawEntry(entry)) {
    const code = entry.code.trim();
    if (code && matchTermWithBoundaries(text, code, { caseSensitive: false, excludeTerms: config.exclude_terms })) {
      return code;
    }
    const mainName = entry.name.trim();
    if (mainName.length >= 4 && matchTermWithBoundaries(text, mainName, opts)) {
      return mainName;
    }
    const mainLower = mainName.toLowerCase();
    const matchedAliases = new Set<string>();
    const matchedRawAliases: string[] = [];
    for (const rawAlias of entry.aliases ?? []) {
      const alias = rawAlias.trim();
      const aliasLower = alias.toLowerCase();
      if (alias.length < 4 || aliasLower === mainLower || matchedAliases.has(aliasLower)) continue;
      if (matchTermWithBoundaries(text, alias, opts)) {
        matchedAliases.add(aliasLower);
        matchedRawAliases.push(alias);
        if (matchedAliases.size >= 2) {
          return matchedRawAliases.join(' + ');
        }
      }
    }
    return null;
  }

  // Non-law entities: code, name, or any alias with length >= 2
  const code = entry.code.trim();
  if (code && matchTermWithBoundaries(text, code, { caseSensitive: false, excludeTerms: config.exclude_terms })) {
    return code;
  }

  const terms = [entry.name, ...(entry.aliases ?? [])]
    .map((t) => (typeof t === 'string' ? t.trim() : ''))
    .filter((t) => t.length >= 2);

  for (const term of terms) {
    if (matchTermWithBoundaries(text, term, opts)) {
      return term;
    }
  }

  return null;
}

/**
 * Central 0-token Codex/Law scanner:
 * Step 1: Collect seeds (pinned, always, outline, tracked direct match). Manual entries never auto-match.
 * Step 2: 1-hop linked_codes pull from Step 1 seeds ONLY (strictly depth = 1).
 * Step 3: Priority sort & token budget enforcement.
 */
export function scanCodexContext(params: ScanCodexContextParams): ScanCodexContextResult {
  const {
    text,
    codexEntries,
    baseSelectedCodes = [],
    pinnedCodes = [],
    excludedCodes = [],
    maxTokenBudget = DEFAULT_TOKEN_BUDGET,
    includeLaws = true,
  } = params;

  const excludedSet = new Set(excludedCodes.map(normalizeCodeKey).filter(Boolean));
  const pinnedSet = new Set(pinnedCodes.map(normalizeCodeKey).filter(Boolean));
  const outlineSet = new Set(baseSelectedCodes.map(normalizeCodeKey).filter(Boolean));

  const activeByCode = new Map<string, { entry: CodexEntry; config: Required<CodexScanConfig> }>();
  for (const entry of codexEntries) {
    if (isIgnoredEntry(entry)) continue;
    if (!includeLaws && isLawEntry(entry)) continue;
    const key = normalizeCodeKey(entry.code);
    if (!key) continue;
    activeByCode.set(key, {
      entry,
      config: getCodexScanConfig(entry),
    });
  }

  const candidateMap = new Map<string, CandidateMatch>();
  const setCandidate = (
    key: string,
    reason: CodexScanMatchReason,
    matchedTerm?: string,
    linkedFrom?: string,
  ) => {
    if (excludedSet.has(key)) return;
    const record = activeByCode.get(key);
    if (!record) return;

    const existing = candidateMap.get(key);
    if (existing && REASON_WEIGHT[existing.reason] >= REASON_WEIGHT[reason]) {
      return;
    }
    candidateMap.set(key, {
      entry: record.entry,
      config: record.config,
      reason,
      matchedTerm,
      linkedFrom,
      estimatedTokens: estimateCodexEntryTokens(record.entry),
    });
  };

  // Step 1 — Collect seeds
  for (const [key, { entry, config }] of activeByCode.entries()) {
    if (excludedSet.has(key)) continue;

    if (pinnedSet.has(key)) {
      setCandidate(key, 'pinned');
      continue;
    }
    if (outlineSet.has(key)) {
      setCandidate(key, 'outline');
      continue;
    }
    if (config.tracking_mode === 'always') {
      setCandidate(key, 'always');
      continue;
    }
    if (config.tracking_mode === 'manual') {
      continue;
    }

    const hitTerm = findDirectMatchTerm(text, entry, config);
    if (hitTerm) {
      setCandidate(key, 'direct', hitTerm);
    }
  }

  // Snapshot Step 1 seeds so Step 2 pulls strictly 1 hop (depth = 1)
  const seedEntries = Array.from(candidateMap.values());

  // Step 2 — 1-Hop Linked Pull
  for (const seed of seedEntries) {
    for (const rawLinked of seed.config.linked_codes) {
      const linkedKey = normalizeCodeKey(rawLinked);
      if (!linkedKey || excludedSet.has(linkedKey) || candidateMap.has(linkedKey)) continue;
      if (!activeByCode.has(linkedKey)) continue;
      setCandidate(linkedKey, 'linked', undefined, seed.entry.code);
    }
  }

  // Step 3 — Sort by reason weight desc, then priority desc
  const sorted = Array.from(candidateMap.values()).sort((a, b) => {
    const weightDiff = REASON_WEIGHT[b.reason] - REASON_WEIGHT[a.reason];
    if (weightDiff !== 0) return weightDiff;
    const priorityDiff = b.config.priority - a.config.priority;
    if (priorityDiff !== 0) return priorityDiff;
    return a.entry.code.localeCompare(b.entry.code);
  });

  const kept: CandidateMatch[] = [];
  const droppedByBudget: string[] = [];
  let totalTokens = 0;

  for (const item of sorted) {
    const isProtected = item.reason === 'pinned' || item.reason === 'outline';
    if (isProtected || totalTokens + item.estimatedTokens <= maxTokenBudget) {
      kept.push(item);
      totalTokens += item.estimatedTokens;
    } else {
      droppedByBudget.push(item.entry.code);
    }
  }

  const matchedEntities: CodexEntry[] = [];
  const matchedLaws: CodexEntry[] = [];
  const traceItems: CodexScanMatchItem[] = [];

  for (const item of kept) {
    if (isLawEntry(item.entry)) {
      matchedLaws.push(item.entry);
    } else {
      matchedEntities.push(item.entry);
    }
    traceItems.push({
      code: item.entry.code,
      name: item.entry.name,
      category: item.entry.category,
      reason: item.reason,
      ...(item.matchedTerm ? { matchedTerm: item.matchedTerm } : {}),
      ...(item.linkedFrom ? { linkedFrom: item.linkedFrom } : {}),
      estimatedTokens: item.estimatedTokens,
    });
  }

  return {
    matchedEntities,
    matchedLaws,
    trace: {
      items: traceItems,
      droppedByBudget,
      excludedCodes: Array.from(excludedSet),
      totalEstimatedTokens: totalTokens,
      budgetTokens: maxTokenBudget,
    },
  };
}
