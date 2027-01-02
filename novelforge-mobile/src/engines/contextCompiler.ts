import { estimateTokensAccurate } from '../utils/tokenCounter';
import type {
  ArcOutlineRecord,
  ChapterRecord,
  CodexEntry,
  KnowledgeMatrixEntry,
  ProjectRecord,
  RpgStateRecord,
  RuleDocKey,
  RuleDocRecord,
  ToneKey,
} from '../types/database';
import type {
  CodexScanTrace,
  CompiledPromptLayers,
  FogOfWarEntityResult,
  FogOfWarReport,
  OutlineSpec,
  PipelineCacheGroup,
  PipelineRunMode,
  PipelineStepKey,
} from '../types/pipeline';
import { runTier1Lint } from './tier1Linter';
import { isLawEntry, matchTermWithBoundaries, scanCodexContext } from './codexScanner';
import { resolveEntryStateAtChapter } from './codexGraph';
import {
  extractRelevant00bBranches,
  extractSemantic00dMarkdown,
  splitMarkdownByHeadings,
  stripGemWorkflowMeta,
} from './ruleDocParser';

export interface CompileContextInput {
  project: ProjectRecord;
  ruleDocs: RuleDocRecord[];
  codexEntries: CodexEntry[];
  knowledgeMatrix: KnowledgeMatrixEntry[];
  rpgState: RpgStateRecord | null;
  activeArc: ArcOutlineRecord | null;
  chapter: ChapterRecord;
  allChapters: ChapterRecord[];
  stepKey: PipelineStepKey;
  fogOfWarEnabled: boolean;
  priorStepOutputs?: Partial<Record<PipelineStepKey, string>>;
  outlineSpec?: OutlineSpec | null;
  aliasDetectedCodes?: string[];
  sceneDrafts?: Record<number, string>;
  selectedCodexCodes?: string[];
  pinnedCodexCodes?: string[];
  excludedCodexCodes?: string[];
  mode?: PipelineRunMode;
  sceneNo?: number;
  sceneNos?: number[];
  prePatchedHardCount?: number;
  targetClusterId?: string;
  mergedAuditMode?: boolean;
}

function estimateTokens(text: string): number {
  return estimateTokensAccurate(text);
}

function hashPrefix(group: PipelineCacheGroup, prefixText: string): string {
  let hash = 2166136261;
  for (let i = 0; i < prefixText.length; i += 1) {
    hash ^= prefixText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `nf_grp${group}_${(hash >>> 0).toString(16)}`;
}

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

/**
 * Pure-JS synchronous SHA-256 returning the first 8 hex characters.
 * Works identically across browser, Cloudflare Workers, and Node without async overhead.
 */
export function sha256Hex8(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const buf = new Uint8Array(paddedLen);
  buf.set(bytes);
  buf[bytes.length] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => ((x >>> n) | (x << (32 - n))) >>> 0;

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = (rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3)) >>> 0;
      const s1 = (rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10)) >>> 0;
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i += 1) {
      const S1 = (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) >>> 0;
      const ch = ((e & f) ^ (~e & g)) >>> 0;
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = (rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) >>> 0;
      const maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0;
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return h0.toString(16).padStart(8, '0');
}

const VOLATILE_PROGRESS_LINE_RX =
  /^\s*(?:[-*•>]\s*)?(?:tiến độ|progress|đang viết|current chapter|chương hiện tại|trạng thái hiện tại)\s*[:\-]/i;
const VOLATILE_INLINE_STATUS_RX =
  /\\?\[(?:ĐÃ XONG|ĐANG CHẠY|CHƯA VIẾT|DONE|IN PROGRESS|PENDING)[^\]\n]*\\?\]/gi;
const VOLATILE_HEADER_PROGRESS_RX =
  /(?:—\s*)?đã xong\s+Ch\.\d+[^—)\n]*(?:,\s*kế tiếp\s+Ch\.\d+\+?)?\s*(?:—\s*)?/gi;

interface ArcClusterRowRaw {
  rawLine: string;
  col0: string;
  col1: string;
  col2: string;
  col3: string;
}

export function clusterMatchesChapterNum(rowText: string, chapterNum: number): boolean {
  const unescaped = rowText.replace(/\\([[\]()\-_+~&>#.:!])/g, '$1');
  // Match ranges like "Ch.140–141", "Ch.140–Ch.142", "Chương 140–Chương 142"
  for (const m of unescaped.matchAll(/Ch(?:ương)?\.?\s*(\d+)\s*[–\-~]\s*(?:Ch(?:ương)?\.?\s*)?(\d+)/gi)) {
    const start = Number(m[1]);
    const end = Number(m[2]);
    if (chapterNum >= Math.min(start, end) && chapterNum <= Math.max(start, end)) {
      return true;
    }
  }
  // Match single numbers like "Ch.137" or "Chương 140"
  for (const m of unescaped.matchAll(/Ch(?:ương)?\.?\s*(\d+)\b/gi)) {
    if (Number(m[1]) === chapterNum) {
      return true;
    }
  }
  return false;
}

function extractArcBeatTableRows(sec3Body: string): ArcClusterRowRaw[] {
  const rows: ArcClusterRowRaw[] = [];
  for (const rawLine of sec3Body.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line.startsWith('|') || !line.includes('|')) continue;
    if (/^\|?[\s:-]+\|[\s|:-]*$/.test(line)) continue;
    const cells = line
      .replace(/^\|/, '')
      .replace(/(?<!\\)\|$/, '')
      .split(/(?<!\\)\|/)
      .map((c) => c.replace(/\\\|/g, '|').trim());
    if (cells.length < 2) continue;
    const h0 = cells[0].toLowerCase();
    if (/^(?:cụm\s*nhịp|cụm|chương|stt)\b/.test(h0) && cells.join(' ').toLowerCase().includes('chuỗi')) {
      continue;
    }
    if (/^(?:cụm|chương|stt)$/i.test(h0)) continue;
    rows.push({
      rawLine: line,
      col0: cells[0] ?? '',
      col1: cells[1] ?? '',
      col2: cells[2] ?? '',
      col3: cells[3] ?? '',
    });
  }
  return rows;
}

function extractExclusiveLawBlocks(sec4Body: string): {
  mapOnlyLines: string[];
  lawsByCode: Map<string, string>;
  allLawLines: string[];
} {
  const mapOnlyLines: string[] = [];
  const lawsByCode = new Map<string, string>();
  const allLawLines: string[] = [];

  let activeLawCode: string | null = null;
  let activeLawBuf: string[] = [];

  const flushLaw = () => {
    if (!activeLawCode || activeLawBuf.length === 0) return;
    const full = activeLawBuf.join('\n').trim();
    lawsByCode.set(activeLawCode, full);
    allLawLines.push(full);
    activeLawCode = null;
    activeLawBuf = [];
  };

  for (const rawLine of sec4Body.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    const unescaped = trimmed.replace(/\\([[\]()\-_+~&>#.:!])/g, '$1');
    const lawStart = unescaped.match(
      /^(?:>\s*)*[-*•●]\s*\*{0,2}\s*\[(W\d+|LAW_[A-Z0-9_]+)\]\s*\*{0,2}/i,
    );
    if (lawStart) {
      flushLaw();
      activeLawCode = lawStart[1].toUpperCase();
      activeLawBuf = [trimmed];
      continue;
    }
    if (activeLawCode) {
      if (!trimmed || /^#{1,4}\s+/.test(trimmed)) {
        flushLaw();
        if (trimmed) mapOnlyLines.push(rawLine);
      } else {
        activeLawBuf.push(rawLine);
      }
    } else if (!/kho luật độc quyền/i.test(unescaped)) {
      mapOnlyLines.push(rawLine);
    }
  }
  flushLaw();

  return { mapOnlyLines, lawsByCode, allLawLines };
}

/**
 * Splits a Sub-Arc Markdown document into:
 * - immutable `staticMd` (Layer 1 Cache Hit across Steps 1, 2, 4 AND across chapters)
 * - mutable `progressLines` (Layer 3 dynamic tail)
 * - optional `activeClusterSlice` (for large 03. arcs >=4 clusters & >4000 chars:
 *   extracts ONLY the active chapter's cluster + prev/next hook window + tagged [W...] laws
 *   to cut DeepSeek attention noise by ~60-70% and prevent future-cluster spoiler bleed!).
 */
export function splitArcStaticAndProgress(
  activeArc: ArcOutlineRecord | null,
  chapter?: Pick<ChapterRecord, 'chapter_num' | 'title' | 'status'> | null,
  targetClusterId?: string,
): {
  staticMd: string;
  progressLines: string[];
  activeClusterSlice: string;
  arcReductionPct: number;
  selectedClusterId?: string;
  availableClusters: Array<{ id: string; label: string; status?: string }>;
} {
  if (!activeArc) {
    return {
      staticMd: '',
      progressLines: chapter
        ? [`Đang viết: Ch.${chapter.chapter_num}${chapter.title ? ` (${chapter.title})` : ''} · ${chapter.status}`]
        : [],
      activeClusterSlice: '',
      arcReductionPct: 0,
      availableClusters: [],
    };
  }

  const extractedProgress: string[] = [];
  const staticLines: string[] = [];

  for (const rawLine of activeArc.raw_md.split(/\r?\n/)) {
    let line = rawLine;
    if (VOLATILE_PROGRESS_LINE_RX.test(line)) {
      const cleaned = line.trim();
      if (cleaned) extractedProgress.push(cleaned);
      continue;
    }

    if (VOLATILE_HEADER_PROGRESS_RX.test(line)) {
      VOLATILE_HEADER_PROGRESS_RX.lastIndex = 0;
      const headerHits = line.match(VOLATILE_HEADER_PROGRESS_RX) ?? [];
      for (const hit of headerHits) {
        const cleanHit = hit.replace(/^[—\s]+|[—\s]+$/g, '').trim();
        if (cleanHit) extractedProgress.push(`Tiến độ chặng: ${cleanHit}`);
      }
      line = line.replace(VOLATILE_HEADER_PROGRESS_RX, ' — ').replace(/\(\s*—\s*/g, '(');
    }

    if (VOLATILE_INLINE_STATUS_RX.test(line)) {
      VOLATILE_INLINE_STATUS_RX.lastIndex = 0;
      const matches = line.match(VOLATILE_INLINE_STATUS_RX) ?? [];
      const rowLabel = line
        .replace(/^\|/, '')
        .split('|')[0]
        ?.replace(VOLATILE_INLINE_STATUS_RX, '')
        ?.replace(/[*\\]/g, '')
        ?.trim();
      if (matches.length > 0) {
        const cleanTags = matches.map((m) => m.replace(/\\/g, '')).join(' ');
        extractedProgress.push(rowLabel ? `${rowLabel}: ${cleanTags}` : cleanTags);
      }
      staticLines.push(line.replace(VOLATILE_INLINE_STATUS_RX, '').replace(/[ \t]{2,}/g, ' '));
    } else {
      staticLines.push(line);
    }
  }

  const fullStaticMd = staticLines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const trimmedProgress = extractedProgress.slice(0, 10);
  if (chapter) {
    trimmedProgress.push(
      `Mốc chương hiện tại: Ch.${chapter.chapter_num}${chapter.title ? ` (${chapter.title})` : ''} · status=${chapter.status}`,
    );
  }

  const classifyTopRoman = (heading: string, level: number): 1 | 2 | 3 | 4 | 0 => {
    if (level > 2) return 0;
    const lh = heading.toLowerCase();
    if (/^(?:mục\s*)?(?:i\b(?![ivx])|1\b)|sổ phục bút|phục bút.*ma trận/i.test(lh)) return 1;
    if (/^(?:mục\s*)?(?:ii\b(?!i)|2\b)|biến động nhân vật/i.test(lh)) return 2;
    if (/^(?:mục\s*)?(?:iii\b|3\b)|đại cương chi tiết|bảng cụm nhịp|cụm diễn biến/i.test(lh)) return 3;
    if (/^(?:mục\s*)?(?:iv\b|4\b)|tóm tắt bản đồ|kho luật độc quyền/i.test(lh)) return 4;
    return 0;
  };

  const cleanClusterLabel = (raw: string): string =>
    raw
      .replace(/\\([[\]()\-_+~&>#.:!])/g, '$1')
      .replace(/[*`]/g, '')
      .replace(VOLATILE_INLINE_STATUS_RX, '')
      .replace(/\s+/g, ' ')
      .trim();

  const extractClusterStatus = (raw: string): string | undefined => {
    const m = raw.replace(/\\/g, '').match(/\[(?:ĐÃ XONG|ĐANG CHẠY|CHƯA VIẾT|DONE|IN PROGRESS|PENDING)[^\]\n]*\]/i);
    return m ? m[0].trim() : undefined;
  };

  // ALWAYS slice exactly 1 beat cluster from Mục III (no length or count threshold!)
  const rawSections = splitMarkdownByHeadings(activeArc.raw_md);
  const staticSections = splitMarkdownByHeadings(fullStaticMd);

  const rawSec3Parts: string[] = [];
  let rawRoman: 0 | 1 | 2 | 3 | 4 = 0;
  for (const s of rawSections) {
    const detected = classifyTopRoman(s.heading, s.level);
    if (detected) rawRoman = detected;
    if (rawRoman === 3) rawSec3Parts.push(s.fullText);
  }
  const clusterRows = extractArcBeatTableRows(rawSec3Parts.join('\n\n'));

  // Partition staticSections sequentially by Mục I/II vs Mục III vs Mục IV
  const coreParts: string[] = [];
  const sec4Parts: string[] = [];
  let staticRoman: 0 | 1 | 2 | 3 | 4 = 0;
  for (const sec of staticSections) {
    const detected = classifyTopRoman(sec.heading, sec.level);
    if (detected) staticRoman = detected;
    const lh = sec.heading.toLowerCase();
    if (staticRoman === 3) continue;
    if (staticRoman === 4) {
      if (!/mẫu hậu phương/i.test(lh)) {
        sec4Parts.push(sec.body);
      }
      continue;
    }
    coreParts.push(sec.fullText.trim());
  }

  const { mapOnlyLines, lawsByCode, allLawLines } = extractExclusiveLawBlocks(
    sec4Parts.join('\n\n'),
  );
  const cleanMapText = mapOnlyLines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  if (cleanMapText) {
    coreParts.push(`## IV. TÓM TẮT BẢN ĐỒ CHẶNG\n${cleanMapText}`);
  }
  const slicedStaticCore = coreParts.filter(Boolean).join('\n\n').trim();

  if (clusterRows.length >= 1) {
    const availableClusters = clusterRows.map((r, idx) => {
      const id = cleanClusterLabel(r.col0) || `Cụm ${idx + 1}`;
      const status = extractClusterStatus(r.rawLine);
      return { id, label: id, ...(status ? { status } : {}) };
    });

    const normalizedTarget = (targetClusterId ?? '').trim().toLowerCase();
    let targetIdx = normalizedTarget
      ? availableClusters.findIndex((c) => c.id.toLowerCase() === normalizedTarget)
      : -1;
    if (targetIdx < 0 && chapter) {
      targetIdx = clusterRows.findIndex((r) =>
        clusterMatchesChapterNum(r.col0, chapter.chapter_num),
      );
    }
    if (targetIdx < 0 && chapter) {
      targetIdx = clusterRows.findIndex((r) =>
        clusterMatchesChapterNum(r.rawLine, chapter.chapter_num),
      );
    }
    if (targetIdx < 0) {
      targetIdx = clusterRows.findIndex((r) => !/\[ĐÃ XONG/i.test(r.rawLine));
    }
    if (targetIdx < 0) {
      targetIdx = clusterRows.length - 1;
    }

    const activeRow = clusterRows[targetIdx];
    const selectedClusterId = availableClusters[targetIdx]?.id;
    const prevRow = targetIdx > 0 ? clusterRows[targetIdx - 1] : null;
    const nextRow = targetIdx + 1 < clusterRows.length ? clusterRows[targetIdx + 1] : null;

    // Match ONLY [W...] laws tagged inside the active cluster row (fallback to all if untagged)
    const taggedLawCodes = Array.from(
      new Set(
        Array.from(
          activeRow.rawLine
            .replace(/\\([[\]])/g, '$1')
            .matchAll(/\[(W\d+|LAW_[A-Z0-9_]+)\]/gi),
        ).map((m) => m[1].toUpperCase()),
      ),
    );
    const matchedLaws =
      taggedLawCodes.length > 0
        ? taggedLawCodes.map((code) => lawsByCode.get(code)).filter((x): x is string => Boolean(x))
        : allLawLines;

    const chLabel = chapter ? `Ch.${chapter.chapter_num}` : 'Ch.?';
    const sliceLines: string[] = [
      `--- 03_ACTIVE_SLICE (CẮT LÁT CHỐNG NHIỄU · ${chLabel} · Cụm ${targetIdx + 1}/${clusterRows.length} · ${matchedLaws.length}/${allLawLines.length} luật [W...]) ---`,
    ];
    if (prevRow) {
      sliceLines.push(
        `[CỤM LIỀN TRƯỚC — CHỈ ĐỂ NỐI MẠCH, KHÔNG VIẾT LẠI]: ${prevRow.col0} | ${prevRow.col2.slice(0, 240)}`,
      );
    }
    sliceLines.push(
      `[CỤM HIỆN TẠI — TRỌNG TÂM ${chLabel}]:`,
      `| Cụm & Tông | Chuỗi A->B->C | Kết quả & Hook | Neo & Cấm lộ |`,
      `| --- | --- | --- | --- |`,
      activeRow.rawLine,
    );
    if (nextRow) {
      sliceLines.push(
        `[CỤM KẾ TIẾP — CHỈ ĐỂ CÂN HOOK CUỐI CHƯƠNG, CẤM LỘ SỚM]: ${nextRow.col0} | ${nextRow.col2.slice(0, 180)}`,
      );
    }
    if (matchedLaws.length > 0) {
      sliceLines.push(
        `\n[KHO LUẬT ĐỘC QUYỀN CHẶNG ĐƯỢC KÍCH HOẠT (${taggedLawCodes.join(', ') || 'ALL'}) — TRÍCH NGUYÊN VĂN VÀO chapter_laws]:`,
        ...matchedLaws,
      );
    }

    const activeClusterSlice = sliceLines.join('\n').trim();
    const combinedLen = (slicedStaticCore || fullStaticMd).length + activeClusterSlice.length;
    const arcReductionPct = Math.max(
      0,
      Math.round((1 - combinedLen / Math.max(1, fullStaticMd.length)) * 100),
    );

    return {
      staticMd: slicedStaticCore || fullStaticMd,
      progressLines: trimmedProgress,
      activeClusterSlice,
      arcReductionPct,
      selectedClusterId,
      availableClusters,
    };
  }

  // Fallback for non-table 03. files: grab first unfinished item from sec3_beat_clusters + [W...] laws
  const sec3Items = (activeArc.parsed_sections?.sec3_beat_clusters ?? []).filter((x) => x.trim().length > 0);
  if (sec3Items.length > 0) {
    const availableClusters = sec3Items.map((item, idx) => {
      const cleaned = cleanClusterLabel(item);
      const id = `Cụm ${idx + 1}`;
      const status = extractClusterStatus(item);
      return { id, label: `${id}: ${cleaned.slice(0, 48)}`, ...(status ? { status } : {}) };
    });
    const normalizedTarget = (targetClusterId ?? '').trim().toLowerCase();
    let targetIdx = normalizedTarget
      ? availableClusters.findIndex((c) => c.id.toLowerCase() === normalizedTarget)
      : -1;
    if (targetIdx < 0 && chapter) {
      targetIdx = sec3Items.findIndex((item) => clusterMatchesChapterNum(item, chapter.chapter_num));
    }
    if (targetIdx < 0) {
      targetIdx = sec3Items.findIndex((item) => !/\[ĐÃ XONG/i.test(item));
    }
    if (targetIdx < 0) targetIdx = sec3Items.length - 1;

    const chosenItem = sec3Items[targetIdx];
    const taggedLawCodes = Array.from(
      new Set(
        Array.from(
          chosenItem.replace(/\\([[\]])/g, '$1').matchAll(/\[(W\d+|LAW_[A-Z0-9_]+)\]/gi),
        ).map((m) => m[1].toUpperCase()),
      ),
    );
    const matchedLaws =
      taggedLawCodes.length > 0
        ? taggedLawCodes.map((code) => lawsByCode.get(code)).filter((x): x is string => Boolean(x))
        : allLawLines;
    const chLabel = chapter ? `Ch.${chapter.chapter_num}` : 'Ch.?';
    const sliceLines: string[] = [
      `--- 03_ACTIVE_SLICE (FALLBACK · ${chLabel} · Cụm ${targetIdx + 1}/${sec3Items.length}) ---`,
      `[CỤM HIỆN TẠI — TRỌNG TÂM ${chLabel}]:`,
      chosenItem,
    ];
    if (matchedLaws.length > 0) {
      sliceLines.push(
        `\n[KHO LUẬT ĐỘC QUYỀN CHẶNG ĐƯỢC KÍCH HOẠT (${taggedLawCodes.join(', ') || 'ALL'})]:`,
        ...matchedLaws,
      );
    }
    return {
      staticMd: slicedStaticCore || fullStaticMd,
      progressLines: trimmedProgress,
      activeClusterSlice: sliceLines.join('\n').trim(),
      arcReductionPct: 0,
      selectedClusterId: availableClusters[targetIdx]?.id,
      availableClusters,
    };
  }

  return {
    staticMd: fullStaticMd,
    progressLines: trimmedProgress,
    activeClusterSlice: '',
    arcReductionPct: 0,
    availableClusters: [],
  };
}

function findDoc(ruleDocs: RuleDocRecord[], key: RuleDocKey): RuleDocRecord | undefined {
  return ruleDocs.find((d) => d.doc_key === key);
}

function getDocText(ruleDocs: RuleDocRecord[], key: RuleDocKey): string {
  const doc = findDoc(ruleDocs, key);
  if (!doc) return '';
  const body =
    key === '00a' || key === '00b' || key === '00c' || key === '00d'
      ? stripGemWorkflowMeta(doc.content_md)
      : doc.content_md.trim();
  return `[${doc.doc_key.toUpperCase()} · ${doc.title}]\n${body}`;
}

function buildSemanticOnly00dSubset(ruleDocs: RuleDocRecord[]): string {
  const doc00d = findDoc(ruleDocs, '00d');
  if (!doc00d) return '';
  const semanticItems = (doc00d.structured_json ?? []).filter(
    (item) =>
      item.severity === 'style' ||
      /sáo|ngữ nghĩa|cảm xúc|tâm lý|kể lể/i.test(`${item.note} ${item.label}`),
  );
  const semanticMd = extractSemantic00dMarkdown(doc00d.content_md);
  const lines = [
    `[00D · SEMANTIC-ONLY SUBSET (${doc00d.title})]`,
    semanticMd,
  ];
  if (semanticItems.length > 0) {
    lines.push(
      '\nQuy tắc ngữ nghĩa trọng tâm (không lặp lại lỗi regex Tier-1):',
      ...semanticItems.map((i) => `- [${i.code}] ${i.label}: ${i.note}`),
    );
  }
  return lines.join('\n');
}

export function runFogOfWarPreProcessor(params: {
  povCode: string;
  presentEntities: string[];
  codexEntries: CodexEntry[];
  knowledgeMatrix: KnowledgeMatrixEntry[];
  chapterNum: number;
  fogOfWarEnabled: boolean;
}): FogOfWarReport {
  const {
    povCode,
    presentEntities,
    codexEntries,
    knowledgeMatrix,
    chapterNum,
    fogOfWarEnabled,
  } = params;

  const entityBlocks: FogOfWarEntityResult[] = [];
  const knownTagged: FogOfWarReport['knownTagged'] = [];
  const strippedSecrets: FogOfWarReport['strippedSecrets'] = [];
  const hardGuardrails: string[] = [];
  const raoChanSet = new Set<string>();

  const codexByCode = new Map(codexEntries.map((c) => [c.code.trim().toUpperCase(), c]));
  const aliasToCode = new Map<string, string>();
  const slugifyAlias = (raw: string): string =>
    raw
      .replace(/\([^)]*\)/g, '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .toUpperCase();

  for (const c of codexEntries) {
    const canon = c.code.trim().toUpperCase();
    aliasToCode.set(canon, canon);
    if (c.category === 'character') {
      for (const a of [c.name, ...(c.aliases ?? [])]) {
        const slug = slugifyAlias(a);
        if (slug && !aliasToCode.has(`CHAR_${slug}`)) {
          aliasToCode.set(`CHAR_${slug}`, canon);
        }
      }
    }
  }

  const charCodes = codexEntries
    .filter((c) => c.category === 'character')
    .map((c) => c.code.trim().toUpperCase());

  const resolveCodexAlias = (rawCode: string): string => {
    const upper = rawCode.trim().toUpperCase();
    if (!upper) return upper;
    const direct = aliasToCode.get(upper);
    if (direct) return direct;
    const prefixHits = charCodes.filter((cc) => cc.startsWith(`${upper}_`));
    if (prefixHits.length === 1) return prefixHits[0];
    return upper;
  };

  const normalizedPov = resolveCodexAlias(povCode);
  const seenEntities = new Set<string>();

  for (const rawCode of presentEntities) {
    const normCode = resolveCodexAlias(rawCode);
    if (!normCode || seenEntities.has(normCode)) continue;
    seenEntities.add(normCode);
    const entry = codexByCode.get(normCode);
    if (!entry || entry.status === 'archived') continue;

    const entryCodeUpper = entry.code.trim().toUpperCase();
    const relatedSecrets = knowledgeMatrix.filter((km) => {
      if (km.secret_code.trim().toUpperCase() === entryCodeUpper) return true;
      const metaStr = JSON.stringify(entry.metadata ?? {});
      if (metaStr.toUpperCase().includes(km.secret_code.trim().toUpperCase())) return true;
      return entry.secret_layer.toUpperCase().includes(km.secret_code.trim().toUpperCase());
    });

    let secretIncluded = false;
    let secretLayerText: string | null = null;
    let knownTag: string | null = null;
    const strippedSecretCodes: string[] = [];

    if (!fogOfWarEnabled) {
      if (entry.secret_layer) {
        secretIncluded = true;
        secretLayerText = entry.secret_layer;
      }
    } else if (relatedSecrets.length > 0) {
      let blockedByUnknown = false;
      let matchingKnown: { secretCode: string; sinceChapter: number } | null = null;

      for (const km of relatedSecrets) {
        const isUnknown = km.unknown_to.some((u) => resolveCodexAlias(u) === normalizedPov);
        const knownEntry = km.known_by.find(
          (k) => resolveCodexAlias(k.entity_code) === normalizedPov && k.since_chapter <= chapterNum,
        );

        if (isUnknown) {
          blockedByUnknown = true;
          strippedSecretCodes.push(km.secret_code);
          strippedSecrets.push({
            entityCode: entry.code,
            secretCode: km.secret_code,
            factSummary: km.fact_summary,
          });
          raoChanSet.add(`CẤM LỘ / POV CHƯA BIẾT: [${km.fact_summary}]`);
        } else if (knownEntry) {
          matchingKnown = {
            secretCode: km.secret_code,
            sinceChapter: knownEntry.since_chapter,
          };
          knownTagged.push({
            entityCode: entry.code,
            secretCode: km.secret_code,
            sinceChapter: knownEntry.since_chapter,
          });
        }
      }

      if (!blockedByUnknown && matchingKnown && entry.secret_layer) {
        secretIncluded = true;
        knownTag = `(ĐÃ BIẾT từ Ch.${matchingKnown.sinceChapter} — cấm diễn lại như mới)`;
        secretLayerText = `${entry.secret_layer} ${knownTag}`;
      }
    } else if (entry.secret_layer) {
      if (entryCodeUpper === normalizedPov) {
        secretIncluded = true;
        secretLayerText = entry.secret_layer;
      } else {
        strippedSecretCodes.push(entry.code);
        strippedSecrets.push({
          entityCode: entry.code,
          secretCode: `${entry.code}_SECRET`,
          factSummary: entry.secret_layer,
        });
      }
    }

    entityBlocks.push({
      entityCode: entry.code,
      entityName: entry.name,
      publicLayer: entry.public_layer,
      voiceSpeech: entry.voice_speech,
      currentState: entry.current_state,
      secretIncluded,
      secretLayerText,
      knownTag,
      strippedSecretCodes,
    });
  }

  for (const km of knowledgeMatrix) {
    const isUnknownToPov = km.unknown_to.some((u) => resolveCodexAlias(u) === normalizedPov);
    if (km.hard_guardrail) {
      const line = isUnknownToPov
        ? `CẤM LỘ / POV CHƯA BIẾT: [${km.fact_summary}] (HARD GUARDRAIL · ${km.secret_code})`
        : `[HARD GUARDRAIL · ${km.secret_code}] ${km.fact_summary}`;
      hardGuardrails.push(line);
      raoChanSet.add(line);
    } else if (fogOfWarEnabled && isUnknownToPov) {
      const alreadyTracked = strippedSecrets.some((s) => s.secretCode === km.secret_code);
      if (!alreadyTracked) {
        strippedSecrets.push({
          entityCode: km.secret_code,
          secretCode: km.secret_code,
          factSummary: km.fact_summary,
        });
      }
      raoChanSet.add(`CẤM LỘ / POV CHƯA BIẾT: [${km.fact_summary}]`);
    }
  }

  return {
    povCode,
    presentEntities,
    entityBlocks,
    knownTagged,
    strippedSecrets,
    hardGuardrails,
    raoChanLines: Array.from(raoChanSet),
  };
}

function getCacheGroupInfo(stepKey: PipelineStepKey): {
  group: PipelineCacheGroup;
  label: string;
  firewall: string[];
} {
  switch (stepKey) {
    case 'step1_outline':
    case 'step2_outline_audit':
    case 'step4_logic_audit':
      return {
        group: 'A',
        label: 'Group A · Planning & Logic',
        firewall: ['00d.', 'Tông 1–4', 'Unused Codex', '02. Archive'],
      };
    case 'step3_draft':
      return {
        group: 'B',
        label: 'Group B · Drafting (Zero Pink-Elephant)',
        firewall: ['00b.', '00c.', '00d.', '03. Arc MD', 'Unselected Codex', '02. Archive'],
      };
    case 'step5_style_audit':
      return {
        group: 'C',
        label: 'Group C · Style, GU & Trim Audit',
        firewall: ['00b.', '00c.', '01. Active Codex', '03. Arc MD', '02. Archive'],
      };
    case 'step7_lockin':
      return {
        group: 'D',
        label: 'Group D · Lock-In & Delta Extract',
        firewall: ['00c.', '00d.', 'Tông 1–4', 'Full 02. Archive'],
      };
    case 'step6_patch':
    default:
      return {
        group: 'PURE_CODE',
        label: 'Pure-Code Deterministic Patcher (0 tok)',
        firewall: ['No LLM Context Sent'],
      };
  }
}

export function extractCompactToneHeader(toneMd: string): string {
  if (!toneMd.trim()) return '';
  const lines = toneMd.split(/\r?\n/);
  const kept: string[] = [];
  for (const raw of lines) {
    const trimmed = raw.trim();
    if (/^(?:#{1,4}\s*)?(?:văn\s*mẫu|trích\s*đoạn|ví\s*dụ\s*chương|giọng\s*mới\s*chuẩn\s*nhất)/i.test(trimmed)) {
      break;
    }
    if (trimmed) kept.push(trimmed);
    if (kept.join('\n').length >= 900) break;
  }
  return kept.join('\n').trim();
}

/**
 * Extracts Mục II (Character Delta & new NPCs) and Mục IV (Map Summary) from arc staticMd
 * while omitting Mục I (already covered by codexEntries/knowledgeMatrix) to keep tokens lean.
 */
function extractArcCastAndMapBlock(staticMd: string): string {
  const trimmed = staticMd.trim();
  if (!trimmed) return '';
  const sections = splitMarkdownByHeadings(trimmed);
  if (sections.length <= 1) return trimmed.slice(0, 1800);

  const kept: string[] = [];
  let activeRoman: 0 | 1 | 2 | 3 | 4 = 0;
  for (const sec of sections) {
    if (sec.level <= 2) {
      const lh = sec.heading.toLowerCase();
      if (/^(?:mục\s*)?(?:i\b(?![ivx])|1\b)|sổ phục bút|phục bút.*ma trận/i.test(lh)) {
        activeRoman = 1;
      } else if (/^(?:mục\s*)?(?:ii\b(?!i)|2\b)|biến động nhân vật/i.test(lh)) {
        activeRoman = 2;
      } else if (/^(?:mục\s*)?(?:iii\b|3\b)|đại cương chi tiết|bảng cụm nhịp|cụm diễn biến/i.test(lh)) {
        activeRoman = 3;
      } else if (/^(?:mục\s*)?(?:iv\b|4\b)|tóm tắt bản đồ|kho luật độc quyền/i.test(lh)) {
        activeRoman = 4;
      }
    }
    if (activeRoman === 2 || activeRoman === 4) {
      kept.push(sec.fullText.trim());
    }
  }

  return kept.length > 0 ? kept.join('\n\n') : trimmed.slice(0, 1800);
}

/**
 * Formats knowledgeMatrix guardrails concisely for Planning (B1/B2) and Logic Audit (B4).
 * When `filterCodes` is provided, keeps all hard_guardrail rows plus rows touching those entity/secret codes.
 */
function buildKnowledgeGuardrailsBlock(
  knowledgeMatrix: KnowledgeMatrixEntry[],
  chapterNum: number,
  filterCodes?: Set<string>,
): string {
  if (!knowledgeMatrix || knowledgeMatrix.length === 0) return '';

  const filtered = filterCodes
    ? knowledgeMatrix.filter((km) => {
        if (km.hard_guardrail) return true;
        const secretUpper = km.secret_code.trim().toUpperCase();
        if (filterCodes.has(secretUpper)) return true;
        if (km.known_by.some((k) => filterCodes.has(k.entity_code.trim().toUpperCase()))) return true;
        if (km.unknown_to.some((u) => filterCodes.has(u.trim().toUpperCase()))) return true;
        return false;
      })
    : knowledgeMatrix;

  if (filtered.length === 0) return '';

  return filtered
    .map((km) => {
      const knownList = km.known_by
        .filter((k) => k.since_chapter <= chapterNum)
        .map((k) => `${k.entity_code}(Ch.${k.since_chapter})`)
        .join(', ');
      const unknownList = km.unknown_to.join(', ');
      const lockTag = km.hard_guardrail ? '[KHÓA CỨNG]' : '';
      return `- [${km.secret_code}]${lockTag} ${km.fact_summary} | ĐÃ BIẾT: ${knownList || '—'} | CHƯA BIẾT/CẤM LỘ: ${unknownList || '—'}`;
    })
    .join('\n');
}

export function compileThreeLayerContext(input: CompileContextInput): CompiledPromptLayers {
  const {
    project,
    ruleDocs,
    codexEntries,
    knowledgeMatrix,
    rpgState,
    activeArc,
    chapter,
    allChapters,
    stepKey,
    fogOfWarEnabled,
    priorStepOutputs = {},
    outlineSpec,
    aliasDetectedCodes = [],
    sceneDrafts = {},
    selectedCodexCodes,
    pinnedCodexCodes = [],
    excludedCodexCodes = [],
    mode = 'scene_by_scene',
    sceneNo = 1,
    sceneNos,
    prePatchedHardCount = 0,
    targetClusterId,
    mergedAuditMode = false,
  } = input;

  const wordCountMin = project.settings?.wordCountMin ?? 1500;
  const wordCountMax = project.settings?.wordCountMax ?? 2000;
  const wordCountMode = project.settings?.wordCountPromptMode ?? 'skill_only';
  const enableRpgTracking = project.settings?.enableRpgTracking ?? true;
  const enableSystemBracketLint = project.settings?.enableSystemBracketLint ?? true;
  const targetWordsRangeLabel = `${wordCountMin.toLocaleString('vi-VN')}–${wordCountMax.toLocaleString('vi-VN')} từ`;
  const targetWordsRangeUpper = `${wordCountMin.toLocaleString('vi-VN')}–${wordCountMax.toLocaleString('vi-VN')} TỪ`;
  const applySkillTemplateVars = (text: string): string =>
    text.replace(/\{\{target_words\}\}/g, targetWordsRangeLabel);

  const groupInfo = getCacheGroupInfo(stepKey);
  const isSceneGroupMode =
    stepKey === 'step3_draft' &&
    mode === 'scene_by_scene' &&
    Array.isArray(sceneNos) &&
    sceneNos.length > 1;
  const targetOutlineScenes = isSceneGroupMode
    ? (outlineSpec?.scenes ?? []).filter((s) => sceneNos.includes(s.scene_no))
    : [];
  const activeOutlineScene =
    targetOutlineScenes[0] ??
    (outlineSpec?.scenes ?? []).find((s) => s.scene_no === sceneNo) ??
    null;
  const fallbackSceneCard =
    chapter.outline_json?.scene_cards?.find((s) => s.scene_no === sceneNo) ??
    chapter.outline_json?.scene_cards?.[0] ??
    null;

  const povCode =
    activeOutlineScene?.pov_code || chapter.outline_json?.pov_code || '';
  const activeTone: ToneKey =
    activeOutlineScene?.tone_key || chapter.outline_json?.tone || 'tone_1';

  const hotCodexByCode = new Map<string, CodexEntry>();
  for (const c of codexEntries) {
    if (c.status === 'archived' || c.category === 'relationship' || c.code === 'REL_MATRIX') {
      continue;
    }
    const key = c.code.trim().toUpperCase();
    if (!key) continue;
    hotCodexByCode.set(key, c);
  }
  const hotCodex = Array.from(hotCodexByCode.values()).map((entry) => {
    const resolved = resolveEntryStateAtChapter(entry, chapter.chapter_num);
    if (
      resolved.current_state === entry.current_state &&
      resolved.public_layer === entry.public_layer &&
      resolved.secret_layer === entry.secret_layer
    ) {
      return entry;
    }
    return {
      ...entry,
      current_state: resolved.current_state,
      public_layer: resolved.public_layer,
      secret_layer: resolved.secret_layer,
    };
  });
  const relationshipLines = codexEntries
    .filter(
      (c) => c.status !== 'archived' && (c.category === 'relationship' || c.code === 'REL_MATRIX'),
    )
    .flatMap((rel) => {
      const metaRows = rel.metadata?.relationships;
      if (Array.isArray(metaRows) && metaRows.length > 0) {
        return metaRows
          .filter((r): r is { pair: string; level?: string; boundary?: string } =>
            Boolean(r && typeof r === 'object' && typeof (r as { pair?: unknown }).pair === 'string'),
          )
          .map(
            (r) =>
              `- ${r.pair}${r.level ? ` [${r.level}]` : ''}${r.boundary ? `: ${r.boundary}` : ''}`,
          );
      }
      return rel.public_layer
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => (l.startsWith('-') ? l : `- ${l}`));
    });

  const compactRpgLine = (() => {
    if (!enableRpgTracking || !rpgState) return '';
    const skillStr = (rpgState.skills ?? [])
      .slice(0, 8)
      .map((s) => `${s.name} C${s.level}${s.max ? ' [MAX]' : ` (${s.progress}%)`}`)
      .join(', ');
    const invStr = (rpgState.inventory ?? [])
      .slice(0, 8)
      .map((i) => `${i.name}${i.qty && i.qty !== '1' ? ` (${i.qty})` : ''}`)
      .join(', ');
    const parts = [
      `[${rpgState.entity_code} · Ch.${rpgState.chapter_num}] ${rpgState.realm || 'Chưa rõ cảnh giới'} · Tuổi ${rpgState.age}`,
      `Chỉ số STR/CON/AGI/SPI: ${rpgState.stats.str}/${rpgState.stats.con}/${rpgState.stats.agi}/${rpgState.stats.spi} (Trần ${rpgState.stat_caps.current_cap}, +${rpgState.stat_caps.cap_bonus_pct}%) · Lilith Giai đoạn ${rpgState.lilith_tier}`,
      `Tài sản: ${rpgState.currency.gold} kim ${rpgState.currency.silver} ngân ${rpgState.currency.copper} đồng · ${rpgState.currency.contribution} Điểm Cống Hiến`,
      ...(skillStr ? [`Kỹ năng: ${skillStr}`] : []),
      ...(invStr ? [`Trang bị & Vật phẩm chính: ${invStr}`] : []),
    ];
    return parts.join('\n');
  })();

  const prevChapters = allChapters
    .filter((c) => c.chapter_num < chapter.chapter_num)
    .sort((a, b) => b.chapter_num - a.chapter_num);
  const prevChapter1 = prevChapters[0] ?? null;
  const lastTwoChapters = prevChapters.slice(0, 2).reverse();

  // Resolve base present entities for current scene / chapter
  const basePresentEntities = (() => {
    if (stepKey === 'step3_draft' && mode === 'scene_by_scene') {
      if (isSceneGroupMode && targetOutlineScenes.length > 0) {
        const grpCodex = targetOutlineScenes.flatMap((s) => s.codex_codes ?? []);
        const grpLaws = targetOutlineScenes.flatMap((s) => s.law_codes ?? []);
        if (grpCodex.length > 0 || grpLaws.length > 0) {
          return Array.from(new Set([...grpCodex, ...grpLaws]));
        }
      }
      const sceneCodex = activeOutlineScene?.codex_codes ?? [];
      const sceneLaws = activeOutlineScene?.law_codes ?? [];
      if (sceneCodex.length > 0 || sceneLaws.length > 0) {
        return Array.from(new Set([...sceneCodex, ...sceneLaws]));
      }
      if (fallbackSceneCard?.codex_codes?.length) {
        return fallbackSceneCard.codex_codes;
      }
      // SKILL 02 lean context: do NOT fall back to dumping all active hotCodex!
      return povCode ? [povCode] : [];
    }
    if (selectedCodexCodes && selectedCodexCodes.length > 0) {
      return Array.from(new Set([...selectedCodexCodes, ...aliasDetectedCodes]));
    }
    if (stepKey === 'step3_draft') {
      return Array.from(new Set([...(povCode ? [povCode] : []), ...aliasDetectedCodes]));
    }
    return hotCodex.filter((c) => c.status === 'active').map((c) => c.code);
  })();

  let scannerTrace: CodexScanTrace | undefined;
  let step3MatchedLaws: CodexEntry[] = [];
  let presentEntities = basePresentEntities;

  if (stepKey === 'step3_draft') {
    const step3ScanText =
      isSceneGroupMode && targetOutlineScenes.length > 0
        ? targetOutlineScenes
            .map((s) =>
              [...(s.beats ?? []).map((b) => b.text), s.scene_end_hook ?? ''].join('\n'),
            )
            .join('\n')
        : mode === 'scene_by_scene' && activeOutlineScene
          ? [
              ...(activeOutlineScene.beats ?? []).map((b) => b.text),
              activeOutlineScene.scene_end_hook ?? '',
            ].join('\n')
          : mode === 'scene_by_scene' && fallbackSceneCard
            ? `${fallbackSceneCard.title}\n${fallbackSceneCard.beat}`
            : outlineSpec?.scenes?.length
              ? outlineSpec.scenes
                  .map((s) => `${(s.beats ?? []).map((b) => b.text).join('\n')}\n${s.scene_end_hook ?? ''}`)
                  .join('\n')
              : (chapter.outline_json?.scene_cards ?? [])
                  .map((s) => `${s.title}\n${s.beat}`)
                  .join('\n');

    const step3Scan = scanCodexContext({
      text: step3ScanText,
      codexEntries: hotCodex,
      baseSelectedCodes: basePresentEntities,
      pinnedCodes: pinnedCodexCodes,
      excludedCodes: excludedCodexCodes,
      includeLaws: true,
    });
    scannerTrace = step3Scan.trace;
    step3MatchedLaws = step3Scan.matchedLaws;
    presentEntities = Array.from(
      new Set([
        ...step3Scan.matchedEntities.map((c) => c.code),
        ...step3Scan.matchedLaws.map((c) => c.code),
      ]),
    );
  }

  const fogOfWarReport = runFogOfWarPreProcessor({
    povCode,
    presentEntities,
    codexEntries: hotCodex,
    knowledgeMatrix,
    chapterNum: chapter.chapter_num,
    fogOfWarEnabled,
  });

  let layer1FrozenCachePrefix = '';
  let sharedContextPrefix = '';
  let layer2RoleOrTone = '';
  let layer3SurgicalDynamicPayload = '';
  let activeClusterId: string | undefined;
  let availableClusters: Array<{ id: string; label: string; status?: string }> = [];

  // =========================================================================
  // UNIVERSAL FROZEN LAYER 1: STRICTLY 00a. ONLY (byte-identical across ALL
  // steps and ALL chapters for ~99% DeepSeek prefix cache hit rate!)
  // =========================================================================
  const frozen00aPrefix = getDocText(ruleDocs, '00a');
  const hasImportedLawCards = hotCodex.some((c) => c.category === 'mechanic_law');

  const humanDraftTrimmed = (chapter.human_final_draft || '').trim();
  const aiDraftTrimmed = (chapter.ai_clean_draft || '').trim();
  const humanEditedDraft = Boolean(humanDraftTrimmed) && humanDraftTrimmed !== aiDraftTrimmed;
  const chapterDraftForShared =
    stepKey === 'step7_lockin' || humanEditedDraft
      ? humanDraftTrimmed
        ? chapter.human_final_draft
        : aiDraftTrimmed
          ? chapter.ai_clean_draft
          : priorStepOutputs.step3_draft || ''
      : priorStepOutputs.step3_draft || chapter.human_final_draft || chapter.ai_clean_draft || '';
  const buildAuditLockinSharedPrefix = (): string => {
    const sharedParts: string[] = [];
    if (compactRpgLine) {
      sharedParts.push(`--- CHỈ SỐ & KHO ĐỒ HIỆN TẠI (RPG STATE) ---\n${compactRpgLine}`);
    }
    if (chapterDraftForShared.trim()) {
      sharedParts.push(`--- WRITTEN CHAPTER TEXT ---\n${chapterDraftForShared}`);
    }
    return sharedParts.join('\n\n');
  };

  // =========================================================================
  // GROUP A: Planning & Merged Audit (Step 1, Step 2, Step 4)
  // =========================================================================
  if (groupInfo.group === 'A') {
    const arcSplit = splitArcStaticAndProgress(activeArc, chapter, targetClusterId);
    const { progressLines, activeClusterSlice } = arcSplit;
    activeClusterId = arcSplit.selectedClusterId;
    availableClusters = arcSplit.availableClusters;
    layer1FrozenCachePrefix = frozen00aPrefix;

    if (stepKey === 'step1_outline' || stepKey === 'step2_outline_audit') {
      const sharedParts: string[] = [];
      if (activeClusterSlice) {
        sharedParts.push(activeClusterSlice);
      }
      const arcCastAndMap = extractArcCastAndMapBlock(arcSplit.staticMd);
      if (arcCastAndMap) {
        sharedParts.push(
          `--- 03 · NHÂN VẬT CHẶNG (MỤC II) & TÓM TẮT BẢN ĐỒ (MỤC IV) ---\n${arcCastAndMap}`,
        );
      }
      if (relationshipLines.length > 0) {
        sharedParts.push(
          [
            '--- BẢNG QUAN HỆ ĐANG HOẠT ĐỘNG (Cặp không có tên mặc định CHƯA TỪNG GẶP) ---',
            ...relationshipLines,
          ].join('\n'),
        );
      }
      if (compactRpgLine) {
        sharedParts.push(`--- CHỈ SỐ & KHO ĐỒ HIỆN TẠI (RPG STATE) ---\n${compactRpgLine}`);
      }
      const knowledgeGuardrails = buildKnowledgeGuardrailsBlock(
        knowledgeMatrix,
        chapter.chapter_num,
      );
      if (knowledgeGuardrails) {
        sharedParts.push(
          `--- MA TRẬN NHẬN THỨC & RÀO CHẮN BÍ MẬT ---\n${knowledgeGuardrails}`,
        );
      }
      sharedContextPrefix = sharedParts.join('\n\n');
    } else {
      sharedContextPrefix = buildAuditLockinSharedPrefix();
    }

    const stageSkillKey: RuleDocKey =
      stepKey === 'step1_outline'
        ? 'skill_outline'
        : stepKey === 'step2_outline_audit'
          ? 'skill_outline_audit'
          : 'skill_logic';

    if (stepKey === 'step4_logic_audit' && mergedAuditMode) {
      const fullPrimaryTone = getDocText(ruleDocs, activeTone);
      layer2RoleOrTone = [
        getDocText(ruleDocs, 'skill_logic'),
        getDocText(ruleDocs, 'skill_style'),
        fullPrimaryTone
          ? `[MÔ-ĐUN TÔNG ĐỐI CHIẾU GU · ${activeTone.toUpperCase()}]\n${fullPrimaryTone}`
          : '',
      ]
        .filter(Boolean)
        .join('\n\n');
    } else {
      layer2RoleOrTone = getDocText(ruleDocs, stageSkillKey);
    }

    const l3: string[] = [];
    if (stepKey === 'step1_outline') {
      if (progressLines.length > 0) {
        l3.push('--- 03_PROGRESS ---', ...progressLines.slice(0, 6), '');
      }

      const doc00b = findDoc(ruleDocs, '00b');
      const chapterContextForScan = [
        chapter.title,
        chapter.outline_json?.premise || '',
        ...(chapter.outline_json?.scene_cards?.map((s) => `${s.title} ${s.beat}`) ?? []),
        ...(activeClusterSlice
          ? [activeClusterSlice]
          : (activeArc?.parsed_sections.sec3_beat_clusters ?? []).slice(0, 2)),
      ].join('\n');

      const step1Scan = scanCodexContext({
        text: chapterContextForScan,
        codexEntries: hotCodex,
        pinnedCodes: pinnedCodexCodes,
        excludedCodes: excludedCodexCodes,
        includeLaws: true,
      });
      scannerTrace = step1Scan.trace;
      const matchedEntityCards = step1Scan.matchedEntities;
      const matchedLawCards = step1Scan.matchedLaws;
      const matchedLawCodes = new Set(matchedLawCards.map((l) => l.code));
      const unmatchedLawCards = hotCodex.filter(
        (c) =>
          isLawEntry(c) &&
          !matchedLawCodes.has(c.code),
      );
      const extracted00b =
        !hasImportedLawCards && doc00b
          ? extractRelevant00bBranches(doc00b.content_md, chapterContextForScan, 2800)
          : null;

      l3.push(
        wordCountMode === 'custom_range'
          ? `=== CHƯƠNG ${chapter.chapter_num}: ${chapter.title} · STEP 1 OUTLINE (MỤC TIÊU: ${targetWordsRangeUpper}) ===`
          : `=== CHƯƠNG ${chapter.chapter_num}: ${chapter.title} · STEP 1 OUTLINE ===`,
      );
      const matchedEntityCodesUpper = new Set(
        matchedEntityCards.map((c) => c.code.trim().toUpperCase()),
      );
      const pinnedCodesUpper = new Set(
        (pinnedCodexCodes ?? []).map((c) => c.trim().toUpperCase()),
      );
      l3.push(
        '\n--- CHỈ MỤC CODEX RÚT GỌN (code | name | 1-line) ---',
        ...hotCodex
          .filter((c) => {
            if (c.category === 'mechanic_law') return false;
            if (c.status === 'active') return true;
            const upper = c.code.trim().toUpperCase();
            return matchedEntityCodesUpper.has(upper) || pinnedCodesUpper.has(upper);
          })
          .map((c) => `${c.code} | ${c.name} | ${c.one_line_index}`),
      );
      if (matchedEntityCards.length > 0) {
        l3.push(
          `\n--- THẺ CODEX KHỚP CỤM NHỊP (${matchedEntityCards.length}) ---`,
          ...matchedEntityCards.map(
            (c) => `[${c.code}] ${c.name} | Index: ${c.one_line_index} | State: ${c.current_state}`,
          ),
        );
      }
      if (matchedLawCards.length > 0) {
        l3.push(
          `\n--- THẺ LUẬT LAW_* KHỚP CỤM NHỊP (${matchedLawCards.length}) ---`,
          ...matchedLawCards.map((l) => `- [${l.code}] ${l.name}: ${l.public_layer}`),
        );
      } else if (extracted00b?.text) {
        l3.push(
          `\n--- 00b. NHÁNH LUẬT KHỚP TỪ KHÓA (${extracted00b.matchedHeadings.length}/${extracted00b.totalBranches}) ---\n${extracted00b.text}`,
        );
      }
      if (unmatchedLawCards.length > 0) {
        l3.push(
          '\n--- CHỈ MỤC LUẬT LAW_* RÚT GỌN (code | name | 1-line) ---',
          ...unmatchedLawCards.map((l) => `${l.code} | ${l.name} | ${l.one_line_index}`),
        );
      }
      if (lastTwoChapters.length > 0) {
        l3.push(
          '\n--- TÓM TẮT 2 CHƯƠNG GẦN NHẤT ---',
          ...lastTwoChapters.map(
            (ch) => `Ch.${ch.chapter_num} (${ch.title}): ${ch.summary_short || '—'}`,
          ),
        );
      }
      const doc00cText = getDocText(ruleDocs, '00c');
      if (doc00cText) {
        l3.push(
          `\n--- 00C · TỪ VỰNG CHUẨN TÂY HUYỄN (CHẮT LỌC 5–10 CỤM VÀO vocab_hints) ---\n${doc00cText}`,
        );
      }
      if (prevChapter1?.no_repeat_checklist) {
        l3.push(`\n--- CẤM LẶP (NO-REPEAT) ---\n${prevChapter1.no_repeat_checklist}`);
      }
      if (prevChapter1?.bridge_excerpt) {
        l3.push(
          `\n--- ĐOẠN NỐI CH.${prevChapter1.chapter_num} ---\n${prevChapter1.bridge_excerpt}`,
        );
      }
      l3.push(
        wordCountMode === 'custom_range'
          ? `\n--- OUTPUT CONTRACT (JSON 1 DÒNG OutlineSpec — mục tiêu ${targetWordsRangeLabel} cả chương, chỉ gắn mã codex_codes & law_codes có trong cảnh) ---`
          : '\n--- OUTPUT CONTRACT (JSON 1 DÒNG OutlineSpec — chỉ gắn mã codex_codes & law_codes có trong cảnh) ---',
        '{"chapter_goal":"...","guardrails":["..."],"chapter_laws":["..."],"vocab_hints":["..."],"scenes":[{"scene_no":1,"tone_key":"tone_1","pov_code":"CHAR_MC","codex_codes":["CHAR_MC"],"law_codes":["LAW_EXAMPLE"],"beats":[{"speed":"Trọng tâm","text":"..."}],"scene_end_hook":"...","scene_break":false}]}',
      );
    } else if (stepKey === 'step2_outline_audit') {
      // Lean Step 2: compact non-pretty JSON + ONLY patch/diff output (no re-emitting unchanged beats!)
      const outlineRawText = outlineSpec
        ? JSON.stringify(outlineSpec)
        : priorStepOutputs.step1_outline || JSON.stringify(chapter.outline_json);
      const step2Scan = scanCodexContext({
        text: outlineRawText,
        codexEntries: hotCodex,
        baseSelectedCodes: [
          ...presentEntities,
          ...aliasDetectedCodes,
          ...(outlineSpec?.scenes ?? []).flatMap((s) => s.law_codes ?? []),
        ],
        pinnedCodes: pinnedCodexCodes,
        excludedCodes: excludedCodexCodes,
        includeLaws: true,
      });
      scannerTrace = step2Scan.trace;
      const selectedCards = step2Scan.matchedEntities;
      const lawCards = step2Scan.matchedLaws;
      const doc00b = findDoc(ruleDocs, '00b');
      const extracted00b =
        !hasImportedLawCards && doc00b
          ? extractRelevant00bBranches(doc00b.content_md, outlineRawText, 2400)
          : null;

      l3.push(`=== CHƯƠNG ${chapter.chapter_num} · STEP 2 OUTLINE AUDIT (CHỈ XUẤT BẢN VÁ DIFF) ===`);
      l3.push(`\n--- DRAFT OUTLINE JSON ---\n${outlineRawText}`);
      if (aliasDetectedCodes.length > 0) {
        l3.push(
          `\n--- ALIAS-REGEX SCAN PHÁT HIỆN THỰC THỂ BỊ SÓT ---\nMã: ${aliasDetectedCodes.join(', ')}. Bổ sung vào patches bằng op "add_codex" nếu phù hợp.`,
        );
      }
      if (selectedCards.length > 0) {
        l3.push(
          `\n--- THẺ CODEX TRONG CẢNH (${selectedCards.length}) ---`,
          ...selectedCards.map(
            (c) => `[${c.code}] ${c.name} | Public: ${c.public_layer} | State: ${c.current_state}`,
          ),
        );
      }
      if (lawCards.length > 0 || extracted00b?.text) {
        l3.push('\n--- LUẬT TRONG CẢNH ---');
        for (const l of lawCards) {
          l3.push(`- [${l.code}] ${l.name}: ${l.public_layer}`);
        }
        if (extracted00b?.text) {
          l3.push(extracted00b.text);
        }
      }
      l3.push(
        '\n--- OUTPUT CONTRACT (JSON 1 DÒNG — CẤM xuất lại cả OutlineSpec, CHỈ trả bản vá diff; không có lỗi thì patches=[]) ---',
        '{"audit_notes":["<=15 từ/mục"],"patches":[{"op":"replace_beat|add_beat|remove_beat|update_hook|add_codex|add_law|add_guardrail|add_chapter_law","scene_no":1,"beat_idx":0,"speed":"Vừa","text":"...","code":"...","scene_end_hook":"..."}]}',
      );
    } else {
      // STEP 4: MERGED LOGIC + STYLE AUDIT (1 cheap deepseek-chat call!)
      // Code already pre-patched deterministic 00d->00c hard errors before sending draft here.
      const writtenChapter = chapterDraftForShared;
      const step4Scan = scanCodexContext({
        text: `${writtenChapter}\n${(outlineSpec?.chapter_laws ?? []).join('\n')}`,
        codexEntries: hotCodex,
        baseSelectedCodes: [
          ...aliasDetectedCodes,
          ...(outlineSpec?.scenes ?? []).flatMap((s) => [...(s.codex_codes ?? []), ...(s.law_codes ?? [])]),
        ],
        pinnedCodes: pinnedCodexCodes,
        excludedCodes: excludedCodexCodes,
        includeLaws: true,
      });
      scannerTrace = step4Scan.trace;
      const usedCards = step4Scan.matchedEntities;
      const matchedLaws = step4Scan.matchedLaws;
      const tier1 = runTier1Lint(writtenChapter, ruleDocs, activeTone, {
        enableSystemBracketLint,
      });
      const tier1Summary = [
        prePatchedHardCount > 0
          ? `Code đã tự vá ${prePatchedHardCount} lỗi cứng 00d→00c trước lượt này (bỏ qua, không báo lại).`
          : '',
        tier1.matches.length === 0
          ? 'Tier-1 Code Linter: 0 lỗi cứng còn lại.'
          : `Tier-1 còn ${tier1.matches.length} cảnh báo: ` +
            tier1.clicheCounts.map((c) => `${c.ruleCode} (${c.count}x)`).join(', '),
        tier1.sceneClicheAlerts.length > 0
          ? `Lặp từ sáo (>2/cảnh): ${tier1.sceneClicheAlerts
              .map((a) => `Cảnh ${a.sceneNo} "${a.term}" (${a.count}x)`)
              .join(', ')}`
          : '',
      ]
        .filter(Boolean)
        .join('\n');

      l3.push(
        mergedAuditMode
          ? `=== CHƯƠNG ${chapter.chapter_num} · STEP 4 SOI GỘP LOGIC & VĂN PHONG + GU (${tier1.wordCount} từ) ===`
          : `=== CHƯƠNG ${chapter.chapter_num} · STEP 4 SOI LOGIC, CANON & XƯNG HÔ 00a. (${tier1.wordCount} từ) ===`,
      );
      l3.push(
        `\n--- TIER-1 CODE LINTER ---\n${tier1Summary}`,
      );
      if (usedCards.length > 0) {
        l3.push(
          `\n--- THẺ CODEX XUẤT HIỆN TRONG CHƯƠNG (${usedCards.length}) ---`,
          ...usedCards.map(
            (c) =>
              `[${c.code}] ${c.name} | State: ${c.current_state} | Public: ${c.public_layer}${
                c.secret_layer ? ` | Secret (Canon): ${c.secret_layer}` : ''
              }`,
          ),
        );
      }
      if (matchedLaws.length > 0 || (outlineSpec?.chapter_laws ?? []).length > 0) {
        l3.push(
          '\n--- LUẬT ÁP DỤNG TRONG CHƯƠNG ---',
          ...matchedLaws.map((l) => `- [${l.code}] ${l.name}: ${l.public_layer}`),
          ...(outlineSpec?.chapter_laws ?? []).map((law) => `- ${law}`),
        );
      } else if (!hasImportedLawCards) {
        const doc00b = findDoc(ruleDocs, '00b');
        const fallback00b = doc00b
          ? extractRelevant00bBranches(doc00b.content_md, writtenChapter, 2400)
          : null;
        if (fallback00b?.text) {
          l3.push(`\n--- 00b. NHÁNH LUẬT KHỚP BẢN THẢO ---\n${fallback00b.text}`);
        }
      }
      if (relationshipLines.length > 0) {
        l3.push(
          '\n--- BẢNG QUAN HỆ ĐANG HOẠT ĐỘNG (SOI XƯNG HÔ & RANH GIỚI) ---',
          ...relationshipLines,
        );
      }
      const touchedCodesSet = new Set<string>(
        [
          ...usedCards.map((c) => c.code.trim().toUpperCase()),
          ...matchedLaws.map((l) => l.code.trim().toUpperCase()),
          ...aliasDetectedCodes.map((a) => a.trim().toUpperCase()),
          ...(outlineSpec?.scenes ?? []).flatMap((s) =>
            [...(s.codex_codes ?? []), ...(s.law_codes ?? [])].map((x) => x.trim().toUpperCase()),
          ),
        ].filter(Boolean),
      );
      const step4KnowledgeBlock = buildKnowledgeGuardrailsBlock(
        knowledgeMatrix,
        chapter.chapter_num,
        touchedCodesSet,
      );
      if (step4KnowledgeBlock) {
        l3.push(
          `\n--- MA TRẬN NHẬN THỨC & RÀO CHẮN BÍ MẬT ---\n${step4KnowledgeBlock}`,
        );
      }
      if (prevChapter1?.no_repeat_checklist) {
        l3.push(`\n--- CẤM LẶP CH.${prevChapter1.chapter_num} ---\n${prevChapter1.no_repeat_checklist}`);
      }
      if (prevChapter1?.bridge_excerpt) {
        l3.push(
          `\n--- ĐOẠN NỐI CH.${prevChapter1.chapter_num} (SOI NỐI MẠCH CẢNH 1) ---\n${prevChapter1.bridge_excerpt}`,
        );
      }
      if (mergedAuditMode) {
        const semantic00dMerged = buildSemanticOnly00dSubset(ruleDocs);
        if (semantic00dMerged) {
          l3.push(`\n${semantic00dMerged}`);
        }
        l3.push(
          '\n--- OUTPUT CONTRACT (JSON 1 DÒNG — reason <=15 từ, bỏ mảng rỗng nếu không có lỗi, KHÔNG báo lại lỗi Tier-1 đã vá) ---',
          '{"logic_cards":[{"id":"#L1","severity":"C1","quote":"trích ngắn 8-25 chữ duy nhất vị trí","reason":"<=15 từ","action":"REPLACE","replacement":"..."}],"style_cards":[{"id":"#S1","type":"T2|GU|GỌN","quote":"...","reason":"<=15 từ","action":"REPLACE|DELETE","replacement":"..."}]}',
        );
      } else {
        l3.push(
          '\n--- OUTPUT CONTRACT (CHỈ TRẢ MẢNG JSON LogicErrorCard[] — sạch lỗi trả []) ---',
          '[{"id":"#L1","severity":"C1","quote":"trích ngắn 8-25 chữ duy nhất vị trí","reason":"<=15 từ","action":"REPLACE","replacement":"..."}]',
        );
      }
    }
    layer3SurgicalDynamicPayload = l3.join('\n');
  }

  // =========================================================================
  // GROUP B: Drafting (Step 3 — Full Chapter default, 1,500-2,000w)
  // Layer 1 = strictly 00a. for cross-step cache hits; FULL Tông file in L2!
  // =========================================================================
  else if (groupInfo.group === 'B') {
    layer1FrozenCachePrefix = frozen00aPrefix;

    const draftToneBlock = (() => {
      if (mode === 'full_chapter') {
        const tonesFromOutline = (outlineSpec?.scenes ?? []).map((s) => s.tone_key).filter(Boolean);
        const uniqueTones = Array.from(
          new Set<ToneKey>([activeTone, ...tonesFromOutline, ...chapter.scenes_json.map((s) => s.tone)]),
        ).slice(0, 2);
        return uniqueTones.map((t) => getDocText(ruleDocs, t)).filter(Boolean).join('\n\n');
      }
      const sceneTone =
        activeOutlineScene?.tone_key ??
        chapter.scenes_json.find((s) => s.scene_no === sceneNo)?.tone ??
        activeTone;
      return getDocText(ruleDocs, sceneTone);
    })();

    layer2RoleOrTone = [getDocText(ruleDocs, 'skill_draft'), draftToneBlock]
      .filter(Boolean)
      .join('\n\n');

    const sceneCount = outlineSpec?.scenes?.length || chapter.outline_json?.scene_cards?.length || 1;
    const activeGroupSize = isSceneGroupMode ? targetOutlineScenes.length : 1;
    const perSceneMin = Math.round((wordCountMin * activeGroupSize) / Math.max(1, sceneCount));
    const perSceneMax = Math.round((wordCountMax * activeGroupSize) / Math.max(1, sceneCount));
    const perSceneRangeUpper = isSceneGroupMode
      ? `${perSceneMin.toLocaleString('vi-VN')}–${perSceneMax.toLocaleString('vi-VN')} TỪ/NHÓM`
      : `${perSceneMin.toLocaleString('vi-VN')}–${perSceneMax.toLocaleString('vi-VN')} TỪ/CẢNH`;
    const activeSceneLabel = isSceneGroupMode
      ? `SCENE ${(sceneNos ?? []).join('+')}/${sceneCount}`
      : sceneCount > 1
        ? `SCENE ${sceneNo}/${sceneCount}`
        : `SCENE ${sceneNo}`;
    const targetModeLabel =
      wordCountMode === 'custom_range'
        ? mode === 'scene_by_scene'
          ? sceneCount > 1
            ? `${activeSceneLabel} · MỤC TIÊU: ${perSceneRangeUpper} · TỔNG CHƯƠNG ${targetWordsRangeUpper}`
            : `SCENE ${sceneNo} · MỤC TIÊU: ${targetWordsRangeUpper}`
          : `FULL CHAPTER · MỤC TIÊU: ${targetWordsRangeUpper}`
        : mode === 'scene_by_scene'
          ? activeSceneLabel
          : 'FULL CHAPTER';

    const traceByCode = new Map(
      (scannerTrace?.items ?? []).map((item) => [item.code.trim().toUpperCase(), item]),
    );
    const povUpper = povCode.trim().toUpperCase();

    // =======================================================================
    // 1. APPEND-ONLY STABLE CHAPTER PREFIX (identical across Scene 1 -> 2 -> 3
    //    so DeepSeek V4 SWA Prefix Cache hits the entire prior prefix + scenes!)
    // =======================================================================
    const l3: string[] = [
      `=== CHƯƠNG ${chapter.chapter_num}: ${chapter.title} ===`,
      'QUY TẮC ĐẦU RA: CHỈ xuất văn xuôi sạch (Clean prose only). CẤM tiêu đề markdown, CẤM ghi chú hay bình luận.',
    ];

    if (prevChapter1?.no_repeat_checklist) {
      l3.push(
        `\n--- ĐÃ HOÀN TẤT Ở CẢNH CUỐI CH.${prevChapter1.chapter_num} (CẤM LẶP — HARD CUT) ---\n${prevChapter1.no_repeat_checklist}`,
      );
    }
    if (prevChapter1?.bridge_excerpt) {
      l3.push(
        `\n--- ĐOẠN NỐI TỪ CH.${prevChapter1.chapter_num} (200–250w) ---\n${prevChapter1.bridge_excerpt}`,
      );
    }

    // Seamless Stitch: Append previously written scenes right after the stable chapter prefix
    const stitchUpperBound = isSceneGroupMode
      ? Math.min(...(sceneNos ?? [sceneNo]))
      : sceneNo;
    if (mode === 'scene_by_scene' && stitchUpperBound > 1) {
      const stitchedPrior: string[] = [];
      for (let i = 1; i < stitchUpperBound; i += 1) {
        const draftText =
          sceneDrafts[i] || chapter.scenes_json.find((s) => s.scene_no === i)?.text || '';
        const cleaned = draftText.trim();
        if (cleaned && cleaned !== '__MERGED_PREV_SCENE__') {
          stitchedPrior.push(`[Cảnh ${i} đã viết]\n${cleaned}`);
        }
      }
      if (stitchedPrior.length > 0) {
        l3.push('\n--- SEAMLESS STITCH · CÁC CẢNH ĐÃ VIẾT TRONG CHƯƠNG NÀY ---', ...stitchedPrior);
      } else if (chapter.human_final_draft) {
        l3.push(`\n--- CẢNH ĐÃ VIẾT TRONG CHƯƠNG NÀY ---\n${chapter.human_final_draft}`);
      }
    }

    // =======================================================================
    // 2. VARIABLE PER-SCENE / PER-TARGET TAIL (kept at the end for Append-Only)
    // =======================================================================
    l3.push(`\n=== MỤC TIÊU HIỆN TẠI · POV: ${povCode} · ${targetModeLabel} ===`);

    l3.push('\n--- SURGICAL SCENE CODEX (TẦNG A · FOG-OF-WAR FILTERED) ---');
    for (const blk of fogOfWarReport.entityBlocks) {
      const codeUpper = blk.entityCode.trim().toUpperCase();
      const traceItem = traceByCode.get(codeUpper);
      const isCompactLinked = traceItem?.reason === 'linked' && codeUpper !== povUpper;

      if (isCompactLinked) {
        const entry = hotCodex.find((c) => c.code.trim().toUpperCase() === codeUpper);
        const linkedFromLabel = traceItem?.linkedFrom || '—';
        l3.push(
          `[${blk.entityCode}] ${blk.entityName} (Liên kết 1-hop ← ${linkedFromLabel}) | Tóm tắt: ${entry?.one_line_index || '—'} | Hiện tại: ${blk.currentState || '—'}`,
        );
      } else {
        l3.push(
          `[${blk.entityCode}] ${blk.entityName}`,
          `  Public: ${blk.publicLayer || '—'}`,
          ...(blk.voiceSpeech ? [`  Khẩu khí: ${blk.voiceSpeech}`] : []),
          `  Hiện tại: ${blk.currentState || '—'}`,
          ...(blk.secretIncluded && blk.secretLayerText ? [`  Bí mật: ${blk.secretLayerText}`] : []),
        );
      }
    }

    // Surgical Scene Relationship Slice: ONLY inject relationship rows matching present characters
    if (relationshipLines.length > 0 && fogOfWarReport.entityBlocks.length > 0) {
      const presentNameTokens = Array.from(
        new Set(
          fogOfWarReport.entityBlocks.flatMap((blk) => {
            const entry = hotCodex.find((c) => c.code === blk.entityCode);
            const names = [blk.entityName, ...(entry?.aliases ?? [])];
            return names
              .map((n) => n.trim().toLowerCase())
              .filter((n) => n.length >= 2);
          }),
        ),
      );
      const sceneRelLines = relationshipLines.filter((line) => {
        const pairPart = line.split(/[[:]/)[0] || line;
        return presentNameTokens.some((tok) =>
          matchTermWithBoundaries(pairPart, tok, { caseSensitive: false }),
        );
      });
      if (sceneRelLines.length > 0) {
        l3.push(
          '\n--- QUAN HỆ LIÊN QUAN TRONG CẢNH (Cặp không có tên mặc định CHƯA TỪNG GẶP) ---',
          ...sceneRelLines,
        );
      }
    }

    const neoLuat = step3MatchedLaws;
    const chapterLaws = (outlineSpec?.chapter_laws ?? []).filter((x) => x && x.trim().length > 0);
    if (neoLuat.length > 0 || chapterLaws.length > 0) {
      l3.push(
        '\n--- NEO LUẬT CHƯƠNG (TẦNG A · LUẬT NGẦM, KHÔNG TỰ Ý KỂ LẠI NẾU TẦNG B KHÔNG KÍCH HOẠT) ---',
        ...neoLuat.map((l) => `- [${l.code}] ${l.name}: ${l.public_layer} ${l.current_state}`),
        ...chapterLaws.map((law) => `- ${law.trim()}`),
      );
    }

    const combinedGuardrails = Array.from(
      new Set([
        ...fogOfWarReport.raoChanLines,
        ...(outlineSpec?.guardrails ?? []).filter((g) => g && g.trim().length > 0),
      ]),
    );
    if (combinedGuardrails.length > 0) {
      l3.push('\n--- RÀO CHẮN CHƯƠNG (POV FOG-OF-WAR & GUARDRAILS) ---', ...combinedGuardrails);
    }

    const vocabHints = (outlineSpec?.vocab_hints ?? []).filter((v) => v && v.trim().length > 0);
    if (vocabHints.length > 0) {
      l3.push(
        `\n--- TỪ VỰNG CHUẨN CHƯƠNG (dùng tự nhiên khi hợp ngữ cảnh) ---\n${vocabHints.join(', ')}`,
      );
    }

    if (isSceneGroupMode && targetOutlineScenes.length > 1) {
      l3.push(
        `\n--- CURRENT SCENE GROUP (CẢNH ${targetOutlineScenes.map((s) => s.scene_no).join(' + ')}) ---`,
        ...targetOutlineScenes.flatMap((sc, idx) => [
          `${idx > 0 && sc.scene_break === true ? '[CHÈN DẤU *** TRƯỚC CẢNH NÀY]\n' : ''}Cảnh ${sc.scene_no} (${sc.tone_key} · ${sc.pov_code}):`,
          ...(sc.beats ?? []).map((b) => `  - [${b.speed}] ${b.text}`),
          `  Hook cuối cảnh ${sc.scene_no}: ${sc.scene_end_hook ?? ''}`,
        ]),
      );
    } else if (mode === 'scene_by_scene' && activeOutlineScene) {
      l3.push(
        `\n--- CURRENT SCENE CARD (CẢNH ${activeOutlineScene.scene_no}) ---`,
        ...(activeOutlineScene.beats ?? []).map((b) => `- [${b.speed}] ${b.text}`),
        `Hook cuối cảnh: ${activeOutlineScene.scene_end_hook ?? ''}`,
      );
    } else if (mode === 'scene_by_scene' && fallbackSceneCard) {
      l3.push(
        `\n--- CURRENT SCENE CARD (CẢNH ${fallbackSceneCard.scene_no}: ${fallbackSceneCard.title}) ---`,
        `Nhịp cảnh: ${fallbackSceneCard.beat}`,
        `Thực thể có mặt: ${(fallbackSceneCard.codex_codes ?? []).join(', ')}`,
      );
    } else if (outlineSpec?.scenes?.length) {
      l3.push(
        '\n--- ALL SCENE CARDS (FULL CHAPTER) ---',
        ...outlineSpec.scenes.map(
          (sc) =>
            `Cảnh ${sc.scene_no} (${sc.tone_key} · ${sc.pov_code}):\n${(sc.beats ?? [])
              .map((b) => `  - [${b.speed}] ${b.text}`)
              .join('\n')}\n  Hook: ${sc.scene_end_hook ?? ''}`,
        ),
      );
    } else if (chapter.outline_json?.scene_cards?.length) {
      l3.push(
        '\n--- SCENE CARDS (FULL CHAPTER) ---',
        ...chapter.outline_json.scene_cards.map(
          (sc) => `Cảnh ${sc.scene_no} (${sc.title}): ${sc.beat} [${(sc.codex_codes ?? []).join(', ')}]`,
        ),
      );
    }

    layer3SurgicalDynamicPayload = l3.join('\n');
  }

  // =========================================================================
  // GROUP C: Style, Author GU & Trim Audit (Step 5 — Mode B)
  // Uses strictly 00a. as Layer 1; shares RPG + draft with Step 4 & Step 7!
  // Loads FULL active Tone docs (up to 2) in Layer 2 so AI can compare [GU].
  // =========================================================================
  else if (groupInfo.group === 'C') {
    layer1FrozenCachePrefix = frozen00aPrefix;
    sharedContextPrefix = buildAuditLockinSharedPrefix();

    const uniqueTones = Array.from(
      new Set<ToneKey>([
        activeTone,
        ...(outlineSpec?.scenes ?? []).map((s) => s.tone_key).filter(Boolean),
      ]),
    ).slice(0, 2);
    const fullToneBlocks = uniqueTones
      .map((t) => {
        const docText = getDocText(ruleDocs, t);
        return docText ? `[MÔ-ĐUN TÔNG ĐỐI CHIẾU GU · ${t.toUpperCase()}]\n${docText}` : '';
      })
      .filter(Boolean);
    layer2RoleOrTone = [getDocText(ruleDocs, 'skill_style'), ...fullToneBlocks]
      .filter(Boolean)
      .join('\n\n');

    const chapterText = chapterDraftForShared;
    const tier1 = runTier1Lint(chapterText, ruleDocs, activeTone, {
      enableSystemBracketLint,
    });
    const tier1Summary = [
      tier1.matches.length === 0
        ? 'Tier-1 Regex Linter: 0 lỗi 00d.'
        : `Tier-1 Regex Linter đã bắt ${tier1.matches.length} lỗi: ` +
          tier1.clicheCounts.map((c) => `${c.ruleCode} (${c.count}x)`).join(', '),
      tier1.sceneClicheAlerts.length > 0
        ? `Cảnh báo tần suất từ sáo (>2/cảnh): ${tier1.sceneClicheAlerts
            .map((a) => `Cảnh ${a.sceneNo} "${a.term}" (${a.count}x)`)
            .join(', ')}`
        : '',
      tier1.adjacentRepeatAlerts && tier1.adjacentRepeatAlerts.length > 0
        ? `Cảnh báo lặp sát 2 câu liền: ${tier1.adjacentRepeatAlerts
            .map((a) => `Cảnh ${a.sceneNo} "${a.term}"`)
            .join(', ')}`
        : '',
    ]
      .filter(Boolean)
      .join('\n');

    const semantic00d = buildSemanticOnly00dSubset(ruleDocs);
    layer3SurgicalDynamicPayload = [
      `=== CHƯƠNG ${chapter.chapter_num} · STEP 5 SOI VĂN 00d. PHẦN II + SOI GU [GU] + GỌN (${uniqueTones.map((t) => t.toUpperCase()).join('/')} · ${tier1.wordCount} từ) ===`,
      wordCountMode === 'custom_range'
        ? `Kiểm tra: [T2] lỗi ngữ nghĩa 00d. Phần II, [GU] lệch giọng/nhịp đối chiếu Văn mẫu Tông gốc, [GỌN] cắt bôi chữ (trần ${targetWordsRangeLabel}).`
        : `Kiểm tra: [T2] lỗi ngữ nghĩa 00d. Phần II, [GU] lệch giọng/nhịp đối chiếu Văn mẫu Tông gốc, [GỌN] cắt bôi chữ (hiện ${tier1.wordCount} từ, trần 1.900 chữ, mục tiêu 1.600–1.800 chữ).`,
      '--- OUTPUT CONTRACT (STRICT JSON StyleErrorCard[] — sạch lỗi trả []) ---',
      '[{"id":"#1","type":"T2|GU|GỌN","quote":"trích nguyên văn duy nhất vị trí","reason":"<=15 từ","action":"REPLACE|DELETE","replacement":"..."}]',
      ...(semantic00d ? [`\n${semantic00d}`] : []),
      `\n--- TIER-1 CODE LINTER SUMMARY ---\n${tier1Summary}`,
    ].join('\n');
  }

  // =========================================================================
  // GROUP D: Lock-In (Step 7 Delta Extraction — Filtered to chapter entities)
  // Uses strictly 00a. as Layer 1 and shares RPG + draft with Step 4 & Step 5!
  // =========================================================================
  else if (groupInfo.group === 'D') {
    layer1FrozenCachePrefix = frozen00aPrefix;
    sharedContextPrefix = buildAuditLockinSharedPrefix();
    layer2RoleOrTone = getDocText(ruleDocs, 'skill_lockin');

    const finalDraftText = chapterDraftForShared;
    const step7Scan = scanCodexContext({
      text: finalDraftText,
      codexEntries: hotCodex,
      baseSelectedCodes: [
        ...presentEntities,
        ...(outlineSpec?.scenes ?? []).flatMap((s) => s.codex_codes ?? []),
      ],
      pinnedCodes: pinnedCodexCodes,
      excludedCodes: excludedCodexCodes,
      includeLaws: true,
    });
    scannerTrace = step7Scan.trace;
    const draftUpper = finalDraftText.toUpperCase();
    const touchedSet = new Set([
      ...step7Scan.matchedEntities.map((c) => c.code),
      ...step7Scan.matchedLaws.map((c) => c.code),
    ]);

    const touchedCodex = step7Scan.matchedEntities.filter(
      (c) => c.category !== 'foreshadowing' && !/^F-\d+/i.test(c.code),
    );
    const touchedForeshadowing = hotCodex.filter(
      (c) =>
        (c.category === 'foreshadowing' || /^F-\d+/i.test(c.code)) &&
        (touchedSet.has(c.code) || draftUpper.includes(c.code.toUpperCase())),
    );
    const touchedKm = knowledgeMatrix.filter(
      (k) =>
        draftUpper.includes(k.secret_code.toUpperCase()) ||
        touchedSet.has(k.secret_code) ||
        k.known_by.some((kb) => touchedSet.has(kb.entity_code)) ||
        k.unknown_to.some((u) => touchedSet.has(u)),
    );

    const activeClusterIds = (() => {
      const table = activeArc?.parsed_sections.beat_cluster_table ?? [];
      if (table.length > 0) {
        const matched = table.filter((r) =>
          clusterMatchesChapterNum(r.cluster_id, chapter.chapter_num),
        );
        const list = matched.length > 0 ? matched : table.slice(0, 3);
        return list.map((r) => `- ${r.cluster_id}${r.status ? ` ${r.status}` : ''}`);
      }
      return (activeArc?.parsed_sections.sec3_beat_clusters ?? [])
        .slice(0, 3)
        .map((line) => `- ${line.slice(0, 90)}`);
    })();

    const l3: string[] = [
      `=== CHƯƠNG ${chapter.chapter_num}: ${chapter.title} · STEP 7 LOCK-IN DELTA EXTRACT ===`,
      `\n--- THẺ CODEX XUẤT HIỆN (${touchedCodex.length}) ---`,
      ...touchedCodex.map((c) => `[${c.code}] ${c.name}: ${c.current_state}`),
    ];

    if (activeClusterIds.length > 0) {
      l3.push(`\n--- CỤM NHỊP 03. LIÊN QUAN ---`, ...activeClusterIds);
    }
    if (touchedForeshadowing.length > 0) {
      l3.push(
        `\n--- PHỤC BÚT F-xxx LIÊN QUAN (${touchedForeshadowing.length}) ---`,
        ...touchedForeshadowing.map((f) => `- [${f.code}] ${f.current_state || f.one_line_index}`),
      );
    }
    if (touchedKm.length > 0) {
      l3.push(
        `\n--- MA TRẬN TRI THỨC LIÊN QUAN (${touchedKm.length}) ---`,
        ...touchedKm.map(
          (k) =>
            `- [${k.secret_code}] ${k.fact_summary} (Chưa biết: ${k.unknown_to.join(', ') || '—'})`,
        ),
      );
    }

    const closedSetEntries = codexEntries
      .filter(
        (c) =>
          (c.status === 'active' || c.status === 'dormant') &&
          c.category !== 'relationship' &&
          c.code.trim().toUpperCase() !== 'REL_MATRIX',
      )
      .slice(0, 60)
      .map((c) => `${c.code}: ${c.name}`);

    if (closedSetEntries.length > 0) {
      l3.push(
        '\n--- DANH SÁCH MÃ HỢP LỆ (CLOSED-SET — BẮT BUỘC DÙNG ĐÚNG MÃ, CHỈ TẠO MỚI KHI CHƯA CÓ) ---',
        closedSetEntries.join(' | '),
      );
    }

    l3.push(
      '\n--- OUTPUT CONTRACT (JSON 1 DÒNG LockinDelta — CHỈ trả trường có biến động, bỏ mảng rỗng, bridge_excerpt code tự cắt) ---',
      'Chỉ ghi biến động thật sự xảy ra trong bản thảo và trích đúng nguyên văn 1 vế từ bản thảo vào "evidence_quote" làm bằng chứng. Chỉ điền inworld_date, new_year_age_bump:true, realm, lilith_tier, age_delta khi thật sự xảy ra trong bản thảo.',
      '{"summary_short":"...","no_repeat_checklist":"...","bridge_excerpt":"","inworld_date":"","new_year_age_bump":false,"rpg_delta":{"age_delta":0,"realm":"","lilith_tier":null,"stat_changes":{},"skill_updates":[],"techniques_add":[],"traits_add":[],"currency_delta":{},"inventory_add":[],"inventory_remove":[],"evidence_quotes":[]},"codex_updates":[{"code":"CHAR_MC","action":"update","current_state":"...","evidence_quote":"trích nguyên văn 1 vế từ bản thảo"}],"knowledge_updates":[{"secret_code":"SEC_X","learned_by_entity":"CHAR_MC","since_chapter":1,"note":"...","evidence_quote":"trích nguyên văn 1 vế từ bản thảo"}],"foreshadowing_updates":[{"code":"F-001","status":"progressed","note":"...","evidence_quote":"trích nguyên văn 1 vế từ bản thảo"}],"arc_03_marks":[],"milestone_alerts":[]}',
    );

    layer3SurgicalDynamicPayload = l3.join('\n');
  } else {
    layer1FrozenCachePrefix = '';
    sharedContextPrefix = '';
    layer2RoleOrTone = '';
    layer3SurgicalDynamicPayload =
      'Step 6 chạy hoàn toàn bằng bộ vá code thuần (00d + C1 Hard Fixes & C2/C3/T2/GỌN Soft Fixes), 0 token AI.';
  }

  layer2RoleOrTone = applySkillTemplateVars(layer2RoleOrTone);

  const estimatedLayer1Tokens = estimateTokens(layer1FrozenCachePrefix);
  const estimatedLayer2Tokens = estimateTokens(layer2RoleOrTone);
  const estimatedLayer3Tokens = estimateTokens(layer3SurgicalDynamicPayload);
  const estimatedPrefixTokens = estimatedLayer1Tokens + estimatedLayer2Tokens;
  const prefixHash = layer1FrozenCachePrefix ? sha256Hex8(layer1FrozenCachePrefix) : '00000000';

  const fullPromptText = [
    layer1FrozenCachePrefix
      ? `<<< LAYER 1 · FROZEN CACHE PREFIX (${groupInfo.label} · #${prefixHash}) >>>\n${layer1FrozenCachePrefix}`
      : '',
    sharedContextPrefix
      ? `<<< SHARED CONTEXT PREFIX (CACHE) >>>\n${sharedContextPrefix}`
      : '',
    layer2RoleOrTone ? `<<< LAYER 2 · ROLE / TONE >>>\n${layer2RoleOrTone}` : '',
    layer3SurgicalDynamicPayload
      ? `<<< LAYER 3 · SURGICAL DYNAMIC PAYLOAD >>>\n${layer3SurgicalDynamicPayload}`
      : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  return {
    cacheGroup: groupInfo.group,
    cacheGroupLabel: groupInfo.label,
    layer1FrozenCachePrefix,
    sharedContextPrefix,
    layer2RoleOrTone,
    layer3SurgicalDynamicPayload,
    hardFirewallBlocked: groupInfo.firewall,
    fogOfWarReport,
    ...(scannerTrace ? { scannerTrace } : {}),
    prefixCacheKey: hashPrefix(groupInfo.group, layer1FrozenCachePrefix),
    prefixHash,
    estimatedLayer1Tokens,
    estimatedLayer2Tokens,
    estimatedLayer3Tokens,
    estimatedPrefixTokens,
    geminiExplicitCacheEligible: estimatedLayer1Tokens >= 2048,
    deepseekCacheBlocks: Math.floor(estimatedLayer1Tokens / 64),
    activeClusterId,
    availableClusters,
    fullPromptText,
  };
}
