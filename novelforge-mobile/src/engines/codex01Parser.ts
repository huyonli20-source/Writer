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
}

export interface ParsedGuardrail01Item {
  secret_code: string;
  fact_summary: string;
  hard_guardrail: boolean;
}

export interface ParsedHotProfile01 {
  items: ParsedCodex01Item[];
  guardrails: ParsedGuardrail01Item[];
  noRepeatChecklist: string;
  bridgeExcerpt: string;
  latestChapterSummary: string;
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
  return text.replace(/[*`]/g, '').replace(/\s+/g, ' ').trim();
}

function parseFieldBlock(body: string): {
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

  for (const rawLine of body.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const cleaned = line.replace(/^[-*•\d.)\s]+/, '').trim();
    const lower = cleaned.toLowerCase();

    if (/khẩu khí|xưng hô|tính cách/.test(lower)) {
      voiceParts.push(cleanMd(cleaned));
    } else if (/ranh giới nhận thức|bí mật|chưa biết|cấm lộ/.test(lower)) {
      secretParts.push(cleanMd(cleaned));
    } else if (/trạng thái hiện tại|vị trí|thương tích|mục tiêu|đang làm|mốc hẹn/.test(lower)) {
      stateParts.push(cleanMd(cleaned));
    } else {
      publicParts.push(cleanMd(cleaned));
    }
  }

  const publicLayer = publicParts.join('\n').trim();
  const voiceSpeech = voiceParts.join(' · ').trim();
  const secretLayer = secretParts.join(' · ').trim();
  const currentState = stateParts.join(' · ').trim() || publicParts[0] || '';
  const oneLine = (currentState || publicLayer).slice(0, 120);

  return { publicLayer, voiceSpeech, secretLayer, currentState, oneLine };
}

/**
 * Parses both:
 * 1) Structured Mục I–VI "01. HỒ SƠ NÓNG" (6-field characters, Tầng Tạm Khuất Tuyến, Bản đồ, Phục bút F-xxx, Mục VI Cấm lặp & Đoạn nối)
 * 2) Legacy `CODE | Name | State` tables / `- CODE: State` bullets
 * Purely structural & data-driven — works for any story, characters, or era without hardcoded lore.
 */
export function parseHotProfile01Markdown(markdown: string): ParsedHotProfile01 {
  const items: ParsedCodex01Item[] = [];
  const guardrails: ParsedGuardrail01Item[] = [];
  const seen = new Set<string>();
  let noRepeatChecklist = '';
  let bridgeExcerpt = '';
  let latestChapterSummary = '';

  const addItem = (item: ParsedCodex01Item) => {
    const code = item.code.toUpperCase();
    if (seen.has(code)) return;
    seen.add(code);
    items.push({ ...item, code });
  };

  // Pass 1: Legacy explicit-code rows/bullets (CHAR_*, LOC_*, ITEM_*, LAW_*, FAC_*, F-xxx, Wx)
  for (const rawLine of markdown.split(/\r?\n/)) {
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
      /^[-*•]\s*(?:\*\*|\[)?((?:CHAR|LOC|ITEM|LAW|FAC)_[A-Z0-9_]+|F-\d+|W\d+)(?:\*\*|\])?\s*(?:[—–:-]|·)\s*(.+)$/i,
    );
    if (bullet) {
      const code = bullet[1].toUpperCase();
      const rest = cleanMd(bullet[2]);
      const splitIdx = rest.search(/\s*[—–:]\s*/);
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
        name: splitIdx > 0 ? rest.slice(0, splitIdx).trim() : code,
        category,
        status: /đã trả|hủy có chủ đích/i.test(rest) ? 'archived' : 'active',
        current_state:
          splitIdx > 0 ? rest.slice(splitIdx + 1).replace(/^[—–:\s]+/, '').trim() : rest,
      });
    }
  }

  // Pass 2: Structured Mục I–VI section parsing
  const sections = splitMarkdownByHeadings(markdown);
  let activeRomanSection: 1 | 2 | 3 | 4 | 5 | 6 | 0 = 0;
  let inDormantTier = false;

  for (const sec of sections) {
    const h = sec.heading;
    const lowerH = h.toLowerCase();

    if (/^(?:mục\s*)?(?:i\b|1\b)|rào chắn|bí mật|ranh giới nhận thức/.test(lowerH) && sec.level <= 2) {
      activeRomanSection = 1;
      inDormantTier = false;
      for (const rawLine of sec.body.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!/^[-*•]/.test(line)) continue;
        const fact = cleanMd(line.replace(/^[-*•]\s*/, ''));
        if (fact.length >= 6) {
          guardrails.push({
            secret_code: `GUARD_${guardrails.length + 1}`,
            fact_summary: fact,
            hard_guardrail: /cấm lộ|tuyệt đối|chưa biết/i.test(fact),
          });
        }
      }
      continue;
    }

    if (/^(?:mục\s*)?(?:ii\b|2\b)|nhân vật chính|\bmc\b/.test(lowerH) && sec.level <= 2) {
      activeRomanSection = 2;
      inDormantTier = false;
      const nameMatch = h.match(/(?:mc|nhân vật chính)\s*[:—–-]\s*(.+)$/i);
      const mcName = nameMatch ? cleanMd(nameMatch[1]) : 'Nhân vật chính';
      const parsed = parseFieldBlock(sec.body);
      if (parsed.publicLayer || parsed.currentState) {
        addItem({
          code: slugCode('CHAR', mcName),
          name: mcName,
          category: 'character',
          status: 'active',
          one_line_index: parsed.oneLine,
          public_layer: parsed.publicLayer,
          voice_speech: parsed.voiceSpeech,
          secret_layer: parsed.secretLayer,
          current_state: parsed.currentState,
          aliases: [mcName],
        });
      }
      continue;
    }

    if (/^(?:mục\s*)?(?:iii\b|3\b)|nhân vật đang hoạt động|dàn nhân vật/.test(lowerH) && sec.level <= 2) {
      activeRomanSection = 3;
      inDormantTier = false;
      continue;
    }

    if (/tầng tạm khuất|tạm khuất tuyến|dormant/i.test(lowerH)) {
      activeRomanSection = 3;
      inDormantTier = true;
      // Also parse bullets directly under Tầng Tạm Khuất Tuyến if characters are bullets instead of ### headings
      for (const rawLine of sec.body.split(/\r?\n/)) {
        const m = rawLine.trim().match(/^[-*•]\s*\*\*([^*]{2,45})\*\*\s*(?:[—–:-])\s*(.+)$/);
        if (m) {
          const name = cleanMd(m[1]);
          const state = cleanMd(m[2]);
          addItem({
            code: slugCode('CHAR', name),
            name,
            category: 'character',
            status: 'dormant',
            one_line_index: state.slice(0, 110),
            public_layer: state,
            current_state: state,
            aliases: [name],
          });
        }
      }
      continue;
    }

    if (/^(?:mục\s*)?(?:iv\b|4\b)|bối cảnh|bản đồ hiện hành/.test(lowerH) && sec.level <= 2) {
      activeRomanSection = 4;
      inDormantTier = false;
      for (const rawLine of sec.body.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!/^[-*•]/.test(line)) continue;
        const cleaned = cleanMd(line.replace(/^[-*•]\s*/, ''));
        const parts = cleaned.split(/\s*[—–]\s*/);
        if (parts.length >= 2 && parts[0].length >= 2 && parts[0].length <= 60) {
          const locName = parts[0].replace(/^\[|\]$/g, '').trim();
          const detail = parts.slice(1).join(' — ').trim();
          addItem({
            code: slugCode('LOC', locName),
            name: locName,
            category: 'location',
            status: 'active',
            one_line_index: detail.slice(0, 110),
            public_layer: detail,
            current_state: detail,
            aliases: [locName],
          });
        }
      }
      continue;
    }

    if (/^(?:mục\s*)?(?:v\b|5\b)|phục bút/.test(lowerH) && sec.level <= 2) {
      activeRomanSection = 5;
      inDormantTier = false;
      for (const rawLine of sec.body.split(/\r?\n/)) {
        const m = rawLine.match(/\[?(F-\d{2,4})\]?\s*(?:[—–:-]|·)?\s*(.+)/i);
        if (m) {
          const code = m[1].toUpperCase();
          const rest = cleanMd(m[2]);
          const splitIdx = rest.search(/\s*[—–:]\s*/);
          addItem({
            code,
            name: splitIdx > 0 ? rest.slice(0, splitIdx).trim() : `Phục bút ${code}`,
            category: 'foreshadowing',
            status: /đã trả|hủy có chủ đích/i.test(rest) ? 'archived' : 'active',
            one_line_index: rest.slice(0, 110),
            public_layer: rest,
            current_state: rest,
            aliases: [code],
          });
        }
      }
      continue;
    }

    if (/^(?:mục\s*)?(?:vi\b|6\b)|cửa sổ trượt|đoạn nối|tóm tắt/.test(lowerH) && sec.level <= 2) {
      activeRomanSection = 6;
      inDormantTier = false;
      const bodyLines = sec.body.split(/\r?\n/);
      let capturingBridge = false;
      const bridgeLines: string[] = [];
      const summaryLines: string[] = [];

      for (const rawLine of bodyLines) {
        const line = rawLine.trim();
        if (/đã hoàn tất ở cảnh cuối|cấm lặp/i.test(line)) {
          noRepeatChecklist = cleanMd(line.replace(/^[-*•]\s*/, ''));
          capturingBridge = false;
          continue;
        }
        if (/đoạn nối cuối chương|đoạn nối/i.test(line)) {
          capturingBridge = true;
          const afterColon = line.replace(/^[^:]+:\s*/, '').trim();
          if (afterColon && afterColon !== line) bridgeLines.push(afterColon);
          continue;
        }
        if (capturingBridge) {
          bridgeLines.push(rawLine);
        } else if (line) {
          summaryLines.push(cleanMd(line.replace(/^[-*•]\s*/, '')));
        }
      }

      if (bridgeLines.length > 0) {
        bridgeExcerpt = bridgeLines.join('\n').trim();
      }
      if (summaryLines.length > 0) {
        latestChapterSummary = summaryLines[summaryLines.length - 1];
      }
      continue;
    }

    // Sub-headings (### Character Name) inside Mục III (Active or Dormant characters)
    if (activeRomanSection === 3 && sec.level >= 3 && !/bảng quan hệ/i.test(lowerH)) {
      const charName = cleanMd(h.replace(/^\d+[.)]\s*/, '').replace(/\s*[—–(-].*$/, ''));
      if (charName.length >= 2 && charName.length <= 50) {
        const parsed = parseFieldBlock(sec.body);
        addItem({
          code: slugCode('CHAR', charName),
          name: charName,
          category: 'character',
          status: inDormantTier ? 'dormant' : 'active',
          one_line_index: parsed.oneLine || cleanMd(h),
          public_layer: parsed.publicLayer || cleanMd(h),
          voice_speech: parsed.voiceSpeech,
          secret_layer: parsed.secretLayer,
          current_state: parsed.currentState || cleanMd(h),
          aliases: [charName],
        });
      }
    }
  }

  return {
    items,
    guardrails,
    noRepeatChecklist,
    bridgeExcerpt,
    latestChapterSummary,
  };
}
