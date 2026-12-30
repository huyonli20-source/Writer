import type { RuleDocRecord, ToneKey } from '../types/database';
import type { DeadlockIssue, DeadlockReport } from '../types/linter';
import { compileStructuredRulesForDoc } from './ruleDocParser';

function findLineLocation(
  contentMd: string,
  needles: string[],
): { line?: number; excerpt?: string } {
  const validNeedles = needles
    .map((n) => n.trim().toLowerCase())
    .filter((n) => n.length >= 2);
  if (!contentMd || validNeedles.length === 0) return {};

  const lines = contentMd.split(/\r?\n/);
  for (let idx = 0; idx < lines.length; idx += 1) {
    const lower = lines[idx].toLowerCase();
    if (validNeedles.some((needle) => lower.includes(needle))) {
      return {
        line: idx + 1,
        excerpt: lines[idx].trim().slice(0, 180),
      };
    }
  }
  return {};
}

export function normalizeToneCompareText(value: string): string {
  let normalized = value
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
  while (
    normalized.length >= 2 &&
    ((normalized.startsWith('"') && normalized.endsWith('"')) ||
      (normalized.startsWith("'") && normalized.endsWith("'")))
  ) {
    normalized = normalized.slice(1, -1).trim();
  }
  return normalized.toLowerCase();
}

function extractAllowedToneTerms(contentMd: string): Set<string> {
  const allowed = new Set<string>();
  if (!contentMd) return allowed;
  const rx = /<!--\s*allow-in-tone\s*:\s*([\s\S]*?)-->/gi;
  for (const match of contentMd.matchAll(rx)) {
    const raw = match[1] ?? '';
    for (const part of raw.split(/[;\r\n]+/)) {
      const cleaned = normalizeToneCompareText(part);
      if (cleaned) allowed.add(cleaned);
    }
  }
  return allowed;
}

function isToneSampleAllowed(
  sample: string,
  sourceExcerpt: string | undefined,
  allowedTerms: Set<string>,
): boolean {
  if (allowedTerms.size === 0) return false;
  const normSample = normalizeToneCompareText(sample);
  if (!normSample) return false;
  if (allowedTerms.has(normSample)) return true;

  const normExcerpt = sourceExcerpt ? normalizeToneCompareText(sourceExcerpt) : '';
  for (const term of allowedTerms) {
    if (term.length < 3) continue;
    if (normSample.includes(term)) return true;
    if (normExcerpt && normExcerpt.includes(term)) return true;
  }
  return false;
}

export function runDeadlockTest(ruleDocs: RuleDocRecord[]): DeadlockReport {
  const doc00d = ruleDocs.find((d) => d.doc_key === '00d');
  const doc00c = ruleDocs.find((d) => d.doc_key === '00c');
  const toneDocs = ruleDocs.filter(
    (d) =>
      d.doc_key === 'tone_1' ||
      d.doc_key === 'tone_2' ||
      d.doc_key === 'tone_3' ||
      d.doc_key === 'tone_4',
  );

  const blacklist = Array.isArray(doc00d?.structured_json)
    ? doc00d.structured_json
    : doc00d
      ? (compileStructuredRulesForDoc('00d', doc00d.content_md) ?? [])
      : [];
  const replacements = Array.isArray(doc00c?.structured_json)
    ? doc00c.structured_json
    : doc00c
      ? (compileStructuredRulesForDoc('00c', doc00c.content_md) ?? [])
      : [];

  const issues: DeadlockIssue[] = [];
  const checkedRules = blacklist.length + replacements.length + toneDocs.length;

  // 1. Check whether any 00c replacement phrase triggers a 00d blacklist regex
  // (allow-in-tone is intentionally NOT applied to critical 00c_triggers_00d conflicts)
  for (const repRule of replacements) {
    const candidates = repRule.replacements ?? [];
    for (const candidate of candidates) {
      for (const banRule of blacklist) {
        if (!banRule.pattern || banRule.kind === 'frequency_cliche') continue;
        try {
          const rx = new RegExp(banRule.pattern, banRule.flags || 'i');
          if (rx.test(candidate)) {
            const sourceLoc = findLineLocation(doc00c?.content_md ?? '', [
              candidate,
              repRule.label,
              repRule.code,
            ]);
            const targetLoc = findLineLocation(doc00d?.content_md ?? '', [
              banRule.label,
              banRule.pattern,
              banRule.code,
            ]);
            issues.push({
              id: `dl_00c_00d_${repRule.code}_${banRule.code}_${candidate}`,
              severity: 'critical',
              type: '00c_triggers_00d',
              sourceRule: repRule.code,
              targetRule: banRule.code,
              sourceDocKey: '00c',
              matchedText: candidate,
              sourceLine: sourceLoc.line,
              sourceExcerpt: sourceLoc.excerpt,
              targetLine: targetLoc.line,
              targetExcerpt: targetLoc.excerpt,
              summary: `Cụm thay thế "${candidate}" trong ${repRule.code} lại kích hoạt luật cấm ${banRule.code} (${banRule.label}).`,
              recommendation: `Đổi cụm thay thế trong 00c hoặc thu hẹp regex "${banRule.pattern}" trong 00d.`,
            });
          }
        } catch {
          // Ignore invalid regex syntax here
        }
      }
    }
  }

  // 2. Check whether Tone 1–4 prose guidelines / examples collide with 00d bans
  for (const toneDoc of toneDocs) {
    const allowedTerms = extractAllowedToneTerms(toneDoc.content_md);
    const quotedExamples = Array.from(toneDoc.content_md.matchAll(/[“"]([^”"\n]{4,90})[”"]/g)).map(
      (m) => m[1],
    );
    for (const sample of quotedExamples) {
      const sourceLoc = findLineLocation(toneDoc.content_md, [sample]);
      if (isToneSampleAllowed(sample, sourceLoc.excerpt, allowedTerms)) continue;
      for (const banRule of blacklist) {
        if (!banRule.pattern || banRule.kind === 'frequency_cliche') continue;
        try {
          const rx = new RegExp(banRule.pattern, banRule.flags || 'i');
          if (rx.test(sample)) {
            const targetLoc = findLineLocation(doc00d?.content_md ?? '', [
              banRule.label,
              banRule.pattern,
              banRule.code,
            ]);
            issues.push({
              id: `dl_tone_${toneDoc.doc_key}_${banRule.code}_${sample.slice(0, 12)}`,
              severity: 'warning',
              type: 'tone_collision',
              sourceRule: toneDoc.doc_key,
              targetRule: banRule.code,
              sourceDocKey: toneDoc.doc_key,
              matchedText: sample,
              toneScope: toneDoc.doc_key as ToneKey,
              sourceLine: sourceLoc.line,
              sourceExcerpt: sourceLoc.excerpt,
              targetLine: targetLoc.line,
              targetExcerpt: targetLoc.excerpt,
              summary: `Ví dụ mẫu "${sample}" trong ${toneDoc.title} chạm luật cấm ${banRule.code}.`,
              recommendation: `Cập nhật câu ví dụ trong ${toneDoc.doc_key} hoặc thêm ngoại lệ tông cho ${banRule.code}.`,
            });
          }
        } catch {
          // Ignore invalid regex
        }
      }
    }
  }

  // 3. Detect duplicate patterns inside 00d
  const seenPatterns = new Map<string, { code: string; label: string }>();
  for (const banRule of blacklist) {
    const key = banRule.pattern.trim().toLowerCase();
    if (!key) continue;
    const prev = seenPatterns.get(key);
    if (prev) {
      const sourceLoc = findLineLocation(doc00d?.content_md ?? '', [
        prev.label,
        banRule.pattern,
        prev.code,
      ]);
      const targetLoc = findLineLocation(doc00d?.content_md ?? '', [
        banRule.label,
        banRule.code,
        banRule.pattern,
      ]);
      issues.push({
        id: `dl_dup_${prev.code}_${banRule.code}`,
        severity: 'warning',
        type: 'duplicate_pattern',
        sourceRule: prev.code,
        targetRule: banRule.code,
        sourceDocKey: '00d',
        matchedText: banRule.pattern,
        sourceLine: sourceLoc.line,
        sourceExcerpt: sourceLoc.excerpt,
        targetLine: targetLoc.line,
        targetExcerpt: targetLoc.excerpt,
        summary: `Regex "${banRule.pattern}" bị trùng lặp giữa ${prev.code} và ${banRule.code}.`,
        recommendation: `Gộp hai quy tắc trùng nhau trong 00d để tránh đếm lỗi hai lần.`,
      });
    } else {
      seenPatterns.set(key, { code: banRule.code, label: banRule.label });
    }
  }

  return {
    passed: issues.filter((i) => i.severity === 'critical').length === 0,
    checkedRules,
    issues,
    checkedAt: new Date().toISOString(),
  };
}
