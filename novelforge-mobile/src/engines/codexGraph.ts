import type {
  ChapterRecord,
  CodexEntry,
  CodexProgressionItem,
  CodexRelationLink,
} from '../types/database';
import { getCodexScanConfig, matchTermWithBoundaries } from './codexScanner';

function normalizeCodeKey(raw: string): string {
  return raw.trim().toUpperCase();
}

/**
 * Safely reads temporal progression milestones from CodexEntry.metadata.progressions,
 * sorted by chapter_num ascending (ties broken by created_at ascending).
 */
export function getCodexProgressions(entry: CodexEntry): CodexProgressionItem[] {
  const raw = entry.metadata?.progressions;
  if (!Array.isArray(raw)) return [];

  const valid: CodexProgressionItem[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<CodexProgressionItem>;
    if (typeof obj.chapter_num !== 'number' || !Number.isFinite(obj.chapter_num)) continue;
    if (typeof obj.note !== 'string' || !obj.note.trim()) continue;
    const field =
      obj.field === 'public_layer' || obj.field === 'secret_layer' || obj.field === 'current_state'
        ? obj.field
        : 'current_state';
    valid.push({
      id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : `prog_${obj.chapter_num}_${field}`,
      chapter_num: obj.chapter_num,
      note: obj.note.trim(),
      field,
      created_at: typeof obj.created_at === 'string' ? obj.created_at : '',
    });
  }

  return valid.sort((a, b) => {
    if (a.chapter_num !== b.chapter_num) return a.chapter_num - b.chapter_num;
    return a.created_at.localeCompare(b.created_at);
  });
}

/**
 * Merges labeled relations from metadata.relations and raw codes from metadata.linked_codes,
 * deduplicating by uppercase target_code while preserving labels.
 */
export function getCodexRelations(entry: CodexEntry): CodexRelationLink[] {
  const selfUpper = normalizeCodeKey(entry.code || '');
  const map = new Map<string, CodexRelationLink>();

  const rawRelations = entry.metadata?.relations;
  if (Array.isArray(rawRelations)) {
    for (const item of rawRelations) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Partial<CodexRelationLink>;
      if (typeof obj.target_code !== 'string') continue;
      const upper = normalizeCodeKey(obj.target_code);
      if (!upper || upper === selfUpper) continue;
      const label = typeof obj.label === 'string' && obj.label.trim() ? obj.label.trim() : undefined;
      map.set(upper, { target_code: upper, ...(label ? { label } : {}) });
    }
  }

  const rawLinked = entry.metadata?.linked_codes;
  if (Array.isArray(rawLinked)) {
    for (const code of rawLinked) {
      if (typeof code !== 'string') continue;
      const upper = normalizeCodeKey(code);
      if (!upper || upper === selfUpper || map.has(upper)) continue;
      map.set(upper, { target_code: upper });
    }
  }

  return Array.from(map.values());
}

/**
 * Resolves a Codex entry's state at a given chapterNum so editing older chapters
 * never leaks future progression milestones.
 */
export function resolveEntryStateAtChapter(
  entry: CodexEntry,
  chapterNum: number,
): {
  current_state: string;
  public_layer: string;
  secret_layer: string;
  activeProgression?: CodexProgressionItem;
} {
  const eligible = getCodexProgressions(entry).filter((p) => p.chapter_num <= chapterNum);

  let current_state = entry.current_state;
  let public_layer = entry.public_layer;
  let secret_layer = entry.secret_layer;
  let activeProgression: CodexProgressionItem | undefined;

  for (const prog of eligible) {
    const field = prog.field ?? 'current_state';
    if (field === 'current_state') {
      current_state = prog.note;
      activeProgression = prog;
    } else if (field === 'public_layer') {
      public_layer = prog.note;
    } else if (field === 'secret_layer') {
      secret_layer = prog.note;
    }
  }

  return {
    current_state,
    public_layer,
    secret_layer,
    ...(activeProgression ? { activeProgression } : {}),
  };
}

export interface BidirectionalLinkItem {
  entry: CodexEntry;
  label?: string;
}

/**
 * Computes outgoing links and automatic incoming backlinks across all Codex entries.
 */
export function getBidirectionalLinks(
  entry: CodexEntry,
  allEntries: CodexEntry[],
): {
  outgoing: BidirectionalLinkItem[];
  incoming: BidirectionalLinkItem[];
} {
  const selfUpper = normalizeCodeKey(entry.code || '');
  const byUpper = new Map<string, CodexEntry>();
  for (const item of allEntries) {
    const key = normalizeCodeKey(item.code || '');
    if (key) byUpper.set(key, item);
  }

  const outgoing: BidirectionalLinkItem[] = [];
  const seenOutgoing = new Set<string>();
  for (const rel of getCodexRelations(entry)) {
    const targetUpper = normalizeCodeKey(rel.target_code);
    if (!targetUpper || targetUpper === selfUpper || seenOutgoing.has(targetUpper)) continue;
    const targetEntry = byUpper.get(targetUpper);
    if (!targetEntry || targetEntry.id === entry.id) continue;
    seenOutgoing.add(targetUpper);
    outgoing.push({ entry: targetEntry, ...(rel.label ? { label: rel.label } : {}) });
  }

  const incoming: BidirectionalLinkItem[] = [];
  const seenIncoming = new Set<string>();
  for (const other of allEntries) {
    if (other.id === entry.id) continue;
    const otherUpper = normalizeCodeKey(other.code || '');
    if (!otherUpper || seenIncoming.has(otherUpper)) continue;
    const hit = getCodexRelations(other).find((r) => normalizeCodeKey(r.target_code) === selfUpper);
    if (hit) {
      seenIncoming.add(otherUpper);
      incoming.push({ entry: other, ...(hit.label ? { label: hit.label } : {}) });
    }
  }

  return { outgoing, incoming };
}

export interface CodexMentionChapter {
  chapterId: string;
  chapterNum: number;
  title: string;
}

export interface CodexMentionsReport {
  totalChapters: number;
  lastChapterNum: number | null;
  chaptersSinceLast: number | null;
  chapterList: CodexMentionChapter[];
}

/**
 * Pure 0-token mention scanner reusing codexScanner's Vietnamese word-boundary matcher.
 * Designed to be called lazily for expanded cards only.
 */
export function computeCodexMentions(
  entry: CodexEntry,
  chapters: ChapterRecord[],
  currentChapterNum: number,
): CodexMentionsReport {
  const config = getCodexScanConfig(entry);
  const terms = [
    entry.name,
    ...(entry.aliases ?? []),
  ]
    .map((t) => (typeof t === 'string' ? t.trim() : ''))
    .filter((t) => t.length >= 2);
  const code = entry.code.trim();

  const chapterList: CodexMentionChapter[] = [];
  for (const ch of chapters) {
    const text = ch.human_final_draft || ch.ai_clean_draft || ch.summary_short || '';
    if (!text.trim()) continue;

    const codeHit =
      code.length > 0 &&
      matchTermWithBoundaries(text, code, {
        caseSensitive: false,
        excludeTerms: config.exclude_terms,
      });

    const termHit =
      !codeHit &&
      terms.some((term) =>
        matchTermWithBoundaries(text, term, {
          caseSensitive: config.case_sensitive,
          excludeTerms: config.exclude_terms,
        }),
      );

    if (codeHit || termHit) {
      chapterList.push({
        chapterId: ch.id,
        chapterNum: ch.chapter_num,
        title: ch.title,
      });
    }
  }

  chapterList.sort((a, b) => b.chapterNum - a.chapterNum);
  const lastChapterNum = chapterList.length > 0 ? chapterList[0].chapterNum : null;
  const chaptersSinceLast =
    lastChapterNum !== null ? Math.max(0, currentChapterNum - lastChapterNum) : null;

  return {
    totalChapters: chapterList.length,
    lastChapterNum,
    chaptersSinceLast,
    chapterList,
  };
}
