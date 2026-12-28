import type { RuleDocRecord, ToneKey } from '../types/database';
import type { DeadlockIssue, DeadlockReport } from '../types/linter';
import { compileStructuredRulesForDoc } from './ruleDocParser';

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
  let checkedRules = blacklist.length + replacements.length + toneDocs.length;

  // 1. Check whether any 00c replacement phrase triggers a 00d blacklist regex
  for (const repRule of replacements) {
    const candidates = repRule.replacements ?? [];
    for (const candidate of candidates) {
      for (const banRule of blacklist) {
        if (!banRule.pattern || banRule.kind === 'frequency_cliche') continue;
        try {
          const rx = new RegExp(banRule.pattern, banRule.flags || 'i');
          if (rx.test(candidate)) {
            issues.push({
              id: `dl_00c_00d_${repRule.code}_${banRule.code}_${candidate}`,
              severity: 'critical',
              type: '00c_triggers_00d',
              sourceRule: repRule.code,
              targetRule: banRule.code,
              sourceDocKey: '00c',
              matchedText: candidate,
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
    const quotedExamples = Array.from(toneDoc.content_md.matchAll(/[“"]([^”"\n]{4,90})[”"]/g)).map(
      (m) => m[1],
    );
    for (const sample of quotedExamples) {
      for (const banRule of blacklist) {
        if (!banRule.pattern || banRule.kind === 'frequency_cliche') continue;
        try {
          const rx = new RegExp(banRule.pattern, banRule.flags || 'i');
          if (rx.test(sample)) {
            issues.push({
              id: `dl_tone_${toneDoc.doc_key}_${banRule.code}_${sample.slice(0, 12)}`,
              severity: 'warning',
              type: 'tone_collision',
              sourceRule: toneDoc.doc_key,
              targetRule: banRule.code,
              sourceDocKey: toneDoc.doc_key,
              matchedText: sample,
              toneScope: toneDoc.doc_key as ToneKey,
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
  const seenPatterns = new Map<string, string>();
  for (const banRule of blacklist) {
    const key = banRule.pattern.trim().toLowerCase();
    if (!key) continue;
    const prev = seenPatterns.get(key);
    if (prev) {
      issues.push({
        id: `dl_dup_${prev}_${banRule.code}`,
        severity: 'warning',
        type: 'duplicate_pattern',
        sourceRule: prev,
        targetRule: banRule.code,
        sourceDocKey: '00d',
        matchedText: banRule.pattern,
        summary: `Regex "${banRule.pattern}" bị trùng lặp giữa ${prev} và ${banRule.code}.`,
        recommendation: `Gộp hai quy tắc trùng nhau trong 00d để tránh đếm lỗi hai lần.`,
      });
    } else {
      seenPatterns.set(key, banRule.code);
    }
  }

  return {
    passed: issues.filter((i) => i.severity === 'critical').length === 0,
    checkedRules,
    issues,
    checkedAt: new Date().toISOString(),
  };
}
