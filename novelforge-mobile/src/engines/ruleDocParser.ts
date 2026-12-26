import type { RuleDocKey, StructuredRuleItem } from '../types/database';

function escapeRegexLiteral(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizePhrase(raw: string): string {
  return raw
    .replace(/[*_`~]/g, '')
    .replace(/^["'“”«»[\]()]+|["'“”«»[\]()]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildSafeWordBoundaryPattern(phrase: string): string {
  const escaped = escapeRegexLiteral(phrase);
  return `(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`;
}

function splitCandidateTerms(raw: string): string[] {
  const cleaned = raw.replace(/\([^)]*\)/g, ' ');
  return cleaned
    .split(/[,;/|•]+/)
    .map((part) => normalizePhrase(part))
    .filter((term) => term.length >= 2 && term.length <= 60 && !/^(?:vd|ví dụ|chú ý|lưu ý|ghi chú|không|cấm)$/i.test(term));
}

function extractQuotedTerms(line: string): string[] {
  const found: string[] = [];
  const rx = /[“"«`]([^”"»`\n]{2,55})[”"»`]/g;
  let m: RegExpExecArray | null;
  while ((m = rx.exec(line)) !== null) {
    const term = normalizePhrase(m[1]);
    if (term.length >= 2 && !/^(\.\.\.|…|x+|ch\.\d+)$/i.test(term)) {
      found.push(term);
    }
  }
  return found;
}

/**
 * Dynamically compiles 00d. Markdown (tables, arrow replacements, quoted forbidden terms)
 * into StructuredRuleItem[] for Tier-1 Regex Linter, Step 6 Patcher, and Deadlock Tester.
 * Zero hardcoded story words — editing 00d. Markdown immediately updates all checks.
 */
export function parse00dMarkdownToRules(markdown: string): StructuredRuleItem[] {
  if (!markdown || !markdown.trim()) return [];
  const lines = markdown.split(/\r?\n/);
  const rules: StructuredRuleItem[] = [];
  const seen = new Set<string>();

  let currentSectionNum = 0;
  let currentSectionLabel = '00d';
  let isSemanticSection = false;
  let tableRepColIsNoteOnly = false;

  const pushTerm = (term: string, replacements: string[], note: string, severity: 'error' | 'warning' | 'style') => {
    const normalized = normalizePhrase(term);
    if (normalized.length < 2 || normalized.length > 60) return;
    const dedupKey = normalized.toLowerCase();
    if (seen.has(dedupKey)) return;
    seen.add(dedupKey);

    const codePrefix = `00d.M${currentSectionNum}`;
    const idx = rules.length + 1;
    rules.push({
      id: `auto_00d_${idx}`,
      code: `${codePrefix}.${String(idx).padStart(2, '0')}`,
      label: currentSectionLabel,
      pattern: buildSafeWordBoundaryPattern(normalized),
      flags: 'giu',
      severity,
      replacements: replacements.filter(Boolean),
      note: note || currentSectionLabel,
    });
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      tableRepColIsNoteOnly = false;
      continue;
    }
    if (/^\|?\s*:?-{2,}/.test(line)) continue;

    // Track headings / numbered sections (Mục 0..7 or ## 1. ...)
    const headingMatch = line.match(/^#{1,4}\s*(.+)$/) || line.match(/^\*\*(M[ụu]c\s*\d+[^*]*)\*\*$/i);
    if (headingMatch) {
      tableRepColIsNoteOnly = false;
      const heading = headingMatch[1].replace(/[*`]/g, '').trim();
      const numMatch = heading.match(/(?:m[ụu]c|ph[ầa]n)\s*(\d+)/i) || heading.match(/^(\d+)[.)\s-]/);
      if (numMatch) {
        currentSectionNum = Number(numMatch[1]);
      }
      currentSectionLabel = heading.slice(0, 48);
      // Mục 6 or sections explicitly about narrative/semantic pacing/POV/trailer are semantic-only (Tier-2)
      isSemanticSection =
        currentSectionNum === 6 ||
        /ngữ nghĩa|tâm lý|nội cảm|trailer|nhịp kể|bôi chữ|tái miêu tả/i.test(heading);
      continue;
    }

    const severity: 'error' | 'warning' | 'style' =
      currentSectionNum === 0 || currentSectionNum === 1 || currentSectionNum === 2 || currentSectionNum === 5
        ? 'error'
        : isSemanticSection
          ? 'style'
          : 'warning';

    // 1. Markdown table row: | Forbidden term(s) | Replacement / Note | ...
    if (line.startsWith('|') && line.includes('|')) {
      const cells = line
        .replace(/^\|/, '')
        .replace(/\|$/, '')
        .split('|')
        .map((c) => c.trim());
      if (cells.length >= 2) {
        const headerJoined = cells.join(' ').toLowerCase();
        if (/^(từ cấm|cụm cấm|lỗi|nhóm|stt|mục|mã)\b/.test(headerJoined)) {
          const firstIsIdxHeader = /^(stt|mục|mã|#)$/i.test(cells[0]);
          const secondHeader = (firstIsIdxHeader ? (cells[2] ?? '') : (cells[1] ?? '')).toLowerCase();
          const looksLikeNoteHeader = /ghi chú|lý do|mô tả|giải thích|ngữ cảnh|ví dụ|note|reason/i.test(
            secondHeader,
          );
          const looksLikeReplacementHeader = /thay|gợi ý|đổi|chỉnh|sửa|từ chuẩn|replacement|suggest/i.test(
            secondHeader,
          );
          tableRepColIsNoteOnly = looksLikeNoteHeader && !looksLikeReplacementHeader;
          continue;
        }
        // Pick the column with banned terms (skip pure numeric index column)
        const firstIsIdx = /^\d+[.)]?$/.test(cells[0]);
        const banCol = firstIsIdx ? (cells[1] ?? '') : cells[0];
        const repCol = firstIsIdx ? (cells[2] ?? '') : (cells[1] ?? '');
        const noteCol = firstIsIdx ? (cells[3] ?? repCol) : (cells[2] ?? repCol);

        const isDeleteOnly = tableRepColIsNoteOnly || /cắt bỏ|xóa|bỏ thẳng/i.test(repCol);
        const replacements = isDeleteOnly ? [] : splitCandidateTerms(repCol).slice(0, 4);
        const banTerms = extractQuotedTerms(banCol);
        const candidates = banTerms.length > 0 ? banTerms : splitCandidateTerms(banCol);
        if (!isSemanticSection || banTerms.length > 0) {
          for (const t of candidates) {
            pushTerm(t, replacements, noteCol.replace(/[*`]/g, '').trim(), severity);
          }
        }
      }
      continue;
    }
    tableRepColIsNoteOnly = false;

    // 2. Arrow mapping bullet: - "cụm cấm" -> "cụm thay thế" (or => / →)
    const arrowMatch = line.match(/^[-*•\d.)\s]*(.+?)\s*(?:->|=>|→)\s*(.+)$/);
    if (arrowMatch) {
      const left = arrowMatch[1].trim();
      const right = arrowMatch[2].trim();
      const leftQuoted = extractQuotedTerms(left);
      const banTerms = leftQuoted.length > 0 ? leftQuoted : splitCandidateTerms(left.replace(/^[^:]+:\s*/, ''));
      const isDeleteOnly = /cắt bỏ|xóa|bỏ thẳng/i.test(right);
      const rightQuoted = extractQuotedTerms(right);
      const reps = isDeleteOnly
        ? []
        : (rightQuoted.length > 0 ? rightQuoted : splitCandidateTerms(right)).slice(0, 4);

      if (banTerms.length > 0 && (!isSemanticSection || leftQuoted.length > 0)) {
        for (const t of banTerms) {
          pushTerm(t, reps, `${currentSectionLabel}: ${right.replace(/[*`]/g, '').slice(0, 80)}`, severity);
        }
      }
      continue;
    }

    // 3. Bullet with explicit quoted banned phrases (skip semantic-only prose sections)
    if (!isSemanticSection && /^[-*•]/.test(line)) {
      const quoted = extractQuotedTerms(line);
      if (quoted.length > 0) {
        for (const t of quoted) {
          pushTerm(t, [], currentSectionLabel, severity);
        }
      }
    }
  }

  return rules;
}

/**
 * Dynamically compiles 00c. Markdown (replacement vocabulary / standard fantasy terms)
 * into StructuredRuleItem[] for merging suggestions with 00d. and Deadlock testing.
 */
export function parse00cMarkdownToRules(markdown: string): StructuredRuleItem[] {
  if (!markdown || !markdown.trim()) return [];
  const lines = markdown.split(/\r?\n/);
  const rules: StructuredRuleItem[] = [];
  let currentLabel = '00c';

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || /^\|?\s*:?-{2,}/.test(line)) continue;

    const headingMatch = line.match(/^#{1,4}\s*(.+)$/);
    if (headingMatch) {
      currentLabel = headingMatch[1].replace(/[*`]/g, '').trim().slice(0, 48);
      continue;
    }

    if (line.startsWith('|') && line.includes('|')) {
      const cells = line
        .replace(/^\|/, '')
        .replace(/\|$/, '')
        .split('|')
        .map((c) => c.trim());
      if (cells.length >= 2) {
        const headerJoined = cells.join(' ').toLowerCase();
        if (/^(từ gốc|từ cũ|nhóm|stt|thuật ngữ|cụm lỗi)\b/.test(headerJoined)) continue;
        const firstIsIdx = /^\d+[.)]?$/.test(cells[0]);
        const keyCol = firstIsIdx ? (cells[1] ?? '') : cells[0];
        const repCol = firstIsIdx ? (cells[2] ?? '') : (cells[1] ?? '');
        const reps = splitCandidateTerms(repCol).slice(0, 6);
        const keys = splitCandidateTerms(keyCol);
        if (keys.length > 0 && reps.length > 0) {
          const idx = rules.length + 1;
          rules.push({
            id: `auto_00c_${idx}`,
            code: `00c.${String(idx).padStart(2, '0')}`,
            label: keys[0],
            pattern: keys[0],
            replacements: reps,
            note: currentLabel,
          });
        }
      }
      continue;
    }

    const arrowMatch = line.match(/^[-*•\d.)\s]*(.+?)\s*(?:->|=>|→|:)\s*(.+)$/);
    if (arrowMatch) {
      const key = normalizePhrase(arrowMatch[1]);
      const reps = splitCandidateTerms(arrowMatch[2]).slice(0, 6);
      if (key.length >= 2 && key.length <= 50 && reps.length > 0) {
        const idx = rules.length + 1;
        rules.push({
          id: `auto_00c_${idx}`,
          code: `00c.${String(idx).padStart(2, '0')}`,
          label: key,
          pattern: key,
          replacements: reps,
          note: currentLabel,
        });
      }
    }
  }

  return rules;
}

export function compileStructuredRulesForDoc(
  docKey: RuleDocKey,
  contentMd: string,
): StructuredRuleItem[] | null {
  if (docKey === '00d') {
    return parse00dMarkdownToRules(contentMd);
  }
  if (docKey === '00c') {
    return parse00cMarkdownToRules(contentMd);
  }
  return null;
}

/**
 * Extracts only the semantic / narrative-level sections of 00d. (e.g., Mục 6 & general style notes)
 * so Step 5 (Tier-2 AI Style Audit) does not waste tokens re-reading raw regex word tables
 * that Tier-1 Code Linter already caught at 0 tokens.
 */
export function extractSemantic00dMarkdown(markdown: string): string {
  if (!markdown || !markdown.trim()) return '';
  const sections = splitMarkdownByHeadings(markdown);
  if (sections.length <= 1) return markdown.trim();

  const semanticSections = sections.filter((sec) =>
    /m[ụu]c\s*6|ngữ nghĩa|văn phong|nội cảm|trailer|nhịp|bôi chữ|tái miêu tả|độc thoại|miễn trừ|lưu ý chung/i.test(
      sec.heading,
    ),
  );

  if (semanticSections.length === 0) {
    // Fallback: keep intro + any non-table prose paragraphs so nothing important is lost
    const compact = markdown
      .split(/\r?\n/)
      .filter((l) => !l.trim().startsWith('|'))
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    return compact || markdown.trim();
  }

  return semanticSections.map((s) => s.fullText.trim()).join('\n\n');
}

export interface MarkdownSection {
  heading: string;
  level: number;
  body: string;
  fullText: string;
}

export function splitMarkdownByHeadings(markdown: string): MarkdownSection[] {
  const lines = markdown.split(/\r?\n/);
  const sections: MarkdownSection[] = [];
  let currentHeading = 'Mở đầu';
  let currentLevel = 1;
  let buf: string[] = [];

  const flush = () => {
    const fullText = buf.join('\n').trim();
    if (fullText) {
      const body = buf.slice(1).join('\n').trim();
      sections.push({
        heading: currentHeading,
        level: currentLevel,
        body: body || fullText,
        fullText,
      });
    }
    buf = [];
  };

  for (const line of lines) {
    const trimmed = line.trim();
    const mdHeading = trimmed.match(/^(#{1,3})\s+(.+)$/);
    const romanSection =
      !mdHeading &&
      trimmed.match(/^(?:\*\*)?(?:M[ỤU]C|PH[ẦA]N)\s+([IVX\d]+)[.:\-\s]+([^*]+?)(?:\*\*)?$/i);

    if (mdHeading) {
      flush();
      currentLevel = mdHeading[1].length;
      currentHeading = mdHeading[2].replace(/[*`]/g, '').trim();
      buf.push(line);
    } else if (romanSection) {
      flush();
      currentLevel = 2;
      currentHeading = `${romanSection[1]}. ${romanSection[2].trim()}`;
      buf.push(line);
    } else {
      buf.push(line);
    }
  }
  flush();
  return sections;
}

const STOP_WORDS = new Set([
  'mục', 'phần', 'chương', 'luật', 'quy', 'tắc', 'cơ', 'chế', 'hệ', 'thống', 'chung',
  'của', 'và', 'hoặc', 'cho', 'với', 'trong', 'theo', 'khi', 'này', 'các', 'một', 'những',
  'tầng', 'nền', 'bảng', 'sổ', 'nhóm', 'loại', 'cấp', 'bậc', 'điều', 'kiện', 'giới', 'hạn',
]);

function extractDynamicKeywords(section: MarkdownSection): string[] {
  const keywords = new Set<string>();

  const addPhrases = (src: string) => {
    // Split by punctuation/separators to preserve multi-word Vietnamese terms (e.g. "Linh Hoàn", "Trận Pháp")
    const cleaned = src
      .replace(/^[IVX\d]+[.):\-\s]+/i, '')
      .replace(/[*`#[\]]/g, ' ');
    for (const chunk of cleaned.split(/[—–\-:,;/|()&+]+/)) {
      const phrase = chunk.replace(/\s+/g, ' ').trim().toLowerCase();
      if (phrase.length >= 3 && phrase.length <= 42 && !STOP_WORDS.has(phrase)) {
        keywords.add(phrase);
      }
      // Also extract 2-word Vietnamese/English sub-phrases inside long headings
      const words = phrase.split(/\s+/).filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
      if (words.length >= 2 && words.length <= 6) {
        for (let i = 0; i < words.length - 1; i += 1) {
          const bigram = `${words[i]} ${words[i + 1]}`;
          if (bigram.length >= 5) keywords.add(bigram);
        }
      }
    }
  };

  addPhrases(section.heading);

  // Extract bold sub-headings/terms inside the first 12 lines of the section (purely data-driven from 00b.)
  const headLines = section.body.split(/\r?\n/).slice(0, 12);
  for (const line of headLines) {
    for (const m of line.matchAll(/\*\*([^*]{3,42})\*\*/g)) {
      addPhrases(m[1]);
    }
  }

  return Array.from(keywords);
}

export interface Extracted00bResult {
  text: string;
  matchedHeadings: string[];
  totalBranches: number;
  reductionPct: number;
}

/**
 * 100% Data-Driven 00b. Branch Extractor (ZERO hardcoded lore keywords).
 * Splits 00b. dynamically by its own headings, derives trigger terms from 00b.'s headings & bold terms,
 * and returns ONLY the verbatim matching branches for the current chapter context.
 * Adding new mechanics to 00b. automatically works with zero code changes!
 */
export function extractRelevant00bBranches(
  doc00bMd: string,
  contextText: string,
  maxChars = 6500,
): Extracted00bResult {
  const trimmed = doc00bMd.trim();
  if (!trimmed) {
    return { text: '', matchedHeadings: [], totalBranches: 0, reductionPct: 0 };
  }

  const sections = splitMarkdownByHeadings(trimmed);
  // If 00b. is short or flat (<= 2 sections), keep it intact verbatim
  if (sections.length <= 2 || trimmed.length <= 1600) {
    return {
      text: trimmed,
      matchedHeadings: sections.map((s) => s.heading),
      totalBranches: sections.length,
      reductionPct: 0,
    };
  }

  const haystack = contextText.toLowerCase();
  const scored: Array<{ sec: MarkdownSection; score: number }> = [];

  for (const sec of sections) {
    const keywords = extractDynamicKeywords(sec);
    let score = 0;
    for (const kw of keywords) {
      if (haystack.includes(kw)) {
        // Longer exact phrases carry higher precision weight
        score += kw.includes(' ') ? 3 : 1;
      }
    }
    if (score > 0) {
      scored.push({ sec, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);

  const selected: MarkdownSection[] = [];
  let totalLen = 0;
  for (const item of scored) {
    // Never chop a matched branch in half — preserve 100% verbatim rule boundaries
    if (selected.length > 0 && totalLen + item.sec.fullText.length > maxChars) {
      continue;
    }
    selected.push(item.sec);
    totalLen += item.sec.fullText.length;
  }

  if (selected.length === 0) {
    // No branch keyword matched yet (e.g., blank chapter outline): provide only heading index so AI knows what exists
    const indexOnly = [
      '[00B · CHỈ MỤC CÁC NHÁNH LUẬT NỀN (Chưa kích hoạt từ khóa nhánh cụ thể)]',
      ...sections.map((s) => `- ${s.heading}`),
    ].join('\n');
    const reductionPct = Math.max(0, Math.round((1 - indexOnly.length / trimmed.length) * 100));
    return {
      text: indexOnly,
      matchedHeadings: [],
      totalBranches: sections.length,
      reductionPct,
    };
  }

  const joined = selected.map((s) => s.fullText).join('\n\n');
  const reductionPct = Math.max(0, Math.round((1 - joined.length / trimmed.length) * 100));
  return {
    text: joined,
    matchedHeadings: selected.map((s) => s.heading),
    totalBranches: sections.length,
    reductionPct,
  };
}
