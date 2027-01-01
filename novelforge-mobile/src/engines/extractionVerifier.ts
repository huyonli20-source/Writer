import type { CodexEntry, KnowledgeMatrixEntry } from '../types/database';
import type { LockinDelta } from '../types/pipeline';

/**
 * Normalizes prose/quotes for resilient evidence matching:
 * - NFC normalization
 * - smart quotes -> straight quotes
 * - en/em dashes -> hyphen
 * - collapse whitespace/newlines -> single space
 * - lowercase + trim
 */
export function normalizeForQuoteMatch(text: string): string {
  if (!text) return '';
  return text
    .normalize('NFC')
    .replace(/[“”„‟]/g, '"')
    .replace(/[‘’‚‛]/g, "'")
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Verifies whether an AI-provided evidence_quote genuinely appears in the draft text.
 */
export function verifyQuoteInDraft(draft: string, quote?: string): boolean {
  if (!draft || !quote) return false;
  const normalizedQuote = normalizeForQuoteMatch(quote);
  if (normalizedQuote.length < 6) return false;
  const normalizedDraft = normalizeForQuoteMatch(draft);
  return normalizedDraft.includes(normalizedQuote);
}

function normalizeLabelKey(raw: string): string {
  return raw.normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();
}

/**
 * Closed-set entity resolver against existing Codex entries:
 * 1) Exact code match (case-insensitive)
 * 2) Exact name or alias match (NFC + lowercase)
 * 3) Unique prefix match for character codes (e.g. CHAR_VIVIAN -> CHAR_VIVIAN_VIOLET)
 */
export function resolveCodexMatch(
  code: string,
  name: string | undefined,
  existingCodex: CodexEntry[],
): CodexEntry | null {
  const cleanCodeUpper = (code || '').trim().toUpperCase();
  const cleanNameKey = normalizeLabelKey(name || '');

  // 1. Exact code match
  if (cleanCodeUpper) {
    const exactCode = existingCodex.find((c) => c.code.trim().toUpperCase() === cleanCodeUpper);
    if (exactCode) return exactCode;
  }

  // 2. Name or alias match (using candidate name first, then code if formatted like a name)
  if (cleanNameKey) {
    const byNameOrAlias = existingCodex.find((c) => {
      if (normalizeLabelKey(c.name) === cleanNameKey) return true;
      return (c.aliases ?? []).some((a) => normalizeLabelKey(a) === cleanNameKey);
    });
    if (byNameOrAlias) return byNameOrAlias;
  }

  // Also check if candidate code itself matches a name/alias (defensive)
  const codeAsNameKey = normalizeLabelKey(code || '');
  if (codeAsNameKey && !codeAsNameKey.includes('_')) {
    const byCodeAsName = existingCodex.find((c) => {
      if (normalizeLabelKey(c.name) === codeAsNameKey) return true;
      return (c.aliases ?? []).some((a) => normalizeLabelKey(a) === codeAsNameKey);
    });
    if (byCodeAsName) return byCodeAsName;
  }

  // 3. Unique prefix match for character codes (e.g. CHAR_VIVIAN -> CHAR_VIVIAN_VIOLET)
  if (cleanCodeUpper && cleanCodeUpper.startsWith('CHAR_')) {
    const prefixMatches = existingCodex.filter((c) => {
      if (c.category !== 'character') return false;
      const canonUpper = c.code.trim().toUpperCase();
      return canonUpper.startsWith(`${cleanCodeUpper}_`) || cleanCodeUpper.startsWith(`${canonUpper}_`);
    });
    if (prefixMatches.length === 1) {
      return prefixMatches[0];
    }
  }

  return null;
}

/**
 * Verifies evidence quotes and resolves duplicate/drifted entity codes in a LockinDelta.
 */
export function verifyAndNormalizeLockinDelta(
  delta: LockinDelta,
  draftText: string,
  existingCodex: CodexEntry[],
  existingKnowledge: KnowledgeMatrixEntry[],
): LockinDelta {
  const codexMap = new Map<string, LockinDelta['codex_updates'][number]>();
  const codexOrder: string[] = [];

  for (const rawItem of delta.codex_updates ?? []) {
    if (!rawItem || typeof rawItem.code !== 'string' || !rawItem.code.trim()) continue;
    const rawCode = rawItem.code.trim();
    const matched = resolveCodexMatch(rawCode, rawItem.name, existingCodex);
    const verified = verifyQuoteInDraft(draftText, rawItem.evidence_quote);

    const normalizedCode = matched ? matched.code : rawCode;
    const normalizedAction: LockinDelta['codex_updates'][number]['action'] =
      matched && rawItem.action === 'create' ? 'update' : rawItem.action;
    const resolvedFrom =
      matched && matched.code.trim().toUpperCase() !== rawCode.toUpperCase()
        ? rawCode
        : rawItem.resolved_from_code;

    const normalizedItem: LockinDelta['codex_updates'][number] = {
      ...rawItem,
      code: normalizedCode,
      action: normalizedAction,
      verified_in_draft: verified,
      ...(resolvedFrom ? { resolved_from_code: resolvedFrom } : {}),
    };

    const dedupeKey = normalizedCode.trim().toUpperCase();
    const prev = codexMap.get(dedupeKey);
    if (!prev) {
      codexOrder.push(dedupeKey);
      codexMap.set(dedupeKey, normalizedItem);
    } else {
      // Keep the latest item merged with any non-empty fields from previous
      codexMap.set(dedupeKey, {
        ...prev,
        ...normalizedItem,
        current_state: normalizedItem.current_state || prev.current_state,
        name: normalizedItem.name || prev.name,
        category: normalizedItem.category || prev.category,
        one_line_index: normalizedItem.one_line_index || prev.one_line_index,
        public_layer: normalizedItem.public_layer || prev.public_layer,
        secret_layer: normalizedItem.secret_layer || prev.secret_layer,
        voice_speech: normalizedItem.voice_speech || prev.voice_speech,
        evidence_quote: normalizedItem.evidence_quote || prev.evidence_quote,
        verified_in_draft: Boolean(normalizedItem.verified_in_draft || prev.verified_in_draft),
        resolved_from_code: normalizedItem.resolved_from_code || prev.resolved_from_code,
      });
    }
  }

  const normalizedCodexUpdates = codexOrder
    .map((key) => codexMap.get(key))
    .filter((item): item is LockinDelta['codex_updates'][number] => Boolean(item));

  const knowledgeByUpper = new Map(
    existingKnowledge.map((k) => [k.secret_code.trim().toUpperCase(), k.secret_code]),
  );

  const normalizedKnowledgeUpdates = (delta.knowledge_updates ?? [])
    .filter((k) => k && k.secret_code?.trim() && k.learned_by_entity?.trim())
    .map((k) => {
      const secretUpper = k.secret_code.trim().toUpperCase();
      const canonicalSecret = knowledgeByUpper.get(secretUpper) ?? k.secret_code.trim();
      const matchedEntity = resolveCodexMatch(k.learned_by_entity, undefined, existingCodex);
      const verified = verifyQuoteInDraft(draftText, k.evidence_quote);
      return {
        ...k,
        secret_code: canonicalSecret,
        learned_by_entity: matchedEntity ? matchedEntity.code : k.learned_by_entity.trim(),
        verified_in_draft: verified,
      };
    });

  const normalizedForeshadowingUpdates = (delta.foreshadowing_updates ?? [])
    .filter((f) => f && f.code?.trim())
    .map((f) => {
      const matched = resolveCodexMatch(f.code, undefined, existingCodex);
      const verified = verifyQuoteInDraft(draftText, f.evidence_quote);
      return {
        ...f,
        code: matched ? matched.code : f.code.trim(),
        verified_in_draft: verified,
      };
    });

  const normalizedRpgDelta: LockinDelta['rpg_delta'] = (() => {
    const rpg = delta.rpg_delta ?? {};
    const quotes = Array.isArray(rpg.evidence_quotes)
      ? rpg.evidence_quotes.filter((q): q is string => typeof q === 'string' && q.trim().length > 0)
      : [];
    if (quotes.length === 0) {
      return rpg;
    }
    return {
      ...rpg,
      verified_in_draft: quotes.some((q) => verifyQuoteInDraft(draftText, q)),
    };
  })();

  const normalizedArcMarks = (delta.arc_03_marks ?? []).map((m) => {
    if (typeof m?.evidence_quote === 'string' && m.evidence_quote.trim().length > 0) {
      return {
        ...m,
        verified_in_draft: verifyQuoteInDraft(draftText, m.evidence_quote),
      };
    }
    return m;
  });

  return {
    ...delta,
    rpg_delta: normalizedRpgDelta,
    codex_updates: normalizedCodexUpdates,
    knowledge_updates: normalizedKnowledgeUpdates,
    foreshadowing_updates: normalizedForeshadowingUpdates,
    arc_03_marks: normalizedArcMarks,
  };
}

export interface LockinSelectionState {
  includeMeta: boolean;
  includeRpg: boolean;
  includeWorldTime?: boolean;
  codexIndices: number[];
  knowledgeIndices: number[];
  foreshadowingIndices: number[];
  arcMarkIndices: number[];
}

export function hasWorldTimeChanges(delta?: LockinDelta | null): boolean {
  if (!delta) return false;
  return Boolean(delta.inworld_date?.trim() || delta.new_year_age_bump === true);
}

export function hasRpgDeltaChanges(rpg?: LockinDelta['rpg_delta'] | null): boolean {
  if (!rpg) return false;
  const statCount = Object.keys(rpg.stat_changes ?? {}).length;
  const skillCount = (rpg.skill_updates ?? []).length;
  const currencyCount = Object.values(rpg.currency_delta ?? {}).filter(
    (v) => typeof v === 'number' && v !== 0,
  ).length;
  const addCount = (rpg.inventory_add ?? []).length;
  const removeCount = (rpg.inventory_remove ?? []).length;
  const hasExtended =
    typeof rpg.age === 'number' ||
    (typeof rpg.age_delta === 'number' && rpg.age_delta !== 0) ||
    Boolean(rpg.realm?.trim()) ||
    typeof rpg.lilith_tier === 'number' ||
    (rpg.techniques_add?.length ?? 0) > 0 ||
    (rpg.traits_add?.length ?? 0) > 0;
  return hasExtended || statCount + skillCount + currencyCount + addCount + removeCount > 0;
}

/**
 * Default cherry-pick selection:
 * - Always enables includeMeta.
 * - If ANY item has evidence_quote (new format), selects only items where verified_in_draft !== false.
 * - If NO item has evidence_quote (legacy record before upgrade), selects all items.
 */
export function createDefaultLockinSelection(delta: LockinDelta): LockinSelectionState {
  const hasRpgEvidence = (delta.rpg_delta?.evidence_quotes ?? []).some(
    (q) => typeof q === 'string' && q.trim().length > 0,
  );
  const hasAnyEvidence =
    hasRpgEvidence ||
    (delta.codex_updates ?? []).some((i) => typeof i.evidence_quote === 'string' && i.evidence_quote.trim().length > 0) ||
    (delta.knowledge_updates ?? []).some((i) => typeof i.evidence_quote === 'string' && i.evidence_quote.trim().length > 0) ||
    (delta.foreshadowing_updates ?? []).some((i) => typeof i.evidence_quote === 'string' && i.evidence_quote.trim().length > 0) ||
    (delta.arc_03_marks ?? []).some((m) => typeof m.evidence_quote === 'string' && m.evidence_quote.trim().length > 0);

  const shouldSelect = (verified?: boolean) => (hasAnyEvidence ? verified !== false : true);

  return {
    includeMeta: true,
    includeRpg:
      hasRpgDeltaChanges(delta.rpg_delta) &&
      (hasRpgEvidence ? delta.rpg_delta?.verified_in_draft !== false : true),
    includeWorldTime: hasWorldTimeChanges(delta),
    codexIndices: (delta.codex_updates ?? [])
      .map((item, idx) => (shouldSelect(item.verified_in_draft) ? idx : -1))
      .filter((idx) => idx >= 0),
    knowledgeIndices: (delta.knowledge_updates ?? [])
      .map((item, idx) => (shouldSelect(item.verified_in_draft) ? idx : -1))
      .filter((idx) => idx >= 0),
    foreshadowingIndices: (delta.foreshadowing_updates ?? [])
      .map((item, idx) => (shouldSelect(item.verified_in_draft) ? idx : -1))
      .filter((idx) => idx >= 0),
    arcMarkIndices: (delta.arc_03_marks ?? [])
      .map((m, idx) => (shouldSelect(m.verified_in_draft) ? idx : -1))
      .filter((idx) => idx >= 0),
  };
}

/**
 * Filters a LockinDelta according to the author's granular selection,
 * always preserving bridge_excerpt and milestone_alerts.
 */
export function filterLockinDeltaBySelection(
  delta: LockinDelta,
  selection: LockinSelectionState,
): LockinDelta {
  const codexSet = new Set(selection.codexIndices);
  const knowledgeSet = new Set(selection.knowledgeIndices);
  const foreshadowSet = new Set(selection.foreshadowingIndices);
  const arcSet = new Set(selection.arcMarkIndices);
  const keepWorldTime = selection.includeWorldTime !== false;

  return {
    summary_short: selection.includeMeta ? delta.summary_short : '',
    no_repeat_checklist: selection.includeMeta ? delta.no_repeat_checklist : '',
    bridge_excerpt: delta.bridge_excerpt,
    ...(keepWorldTime && delta.inworld_date?.trim()
      ? { inworld_date: delta.inworld_date.trim() }
      : {}),
    ...(keepWorldTime && delta.new_year_age_bump === true
      ? { new_year_age_bump: true }
      : {}),
    rpg_delta: selection.includeRpg ? delta.rpg_delta : {},
    codex_updates: (delta.codex_updates ?? []).filter((_, idx) => codexSet.has(idx)),
    knowledge_updates: (delta.knowledge_updates ?? []).filter((_, idx) => knowledgeSet.has(idx)),
    foreshadowing_updates: (delta.foreshadowing_updates ?? []).filter((_, idx) => foreshadowSet.has(idx)),
    arc_03_marks: (delta.arc_03_marks ?? []).filter((_, idx) => arcSet.has(idx)),
    milestone_alerts: delta.milestone_alerts ?? [],
  };
}
