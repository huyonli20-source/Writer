import type {
  ArcOutlineRecord,
  ChapterRecord,
  CodexEntry,
  HumanEditDiffRecord,
  KnowledgeMatrixEntry,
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
      // Fallback: compare current chapters that have both ai_clean_draft and human_final_draft
      const fallbackChapters = chapters
        .filter((c) => c.ai_clean_draft.trim() && c.human_final_draft.trim())
        .sort((a, b) => b.chapter_num - a.chapter_num)
        .slice(0, 3);
      for (const ch of fallbackChapters) {
        l3.push(
          `\n--- CHƯƠNG ${ch.chapter_num}: ${ch.title} ---`,
          `[BẢN AI]\n${ch.ai_clean_draft.slice(0, 1800)}`,
          `[BẢN TÁC GIẢ SỬA]\n${ch.human_final_draft.slice(0, 1800)}`,
        );
      }
      if (fallbackChapters.length === 0) {
        l3.push('(Chưa có dữ liệu diff đã khóa sổ — hãy đưa ra checklist rà soát chung từ các tệp luật hiện có.)');
      }
    } else {
      for (const d of recentDiffs) {
        const ch = chapters.find((c) => c.chapter_num === d.chapter_num);
        const aiSample = ch?.ai_clean_draft ? ch.ai_clean_draft.slice(0, 1600) : d.ai_text;
        const humanSample = ch?.human_final_draft
          ? ch.human_final_draft.slice(0, 1600)
          : d.human_text;
        l3.push(
          `\n--- CHƯƠNG ${d.chapter_num} (Retention: ${d.retention_rate}%) ---`,
          `[BẢN AI]\n${aiSample}`,
          `[BẢN TÁC GIẢ SỬA]\n${humanSample}`,
        );
      }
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
      '00c',
      '00d',
      'tone_1',
      'tone_2',
      'tone_3',
      'tone_4',
      'skill_outline',
      'skill_draft',
      'skill_logic',
      'skill_style',
      'skill_lockin',
    ];
    for (const key of coreKeys) {
      const txt = getRuleDoc(ruleDocs, key);
      if (txt) l3.push(`\n${txt.slice(0, 3500)}`);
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

    l3.push(
      '=== CHỈ SỐ SỨC KHỎE BỘ 3 LÕI ===',
      `- 00a.: ${countWords(doc00aRaw?.content_md ?? '')} từ (ngưỡng khuyến nghị <= 1.150 từ)`,
      `- 00b.: ${countWords(doc00bRaw?.content_md ?? '')} từ`,
      `- 01. Hồ Sơ Nóng (Codex active/dormant): ${hotCodex.length} mục (~${codexWords} từ) · Archived (02.): ${archivedCodex.length} mục`,
      `- Thẻ bị dính tag số chương cũ (Ch.xxx) ở Trạng thái hiện tại: ${oldChapterTags.length} (${oldChapterTags.map((c) => c.code).join(', ') || 'Không có'})`,
      `- Ma trận nhận thức: ${knowledgeMatrix.length} mục`,
      '\n=== DANH SÁCH HỒ SƠ NÓNG (01.) ===',
      ...hotCodex.map(
        (c) =>
          `- [${c.code} | ${c.category} | ${c.status}] ${c.name}: State="${c.current_state}" | Public="${c.public_layer.slice(0, 180)}"`,
      ),
    );
    if (doc00bRaw?.content_md.trim()) {
      l3.push(`\n=== TRÍCH ĐỀ MỤC 00b. ===\n${doc00bRaw.content_md.slice(0, 4000)}`);
    }
  } else {
    // skill_story_bible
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
    if (doc00c) l3.push(`\n${doc00c.slice(0, 2500)}`);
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
    const isThinkingOn =
      rawThinking === 'on' || rawThinking === 'high' || rawModel === 'deepseek-reasoner';
    return {
      provider: 'deepseek',
      model: isThinkingOn ? 'deepseek-reasoner' : 'deepseek-chat',
      thinkingLevel: isThinkingOn ? 'on' : 'off',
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
    executionMode: 'client',
    layer1FrozenPrefix: compiled.layer1,
    layer2RoleTone: compiled.layer2,
    layer3DynamicPayload: compiled.layer3,
    stepKey: 'step7_lockin',
    signal,
  });
}
