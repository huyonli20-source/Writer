import type { RuleDocKey, StructuredRuleItem } from '../types/database';

function unescapeGdocMd(text: string): string {
  return text.replace(/\\([[\]()\-_+~&>#.:!])/g, '$1');
}

function escapeRegexLiteral(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizePhrase(raw: string): string {
  return unescapeGdocMd(raw)
    .replace(/[*_`~]/g, '')
    .replace(/^["'“”«»[\]()]+|["'“”«»[\]()]+$/g, '')
    .replace(/[.]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildSafeWordBoundaryPattern(phrase: string): string {
  const escaped = escapeRegexLiteral(phrase);
  return `(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`;
}

function splitCandidateTerms(raw: string): string[] {
  const cleaned = unescapeGdocMd(raw).replace(/\([^)]*\)/g, ' ');
  return cleaned
    .split(/[,;/|•]+/)
    .map((part) => normalizePhrase(part))
    .filter(
      (term) =>
        term.length >= 2 &&
        term.length <= 60 &&
        !/^(?:vd|ví dụ|chú ý|lưu ý|ghi chú|không|cấm|cắt bỏ|xóa|bỏ thẳng|hoặc cắt bỏ)$/i.test(term),
    );
}

function extractQuotedTerms(line: string): string[] {
  const found: string[] = [];
  const rx = /[“"«`]([^”"»`\n]{2,55})[”"»`]/g;
  let m: RegExpExecArray | null;
  while ((m = rx.exec(line)) !== null) {
    const term = normalizePhrase(m[1]);
    if (
      term.length >= 2 &&
      !/^(\.\.\.|…|x+|ch\.\d+|mốc\s*0[–-]6|chủ nhân|người nọ|người khuân vác|viên|hấp thu|niệm chú|cơ bản)$/i.test(
        term,
      ) &&
      !/[[\]…+]|\.{3}/.test(term)
    ) {
      found.push(term);
    }
  }
  return found;
}

/**
 * Splits a list by top-level `,` or `;` while preserving commas/semicolons inside parentheses or brackets.
 */
function splitTopLevelList(raw: string): string[] {
  const items: string[] = [];
  let buf = '';
  let depthParen = 0;
  let depthBracket = 0;
  let inQuote = false;

  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === '"' || ch === '“' || ch === '”') {
      inQuote = !inQuote;
    } else if (!inQuote) {
      if (ch === '(') depthParen += 1;
      else if (ch === ')') depthParen = Math.max(0, depthParen - 1);
      else if (ch === '[') depthBracket += 1;
      else if (ch === ']') depthBracket = Math.max(0, depthBracket - 1);
    }

    if (!inQuote && depthParen === 0 && depthBracket === 0 && (ch === ',' || ch === ';')) {
      const part = buf.trim();
      if (part) items.push(part);
      buf = '';
    } else {
      buf += ch;
    }
  }
  const tail = buf.trim();
  if (tail) items.push(tail);
  return items;
}

const CONTEXT_CONDITIONAL_RX =
  /(?:khi\s+dùng|khi\s+chỉ|khi\s+người|khi\s+đã|khi\s+tả|khi\s+nghỉ|khi\s+hấp|khi\s+dư|khi\s+nạn|trong\s+cảnh|với\s+người|với\s+phe|trừ\s|chỉ\s+bắt|chỉ\s+dùng|chỉ\s+giữ|ưu\s+tiên|tả\s+mắt|tả\s+ánh|tả\s+khối|tả\s+cảm|miễn\s+trừ|dùng\s+đo|đo\s+suy|nếu\s+rải|không\s+bắt)/i;

const AMBIGUOUS_SINGLE_WORDS = new Set([
  'y', 'con', 'lão', 'ông', 'gã', 'chàng', 'mốc', 'thẻ', 'quét', 'cực', 'nhanh',
  'khẽ', 'gọn', 'kèo', 'gồng', 'nhé', 'mới', 'vội', 'tắt', 'bơm', 'vận', 'khựng',
  'phắt', 'trừ', 'chỉ', 'đo', 'cấm', 'vd',
]);

const SKIP_COMMA_LIST_LABEL_RX =
  /^(?:phạm vi cấm|nguyên tắc|lỗi cấu trúc|dùng sai khái niệm|hệ thống\s*\/|đại từ ngôi kể|xưng hô dàn nữ|danh xưng|người bản địa|thông báo trong khung|định danh vật chứa|từ thừa nghĩa|chồng động từ)/i;

/**
 * Strips trailing whitelist / reference notes such as "(Được dùng ...)", "(Tra 00c. ...)", "(Lưu ý: ...)"
 * so allowed terms are NEVER accidentally registered as banned rules.
 */
function stripWhitelistParentheticals(line: string): string {
  return line.replace(
    /\((?:được dùng|tra\s+00[a-d]|lưu ý|miễn trừ|đối chiếu|chỉ giữ|không bắt)[^)]*\)/gi,
    ' ',
  );
}

/**
 * Dynamically compiles 00d. Markdown (tables, arrow replacements, quoted forbidden terms,
 * AND structured `- **Category:** term1, term2 (→ replacement), ...` comma-lists)
 * into StructuredRuleItem[] for Tier-1 Regex Linter, Step 6 Patcher, and Deadlock Tester.
 * Zero hardcoded story words — editing 00d. Markdown immediately updates all checks.
 */
export function parse00dMarkdownToRules(markdown: string): StructuredRuleItem[] {
  if (!markdown || !markdown.trim()) return [];
  const normalizedMd = unescapeGdocMd(markdown);
  const lines = normalizedMd.split(/\r?\n/);
  const rules: StructuredRuleItem[] = [];
  const seen = new Set<string>();

  let currentSectionNum = 0;
  let currentSectionLabel = '00d';
  let isSemanticSection = false;
  let tableRepColIsNoteOnly = false;

  const pushTerm = (
    term: string,
    replacements: string[],
    note: string,
    severity: 'error' | 'warning' | 'style',
  ) => {
    const normalized = normalizePhrase(term);
    if (normalized.length < 2 || normalized.length > 60) return;
    if (/[[\]…+]|\.{3}|->|=>|→/.test(normalized)) return;
    if (/^(?:vd|ví dụ|cấm|không|được dùng|bắt buộc|miễn trừ|ngoại lệ|chi tiết)/i.test(normalized)) return;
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

    // Track headings / numbered sections (Mục 0..7, ## 1. ..., or plain "2. Từ tiên hiệp...")
    const headingMatch =
      line.match(/^#{1,4}\s*(.+)$/) ||
      line.match(/^\*\*(M[ụu]c\s*\d+[^*]*|\d+\.\s+[^*]+)\*\*$/i) ||
      (!line.includes(':') && !/[.!?]$/.test(line) && line.length <= 95
        ? line.match(/^(\d+\.\s+[A-ZĐÀ-Ỹ].+)$/)
        : null);

    if (headingMatch) {
      tableRepColIsNoteOnly = false;
      const heading = headingMatch[1].replace(/[*`]/g, '').trim();
      const numMatch = heading.match(/(?:m[ụu]c|ph[ầa]n)\s*(\d+)/i) || heading.match(/^(\d+)[.)\s-]/);
      if (numMatch) {
        currentSectionNum = Number(numMatch[1]);
      }
      currentSectionLabel = heading.slice(0, 48);
      // Mục 6 & Mục 7 (or narrative/semantic pacing/POV/trailer/context sections) are semantic-only (Tier-2)
      isSemanticSection =
        currentSectionNum === 6 ||
        currentSectionNum === 7 ||
        /ngữ nghĩa|tâm lý|nội cảm|trailer|nhịp kể|bôi chữ|tái miêu tả|ranh giới từ vựng/i.test(heading);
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

    // 2. Structured bullet comma-list: `- **Nhóm từ cấm:** term1, term2 (→ rep1 / rep2), term3; ...`
    // Supports colon either INSIDE (**Label:**) or OUTSIDE (**Label**:) bold markers (Google Docs exports inside!)
    const boldListMatch = line.match(/^[-*•●]\s*\*\*([^*:]{2,80}):\*\*\s*(.+)$/) ||
      line.match(/^[-*•●]\s*\*\*([^*]{2,80})\*\*\s*:\s*(.+)$/);
    if (!isSemanticSection && boldListMatch) {
      const catLabel = normalizePhrase(boldListMatch[1]);
      const rawBody = stripWhitelistParentheticals(boldListMatch[2]);

      if (!SKIP_COMMA_LIST_LABEL_RX.test(catLabel)) {
        const isClichéOrFrequency =
          currentSectionNum === 4 || /lặp dày|từ tủ ai|nhãn dẫn thoại/i.test(catLabel);
        const chunks = splitTopLevelList(rawBody);

        for (const rawChunk of chunks) {
          let chunk = rawChunk.trim();
          if (!chunk) continue;

          // Strip leading directive prefixes like "cấm ", "cấm lặp ", "tránh "
          chunk = chunk.replace(/^(?:cấm\s+lặp|cấm\s+dùng|cấm|tránh)\s+/i, '').trim();
          if (!chunk) continue;
          // Skip descriptive rules that are full prose sentences rather than term entries
          if (/^(?:bắt buộc|chỉ dùng|bỏ hoàn toàn|năng lượng|mọi biến thể|khi kể lại|được dùng)/i.test(chunk)) {
            continue;
          }

          // Extract inline parenthetical "(→ replacement)" or "(note)" (allowing trailing sentence period)
          const parenMatch = chunk.match(/\(([^)]+)\)\s*[.;]?\s*$/);
          const parenText = parenMatch ? parenMatch[1].trim() : '';
          let headText = (parenMatch ? chunk.slice(0, parenMatch.index) : chunk).trim();
          if (!headText) continue;

          // Handle quoted head followed by inline qualifier prose: `"quét" dùng cho mắt thường`, `"cô nương" với người quen`
          let inlineQualifier = '';
          const quotedPrefix = headText.match(/^[“"«`]([^”"»`]{1,55})[”"»`]\s+(.+)$/);
          if (quotedPrefix) {
            headText = quotedPrefix[1].trim();
            inlineQualifier = quotedPrefix[2].trim();
          }

          const isConditional =
            Boolean(inlineQualifier) ||
            CONTEXT_CONDITIONAL_RX.test(`${headText} ${inlineQualifier} ${parenText}`);
          const isDeleteOnly = /cắt bỏ|xóa|bỏ thẳng/i.test(parenText);
          let replacements: string[] = [];

          if (parenText && !isDeleteOnly && !isConditional) {
            const arrowInParen = parenText.match(/(?:->|=>|→)\s*(.+)$/);
            if (arrowInParen) {
              const repRaw = arrowInParen[1].replace(/\b(?:hoặc cắt bỏ|hoặc bỏ)\b/gi, '').trim();
              replacements = splitCandidateTerms(repRaw).slice(0, 4);
            }
          }

          // Split slash-separated banned variants ("vội / vội vàng", "phòng họp / họp khẩn", "đường rãnh khắc / rãnh đá")
          const variants = headText
            .split(/\s*\/\s*/)
            .map((v) => normalizePhrase(v))
            .filter(Boolean);

          for (const variant of variants) {
            // Skip placeholders, stray quotes, overly long prose sentences (>6 words), or ambiguous single words
            if (/[[\]…+"“”]|(?:\.{3})|[:()]/.test(variant)) continue;
            const wordCount = variant.split(/\s+/).filter(Boolean).length;
            if (wordCount > 6) continue;
            if (wordCount === 1 && AMBIGUOUS_SINGLE_WORDS.has(variant.toLowerCase())) continue;
            if (wordCount === 1 && isConditional) continue;

            const itemSeverity: 'error' | 'warning' | 'style' =
              isClichéOrFrequency || isConditional ? 'warning' : severity;
            const note = parenText
              ? `${catLabel}: ${normalizePhrase(parenText).slice(0, 90)}`
              : catLabel;

            pushTerm(variant, isConditional || isClichéOrFrequency ? [] : replacements, note, itemSeverity);
          }
        }
        continue;
      }
    }

    // 3. Standalone Arrow mapping bullet: - "cụm cấm" -> "cụm thay thế" (or => / →)
    // Only when the line does NOT have multiple comma-separated items with parenthetical arrows
    const arrowMatch =
      !line.includes('(') ? line.match(/^[-*•●\d.)\s]*(.+?)\s*(?:->|=>|→)\s*(.+)$/) : null;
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

    // 4. Bullet with explicit quoted banned phrases (skip semantic-only prose sections & whitelist clauses)
    if (!isSemanticSection && /^[-*•●○]/.test(line)) {
      const cleanedLine = stripWhitelistParentheticals(line);
      // Skip bullets that explicitly prescribe required positive terms ("bắt buộc dùng", "dùng ...") unless paired with "cấm"
      if (/\bcấm\b/i.test(cleanedLine) || currentSectionNum >= 2) {
        const quoted = extractQuotedTerms(cleanedLine);
        for (const t of quoted) {
          const wordCount = t.split(/\s+/).filter(Boolean).length;
          if (wordCount === 1 && AMBIGUOUS_SINGLE_WORDS.has(t.toLowerCase())) continue;
          // Skip positive replacement quoted right after "(bắt buộc dùng ...)" or "(dùng ...)"
          const escaped = escapeRegexLiteral(t);
          const isPrescribedReplacement = new RegExp(
            `(?:bắt buộc dùng|đổi sang|thay bằng|dùng)\\s*[“"\`]${escaped}[”"\`]`,
            'iu',
          ).test(cleanedLine);
          if (isPrescribedReplacement) continue;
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
  const lines = unescapeGdocMd(markdown).split(/\r?\n/);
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

    const arrowMatch = line.match(/^[-*•●\d.)\s]*(.+?)\s*(?:->|=>|→|:)\s*(.+)$/);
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
 * Extracts only the semantic / narrative-level sections of 00d. (e.g., Mục 6 & Mục 7 & general style notes)
 * so Step 5 (Tier-2 AI Style Audit) does not waste tokens re-reading raw regex word lists
 * that Tier-1 Code Linter already caught at 0 tokens.
 */
export function extractSemantic00dMarkdown(markdown: string): string {
  if (!markdown || !markdown.trim()) return '';
  const sections = splitMarkdownByHeadings(markdown);
  if (sections.length <= 1) return markdown.trim();

  const semanticSections = sections.filter((sec) =>
    /m[ụu]c\s*[67]|^[67]\.\s|ngữ nghĩa|văn phong|nội cảm|trailer|nhịp|bôi chữ|tái miêu tả|độc thoại|miễn trừ|lưu ý chung|ranh giới từ vựng/i.test(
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

const KNOWN_PLAIN_SUBHEADING_RX =
  /^(?:Bảng Chỉ Số\s*&\s*Kỹ Năng|Trang Bị,\s*Tài Sản\s*&\s*Hậu Phương|Ranh giới nhận thức MC.*|Bảng Quan Hệ Đang Hoạt Động|Tầng Tạm Khuất Tuyến.*)$/i;

export function splitMarkdownByHeadings(markdown: string): MarkdownSection[] {
  const lines = unescapeGdocMd(markdown).split(/\r?\n/);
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
    const mdHeading = trimmed.match(/^(#{1,4})\s+(.+)$/);
    const romanSection =
      !mdHeading &&
      trimmed.match(/^(?:\*\*)?(?:M[ỤU]C|PH[ẦA]N)\s+([IVX\d]+)[.:\-\s]+([^*]+?)(?:\*\*)?$/i);
    // Standalone Roman heading without `#` (e.g. "I. RÀO CHẮN...", "IV. TẦNG A — ...")
    const plainRomanHeading =
      !mdHeading &&
      !romanSection &&
      trimmed.length <= 120 &&
      !/[.!?]$/.test(trimmed) &&
      trimmed.match(/^(?:\*\*)?([IVX]{1,4})\.\s+([A-ZĐÀ-Ỹ0-9][^*]+?)(?:\*\*)?$/);
    // Standalone numbered sub-heading without `#` (e.g. "1. Dàn nữ chính đang đồng hành", "3. Bảng Quan Hệ Đang Hoạt Động")
    const plainNumberedSub =
      !mdHeading &&
      !romanSection &&
      !plainRomanHeading &&
      trimmed.length <= 95 &&
      !trimmed.includes(':') &&
      !/[.!?]$/.test(trimmed) &&
      trimmed.match(/^(?:\*\*)?(\d+)\.\s+([A-ZĐÀ-Ỹ][^*]+?)(?:\*\*)?$/);
    // Known plain sub-headings from Google Docs / PDF copy-paste
    const knownSub =
      !mdHeading &&
      !romanSection &&
      !plainRomanHeading &&
      !plainNumberedSub &&
      KNOWN_PLAIN_SUBHEADING_RX.test(trimmed.replace(/[*`]/g, '').trim());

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
    } else if (plainRomanHeading) {
      flush();
      currentLevel = 2;
      currentHeading = `${plainRomanHeading[1]}. ${plainRomanHeading[2].replace(/[*`]/g, '').trim()}`;
      buf.push(line);
    } else if (plainNumberedSub) {
      flush();
      currentLevel = 3;
      currentHeading = `${plainNumberedSub[1]}. ${plainNumberedSub[2].replace(/[*`]/g, '').trim()}`;
      buf.push(line);
    } else if (knownSub) {
      flush();
      currentLevel = 3;
      currentHeading = trimmed.replace(/[*`]/g, '').trim();
      buf.push(line);
    } else {
      buf.push(line);
    }
  }
  flush();
  return sections;
}

function getIndentWidth(rawLine: string): number {
  let width = 0;
  for (const ch of rawLine) {
    if (ch === ' ') width += 1;
    else if (ch === '\t') width += 2;
    else break;
  }
  return width;
}

/**
 * Splits oversized heading sections (such as 00b. "IV. TẦNG A" containing 10+ major mechanics
 * as top-level bold bullets `- **Hệ thống Linh Hoàn:** ...`) into granular verbatim branches
 * so `extractRelevant00bBranches` can load ONLY the triggered rule branches (70-85% token reduction)
 * without ever truncating a rule boundary.
 */
export function splitIntoGranularBranches(markdown: string): MarkdownSection[] {
  const baseSections = splitMarkdownByHeadings(markdown);
  const granular: MarkdownSection[] = [];

  for (const sec of baseSections) {
    // Only split large sections (> 1000 chars) that contain >= 2 top-level bold-header bullets
    if (sec.fullText.length <= 1000) {
      granular.push(sec);
      continue;
    }

    const lines = sec.body.split(/\r?\n/);
    const candidates: Array<{ idx: number; indent: number; isTopSymbol: boolean; title: string }> = [];

    for (let i = 0; i < lines.length; i += 1) {
      const raw = lines[i];
      const trimmed = raw.trim();
      if (!trimmed) continue;
      const m =
        trimmed.match(/^([-*•●])\s*\*\*([^*]{3,95})\*\*\s*[:—–-]?/) ||
        trimmed.match(/^(●)\s*([^:\n]{3,90}):/);
      if (!m) continue;
      candidates.push({
        idx: i,
        indent: getIndentWidth(raw),
        isTopSymbol: m[1] === '●',
        title: m[2].replace(/[*`:—–-]+$/g, '').trim(),
      });
    }

    if (candidates.length < 2) {
      granular.push(sec);
      continue;
    }

    const hasTopSymbols = candidates.some((c) => c.isTopSymbol);
    const minIndent = Math.min(...candidates.map((c) => c.indent));
    const topBullets = candidates.filter((c) =>
      hasTopSymbols ? c.isTopSymbol : c.indent <= minIndent + 1,
    );

    if (topBullets.length < 2) {
      granular.push(sec);
      continue;
    }

    for (let b = 0; b < topBullets.length; b += 1) {
      const cur = topBullets[b];
      const endIdx = b + 1 < topBullets.length ? topBullets[b + 1].idx : lines.length;
      const chunkText = lines.slice(cur.idx, endIdx).join('\n').trim();
      if (!chunkText) continue;
      granular.push({
        heading: `${sec.heading} › ${cur.title}`,
        level: sec.level + 1,
        body: chunkText,
        fullText: `### ${cur.title}\n${chunkText}`,
      });
    }
  }

  return granular;
}

const STOP_WORDS = new Set([
  'mục', 'phần', 'chương', 'luật', 'quy', 'tắc', 'cơ', 'chế', 'hệ', 'thống', 'chung',
  'của', 'và', 'hoặc', 'cho', 'với', 'trong', 'theo', 'khi', 'này', 'các', 'một', 'những',
  'tầng', 'nền', 'bảng', 'sổ', 'nhóm', 'loại', 'cấp', 'bậc', 'điều', 'kiện', 'giới', 'hạn',
  'canon', 'cứng', 'xuyên', 'truyện', 'cấm', 'xóa', 'rút', 'gọn', 'chuẩn', 'dài',
]);

function extractDynamicKeywords(section: MarkdownSection): string[] {
  const keywords = new Set<string>();

  const addPhrases = (src: string) => {
    // Split by punctuation/separators to preserve multi-word Vietnamese terms (e.g. "Linh Hoàn", "Trận Pháp")
    const cleaned = src
      .replace(/^[IVX\d]+[.):\-\s]+/i, '')
      .replace(/[*`#[\]›]/g, ' ');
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

  // Prioritize the branch's specific title (after "›" if child branch)
  const titlePart = section.heading.includes('›')
    ? section.heading.split('›').slice(1).join(' ')
    : section.heading;
  addPhrases(titlePart);

  // Extract all bold sub-headings/terms inside the branch (purely data-driven from 00b.)
  for (const m of section.body.matchAll(/\*\*([^*]{3,48})\*\*/g)) {
    addPhrases(m[1]);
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
 * Splits 00b. dynamically by its headings AND top-level bold-bullet branches inside large sections,
 * derives trigger terms from headings & bold sub-terms, and returns ONLY verbatim matching branches.
 * Adding new mechanics to 00b. automatically works with zero code changes!
 */
export function extractRelevant00bBranches(
  doc00bMd: string,
  contextText: string,
  maxChars = 6500,
): Extracted00bResult {
  const trimmed = unescapeGdocMd(doc00bMd).trim();
  if (!trimmed) {
    return { text: '', matchedHeadings: [], totalBranches: 0, reductionPct: 0 };
  }

  const sections = splitIntoGranularBranches(trimmed).filter(
    (s) => !(s.heading === 'Mở đầu' && s.fullText.length < 500),
  );
  // If 00b. is short or flat (<= 2 branches), keep it intact verbatim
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
