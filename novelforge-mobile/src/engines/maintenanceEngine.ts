import type {
  ArcOutlineRecord,
  ChapterRecord,
  CodexEntry,
  HumanEditDiffRecord,
  KnowledgeMatrixEntry,
  RpgStateRecord,
  RuleDocKey,
  RuleDocRecord,
  StudioSettings,
} from '../types/database';
import { invokeAIProxy, type AICallResult } from './aiClient';
import { runDeadlockTest } from './deadlockTester';
import { countWords } from './tier1Linter';

export type MaintenanceTaskKey =
  | 'skill_evolve'
  | 'skill_workflow_audit'
  | 'skill_canon_maint'
  | 'skill_story_bible';

export interface MaintenanceTaskMeta {
  key: MaintenanceTaskKey;
  title: string;
  shortLabel: string;
  description: string;
}

export const MAINTENANCE_TASKS: MaintenanceTaskMeta[] = [
  {
    key: 'skill_evolve',
    title: 'Tiến Hóa Hệ Thống (Human Edit Diff)',
    shortLabel: 'Tiến hóa Diff',
    description:
      'Phân tích chênh lệch bản AI vs. bản bạn tự sửa ở các chương gần nhất, truy vết thủ phạm và kê đơn vá 4 luồng A/B/C/D.',
  },
  {
    key: 'skill_workflow_audit',
    title: 'Kiểm Toán Workflow 5 Lớp (SSOT)',
    shortLabel: 'Soi Workflow',
    description:
      'Quét chéo toàn bộ Skill + 00a/00c/00d/Tông tìm mâu thuẫn, hố đen từ vựng, lệnh cấm rò sang khâu viết và trùng lặp SSOT.',
  },
  {
    key: 'skill_canon_maint',
    title: 'Bảo Trì Canon 3 Lõi & Defrag Hồ Sơ',
    shortLabel: 'Bảo trì Canon',
    description:
      'Kiểm tra dung lượng 00a./01., bắt rác quá khứ (tag Ch.xxx, đồ = 0, phục bút đã trả) và 4 cảm biến nâng mốc 00a.',
  },
  {
    key: 'skill_story_bible',
    title: 'Kiến Trúc Sư Story Bible (Chặng V2)',
    shortLabel: 'Soi Chặng V2',
    description:
      'Kiểm toán Đại cương Chặng 03. hiện hành theo chuẩn 4 Mục V2, ma trận nhận thức, nhịp cụm chương và cổng tẩy từ.',
  },
];

export interface MaintenanceInput {
  taskKey: MaintenanceTaskKey;
  settings: StudioSettings;
  ruleDocs: RuleDocRecord[];
  codexEntries: CodexEntry[];
  knowledgeMatrix: KnowledgeMatrixEntry[];
  rpgState?: RpgStateRecord | null;
  activeArc: ArcOutlineRecord | null;
  chapters: ChapterRecord[];
  humanEditDiffs: HumanEditDiffRecord[];
  userNote?: string;
}

function getRuleDoc(ruleDocs: RuleDocRecord[], key: RuleDocKey): string {
  const doc = ruleDocs.find((d) => d.doc_key === key);
  if (!doc || !doc.content_md.trim()) return '';
  return `[${doc.doc_key.toUpperCase()} · ${doc.title}]\n${doc.content_md.trim()}`;
}

function extractCompactToneHeader(toneMd: string): string {
  const lines = toneMd.split(/\r?\n/);
  const kept: string[] = [];
  for (const raw of lines) {
    const trimmed = raw.trim();
    if (/^(?:#{1,4}\s*)?(?:văn\s*mẫu|trích\s*đoạn|ví\s*dụ\s*chương|giọng\s*mới\s*chuẩn\s*nhất)/i.test(trimmed)) {
      break;
    }
    if (trimmed) kept.push(trimmed);
    if (kept.join('\n').length >= 700) break;
  }
  return kept.join('\n').trim();
}

function buildParagraphDiffHunks(aiText: string, humanText: string): string {
  const splitParas = (s: string) =>
    s
      .split(/\n\s*\n+/)
      .map((p) => p.trim())
      .filter(Boolean);
  const aParas = splitParas(aiText);
  const hParas = splitParas(humanText);
  const maxLen = Math.max(aParas.length, hParas.length);
  const hunks: string[] = [];

  for (let i = 0; i < maxLen; i += 1) {
    const a = aParas[i] ?? '';
    const h = hParas[i] ?? '';
    if (a === h) continue;
    if (a && !h) {
      hunks.push(`[Đoạn ${i + 1} — TÁC GIẢ CẮT]\n- AI: ${a}`);
    } else if (!a && h) {
      hunks.push(`[Đoạn ${i + 1} — TÁC GIẢ THÊM]\n+ Tác giả: ${h}`);
    } else {
      hunks.push(`[Đoạn ${i + 1} — TÁC GIẢ SỬA]\n- AI: ${a}\n+ Tác giả: ${h}`);
    }
  }

  return hunks.length > 0 ? hunks.join('\n\n') : '(Hai bản giống hệt nhau)';
}

export function compileMaintenancePrompt(input: MaintenanceInput): {
  layer1: string;
  layer2: string;
  layer3: string;
} {
  const {
    taskKey,
    ruleDocs,
    codexEntries,
    knowledgeMatrix,
    activeArc,
    chapters,
    humanEditDiffs,
    userNote,
  } = input;

  const skillText = getRuleDoc(ruleDocs, taskKey);
  const doc00a = getRuleDoc(ruleDocs, '00a');
  const doc00b = getRuleDoc(ruleDocs, '00b');
  const doc00c = getRuleDoc(ruleDocs, '00c');
  const doc00d = getRuleDoc(ruleDocs, '00d');
  const layer1 = [doc00a, skillText].filter(Boolean).join('\n\n');
  const layer2 = userNote?.trim() ? `Yêu cầu trọng tâm của tác giả:\n${userNote.trim()}` : '';

  const l3: string[] = [];

  if (taskKey === 'skill_evolve') {
    const recentDiffs = [...humanEditDiffs]
      .sort((a, b) => b.chapter_num - a.chapter_num)
      .slice(0, 5);
    const avgRetention =
      recentDiffs.length > 0
        ? Math.round(
            (recentDiffs.reduce((acc, d) => acc + d.retention_rate, 0) / recentDiffs.length) * 10,
          ) / 10
        : 0;

    l3.push(
      `=== BÁO CÁO HUMAN EDIT DIFF (${recentDiffs.length} chương gần nhất · Retention TB: ${avgRetention}%) ===`,
    );
    if (recentDiffs.length === 0) {
      const fallbackChapters = chapters
        .filter((c) => c.ai_clean_draft.trim() && c.human_final_draft.trim())
        .sort((a, b) => b.chapter_num - a.chapter_num)
        .slice(0, 3);
      for (const ch of fallbackChapters) {
        l3.push(
          `\n--- CHƯƠNG ${ch.chapter_num}: ${ch.title} (Diff từng đoạn toàn chương) ---`,
          buildParagraphDiffHunks(ch.ai_clean_draft, ch.human_final_draft),
        );
      }
      if (fallbackChapters.length === 0) {
        l3.push('(Chưa có dữ liệu diff đã khóa sổ — hãy đưa ra checklist rà soát chung từ các tệp luật hiện có.)');
      }
    } else {
      for (const d of recentDiffs) {
        const ch = chapters.find((c) => c.chapter_num === d.chapter_num);
        const aiFull = ch?.ai_clean_draft?.trim() ? ch.ai_clean_draft : d.ai_text;
        const humanFull = ch?.human_final_draft?.trim() ? ch.human_final_draft : d.human_text;
        l3.push(
          `\n--- CHƯƠNG ${d.chapter_num} (Retention: ${d.retention_rate}% · Diff từng đoạn) ---`,
          buildParagraphDiffHunks(aiFull, humanFull),
        );
      }
    }
    // Include active Skills + compact Tone rhythm headers for SKILL 07 root-cause tracing
    const activeSkillKeys: RuleDocKey[] = [
      'skill_outline',
      'skill_draft',
      'skill_logic',
      'skill_style',
    ];
    for (const k of activeSkillKeys) {
      const txt = getRuleDoc(ruleDocs, k);
      if (txt) l3.push(`\n${txt.slice(0, 3000)}`);
    }
    const toneKeys: RuleDocKey[] = ['tone_1', 'tone_2', 'tone_3', 'tone_4'];
    const toneSummaries = toneKeys
      .map((tk) => {
        const doc = ruleDocs.find((d) => d.doc_key === tk);
        return doc ? `[${tk.toUpperCase()}] ${extractCompactToneHeader(doc.content_md)}` : '';
      })
      .filter(Boolean);
    if (toneSummaries.length > 0) {
      l3.push('\n=== TÓM TẮT NHỊP & GIỌNG TÔNG 1–4 ===', ...toneSummaries);
    }
    if (doc00c) l3.push(`\n${doc00c}`);
    if (doc00d) l3.push(`\n${doc00d}`);
  } else if (taskKey === 'skill_workflow_audit') {
    const deadlock = runDeadlockTest(ruleDocs);
    l3.push(
      `=== KẾT QUẢ QUÉT DEADLOCK TỰ ĐỘNG TRÊN MÁY ===`,
      `Đã kiểm tra ${deadlock.checkedRules} luật · Phát hiện ${deadlock.issues.length} xung đột.`,
      ...deadlock.issues.map((i) => `- [${i.severity}] ${i.sourceRule} ↔ ${i.targetRule}: ${i.summary}`),
      '\n=== THỐNG KÊ TẢI NGỮ CẢNH CÁC TÀI LIỆU LUẬT & SKILL ===',
      ...ruleDocs.map(
        (d) => `- ${d.doc_key} (${d.title}): ${countWords(d.content_md)} từ`,
      ),
    );
    const coreKeys: RuleDocKey[] = [
      '00b',
      '00c',
      '00d',
      'tone_1',
      'tone_2',
      'tone_3',
      'tone_4',
      'skill_outline',
      'skill_outline_audit',
      'skill_draft',
      'skill_logic',
      'skill_style',
      'skill_lockin',
      'skill_evolve',
      'skill_canon_maint',
      'skill_story_bible',
    ];
    const MAX_AUDIT_CHARS = 155_000;
    let totalChars = l3.reduce((sum, part) => sum + part.length + 1, 0);
    for (const key of coreKeys) {
      if (totalChars >= MAX_AUDIT_CHARS) break;
      const txt = getRuleDoc(ruleDocs, key);
      if (!txt) continue;
      const perDocCap = key === '00b' ? 5000 : 8000;
      const remaining = MAX_AUDIT_CHARS - totalChars - 1;
      if (remaining <= 0) break;
      const slice = txt.slice(0, Math.min(perDocCap, remaining));
      l3.push(`\n${slice}`);
      totalChars += slice.length + 1;
    }
  } else if (taskKey === 'skill_canon_maint') {
    const doc00aRaw = ruleDocs.find((d) => d.doc_key === '00a');
    const doc00bRaw = ruleDocs.find((d) => d.doc_key === '00b');
    const hotCodex = codexEntries.filter((c) => c.status !== 'archived');
    const archivedCodex = codexEntries.filter((c) => c.status === 'archived');
    const codexWords = hotCodex.reduce(
      (acc, c) =>
        acc +
        countWords(`${c.name} ${c.public_layer} ${c.secret_layer} ${c.voice_speech} ${c.current_state}`),
      0,
    );
    const oldChapterTags = hotCodex.filter((c) => /\(Ch\.\d+/i.test(c.current_state));
    const zeroQtyItems = (input.rpgState?.inventory ?? []).filter((item) => {
      const q = String(item?.qty ?? '').trim();
      return q === '0' || /^0\s*\//.test(q);
    });
    const staleForeshadowings = hotCodex.filter(
      (c) =>
        (c.category === 'foreshadowing' || /^F-\d+/i.test(c.code)) &&
        c.status === 'active' &&
        /\[(?:ĐÃ TRẢ|ĐÃ ĐÓNG|HỦY)/i.test(c.current_state || ''),
    );
    const staleMocRegex = /\bMốc\s*[0-6]\b/i;
    const staleMocHits: string[] = [];
    if (staleMocRegex.test(doc00aRaw?.content_md ?? '')) {
      staleMocHits.push('00a.');
    }
    for (const c of hotCodex) {
      if (
        staleMocRegex.test(
          `${c.name} ${c.one_line_index} ${c.public_layer} ${c.secret_layer} ${c.current_state}`,
        )
      ) {
        staleMocHits.push(c.code);
      }
    }
    const recentChapters = [...chapters]
      .filter((c) => c.summary_short.trim())
      .sort((a, b) => b.chapter_num - a.chapter_num)
      .slice(0, 5)
      .reverse();

    l3.push(
      '=== CHỈ SỐ SỨC KHỎE BỘ 3 LÕI ===',
      `- 00a.: ${countWords(doc00aRaw?.content_md ?? '')} từ (ngưỡng khuyến nghị <= 1.150 từ)`,
      `- 00b.: ${countWords(doc00bRaw?.content_md ?? '')} từ`,
      `- Vật phẩm tiêu hao qty=0 còn sót trong kho đồ RPG: ${zeroQtyItems.length}${zeroQtyItems.length > 0 ? ` (${zeroQtyItems.map((i) => i.name).join(', ')})` : ''}`,
      `- Phục bút F-xxx đã trả/đóng/hủy nhưng vẫn để active: ${staleForeshadowings.length}${staleForeshadowings.length > 0 ? ` (${staleForeshadowings.map((f) => f.code).join(', ')})` : ''}`,
      `- Nhãn cũ "Mốc 0–6" còn sót (cần đổi sang "Giai đoạn 0–6"): ${staleMocHits.length}${staleMocHits.length > 0 ? ` (${staleMocHits.join(', ')})` : ''}`,
      `- 01. Hồ Sơ Nóng (Codex active/dormant): ${hotCodex.length} mục (~${codexWords} từ) · Archived (02.): ${archivedCodex.length} mục`,
      `- Thẻ bị dính tag số chương cũ (Ch.xxx) ở Trạng thái hiện tại: ${oldChapterTags.length} (${oldChapterTags.map((c) => c.code).join(', ') || 'Không có'})`,
      `- Ma trận nhận thức: ${knowledgeMatrix.length} mục`,
      '\n=== DANH SÁCH HỒ SƠ NÓNG (01. — ĐỦ 6 TRƯỜNG) ===',
      ...hotCodex.map((c) =>
        [
          `- [${c.code} | ${c.category} | ${c.status}] ${c.name}`,
          `  State: ${c.current_state}`,
          ...(c.public_layer ? [`  Public: ${c.public_layer}`] : []),
          ...(c.secret_layer ? [`  Secret: ${c.secret_layer}`] : []),
          ...(c.voice_speech ? [`  Voice: ${c.voice_speech}`] : []),
        ].join('\n'),
      ),
    );
    if (recentChapters.length > 0) {
      l3.push(
        '\n=== TÓM TẮT CÁC CHƯƠNG GẦN NHẤT (02.) ===',
        ...recentChapters.map((c) => `- Ch.${c.chapter_num} (${c.title}): ${c.summary_short}`),
      );
    }
    if (doc00bRaw?.content_md.trim()) {
      l3.push(`\n=== TOÀN VĂN 00b. ===\n${doc00bRaw.content_md}`);
    }
  } else {
    // skill_story_bible
    const recentChapters = [...chapters]
      .filter((c) => c.summary_short.trim())
      .sort((a, b) => b.chapter_num - a.chapter_num)
      .slice(0, 5)
      .reverse();
    const hotCodexSummary = codexEntries
      .filter((c) => c.status !== 'archived')
      .map((c) => `- [${c.code} | ${c.category} | ${c.status}] ${c.name}: ${c.current_state || c.one_line_index}`);

    l3.push('=== ĐẠI CƯƠNG CHẶNG HIỆN HÀNH (03.) ===');
    if (activeArc) {
      l3.push(
        `Mã: ${activeArc.arc_code} | Tiêu đề: ${activeArc.title} | Kỷ nguyên: ${activeArc.era} | Bản đồ: ${activeArc.map_mode}`,
        `\n${activeArc.raw_md}`,
      );
    } else {
      l3.push('(Chưa có tệp Chặng 03. đang hoạt động — hãy đề xuất khung chuẩn 4 Mục V2 dựa trên dữ liệu hiện có.)');
    }
    l3.push(
      `\n=== MA TRẬN NHẬN THỨC (${knowledgeMatrix.length}) ===`,
      ...knowledgeMatrix.map(
        (k) =>
          `- [${k.secret_code}] ${k.fact_summary} | Đã biết: ${k.known_by.map((x) => `${x.entity_code}(Ch.${x.since_chapter})`).join(', ') || '—'} | Chưa biết: ${k.unknown_to.join(', ') || '—'}`,
      ),
    );
    if (hotCodexSummary.length > 0) {
      l3.push(`\n=== TÓM TẮT HỒ SƠ NÓNG (01.) ===`, ...hotCodexSummary);
    }
    if (recentChapters.length > 0) {
      l3.push(
        '\n=== TÓM TẮT CHƯƠNG GẦN NHẤT (02.) ===',
        ...recentChapters.map((c) => `- Ch.${c.chapter_num}: ${c.summary_short}`),
      );
    }
    if (doc00b) l3.push(`\n${doc00b.slice(0, 6000)}`);
    if (doc00c) l3.push(`\n${doc00c.slice(0, 3500)}`);
    if (doc00d) l3.push(`\n${doc00d.slice(0, 3500)}`);
  }

  return {
    layer1: layer1 || 'Bạn là trợ lý bảo trì workflow tiểu thuyết mạng NovelForge.',
    layer2,
    layer3: l3.join('\n'),
  };
}

export function resolveMaintenanceSlot(settings: StudioSettings): {
  provider: StudioSettings['aiProvider'];
  model: string;
  thinkingLevel: StudioSettings['thinkingLevel'];
} {
  const matrixSlot =
    settings.routingMode === 'per_stage'
      ? settings.stepModelMatrix?.step4_logic_audit ??
        settings.stepModelMatrix?.step1_outline ??
        Object.values(settings.stepModelMatrix ?? {})[0]
      : undefined;

  const provider = matrixSlot?.provider ?? settings.aiProvider;
  const rawThinking = matrixSlot?.thinking ?? settings.thinkingLevel;

  if (provider === 'deepseek') {
    const rawModel = matrixSlot?.model ?? settings.deepseekModel;
    const model = rawModel === 'deepseek-v4-pro' ? 'deepseek-v4-pro' : 'deepseek-flash';
    const thinkingLevel: StudioSettings['thinkingLevel'] =
      rawThinking === 'off'
        ? rawModel === 'deepseek-reasoner'
          ? 'high'
          : 'off'
        : rawThinking === 'minimal' || rawThinking === 'low'
          ? 'low'
          : rawThinking === 'max'
            ? 'max'
            : 'high';
    return {
      provider: 'deepseek',
      model,
      thinkingLevel,
    };
  }

  if (provider === 'openai') {
    return {
      provider: 'openai',
      model: matrixSlot?.model || settings.openaiModel || 'gpt-5.4',
      thinkingLevel: rawThinking,
    };
  }

  if (provider === 'anthropic') {
    return {
      provider: 'anthropic',
      model: matrixSlot?.model || settings.anthropicModel || 'claude-sonnet-4-6',
      thinkingLevel: rawThinking,
    };
  }

  return {
    provider: 'gemini',
    model: matrixSlot?.model ?? settings.geminiModel,
    thinkingLevel: rawThinking,
  };
}

export async function runMaintenanceSkill(
  input: MaintenanceInput,
  signal?: AbortSignal,
): Promise<AICallResult> {
  const compiled = compileMaintenancePrompt(input);
  const slot = resolveMaintenanceSlot(input.settings);

  return invokeAIProxy({
    provider: slot.provider,
    model: slot.model,
    thinkingLevel: slot.thinkingLevel,
    executionMode: input.settings.executionMode,
    layer1FrozenPrefix: compiled.layer1,
    layer2RoleTone: compiled.layer2,
    layer3DynamicPayload: compiled.layer3,
    stepKey: `maintenance_${input.taskKey}`,
    signal,
  });
}
