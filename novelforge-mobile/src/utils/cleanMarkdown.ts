export type InlineRunType = 'text' | 'bold' | 'italic' | 'code';

export interface InlineRun {
  type: InlineRunType;
  value: string;
  bold?: boolean;
}

export interface CleanParagraphBlock {
  type: 'paragraph';
  runs: InlineRun[];
}

export interface CleanListItem {
  indent: number;
  runs: InlineRun[];
}

export interface CleanListBlock {
  type: 'list';
  ordered: boolean;
  items: CleanListItem[];
}

export interface CleanTableBlock {
  type: 'table';
  headers: InlineRun[][];
  rows: InlineRun[][][];
}

export interface CleanBlockquoteBlock {
  type: 'blockquote';
  lines: InlineRun[][];
}

export interface CleanDividerBlock {
  type: 'divider';
}

export type CleanBlock =
  | CleanParagraphBlock
  | CleanListBlock
  | CleanTableBlock
  | CleanBlockquoteBlock
  | CleanDividerBlock;

export interface CleanSection {
  id: string;
  heading: string;
  level: number;
  startLine: number;
  endLine: number;
  rawLines: string[];
  blocks: CleanBlock[];
}

export interface CleanTocItem {
  id: string;
  title: string;
  level: number;
  startLine: number;
}

export interface ParsedCleanDocument {
  sections: CleanSection[];
  toc: CleanTocItem[];
  totalLines: number;
}

const DRIVE_PUA_RE = /[\uE002\uE003\uFEFF]/g;
const ALLOW_IN_TONE_COMMENT_RE = /<!--\s*allow-in-tone\s*:[\s\S]*?-->/gi;
const ESCAPED_DRIVE_CHAR_RE = /\\([*#[\]()\-_.!+>~—–])/g;

function unescapeDriveLine(raw: string, includePipe: boolean): string {
  let out = raw.replace(DRIVE_PUA_RE, '').replace(ALLOW_IN_TONE_COMMENT_RE, '');
  out = out.replace(ESCAPED_DRIVE_CHAR_RE, '$1');
  if (includePipe) {
    out = out.replace(/\\\|/g, '|');
  }
  return out;
}

/**
 * Cleans Google Docs Markdown export artifacts (PUA control chars, excessive
 * backslash escapes, and hidden allow-in-tone technical comments) for display.
 * Never mutate stored source strings with this helper.
 */
export function unescapeDriveMarkdown(raw: string): string {
  if (!raw) return '';
  const withoutControls = raw.replace(DRIVE_PUA_RE, '').replace(ALLOW_IN_TONE_COMMENT_RE, '');
  const eol = withoutControls.includes('\r\n') ? '\r\n' : '\n';
  return withoutControls
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      const looksLikeTableRow = trimmed.startsWith('|') || trimmed.endsWith('|');
      return unescapeDriveLine(line, !looksLikeTableRow);
    })
    .join(eol);
}

/**
 * Cleans unmatched stray `*` or `_` markers from a plain-text segment while
 * preserving underscores inside identifiers such as `skill_draft` or `CHAR_RYAN`.
 */
function stripOrphanMarkers(text: string): string {
  if (!text) return '';
  return text
    .replace(/\*/g, '')
    .replace(/(^|[^\p{L}\p{N}])_+|_+([^\p{L}\p{N}]|$)/gu, '$1$2');
}

function pushRun(runs: InlineRun[], type: InlineRunType, value: string, bold?: boolean) {
  if (!value) return;
  const last = runs[runs.length - 1];
  if (last && last.type === type && Boolean(last.bold) === Boolean(bold)) {
    last.value += value;
  } else {
    runs.push(bold ? { type, value, bold: true } : { type, value });
  }
}

function pushBoldRuns(runs: InlineRun[], rawInner: string) {
  let cursor = 0;
  while (cursor < rawInner.length) {
    const tickStart = rawInner.indexOf('`', cursor);
    if (tickStart === -1) {
      pushRun(runs, 'bold', stripOrphanMarkers(rawInner.slice(cursor)));
      break;
    }
    if (tickStart > cursor) {
      pushRun(runs, 'bold', stripOrphanMarkers(rawInner.slice(cursor, tickStart)));
    }
    const tickEnd = rawInner.indexOf('`', tickStart + 1);
    if (tickEnd > tickStart + 1) {
      pushRun(runs, 'code', rawInner.slice(tickStart + 1, tickEnd), true);
      cursor = tickEnd + 1;
    } else {
      cursor = tickStart + 1;
    }
  }
}

/**
 * Parses a single line into safe inline runs (`text`, `bold`, `italic`, `code`).
 * Unmatched `*` / `_` delimiters are stripped so the clean reader shows no stray symbols.
 */
export function parseInlineRuns(text: string): InlineRun[] {
  if (!text) return [];
  const src = unescapeDriveLine(text, true);
  const runs: InlineRun[] = [];
  let i = 0;

  while (i < src.length) {
    const ch = src[i];

    // Inline code: `...`
    if (ch === '`') {
      const end = src.indexOf('`', i + 1);
      if (end > i + 1) {
        pushRun(runs, 'code', src.slice(i + 1, end));
        i = end + 1;
        continue;
      }
      // Stray backtick
      i += 1;
      continue;
    }

    // Bold: **...**
    if (ch === '*' && src[i + 1] === '*') {
      const end = src.indexOf('**', i + 2);
      if (end > i + 2) {
        pushBoldRuns(runs, src.slice(i + 2, end));
        i = end + 2;
        continue;
      }
      i += 2;
      continue;
    }

    // Bold: __...__
    if (ch === '_' && src[i + 1] === '_') {
      const end = src.indexOf('__', i + 2);
      if (end > i + 2) {
        pushBoldRuns(runs, src.slice(i + 2, end));
        i = end + 2;
        continue;
      }
      i += 2;
      continue;
    }

    // Italic: *...*
    if (ch === '*' && src[i + 1] !== '*') {
      let end = src.indexOf('*', i + 1);
      while (end !== -1 && src[end + 1] === '*') {
        end = src.indexOf('*', end + 2);
      }
      if (end > i + 1) {
        const inner = src.slice(i + 1, end);
        if (inner.trim().length > 0) {
          pushRun(runs, 'italic', stripOrphanMarkers(inner));
          i = end + 1;
          continue;
        }
      }
      i += 1;
      continue;
    }

    // Italic: _..._ (only at non-word boundaries so skill_draft stays intact)
    if (ch === '_') {
      const prev = i > 0 ? src[i - 1] : '';
      const isLeftBoundary = !prev || !/[\p{L}\p{N}]/u.test(prev);
      if (isLeftBoundary) {
        const end = src.indexOf('_', i + 1);
        const after = end !== -1 && end + 1 < src.length ? src[end + 1] : '';
        const isRightBoundary = !after || !/[\p{L}\p{N}]/u.test(after);
        if (end > i + 1 && isRightBoundary) {
          const inner = src.slice(i + 1, end);
          if (inner.trim().length > 0) {
            pushRun(runs, 'italic', stripOrphanMarkers(inner));
            i = end + 1;
            continue;
          }
        }
      }
      // Keep underscore inside identifiers; drop standalone delimiter
      const next = i + 1 < src.length ? src[i + 1] : '';
      if (/[\p{L}\p{N}]/u.test(prev) && /[\p{L}\p{N}]/u.test(next)) {
        pushRun(runs, 'text', '_');
      }
      i += 1;
      continue;
    }

    // Regular text chunk until next special char
    let nextSpecial = i + 1;
    while (
      nextSpecial < src.length &&
      src[nextSpecial] !== '`' &&
      src[nextSpecial] !== '*' &&
      src[nextSpecial] !== '_'
    ) {
      nextSpecial += 1;
    }
    pushRun(runs, 'text', src.slice(i, nextSpecial));
    i = nextSpecial;
  }

  return runs;
}

function runsToPlainText(runs: InlineRun[]): string {
  return runs.map((r) => r.value).join('');
}

function isDividerLine(trimmed: string): boolean {
  return /^(?:[-*_]\s*){3,}$/.test(trimmed);
}

function isTableSeparatorLine(trimmed: string): boolean {
  if (!trimmed.includes('-')) return false;
  if (!trimmed.includes('|')) return false;
  const cells = splitTableRowCells(trimmed);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c.trim()));
}

function splitTableRowCells(line: string): string[] {
  const cleaned = line.replace(DRIVE_PUA_RE, '').replace(ALLOW_IN_TONE_COMMENT_RE, '');
  let trimmed = cleaned.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|') && !trimmed.endsWith('\\|')) trimmed = trimmed.slice(0, -1);

  const cells: string[] = [];
  let current = '';
  for (let i = 0; i < trimmed.length; i += 1) {
    const ch = trimmed[i];
    if (ch === '\\' && trimmed[i + 1] === '|') {
      current += '|';
      i += 1;
      continue;
    }
    if (ch === '|') {
      cells.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  cells.push(current.trim());
  return cells;
}

function detectHeading(rawDisplayLine: string): { level: number; title: string } | null {
  const trimmed = rawDisplayLine.trim();
  if (!trimmed) return null;

  // Standard Markdown heading (# .. ####)
  const mdMatch = /^(#{1,6})\s+(.+?)\s*#*$/.exec(trimmed);
  if (mdMatch) {
    const level = Math.min(4, mdMatch[1].length);
    const title = runsToPlainText(parseInlineRuns(mdMatch[2])).trim();
    if (title) return { level, title };
  }

  // Standalone bold Roman-numeral / numbered section headings from Google Docs exports
  // e.g. **I. RÀO CHẮN BÍ MẬT...** or **PHẦN 1: TỔNG QUAN**
  const boldMatch = /^\*\*([^*]{2,120})\*\*:?$/.exec(trimmed);
  if (boldMatch) {
    const inner = boldMatch[1].trim();
    const looksLikeHeading =
      /^(?:[IVXLC]+\.|PHẦN\s+\d+|MỤC\s+[IVXLC\d]+|CHƯƠNG\s+\d+|TẦNG\s+[A-Z0-9]+|\d+\.)\s+\S/i.test(
        inner,
      );
    if (looksLikeHeading) {
      const level = /^[IVXLC]+\./i.test(inner) || /^PHẦN\s+/i.test(inner) ? 2 : 3;
      const title = runsToPlainText(parseInlineRuns(inner)).trim();
      if (title) return { level, title };
    }
  }

  return null;
}

function slugifyHeading(title: string, index: number): string {
  const base = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  return `sec-${index + 1}-${base || 'muc'}`;
}

function parseListLine(
  displayLine: string,
): { ordered: boolean; indent: number; content: string } | null {
  const match = /^([ \t]*)([-*+•●◦▪]|\d+[.)])\s+(.*)$/.exec(displayLine);
  if (!match) return null;
  const leading = match[1].replace(/\t/g, '  ');
  const marker = match[2];
  const ordered = /^\d/.test(marker);
  const indent = Math.min(4, Math.floor(leading.length / 2));
  return { ordered, indent, content: match[3] };
}

function stripTechnicalCommentsTrackState(
  lines: string[],
): string[] {
  const out: string[] = [];
  let inComment = false;

  for (const originalLine of lines) {
    let line = originalLine.replace(DRIVE_PUA_RE, '');
    let result = '';
    let i = 0;
    while (i < line.length) {
      if (inComment) {
        const closeIdx = line.indexOf('-->', i);
        if (closeIdx === -1) {
          i = line.length;
          break;
        }
        inComment = false;
        i = closeIdx + 3;
        continue;
      }
      const openMatch = /<!--\s*allow-in-tone\s*:/i.exec(line.slice(i));
      if (!openMatch) {
        result += line.slice(i);
        break;
      }
      const openIdx = i + openMatch.index;
      result += line.slice(i, openIdx);
      const closeIdx = line.indexOf('-->', openIdx + openMatch[0].length);
      if (closeIdx === -1) {
        inComment = true;
        break;
      }
      i = closeIdx + 3;
    }
    out.push(result);
  }

  return out;
}

function parseBlocksFromLines(rawLines: string[], hasHeadingLine: boolean): CleanBlock[] {
  const strippedLines = stripTechnicalCommentsTrackState(rawLines);
  const startIdx = hasHeadingLine ? 1 : 0;
  const blocks: CleanBlock[] = [];

  let i = startIdx;
  while (i < strippedLines.length) {
    const rawLine = strippedLines[i];
    const displayLine = unescapeDriveLine(rawLine, false);
    const trimmed = displayLine.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Divider
    if (isDividerLine(trimmed)) {
      blocks.push({ type: 'divider' });
      i += 1;
      continue;
    }

    // Table (header + separator row)
    if (
      trimmed.includes('|') &&
      i + 1 < strippedLines.length &&
      isTableSeparatorLine(unescapeDriveLine(strippedLines[i + 1], false).trim())
    ) {
      const headerCells = splitTableRowCells(rawLine).map((cell) => parseInlineRuns(cell));
      const rows: InlineRun[][][] = [];
      i += 2;
      while (i < strippedLines.length) {
        const nextRaw = strippedLines[i];
        const nextDisplay = unescapeDriveLine(nextRaw, false).trim();
        if (!nextDisplay || !nextDisplay.includes('|')) break;
        const cells = splitTableRowCells(nextRaw).map((cell) => parseInlineRuns(cell));
        rows.push(cells);
        i += 1;
      }
      blocks.push({ type: 'table', headers: headerCells, rows });
      continue;
    }

    // Blockquote
    if (/^\s*>/.test(displayLine)) {
      const quoteLines: InlineRun[][] = [];
      while (i < strippedLines.length) {
        const qDisplay = unescapeDriveLine(strippedLines[i], false);
        const qMatch = /^\s*>\s?(.*)$/.exec(qDisplay);
        if (!qMatch) break;
        quoteLines.push(parseInlineRuns(qMatch[1]));
        i += 1;
      }
      blocks.push({ type: 'blockquote', lines: quoteLines });
      continue;
    }

    // List (ordered or unordered)
    const listItem = parseListLine(displayLine);
    if (listItem) {
      const ordered = listItem.ordered;
      const items: CleanListItem[] = [
        { indent: listItem.indent, runs: parseInlineRuns(listItem.content) },
      ];
      i += 1;
      while (i < strippedLines.length) {
        const nextDisplay = unescapeDriveLine(strippedLines[i], false);
        const nextList = parseListLine(nextDisplay);
        if (!nextList || nextList.ordered !== ordered) break;
        items.push({ indent: nextList.indent, runs: parseInlineRuns(nextList.content) });
        i += 1;
      }
      blocks.push({ type: 'list', ordered, items });
      continue;
    }

    // Paragraph (join consecutive plain lines with spaces)
    const paraParts: string[] = [unescapeDriveLine(rawLine, true).trim()];
    i += 1;
    while (i < strippedLines.length) {
      const nextRaw = strippedLines[i];
      const nextDisplay = unescapeDriveLine(nextRaw, false);
      const nextTrim = nextDisplay.trim();
      if (!nextTrim) break;
      if (isDividerLine(nextTrim)) break;
      if (/^\s*>/.test(nextDisplay)) break;
      if (parseListLine(nextDisplay)) break;
      if (
        nextTrim.includes('|') &&
        i + 1 < strippedLines.length &&
        isTableSeparatorLine(unescapeDriveLine(strippedLines[i + 1], false).trim())
      ) {
        break;
      }
      paraParts.push(unescapeDriveLine(nextRaw, true).trim());
      i += 1;
    }
    blocks.push({ type: 'paragraph', runs: parseInlineRuns(paraParts.join(' ')) });
  }

  return blocks;
}

/**
 * Splits a Markdown document into sections keyed by original 0-indexed line ranges
 * (`startLine`..`endLine` inclusive) so individual sections can be edited safely
 * without disturbing any other line in the source document.
 */
export function parseMarkdownToSections(raw: string): ParsedCleanDocument {
  if (!raw) {
    return { sections: [], toc: [], totalLines: 0 };
  }

  const allRawLines = raw.split(/\r?\n/);
  const commentStripped = stripTechnicalCommentsTrackState(allRawLines);

  interface DraftSection {
    heading: string;
    level: number;
    hasHeadingLine: boolean;
    startLine: number;
    endLine: number;
  }

  const drafts: DraftSection[] = [];
  let current: DraftSection | null = null;

  for (let i = 0; i < allRawLines.length; i += 1) {
    const displayLine = unescapeDriveLine(commentStripped[i], false);
    const heading = detectHeading(displayLine);

    if (heading) {
      if (current) {
        current.endLine = i - 1;
        drafts.push(current);
      }
      current = {
        heading: heading.title,
        level: heading.level,
        hasHeadingLine: true,
        startLine: i,
        endLine: allRawLines.length - 1,
      };
    } else if (!current) {
      current = {
        heading: '',
        level: 0,
        hasHeadingLine: false,
        startLine: 0,
        endLine: allRawLines.length - 1,
      };
    }
  }

  if (current) {
    current.endLine = allRawLines.length - 1;
    drafts.push(current);
  }

  const sections: CleanSection[] = [];
  const toc: CleanTocItem[] = [];

  for (const draft of drafts) {
    const rawSlice = allRawLines.slice(draft.startLine, draft.endLine + 1);
    const blocks = parseBlocksFromLines(rawSlice, draft.hasHeadingLine);

    // Skip completely empty untitled preamble
    if (!draft.hasHeadingLine && blocks.length === 0) {
      continue;
    }

    const idx = sections.length;
    const id = slugifyHeading(draft.heading || 'mo-dau', idx);
    sections.push({
      id,
      heading: draft.heading,
      level: draft.level,
      startLine: draft.startLine,
      endLine: draft.endLine,
      rawLines: rawSlice,
      blocks,
    });

    if (draft.hasHeadingLine && draft.heading) {
      toc.push({
        id,
        title: draft.heading,
        level: draft.level,
        startLine: draft.startLine,
      });
    }
  }

  return {
    sections,
    toc,
    totalLines: allRawLines.length,
  };
}

/**
 * Replaces lines `[startLine..endLine]` (0-indexed inclusive) inside `fullMd`
 * with `nextSectionMd`, preserving every untouched line and original line ending.
 */
export function replaceSectionLines(
  fullMd: string,
  startLine: number,
  endLine: number,
  nextSectionMd: string,
): string {
  const eol = fullMd.includes('\r\n') ? '\r\n' : '\n';
  const lines = fullMd.split(/\r?\n/);
  const safeStart = Math.max(0, Math.min(lines.length, startLine));
  const safeEnd = Math.max(safeStart - 1, Math.min(lines.length - 1, endLine));
  const replacementLines = nextSectionMd.split(/\r?\n/);

  const before = lines.slice(0, safeStart);
  const after = lines.slice(safeEnd + 1);
  return [...before, ...replacementLines, ...after].join(eol);
}

/**
 * Converts Markdown into clean plain text (no `#`, `*`, backticks, Drive escapes,
 * or hidden allow-in-tone comments) for "Chép chữ" and search counting.
 */
export function stripMarkdownToPlainText(raw: string): string {
  if (!raw) return '';
  const parsed = parseMarkdownToSections(raw);
  const out: string[] = [];

  for (const section of parsed.sections) {
    if (section.heading) {
      out.push(section.heading);
    }
    for (const block of section.blocks) {
      if (block.type === 'paragraph') {
        out.push(runsToPlainText(block.runs));
      } else if (block.type === 'list') {
        block.items.forEach((item, idx) => {
          const prefix = '  '.repeat(item.indent) + (block.ordered ? `${idx + 1}. ` : '- ');
          out.push(`${prefix}${runsToPlainText(item.runs)}`);
        });
      } else if (block.type === 'table') {
        if (block.headers.length > 0) {
          out.push(block.headers.map((h) => runsToPlainText(h)).join(' | '));
        }
        for (const row of block.rows) {
          out.push(row.map((cell) => runsToPlainText(cell)).join(' | '));
        }
      } else if (block.type === 'blockquote') {
        for (const line of block.lines) {
          out.push(runsToPlainText(line));
        }
      } else if (block.type === 'divider') {
        out.push('---');
      }
    }
    out.push('');
  }

  return out.join('\n').trim();
}
