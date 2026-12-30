import type { ChapterRecord } from '../types/database';
import { countWords } from './tier1Linter';

export interface ParsedChapterImportItem {
  chapter_num: number;
  title: string;
  content: string;
  word_count: number;
  sourceName: string;
}

export interface ChapterImportDiffResult {
  toCreate: ParsedChapterImportItem[];
  toUpdate: Array<{
    incoming: ParsedChapterImportItem;
    existingId: string;
    prevWords: number;
    nextWords: number;
  }>;
  unchangedCount: number;
}

export interface ImportCoverageReport {
  wordCount: number;
  headingCount: number;
  status: 'good' | 'partial' | 'low';
  message: string;
  suggestAiFallback: boolean;
}

const CHAPTER_HEADING_RX =
  /^(?:#{1,3}\s*)?(?:\*\*)?(?:Ch(?:ương|\.)|Chapter)\s*(\d+)(?:\s*[:.\-—–]\s*(.*))?(?:\*\*)?$/i;

function cleanHeadingTitle(raw: string | undefined, chapterNum: number): string {
  const cleaned = String(raw ?? '')
    .replace(/\*\*$/g, '')
    .replace(/^\*+|\*+$/g, '')
    .replace(/^#+\s*/, '')
    .trim();
  return cleaned || `Chương ${chapterNum}`;
}

function extractChapterMetaFromFileName(
  fileName?: string,
  fallbackChapterNum = 1,
): { chapterNum: number; titleFromFile: string } {
  const base = String(fileName ?? '')
    .replace(/\.(md|markdown|txt)$/i, '')
    .trim();
  if (!base) {
    return { chapterNum: fallbackChapterNum, titleFromFile: `Chương ${fallbackChapterNum}` };
  }

  const explicit = base.match(
    /^(?:Ch(?:ương|uong|\.)|Chapter)[\s._-]*(\d+)(?:[\s:._\-—–]+(.*))?$/i,
  );
  if (explicit) {
    const num = Number(explicit[1]);
    const rawTitle = (explicit[2] ?? '').replace(/_/g, ' ').trim();
    return {
      chapterNum: Number.isFinite(num) && num > 0 ? num : fallbackChapterNum,
      titleFromFile: rawTitle || `Chương ${num}`,
    };
  }

  const leadingNum = base.match(/^(\d{1,4})(?:[\s:._\-—–]+(.*))?$/);
  if (leadingNum) {
    const num = Number(leadingNum[1]);
    const rawTitle = (leadingNum[2] ?? '').replace(/_/g, ' ').trim();
    if (Number.isFinite(num) && num > 0) {
      return {
        chapterNum: num,
        titleFromFile: rawTitle || `Chương ${num}`,
      };
    }
  }

  return {
    chapterNum: fallbackChapterNum,
    titleFromFile: base.replace(/_/g, ' '),
  };
}

/**
 * Parses one or more chapters from a single Markdown/plain-text payload (0-token).
 * Automatically splits when >= 2 chapter headings are detected at line starts.
 */
export function parseChaptersFromSingleText(
  rawText: string,
  fileName = 'chapter.txt',
  fallbackChapterNum = 1,
): ParsedChapterImportItem[] {
  const normalized = String(rawText ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n');

  const headingIndices: Array<{ lineIdx: number; chapterNum: number; title: string }> = [];
  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();
    if (!trimmed || trimmed.length > 140) continue;
    const m = trimmed.match(CHAPTER_HEADING_RX);
    if (m) {
      const chapterNum = Number(m[1]);
      if (Number.isFinite(chapterNum) && chapterNum > 0) {
        headingIndices.push({
          lineIdx: i,
          chapterNum,
          title: cleanHeadingTitle(m[2], chapterNum),
        });
      }
    }
  }

  // Multi-chapter split mode
  if (headingIndices.length >= 2) {
    const out: ParsedChapterImportItem[] = [];
    for (let h = 0; h < headingIndices.length; h += 1) {
      const current = headingIndices[h];
      const next = headingIndices[h + 1];
      const bodyLines = lines.slice(current.lineIdx + 1, next ? next.lineIdx : lines.length);
      const content = bodyLines.join('\n').trim();
      out.push({
        chapter_num: current.chapterNum,
        title: current.title,
        content,
        word_count: countWords(content),
        sourceName: fileName,
      });
    }
    return out;
  }

  // Single chapter mode
  if (headingIndices.length === 1 && headingIndices[0].lineIdx <= 5) {
    const only = headingIndices[0];
    const bodyLines = lines.slice(only.lineIdx + 1);
    const content = bodyLines.join('\n').trim();
    return [
      {
        chapter_num: only.chapterNum,
        title: only.title,
        content,
        word_count: countWords(content),
        sourceName: fileName,
      },
    ];
  }

  const fromName = extractChapterMetaFromFileName(fileName, fallbackChapterNum);
  const content = normalized.trim();
  return [
    {
      chapter_num: fromName.chapterNum,
      title: fromName.titleFromFile,
      content,
      word_count: countWords(content),
      sourceName: fileName,
    },
  ];
}

/**
 * Parses multiple uploaded/fetched chapter files, detects duplicate chapter numbers,
 * keeps the latest entry per chapter_num, and returns sorted results.
 */
export function parseChaptersFromFiles(
  files: Array<{ name: string; content: string }>,
  startFallbackNum = 1,
): { chapters: ParsedChapterImportItem[]; duplicateNums: number[] } {
  const byNum = new Map<number, ParsedChapterImportItem>();
  const duplicates = new Set<number>();
  let fallbackCursor = startFallbackNum;

  for (const file of files) {
    const parsed = parseChaptersFromSingleText(file.content, file.name, fallbackCursor);
    for (const item of parsed) {
      if (byNum.has(item.chapter_num)) {
        duplicates.add(item.chapter_num);
      }
      byNum.set(item.chapter_num, item);
      fallbackCursor = Math.max(fallbackCursor, item.chapter_num + 1);
    }
  }

  const chapters = Array.from(byNum.values()).sort((a, b) => a.chapter_num - b.chapter_num);
  const duplicateNums = Array.from(duplicates).sort((a, b) => a - b);
  return { chapters, duplicateNums };
}

/**
 * Compares incoming parsed chapters against existing ChapterRecord[] by chapter_num.
 */
export function diffChapterImport(
  incoming: ParsedChapterImportItem[],
  existingChapters: ChapterRecord[],
): ChapterImportDiffResult {
  const existingByNum = new Map<number, ChapterRecord>();
  for (const ch of existingChapters) {
    existingByNum.set(ch.chapter_num, ch);
  }

  const toCreate: ParsedChapterImportItem[] = [];
  const toUpdate: ChapterImportDiffResult['toUpdate'] = [];
  let unchangedCount = 0;

  for (const item of incoming) {
    const existing = existingByNum.get(item.chapter_num);
    if (!existing) {
      toCreate.push(item);
      continue;
    }
    const sameContent = (existing.human_final_draft || '').trim() === item.content.trim();
    const sameTitle = (existing.title || '').trim() === item.title.trim();
    if (sameContent && sameTitle) {
      unchangedCount += 1;
    } else {
      toUpdate.push({
        incoming: item,
        existingId: existing.id,
        prevWords: existing.word_count || countWords(existing.human_final_draft || ''),
        nextWords: item.word_count,
      });
    }
  }

  return { toCreate, toUpdate, unchangedCount };
}

/**
 * Evaluates extraction coverage to catch silent misses during deterministic imports.
 */
export function analyzeImportCoverage(
  rawText: string,
  extractedCount: number,
  kind: 'codex_01' | 'arc_outline' | 'chapter',
): ImportCoverageReport {
  const wordCount = countWords(rawText);
  const headingLines = rawText
    .split(/\r?\n/)
    .filter((l) => /^\s*#{1,3}\s+\S/.test(l) || /^\s*[-*•]\s+\*\*/.test(l));
  const headingCount = headingLines.length;

  if (kind === 'codex_01') {
    if (wordCount >= 120 && extractedCount === 0) {
      return {
        wordCount,
        headingCount,
        status: 'low',
        message: `Tệp có ${wordCount.toLocaleString('vi-VN')} từ nhưng chưa bóc được mục nào theo mẫu 01. Nên chuyển sang AI Đọc Hiểu để tránh bỏ sót.`,
        suggestAiFallback: true,
      };
    }
    if (headingCount >= 6 && extractedCount > 0 && extractedCount / headingCount < 0.35) {
      return {
        wordCount,
        headingCount,
        status: 'partial',
        message: `Đã bóc ${extractedCount} mục trên ${headingCount} tiêu đề/gạch đầu dòng. Kiểm tra lại Diff hoặc dùng AI Đọc Hiểu nếu còn thiếu.`,
        suggestAiFallback: true,
      };
    }
    return {
      wordCount,
      headingCount,
      status: extractedCount > 0 ? 'good' : 'partial',
      message: `Độ phủ tốt: đã nhận diện ${extractedCount} mục (${wordCount.toLocaleString('vi-VN')} từ).`,
      suggestAiFallback: false,
    };
  }

  if (kind === 'arc_outline') {
    if (wordCount >= 120 && extractedCount === 0) {
      return {
        wordCount,
        headingCount,
        status: 'partial',
        message: `Tệp (${wordCount.toLocaleString('vi-VN')} từ) viết tự do nên lưu nguyên văn raw_md (bản nháp). Bộ nhớ đệm AI vẫn đọc đầy đủ 100%.`,
        suggestAiFallback: true,
      };
    }
    return {
      wordCount,
      headingCount,
      status: 'good',
      message: `Đã bóc ${extractedCount} cụm/phục bút từ đại cương (${wordCount.toLocaleString('vi-VN')} từ).`,
      suggestAiFallback: false,
    };
  }

  // kind === 'chapter'
  if (wordCount >= 120 && extractedCount === 0) {
    return {
      wordCount,
      headingCount,
      status: 'low',
      message: `Chưa tách được chương nào từ ${wordCount.toLocaleString('vi-VN')} từ. Kiểm tra dòng tiêu đề "Chương X".`,
      suggestAiFallback: true,
    };
  }
  return {
    wordCount,
    headingCount,
    status: 'good',
    message: `Đã tách ${extractedCount} chương (${wordCount.toLocaleString('vi-VN')} từ).`,
    suggestAiFallback: false,
  };
}
