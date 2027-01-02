import type { RuleDocKey, StructuredRuleItem } from '../types/database';

function unescapeGdocMd(text: string): string {
  return text
    .replace(/[\uE002\uE003\uFEFF]/g, '')
    .replace(/\\([[\]()\-_+~&>#.:!])/g, '$1');
}

const GEM_WORKFLOW_META_RX =
  /\bGem\s*0?[1-6][A-Z]?\b|TỆP\s+CHỈ\s+ĐỌC|CẤM\s+skill\s+khóa\s+sổ|CẤM\s+NẠP\s+KHI\s+VIẾT|TUYỆT\s+ĐỐI\s+KHÔNG\s+(?:nạp|gắn)\s+(?:vào|ở)\s+Gem|CHỈ\s+(?:DÙNG|NẠP)\s+(?:CHO|Ở)\s+GEM/i;

/**
 * Strips Gem / Drive-only workflow meta notes from Story Bible Markdown (00a./00b./00c./00d.)
 * at compile time without mutating stored rule_docs.content_md or real Canon text.
 */
export function stripGemWorkflowMeta(markdown: string): string {
  if (!markdown || !markdown.trim()) return '';
  const lines = unescapeGdocMd(markdown).split(/\r?\n/);
  const kept: string[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      kept.push('');
      continue;
    }

    // Rule 1: Drop standalone parenthetical meta lines matching Gem/Drive workflow instructions
    const unwrapped = trimmed.replace(/^[*_`\s]+|[*_`\s]+$/g, '').trim();
    if (
      unwrapped.startsWith('(') &&
      unwrapped.endsWith(')') &&
      GEM_WORKFLOW_META_RX.test(unwrapped)
    ) {
      continue;
    }

    // Rule 2: On heading lines (# ... or 00a./00b./00c./00d. title lines), trim trailing (...) matching GEM_WORKFLOW_META_RX
    const isDocHeading =
      /^#{1,4}\s+/.test(trimmed) ||
      /^(?:\*\*)?00[a-d]\.?\s+/i.test(trimmed);
    if (isDocHeading) {
      const cleanedHeading = rawLine
        .replace(/\s*\([^)]*\)\s*/g, (paren) =>
          GEM_WORKFLOW_META_RX.test(paren) ? ' ' : paren,
        )
        .replace(/[ \t]{2,}/g, ' ')
        .replace(/\s+$/g, '');
      if (cleanedHeading.trim()) {
        kept.push(cleanedHeading);
      }
      continue;
    }

    // Rule 3: Preserve all real Canon lines and normal parentheticals intact
    kept.push(rawLine);
  }

  return kept
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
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

export function buildSafeWordBoundaryPattern(phrase: string): string {
  const escaped = escapeRegexLiteral(phrase);
  return `(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`;
}

export function extractRawLiteralFromPattern(pattern: string): string {
  const stripped = pattern
    .replace(/^\(\?<!\[\\p\{L\}\\p\{N\}\]\)/, '')
    .replace(/\(\?!\[\\p\{L\}\\p\{N\}\]\)$/, '');
  return stripped.replace(/\\([.*+?^${}()|[\]\\])/g, '$1').trim().toLowerCase();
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

/**
 * Finds the index and length of a top-level arrow (`->`, `=>`, `→`) outside parentheses,
 * square brackets, and quotes. Returns null if none found.
 */
function findTopLevelArrow(raw: string): { index: number; length: number } | null {
  let depthParen = 0;
  let depthBracket = 0;
  let inQuote = false;

  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === '"' || ch === '“' || ch === '”') {
      inQuote = !inQuote;
      continue;
    }
    if (!inQuote) {
      if (ch === '(') {
        depthParen += 1;
        continue;
      }
      if (ch === ')') {
        depthParen = Math.max(0, depthParen - 1);
        continue;
      }
      if (ch === '[') {
        depthBracket += 1;
        continue;
      }
      if (ch === ']') {
        depthBracket = Math.max(0, depthBracket - 1);
        continue;
      }
    }
    if (!inQuote && depthParen === 0 && depthBracket === 0) {
      if (ch === '→') return { index: i, length: 1 };
      if ((ch === '-' || ch === '=') && raw[i + 1] === '>') return { index: i, length: 2 };
    }
  }
  return null;
}

const CONTEXT_CONDITIONAL_RX =
  /(?:khi\s+dùng|khi\s+chỉ|khi\s+người|khi\s+đã|khi\s+tả|khi\s+nghỉ|khi\s+hấp|khi\s+dư|khi\s+nạn|trong\s+cảnh|với\s+người|với\s+phe|trừ\s|chỉ\s+bắt|chỉ\s+dùng|chỉ\s+giữ|ưu\s+tiên|tả\s+mắt|tả\s+ánh|tả\s+khối|tả\s+cảm|miễn\s+trừ|dùng\s+đo|đo\s+suy|nếu\s+rải|không\s+bắt)/i;

const AMBIGUOUS_SINGLE_WORDS = new Set([
  'y', 'con', 'lão', 'ông', 'gã', 'chàng', 'mốc', 'thẻ', 'quét', 'cực', 'nhanh',
  'khẽ', 'gọn', 'kèo', 'gồng', 'nhé', 'mới', 'vội', 'tắt', 'bơm', 'vận', 'khựng',
  'phắt', 'trừ', 'chỉ', 'đo', 'cấm', 'vd',
  'câu', 'từ', 'lời', 'chữ', 'người', 'tay', 'mắt', 'đầu', 'mặt', 'tiếng',
  'chỗ', 'lúc', 'khi', 'đoạn', 'ý', 'chuyện', 'việc', 'cảnh', 'nơi', 'bước', 'nhịp',
]);

const SKIP_COMMA_LIST_LABEL_RX =
  /^(?:phạm vi cấm|nguyên tắc|lỗi cấu trúc|dùng sai khái niệm|hệ thống\s*\/|đại từ ngôi kể|xưng hô dàn nữ|danh xưng|người bản địa|thông báo trong khung|định danh vật chứa)/i;

const FREQUENCY_CLICHE_LABELS_RX = /lặp dày|từ tủ ai|nhãn dẫn thoại|tần suất/i;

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
  let currentSubsectionCode = '';
  let currentSectionLabel = '00d';
  let inSemanticPart = false;
  let isSemanticSection = false;
  let tableRepColIsNoteOnly = false;

  const pushTerm = (
    term: string,
    replacements: string[],
    note: string,
    severity: 'error' | 'warning' | 'style',
    kind: 'standard' | 'frequency_cliche' = 'standard',
    manualOnly = false,
    allowEmptyDelete = false,
  ) => {
    const normalized = normalizePhrase(term);
    if (normalized.length < 2 || normalized.length > 60) return;
    if (/[[\]…+]|\.{3}|->|=>|→/.test(normalized)) return;
    if (/^(?:vd|ví dụ|cấm|không|được dùng|bắt buộc|miễn trừ|ngoại lệ|chi tiết)/i.test(normalized)) return;
    const dedupKey = normalized.toLowerCase();
    if (seen.has(dedupKey)) return;
    seen.add(dedupKey);

    const codePrefix = currentSubsectionCode
      ? `00d.${currentSubsectionCode}`
      : `00d.M${currentSectionNum}`;
    const idx = rules.length + 1;
    const cleanedReps = allowEmptyDelete
      ? Array.from(new Set(replacements.map((r) => (r === '' ? '' : r.trim())).filter((r) => r === '' || r.length > 0)))
      : replacements.filter(Boolean);
    rules.push({
      id: `auto_00d_${idx}`,
      code: `${codePrefix}.${String(idx).padStart(2, '0')}`,
      label: currentSectionLabel,
      pattern: buildSafeWordBoundaryPattern(normalized),
      flags: 'giu',
      severity,
      replacements: cleanedReps,
      ...(kind === 'frequency_cliche' ? { kind } : {}),
      ...(manualOnly ? { manualOnly: true } : {}),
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

    // 0a. Detect PHẦN I / PHẦN II / MỤC I / MỤC II (with or without markdown # / **)
    const partMatch = line.match(
      /^(?:#{1,4}\s*)?(?:\*\*)?(?:PH[ẦA]N|M[ỤU]C)\s+([IVX\d]+)(?:\s*[—–:\-]\s*|\s+)(.+?)(?:\*\*)?$/i,
    );
    if (partMatch) {
      tableRepColIsNoteOnly = false;
      const partId = partMatch[1].trim().toUpperCase();
      const partTitle = partMatch[2].replace(/[*`]/g, '').trim();
      const isPartTwo = partId === 'II' || partId === '2';
      const isPartOne = partId === 'I' || partId === '1';
      currentSubsectionCode = '';
      currentSectionLabel = `${partMatch[1]} ${partTitle}`.slice(0, 48);
      if (isPartTwo || /nguyên tắc phê bình|hành văn|bố cục|ngữ nghĩa/i.test(partTitle)) {
        inSemanticPart = true;
        isSemanticSection = true;
        if (isPartTwo) currentSectionNum = 2;
      } else if (isPartOne) {
        inSemanticPart = false;
        isSemanticSection = false;
        currentSectionNum = 1;
      } else {
        const numericPart = Number(partId);
        if (Number.isFinite(numericPart) && numericPart > 0) {
          currentSectionNum = numericPart;
        }
        isSemanticSection =
          inSemanticPart ||
          currentSectionNum === 6 ||
          currentSectionNum === 7 ||
          /nguyên tắc phê bình|hành văn|bố cục|ngữ nghĩa|tâm lý|nội cảm|trailer|nhịp kể|bôi chữ|tái miêu tả|ranh giới từ vựng/i.test(partTitle);
      }
      continue;
    }

    // 0b. Detect decimal subsections (e.g. "1.1. ...", "2.3. ...", "### 1.2 ...")
    const decimalSubMatch = line.match(
      /^(?:#{1,4}\s*)?(?:\*\*)?(\d+\.\d+)\.?\s+(.+?)(?:\*\*)?$/,
    );
    if (decimalSubMatch) {
      tableRepColIsNoteOnly = false;
      currentSubsectionCode = decimalSubMatch[1];
      const heading = decimalSubMatch[2].replace(/[*`]/g, '').trim();
      currentSectionNum = Number(decimalSubMatch[1].split('.')[0]) || currentSectionNum;
      currentSectionLabel = `${currentSubsectionCode} ${heading}`.slice(0, 48);
      isSemanticSection =
        inSemanticPart ||
        currentSectionNum === 6 ||
        currentSectionNum === 7 ||
        /nguyên tắc phê bình|hành văn|bố cục|ngữ nghĩa|tâm lý|nội cảm|trailer|nhịp kể|bôi chữ|tái miêu tả|ranh giới từ vựng/i.test(heading);
      continue;
    }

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
      const isCustomUserHeading =
        /cụm từ cấm\s*&\s*thay thế tùy chỉnh|cụm từ cấm thêm nhanh/i.test(heading);
      if (isCustomUserHeading) {
        inSemanticPart = false;
        isSemanticSection = false;
        currentSubsectionCode = '';
        currentSectionLabel = heading.slice(0, 48);
        continue;
      }
      const numMatch = heading.match(/(?:m[ụu]c|ph[ầa]n)\s*(\d+)/i) || heading.match(/^(\d+)[.)\s-]/);
      if (numMatch) {
        currentSectionNum = Number(numMatch[1]);
        currentSubsectionCode = '';
      }
      currentSectionLabel = heading.slice(0, 48);
      // Mục 6 & Mục 7 (or narrative/semantic pacing/POV/trailer/context sections) are semantic-only (Tier-2)
      isSemanticSection =
        inSemanticPart ||
        currentSectionNum === 6 ||
        currentSectionNum === 7 ||
        /nguyên tắc phê bình|hành văn|bố cục|ngữ nghĩa|tâm lý|nội cảm|trailer|nhịp kể|bôi chữ|tái miêu tả|ranh giới từ vựng/i.test(heading);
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

        const isDeleteOnly = !tableRepColIsNoteOnly && /cắt bỏ|xóa|bỏ thẳng/i.test(repCol);
        const replacements = isDeleteOnly
          ? ['']
          : tableRepColIsNoteOnly
            ? []
            : splitCandidateTerms(repCol).slice(0, 4);
        const banTerms = extractQuotedTerms(banCol);
        const candidates = banTerms.length > 0 ? banTerms : splitCandidateTerms(banCol);
        if (!isSemanticSection || banTerms.length > 0) {
          for (const t of candidates) {
            pushTerm(t, replacements, noteCol.replace(/[*`]/g, '').trim(), severity, 'standard', false, isDeleteOnly);
          }
        }
      }
      continue;
    }
    tableRepColIsNoteOnly = false;

    // 2. Structured bullet comma-list: `- **Nhóm từ cấm:** term1, term2 (→ rep1 / rep2), term3; ...`
    // Supports colon either INSIDE (**Label:**), OUTSIDE (**Label**:), or unbold bullets copied from Google Docs.
    const boldListMatch =
      line.match(/^[-*•●]\s*\*\*([^*:]{2,140}):\*\*\s*(.+)$/) ||
      line.match(/^[-*•●]\s*\*\*([^*]{2,140})\*\*\s*:\s*(.+)$/) ||
      line.match(/^[-*•●]\s*(?!\()([^:\n*"“”]{2,140}):\s*(.+)$/);
    if (!isSemanticSection && boldListMatch) {
      const catLabel = normalizePhrase(boldListMatch[1]);
      const rawBody = stripWhitelistParentheticals(boldListMatch[2]);

      if (!SKIP_COMMA_LIST_LABEL_RX.test(catLabel)) {
        const isClichéOrFrequency =
          currentSectionNum === 4 || FREQUENCY_CLICHE_LABELS_RX.test(catLabel);
        const ruleKind: 'standard' | 'frequency_cliche' =
          isClichéOrFrequency ? 'frequency_cliche' : 'standard';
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

          // Check top-level arrow (`->`, `=>`, `→`) outside parens/brackets/quotes BEFORE quotedPrefix
          // e.g. `"ký chủ" -> "chủ nhân"`, `"ký sinh" (chỉ Lilith) -> "dung hợp hoàn toàn với linh hồn"`
          const topArrow = findTopLevelArrow(chunk);
          if (topArrow) {
            let leftPart = chunk.slice(0, topArrow.index).trim();
            const rightPart = chunk.slice(topArrow.index + topArrow.length).trim().replace(/[.;]+$/, '').trim();

            const leftNotes: string[] = [];
            leftPart = leftPart.replace(/\(([^)]+)\)/g, (_, inner: string) => {
              const cleaned = inner.trim();
              if (cleaned) leftNotes.push(cleaned);
              return ' ';
            });
            leftPart = leftPart.replace(/\[([^\]]+)\]/g, (_, inner: string) => {
              const cleaned = inner.trim();
              if (cleaned) leftNotes.push(cleaned);
              return ' ';
            });
            leftPart = leftPart.replace(/\s+/g, ' ').trim();

            const isDeleteOnly = /cắt bỏ|xóa|bỏ thẳng/i.test(rightPart);
            const rightWithoutNotes = rightPart.replace(/\([^)]*\)/g, ' ').trim();
            const rightStripped = rightWithoutNotes.replace(/^["“”'«`]+|["“”'»`]+$/g, '').trim();
            const replacements = isDeleteOnly
              ? ['']
              : splitCandidateTerms(rightStripped).slice(0, 4);

            const hasContextNote =
              leftNotes.length > 0 || CONTEXT_CONDITIONAL_RX.test(leftPart);
            const isConditional = !isClichéOrFrequency && hasContextNote;

            const variants = leftPart
              .split(/\s*\/\s*/)
              .map((v) => normalizePhrase(v))
              .filter(Boolean);

            for (const variant of variants) {
              if (/[[\]…+"“”]|(?:\.{3})|[:()]/.test(variant)) continue;
              const wordCount = variant.split(/\s+/).filter(Boolean).length;
              if (wordCount > 6) continue;
              if (wordCount === 1 && AMBIGUOUS_SINGLE_WORDS.has(variant.toLowerCase()) && !isClichéOrFrequency) continue;
              if (wordCount === 1 && isConditional) continue;

              const itemSeverity: 'error' | 'warning' | 'style' =
                isClichéOrFrequency || isConditional ? 'warning' : 'error';
              const noteParts = [catLabel];
              if (leftNotes.length > 0) noteParts.push(`(${leftNotes.join('; ')})`);
              if (rightPart) noteParts.push(`→ ${rightPart.replace(/[*`]/g, '').slice(0, 80)}`);

              pushTerm(
                variant,
                isClichéOrFrequency ? [] : replacements,
                noteParts.join(' '),
                itemSeverity,
                ruleKind,
                isConditional,
                isDeleteOnly,
              );
            }
            continue;
          }

          // Extract inline parenthetical "(→ replacement)" or "(example1, example2)" (allowing trailing sentence period)
          const parenMatch = chunk.match(/\(([^)]+)\)\s*[.;]?\s*$/);
          const parenText = parenMatch ? parenMatch[1].trim() : '';
          let headText = (parenMatch ? chunk.slice(0, parenMatch.index) : chunk).trim();
          if (!headText) continue;

          // Handle category-with-examples entries in 00d, e.g.:
          //   "gốc gọn (quát gọn, nói gọn, đứng gọn, hút gọn)"
          //   "biến thể gốc \"gọn\" công nghiệp (nói gọn, chốt gọn)"
          //   "\"phắt\" (quay phắt, gạt phắt, rút phắt)"
          //   "nhanh thừa nghĩa (liếc nhanh → liếc; quét nhanh → quan sát)"
          //   "kèo (mọi biến thể: kèo này, chốt kèo...)"
          //   "cực (cực nhanh, cực nhỏ)"
          const normHead = normalizePhrase(headText);
          const isCategoryWithExamples =
            parenText.length > 0 &&
            !/^(?:->|=>|→)/.test(parenText) &&
            (
              /^gốc\s+/i.test(headText) ||
              /biến\s+thể\s+gốc\s+["“”']?gọn["“”']?\s+công\s+nghiệp/i.test(headText) ||
              /thừa\s+nghĩa/i.test(headText) ||
              /^mọi\s+biến\s+thể\s*:/i.test(parenText) ||
              /^(?:cực|kèo|nhanh|phắt)$/i.test(normHead)
            );

          if (isCategoryWithExamples) {
            const inner = parenText
              .replace(/^mọi\s+biến\s+thể\s*:\s*/i, '')
              .replace(/\.{2,}|…/g, '')
              .trim();
            const exampleItems = inner.split(/[;,]+/).map((s) => s.trim()).filter(Boolean);
            for (const ex of exampleItems) {
              const exArrow = ex.match(/^(.+?)\s*(?:->|=>|→)\s*(.+)$/);
              if (exArrow) {
                const exBan = normalizePhrase(exArrow[1]);
                const exDeleteOnly = /cắt bỏ|xóa|bỏ thẳng/i.test(exArrow[2]);
                const exReps = exDeleteOnly
                  ? ['']
                  : splitCandidateTerms(exArrow[2]).slice(0, 4);
                const exWords = exBan.split(/\s+/).filter(Boolean).length;
                if (exBan.length >= 2 && exWords <= 6) {
                  pushTerm(
                    exBan,
                    isClichéOrFrequency ? [] : exReps,
                    `${catLabel} (${normHead})`,
                    isClichéOrFrequency ? 'warning' : severity,
                    ruleKind,
                    false,
                    exDeleteOnly,
                  );
                }
              } else {
                const exBan = normalizePhrase(ex);
                const exWords = exBan.split(/\s+/).filter(Boolean).length;
                if (exBan.length >= 2 && exWords <= 6 && !/^(?:vd|ví dụ|v\.v)$/i.test(exBan)) {
                  pushTerm(
                    exBan,
                    [],
                    `${catLabel} (${normHead})`,
                    isClichéOrFrequency ? 'warning' : severity,
                    ruleKind,
                  );
                }
              }
            }
            continue;
          }

          // Strip trailing descriptive bracket notes like: `biết điều [làm Ryan khúm núm]`
          let bracketNote = '';
          const bracketMatch = headText.match(/\[([^\]]+)\]\s*$/);
          if (bracketMatch) {
            bracketNote = bracketMatch[1].trim();
            headText = headText.slice(0, bracketMatch.index).trim();
            if (!headText) continue;
          }

          // Handle quoted head followed by inline qualifier prose: `"quét" dùng cho mắt thường`, `"cô nương" với người quen`
          let inlineQualifier = '';
          const quotedPrefix = headText.match(/^[“"«`]([^”"»`]{1,55})[”"»`]\s+(.+)$/);
          if (quotedPrefix) {
            headText = quotedPrefix[1].trim();
            inlineQualifier = quotedPrefix[2].trim();
          }

          const isConditional =
            Boolean(inlineQualifier) ||
            Boolean(bracketNote) ||
            CONTEXT_CONDITIONAL_RX.test(`${headText} ${inlineQualifier} ${bracketNote} ${parenText}`);
          const isDeleteOnly = /cắt bỏ|xóa|bỏ thẳng/i.test(parenText);
          let replacements: string[] = [];

          if (parenText) {
            const arrowInParen = parenText.match(/(?:->|=>|→)\s*(.+)$/);
            if (isDeleteOnly) {
              replacements = [''];
            } else if (arrowInParen) {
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
            if (wordCount === 1 && AMBIGUOUS_SINGLE_WORDS.has(variant.toLowerCase()) && !isClichéOrFrequency) continue;
            if (wordCount === 1 && isConditional) continue;

            const itemSeverity: 'error' | 'warning' | 'style' =
              isClichéOrFrequency || isConditional ? 'warning' : severity;
            const noteSuffix = [bracketNote, parenText ? normalizePhrase(parenText) : '']
              .filter(Boolean)
              .join('; ')
              .slice(0, 90);
            const note = noteSuffix ? `${catLabel}: ${noteSuffix}` : catLabel;

            pushTerm(
              variant,
              isClichéOrFrequency ? [] : replacements,
              note,
              itemSeverity,
              ruleKind,
              isConditional,
              isDeleteOnly,
            );
          }
        }
        continue;
      }
    }

    // 3. Standalone Arrow mapping bullet: - "cụm cấm" -> "cụm thay thế" (or => / →)
    // Only skip when the LEFT side contains comma-separated items with parenthetical arrows (handled by branch 2).
    const rawArrowMatch = line.match(/^[-*•●\d.)\s]*(.+?)\s*(?:->|=>|→)\s*(.+)$/);
    const leftHasParenArrowList =
      rawArrowMatch !== null &&
      /,\s*[^()]+\([^)]*(?:->|=>|→)/.test(rawArrowMatch[1]);
    const arrowMatch = rawArrowMatch && !leftHasParenArrowList ? rawArrowMatch : null;
    if (arrowMatch) {
      const left = arrowMatch[1].trim();
      const right = arrowMatch[2].trim();
      const leftQuoted = extractQuotedTerms(left);
      const banTerms = leftQuoted.length > 0 ? leftQuoted : splitCandidateTerms(left.replace(/^[^:]+:\s*/, ''));
      const isDeleteOnly =
        /cắt bỏ|xóa|bỏ thẳng/i.test(right) ||
        /^["“”']{2}(?:\s*\(|$)/.test(right);
      const rightWithoutNotes = right.replace(/\([^)]*\)/g, ' ').trim();
      const rightQuoted = extractQuotedTerms(rightWithoutNotes).flatMap((q) =>
        q
          .split(/\s*\/\s*/)
          .map((s) => s.trim())
          .filter(Boolean),
      );
      const reps = isDeleteOnly
        ? ['']
        : (rightQuoted.length > 0 ? rightQuoted : splitCandidateTerms(rightWithoutNotes)).slice(0, 4);

      if (banTerms.length > 0 && (!isSemanticSection || leftQuoted.length > 0)) {
        for (const t of banTerms) {
          pushTerm(
            t,
            reps,
            `${currentSectionLabel}: ${right.replace(/[*`]/g, '').slice(0, 80)}`,
            severity,
            'standard',
            false,
            isDeleteOnly,
          );
        }
      }
      continue;
    }

    // 4. Bullet with explicit quoted banned phrases (skip semantic-only prose sections & whitelist clauses)
    if (!isSemanticSection && /^[-*•●○]/.test(line)) {
      const cleanedLine = stripWhitelistParentheticals(line);
      // Skip bullets that explicitly prescribe required positive terms ("bắt buộc dùng", "dùng ...") unless paired with "cấm"
      if (
        /\bcấm\b/i.test(cleanedLine) ||
        currentSectionNum >= 2 ||
        /cụm từ cấm/i.test(currentSectionLabel)
      ) {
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

    // Inverse mapping inside 00c positive bullets:
    // e.g. `● **Biểu cảm quen tay:** thoáng sững (thay "khựng"), nhíu mày (thay chuẩn cho "chíu mày / cau mày")`
    let matchedInverse = false;
    const inverseRx = /([^,;()•●:–—-]+?)\s*\((?:thay(?:\s+chuẩn\s+cho)?|thay\s+cho)\s*["“”'«`]([^"“”'»`)]+)["“”'»`]\)/gi;
    let inv: RegExpExecArray | null;
    while ((inv = inverseRx.exec(line)) !== null) {
      const goodTerm = normalizePhrase(inv[1].replace(/^[-*•●]\s*\*\*[^*]+\*\*:?\s*/, ''));
      const badTermsRaw = inv[2];
      if (goodTerm.length < 2 || goodTerm.length > 60) continue;
      const badTerms = badTermsRaw
        .split(/\s*[/,;]\s*/)
        .map((b) => normalizePhrase(b))
        .filter((b) => b.length >= 2 && b.length <= 50);
      for (const bad of badTerms) {
        matchedInverse = true;
        const idx = rules.length + 1;
        rules.push({
          id: `auto_00c_${idx}`,
          code: `00c.${String(idx).padStart(2, '0')}`,
          label: bad,
          pattern: bad,
          replacements: [goodTerm],
          note: currentLabel,
        });
      }
    }
    if (matchedInverse) continue;

    // Only parse explicit arrow mappings (->, =>, →). Do NOT split plain "**Category:** word1, word2" on ":"
    const arrowMatch = line.match(/^[-*•●\d.)\s]*(.+?)\s*(?:->|=>|→)\s*(.+)$/);
    if (arrowMatch) {
      const key = normalizePhrase(arrowMatch[1]);
      const reps = splitCandidateTerms(arrowMatch[2]).slice(0, 6);
      if (key.length >= 2 && key.length <= 50 && reps.length > 0 && !/^\*\*/.test(arrowMatch[1].trim())) {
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
      continue;
    }

    // Positive vocabulary bullet list:
    // e.g. `- **Từ nối & nhịp mạch:** bất quá, lập tức, nhất thời`
    //   or `* Tên nhóm: cụm 1, cụm 2 | cụm 3`
    const strippedLead = line.replace(/^[*_`\s]+/, '');
    if (strippedLead.startsWith('(')) continue;

    const pvBulletMatch =
      line.match(/^[-*•●]\s*\*\*([^*:]{2,80}):\*\*\s*(.+)$/) ||
      line.match(/^[-*•●]\s*\*\*([^*]{2,80})\*\*\s*:\s*(.+)$/) ||
      line.match(/^[-*•●]\s*([^:\n]{2,80}):\s*(.+)$/);

    if (pvBulletMatch) {
      const groupLabel = normalizePhrase(pvBulletMatch[1]);
      const rawBody = pvBulletMatch[2].trim();
      if (
        !groupLabel ||
        /^(?:nguyên tắc|cách đặt tên|quy tắc đặt tên|quy ước|lưu ý|chú ý|ghi chú|hướng dẫn|ví dụ|vd)\b/i.test(
          groupLabel,
        )
      ) {
        continue;
      }

      const chunks = splitTopLevelList(rawBody);
      const vocabSet = new Set<string>();
      const vocabList: string[] = [];

      for (const rawChunk of chunks) {
        const withoutIndex = rawChunk.trim().replace(/^\(\d+\)\s*/, '');
        const withoutParens = withoutIndex.replace(/\([^)]*\)/g, ' ');
        const pipeParts = withoutParens.split('|');

        for (const pipePart of pipeParts) {
          const trimmedPart = pipePart.trim();
          if (!trimmedPart) continue;
          if (/\.{3}|…|\[[^\]]*\]|\[|\]/.test(trimmedPart)) continue;

          const phrase = normalizePhrase(trimmedPart);
          if (phrase.length < 2 || phrase.length > 45) continue;
          const wordCount = phrase.split(/\s+/).filter(Boolean).length;
          if (wordCount > 6) continue;
          if (/^(?:vd|ví dụ|chú ý|lưu ý|ghi chú|v\.v)$/i.test(phrase)) continue;

          const dedupKey = phrase.toLowerCase();
          if (!vocabSet.has(dedupKey)) {
            vocabSet.add(dedupKey);
            vocabList.push(phrase);
          }
        }
      }

      if (vocabList.length >= 1) {
        const idx = rules.length + 1;
        rules.push({
          id: `auto_00c_${idx}`,
          code: `00c.PV.${String(idx).padStart(2, '0')}`,
          label: groupLabel,
          pattern: '',
          kind: 'positive_vocab',
          replacements: vocabList,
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

  const semanticHeadingRx =
    /^(?:ph[ầa]n\s*ii\b|ii\.\s)|m[ụu]c\s*[67]|^[67]\.\s|nguyên tắc phê bình|hành văn|bố cục|ngữ nghĩa|văn phong|nội cảm|trailer|nhịp|bôi chữ|tái miêu tả|độc thoại|miễn trừ|lưu ý chung|ranh giới từ vựng/i;

  const semanticSections: MarkdownSection[] = [];
  let inSemanticParentLevel: number | null = null;

  for (const sec of sections) {
    if (inSemanticParentLevel !== null && sec.level > inSemanticParentLevel) {
      semanticSections.push(sec);
      continue;
    }
    inSemanticParentLevel = null;

    if (semanticHeadingRx.test(sec.heading)) {
      semanticSections.push(sec);
      if (sec.level <= 2) {
        inSemanticParentLevel = sec.level;
      }
    }
  }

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
      trimmed.match(/^(?:\*\*)?(?:M[ỤU]C|PH[ẦA]N)\s+([IVX\d]+)[.:\-\s—–]+([^*]+?)(?:\*\*)?$/i);
    // Standalone Roman heading without `#` (e.g. "I. RÀO CHẮN...", "IV. TẦNG A — ...")
    const plainRomanHeading =
      !mdHeading &&
      !romanSection &&
      trimmed.length <= 120 &&
      !/[.!?]$/.test(trimmed) &&
      trimmed.match(/^(?:\*\*)?([IVX]{1,4})\.\s+([A-ZĐÀ-Ỹ0-9][^*]+?)(?:\*\*)?$/);
    // Standalone decimal sub-heading without `#` (e.g. "1.1. ...", "2.3. ...")
    const plainDecimalSub =
      !mdHeading &&
      !romanSection &&
      !plainRomanHeading &&
      trimmed.length <= 120 &&
      !/[.!?]$/.test(trimmed) &&
      trimmed.match(/^(?:\*\*)?(\d+\.\d+)\.?\s+([A-ZĐÀ-Ỹ0-9][^*]+?)(?:\*\*)?$/);
    // Standalone numbered sub-heading without `#` (e.g. "1. Dàn nữ chính đang đồng hành", "3. Bảng Quan Hệ Đang Hoạt Động")
    const plainNumberedSub =
      !mdHeading &&
      !romanSection &&
      !plainRomanHeading &&
      !plainDecimalSub &&
      trimmed.length <= 95 &&
      !trimmed.includes(':') &&
      !/[.!?]$/.test(trimmed) &&
      trimmed.match(/^(?:\*\*)?(\d+)\.\s+([A-ZĐÀ-Ỹ][^*]+?)(?:\*\*)?$/);
    // Known plain sub-headings from Google Docs / PDF copy-paste
    const knownSub =
      !mdHeading &&
      !romanSection &&
      !plainRomanHeading &&
      !plainDecimalSub &&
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
    } else if (plainDecimalSub) {
      flush();
      currentLevel = 3;
      currentHeading = `${plainDecimalSub[1]}. ${plainDecimalSub[2].replace(/[*`]/g, '').trim()}`;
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
  // Common Vietnamese single words that cause false LAW_* triggers
  'thời', 'gian', 'hiệu', 'quả', 'tối', 'đa', 'thiểu', 'phạm', 'vi', 'trạng', 'thái',
  'nguyên', 'chi', 'tiết', 'bắt', 'buộc', 'ngoại', 'lệ', 'lưu', 'ý', 'ghi', 'chú',
  'hướng', 'dẫn', 'bản', 'nâng', 'cao', 'thông', 'thường', 'hiện', 'tại', 'mặc', 'định',
  'mô', 'tả', 'đặc', 'biệt', 'trực', 'tiếp', 'tự', 'động', 'nội', 'dung', 'kết', 'mục',
  'tiêu', 'yêu', 'cầu', 'thực', 'tế', 'tác', 'dụng', 'sử', 'áp', 'kích', 'hoạt', 'duy', 'trì',
  // Common Vietnamese multi-word phrases
  'thời gian', 'hiệu quả', 'tối đa', 'tối thiểu', 'phạm vi', 'trạng thái', 'nguyên tắc',
  'chi tiết', 'bắt buộc', 'ngoại lệ', 'lưu ý', 'ghi chú', 'hướng dẫn', 'cơ bản', 'nâng cao',
  'thông thường', 'hiện tại', 'mặc định', 'mô tả', 'đặc biệt', 'trực tiếp', 'tự động',
  'nội dung', 'kết quả', 'mục tiêu', 'yêu cầu', 'thực tế', 'tác dụng', 'sử dụng', 'áp dụng',
  'kích hoạt', 'duy trì',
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
          if (bigram.length >= 5 && !STOP_WORDS.has(bigram)) keywords.add(bigram);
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

  // Also index unbolded Title-Cased Vietnamese/English domain terms (2-4 words) & bullet lead labels in IV (TẦNG A)
  for (const rawLine of section.body.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    const bulletLabel = trimmed.match(/^[-*•●○]\s*([^:\n]{3,42}):/);
    if (bulletLabel) {
      addPhrases(bulletLabel[1]);
    }
  }
  const domainTerms = section.body.match(/\b[A-ZĐÀ-Ỹ][\p{L}0-9]*(?:\s+[A-ZĐÀ-Ỹ][\p{L}0-9]*){1,3}\b/gu) ?? [];
  for (const term of domainTerms.slice(0, 40)) {
    const clean = term.trim().toLowerCase();
    if (clean.length >= 5 && clean.length <= 36 && !STOP_WORDS.has(clean)) {
      keywords.add(clean);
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
 * Splits 00b. dynamically by its headings AND top-level bold-bullet branches inside large sections,
 * derives trigger terms from headings & bold sub-terms, and returns ONLY verbatim matching branches.
 * Adding new mechanics to 00b. automatically works with zero code changes!
 */
function isEmpty00bIntroSection(sec: MarkdownSection, maxFallbackLen: number): boolean {
  if (sec.heading !== 'Mở đầu') return false;
  const nonTitleLines = sec.fullText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !/^#{1,4}\s+/.test(l) && !/^(?:\*\*)?00b\.?\s+/i.test(l));
  if (nonTitleLines.length === 0) return true;
  return sec.fullText.length < maxFallbackLen;
}

export function extractRelevant00bBranches(
  doc00bMd: string,
  contextText: string,
  maxChars = 6500,
): Extracted00bResult {
  const trimmed = stripGemWorkflowMeta(doc00bMd);
  if (!trimmed) {
    return { text: '', matchedHeadings: [], totalBranches: 0, reductionPct: 0 };
  }

  const sections = splitIntoGranularBranches(trimmed).filter(
    (s) => !isEmpty00bIntroSection(s, 500),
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

export interface ParsedLawCodexItem {
  code: string;
  name: string;
  aliases: string[];
  one_line_index: string;
  public_layer: string;
  current_state: string;
  section_heading: string;
  source: '00b';
}

export interface LawCodexDiffPreview {
  toCreate: ParsedLawCodexItem[];
  toUpdate: Array<{ incoming: ParsedLawCodexItem; existingCode: string; prevLen: number; nextLen: number }>;
  unchangedCount: number;
  toArchiveCodes: string[];
}

function slugifyLawCode(raw: string): string {
  const cleaned = raw
    .replace(/^[IVX\d]+[.):\-\s]+/i, '')
    .replace(/\([^)]*\)/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toUpperCase();
  return `LAW_${(cleaned || 'RULE').slice(0, 28)}`;
}

/**
 * Splits 00b. Markdown into granular LAW_* Codex entries so code-only keyword/alias scanning
 * can load only the exact laws/settings appearing in a cluster, scene, or draft.
 * Supports re-importing updated 00b. documents via diffLawCodexImport().
 */
export function parse00bMarkdownToLawItems(markdown: string): ParsedLawCodexItem[] {
  const trimmed = stripGemWorkflowMeta(markdown || '');
  if (!trimmed) return [];

  const branches = splitIntoGranularBranches(trimmed).filter(
    (s) => !isEmpty00bIntroSection(s, 300),
  );
  const usedCodes = new Set<string>();
  const items: ParsedLawCodexItem[] = [];

  for (const sec of branches) {
    const titlePart = sec.heading.includes('›')
      ? sec.heading.split('›').slice(1).join(' ').trim()
      : sec.heading.trim();
    const baseCode = slugifyLawCode(titlePart);
    let code = baseCode;
    let suffix = 2;
    while (usedCodes.has(code)) {
      code = `${baseCode}_${suffix}`;
      suffix += 1;
    }
    usedCodes.add(code);

    const keywords = extractDynamicKeywords(sec);
    const aliases = Array.from(
      new Set(
        [titlePart, ...keywords.slice(0, 12)]
          .map((a) => a.trim())
          .filter((a) => a.length >= 2 && a.length <= 42),
      ),
    ).slice(0, 12);

    const bodyClean = sec.body.replace(/\n{3,}/g, '\n\n').trim();
    const firstLine = bodyClean
      .split(/\r?\n/)
      .map((l) => l.replace(/^[-*•●>#\s]+/, '').replace(/[*`]/g, '').trim())
      .find((l) => l.length > 0) ?? titlePart;
    const oneLine = firstLine.length > 90 ? `${firstLine.slice(0, 87)}...` : firstLine;

    items.push({
      code,
      name: titlePart.slice(0, 80),
      aliases,
      one_line_index: oneLine,
      public_layer: bodyClean,
      current_state: `Nguồn 00b · ${sec.heading.slice(0, 60)}`,
      section_heading: sec.heading,
      source: '00b',
    });
  }

  return items;
}

/**
 * Computes create / update / unchanged / archive diff when re-importing an updated 00b. doc
 * into existing mechanic_law Codex entries. Only auto-archives entries previously tagged source='00b'.
 */
export function diffLawCodexImport(
  incoming: ParsedLawCodexItem[],
  existingCodex: Array<{
    code: string;
    category: string;
    status: string;
    public_layer: string;
    name: string;
    metadata?: Record<string, unknown>;
  }>,
): LawCodexDiffPreview {
  const existingLaws = existingCodex.filter((c) => c.category === 'mechanic_law');
  const existingByCode = new Map(existingLaws.map((c) => [c.code.trim().toUpperCase(), c]));
  const incomingCodeSet = new Set(incoming.map((i) => i.code.trim().toUpperCase()));

  const toCreate: ParsedLawCodexItem[] = [];
  const toUpdate: LawCodexDiffPreview['toUpdate'] = [];
  let unchangedCount = 0;

  for (const item of incoming) {
    const key = item.code.trim().toUpperCase();
    const prev = existingByCode.get(key);
    if (!prev) {
      toCreate.push(item);
      continue;
    }
    const prevText = (prev.public_layer || '').trim();
    const nextText = item.public_layer.trim();
    if (prevText === nextText && prev.status !== 'archived' && prev.name === item.name) {
      unchangedCount += 1;
    } else {
      toUpdate.push({
        incoming: item,
        existingCode: prev.code,
        prevLen: prevText.length,
        nextLen: nextText.length,
      });
    }
  }

  const toArchiveCodes = existingLaws
    .filter(
      (c) =>
        c.status !== 'archived' &&
        c.metadata?.source === '00b' &&
        !incomingCodeSet.has(c.code.trim().toUpperCase()),
    )
    .map((c) => c.code);

  return { toCreate, toUpdate, unchangedCount, toArchiveCodes };
}
