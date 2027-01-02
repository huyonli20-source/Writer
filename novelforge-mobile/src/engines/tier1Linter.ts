import type { RuleDocRecord, StructuredRuleItem } from '../types/database';
import type {
  ClicheCount,
  LintMatch,
  SceneClicheAlert,
  Tier1LintReport,
} from '../types/linter';
import { compileStructuredRulesForDoc, extractRawLiteralFromPattern } from './ruleDocParser';

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

/**
 * Code-calculated bridge excerpt: exact last 200-250 words snapped cleanly to a paragraph boundary
 * (falling back to sentence boundary or exact 225 words if a single trailing paragraph exceeds 250w).
 */
export function computeBridgeExcerpt(text: string, targetMin = 200, targetMax = 250): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  const totalWords = countWords(trimmed);
  if (totalWords <= targetMax) return trimmed;

  // 1. Try snapping cleanly to paragraph boundaries from the end
  const paragraphs = trimmed
    .split(/\n\s*\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (paragraphs.length > 1) {
    const collected: string[] = [];
    let accWords = 0;
    for (let i = paragraphs.length - 1; i >= 0; i -= 1) {
      const pWords = countWords(paragraphs[i]);
      if (accWords + pWords <= targetMax) {
        collected.unshift(paragraphs[i]);
        accWords += pWords;
      } else {
        break;
      }
    }
    if (accWords >= targetMin && accWords <= targetMax) {
      return collected.join('\n\n');
    }
    // Also accept 180-250w paragraph boundary snap if it avoids chopping mid-paragraph
    if (accWords >= targetMin - 20 && accWords <= targetMax) {
      return collected.join('\n\n');
    }
  }

  // 2. Fallback: sentence boundary within last 250 words
  const words = trimmed.split(/\s+/).filter(Boolean);
  const sliceMax = words.slice(-targetMax);
  const joined = sliceMax.join(' ');
  const boundaryIdx = joined.search(/[.!?…]\s+/);
  if (boundaryIdx > 0) {
    const candidate = joined.slice(boundaryIdx + 2).trim();
    const candCount = countWords(candidate);
    if (candCount >= targetMin - 15 && candCount <= targetMax) {
      return candidate;
    }
  }
  return words.slice(-225).join(' ');
}

/**
 * Code-calculated retention rate (0..100%) comparing post-Step-6 AI clean draft
 * against human_final_draft using word-multiset overlap (Dice/Sørensen).
 */
export function computeRetentionRate(aiText: string, humanText: string): number {
  const normalize = (src: string): string[] =>
    src
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter(Boolean);

  const aWords = normalize(aiText);
  const bWords = normalize(humanText);
  if (aWords.length === 0 && bWords.length === 0) return 100;
  if (aWords.length === 0 || bWords.length === 0) return 0;

  const freqA = new Map<string, number>();
  for (const w of aWords) {
    freqA.set(w, (freqA.get(w) ?? 0) + 1);
  }

  let shared = 0;
  for (const w of bWords) {
    const count = freqA.get(w) ?? 0;
    if (count > 0) {
      shared += 1;
      freqA.set(w, count - 1);
    }
  }

  const dice = (2 * shared) / (aWords.length + bWords.length);
  return Math.max(0, Math.min(100, Math.round(dice * 1000) / 10));
}

function getStructuredRules(ruleDocs: RuleDocRecord[], docKey: '00c' | '00d'): StructuredRuleItem[] {
  const doc = ruleDocs.find((d) => d.doc_key === docKey);
  if (!doc) return [];
  if (Array.isArray(doc.structured_json)) {
    return doc.structured_json;
  }
  return compileStructuredRulesForDoc(docKey, doc.content_md) ?? [];
}

// Section 5.3 Step 5 Tier-1 AI Cliché Frequency Counter (> 2 occurrences per scene)
const DEFAULT_SCENE_CLICHE_TERMS = [
  'lập tức',
  'vội',
  'khẽ',
  'phắt',
  'khựng',
  'nhịp thở',
  'nguyên vẹn',
  'đạp đất',
  'thở hắt ra',
  'sải bước',
  'rảo bước',
  'tuyệt nhiên',
  'ngoan ngoãn',
] as const;

const GOC_GON_RX = /(?<![\p{L}\p{N}])(?:quát|nói|đứng|hút|gật|đáp|cắt)\s+gọn(?![\p{L}\p{N}])/giu;

const LILITH_ANCIENT_UNIT_RX = /\[[^\]]*(?:canh\s+giờ|khắc|thước|dặm)[^\]]*\]/giu;
const SKILL_CAP5_PROGRESS_RX = /cấp\s*5\s*\(\s*\d+\s*\/\s*100\s*\)/giu;
const SKILL_INVALID_TIER_RX = /(?:kỹ\s*năng|thuật|chú|trận|kiếm|cung|quyền|đao|bộ|pháp)[^.!?\n]{0,36}cấp\s*[6-9]\b/giu;
const SFX_LINE_OR_TOKEN_RX = /(?:["“”]|^|\s)(?:RẦM|OÀNG|KENG|PHẬP|XOẸT|BÙM|VỤT|RẮC|CRACK|BOOM|ĐOÀNG|XOẠT)(?:[!…,.?\s"“”]|$)/g;

interface FrequencyTermEntry {
  term: string;
  regex: RegExp;
}

let cachedFreqDoc00d: RuleDocRecord | undefined;
let cachedFreqEntries: FrequencyTermEntry[] = [];

function buildFrequencyRegexes(ruleDocs: RuleDocRecord[]): FrequencyTermEntry[] {
  const doc00d = ruleDocs.find((d) => d.doc_key === '00d');
  if (doc00d === cachedFreqDoc00d && cachedFreqEntries.length > 0) {
    return cachedFreqEntries;
  }

  const seen = new Set<string>();
  const entries: FrequencyTermEntry[] = [];

  const addTerm = (term: string) => {
    const clean = term.trim().toLowerCase();
    if (!clean || clean.length < 2 || seen.has(clean)) return;
    seen.add(clean);
    const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    entries.push({
      term: clean,
      regex: new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'giu'),
    });
  };

  for (const t of DEFAULT_SCENE_CLICHE_TERMS) addTerm(t);

  const rules00d = getStructuredRules(ruleDocs, '00d');
  for (const r of rules00d) {
    if (r.kind === 'frequency_cliche' && r.pattern) {
      const lit = extractRawLiteralFromPattern(r.pattern);
      if (lit && lit.length >= 2 && lit.length <= 32) {
        addTerm(lit);
      }
    }
  }

  entries.push({ term: 'gốc gọn', regex: new RegExp(GOC_GON_RX.source, 'giu') });
  cachedFreqDoc00d = doc00d;
  cachedFreqEntries = entries;
  return entries;
}

interface CompiledLintRule {
  rule: StructuredRuleItem;
  regex: RegExp;
  mergedSuggestions: string[];
  replacementCode?: string;
}

let cachedRuleDocs00d: RuleDocRecord | undefined;
let cachedRuleDocs00c: RuleDocRecord | undefined;
let cachedCompiledRules: CompiledLintRule[] = [];

function getCompiledLintRules(ruleDocs: RuleDocRecord[]): CompiledLintRule[] {
  const doc00d = ruleDocs.find((d) => d.doc_key === '00d');
  const doc00c = ruleDocs.find((d) => d.doc_key === '00c');
  if (doc00d === cachedRuleDocs00d && doc00c === cachedRuleDocs00c) {
    return cachedCompiledRules;
  }

  const blacklistRules = getStructuredRules(ruleDocs, '00d');
  const replacementRules = getStructuredRules(ruleDocs, '00c');

  // Pre-compute normalized fields for 00c rules once (exclude positive_vocab / patternless lists)
  const normalized00c = replacementRules
    .filter((r00c) => r00c.kind !== 'positive_vocab' && Boolean((r00c.pattern || '').trim()))
    .map((r00c) => ({
      item: r00c,
      codeAs00d: r00c.code.replace('00c', '00d'),
      patLower: (r00c.pattern || '').trim().toLowerCase(),
      labelLower: (r00c.label || '').trim().toLowerCase(),
    }));

  const compiled: CompiledLintRule[] = [];
  for (const rule of blacklistRules) {
    if (!rule.pattern) continue;
    // Skip single-hit linting for frequency_cliche rules (handled by per-scene >2 & adjacent checks)
    if (rule.kind === 'frequency_cliche') continue;

    let regex: RegExp;
    try {
      const baseFlags = rule.flags || 'giu';
      const flags = baseFlags.includes('g') ? baseFlags : `${baseFlags}g`;
      regex = new RegExp(rule.pattern, flags);
    } catch {
      continue;
    }

    const rawLiteral = extractRawLiteralFromPattern(rule.pattern);
    const ruleLabelLower = rule.label.toLowerCase();
    const mapped00c = normalized00c.find(
      (entry) =>
        entry.item.pattern === rule.code ||
        entry.codeAs00d === rule.code ||
        entry.item.pattern === rule.pattern ||
        (rawLiteral.length >= 2 &&
          (entry.patLower === rawLiteral || entry.labelLower === rawLiteral)) ||
        (ruleLabelLower.length >= 2 && entry.labelLower.includes(ruleLabelLower)),
    )?.item;

    const mergedSuggestions = Array.from(
      new Set([...(mapped00c?.replacements ?? []), ...(rule.replacements ?? [])]),
    );

    compiled.push({
      rule,
      regex,
      mergedSuggestions,
      replacementCode: mapped00c?.code,
    });
  }

  cachedRuleDocs00d = doc00d;
  cachedRuleDocs00c = doc00c;
  cachedCompiledRules = compiled;
  return compiled;
}

function splitScenes(text: string): string[] {
  const scenes = text
    .split(/\n\s*(?:\*{3,}|-{3,}|—{3,})\s*\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  return scenes.length > 0 ? scenes : [text];
}

function scanPerSceneCliches(
  text: string,
  freqEntries: FrequencyTermEntry[],
): {
  sceneClicheAlerts: SceneClicheAlert[];
  adjacentRepeatAlerts: Array<{ sceneNo: number; term: string; sentenceSnippet: string }>;
} {
  if (!text.trim()) return { sceneClicheAlerts: [], adjacentRepeatAlerts: [] };
  const blocks = splitScenes(text);

  const sceneClicheAlerts: SceneClicheAlert[] = [];
  const adjacentRepeatAlerts: Array<{ sceneNo: number; term: string; sentenceSnippet: string }> = [];

  blocks.forEach((sceneText, idx) => {
    const sentences = sceneText
      .split(/(?<=[.!?…])\s+|\n+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    for (const { term, regex } of freqEntries) {
      regex.lastIndex = 0;
      const hits = sceneText.match(regex);
      const count = hits ? hits.length : 0;
      if (count > 2) {
        sceneClicheAlerts.push({
          sceneNo: idx + 1,
          term,
          count,
          limit: 2,
        });
      }

      // Check adjacent-sentence repeats (lặp sát 2 câu liền)
      if (count >= 2 && sentences.length >= 2) {
        for (let sIdx = 0; sIdx < sentences.length - 1; sIdx += 1) {
          regex.lastIndex = 0;
          const inCurr = regex.test(sentences[sIdx]);
          regex.lastIndex = 0;
          const inNext = regex.test(sentences[sIdx + 1]);
          if (inCurr && inNext) {
            adjacentRepeatAlerts.push({
              sceneNo: idx + 1,
              term,
              sentenceSnippet: `${sentences[sIdx]} ${sentences[sIdx + 1]}`.slice(0, 120),
            });
            break;
          }
        }
      }
    }
  });

  return { sceneClicheAlerts, adjacentRepeatAlerts };
}

export interface Tier1LintOptions {
  enableSystemBracketLint?: boolean;
  ignoredTerms?: string[];   // bỏ qua ở chương này (case-insensitive normalized)
  disabledTerms?: string[];  // đã tắt toàn dự án (case-insensitive normalized)
}

function collectDeterministicFormatMatches(
  text: string,
  enableSystemBracketLint = true,
): LintMatch[] {
  const out: LintMatch[] = [];

  // 1. Backticks inside prose (00d Sec 7)
  let btIdx = text.indexOf('`');
  while (btIdx !== -1) {
    out.push({
      id: `fmt_backtick_${btIdx}`,
      ruleId: 'fmt_backtick',
      ruleCode: '00d.FMT.BT',
      label: 'Ký tự backtick trong văn bản',
      matchedText: '`',
      start: btIdx,
      end: btIdx + 1,
      severity: 'error',
      note: 'Cấm dấu ` trong bản thảo truyện (00d.).',
      suggestions: [],
    });
    btIdx = text.indexOf('`', btIdx + 1);
  }

  if (!enableSystemBracketLint) {
    return out;
  }

  // 2. Ancient units inside Lilith [...] brackets (00a Sec 4 / 00d Sec 7)
  LILITH_ANCIENT_UNIT_RX.lastIndex = 0;
  let lm: RegExpExecArray | null;
  while ((lm = LILITH_ANCIENT_UNIT_RX.exec(text)) !== null) {
    out.push({
      id: `fmt_lilith_unit_${lm.index}`,
      ruleId: 'fmt_lilith_unit',
      ruleCode: '00a.LILITH.UNIT',
      label: 'Đơn vị cổ trong khung Lilith',
      matchedText: lm[0],
      start: lm.index,
      end: lm.index + lm[0].length,
      severity: 'error',
      note: 'Trong khung [...] của Lilith bắt buộc dùng đơn vị hiện đại (giây/phút/giờ/mét), cấm canh giờ/khắc/thước/dặm.',
      suggestions: [],
    });
  }

  // 3. Invalid skill level format: cấp 5 (xx/100) or skill cấp 6+
  SKILL_CAP5_PROGRESS_RX.lastIndex = 0;
  let sm: RegExpExecArray | null;
  while ((sm = SKILL_CAP5_PROGRESS_RX.exec(text)) !== null) {
    out.push({
      id: `fmt_cap5_${sm.index}`,
      ruleId: 'fmt_cap5',
      ruleCode: '00a.SKILL.MAX',
      label: 'Sai định dạng kỹ năng cấp 5',
      matchedText: sm[0],
      start: sm.index,
      end: sm.index + sm[0].length,
      severity: 'error',
      note: 'Kỹ năng cấp 5 ghi [max], không ghi (xx/100).',
      suggestions: ['cấp 5 [max]'],
    });
  }

  SKILL_INVALID_TIER_RX.lastIndex = 0;
  let skm: RegExpExecArray | null;
  while ((skm = SKILL_INVALID_TIER_RX.exec(text)) !== null) {
    out.push({
      id: `fmt_cap6_${skm.index}`,
      ruleId: 'fmt_cap6',
      ruleCode: '00a.SKILL.TIER',
      label: 'Vượt trần cấp kỹ năng',
      matchedText: skm[0],
      start: skm.index,
      end: skm.index + skm[0].length,
      severity: 'error',
      note: 'Kỹ năng chuẩn trần cấp 5 [max], không dùng cấp 6+.',
      suggestions: [],
    });
  }

  return out;
}

function collectStructuralToneAlerts(text: string, toneKey?: string): LintMatch[] {
  const out: LintMatch[] = [];

  if (toneKey === 'tone_2' || toneKey === 'tone_3') {
    const paragraphs = text.split(/\n\s*\n+/);
    let offset = 0;
    for (const para of paragraphs) {
      const trimmed = para.trim();
      const pos = text.indexOf(para, offset);
      offset = pos >= 0 ? pos + para.length : offset;
      if (trimmed && !/^\[/.test(trimmed) && !/^(\*{3,}|-{3,}|—{3,})$/.test(trimmed)) {
        const sentenceCount = trimmed
          .split(/[.!?…]+/)
          .map((s) => s.trim())
          .filter((s) => s.length >= 6).length;
        if (sentenceCount >= 4) {
          const leadingWs = para.length - para.trimStart().length;
          const start = Math.max(0, pos + leadingWs);
          const matchedText = trimmed.slice(0, 48);
          out.push({
            id: `tone_wall_${start}`,
            ruleId: 'tone_wall_of_text',
            ruleCode: `TONE.${toneKey.toUpperCase()}.PARA`,
            label: `Đoạn dài ≥4 câu (${toneKey})`,
            matchedText,
            start,
            end: start + matchedText.length,
            severity: 'style',
            note: `Tông ${toneKey === 'tone_2' ? '2 (Chế tạo/Suy luận)' : '3 (Chiến đấu)'} nên ngắt đoạn ngắn ≤3 câu để giữ nhịp.`,
            suggestions: [],
            manualOnly: true,
          });
        }
      }
    }
  }

  if (toneKey === 'tone_3') {
    const scenes = splitScenes(text);
    let searchFrom = 0;
    scenes.forEach((scene, sIdx) => {
      const scenePos = Math.max(0, text.indexOf(scene, searchFrom));
      searchFrom = scenePos + scene.length;
      const rx = new RegExp(SFX_LINE_OR_TOKEN_RX.source, SFX_LINE_OR_TOKEN_RX.flags);
      const hitEntries: Array<{ text: string; index: number }> = [];
      let m: RegExpExecArray | null;
      while ((m = rx.exec(scene)) !== null) {
        if (m[0].length === 0) {
          rx.lastIndex += 1;
          continue;
        }
        hitEntries.push({ text: m[0], index: m.index });
      }
      if (hitEntries.length > 4) {
        const fifth = hitEntries[4];
        const leadingWs = fifth.text.length - fifth.text.trimStart().length;
        const cleanText = fifth.text.trim();
        const start = scenePos + fifth.index + leadingWs;
        const end = start + cleanText.length;
        out.push({
          id: `tone_sfx_s${sIdx + 1}_${start}`,
          ruleId: 'tone_sfx_cap',
          ruleCode: 'TONE.3.SFX',
          label: `Lạm dụng từ tượng thanh (${hitEntries.length}/4)`,
          matchedText: cleanText,
          start,
          end,
          severity: 'style',
          note: `Cảnh ${sIdx + 1} có ${hitEntries.length} tiếng SFX in hoa (Tông 3 khuyến nghị ≤4/cảnh).`,
          suggestions: [],
          manualOnly: true,
        });
      }
    });
  }

  return out;
}

export function runTier1Lint(
  text: string,
  ruleDocs: RuleDocRecord[],
  toneKey?: string,
  options?: Tier1LintOptions,
): Tier1LintReport {
  const compiledRules = getCompiledLintRules(ruleDocs);
  const freqEntries = buildFrequencyRegexes(ruleDocs);
  const enableSystemBracketLint = options?.enableSystemBracketLint ?? true;
  const suppressedSet = new Set<string>();
  for (const term of options?.ignoredTerms ?? []) {
    const clean = term.trim().toLowerCase();
    if (clean) suppressedSet.add(clean);
  }
  for (const term of options?.disabledTerms ?? []) {
    const clean = term.trim().toLowerCase();
    if (clean) suppressedSet.add(clean);
  }

  const rawMatches: LintMatch[] = [
    ...collectDeterministicFormatMatches(text, enableSystemBracketLint),
  ];
  const clicheMap = new Map<string, ClicheCount>();

  for (const { rule, regex, mergedSuggestions, replacementCode } of compiledRules) {
    const rawLiteral = rule.pattern ? extractRawLiteralFromPattern(rule.pattern) : '';
    if (rawLiteral && suppressedSet.has(rawLiteral)) {
      continue;
    }

    let hitCount = 0;
    let match: RegExpExecArray | null;
    regex.lastIndex = 0;
    while ((match = regex.exec(text)) !== null) {
      if (match[0].length === 0) {
        regex.lastIndex += 1;
        continue;
      }
      if (suppressedSet.has(match[0].trim().toLowerCase())) {
        continue;
      }
      // Whitelist narrator "hắn" (3rd-person MC narration) — only flag inside dialogue quotes
      if (match[0].trim().toLowerCase() === 'hắn') {
        const paraStart = text.lastIndexOf('\n', Math.max(0, match.index - 1)) + 1;
        const before = text.slice(paraStart, match.index);
        const lastOpenCurly = before.lastIndexOf('“');
        const lastCloseCurly = before.lastIndexOf('”');
        const straightQuotes = (before.match(/"/g) ?? []).length;
        const inDialogue = lastOpenCurly > lastCloseCurly || straightQuotes % 2 === 1;
        if (!inDialogue) {
          continue;
        }
      }
      hitCount += 1;
      rawMatches.push({
        id: `${rule.id}_${match.index}_${match.index + match[0].length}`,
        ruleId: rule.id,
        ruleCode: rule.code,
        label: rule.label,
        matchedText: match[0],
        start: match.index,
        end: match.index + match[0].length,
        severity: rule.severity ?? 'warning',
        note: rule.note,
        suggestions: mergedSuggestions,
        replacementCode,
        ...(rule.manualOnly ? { manualOnly: true } : {}),
      });
    }

    if (hitCount > 0) {
      clicheMap.set(rule.code, {
        label: rule.label,
        ruleCode: rule.code,
        count: hitCount,
        limit: rule.severity === 'error' ? 0 : 1,
        exceeded: rule.severity === 'error' ? hitCount > 0 : hitCount > 1,
      });
    }
  }

  rawMatches.push(...collectStructuralToneAlerts(text, toneKey));

  const severityWeight = { error: 3, warning: 2, style: 1 };
  rawMatches.sort((a, b) => {
    if (severityWeight[b.severity] !== severityWeight[a.severity]) {
      return severityWeight[b.severity] - severityWeight[a.severity];
    }
    return a.start - b.start;
  });

  const nonOverlapping: LintMatch[] = [];
  for (const m of rawMatches) {
    const overlapsExisting = nonOverlapping.some(
      (kept) => kept.start < m.end && m.start < kept.end,
    );
    if (!overlapsExisting) {
      nonOverlapping.push(m);
    }
  }
  nonOverlapping.sort((a, b) => {
    if (a.start !== b.start) return a.start - b.start;
    return severityWeight[b.severity] - severityWeight[a.severity];
  });

  const allMatches = nonOverlapping;

  let errorCount = 0;
  let warningCount = 0;
  let styleCount = 0;
  for (const m of allMatches) {
    if (m.severity === 'error') errorCount += 1;
    else if (m.severity === 'warning') warningCount += 1;
    else styleCount += 1;
  }

  const { sceneClicheAlerts, adjacentRepeatAlerts } = scanPerSceneCliches(text, freqEntries);
  const filteredSceneClicheAlerts =
    suppressedSet.size > 0
      ? sceneClicheAlerts.filter((a) => !suppressedSet.has(a.term.toLowerCase()))
      : sceneClicheAlerts;
  const filteredAdjacentRepeatAlerts =
    suppressedSet.size > 0
      ? adjacentRepeatAlerts.filter((a) => !suppressedSet.has(a.term.toLowerCase()))
      : adjacentRepeatAlerts;

  return {
    matches: allMatches,
    clicheCounts: Array.from(clicheMap.values()).sort((a, b) => b.count - a.count),
    sceneClicheAlerts: filteredSceneClicheAlerts,
    adjacentRepeatAlerts: filteredAdjacentRepeatAlerts,
    errorCount,
    warningCount,
    styleCount,
    wordCount: countWords(text),
    scannedAt: new Date().toISOString(),
  };
}
