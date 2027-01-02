import type { CodexCategory, CodexStatus } from '../types/database';
import { splitMarkdownByHeadings } from './ruleDocParser';

export interface ParsedCodex01Item {
  code: string;
  name: string;
  category?: CodexCategory;
  status?: CodexStatus;
  one_line_index?: string;
  public_layer?: string;
  secret_layer?: string;
  voice_speech?: string;
  current_state: string;
  aliases?: string[];
  metadata?: Record<string, unknown>;
}

export interface ParsedGuardrail01Item {
  secret_code: string;
  fact_summary: string;
  hard_guardrail: boolean;
  known_by?: string[];
  unknown_to?: string[];
}

export interface ParsedRelationshipRow {
  pair: string;
  level: string;
  boundary: string;
}

export interface ParsedRpgProfile01 {
  entity_code: string;
  chapter_num?: number;
  age?: number;
  realm?: string;
  stats?: { str: number; con: number; agi: number; spi: number };
  stat_caps?: { cap_bonus_pct: number; current_cap: number };
  lilith_tier?: number;
  skills?: Array<{ name: string; level: number; progress: number; max: boolean }>;
  techniques?: string[];
  traits?: string[];
  currency?: { gold: number; silver: number; copper: number; contribution: number };
  inventory?: Array<{ name: string; qty: string; location: string }>;
}

export interface ParsedHotProfile01 {
  items: ParsedCodex01Item[];
  guardrails: ParsedGuardrail01Item[];
  relationships: ParsedRelationshipRow[];
  rpgProfile: ParsedRpgProfile01 | null;
  noRepeatChecklist: string;
  bridgeExcerpt: string;
  latestChapterSummary: string;
  chapterSummaries: Array<{ chapterNum: number; summary: string }>;
}

const TITLE_PREFIX_WORDS = new Set([
  'hội', 'đội', 'tiểu', 'công', 'bá', 'tử', 'quản', 'thánh', 'trưởng', 'phó',
  'lão', 'ông', 'bà', 'cô', 'anh', 'chị', 'ngài', 'vương', 'đại', 'nhân',
]);

const FIELD_LABEL_RX =
  /^(?:định danh|ngoại hình|khẩu khí|xưng hô|tính cách|vũ khí|trang bị|cơ chế|ranh giới|trạng thái|kỹ năng|chuyên môn|năng lực|công pháp|vị trí|thể trạng|nền tĩnh|tri thức|mang theo|tại\s|tài sản|ai\s|đặc tính|sở trường|mốc hẹn|lưu ý|thiên phú|bản năng|trần an toàn|đạo cụ|kỹ năng cốt lõi|tiểu đội)/i;

const AWARENESS_MARKER_RX =
  /(?:chưa biết|cấm lộ|giấu\s+kín|giữ\s+kín|giấu\b|bí mật|chưa từng gặp|chưa rõ|biết tên\/mặt|đã biết\s+[^.;]+đứng sau|biết\s+[^.;]+là chủ)/i;

function unescapeGdocMd(text: string): string {
  return text
    .replace(/[\uE002\uE003\uFEFF]/g, '')
    .replace(/\\([[\]()\-_+~&>#.:!])/g, '$1');
}

function slugCode(prefix: string, rawName: string): string {
  const ascii = rawName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toUpperCase()
    .slice(0, 24);
  return `${prefix}_${ascii || 'ENTITY'}`;
}

function cleanMd(text: string): string {
  return unescapeGdocMd(text).replace(/[*`]/g, '').replace(/\s+/g, ' ').trim();
}

function normalizeDisplayName(raw: string): string {
  const cleaned = cleanMd(raw).replace(/[:—–-]+$/, '').trim();
  // Convert ALL-CAPS short names (e.g. "RYAN") to Title Case ("Ryan")
  if (cleaned.length >= 2 && cleaned === cleaned.toUpperCase() && /[A-ZÀ-Ỹ]/.test(cleaned)) {
    return cleaned
      .split(/\s+/)
      .map((w) => (w.length > 0 ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w))
      .join(' ');
  }
  return cleaned;
}

function buildCharacterNameAndAliases(rawTitle: string): {
  name: string;
  roleTag: string;
  aliases: string[];
} {
  const cleaned = cleanMd(rawTitle).replace(/[:—–-]+$/, '').trim();
  const parenMatch = cleaned.match(/^([^(]+?)\s*\(([^)]+)\)\s*$/);
  const baseName = normalizeDisplayName(parenMatch ? parenMatch[1] : cleaned);
  const roleTag = parenMatch ? parenMatch[2].trim() : '';

  const aliases = new Set<string>([baseName]);
  const words = baseName.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    const first = words[0];
    if (first.length >= 3 && !TITLE_PREFIX_WORDS.has(first.toLowerCase())) {
      aliases.add(first);
    }
  }
  return { name: baseName, roleTag, aliases: Array.from(aliases) };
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
 * Splits a combined "Ranh giới nhận thức & Trạng thái" text cleanly into awareness/secrets
 * vs. present-tense current_state so Fog-of-War never hides a character's live state.
 */
function splitCombinedAwarenessAndState(text: string): {
  awareness: string[];
  state: string[];
} {
  const awareness: string[] = [];
  const state: string[] = [];

  // Split by sentence end (ignoring decimals / abbreviations like Ch.139, 00a., 00b., vd.)
  const sentences = text
    .split(/(?<!\b(?:Ch|ch|vd|Vd|00a|00b|00c|00d|01|02|03|04))\.\s+(?=[A-ZĐÀ-Ỹ\[])/)
    .map((s) => s.trim())
    .filter(Boolean);

  for (const sentence of sentences) {
    const subClauses = sentence
      .split(/;\s+/)
      .map((c) => c.trim())
      .filter(Boolean);

    const sentAwareness: string[] = [];
    const sentState: string[] = [];
    for (const clause of subClauses) {
      if (AWARENESS_MARKER_RX.test(clause)) {
        sentAwareness.push(clause);
      } else {
        sentState.push(clause);
      }
    }

    if (sentAwareness.length > 0) {
      const joined = sentAwareness.join('; ');
      awareness.push(joined.endsWith('.') ? joined : `${joined}.`);
    }
    if (sentState.length > 0) {
      const joined = sentState.join('; ');
      state.push(joined.endsWith('.') ? joined : `${joined}.`);
    }
  }

  return { awareness, state };
}

/**
 * Splits a combined "Khẩu khí & Ranh giới" line (common in Dormant Tier) into
 * voice/speech habits vs. awareness/secret boundaries.
 */
function splitCombinedVoiceAndAwareness(text: string): {
  voice: string[];
  awareness: string[];
} {
  const voice: string[] = [];
  const awareness: string[] = [];
  const clauses = text
    .split(/;\s+/)
    .map((c) => c.trim())
    .filter(Boolean);

  for (const clause of clauses) {
    if (AWARENESS_MARKER_RX.test(clause)) {
      awareness.push(clause);
    } else {
      voice.push(clause);
    }
  }
  return { voice, awareness };
}

function parseFieldBlock(body: string, roleTag = ''): {
  publicLayer: string;
  voiceSpeech: string;
  secretLayer: string;
  currentState: string;
  oneLine: string;
} {
  const publicParts: string[] = [];
  const voiceParts: string[] = [];
  const secretParts: string[] = [];
  const stateParts: string[] = [];

  type FieldBucket = 'public' | 'voice' | 'secret' | 'state';
  let activeBucket: FieldBucket = 'public';
  let activeFieldIndent = -1;

  const lines = body.split(/\r?\n/);

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    // Skip italic meta-instructions like "(Nguyên tắc đọc: ...)"
    if (/^\([^)]*(?:chống bịa sai|nguyên tắc đọc|chi tiết xem|lộ trình)[^)]*\)$/i.test(cleanMd(trimmed))) {
      continue;
    }

    const indent = getIndentWidth(rawLine);
    const isSubSymbol = /^[○■▪▫◦]/.test(trimmed);
    const cleaned = cleanMd(trimmed.replace(/^[-*•●○■▪▫◦\d.)\s]+/, '').trim());
    if (!cleaned) continue;

    // Detect explicit field label prefix ("Label: content")
    const labelMatch = cleaned.match(/^([^:]{2,56}):\s*(.*)$/);
    const rawLabel = labelMatch ? labelMatch[1].trim() : '';
    const fieldValue = labelMatch ? labelMatch[2].trim() : cleaned;
    const lowerLabel = rawLabel.toLowerCase();

    const isNestedContinuation =
      activeFieldIndent >= 0 &&
      (indent > activeFieldIndent || isSubSymbol) &&
      activeBucket === 'public' &&
      !(/^(?:ranh giới nhận thức|khẩu khí|trạng thái\s*&)/i.test(lowerLabel));

    if (!isNestedContinuation && labelMatch && FIELD_LABEL_RX.test(rawLabel)) {
      activeFieldIndent = indent;

      if (/ranh giới.*trạng thái|trạng thái.*ranh giới/.test(lowerLabel)) {
        const split = splitCombinedAwarenessAndState(fieldValue);
        secretParts.push(...split.awareness);
        stateParts.push(...split.state);
        activeBucket = split.state.length > 0 ? 'state' : 'secret';
        continue;
      }

      if (/khẩu khí.*ranh giới|tính cách.*ranh giới/.test(lowerLabel)) {
        const split = splitCombinedVoiceAndAwareness(fieldValue);
        voiceParts.push(...split.voice);
        secretParts.push(...split.awareness);
        activeBucket = 'voice';
        continue;
      }

      if (/^(?:khẩu khí|xưng hô|tính cách)/.test(lowerLabel)) {
        activeBucket = 'voice';
        if (fieldValue) voiceParts.push(fieldValue);
        continue;
      }

      if (/^(?:ranh giới nhận thức|bí mật|chưa biết|cấm lộ)/.test(lowerLabel)) {
        activeBucket = 'secret';
        if (fieldValue) secretParts.push(fieldValue);
        continue;
      }

      if (/^(?:trạng thái|vị trí|thể trạng|mốc hẹn|mục tiêu)/.test(lowerLabel)) {
        activeBucket = 'state';
        if (fieldValue) stateParts.push(fieldValue);
        continue;
      }

      // Public / profile / equipment / skills / mechanics field
      activeBucket = 'public';
      publicParts.push(fieldValue ? `${rawLabel}: ${fieldValue}` : `${rawLabel}:`);
      continue;
    }

    // Continuation or nested sub-bullet line
    if (activeBucket === 'voice') {
      voiceParts.push(cleaned);
    } else if (activeBucket === 'secret') {
      secretParts.push(cleaned);
    } else if (activeBucket === 'state') {
      stateParts.push(cleaned);
    } else {
      publicParts.push(isNestedContinuation ? `  - ${cleaned}` : cleaned);
    }
  }

  const publicLayer = publicParts.join('\n').trim();
  const voiceSpeech = voiceParts.join(' · ').trim();
  const secretLayer = secretParts.join(' · ').trim();
  const currentState = stateParts.join(' ').trim() || publicParts[0] || '';

  const indexSeed = roleTag
    ? `${roleTag} — ${currentState || publicLayer}`
    : (currentState || publicLayer);
  const oneLine = indexSeed.replace(/\s+/g, ' ').trim().slice(0, 120);

  return { publicLayer, voiceSpeech, secretLayer, currentState, oneLine };
}

/**
 * Splits a Mục III group section (e.g. "1. Dàn nữ chính đang đồng hành" or "4. Tầng Tạm Khuất Tuyến")
 * into per-character blocks when characters are formatted as top-level bold bullets:
 *   - **Julia (Chính cung):**
 *     - **Định danh & Ngoại hình:** ...
 */
function extractBulletCharacterBlocks(body: string): Array<{
  rawTitle: string;
  blockBody: string;
}> {
  const lines = body.split(/\r?\n/);
  const candidateLines: Array<{
    idx: number;
    indent: number;
    isTopSymbol: boolean;
    rawTitle: string;
    inlineRest: string;
  }> = [];

  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i];
    const trimmed = raw.trim();
    if (!trimmed) continue;

    // Match top-level bullet with bold character name:
    //   - **Julia (Chính cung):**
    //   * **Mia:** inline text...
    //   ● **Alia Evernight:**
    // Also supports plain-text PDF/Doc paste with `● Name:` when no markdown ** exists
    const mdBold = trimmed.match(
      /^([-*•●])\s*\*\*([^*]{2,60})\*\*\s*(?:[:—–-])?\s*(.*)$/,
    );
    const plainBullet = !mdBold
      ? trimmed.match(/^(●)\s*([^:\n]{2,50}):\s*(.*)$/)
      : null;

    // Also support plain-text `* Tên:` or `- Tên:` (no `**`) when next non-empty line is indented deeper and contains a FIELD_LABEL_RX
    let plainAsciiHeader: RegExpMatchArray | null = null;
    if (!mdBold && !plainBullet) {
      const mAscii = trimmed.match(/^([-*•])\s*([^:\n*"“”]{2,55}):\s*(.*)$/);
      if (mAscii) {
        const curIndent = getIndentWidth(raw);
        for (let k = i + 1; k < lines.length; k += 1) {
          const nextRaw = lines[k];
          const nextTrimmed = nextRaw.trim();
          if (!nextTrimmed) continue;
          const nextIndent = getIndentWidth(nextRaw);
          if (nextIndent > curIndent) {
            const nextCleaned = cleanMd(nextTrimmed.replace(/^[-*•●○■▪▫◦\d.)\s]+/, '').trim());
            if (FIELD_LABEL_RX.test(nextCleaned)) {
              plainAsciiHeader = mAscii;
            }
          }
          break;
        }
      }
    }

    const m = mdBold || plainBullet || plainAsciiHeader;
    if (!m) continue;

    const symbol = m[1];
    const title = cleanMd(m[2]).replace(/[:—–-]+$/, '').trim();
    const inlineRest = (m[3] || '').trim();
    if (!title || title.length < 2 || title.length > 55) continue;
    if (FIELD_LABEL_RX.test(title)) continue;

    candidateLines.push({
      idx: i,
      indent: getIndentWidth(raw),
      isTopSymbol: symbol === '●',
      rawTitle: title,
      inlineRest,
    });
  }

  if (candidateLines.length === 0) return [];

  // Only treat bullets at the shallowest indent (even when using `●` symbol) as character headers
  const hasTopSymbols = candidateLines.some((c) => c.isTopSymbol);
  const minIndent = Math.min(...candidateLines.map((c) => c.indent));
  const headers = candidateLines.filter((c) =>
    hasTopSymbols ? c.isTopSymbol && c.indent <= minIndent + 1 : c.indent <= minIndent + 1,
  );

  if (headers.length === 0) return [];

  const blocks: Array<{ rawTitle: string; blockBody: string }> = [];
  for (let h = 0; h < headers.length; h += 1) {
    const cur = headers[h];
    const endIdx = h + 1 < headers.length ? headers[h + 1].idx : lines.length;
    const subLines: string[] = [];
    if (cur.inlineRest) {
      subLines.push(cur.inlineRest);
    }
    for (let j = cur.idx + 1; j < endIdx; j += 1) {
      subLines.push(lines[j]);
    }
    blocks.push({
      rawTitle: cur.rawTitle,
      blockBody: subLines.join('\n').trim(),
    });
  }

  return blocks;
}

function splitTopLevelItems(text: string): string[] {
  const items: string[] = [];
  let buf = '';
  let depthParen = 0;
  let depthBracket = 0;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '(') depthParen += 1;
    else if (ch === ')') depthParen = Math.max(0, depthParen - 1);
    else if (ch === '[') depthBracket += 1;
    else if (ch === ']') depthBracket = Math.max(0, depthBracket - 1);

    if ((ch === ',' || ch === ';') && depthParen === 0 && depthBracket === 0) {
      const cleaned = cleanMd(buf);
      if (cleaned.length >= 2) items.push(cleaned);
      buf = '';
    } else {
      buf += ch;
    }
  }
  const tail = cleanMd(buf).replace(/\.$/, '').trim();
  if (tail.length >= 2) items.push(tail);
  return items;
}

function parseInventoryChunk(raw: string, location: string): Array<{ name: string; qty: string; location: string }> {
  const out: Array<{ name: string; qty: string; location: string }> = [];
  const entries = splitTopLevelItems(raw);
  for (const item of entries) {
    // Skip pure currency / status clauses
    if (/^(?:sạch nợ|đã trừ|chưa chốt|~?\d+\s*kim)/i.test(item)) continue;

    // Unpack container items like "Vòng Tay Không Gian (chứa: ...)" or "Vòng Tay Không Gian (vòng bạc, 1 m³: item1, item2...)"
    const ringMatch = item.match(/^((?:Vòng\s*Tay|Nhẫn)\s*Không\s*Gian)\s*\((.+)\)\s*$/i);
    if (ringMatch) {
      out.push({ name: ringMatch[1].trim(), qty: '1', location });
      let innerRaw = ringMatch[2].trim();
      const colonIdx = innerRaw.indexOf(':');
      if (colonIdx > 0 && colonIdx <= 65) {
        innerRaw = innerRaw.slice(colonIdx + 1).trim();
      } else {
        innerRaw = innerRaw.replace(/^(?:bên trong|chứa|gồm|có)\s*:\s*/i, '').trim();
      }
      if (innerRaw) {
        out.push(...parseInventoryChunk(innerRaw, 'spatial_ring'));
      }
      continue;
    }

    // Unpack "hộp gỗ đựng 3 lọ X" / "hộp đá xám chứa Y" lightly or keep clean quantity
    const boxMatch = item.match(/^(?:hộp\s+[^,]+?\s+(?:đựng|chứa))\s+(.+)/i);
    const strippedVerb = (boxMatch ? boxMatch[1] : item)
      .replace(/^(?:giữ\s+sát\s+người|đeo\s+sát\s+người|mang\s+sát\s+người)\s+/i, '')
      .trim();
    const targetItem = strippedVerb;

    // Extract quantity hints like "(còn 2/3 lần)", "3 lọ", "1 Ma Tinh"
    const fracMatch = targetItem.match(/(\d+\s*\/\s*\d+)/);
    const countMatch = targetItem.match(/^(\d+)\s+(?:lọ|bình|viên|cuộn|thanh|bộ|ống|cái|tập)\s+(.+)/i);
    if (countMatch) {
      out.push({
        name: countMatch[2].replace(/\s*\([^)]{30,}\)/g, '').replace(/\s*\[[^\]]{25,}\]/g, '').trim().slice(0, 80),
        qty: countMatch[1],
        location,
      });
    } else if (/\s+và\s+/i.test(targetItem) && fracMatch && targetItem.length > 32) {
      // Split compound lines like "Thần Hi dây chuyền (2/3) và Truyền Âm Ngọc Bội ĐÃ NỨT"
      const parts = targetItem.split(/\s+và\s+/i).map((p) => p.trim()).filter(Boolean);
      for (const part of parts) {
        const partFrac = part.match(/(\d+\s*\/\s*\d+)/);
        out.push({
          name: part.replace(/\s*\([^)]{35,}\)/g, '').replace(/\s*\[[^\]]{25,}\]/g, '').trim().slice(0, 90),
          qty: partFrac ? partFrac[1].replace(/\s+/g, '') : '1',
          location,
        });
      }
    } else {
      const shortName = targetItem
        .replace(/\s*\([^)]{35,}\)/g, '')
        .replace(/\s*\[[^\]]{25,}\]/g, '')
        .trim()
        .slice(0, 90);
      out.push({
        name: shortName || targetItem.slice(0, 90),
        qty: fracMatch ? fracMatch[1].replace(/\s+/g, '') : '1',
        location,
      });
    }
  }
  return out;
}

function parseRpgFromMcSections(
  mcCode: string,
  chapterNum: number | undefined,
  combinedBody: string,
): ParsedRpgProfile01 | null {
  const plain = unescapeGdocMd(combinedBody).replace(/\*\*/g, '');
  const ageMatch = plain.match(/Tuổi\s*:\s*(\d+)/i);
  const realmMatch = plain.match(/Chức\s*Nghiệp\s*:\s*([^\n]+)/i);
  const strMatch = plain.match(/Lực\s*Lượng\s*:\s*(\d+)/i);
  const conMatch = plain.match(/Thể\s*Chất\s*:\s*(\d+)/i);
  const agiMatch = plain.match(/Nhanh\s*Nhẹn\s*:\s*(\d+)/i);
  const spiMatch = plain.match(/Tinh\s*Thần\s*:\s*(\d+)/i);

  const hasInventoryLine = /(?:Mang\s+theo|Vòng\s+Tay\s+Không\s+Gian|Nhẫn\s+Không\s+Gian|Tại\s+(?:tiểu viện|ký túc|nhà|căn cứ|phòng))\s*[:(]/i.test(plain);
  const hasAssetLine = /(?:^|\n)\s*(?:[-*•●]\s*)?Tài\s*sản(?:\s+hiện\s+hành)?\s*:/i.test(plain);
  const hasCoreRpg = Boolean(ageMatch || realmMatch || strMatch || conMatch || agiMatch || spiMatch || hasInventoryLine || hasAssetLine);
  if (!hasCoreRpg) return null;

  const profile: ParsedRpgProfile01 = {
    entity_code: mcCode,
    chapter_num: chapterNum,
  };

  if (ageMatch) profile.age = Number(ageMatch[1]);
  if (realmMatch) profile.realm = cleanMd(realmMatch[1]);

  if (strMatch || conMatch || agiMatch || spiMatch) {
    profile.stats = {
      str: strMatch ? Number(strMatch[1]) : 10,
      con: conMatch ? Number(conMatch[1]) : 10,
      agi: agiMatch ? Number(agiMatch[1]) : 10,
      spi: spiMatch ? Number(spiMatch[1]) : 10,
    };
  }

  const capBonusMatch = plain.match(/\+(\d+)%\s*trần/i);
  const capValMatch = plain.match(/trần\s*(?:hiện tại\s*)?(\d{2,3})/i);
  if (capBonusMatch || capValMatch) {
    const bonus = capBonusMatch ? Number(capBonusMatch[1]) : 0;
    const cap = capValMatch ? Number(capValMatch[1]) : Math.round(40 * (1 + bonus / 100));
    profile.stat_caps = { cap_bonus_pct: bonus, current_cap: cap };
  }

  const lilithMatch = plain.match(
    /(?:AI\s*Lilith|Mốc tiến hóa|Giai đoạn tiến hóa)[^.\n]*?(?:Mốc|Giai\s*đoạn)\s*(\d)/i,
  );
  if (lilithMatch) {
    profile.lilith_tier = Math.max(0, Math.min(6, Number(lilithMatch[1])));
  }

  const traits: string[] = [];
  const dacTinh = plain.match(/Đặc\s*Tính\s*:\s*([^\n]+)/i);
  if (dacTinh) {
    traits.push(...splitTopLevelItems(dacTinh[1]));
  }
  const soTruong = plain.match(/Sở\s*Trường\s*:\s*([^\n]+)/i);
  if (soTruong) {
    traits.push(...splitTopLevelItems(soTruong[1]));
  }
  if (traits.length > 0) profile.traits = Array.from(new Set(traits));

  const congPhap = plain.match(/Công\s*Pháp\s*:\s*([^\n]+)/i);
  if (congPhap) {
    const techs = splitTopLevelItems(congPhap[1]);
    if (techs.length > 0) profile.techniques = techs;
  }

  // Skills: "• Cơ Sở Cung Thuật cấp 4 (35/100)" or "* Cơ Sở Cung Thuật cấp 4 (35/100)"
  const skills: Array<{ name: string; level: number; progress: number; max: boolean }> = [];
  const skillSeen = new Set<string>();
  for (const rawLine of plain.split(/\r?\n/)) {
    const line = rawLine.trim();
    const sm = line.match(
      /^[-*•●]\s*([^:(\n]{2,55}?)\s+(?:cấp|C)\s*(\d+)\s*(?:\(\s*(\d+)\s*\/\s*100\s*\))?/i,
    );
    if (sm) {
      const name = cleanMd(sm[1]).trim();
      const key = name.toLowerCase();
      if (!skillSeen.has(key)) {
        skillSeen.add(key);
        const level = Number(sm[2]);
        const progress = sm[3] ? Number(sm[3]) : 0;
        skills.push({ name, level, progress, max: level >= 5 });
      }
    }
  }
  if (skills.length > 0) profile.skills = skills;

  // Currency: prefer dedicated "Tài sản hiện hành:" / "Tài sản:" line so order totals (e.g. Solkar 1.050 kim) don't shadow cash
  const assetLineMatch = plain.match(
    /(?:^|\n)\s*(?:[-*•●]\s*)?Tài\s*sản(?:\s+hiện\s+hành)?\s*:\s*([^\n]+)/i,
  );
  const assetLine = assetLineMatch ? assetLineMatch[1] : '';
  const parseCurrencyNumber = (raw?: string): number => {
    if (!raw) return 0;
    const digits = raw.replace(/[.,]/g, '');
    const n = Number(digits);
    return Number.isFinite(n) ? n : 0;
  };
  const numTok = '(\\d{1,3}(?:[.,]\\d{3})+|\\d+)';
  const goldCashRx = new RegExp(
    `~?${numTok}(?:\\s*[–\\-~]\\s*(?:\\d{1,3}(?:[.,]\\d{3})+|\\d+))?\\+?\\s*kim(?:\\s*tệ)?\\s*tiền\\s*mặt`,
    'i',
  );
  const goldFullRx = new RegExp(
    `~?${numTok}(?:\\s*[–\\-~]\\s*(?:\\d{1,3}(?:[.,]\\d{3})+|\\d+))?\\+?\\s*kim(?:\\s*tệ)?(?:\\s*${numTok}\\s*ngân(?:\\s*tệ)?)?(?:\\s*${numTok}\\s*đồng(?:\\s*tệ)?)?`,
    'i',
  );
  const contribRx = new RegExp(`${numTok}\\s*Điểm\\s*Cống\\s*Hiến`, 'i');
  const goldSilverMatch = assetLine
    ? assetLine.match(goldCashRx) || assetLine.match(goldFullRx)
    : plain.match(goldFullRx);
  const contribMatch =
    (assetLine ? assetLine.match(contribRx) : null) || plain.match(contribRx);
  if (goldSilverMatch || contribMatch) {
    profile.currency = {
      gold: goldSilverMatch ? parseCurrencyNumber(goldSilverMatch[1]) : 0,
      silver: goldSilverMatch && goldSilverMatch[2] ? parseCurrencyNumber(goldSilverMatch[2]) : 0,
      copper: goldSilverMatch && goldSilverMatch[3] ? parseCurrencyNumber(goldSilverMatch[3]) : 0,
      contribution: contribMatch ? parseCurrencyNumber(contribMatch[1]) : 0,
    };
  }

  // Inventory: Mang theo / Vòng Tay Không Gian / Tại tiểu viện
  const inventory: Array<{ name: string; qty: string; location: string }> = [];
  for (const rawLine of plain.split(/\r?\n/)) {
    const line = cleanMd(rawLine).replace(/^[-*•●]\s*/, '');
    if (/^Mang theo\s*:/i.test(line)) {
      const body = line.replace(/^Mang theo\s*:\s*/i, '');
      inventory.push(...parseInventoryChunk(body, 'person'));
    } else if (/^Tại\s+(?:tiểu viện|ký túc|nhà|căn cứ|phòng)\s*:/i.test(line)) {
      const body = line.replace(/^Tại\s+[^:]+\s*:\s*/i, '');
      inventory.push(...parseInventoryChunk(body, 'dorm'));
    }
  }
  if (inventory.length > 0) {
    profile.inventory = inventory.slice(0, 30);
  }

  return profile;
}

function parseRelationshipsFromSection(body: string): ParsedRelationshipRow[] {
  const rows: ParsedRelationshipRow[] = [];
  const seen = new Set<string>();

  for (const rawLine of body.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || /^\|?\s*:?-{2,}/.test(line)) continue;

    // 1. Markdown table row: | Pair | Level | Boundary |
    if (line.startsWith('|') && line.includes('|')) {
      const cells = line
        .replace(/^\|/, '')
        .replace(/\|$/, '')
        .split('|')
        .map((c) => cleanMd(c));
      if (cells.length >= 2) {
        if (/^(?:cặp|nhân vật|đối tượng|stt)$/i.test(cells[0])) continue;
        const pair = cells[0];
        const level = cells[1] || '';
        const boundary = cells.slice(2).join(' · ').trim();
        if (pair && !seen.has(pair.toLowerCase())) {
          seen.add(pair.toLowerCase());
          rows.push({ pair, level, boundary });
        }
      }
      continue;
    }

    // 1b. TSV row fallback (copy-paste from Google Docs tables): Pair\tLevel\tBoundary
    if (line.includes('\t') && /(?:↔|<->)/.test(line)) {
      const cells = line.split('\t').map((c) => cleanMd(c));
      if (cells.length >= 2) {
        if (/^(?:cặp|nhân vật|đối tượng|stt)$/i.test(cells[0])) continue;
        const pair = cells[0];
        const level = cells[1] || '';
        const boundary = cells.slice(2).join(' · ').trim();
        if (pair && !seen.has(pair.toLowerCase())) {
          seen.add(pair.toLowerCase());
          rows.push({ pair, level, boundary });
        }
      }
      continue;
    }

    // 2. Bullet row fallback: - **A ↔ B** (Level): Boundary  OR  - A ↔ B: Level — Boundary
    const bm = unescapeGdocMd(line).match(
      /^[-*•●]\s*(?:\*\*)?([^:\n|]+?(?:↔|<->|—|–)[^:\n|]+?)(?:\*\*)?\s*(?:\(([^)]+)\))?\s*[:|]\s*(.+)$/,
    );
    if (bm) {
      const pair = cleanMd(bm[1]);
      const parenLevel = bm[2] ? cleanMd(bm[2]) : '';
      const rest = cleanMd(bm[3]);
      let level = parenLevel;
      let boundary = rest;
      if (!level) {
        const dashIdx = rest.search(/\s*[—–]\s*/);
        if (dashIdx > 0 && dashIdx < 50) {
          level = rest.slice(0, dashIdx).trim();
          boundary = rest.slice(dashIdx + 1).replace(/^[—–\s]+/, '').trim();
        }
      }
      if (pair && !seen.has(pair.toLowerCase())) {
        seen.add(pair.toLowerCase());
        rows.push({ pair, level, boundary });
      }
    }
  }

  return rows;
}

/**
 * Joins wrapped multi-line bullets (common in Google Docs exports / PDF copy-paste)
 * into logical single bullet entries.
 */
function collectLogicalBullets(body: string): string[] {
  const result: string[] = [];
  for (const rawLine of body.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    if (/^[-*•●]/.test(trimmed)) {
      result.push(trimmed);
    } else if (result.length > 0 && !trimmed.startsWith('#') && !trimmed.startsWith('|')) {
      result[result.length - 1] = `${result[result.length - 1]} ${trimmed}`;
    }
  }
  return result;
}

function extractForeshadowingName(cleanedText: string, code: string): {
  name: string;
  statusTag: string;
  body: string;
} {
  let text = cleanedText.trim();
  let statusTag = '';

  const tagMatch = text.match(
    /^\[((?:ĐANG XỬ LÝ|CHƯA TRẢ|ĐÃ TRẢ|ĐÃ ĐÓNG|HỦY[^\]]*|OPEN|ACTIVE|CLOSED))\]\s*[:—–-]?\s*/i,
  );
  if (tagMatch) {
    statusTag = tagMatch[1].toUpperCase();
    text = text.slice(tagMatch[0].length).trim();
  }

  // Derive a concise, human-readable title from the first clause before `;` / `(` / `.`
  const firstClause = text
    .split(/[;.]|\s+\(/)[0]
    .replace(/^[:—–-\s]+/, '')
    .trim();

  const name =
    firstClause.length >= 3
      ? firstClause.slice(0, 68)
      : `Phục bút ${code}`;

  return { name, statusTag, body: text };
}

/**
 * Parses both:
 * 1) Structured Mục I–VI "01. HỒ SƠ NÓNG" (MC + RPG stats/inventory, nested-bullet characters,
 *    Active Relationship Matrix, Dormant Tier, Locations, Foreshadowing F-xxx, Mục VI No-Repeat & Bridge)
 * 2) Legacy `### Character Name` headings & `CODE | Name | State` tables / `- CODE: State` bullets
 * Purely structural & data-driven — works for any story, characters, or era without hardcoded lore.
 */
export function parseHotProfile01Markdown(markdown: string): ParsedHotProfile01 {
  const normalizedMd = unescapeGdocMd(markdown || '');
  const items: ParsedCodex01Item[] = [];
  const guardrails: ParsedGuardrail01Item[] = [];
  const relationships: ParsedRelationshipRow[] = [];
  const chapterSummaries: Array<{ chapterNum: number; summary: string }> = [];
  const seen = new Map<string, string>();
  let rpgProfile: ParsedRpgProfile01 | null = null;
  let noRepeatChecklist = '';
  let bridgeExcerpt = '';
  let latestChapterSummary = '';

  const addItem = (item: ParsedCodex01Item) => {
    const baseCode = item.code.toUpperCase();
    const normName = item.name.trim().toLowerCase();
    const existingName = seen.get(baseCode);
    if (existingName !== undefined) {
      if (existingName === normName) return;
      let suffix = 2;
      let candidate = `${baseCode}_${suffix}`;
      while (seen.has(candidate)) {
        if (seen.get(candidate) === normName) return;
        suffix += 1;
        candidate = `${baseCode}_${suffix}`;
      }
      seen.set(candidate, normName);
      items.push({ ...item, code: candidate });
      return;
    }
    seen.set(baseCode, normName);
    items.push({ ...item, code: baseCode });
  };

  // Pass 1: Legacy explicit-code rows/bullets (CHAR_*, LOC_*, ITEM_*, LAW_*, FAC_*, F-xxx, Wx)
  for (const rawLine of normalizedMd.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || /^\|?\s*:?-{2,}/.test(line)) continue;

    if (line.startsWith('|') && line.includes('|')) {
      const cells = line
        .replace(/^\|/, '')
        .replace(/\|$/, '')
        .split('|')
        .map((c) => c.trim());
      if (cells.length >= 2 && /^(CHAR|LOC|ITEM|LAW|FAC|F-\d|W\d)/i.test(cells[0])) {
        const code = cells[0].toUpperCase();
        const category: CodexCategory = code.startsWith('F-')
          ? 'foreshadowing'
          : code.startsWith('LOC_')
            ? 'location'
            : code.startsWith('ITEM_')
              ? 'item'
              : code.startsWith('LAW_') || /^W\d/.test(code)
                ? 'mechanic_law'
                : code.startsWith('FAC_')
                  ? 'faction'
                  : 'character';
        addItem({
          code,
          name: cleanMd(cells[1] || code),
          category,
          status: 'active',
          current_state: cleanMd(cells.slice(2).join(' · ') || cells[1] || ''),
        });
      }
      continue;
    }

    const bullet = line.match(
      /^[-*•●]\s*(?:\*\*|\[)?((?:CHAR|LOC|ITEM|LAW|FAC)_[A-Z0-9_]+|F-\d+|W\d+)(?:\*\*|\])?\s*(?:(\[[^\]]+\])\s*)?(?:[—–:-]|·)\s*(.+)$/i,
    );
    if (bullet) {
      const code = bullet[1].toUpperCase();
      const inlineTag = bullet[2] || '';
      const rest = cleanMd(`${inlineTag} ${bullet[3]}`.trim());
      const category: CodexCategory = code.startsWith('F-')
        ? 'foreshadowing'
        : code.startsWith('LOC_')
          ? 'location'
          : code.startsWith('ITEM_')
            ? 'item'
            : code.startsWith('LAW_') || /^W\d/.test(code)
              ? 'mechanic_law'
              : code.startsWith('FAC_')
                ? 'faction'
                : 'character';

      if (category === 'foreshadowing') {
        const fs = extractForeshadowingName(rest, code);
        addItem({
          code,
          name: fs.name,
          category,
          status: /đã trả|đã đóng|hủy có chủ đích/i.test(`${fs.statusTag} ${fs.body}`)
            ? 'archived'
            : 'active',
          one_line_index: `${fs.statusTag ? `[${fs.statusTag}] ` : ''}${fs.body}`.slice(0, 115),
          public_layer: fs.body,
          current_state: fs.statusTag ? `[${fs.statusTag}] ${fs.body}` : fs.body,
          aliases: [code],
          metadata: fs.statusTag ? { foreshadowing_status: fs.statusTag } : undefined,
        });
      } else {
        const splitIdx = rest.search(/\s*[—–:]\s*/);
        addItem({
          code,
          name: splitIdx > 0 ? rest.slice(0, splitIdx).trim() : code,
          category,
          status: /đã trả|hủy có chủ đích/i.test(rest) ? 'archived' : 'active',
          current_state:
            splitIdx > 0 ? rest.slice(splitIdx + 1).replace(/^[—–:\s]+/, '').trim() : rest,
        });
      }
    }
  }

  // Pass 2: Structured Mục I–VI section parsing
  const sections = splitMarkdownByHeadings(normalizedMd);
  let activeRomanSection: 1 | 2 | 3 | 4 | 5 | 6 | 0 = 0;
  let inDormantTier = false;

  // Buffer Mục II (MC + sub-sections like Bảng Chỉ Số & Kỹ Năng + Trang Bị, Tài Sản)
  let mcHeading = '';
  let mcChapterNum: number | undefined;
  const mcBodyChunks: string[] = [];

  const flushMcSection = () => {
    if (mcBodyChunks.length === 0) return;
    const combinedBody = mcBodyChunks.join('\n\n').trim();
    mcBodyChunks.length = 0;

    // Derive MC name from heading ("II. TRẠNG THÁI HIỆN TẠI CỦA RYAN (Hết Chương 139)" OR "II. MC: Ryan")
    let mcName = '';
    const colonMatch = mcHeading.match(/(?:mc|nhân vật chính)\s*[:—–-]\s*([^(—–\n]+)/i);
    const cuaMatch = mcHeading.match(/\bcủa\s+([^(—–:\n]+)/i);
    if (colonMatch) {
      mcName = normalizeDisplayName(colonMatch[1]);
    } else if (cuaMatch) {
      mcName = normalizeDisplayName(cuaMatch[1]);
    } else {
      // Fallback: standalone name line immediately before "Tuổi: <N>"
      const lines = combinedBody.split(/\r?\n/).map((l) => cleanMd(l));
      const ageIdx = lines.findIndex((l) => /^Tuổi\s*:\s*\d+/i.test(l));
      if (ageIdx > 0 && lines[ageIdx - 1] && lines[ageIdx - 1].length <= 35 && !lines[ageIdx - 1].includes(':')) {
        mcName = normalizeDisplayName(lines[ageIdx - 1]);
      }
    }
    if (!mcName) mcName = 'Nhân vật chính';

    const mcCode = slugCode('CHAR', mcName);
    const parsed = parseFieldBlock(combinedBody);
    const { aliases } = buildCharacterNameAndAliases(mcName);

    if (parsed.publicLayer || parsed.currentState) {
      addItem({
        code: mcCode,
        name: mcName,
        category: 'character',
        status: 'active',
        one_line_index: parsed.oneLine,
        public_layer: parsed.publicLayer,
        voice_speech: parsed.voiceSpeech,
        secret_layer: parsed.secretLayer,
        current_state: parsed.currentState,
        aliases,
      });
    }

    const parsedRpg = parseRpgFromMcSections(mcCode, mcChapterNum, combinedBody);
    if (parsedRpg) {
      rpgProfile = parsedRpg;
    }
  };

  // Dynamically detect the heading level used by top-level Roman sections (I..VI).
  // Real Google Docs export `# I.`..`# VI.` as level 1 and `## 1. Dàn nữ chính` / `## Bảng Chỉ Số` as level 2!
  const romanCandidates = sections
    .filter((s) => /^(?:mục\s*)?(?:i|ii|iii|iv|v|vi)[.)\s:\-–—]/i.test(cleanMd(s.heading)))
    .map((s) => s.level);
  const romanLevel = romanCandidates.length > 0 ? Math.min(...romanCandidates) : 2;

  for (const sec of sections) {
    const h = cleanMd(sec.heading);
    const lowerH = h.toLowerCase();

    // Check top-level Roman sections (Mục I..VI) strictly at sec.level <= romanLevel
    const isTopLevel = sec.level <= romanLevel;
    const isSec1 =
      isTopLevel &&
      /^(?:mục\s*)?(?:i\b(?![ivx])|1\b(?![.\d]))|^(?:i\.\s*)?rào chắn|bí mật hiện hành/.test(lowerH) &&
      !/^(?:0?1\.?\s+hồ sơ nóng)/i.test(lowerH);
    const isSec2 =
      isTopLevel &&
      /^(?:mục\s*)?(?:ii\b(?!i)|2\b)|trạng thái hiện tại của|nhân vật chính|\bmc\b/.test(lowerH);
    const isSec3 =
      isTopLevel &&
      /^(?:mục\s*)?(?:iii\b|3\b)|nhân vật.*đang hoạt động|dàn nhân vật|hồ sơ nhân vật/.test(lowerH);
    const isSec4 =
      isTopLevel &&
      /^(?:mục\s*)?(?:iv\b|4\b)|bối cảnh|bản đồ hiện hành/.test(lowerH);
    const isSec5 =
      isTopLevel &&
      /^(?:mục\s*)?(?:v\b(?!i)|5\b)|sổ theo dõi phục bút|phục bút nóng|phục bút/.test(lowerH);
    const isSec6 =
      isTopLevel &&
      /^(?:mục\s*)?(?:vi\b|6\b)|cửa sổ trượt|đoạn nối|tóm tắt/.test(lowerH);

    if (activeRomanSection === 2 && (isSec1 || isSec3 || isSec4 || isSec5 || isSec6)) {
      flushMcSection();
    }

    if (isSec1) {
      activeRomanSection = 1;
      inDormantTier = false;
      for (const rawBullet of collectLogicalBullets(sec.body)) {
        const fact = cleanMd(rawBullet.replace(/^[-*•●]\s*/, ''));
        if (/^\([^)]*(?:xem\s+00[abcd]|nguyên tắc đọc|chi tiết xem)[^)]*\)$/i.test(fact)) continue;
        if (fact.length >= 6) {
          guardrails.push({
            secret_code: `GUARD_${guardrails.length + 1}`,
            fact_summary: fact,
            hard_guardrail: /cấm lộ|tuyệt đối|chưa biết|giấu|duy nhất|không dùng|không tự/i.test(fact),
          });
        }
      }
      continue;
    }

    // Sub-sections inside Mục I (e.g. "Ranh giới nhận thức MC / Sự kiện chưa lộ hậu quả")
    if (activeRomanSection === 1 && sec.level > romanLevel) {
      for (const rawBullet of collectLogicalBullets(sec.body)) {
        const fact = cleanMd(rawBullet.replace(/^[-*•●]\s*/, ''));
        if (/^\([^)]*(?:xem\s+00[abcd]|nguyên tắc đọc|chi tiết xem)[^)]*\)$/i.test(fact)) continue;
        if (fact.length >= 6) {
          guardrails.push({
            secret_code: `GUARD_${guardrails.length + 1}`,
            fact_summary: fact,
            hard_guardrail: true,
          });
        }
      }
      continue;
    }

    if (isSec2) {
      activeRomanSection = 2;
      inDormantTier = false;
      mcHeading = h;
      const chMatch = h.match(/(?:hết\s+)?ch(?:ương|\.)\s*(\d+)/i);
      mcChapterNum = chMatch ? Number(chMatch[1]) : undefined;
      mcBodyChunks.push(sec.body);
      continue;
    }

    // Sub-sections inside Mục II (e.g. "Bảng Chỉ Số & Kỹ Năng", "Trang Bị, Tài Sản & Hậu Phương")
    if (activeRomanSection === 2 && sec.level > romanLevel) {
      mcBodyChunks.push(`${sec.heading}\n${sec.body}`);
      continue;
    }

    if (isSec3) {
      activeRomanSection = 3;
      inDormantTier = false;
      // Also check if Mục III directly contains character bullets without a sub-heading
      const directBlocks = extractBulletCharacterBlocks(sec.body);
      for (const blk of directBlocks) {
        const { name, roleTag, aliases } = buildCharacterNameAndAliases(blk.rawTitle);
        const parsed = parseFieldBlock(blk.blockBody, roleTag);
        addItem({
          code: slugCode('CHAR', name),
          name,
          category: 'character',
          status: 'active',
          one_line_index: parsed.oneLine || name,
          public_layer: parsed.publicLayer || name,
          voice_speech: parsed.voiceSpeech,
          secret_layer: parsed.secretLayer,
          current_state: parsed.currentState || name,
          aliases,
        });
      }
      continue;
    }

    // Active Relationship Table inside Mục III
    if (activeRomanSection === 3 && /bảng quan hệ/i.test(lowerH)) {
      const relRows = parseRelationshipsFromSection(sec.body);
      relationships.push(...relRows);
      continue;
    }

    // Dormant Tier inside Mục III (handles BOTH nested bullet blocks AND single-line bullets)
    if (/tầng tạm khuất|tạm khuất tuyến|dormant/i.test(lowerH)) {
      activeRomanSection = 3;
      inDormantTier = true;
      const dormantBlocks = extractBulletCharacterBlocks(sec.body);
      if (dormantBlocks.length > 0) {
        for (const blk of dormantBlocks) {
          const { name, roleTag, aliases } = buildCharacterNameAndAliases(blk.rawTitle);
          const parsed = parseFieldBlock(blk.blockBody, roleTag);
          addItem({
            code: slugCode('CHAR', name),
            name,
            category: 'character',
            status: 'dormant',
            one_line_index: parsed.oneLine || name,
            public_layer: parsed.publicLayer || parsed.currentState || name,
            voice_speech: parsed.voiceSpeech,
            secret_layer: parsed.secretLayer,
            current_state: parsed.currentState || parsed.publicLayer || name,
            aliases,
          });
        }
      } else {
        for (const rawLine of sec.body.split(/\r?\n/)) {
          const m = rawLine.trim().match(/^[-*•●]\s*\*\*([^*]{2,45})\*\*\s*(?:[—–:-])\s*(.+)$/);
          if (m) {
            const { name, aliases } = buildCharacterNameAndAliases(m[1]);
            const state = cleanMd(m[2]);
            addItem({
              code: slugCode('CHAR', name),
              name,
              category: 'character',
              status: 'dormant',
              one_line_index: state.slice(0, 110),
              public_layer: state,
              current_state: state,
              aliases,
            });
          }
        }
      }
      continue;
    }

    if (isSec4) {
      activeRomanSection = 4;
      inDormantTier = false;
      for (const rawBullet of collectLogicalBullets(sec.body)) {
        const cleaned = cleanMd(rawBullet.replace(/^[-*•●]\s*/, ''));
        const dashParts = cleaned.split(/\s*[—–]\s*/);
        const colonIdx = cleaned.indexOf(':');
        const hasDash = dashParts.length >= 2 && dashParts[0].length >= 2 && dashParts[0].length <= 65;
        const hasColon = !hasDash && colonIdx >= 2 && colonIdx <= 65;
        if (hasDash || hasColon) {
          const locName = (hasDash ? dashParts[0] : cleaned.slice(0, colonIdx))
            .replace(/^\[|\]$/g, '')
            .trim();
          const detail = (hasDash ? dashParts.slice(1).join(' — ') : cleaned.slice(colonIdx + 1)).trim();
          addItem({
            code: slugCode('LOC', locName),
            name: locName,
            category: 'location',
            status: 'active',
            one_line_index: detail.slice(0, 115),
            public_layer: detail,
            current_state: detail,
            aliases: [locName],
          });
        }
      }
      continue;
    }

    if (isSec5) {
      activeRomanSection = 5;
      inDormantTier = false;
      for (const rawBullet of collectLogicalBullets(sec.body)) {
        const m = rawBullet.match(/\[?(F-\d{2,4})\]?\s*(?:[—–:-]|·)?\s*(.+)/i);
        if (m) {
          const code = m[1].toUpperCase();
          const cleaned = cleanMd(m[2]);
          const fs = extractForeshadowingName(cleaned, code);
          addItem({
            code,
            name: fs.name,
            category: 'foreshadowing',
            status: /đã trả|đã đóng|hủy có chủ đích/i.test(`${fs.statusTag} ${fs.body}`)
              ? 'archived'
              : 'active',
            one_line_index: `${fs.statusTag ? `[${fs.statusTag}] ` : ''}${fs.body}`.slice(0, 115),
            public_layer: fs.body,
            current_state: fs.statusTag ? `[${fs.statusTag}] ${fs.body}` : fs.body,
            aliases: [code],
            metadata: fs.statusTag ? { foreshadowing_status: fs.statusTag } : undefined,
          });
        }
      }
      continue;
    }

    if (isSec6) {
      activeRomanSection = 6;
      inDormantTier = false;
      const bodyLines = sec.body.split(/\r?\n/);
      let capturingBridge = false;
      let capturingNoRepeat = false;
      const bridgeLines: string[] = [];
      const noRepeatLines: string[] = [];
      const summaryLines: string[] = [];

      for (const rawLine of bodyLines) {
        const line = rawLine.trim();
        if (/đã hoàn tất ở cảnh cuối|cấm lặp/i.test(line)) {
          capturingNoRepeat = true;
          capturingBridge = false;
          noRepeatLines.push(cleanMd(line.replace(/^[-*•●]\s*/, '')));
          continue;
        }
        if (/đoạn nối cuối chương|^đoạn nối\b/i.test(cleanMd(line))) {
          capturingBridge = true;
          capturingNoRepeat = false;
          const afterColon = line.replace(/^[^:]+:\s*/, '').trim();
          if (afterColon && afterColon !== line && !/^\([^)]+\)$/.test(afterColon)) {
            bridgeLines.push(afterColon);
          }
          continue;
        }
        if (capturingBridge) {
          bridgeLines.push(rawLine);
        } else if (capturingNoRepeat) {
          if (/^[-*•●]/.test(line)) {
            capturingNoRepeat = false;
          } else if (line) {
            noRepeatLines.push(cleanMd(line));
            continue;
          }
        }
        if (!capturingBridge && !capturingNoRepeat && line) {
          const cleanLine = cleanMd(line.replace(/^[-*•●]\s*/, ''));
          const chSum = cleanLine.match(/^Chương\s+(\d+)\s*:\s*(.+)$/i);
          if (chSum) {
            chapterSummaries.push({ chapterNum: Number(chSum[1]), summary: chSum[2].trim() });
            summaryLines.push(cleanLine);
          } else if (summaryLines.length > 0 && !/^[-*•●]/.test(line)) {
            summaryLines[summaryLines.length - 1] = `${summaryLines[summaryLines.length - 1]} ${cleanLine}`;
            if (chapterSummaries.length > 0) {
              const last = chapterSummaries[chapterSummaries.length - 1];
              last.summary = `${last.summary} ${cleanLine}`.trim();
            }
          } else {
            summaryLines.push(cleanLine);
          }
        }
      }

      if (noRepeatLines.length > 0) {
        noRepeatChecklist = noRepeatLines.join(' ').trim();
      }
      if (bridgeLines.length > 0) {
        bridgeExcerpt = bridgeLines.join('\n').trim();
      }
      if (summaryLines.length > 0) {
        latestChapterSummary = summaryLines[summaryLines.length - 1];
      }
      continue;
    }

    // Sub-headings inside Mục III:
    // Case A: Group heading ("1. Dàn nữ chính đang đồng hành", "2. Nhân vật tuyến...") with top-level character bullets
    // Case B: Legacy single-character heading ("Julia — Mục sư") with field bullets directly inside
    if (activeRomanSection === 3 && sec.level > romanLevel) {
      const bulletBlocks = extractBulletCharacterBlocks(sec.body);
      if (bulletBlocks.length > 0) {
        for (const blk of bulletBlocks) {
          const { name, roleTag, aliases } = buildCharacterNameAndAliases(blk.rawTitle);
          const parsed = parseFieldBlock(blk.blockBody, roleTag);
          addItem({
            code: slugCode('CHAR', name),
            name,
            category: 'character',
            status: inDormantTier ? 'dormant' : 'active',
            one_line_index: parsed.oneLine || name,
            public_layer: parsed.publicLayer || name,
            voice_speech: parsed.voiceSpeech,
            secret_layer: parsed.secretLayer,
            current_state: parsed.currentState || name,
            aliases,
          });
        }
      } else {
        const charName = cleanMd(h.replace(/^\d+[.)]\s*/, '').replace(/\s*[—–(-].*$/, ''));
        if (charName.length >= 2 && charName.length <= 50) {
          const { name, aliases } = buildCharacterNameAndAliases(charName);
          const parsed = parseFieldBlock(sec.body);
          addItem({
            code: slugCode('CHAR', name),
            name,
            category: 'character',
            status: inDormantTier ? 'dormant' : 'active',
            one_line_index: parsed.oneLine || cleanMd(h),
            public_layer: parsed.publicLayer || cleanMd(h),
            voice_speech: parsed.voiceSpeech,
            secret_layer: parsed.secretLayer,
            current_state: parsed.currentState || cleanMd(h),
            aliases,
          });
        }
      }
    }
  }

  // Flush MC if Mục II was the last section in the file
  flushMcSection();

  // Emit unified Active Relationship Matrix entry if relationships were found
  if (relationships.length > 0) {
    const formattedLines = relationships
      .map((r) => `- ${r.pair}${r.level ? ` [${r.level}]` : ''}${r.boundary ? `: ${r.boundary}` : ''}`)
      .join('\n');
    addItem({
      code: 'REL_MATRIX',
      name: 'Bảng Quan Hệ Đang Hoạt Động',
      category: 'relationship',
      status: 'active',
      one_line_index: `${relationships.length} cặp quan hệ đang hoạt động (cặp không có tên mặc định CHƯA TỪNG GẶP)`,
      public_layer: formattedLines,
      current_state: `${relationships.length} cặp quan hệ xác lập · quy ước 00b. Mục III`,
      aliases: ['Bảng Quan Hệ'],
      metadata: {
        type: 'relationship_matrix',
        relationships,
      },
    });
  }

  // Bind Mục I GUARD_* items to parsed character entity codes (deterministic alias match)
  const charEntries = items.filter((it) => it.category === 'character');
  const enrichedGuardrails = guardrails.map((g) => {
    const lower = g.fact_summary.toLowerCase();
    const unknownTo = new Set<string>(g.unknown_to ?? []);
    const knownBy = new Set<string>(g.known_by ?? []);

    for (const ch of charEntries) {
      const names = [ch.name, ...(ch.aliases ?? [])]
        .map((n) => n.trim().toLowerCase())
        .filter((n) => n.length >= 2);
      const matchedName = names.find((n) => lower.includes(n));
      if (!matchedName) continue;

      if (/(?:chưa biết|không biết|cấm lộ|chưa rõ|chưa từng)/i.test(lower)) {
        unknownTo.add(ch.code);
      } else if (/(?:đã biết|biết rõ|duy nhất)/i.test(lower)) {
        knownBy.add(ch.code);
      }
    }

    if (/mc\s+chưa\s+biết|mc\s+không\s+biết/i.test(lower)) {
      const mcCode = rpgProfile?.entity_code || 'CHAR_RYAN';
      unknownTo.add(mcCode);
    }

    return {
      ...g,
      ...(knownBy.size > 0 ? { known_by: Array.from(knownBy) } : {}),
      ...(unknownTo.size > 0 ? { unknown_to: Array.from(unknownTo) } : {}),
    };
  });

  return {
    items,
    guardrails: enrichedGuardrails,
    relationships,
    rpgProfile,
    noRepeatChecklist,
    bridgeExcerpt,
    latestChapterSummary,
    chapterSummaries,
  };
}
