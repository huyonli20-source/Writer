import type { CodexEntry } from '../types/database';
import type { LintMatch, PatchOperation, PatchResult } from '../types/linter';
import type {
  AppliedHardPatchSpan,
  InteractiveSoftFixCard,
  LogicErrorCard,
  OutlinePatchOp,
  OutlineSpec,
  StyleErrorCard,
} from '../types/pipeline';
import { getCodexScanConfig, matchTermWithBoundaries } from './codexScanner';

function preserveInitialCase(source: string, replacement: string): string {
  if (!source || !replacement) return replacement;
  const first = source[0];
  if (first === first.toUpperCase() && first !== first.toLowerCase()) {
    return replacement[0].toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

function computeCleanDeleteRange(
  text: string,
  start: number,
  end: number,
): { start: number; end: number } {
  let cleanStart = start;
  let cleanEnd = end;
  const charBefore = cleanStart > 0 ? text[cleanStart - 1] : '';
  const charAfter = cleanEnd < text.length ? text[cleanEnd] : '';
  const spaceBeforePunct = text.slice(cleanEnd).match(/^[ ]+(?=[,.;:!?)]|$)/);
  if (charBefore === ' ' && spaceBeforePunct) {
    cleanStart -= 1;
    cleanEnd += spaceBeforePunct[0].length;
  } else if (charBefore === ' ' && charAfter && /[,.;:!?)]/.test(charAfter)) {
    cleanStart -= 1;
  } else if (charBefore === ' ' && charAfter === ' ') {
    cleanEnd += 1;
  }
  return { start: cleanStart, end: cleanEnd };
}

export function applySinglePatch(
  text: string,
  match: LintMatch,
  replacement: string,
): PatchResult {
  if (match.start < 0 || match.end > text.length || match.start >= match.end) {
    return { patchedText: text, appliedCount: 0, operations: [] };
  }
  const actual = text.slice(match.start, match.end);
  const adjusted = preserveInitialCase(actual, replacement);
  const range =
    adjusted === ''
      ? computeCleanDeleteRange(text, match.start, match.end)
      : { start: match.start, end: match.end };
  const patchedText = `${text.slice(0, range.start)}${adjusted}${text.slice(range.end)}`;
  return {
    patchedText,
    appliedCount: 1,
    operations: [
      {
        matchId: match.id,
        ruleCode: match.ruleCode,
        start: range.start,
        end: range.end,
        before: text.slice(range.start, range.end),
        after: adjusted,
      },
    ],
  };
}

export function applyDeterministicPatches(
  text: string,
  matches: LintMatch[],
): PatchResult {
  const candidates = matches
    .filter((m) => m.suggestions.length > 0 && !m.manualOnly)
    .sort((a, b) => b.start - a.start);

  let current = text;
  const operations: PatchOperation[] = [];

  for (const match of candidates) {
    if (match.start < 0 || match.end > current.length || match.start >= match.end) {
      continue;
    }
    const actual = current.slice(match.start, match.end);
    const adjusted = preserveInitialCase(actual, match.suggestions[0]);
    const range =
      adjusted === ''
        ? computeCleanDeleteRange(current, match.start, match.end)
        : { start: match.start, end: match.end };
    const beforeSlice = current.slice(range.start, range.end);
    current = `${current.slice(0, range.start)}${adjusted}${current.slice(range.end)}`;
    operations.push({
      matchId: match.id,
      ruleCode: match.ruleCode,
      start: range.start,
      end: range.end,
      before: beforeSlice,
      after: adjusted,
    });
  }

  return {
    patchedText: current,
    appliedCount: operations.length,
    operations: operations.reverse(),
  };
}

/**
 * Section 5.3 Step 2 — Pure-Code Alias-Regex Scan across OutlineSpec beats
 * Catches any non-archived Codex entity mentioned by name or alias that Step 1 missed.
 */
export function scanAliasesInOutline(
  outline: OutlineSpec,
  codexEntries: CodexEntry[],
): string[] {
  const alreadySelected = new Set<string>();
  const combinedBeatText: string[] = [outline.chapter_goal ?? ''];

  for (const sc of outline.scenes ?? []) {
    (sc.codex_codes ?? []).forEach((c) => alreadySelected.add(c));
    (sc.law_codes ?? []).forEach((c) => alreadySelected.add(c));
    if (sc.scene_end_hook) combinedBeatText.push(sc.scene_end_hook);
    for (const b of sc.beats ?? []) {
      if (b?.text) combinedBeatText.push(b.text);
    }
  }

  const corpus = combinedBeatText.join('\n');
  const detectedMissed: string[] = [];

  for (const entry of codexEntries) {
    if (
      entry.status === 'archived' ||
      entry.category === 'relationship' ||
      entry.code.trim().toUpperCase() === 'REL_MATRIX' ||
      alreadySelected.has(entry.code)
    ) {
      continue;
    }
    const config = getCodexScanConfig(entry);
    if (config.tracking_mode === 'manual') {
      continue;
    }
    const terms = [entry.name, ...(entry.aliases ?? [])]
      .map((t) => (typeof t === 'string' ? t.trim() : ''))
      .filter((t) => t.length >= 2);
    const matched = terms.some((term) =>
      matchTermWithBoundaries(corpus, term, {
        caseSensitive: config.case_sensitive,
        excludeTerms: config.exclude_terms,
      }),
    );
    if (matched) {
      detectedMissed.push(entry.code);
    }
  }

  return detectedMissed;
}

/**
 * Section 5.3 Step 6 — Pure-Code Hard Fixer (0 Tokens)
 * Deterministically applies Tier-1 00d. fixes AND verified C1 exact-quote LogicErrorCard replacements.
 * Tracks every patched span so the UI can highlight them in soft green with per-span Undo.
 */
export function applyHardFixesWithTracking(
  text: string,
  tier1Matches: LintMatch[],
  logicCards: LogicErrorCard[] = [],
): { patchedText: string; appliedSpans: AppliedHardPatchSpan[] } {
  interface RawOp {
    id: string;
    source: 'tier1_00d' | 'logic_c1';
    ruleCode: string;
    start: number;
    end: number;
    before: string;
    after: string;
  }

  const rawOps: RawOp[] = [];

  // 1. Collect Tier-1 00d matches with 00c suggestions
  for (const m of tier1Matches) {
    if (m.manualOnly) continue;
    if (m.suggestions.length === 0) continue;
    if (m.start < 0 || m.end > text.length || m.start >= m.end) continue;
    const before = text.slice(m.start, m.end);
    rawOps.push({
      id: `hp_00d_${m.id}`,
      source: 'tier1_00d',
      ruleCode: m.ruleCode,
      start: m.start,
      end: m.end,
      before,
      after: preserveInitialCase(before, m.suggestions[0]),
    });
  }

  // 2. Collect verified C1 exact-quote LogicErrorCards
  for (const card of logicCards) {
    if (card.severity !== 'C1' || typeof card.quote !== 'string' || !card.quote.trim()) continue;
    const isDelete = card.action === 'DELETE';
    if (!isDelete && (typeof card.replacement !== 'string' || card.replacement.length === 0)) {
      continue;
    }
    const idx = text.indexOf(card.quote);
    if (idx < 0) continue;
    let start = idx;
    let end = idx + card.quote.length;
    if (isDelete) {
      const charBefore = start > 0 ? text[start - 1] : '';
      const afterSlice = text.slice(end);
      // If deleting a leading clause right after sentence boundary/newline, swallow trailing ", " or "; "
      if (!charBefore || /[\s.!?\n"“”‘’]/.test(charBefore)) {
        const trailingPunct = afterSlice.match(/^\s*[,;]\s+/);
        if (trailingPunct) {
          end += trailingPunct[0].length;
        } else {
          const trailingSpace = afterSlice.match(/^[ \t]+/);
          if (trailingSpace && (!charBefore || /[ \t\n]/.test(charBefore))) {
            end += trailingSpace[0].length;
          }
        }
      } else {
        // Otherwise if preceded by ", " and followed by sentence end, swallow the leading ", "
        const beforeSlice = text.slice(Math.max(0, start - 6), start);
        const leadingPunct = beforeSlice.match(/[,;]\s+$/);
        if (leadingPunct && /^\s*[.!?\n]/.test(afterSlice)) {
          start -= leadingPunct[0].length;
        }
      }
    }
    rawOps.push({
      id: `hp_c1_${card.id}_${start}`,
      source: 'logic_c1',
      ruleCode: `${card.id} (C1)`,
      start,
      end,
      before: text.slice(start, end),
      after: isDelete ? '' : card.replacement,
    });
  }

  // Resolve overlaps (prefer C1 over 00d, earlier first)
  rawOps.sort((a, b) => {
    if (a.start !== b.start) return a.start - b.start;
    return a.source === 'logic_c1' ? -1 : 1;
  });

  const cleanOps: RawOp[] = [];
  let cursor = -1;
  for (const op of rawOps) {
    if (op.start >= cursor) {
      cleanOps.push(op);
      cursor = op.end;
    }
  }

  // Rebuild text left-to-right so we know exact final offsets of every patched span!
  let out = '';
  let lastIdx = 0;
  const appliedSpans: AppliedHardPatchSpan[] = [];

  for (const op of cleanOps) {
    out += text.slice(lastIdx, op.start);
    const newStart = out.length;
    out += op.after;
    const newEnd = out.length;
    appliedSpans.push({
      id: op.id,
      source: op.source,
      ruleCode: op.ruleCode,
      before: op.before,
      after: op.after,
      start: newStart,
      end: newEnd,
      undone: false,
    });
    lastIdx = op.end;
  }
  out += text.slice(lastIdx);

  // Capture short surrounding context anchors from final patched text so even DELETE spans
  // can be restored cleanly after earlier undos shift offsets.
  for (const span of appliedSpans) {
    span.contextBefore = out.slice(Math.max(0, span.start - 16), span.start);
    span.contextAfter = out.slice(span.end, Math.min(out.length, span.end + 16));
  }

  return { patchedText: out, appliedSpans };
}

/**
 * Per-span Undo for a soft-green applied Hard Fix.
 * Safely handles both REPLACE and DELETE spans even when surrounding edits or prior undos shift offsets.
 */
export function undoHardPatchSpan(text: string, span: AppliedHardPatchSpan): string {
  if (span.undone) return text;
  const ctxBefore = span.contextBefore ?? '';
  const ctxAfter = span.contextAfter ?? '';
  const hasContext = ctxBefore.length > 0 || ctxAfter.length > 0;

  const contextMatchesAt = (start: number, end: number): boolean => {
    if (ctxBefore && text.slice(Math.max(0, start - ctxBefore.length), start) !== ctxBefore) {
      return false;
    }
    if (ctxAfter && text.slice(end, end + ctxAfter.length) !== ctxAfter) {
      return false;
    }
    return true;
  };

  // 1. Exact offset match (for DELETE spans where span.after === '', require matching context anchor)
  if (
    span.start >= 0 &&
    span.end <= text.length &&
    text.slice(span.start, span.end) === span.after &&
    (span.after.length > 0 || !hasContext || contextMatchesAt(span.start, span.end))
  ) {
    return `${text.slice(0, span.start)}${span.before}${text.slice(span.end)}`;
  }

  // 2. Context-anchored lookup (handles shifted offsets for both REPLACE and DELETE spans)
  if (hasContext) {
    const anchored = `${ctxBefore}${span.after}${ctxAfter}`;
    if (anchored.length > 0) {
      const anchorIdx = text.indexOf(anchored);
      if (anchorIdx >= 0) {
        const targetStart = anchorIdx + ctxBefore.length;
        const targetEnd = targetStart + span.after.length;
        return `${text.slice(0, targetStart)}${span.before}${text.slice(targetEnd)}`;
      }
    }
    // Partial single-side fallback for DELETE spans if one side was edited
    if (!span.after && ctxBefore.length >= 4) {
      const bIdx = text.indexOf(ctxBefore);
      if (bIdx >= 0) {
        const pos = bIdx + ctxBefore.length;
        return `${text.slice(0, pos)}${span.before}${text.slice(pos)}`;
      }
    }
    if (!span.after && ctxAfter.length >= 4) {
      const aIdx = text.indexOf(ctxAfter);
      if (aIdx >= 0) {
        return `${text.slice(0, aIdx)}${span.before}${text.slice(aIdx)}`;
      }
    }
  }

  // 3. Substring fallback for non-empty REPLACE spans
  if (span.after) {
    const idx = text.indexOf(span.after);
    if (idx >= 0) {
      return `${text.slice(0, idx)}${span.before}${text.slice(idx + span.after.length)}`;
    }
  }
  return text;
}

/**
 * Build Interactive Soft Fix cards from Step 4 (C2/C3) and Step 5 Tier-2 (T2/GỌN).
 */
export function buildSoftFixCards(
  logicCards: LogicErrorCard[] = [],
  styleCards: StyleErrorCard[] = [],
): InteractiveSoftFixCard[] {
  const cards: InteractiveSoftFixCard[] = [];
  const safeLogic = Array.isArray(logicCards) ? logicCards : [];
  const safeStyle = Array.isArray(styleCards) ? styleCards : [];

  for (const lc of safeLogic) {
    if (!lc || lc.severity === 'C1') continue; // Auto-applied as Hard Fix
    cards.push({
      id: `sf_logic_${lc.id}`,
      source: 'logic_c2_c3',
      badge: lc.severity,
      quote: lc.quote,
      reason: lc.reason,
      action: lc.action,
      replacement: lc.replacement,
      status: 'pending',
    });
  }

  for (const sc of safeStyle) {
    if (!sc) continue;
    cards.push({
      id: `sf_style_${sc.id}`,
      source: 'style_t2_gon',
      badge: sc.type,
      quote: sc.quote,
      reason: sc.reason,
      action: sc.action,
      replacement: sc.replacement,
      status: 'pending',
    });
  }

  return cards;
}

/**
 * Apply a single Interactive Soft Fix card via pure string replacement (0 tokens).
 */
export function applySoftFixCard(
  text: string,
  card: InteractiveSoftFixCard,
): { patchedText: string; applied: boolean } {
  if (!card.quote) return { patchedText: text, applied: false };
  const idx = text.indexOf(card.quote);
  if (idx < 0) return { patchedText: text, applied: false };
  const replacement = card.action === 'DELETE' ? '' : card.replacement;
  const patchedText = `${text.slice(0, idx)}${replacement}${text.slice(idx + card.quote.length)}`;
  return { patchedText, applied: true };
}

/**
 * Accept All pending Interactive Soft Fix cards deterministically (0 tokens).
 */
export function applyAllSoftFixCards(
  text: string,
  cards: InteractiveSoftFixCard[],
): { patchedText: string; updatedCards: InteractiveSoftFixCard[]; appliedCount: number } {
  let current = text;
  let appliedCount = 0;
  const updatedCards = cards.map((card) => {
    if (card.status !== 'pending') return card;
    const res = applySoftFixCard(current, card);
    if (res.applied) {
      current = res.patchedText;
      appliedCount += 1;
      return { ...card, status: 'accepted' as const };
    }
    return card;
  });

  return { patchedText: current, updatedCards, appliedCount };
}

/**
 * Step 2 — Deterministic Pure-Code Outline Patcher (0 Tokens)
 * Applies compact diff operations returned by Step 2 directly onto the live OutlineSpec
 * without requiring the AI to re-emit unchanged scenes or beats.
 */
export function applyOutlinePatches(
  outline: OutlineSpec,
  ops: OutlinePatchOp[],
  auditNotes?: string[],
): { outline: OutlineSpec; appliedCount: number; skippedCount: number } {
  const next: OutlineSpec = {
    chapter_goal: outline.chapter_goal ?? '',
    guardrails: [...(outline.guardrails ?? [])],
    chapter_laws: [...(outline.chapter_laws ?? [])],
    scenes: (outline.scenes ?? []).map((sc) => ({
      ...sc,
      codex_codes: [...(sc.codex_codes ?? [])],
      law_codes: [...(sc.law_codes ?? [])],
      beats: (sc.beats ?? []).map((b) => ({ ...b })),
    })),
    ...(outline.vocab_hints ? { vocab_hints: [...outline.vocab_hints] } : {}),
    ...(outline.audit_notes ? { audit_notes: [...outline.audit_notes] } : {}),
  };

  let appliedCount = 0;
  let skippedCount = 0;

  const normalizeSpeed = (s: unknown, fallback: 'Trọng tâm' | 'Vừa' | 'Lướt'): 'Trọng tâm' | 'Vừa' | 'Lướt' =>
    s === 'Trọng tâm' || s === 'Vừa' || s === 'Lướt' ? s : fallback;

  const pushUnique = (arr: string[], value: string): boolean => {
    const cleaned = value.trim();
    if (!cleaned) return false;
    if (arr.some((item) => item.trim().toLowerCase() === cleaned.toLowerCase())) {
      return false;
    }
    arr.push(cleaned);
    return true;
  };

  for (const op of ops ?? []) {
    if (!op || typeof op !== 'object' || typeof op.op !== 'string') {
      skippedCount += 1;
      continue;
    }

    switch (op.op) {
      case 'replace_beat': {
        const scene = next.scenes.find((s) => s.scene_no === op.scene_no);
        const idx = typeof op.beat_idx === 'number' ? op.beat_idx : -1;
        if (!scene || idx < 0 || idx >= scene.beats.length || typeof op.text !== 'string' || !op.text.trim()) {
          skippedCount += 1;
          break;
        }
        const prev = scene.beats[idx];
        scene.beats[idx] = {
          speed: normalizeSpeed(op.speed, prev.speed),
          text: op.text.trim(),
        };
        appliedCount += 1;
        break;
      }
      case 'add_beat': {
        const scene = next.scenes.find((s) => s.scene_no === op.scene_no);
        if (!scene || typeof op.text !== 'string' || !op.text.trim()) {
          skippedCount += 1;
          break;
        }
        const beat = {
          speed: normalizeSpeed(op.speed, 'Vừa'),
          text: op.text.trim(),
        };
        if (typeof op.beat_idx === 'number' && op.beat_idx >= 0 && op.beat_idx <= scene.beats.length) {
          scene.beats.splice(op.beat_idx, 0, beat);
        } else {
          scene.beats.push(beat);
        }
        appliedCount += 1;
        break;
      }
      case 'remove_beat': {
        const scene = next.scenes.find((s) => s.scene_no === op.scene_no);
        const idx = typeof op.beat_idx === 'number' ? op.beat_idx : -1;
        if (!scene || idx < 0 || idx >= scene.beats.length || scene.beats.length <= 1) {
          skippedCount += 1;
          break;
        }
        scene.beats.splice(idx, 1);
        appliedCount += 1;
        break;
      }
      case 'update_hook': {
        const scene = next.scenes.find((s) => s.scene_no === op.scene_no);
        if (!scene || typeof op.scene_end_hook !== 'string') {
          skippedCount += 1;
          break;
        }
        scene.scene_end_hook = op.scene_end_hook.trim();
        appliedCount += 1;
        break;
      }
      case 'add_codex': {
        const scene = next.scenes.find((s) => s.scene_no === op.scene_no);
        if (!scene || typeof op.code !== 'string') {
          skippedCount += 1;
          break;
        }
        if (pushUnique(scene.codex_codes, op.code.trim().toUpperCase())) {
          appliedCount += 1;
        } else {
          skippedCount += 1;
        }
        break;
      }
      case 'add_law': {
        const scene = next.scenes.find((s) => s.scene_no === op.scene_no);
        if (!scene || typeof op.code !== 'string') {
          skippedCount += 1;
          break;
        }
        if (pushUnique(scene.law_codes, op.code.trim().toUpperCase())) {
          appliedCount += 1;
        } else {
          skippedCount += 1;
        }
        break;
      }
      case 'add_guardrail': {
        if (typeof op.text !== 'string') {
          skippedCount += 1;
          break;
        }
        if (pushUnique(next.guardrails, op.text)) {
          appliedCount += 1;
        } else {
          skippedCount += 1;
        }
        break;
      }
      case 'add_chapter_law': {
        if (typeof op.text !== 'string') {
          skippedCount += 1;
          break;
        }
        if (pushUnique(next.chapter_laws, op.text)) {
          appliedCount += 1;
        } else {
          skippedCount += 1;
        }
        break;
      }
      default:
        skippedCount += 1;
        break;
    }
  }

  if (Array.isArray(auditNotes) && auditNotes.length > 0) {
    next.audit_notes = auditNotes.map((n) => String(n).trim()).filter(Boolean);
  }

  return { outline: next, appliedCount, skippedCount };
}

