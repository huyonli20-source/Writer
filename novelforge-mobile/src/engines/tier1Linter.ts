import type { RuleDocRecord, StructuredRuleItem } from '../types/database';
import type {
  ClicheCount,
  LintMatch,
  SceneClicheAlert,
  Tier1LintReport,
} from '../types/linter';
import { compileStructuredRulesForDoc } from './ruleDocParser';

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

function extractRawLiteralFromPattern(pattern: string): string {
  const stripped = pattern
    .replace(/^\(\?<!\[\\p\{L\}\\p\{N\}\]\)/, '')
    .replace(/\(\?!\[\\p\{L\}\\p\{N\}\]\)$/, '');
  return stripped.replace(/\\([.*+?^${}()|[\]\\])/g, '$1').trim().toLowerCase();
}

// Section 5.3 Step 5 Tier-1 AI Cliché Frequency Counter (> 2 occurrences per scene)
const SCENE_CLICHE_TERMS = ['lập tức', 'vội', 'khẽ', 'phắt', 'khựng', 'nhịp thở'] as const;
const SCENE_CLICHE_REGEXES = SCENE_CLICHE_TERMS.map((term) => {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return {
    term,
    regex: new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'giu'),
  };
});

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

  // Pre-compute normalized fields for 00c rules once
  const normalized00c = replacementRules.map((r00c) => ({
    item: r00c,
    codeAs00d: r00c.code.replace('00c', '00d'),
    patLower: (r00c.pattern || '').trim().toLowerCase(),
    labelLower: (r00c.label || '').trim().toLowerCase(),
  }));

  const compiled: CompiledLintRule[] = [];
  for (const rule of blacklistRules) {
    if (!rule.pattern) continue;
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

function scanPerSceneCliches(text: string): SceneClicheAlert[] {
  if (!text.trim()) return [];
  // Split scenes by horizontal rules / scene dividers (*** or ---) or treat entire draft as Scene 1
  const scenes = text
    .split(/\n\s*(?:\*{3,}|-{3,}|—{3,})\s*\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  const blocks = scenes.length > 0 ? scenes : [text];

  const alerts: SceneClicheAlert[] = [];
  blocks.forEach((sceneText, idx) => {
    for (const { term, regex } of SCENE_CLICHE_REGEXES) {
      regex.lastIndex = 0;
      const hits = sceneText.match(regex);
      const count = hits ? hits.length : 0;
      if (count > 2) {
        alerts.push({
          sceneNo: idx + 1,
          term,
          count,
          limit: 2,
        });
      }
    }
  });
  return alerts;
}

export function runTier1Lint(text: string, ruleDocs: RuleDocRecord[]): Tier1LintReport {
  const compiledRules = getCompiledLintRules(ruleDocs);

  const rawMatches: LintMatch[] = [];
  const clicheMap = new Map<string, ClicheCount>();

  for (const { rule, regex, mergedSuggestions, replacementCode } of compiledRules) {
    let hitCount = 0;
    let match: RegExpExecArray | null;
    regex.lastIndex = 0;
    while ((match = regex.exec(text)) !== null) {
      if (match[0].length === 0) {
        regex.lastIndex += 1;
        continue;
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

  const severityWeight = { error: 3, warning: 2, style: 1 };
  rawMatches.sort((a, b) => {
    if (a.start !== b.start) return a.start - b.start;
    return severityWeight[b.severity] - severityWeight[a.severity];
  });

  const nonOverlapping: LintMatch[] = [];
  let lastEnd = -1;
  for (const m of rawMatches) {
    if (m.start >= lastEnd) {
      nonOverlapping.push(m);
      lastEnd = m.end;
    }
  }

  let errorCount = 0;
  let warningCount = 0;
  let styleCount = 0;
  for (const m of nonOverlapping) {
    if (m.severity === 'error') errorCount += 1;
    else if (m.severity === 'warning') warningCount += 1;
    else styleCount += 1;
  }

  return {
    matches: nonOverlapping,
    clicheCounts: Array.from(clicheMap.values()).sort((a, b) => b.count - a.count),
    sceneClicheAlerts: scanPerSceneCliches(text),
    errorCount,
    warningCount,
    styleCount,
    wordCount: countWords(text),
    scannedAt: new Date().toISOString(),
  };
}
