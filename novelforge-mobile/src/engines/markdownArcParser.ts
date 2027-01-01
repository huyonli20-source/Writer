import type {
  ArcEra,
  ArcMapMode,
  ArcOutlineRecord,
  CodexEntry,
  KnowledgeMatrixEntry,
  ParsedArcSections,
  V2BeatClusterRow,
  V2CharDeltaItem,
  V2ExclusiveLaw,
  V2ForeshadowingRow,
  V2KnowledgeMatrixRow,
} from '../types/database';
import { createUuid } from '../utils/uuid';

export interface ParsedArcDocument {
  title: string;
  arc_code: string;
  era: ArcEra;
  map_mode: ArcMapMode;
  parsed_sections: ParsedArcSections;
  warnings: string[];
  fallbackUsed: boolean;
}

function splitBullets(block: string): string[] {
  return block
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim())
    .filter((line) => line.length > 0 && !line.startsWith('|') && !/^[-:| ]+$/.test(line));
}

function detectSectionIndex(heading: string): 1 | 2 | 3 | 4 | null {
  const lower = heading.toLowerCase();
  if (/^(?:i|1)[\s.)\-:]|phục bút|móc xích|foreshadow|knowledge\s*matrix|ma trận/.test(lower)) {
    return 1;
  }
  if (/^(?:ii|2)[\s.)\-:]|biến động|nhân vật|character|delta|cast/.test(lower)) {
    return 2;
  }
  if (/^(?:iii|3)[\s.)\-:]|cụm diễn biến|beat|cluster|nhịp|sequence|chương/.test(lower)) {
    return 3;
  }
  if (/^(?:iv|4)[\s.)\-:]|bản đồ|quy luật|map|law|constraint|location|ràng buộc/.test(lower)) {
    return 4;
  }
  return null;
}

function unescapeGoogleDocsMd(input: string): string {
  return input.replace(/\\([.!#[\]()+\-*_><~=|])/g, '$1');
}

function parseEra(raw: string, fallbackEra: ArcEra = 'Kỷ Nguyên I'): ArcEra {
  const cleaned = unescapeGoogleDocsMd(raw)
    .replace(/^(?:Era|Quyển|Tập|Phần)\s*:\s*/i, '')
    .trim();
  if (/kỷ\s*nguyên\s*iii|era\s*3|era\s*iii/i.test(cleaned)) return 'Kỷ Nguyên III';
  if (/kỷ\s*nguyên\s*ii(?!i)|era\s*2|era\s*ii(?!i)/i.test(cleaned)) return 'Kỷ Nguyên II';
  if (/kỷ\s*nguyên\s*i(?!i)|era\s*1|era\s*i(?!i)/i.test(cleaned)) return 'Kỷ Nguyên I';
  if (cleaned.length >= 2 && cleaned.length <= 60) {
    return cleaned;
  }
  return fallbackEra;
}

function parseMapMode(raw: string, fallbackMode: ArcMapMode = 'SAME_MAP'): ArcMapMode {
  const changeIdx = raw.search(/CHANGE_MAP|đổi\s*bản\s*đồ|new\s*map/i);
  const sameIdx = raw.search(/SAME_MAP|cùng\s*bản\s*đồ/i);
  if (changeIdx >= 0 && sameIdx >= 0) {
    return sameIdx <= changeIdx ? 'SAME_MAP' : 'CHANGE_MAP';
  }
  if (changeIdx >= 0) return 'CHANGE_MAP';
  if (sameIdx >= 0) return 'SAME_MAP';
  return fallbackMode;
}

interface MarkdownTable {
  headers: string[];
  rows: string[][];
}

function splitMarkdownTableRow(rowStr: string): string[] {
  return rowStr
    .replace(/^\|/, '')
    .replace(/(?<!\\)\|$/, '')
    .split(/(?<!\\)\|/)
    .map((cell) => cell.replace(/\\\|/g, '|').trim());
}

function extractMarkdownTables(block: string): MarkdownTable[] {
  const lines = block.split(/\r?\n/);
  const tables: MarkdownTable[] = [];

  let i = 0;
  while (i < lines.length) {
    const line = lines[i].trim();
    const nextLine = (lines[i + 1] ?? '').trim();
    if (
      line.includes('|') &&
      /^\|?[\s:-]+\|[\s|:-]*$/.test(nextLine)
    ) {
      const headers = splitMarkdownTableRow(line);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].trim().includes('|')) {
        const raw = lines[i].trim();
        if (!/^\|?[\s:-]+\|[\s|:-]*$/.test(raw)) {
          rows.push(splitMarkdownTableRow(raw));
        }
        i += 1;
      }
      tables.push({ headers, rows });
      continue;
    }
    i += 1;
  }

  return tables;
}

function extractEntityCodes(raw: string): string[] {
  const matches = raw.match(/\b(?:CHAR|NPC|FAC|LOC)_[A-Z0-9_]+\b/g) ?? [];
  return Array.from(new Set(matches));
}

function parseKnownEntities(raw: string): Array<{ entity_code: string; since_chapter: number }> {
  const out: Array<{ entity_code: string; since_chapter: number }> = [];
  const regex = /\b((?:CHAR|NPC|FAC)_[A-Z0-9_]+)\s*(?:\((?:Ch\.?|Chương\s*)?(\d+)\))?/gi;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(raw)) !== null) {
    out.push({
      entity_code: m[1].toUpperCase(),
      since_chapter: m[2] ? Number(m[2]) : 1,
    });
  }
  return out;
}

function resolveNaturalEntityCode(raw: string): string {
  const stripped = raw
    .replace(/\([^)]*\)/g, '')
    .replace(/^(?:quản\s*gia|phó\s*hội\s*trưởng|hội\s*trưởng|đội\s*trưởng|tiểu\s*thư|công\s*chúa|bá\s*tước|nam\s*tước|đại\s*nhân)\s+/i, '')
    .trim();
  const ascii = stripped
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toUpperCase()
    .slice(0, 24);
  return ascii ? `CHAR_${ascii}` : 'NOTE';
}

function parseNaturalEntitiesFromCell(raw: string): string[] {
  const explicit = extractEntityCodes(raw);
  if (explicit.length > 0) return explicit;
  return Array.from(
    new Set(
      raw
        .split(/[,;&+/]+/)
        .map((p) => p.replace(/\([^)]*\)/g, '').replace(/[*`[\]]/g, '').trim())
        .filter((p) => p.length >= 2 && p.length <= 36 && !/^(?:chưa|không|cấm|mọi|tất cả|—|-)$/i.test(p))
        .map((p) => resolveNaturalEntityCode(p)),
    ),
  );
}

function parseSection1Tables(block: string): {
  foreshadowing: V2ForeshadowingRow[];
  knowledge: V2KnowledgeMatrixRow[];
} {
  const tables = extractMarkdownTables(block);
  const foreshadowing: V2ForeshadowingRow[] = [];
  const knowledge: V2KnowledgeMatrixRow[] = [];

  for (const tbl of tables) {
    const joinedHeader = tbl.headers.join(' ').toLowerCase();
    const isForeshadowTable =
      /phục bút|foreshadow/.test(joinedHeader) &&
      !/đã biết|chưa biết|known|unknown/.test(joinedHeader);
    const isKnowledgeTable =
      !isForeshadowTable &&
      /đã biết|chưa biết|knowledge|bí mật|known|unknown|guardrail/.test(joinedHeader);

    if (isKnowledgeTable) {
      const colCount = tbl.headers.length;
      const isThreeColCharacterCentric =
        colCount === 3 ||
        (/đối tượng|nhân vật/.test((tbl.headers[0] ?? '').toLowerCase()) &&
          /đã biết/.test((tbl.headers[1] ?? '').toLowerCase()) &&
          /chưa biết|cấm lộ/.test((tbl.headers[2] ?? '').toLowerCase()));

      if (isThreeColCharacterCentric) {
        for (const row of tbl.rows) {
          const subjectRaw = unescapeGoogleDocsMd(row[0] ?? '').replace(/[*`]/g, '').trim();
          const knownRaw = unescapeGoogleDocsMd(row[1] ?? '').replace(/\*\*/g, '').trim();
          const unknownRaw = unescapeGoogleDocsMd(row[2] ?? '').replace(/\*\*/g, '').trim();
          if (!subjectRaw && !knownRaw && !unknownRaw) continue;

          const isGlobalGuardrail = /rào chắn|toàn chặng|chung/i.test(subjectRaw);
          const slug = resolveNaturalEntityCode(subjectRaw).replace(/^CHAR_/, '');
          const secretCode = isGlobalGuardrail ? 'KM_GLOBAL_GUARDRAIL' : `KM_${slug || knowledge.length + 1}`;
          const subjectEntities = isGlobalGuardrail ? [] : parseNaturalEntitiesFromCell(subjectRaw);
          const hasUnknownColContent = Boolean(unknownRaw && !/^(?:—|-|không có|chưa có)$/i.test(unknownRaw));
          const hasKnownColContent = Boolean(knownRaw && !/^(?:—|-|không có|chưa có)$/i.test(knownRaw));
          // Prevent putting the same entity into BOTH known_entities and unknown_entities
          // (which breaks Fog-of-War and causes buildSection1SyncPayload to strip unknown_to on re-sync).
          const knownEntities =
            isGlobalGuardrail || !hasKnownColContent || hasUnknownColContent
              ? []
              : subjectEntities.map((code) => ({
                  entity_code: code,
                  since_chapter: 1,
                }));
          const unknownEntities = isGlobalGuardrail
            ? []
            : hasUnknownColContent
              ? subjectEntities
              : extractEntityCodes(unknownRaw);

          knowledge.push({
            secret_code: secretCode,
            fact_summary: `${subjectRaw}: ${hasUnknownColContent ? `CẤM LỘ: ${unknownRaw}` : knownRaw}`,
            known_by_raw: knownRaw || '—',
            unknown_to_raw: unknownRaw || '—',
            known_entities: knownEntities,
            unknown_entities: unknownEntities,
            hard_guardrail: isGlobalGuardrail || hasUnknownColContent || unknownEntities.length > 0,
          });
        }
      } else {
        for (const row of tbl.rows) {
          const secretCode = unescapeGoogleDocsMd(row[0] ?? '').replace(/[[\]`*]/g, '').trim();
          const factSummary = unescapeGoogleDocsMd(row[1] ?? '').trim();
          const knownRaw = unescapeGoogleDocsMd(row[2] ?? '').trim();
          const unknownRaw = unescapeGoogleDocsMd(row[3] ?? '').trim();
          if (!secretCode && !factSummary) continue;

          const knownEntities = parseKnownEntities(knownRaw);
          const unknownEntities = extractEntityCodes(unknownRaw);
          const combined = `${knownRaw} ${unknownRaw} ${factSummary}`;
          knowledge.push({
            secret_code: secretCode || `SEC_${knowledge.length + 1}`,
            fact_summary: factSummary || secretCode,
            known_by_raw: knownRaw || '—',
            unknown_to_raw: unknownRaw || '—',
            known_entities: knownEntities,
            unknown_entities: unknownEntities,
            hard_guardrail: /CẤM LỘ|CHƯA BIẾT|HARD/i.test(combined) || unknownEntities.length > 0,
          });
        }
      }
    } else {
      const h0 = (tbl.headers[0] ?? '').toLowerCase();
      const h1 = (tbl.headers[1] ?? '').toLowerCase();
      const isReal03ForeshadowFormat =
        /mã.*phục bút|phục bút/.test(h0) && /trạng thái|loại/.test(h1);

      for (const row of tbl.rows) {
        const col0 = unescapeGoogleDocsMd(row[0] ?? '').replace(/[`*]/g, '').trim();
        const col1 = unescapeGoogleDocsMd(row[1] ?? '').replace(/[`*]/g, '').trim();
        const col2 = unescapeGoogleDocsMd(row[2] ?? '').replace(/[`*]/g, '').trim();
        const col3 = unescapeGoogleDocsMd(row[3] ?? '').replace(/[`*]/g, '').trim();
        if (!col0 && !col1) continue;

        if (isReal03ForeshadowFormat) {
          const codes = Array.from(new Set((col0.match(/\bF-\d{2,4}\b/gi) ?? []).map((c) => c.toUpperCase())));
          const cleanDesc = col0
            .replace(/^(?:F-\d{2,4}(?:\s*\[[^\]]*\])?(?:\s*[&,/+]\s*F-\d{2,4}(?:\s*\[[^\]]*\])?)*)\s*[.:\-—]?\s*/i, '')
            .trim();
          const status = col1 || 'open';
          const summary = [cleanDesc, col2].filter(Boolean).join(' — ') || col0;
          if (codes.length > 0) {
            for (const code of codes) {
              foreshadowing.push({
                code,
                summary,
                status,
                target: col3 || undefined,
              });
            }
          } else {
            foreshadowing.push({
              code: `F-00${foreshadowing.length + 1}`,
              summary,
              status,
              target: col3 || undefined,
            });
          }
        } else {
          const cleanCol0 = col0.replace(/[[\]]/g, '').trim();
          const fCodes = cleanCol0.match(/\bF-\d{2,4}\b/gi);
          const cleanCode = fCodes ? fCodes[0].toUpperCase() : cleanCol0;
          foreshadowing.push({
            code: cleanCode || `F-00${foreshadowing.length + 1}`,
            summary: col1 || col0,
            status: col2 || 'open',
            target: col3 || undefined,
          });
        }
      }
    }
  }

  // Bullet fallback if no pipe tables exist in Section I
  if (foreshadowing.length === 0) {
    for (const line of splitBullets(block)) {
      const cleanLine = unescapeGoogleDocsMd(line);
      const fMatch = cleanLine.match(/\[?(F-\d{2,4})\]?\s*[:\-—]?\s*(.+)/i);
      if (fMatch) {
        foreshadowing.push({
          code: fMatch[1].toUpperCase(),
          summary: fMatch[2].trim(),
          status: 'open',
        });
      }
    }
  }

  return { foreshadowing, knowledge };
}

function parseSection2CharDelta(block: string): V2CharDeltaItem[] {
  const items: V2CharDeltaItem[] = [];
  for (const rawLine of block.split(/\r?\n/)) {
    const line = unescapeGoogleDocsMd(rawLine)
      .replace(/^\s*(?:>\s*)*(?:[-*•●]|\d+[.)])\s*/, '')
      .trim();
    if (!line || line.startsWith('|') || /^[-:| ]+$/.test(line) || /^\*?\(/.test(line)) continue;

    // 1. Bold natural name: `- **Ryan:** ...` or `> * **Vivian Violet:** ...`
    const boldMatch = line.match(/^\*\*([^*:]{2,50}):\*\*\s*(.+)$/) ||
      line.match(/^\*\*([^*]{2,50})\*\*\s*[:\-—]\s*(.+)$/);
    if (boldMatch) {
      const rawName = boldMatch[1].trim();
      const entityCode = /^(?:CHAR|NPC|FAC|LOC)_[A-Z0-9_]+$/i.test(rawName)
        ? rawName.toUpperCase()
        : resolveNaturalEntityCode(rawName);
      items.push({ entity_code: entityCode, delta: boldMatch[2].trim() });
      continue;
    }

    // 2. ALL-CAPS code: `[CHAR_RYAN]: ...`
    const match = line.match(/^\[?([A-Z0-9_]{3,})\]?\s*[:\-—]\s*(.+)$/);
    if (match) {
      items.push({ entity_code: match[1], delta: match[2].trim() });
      continue;
    }

    // 3. Plain-text bullet name: `* Tên (Mới xuất hiện): ...` or `* Tên: ...`
    const plainNameMatch = line.match(/^([^:.;!?]{2,50}):\s*(.+)$/);
    if (plainNameMatch) {
      const rawName = plainNameMatch[1].replace(/[*`]/g, '').trim();
      const deltaRest = plainNameMatch[2].trim();
      if (rawName && !/^(?:lưu ý|chú ý|ghi chú|nguyên tắc|ví dụ|vd)$/i.test(rawName)) {
        const entityCode = /^(?:CHAR|NPC|FAC|LOC)_[A-Z0-9_]+$/i.test(rawName)
          ? rawName.toUpperCase()
          : resolveNaturalEntityCode(rawName);
        const tagPrefix = /\([^)]+\)/.test(rawName) ? `${rawName.match(/\([^)]+\)/)?.[0] ?? ''} ` : '';
        items.push({ entity_code: entityCode, delta: `${tagPrefix}${deltaRest}`.trim() });
        continue;
      }
    }

    if (line) {
      items.push({ entity_code: 'NOTE', delta: line });
    }
  }
  return items;
}

function parseBeatRowMeta(text: string): {
  pacing_markers: string[];
  tone_tags: string[];
  hook: string;
  pov_blindspot: string;
  status: string;
} {
  const clean = unescapeGoogleDocsMd(text).replace(/\*\*/g, '');
  const pacing: string[] = [];
  if (clean.includes('[»]')) pacing.push('[»]');
  if (clean.includes('[◎]')) pacing.push('[◎]');
  if (clean.includes('||')) pacing.push('||');

  const toneMatches = Array.from(new Set((clean.match(/\bT[1-4]\b/g) ?? [])));
  const hookMatches: string[] = [];
  const hookRx = /(?:Hook\s*\d*(?:\s*\([^)]*\))?|Móc\s*câu)\s*[:\-—]\s*([^|\n]+?)(?=\s*(?:★|\[Δ\]|\bHook\s*\d*|\bMóc\s*câu\b|\|\n|$|\|))/gi;
  let hm: RegExpExecArray | null;
  while ((hm = hookRx.exec(clean)) !== null) {
    const hVal = hm[1].replace(/\*\*/g, '').trim();
    if (hVal) hookMatches.push(hVal);
  }
  const blindMatch = clean.match(/\[MC CHƯA BIẾT[^\]]*\]/i);
  const statusMatch = clean.match(/\[(?:ĐANG CHẠY|ĐÃ XONG|CHƯA VIẾT)[^\]]*\]/i);

  return {
    pacing_markers: pacing,
    tone_tags: toneMatches,
    hook: hookMatches.join(' | '),
    pov_blindspot: blindMatch ? blindMatch[0].trim() : '',
    status: statusMatch ? statusMatch[0].trim() : '',
  };
}

function parseSection3Beats(block: string): {
  beatRows: V2BeatClusterRow[];
  beatStrings: string[];
} {
  const tables = extractMarkdownTables(block);
  const beatRows: V2BeatClusterRow[] = [];
  const beatStrings: string[] = [];

  if (tables.length > 0) {
    for (const tbl of tables) {
      const h3Lower = (tbl.headers[3] ?? '').toLowerCase();
      const col3IsGuardrail = /neo|cấm lộ|guardrail|ràng buộc/.test(h3Lower);
      for (const row of tbl.rows) {
        const col0 = unescapeGoogleDocsMd(row[0] ?? '').replace(/\*\*/g, '').trim();
        const col1 = unescapeGoogleDocsMd(row[1] ?? '').trim();
        const col2 = unescapeGoogleDocsMd(row[2] ?? '').trim();
        const col3 = unescapeGoogleDocsMd(row[3] ?? '').trim();
        const combined = [col0, col1, col2, col3].join(' | ');
        const meta = parseBeatRowMeta(combined);

        beatRows.push({
          cluster_id: col0 || `Cụm ${beatRows.length + 1}`,
          pacing_markers: meta.pacing_markers,
          summary: col1 || col0,
          tone_tags: meta.tone_tags.length > 0 ? meta.tone_tags : col2 ? [col2] : [],
          hook: meta.hook || (col3IsGuardrail ? '' : col3),
          pov_blindspot: meta.pov_blindspot,
          status: meta.status,
        });
        beatStrings.push(
          `${col0}: ${col1}${col2 ? ` | ${col2}` : ''}${col3 ? ` | ${col3}` : ''}`.trim(),
        );
      }
    }
  } else {
    for (const line of splitBullets(block)) {
      const meta = parseBeatRowMeta(line);
      const idMatch = line.match(/^([^:]{2,24})\s*:\s*(.+)$/);
      beatRows.push({
        cluster_id: idMatch ? idMatch[1].trim() : `Cụm ${beatRows.length + 1}`,
        pacing_markers: meta.pacing_markers,
        summary: idMatch ? idMatch[2].trim() : line,
        tone_tags: meta.tone_tags,
        hook: meta.hook,
        pov_blindspot: meta.pov_blindspot,
        status: meta.status,
      });
      beatStrings.push(line);
    }
  }

  return { beatRows, beatStrings };
}

function parseSection4MapAndLaws(block: string): {
  mapSummary: string;
  exclusiveLaws: V2ExclusiveLaw[];
  sec4List: string[];
} {
  const lines = block.split(/\r?\n/);
  const mapLines: string[] = [];
  const exclusiveLaws: V2ExclusiveLaw[] = [];
  const sec4List: string[] = [];

  for (const rawLine of lines) {
    const line = unescapeGoogleDocsMd(rawLine.trim());
    if (!line || /^#{3,4}\s+/.test(line)) continue;

    const lawMatch = line.match(
      /^(?:>\s*)?[-*•]?\s*\*{0,2}\s*\[?(W\d+|LAW_[A-Z0-9_]+)\]?\s*\*{0,2}\s*(?:[:\-—]\s*)?(.+)$/i,
    );
    if (lawMatch) {
      const code = lawMatch[1].toUpperCase();
      const rest = lawMatch[2].replace(/\*\*/g, '').trim();
      const splitIdx = rest.search(/\s*[—:]\s*/);
      const title = splitIdx > 0 ? rest.slice(0, splitIdx).trim() : code;
      const rule = splitIdx > 0 ? rest.slice(splitIdx).replace(/^[—:\s]+/, '').trim() : rest;
      exclusiveLaws.push({ code, title, rule });
      sec4List.push(`[${code}] ${title} — ${rule}`);
    } else if (/^(?:>\s*)?[-*]\s*\[/.test(line)) {
      const clean = line.replace(/^(?:>\s*)?[-*•]\s*/, '').trim();
      sec4List.push(clean);
    } else {
      const clean = line.replace(/^(?:>\s*)?[-*•]\s*/, '').trim();
      mapLines.push(clean);
    }
  }

  const mapSummary = mapLines.slice(0, 6).join('\n');
  if (mapSummary && sec4List.length === 0) {
    sec4List.push(mapSummary);
  }

  return { mapSummary, exclusiveLaws, sec4List };
}

export function parseV2ArcMarkdown(
  markdown: string,
  fallback?: Partial<Pick<ArcOutlineRecord, 'title' | 'arc_code' | 'era' | 'map_mode'>>,
): ParsedArcDocument {
  const warnings: string[] = [];
  const normalized = markdown.replace(/\r\n/g, '\n').trim();
  const lines = normalized.split('\n');

  let title = fallback?.title ?? 'Chặng mới chưa đặt tên';
  let arcCode = fallback?.arc_code ?? '05.1b';
  let era: ArcEra = fallback?.era ?? 'Kỷ Nguyên I';
  let mapMode: ArcMapMode = fallback?.map_mode ?? 'SAME_MAP';

  const sectionBuckets: Record<1 | 2 | 3 | 4, string[]> = {
    1: [],
    2: [],
    3: [],
    4: [],
  };

  let currentSection: 1 | 2 | 3 | 4 | null = null;
  const preambleLines: string[] = [];
  let headingCounter = 0;
  let seenDocTitleH1 = false;

  for (const line of lines) {
    const h1Match = line.match(/^#\s+(.+)$/);
    if (h1Match && !seenDocTitleH1 && !currentSection) {
      seenDocTitleH1 = true;
      const fullH1 = unescapeGoogleDocsMd(h1Match[1]).replace(/^\*+|\*+$/g, '').trim();
      const codePrefix = fullH1.match(/^([0-9]+(?:\.[0-9]+[a-z]?)?\.?)\s+(.+)$/i);
      if (codePrefix) {
        arcCode = codePrefix[1].trim();
        title = codePrefix[2].trim();
      } else {
        title = fullH1;
      }
      continue;
    }

    if (!currentSection) {
      const eraMatch = line.match(/^(?:Era|Quyển|Tập|Phần)\s*:\s*(.+)$/i);
      if (eraMatch) {
        era = parseEra(eraMatch[1], era);
        continue;
      }
      const mapMatch = line.match(/^MapMode\s*:\s*(.+)$/i);
      if (mapMatch) {
        mapMode = parseMapMode(mapMatch[1], mapMode);
        continue;
      }
      if (/cùng\s*bản\s*đồ|đổi\s*bản\s*đồ|SAME_MAP|CHANGE_MAP/i.test(line)) {
        mapMode = parseMapMode(line, mapMode);
      }
    }

    const secHeadingMatch =
      line.match(/^#{1,2}\s+(.+)$/) ||
      (line.length <= 100 && !/[.!?]$/.test(line)
        ? line.match(/^(?:\*\*)?((?:I|II|III|IV)\.\s+[A-ZĐÀ-Ỹ][^*]+?)(?:\*\*)?$/)
        : null);
    if (secHeadingMatch) {
      const cleanHeading = unescapeGoogleDocsMd(secHeadingMatch[1]).replace(/^\*+|\*+$/g, '').trim();
      if (/^0[\s.)\-:]/.test(cleanHeading)) {
        continue;
      }
      headingCounter += 1;
      const detected = detectSectionIndex(cleanHeading);
      if (detected) {
        currentSection = detected;
      } else if (headingCounter <= 4) {
        currentSection = headingCounter as 1 | 2 | 3 | 4;
      } else {
        currentSection = 4;
      }
      continue;
    }

    if (currentSection) {
      sectionBuckets[currentSection].push(line);
    } else if (line.trim()) {
      preambleLines.push(line);
    }
  }

  let fallbackUsed = false;
  if (
    sectionBuckets[1].length === 0 &&
    sectionBuckets[2].length === 0 &&
    sectionBuckets[3].length === 0 &&
    sectionBuckets[4].length === 0
  ) {
    fallbackUsed = true;
    warnings.push(
      'Cấu trúc Markdown lệch chuẩn V2 — raw_md vẫn được lưu nguyên vẹn 100% và hoạt động đầy đủ trong Layer 1 Cache.',
    );
    sectionBuckets[3] = preambleLines.length > 0 ? preambleLines : lines;
  }

  const sec1Raw = sectionBuckets[1].join('\n').trim();
  const sec2Raw = sectionBuckets[2].join('\n').trim();
  const sec3Raw = sectionBuckets[3].join('\n').trim();
  const sec4Raw = sectionBuckets[4].join('\n').trim();

  const sec1Tables = parseSection1Tables(sec1Raw);
  const charDeltaList = parseSection2CharDelta(sec2Raw);
  const sec3Parsed = parseSection3Beats(sec3Raw);
  const sec4Parsed = parseSection4MapAndLaws(sec4Raw);

  if (!sec1Raw) warnings.push('Section I (Foreshadowing & Knowledge Matrix) đang trống.');
  if (!sec2Raw) warnings.push('Section II (Character Delta) đang trống.');
  if (sec3Parsed.beatRows.length === 0) warnings.push('Section III (Beat Clusters) chưa có dòng nào.');
  if (!sec4Raw) warnings.push('Section IV (Map Summary & Exclusive Laws) đang trống.');

  return {
    title,
    arc_code: arcCode,
    era,
    map_mode: mapMode,
    parsed_sections: {
      sec1_foreshadowing: sec1Raw,
      sec2_char_delta: sec2Raw,
      sec3_beat_clusters: sec3Parsed.beatStrings,
      sec4_map_and_laws: sec4Parsed.sec4List,
      foreshadowing_table: sec1Tables.foreshadowing,
      knowledge_matrix_table: sec1Tables.knowledge,
      char_delta_list: charDeltaList,
      beat_cluster_table: sec3Parsed.beatRows,
      map_summary: sec4Parsed.mapSummary,
      exclusive_laws: sec4Parsed.exclusiveLaws,
      parser_fallback_used: fallbackUsed,
      parse_warnings: warnings,
    },
    warnings,
    fallbackUsed,
  };
}

/**
 * Section 6 Export Guarantee:
 * Always downloads exact `arc.raw_md` verbatim when present so external edits preserve 100% fidelity.
 */
export function getExactRawMarkdownForExport(arc: ArcOutlineRecord): string {
  if (arc.raw_md && arc.raw_md.trim().length > 0) {
    return arc.raw_md;
  }
  return exportV2ArcMarkdown(arc);
}

export function exportV2ArcMarkdown(arc: ArcOutlineRecord): string {
  const s = arc.parsed_sections;
  const trimmedMapSummary = (s.map_summary ?? '').trim();
  const dedupSec4 = s.sec4_map_and_laws.filter(
    (item) => !trimmedMapSummary || item.trim() !== trimmedMapSummary,
  );
  const lines = [
    `# ${arc.arc_code} ${arc.title}`,
    `Era: ${arc.era}`,
    `MapMode: ${arc.map_mode}`,
    '',
    '## I. Phục bút & Ma trận Tri thức (Foreshadowing & Knowledge Matrix)',
    s.sec1_foreshadowing || '- (Chưa ghi chú phục bút)',
    '',
    '## II. Biến động nhân vật (Character Delta)',
    s.sec2_char_delta || '- (Chưa ghi chú biến động)',
    '',
    '## III. Cụm diễn biến (Beat Clusters)',
    ...(s.sec3_beat_clusters.length > 0
      ? s.sec3_beat_clusters.map((item) => `- ${item}`)
      : ['- (Chưa có cụm diễn biến)']),
    '',
    '## IV. Bản đồ & Quy luật đặc thù (Map Summary & Exclusive Laws)',
    ...(trimmedMapSummary ? [trimmedMapSummary, ...(dedupSec4.length > 0 ? [''] : [])] : []),
    ...(dedupSec4.length > 0
      ? dedupSec4.map((item) => `- ${item}`)
      : trimmedMapSummary
        ? []
        : ['- (Chưa có quy luật bản đồ)']),
    '',
  ];
  return lines.join('\n');
}

/**
 * Applies Step 7 Lock-in `arc_03_marks` in-place on `arc.raw_md` (preserving V2 Markdown tables)
 * while keeping both `sec3_beat_clusters` and `beat_cluster_table` synchronized.
 */
export function applyArc03StatusMarks(
  arc: ArcOutlineRecord,
  marks: Array<{ cluster_id: string; new_status: string }>,
): ArcOutlineRecord {
  if (marks.length === 0) return arc;
  const updated = structuredClone(arc);
  const statusTagRx = /\s*\[(?:ĐANG CHẠY|ĐÃ XONG|CHƯA VIẾT)[^\]]*\]/gi;

  // 1. Update sec3_beat_clusters strings
  updated.parsed_sections.sec3_beat_clusters = updated.parsed_sections.sec3_beat_clusters.map(
    (beat) => {
      const match = marks.find((m) => beat.toLowerCase().includes(m.cluster_id.toLowerCase()));
      if (!match) return beat;
      const stripped = beat.replace(statusTagRx, '').trim();
      return `${stripped} ${match.new_status}`;
    },
  );

  // 2. Keep beat_cluster_table synchronized
  if (Array.isArray(updated.parsed_sections.beat_cluster_table)) {
    updated.parsed_sections.beat_cluster_table = updated.parsed_sections.beat_cluster_table.map(
      (row) => {
        const haystack = `${row.cluster_id} ${row.summary}`.toLowerCase();
        const match = marks.find((m) => haystack.includes(m.cluster_id.toLowerCase()));
        if (!match) return row;
        return {
          ...row,
          hook: row.hook.replace(statusTagRx, '').trim(),
          status: match.new_status,
        };
      },
    );
  }

  // 3. Patch raw_md in-place to preserve V2 Markdown tables & custom formatting
  if (updated.raw_md && updated.raw_md.trim().length > 0) {
    const rawLines = updated.raw_md.split(/\r?\n/);
    let inSection3 = false;
    let touchedRaw = false;

    const nextLines = rawLines.map((line) => {
      const trimmed = line.trim();
      const heading = trimmed.match(/^#{1,2}\s+(.+)$/);
      if (heading) {
        const cleanHeading = unescapeGoogleDocsMd(heading[1]).replace(/^\*+|\*+$/g, '').trim();
        const secIdx = detectSectionIndex(cleanHeading);
        if (secIdx !== null) {
          inSection3 = secIdx === 3;
        }
        return line;
      }

      if (!inSection3 || !trimmed || /^\|?[\s:-]+\|[\s|:-]*$/.test(trimmed)) {
        return line;
      }

      const match = marks.find((m) => trimmed.toLowerCase().includes(m.cluster_id.toLowerCase()));
      if (!match) return line;
      touchedRaw = true;

      if (trimmed.startsWith('|') && trimmed.includes('|')) {
        const hasLeading = trimmed.startsWith('|');
        const hasTrailing = trimmed.endsWith('|');
        const cells = trimmed
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());
        const cleanedCol0 = cells[0].replace(statusTagRx, '').trim();
        cells[0] = cleanedCol0 ? `${match.new_status} ${cleanedCol0}` : match.new_status;
        return `${hasLeading ? '| ' : ''}${cells.join(' | ')}${hasTrailing ? ' |' : ''}`;
      }

      const strippedLine = line.replace(statusTagRx, '').trimEnd();
      return `${strippedLine} ${match.new_status}`;
    });

    updated.raw_md = touchedRaw ? nextLines.join('\n') : updated.raw_md;
  } else {
    updated.raw_md = exportV2ArcMarkdown(updated);
  }

  return updated;
}

/**
 * Section 6 — 1-Tap Sync from Section I (Foreshadowing table + Knowledge Matrix table)
 * into Codex Entries & Knowledge Matrix without losing existing entity details.
 */
export function buildSection1SyncPayload(params: {
  arc: ArcOutlineRecord;
  projectId: string;
  existingCodex: CodexEntry[];
  existingKnowledge: KnowledgeMatrixEntry[];
}): {
  codexToUpsert: CodexEntry[];
  knowledgeToUpsert: KnowledgeMatrixEntry[];
} {
  const { arc, projectId, existingCodex, existingKnowledge } = params;
  const now = new Date().toISOString();
  const codexToUpsert: CodexEntry[] = [];
  const knowledgeToUpsert: KnowledgeMatrixEntry[] = [];

  // 1. Foreshadowing table (F-xxx) -> codex_entries
  for (const row of arc.parsed_sections.foreshadowing_table ?? []) {
    const existing = existingCodex.find((c) => c.code.toUpperCase() === row.code.toUpperCase());
    if (existing) {
      codexToUpsert.push({
        ...existing,
        current_state: row.summary,
        status: /closed|đã đóng|đã giải/i.test(row.status) ? 'archived' : 'active',
        metadata: {
          ...existing.metadata,
          foreshadow_status: row.status,
          target_chapter: row.target ?? existing.metadata.target_chapter,
          synced_from_arc: arc.arc_code,
        },
        updated_at: now,
      });
    } else {
      codexToUpsert.push({
        id: createUuid(),
        project_id: projectId,
        code: row.code.toUpperCase(),
        category: 'foreshadowing',
        name: `Phục bút ${row.code.toUpperCase()}`,
        aliases: [],
        status: /closed|đã đóng|đã giải/i.test(row.status) ? 'archived' : 'active',
        one_line_index: row.summary.slice(0, 90),
        public_layer: row.summary,
        secret_layer: '',
        voice_speech: '',
        current_state: row.summary,
        metadata: {
          foreshadow_status: row.status,
          target_chapter: row.target ?? '',
          synced_from_arc: arc.arc_code,
        },
        updated_at: now,
      });
    }
  }

function resolveCanonicalEntityCode(
  rawCode: string,
  codexEntries: CodexEntry[],
): string {
  const upper = rawCode.trim().toUpperCase();
  if (!upper) return upper;
  if (codexEntries.some((c) => c.code.trim().toUpperCase() === upper)) {
    return upper;
  }

  const charEntries = codexEntries.filter((c) => c.category === 'character');
  const bare = upper.replace(/^CHAR_/, '');

  // Match against character aliases or display name
  for (const ch of charEntries) {
    const aliasCodes = [ch.name, ...(ch.aliases ?? [])]
      .map((a) =>
        a
          .replace(/\([^)]*\)/g, '')
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/đ/g, 'd')
          .replace(/Đ/g, 'D')
          .replace(/[^a-zA-Z0-9]+/g, '_')
          .replace(/^_+|_+$/g, '')
          .toUpperCase(),
      )
      .filter(Boolean);
    if (aliasCodes.includes(bare)) {
      return ch.code.trim().toUpperCase();
    }
  }

  // Unique prefix match (e.g. CHAR_VIVIAN -> CHAR_VIVIAN_VIOLET)
  const prefixMatches = charEntries.filter((c) =>
    c.code.trim().toUpperCase().startsWith(`${upper}_`),
  );
  if (prefixMatches.length === 1) {
    return prefixMatches[0].code.trim().toUpperCase();
  }

  return upper;
}

  // 2. Knowledge Matrix table (ĐÃ BIẾT / CHƯA BIẾT) -> knowledge_matrix
  const allCodexForLookup = [...existingCodex, ...codexToUpsert];
  for (const kmRow of arc.parsed_sections.knowledge_matrix_table ?? []) {
    const existing = existingKnowledge.find(
      (k) => k.secret_code.toUpperCase() === kmRow.secret_code.toUpperCase(),
    );
    const resolvedKnown = kmRow.known_entities.map((ke) => ({
      ...ke,
      entity_code: resolveCanonicalEntityCode(ke.entity_code, allCodexForLookup),
    }));
    const resolvedUnknown = Array.from(
      new Set(kmRow.unknown_entities.map((u) => resolveCanonicalEntityCode(u, allCodexForLookup))),
    );

    if (existing) {
      const mergedKnown = [...existing.known_by];
      for (const ke of resolvedKnown) {
        if (!mergedKnown.some((x) => x.entity_code.trim().toUpperCase() === ke.entity_code)) {
          mergedKnown.push({
            entity_code: ke.entity_code,
            since_chapter: ke.since_chapter,
            note: `Đồng bộ từ ${arc.arc_code}`,
          });
        }
      }
      const mergedUnknown = Array.from(
        new Set([...existing.unknown_to.map((u) => u.trim().toUpperCase()), ...resolvedUnknown]),
      ).filter((u) => !mergedKnown.some((k) => k.entity_code.trim().toUpperCase() === u));

      knowledgeToUpsert.push({
        ...existing,
        fact_summary: kmRow.fact_summary || existing.fact_summary,
        known_by: mergedKnown,
        unknown_to: mergedUnknown,
        hard_guardrail: existing.hard_guardrail || kmRow.hard_guardrail,
        updated_at: now,
      });
    } else {
      knowledgeToUpsert.push({
        id: createUuid(),
        project_id: projectId,
        secret_code: kmRow.secret_code,
        fact_summary: kmRow.fact_summary,
        known_by: resolvedKnown.map((ke) => ({
          entity_code: ke.entity_code,
          since_chapter: ke.since_chapter,
          note: `Đồng bộ từ ${arc.arc_code}`,
        })),
        unknown_to: resolvedUnknown,
        hard_guardrail: kmRow.hard_guardrail,
        updated_at: now,
      });
    }
  }

  // 3. New NPCs from Mục II (char_delta_list) -> codex_entries (NEVER overwrite existing 01. characters!)
  const normalizeLookupName = (raw: string): string =>
    raw
      .replace(/\([^)]*\)/g, '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .replace(/[^a-zA-Z0-9]+/g, ' ')
      .trim()
      .toLowerCase();

  for (const deltaItem of arc.parsed_sections.char_delta_list ?? []) {
    const codeUpper = deltaItem.entity_code.trim().toUpperCase();
    if (!codeUpper || codeUpper === 'NOTE') continue;
    const isNewOrHint = /\((?:mới\s*xuất\s*hiện|nhắc\s*nền)[^)]*\)/i.test(deltaItem.delta);
    const derivedNameRaw = codeUpper
      .replace(/^(?:CHAR|NPC|FAC|LOC)_/, '')
      .split('_')
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(' ');
    const lookupNorm = normalizeLookupName(derivedNameRaw);

    const alreadyExists = [...existingCodex, ...codexToUpsert].some((c) => {
      const cCode = c.code.trim().toUpperCase();
      if (cCode === codeUpper) return true;
      const names = [c.name, ...(c.aliases ?? [])].map(normalizeLookupName).filter(Boolean);
      return names.includes(lookupNorm);
    });

    if (alreadyExists) continue;
    if (!isNewOrHint && !codeUpper.startsWith('NPC_') && !codeUpper.startsWith('CHAR_')) continue;

    // Extract voice_speech sentence containing "khẩu khí"
    const cleanDelta = deltaItem.delta.trim();
    const voiceMatch = cleanDelta.match(/([^.;]*khẩu\s*khí[^.;]*)/i);
    const voiceSpeech = voiceMatch ? voiceMatch[1].trim() : '';
    const publicLayer = cleanDelta
      .replace(/^\((?:mới\s*xuất\s*hiện|nhắc\s*nền)[^)]*\)\s*/i, '')
      .trim();

    codexToUpsert.push({
      id: createUuid(),
      project_id: projectId,
      code: codeUpper,
      category: 'character',
      name: derivedNameRaw || codeUpper,
      aliases: derivedNameRaw ? [derivedNameRaw] : [],
      status: 'active',
      one_line_index: publicLayer.slice(0, 90),
      public_layer: publicLayer,
      secret_layer: '',
      voice_speech: voiceSpeech,
      current_state: publicLayer,
      metadata: {
        synced_from_arc: arc.arc_code,
        source: '03_char_delta',
      },
      updated_at: now,
    });
  }

  // 4. Exclusive laws [W1-W5] from Mục IV -> codex_entries (category: 'mechanic_law')
  for (const law of arc.parsed_sections.exclusive_laws ?? []) {
    const lawCode = law.code.trim().toUpperCase();
    if (!lawCode) continue;
    const existingLaw = existingCodex.find((c) => c.code.trim().toUpperCase() === lawCode);
    if (existingLaw) {
      codexToUpsert.push({
        ...existingLaw,
        name: law.title || existingLaw.name,
        one_line_index: (law.rule || law.title).slice(0, 90),
        public_layer: law.rule || existingLaw.public_layer,
        current_state: law.rule || existingLaw.current_state,
        status: 'active',
        metadata: {
          ...existingLaw.metadata,
          synced_from_arc: arc.arc_code,
          source: '03_exclusive_law',
        },
        updated_at: now,
      });
    } else {
      codexToUpsert.push({
        id: createUuid(),
        project_id: projectId,
        code: lawCode,
        category: 'mechanic_law',
        name: law.title || lawCode,
        aliases: [lawCode],
        status: 'active',
        one_line_index: (law.rule || law.title).slice(0, 90),
        public_layer: law.rule,
        secret_layer: '',
        voice_speech: '',
        current_state: law.rule,
        metadata: {
          synced_from_arc: arc.arc_code,
          source: '03_exclusive_law',
        },
        updated_at: now,
      });
    }
  }

  return { codexToUpsert, knowledgeToUpsert };
}
