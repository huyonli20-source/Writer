import type { StorageAdapter } from '../storage/StorageAdapter';
import { createEmptyCheckpointData, PIPELINE_STEPS_META } from '../storage/pipelineMeta';
import { estimateTokensAccurate } from '../utils/tokenCounter';
import type {
  ArcOutlineRecord,
  BackupSnapshotRecord,
  ChapterRecord,
  CodexCategory,
  CodexEntry,
  CodexHistoryRecord,
  HumanEditDiffRecord,
  KnowledgeMatrixEntry,
  ProjectRecord,
  RpgStateRecord,
  RuleDocRecord,
  StepModelSlot,
  StudioSettings,
} from '../types/database';
import type {
  LockinDelta,
  LogicErrorCard,
  OutlineAuditPatchResponse,
  OutlineSpec,
  PipelineRunMode,
  PipelineRunRecord,
  PipelineStepKey,
  PipelineStepLog,
  StyleErrorCard,
} from '../types/pipeline';
import { invokeAIProxy } from './aiClient';
import { createAtomicBackupSnapshot } from './backupVault';
import { createUuid } from '../utils/uuid';
import {
  applyHardFixesWithTracking,
  applyOutlinePatches,
  buildSoftFixCards,
  scanAliasesInOutline,
} from './codePatcher';
import { compileThreeLayerContext } from './contextCompiler';
import { getCodexProgressions } from './codexGraph';
import { verifyAndNormalizeLockinDelta } from './extractionVerifier';
import { applyArc03StatusMarks } from './markdownArcParser';
import {
  computeBridgeExcerpt,
  computeRetentionRate,
  countWords,
  runTier1Lint,
} from './tier1Linter';

export interface PipelineExecutionContext {
  adapter: StorageAdapter;
  project: ProjectRecord;
  settings: StudioSettings;
  ruleDocs: RuleDocRecord[];
  codexEntries: CodexEntry[];
  knowledgeMatrix: KnowledgeMatrixEntry[];
  rpgState: RpgStateRecord | null;
  activeArc: ArcOutlineRecord | null;
  chapter: ChapterRecord;
  allChapters: ChapterRecord[];
  sceneNo?: number;
  userNote?: string;
  onChunk?: (chunk: { type: 'thinking' | 'text'; delta: string }) => void;
}

export const ORDERED_STEP_KEYS: PipelineStepKey[] = PIPELINE_STEPS_META.map((s) => s.key);

export function getNextStepKey(current: PipelineStepKey): PipelineStepKey | null {
  const idx = ORDERED_STEP_KEYS.indexOf(current);
  if (idx < 0 || idx >= ORDERED_STEP_KEYS.length - 1) return null;
  return ORDERED_STEP_KEYS[idx + 1];
}

export function createPipelineRun(
  projectId: string,
  chapterNum: number,
  mode: PipelineRunMode,
): PipelineRunRecord {
  return {
    id: createUuid(),
    project_id: projectId,
    chapter_num: chapterNum,
    mode,
    status: 'paused_checkpoint',
    current_step: 'step1_outline',
    checkpoint_data: createEmptyCheckpointData(),
    step_logs: [],
    updated_at: new Date().toISOString(),
  };
}

/**
 * Section 5.1 — Global Default Mode vs Per-Stage Override Mode + DeepSeek V4 (independent model & off|low|high|max)
 */
export function getStepSlot(settings: StudioSettings, stepKey: PipelineStepKey): StepModelSlot {
  const defaultModelForProvider = (p: StudioSettings['aiProvider']): string => {
    if (p === 'deepseek') return settings.deepseekModel;
    if (p === 'openai') return settings.openaiModel || 'gpt-5.4';
    if (p === 'anthropic') return settings.anthropicModel || 'claude-sonnet-4-6';
    return settings.geminiModel;
  };

  const rawSlot: StepModelSlot =
    settings.routingMode === 'per_stage' && settings.stepModelMatrix?.[stepKey]
      ? settings.stepModelMatrix[stepKey]
      : {
          provider: settings.aiProvider,
          model: defaultModelForProvider(settings.aiProvider),
          thinking: settings.thinkingLevel,
        };

  if (rawSlot.provider === 'deepseek') {
    const rawModel = rawSlot.model;
    const model = rawModel === 'deepseek-v4-pro' ? 'deepseek-v4-pro' : 'deepseek-flash';
    const rawThinking = rawSlot.thinking;
    const thinking: StepModelSlot['thinking'] =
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
      thinking,
    };
  }
  if (rawSlot.provider === 'openai') {
    return {
      ...rawSlot,
      model: rawSlot.model || settings.openaiModel || 'gpt-5.4',
    };
  }
  if (rawSlot.provider === 'anthropic') {
    return {
      ...rawSlot,
      model: rawSlot.model || settings.anthropicModel || 'claude-sonnet-4-6',
    };
  }
  return rawSlot;
}

const AI_MATRIX_STEP_KEYS: PipelineStepKey[] = [
  'step1_outline',
  'step2_outline_audit',
  'step3_draft',
  'step4_logic_audit',
  'step5_style_audit',
  'step7_lockin',
];

export interface MatrixCacheContinuityReport {
  unified: boolean;
  distinctSlots: string[];
  warning: string | null;
}

/**
 * Checks whether all 6 AI pipeline steps share a single `provider:model` pair.
 * Mixing models across steps breaks provider prefix caching on step transitions.
 */
export function analyzeMatrixCacheContinuity(
  settings: StudioSettings,
): MatrixCacheContinuityReport {
  if (settings.routingMode !== 'per_stage') {
    const fallbackModel =
      settings.aiProvider === 'deepseek'
        ? settings.deepseekModel
        : settings.aiProvider === 'openai'
          ? settings.openaiModel || 'gpt-5.4'
          : settings.aiProvider === 'anthropic'
            ? settings.anthropicModel || 'claude-sonnet-4-6'
            : settings.geminiModel;
    return {
      unified: true,
      distinctSlots: [`${settings.aiProvider}:${fallbackModel}`],
      warning: null,
    };
  }

  const distinct = new Set<string>();
  for (const stepKey of AI_MATRIX_STEP_KEYS) {
    const slot = getStepSlot(settings, stepKey);
    distinct.add(`${slot.provider}:${slot.model}`);
  }
  const distinctSlots = Array.from(distinct);
  if (distinctSlots.length <= 1) {
    return { unified: true, distinctSlots, warning: null };
  }

  return {
    unified: false,
    distinctSlots,
    warning: `Ma trận đang dùng ${distinctSlots.length} model khác nhau — đổi model giữa các bước sẽ làm đứt bộ nhớ đệm (0% cache hit ở bước đổi).`,
  };
}

/**
 * Balanced-brace JSON substring scanner that skips non-JSON brackets like "[Chương 137]: {...}".
 */
function findFirstValidJsonValue<T>(src: string): T | null {
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (ch !== '{' && ch !== '[') continue;

    let depth = 0;
    let inString = false;
    let escaped = false;

    for (let j = i; j < src.length; j += 1) {
      const c = src[j];
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (c === '\\') {
          escaped = true;
        } else if (c === '"') {
          inString = false;
        }
        continue;
      }
      if (c === '"') {
        inString = true;
        continue;
      }
      if (c === '{' || c === '[') {
        depth += 1;
      } else if (c === '}' || c === ']') {
        depth -= 1;
        if (depth === 0) {
          try {
            return JSON.parse(src.slice(i, j + 1)) as T;
          } catch {
            break;
          }
        }
      }
    }
  }
  return null;
}

/**
 * Resilient JSON extractor supporting multiple fenced ```json blocks,
 * prose containing brackets like "[Chương 137]: {...}", and raw JSON substrings.
 */
export function extractJsonFromOutput<T>(raw: string): T | null {
  if (!raw || !raw.trim()) return null;
  const trimmed = raw.trim();

  // 1. Collect all fenced code blocks; try ```json blocks first, then any other fenced blocks
  const fences = Array.from(trimmed.matchAll(/```([a-zA-Z0-9_-]*)\s*([\s\S]*?)```/g));
  if (fences.length > 0) {
    const ordered = [
      ...fences.filter((m) => m[1].toLowerCase() === 'json'),
      ...fences.filter((m) => m[1].toLowerCase() !== 'json'),
    ];
    for (const m of ordered) {
      const inner = m[2].trim();
      if (!inner) continue;
      try {
        return JSON.parse(inner) as T;
      } catch {
        const scanned = findFirstValidJsonValue<T>(inner);
        if (scanned !== null) return scanned;
      }
    }
  }

  // 2. Direct full-string parse
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    // 3. Balanced scan across raw text (skips prose brackets like [Chương 137])
    return findFirstValidJsonValue<T>(trimmed);
  }
}

export const MERGED_SCENE_SENTINEL = '__MERGED_PREV_SCENE__';

/**
 * Groups contiguous scenes sharing the same tone_key into a single draft request
 * (e.g. [T1, T1, T3] -> [[Sc1, Sc2], [Sc3]]; [T1, T3, T1] -> [[Sc1], [Sc2], [Sc3]]).
 */
export function groupContiguousScenesByTone(
  scenes: OutlineSpec['scenes'],
): OutlineSpec['scenes'][] {
  const groups: OutlineSpec['scenes'][] = [];
  for (const sc of scenes) {
    const lastGroup = groups[groups.length - 1];
    const sameTone = lastGroup && lastGroup[0]?.tone_key === sc.tone_key;
    const samePov =
      lastGroup &&
      (lastGroup[0]?.pov_code || '').trim().toUpperCase() ===
        (sc.pov_code || '').trim().toUpperCase();
    if (sameTone && samePov) {
      lastGroup.push(sc);
    } else {
      groups.push([sc]);
    }
  }
  return groups;
}

/**
 * Increments explicit single Vietnamese ages (e.g. "18 tuổi" -> "19 tuổi")
 * while avoiding approximate ranges (e.g. "~20–21 tuổi"). Also strips stale
 * sync notes such as "(đồng bộ 19 sau 1/1/10027)" or "(chưa qua 1/1/10027...)".
 */
export function bumpVietnameseAgeInText(text: string): {
  text: string;
  changed: boolean;
} {
  if (!text) return { text, changed: false };
  let changed = false;
  const updated = text.replace(
    /(?<![~\d–-])\b(\d{1,3})(\s*tuổi)(?!\s*[–-]\s*\d)(\s*\((?:đồng\s*bộ\s*\d+\s*sau|chưa\s*qua)\s*1\/1\/\d+[^)]*\))?/gi,
    (_full, numStr: string, unit: string) => {
      const n = Number(numStr);
      if (!Number.isFinite(n) || n <= 0 || n >= 500) return _full;
      changed = true;
      return `${n + 1}${unit}`;
    },
  );
  return { text: updated, changed };
}

function normalizeOutlineSpec(raw: OutlineSpec, fallbackTone: ChapterRecord['outline_json']['tone'] = 'tone_1'): OutlineSpec {
  return {
    chapter_goal: typeof raw.chapter_goal === 'string' ? raw.chapter_goal : '',
    guardrails: Array.isArray(raw.guardrails) ? raw.guardrails.filter((g) => typeof g === 'string') : [],
    chapter_laws: Array.isArray(raw.chapter_laws) ? raw.chapter_laws.filter((l) => typeof l === 'string') : [],
    scenes: (Array.isArray(raw.scenes) ? raw.scenes : []).map((sc, idx) => ({
      scene_no: typeof sc?.scene_no === 'number' && Number.isFinite(sc.scene_no) ? sc.scene_no : idx + 1,
      tone_key: sc?.tone_key || fallbackTone,
      pov_code: typeof sc?.pov_code === 'string' ? sc.pov_code : '',
      codex_codes: Array.isArray(sc?.codex_codes)
        ? sc.codex_codes.filter((c) => typeof c === 'string')
        : [],
      law_codes: Array.isArray(sc?.law_codes)
        ? sc.law_codes.filter((c) => typeof c === 'string')
        : [],
      beats: Array.isArray(sc?.beats)
        ? sc.beats
            .filter((b) => b && typeof b.text === 'string')
            .map((b) => ({
              speed: b.speed === 'Trọng tâm' || b.speed === 'Lướt' ? b.speed : 'Vừa',
              text: b.text,
            }))
        : [],
      scene_end_hook: typeof sc?.scene_end_hook === 'string' ? sc.scene_end_hook : '',
    })),
    ...(Array.isArray(raw.vocab_hints)
      ? {
          vocab_hints: raw.vocab_hints
            .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
            .map((v) => v.trim())
            .slice(0, 12),
        }
      : {}),
    ...(Array.isArray(raw.audit_notes) ? { audit_notes: raw.audit_notes } : {}),
  };
}

function buildFallbackOutlineFromChapter(chapter: ChapterRecord): OutlineSpec {
  const tone = chapter.outline_json?.tone ?? 'tone_1';
  const pov = chapter.outline_json?.pov_code ?? '';
  return {
    chapter_goal: chapter.outline_json?.premise || chapter.title,
    guardrails: [],
    chapter_laws: [],
    scenes: (chapter.outline_json?.scene_cards ?? []).map((sc, i) => ({
      scene_no: sc.scene_no || i + 1,
      tone_key: tone,
      pov_code: pov,
      codex_codes: sc.codex_codes ?? [],
      law_codes: [],
      beats: [{ speed: i === 0 ? 'Trọng tâm' : 'Vừa', text: sc.beat }],
      scene_end_hook: chapter.outline_json?.cliffhanger_goal || '',
    })),
  };
}

function applyParsedArtifactsToCheckpoint(
  run: PipelineRunRecord,
  stepKey: PipelineStepKey,
  outputText: string,
  ctx: PipelineExecutionContext,
): {
  checkpoint: PipelineRunRecord['checkpoint_data'];
  updatedChapter?: ChapterRecord;
  pauseAtCheckpoint?: 'checkpoint1_outline' | 'checkpoint2_lockin' | null;
} {
  const cp = structuredClone(run.checkpoint_data);
  cp.step_outputs[stepKey] = outputText;
  cp.step_statuses[stepKey] = 'completed';
  if (cp.step_errors) cp.step_errors[stepKey] = undefined;

  let updatedChapter: ChapterRecord | undefined;
  let pauseAtCheckpoint: 'checkpoint1_outline' | 'checkpoint2_lockin' | null = null;

  if (stepKey === 'step1_outline' || stepKey === 'step2_outline_audit') {
    if (stepKey === 'step2_outline_audit' && cp.outline_spec) {
      const parsedPatch = extractJsonFromOutput<OutlineAuditPatchResponse & Partial<OutlineSpec>>(outputText);
      if (parsedPatch && Array.isArray(parsedPatch.patches)) {
        const patched = applyOutlinePatches(
          cp.outline_spec,
          parsedPatch.patches,
          parsedPatch.audit_notes,
        );
        cp.outline_spec = normalizeOutlineSpec(
          patched.outline,
          ctx.chapter.outline_json?.tone ?? 'tone_1',
        );
        const codes = new Set<string>(cp.selected_codex_codes ?? []);
        for (const sc of cp.outline_spec.scenes) {
          sc.codex_codes.forEach((c) => codes.add(c));
          sc.law_codes.forEach((c) => codes.add(c));
        }
        if (codes.size > 0) {
          cp.selected_codex_codes = Array.from(codes);
        }
      } else if (parsedPatch && Array.isArray(parsedPatch.scenes)) {
        const normalized = normalizeOutlineSpec(
          parsedPatch as OutlineSpec,
          ctx.chapter.outline_json?.tone ?? 'tone_1',
        );
        cp.outline_spec = normalized;
        const codes = new Set<string>();
        for (const sc of normalized.scenes) {
          sc.codex_codes.forEach((c) => codes.add(c));
          sc.law_codes.forEach((c) => codes.add(c));
        }
        if (codes.size > 0) {
          cp.selected_codex_codes = Array.from(codes);
        }
      } else {
        throw new Error(
          'AI trả về JSON không hợp lệ hoặc bị cắt cụt ở Bước 2 (Duyệt dàn ý). Kết quả thô vẫn được giữ để kiểm tra — vui lòng chạy lại.',
        );
      }
    } else {
      const parsed = extractJsonFromOutput<OutlineSpec>(outputText);
      if (parsed && Array.isArray(parsed.scenes)) {
        const normalized = normalizeOutlineSpec(parsed, ctx.chapter.outline_json?.tone ?? 'tone_1');
        cp.outline_spec = normalized;
        const codes = new Set<string>();
        for (const sc of normalized.scenes) {
          sc.codex_codes.forEach((c) => codes.add(c));
          sc.law_codes.forEach((c) => codes.add(c));
        }
        if (codes.size > 0) {
          cp.selected_codex_codes = Array.from(codes);
        }
      } else {
        throw new Error(
          'AI trả về JSON không hợp lệ hoặc bị cắt cụt ở Bước 1 (Lập dàn ý). Kết quả thô vẫn được giữ để kiểm tra — vui lòng chạy lại.',
        );
      }
    }
    const isAllTone1 =
      cp.outline_spec &&
      cp.outline_spec.scenes.length > 0 &&
      cp.outline_spec.scenes.every((s) => s.tone_key === 'tone_1');
    const shouldAutoSkipTone1 = Boolean(ctx.project.settings?.autoSkipStep2OnTone1 && isAllTone1);
    if (stepKey === 'step1_outline' && (ctx.settings.fastOutlineMode || shouldAutoSkipTone1)) {
      if (cp.outline_spec) {
        const missed = scanAliasesInOutline(cp.outline_spec, ctx.codexEntries);
        cp.alias_detected_codes = missed;
        if (missed.length > 0) {
          cp.selected_codex_codes = Array.from(
            new Set([...(cp.selected_codex_codes ?? []), ...missed]),
          );
        }
      }
      cp.step_statuses.step2_outline_audit = 'completed';
      cp.step_outputs.step2_outline_audit = shouldAutoSkipTone1
        ? 'Tự bỏ qua Bước 2 cho chương Đời thường (Tông 1) — đã quét Alias-Regex thuần code (0đ).'
        : 'Đã gộp vào Bước 1 (Chế độ Dàn ý 1 lượt: pre-scan Alias-Regex thuần code).';
      if (ctx.settings.checkpoint1PauseEnabled) {
        pauseAtCheckpoint = 'checkpoint1_outline';
      }
    } else if (stepKey === 'step2_outline_audit' && ctx.settings.checkpoint1PauseEnabled) {
      pauseAtCheckpoint = 'checkpoint1_outline';
    }
  } else if (stepKey === 'step4_logic_audit') {
    const parsed = extractJsonFromOutput<
      LogicErrorCard[] | { logic_cards?: LogicErrorCard[]; style_cards?: StyleErrorCard[] }
    >(outputText);
    const normalizeStyleCards = (cards: StyleErrorCard[]): StyleErrorCard[] =>
      cards.map((c) => ({
        ...c,
        type: c?.type === 'GU' || c?.type === 'GỌN' ? c.type : 'T2',
      }));
    if (Array.isArray(parsed)) {
      cp.logic_cards = parsed;
    } else if (parsed && typeof parsed === 'object') {
      if (!Array.isArray(parsed.logic_cards) && !Array.isArray(parsed.style_cards)) {
        throw new Error(
          'AI trả về JSON không hợp lệ hoặc thiếu danh sách lỗi ở Bước 4 (Soi logic). Kết quả thô vẫn được giữ để kiểm tra — vui lòng chạy lại.',
        );
      }
      if (Array.isArray(parsed.logic_cards)) {
        cp.logic_cards = parsed.logic_cards;
      }
      if (Boolean(ctx.settings.mergedAuditMode) && Array.isArray(parsed.style_cards)) {
        cp.style_cards = normalizeStyleCards(parsed.style_cards);
        cp.step_statuses.step5_style_audit = 'completed';
        cp.step_outputs.step5_style_audit =
          'Đã gộp vào Bước 4 (Soi gộp B4+B5 — có thể chạy lại riêng Bước 5 nếu muốn).';
      }
    } else {
      throw new Error(
        'AI trả về JSON không hợp lệ hoặc bị cắt cụt ở Bước 4 (Soi logic). Kết quả thô vẫn được giữ để kiểm tra — vui lòng chạy lại.',
      );
    }
  } else if (stepKey === 'step5_style_audit') {
    const parsed = extractJsonFromOutput<StyleErrorCard[] | { style_cards?: StyleErrorCard[] }>(
      outputText,
    );
    const rawList = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray(parsed.style_cards)
        ? parsed.style_cards
        : null;
    if (rawList) {
      cp.style_cards = rawList.map((c) => ({
        ...c,
        type: c?.type === 'GU' || c?.type === 'GỌN' ? c.type : 'T2',
      }));
    } else {
      throw new Error(
        'AI trả về JSON không hợp lệ hoặc bị cắt cụt ở Bước 5 (Soi văn phong). Kết quả thô vẫn được giữ để kiểm tra — vui lòng chạy lại.',
      );
    }
  } else if (stepKey === 'step7_lockin') {
    const parsed = extractJsonFromOutput<LockinDelta>(outputText);
    if (!parsed || typeof parsed !== 'object') {
      throw new Error(
        'AI trả về JSON không hợp lệ hoặc bị cắt cụt ở Bước 7 (Bóc tách khóa sổ). Kết quả thô vẫn được giữ để kiểm tra — vui lòng chạy lại.',
      );
    }
    const humanText = ctx.chapter.human_final_draft?.trim()
      ? ctx.chapter.human_final_draft
      : ctx.chapter.ai_clean_draft?.trim()
        ? ctx.chapter.ai_clean_draft
        : cp.step_outputs.step3_draft || '';
    const codeBridge = computeBridgeExcerpt(humanText);

    const normalizedDelta: LockinDelta = {
      summary_short: parsed?.summary_short || ctx.chapter.summary_short || '',
      no_repeat_checklist: parsed?.no_repeat_checklist || ctx.chapter.no_repeat_checklist || '',
      // Code ALWAYS overrides bridge_excerpt with exact last 200-250 words snapped to paragraph boundary
      bridge_excerpt: codeBridge,
      ...(typeof parsed?.inworld_date === 'string' && parsed.inworld_date.trim()
        ? { inworld_date: parsed.inworld_date.trim() }
        : {}),
      ...(parsed?.new_year_age_bump === true ? { new_year_age_bump: true } : {}),
      rpg_delta: parsed?.rpg_delta ?? {},
      codex_updates: Array.isArray(parsed?.codex_updates)
        ? parsed.codex_updates.filter(
            (u) => u && typeof u.code === 'string' && u.code.trim().length > 0,
          )
        : [],
      knowledge_updates: Array.isArray(parsed?.knowledge_updates)
        ? parsed.knowledge_updates.filter(
            (u) =>
              u &&
              typeof u.secret_code === 'string' &&
              u.secret_code.trim().length > 0 &&
              typeof u.learned_by_entity === 'string' &&
              u.learned_by_entity.trim().length > 0,
          )
        : [],
      foreshadowing_updates: Array.isArray(parsed?.foreshadowing_updates)
        ? parsed.foreshadowing_updates.filter(
            (u) => u && typeof u.code === 'string' && u.code.trim().length > 0,
          )
        : [],
      arc_03_marks: Array.isArray(parsed?.arc_03_marks)
        ? parsed.arc_03_marks.filter(
            (m) =>
              m &&
              typeof m.cluster_id === 'string' &&
              m.cluster_id.trim().length > 0 &&
              typeof m.new_status === 'string' &&
              m.new_status.trim().length > 0,
          )
        : [],
      milestone_alerts: Array.isArray(parsed?.milestone_alerts) ? parsed.milestone_alerts : [],
    };
    cp.lockin_delta = verifyAndNormalizeLockinDelta(
      normalizedDelta,
      humanText,
      ctx.codexEntries,
      ctx.knowledgeMatrix,
    );
    // Mandatory Checkpoint 2 visual preview before Atomic Commit!
    pauseAtCheckpoint = 'checkpoint2_lockin';
  }

  cp.awaiting_checkpoint = pauseAtCheckpoint;
  return { checkpoint: cp, updatedChapter, pauseAtCheckpoint };
}

export interface RunStepResult {
  run: PipelineRunRecord;
  outputText: string;
  stepLog: PipelineStepLog;
  updatedChapter?: ChapterRecord;
}

/**
 * Auto-fills an empty chapter draft after Step 3 finishes so the user immediately sees
 * the draft inside the Write tab. Never overwrites existing user prose.
 */
async function maybeAutoFillChapterAfterStep3(
  ctx: PipelineExecutionContext,
  outputText: string,
): Promise<ChapterRecord | undefined> {
  const trimmedOutput = outputText.trim();
  if (!trimmedOutput) return undefined;
  if ((ctx.chapter.human_final_draft || '').trim().length > 0) return undefined;
  const updatedChapter: ChapterRecord = {
    ...ctx.chapter,
    ai_clean_draft: outputText,
    human_final_draft: outputText,
    word_count: countWords(outputText),
    bridge_excerpt: computeBridgeExcerpt(outputText),
    status: ctx.chapter.status === 'locked' ? 'locked' : 'drafting',
  };
  if (typeof ctx.adapter?.saveChapter === 'function') {
    await ctx.adapter.saveChapter(updatedChapter);
  }
  return updatedChapter;
}

export async function executePipelineStep(
  run: PipelineRunRecord,
  stepKey: PipelineStepKey,
  ctx: PipelineExecutionContext,
  signal?: AbortSignal,
): Promise<RunStepResult> {
  const stepMeta = PIPELINE_STEPS_META.find((m) => m.key === stepKey);
  const stepIndex = stepMeta?.index ?? 1;

  // Step 2 Pure-Code Alias-Regex Scan pre-check
  let aliasDetectedCodes = run.checkpoint_data.alias_detected_codes ?? [];
  let selectedCodes = run.checkpoint_data.selected_codex_codes ?? [];
  if (stepKey === 'step2_outline_audit') {
    const outlineToScan =
      run.checkpoint_data.outline_spec ?? buildFallbackOutlineFromChapter(ctx.chapter);
    aliasDetectedCodes = scanAliasesInOutline(outlineToScan, ctx.codexEntries);
    selectedCodes = Array.from(new Set([...selectedCodes, ...aliasDetectedCodes]));
  }

  const runningRun: PipelineRunRecord = {
    ...run,
    status: 'running',
    current_step: stepKey,
    checkpoint_data: {
      ...run.checkpoint_data,
      alias_detected_codes: aliasDetectedCodes,
      selected_codex_codes: selectedCodes,
      active_scene_no: ctx.sceneNo ?? run.checkpoint_data.active_scene_no ?? 1,
      awaiting_checkpoint: null,
      step_statuses: {
        ...run.checkpoint_data.step_statuses,
        [stepKey]: 'running',
      },
      step_errors: {
        ...run.checkpoint_data.step_errors,
        [stepKey]: undefined,
      },
    },
    updated_at: new Date().toISOString(),
  };
  await ctx.adapter.savePipelineRun(runningRun);

  let lastRawOutput = '';
  try {
    let outputText = '';
    let stepLog: PipelineStepLog;
    let updatedChapter: ChapterRecord | undefined;

    // -----------------------------------------------------------------------
    // STEP 6: 100% Pure-Code Deterministic + Interactive Patcher (0 Tokens)
    // -----------------------------------------------------------------------
    if (stepKey === 'step6_patch') {
      const t0 = performance.now();
      const prevHuman = (ctx.chapter.human_final_draft || '').trim();
      const prevAi = (ctx.chapter.ai_clean_draft || '').trim();
      const humanEdited = Boolean(prevHuman) && prevHuman !== prevAi;
      const sourceText = humanEdited
        ? ctx.chapter.human_final_draft
        : runningRun.checkpoint_data.step_outputs.step3_draft ||
          ctx.chapter.human_final_draft ||
          ctx.chapter.ai_clean_draft;

      const lintReport = runTier1Lint(sourceText, ctx.ruleDocs, undefined, {
        enableSystemBracketLint: ctx.project.settings?.enableSystemBracketLint ?? true,
      });
      const logicCards = runningRun.checkpoint_data.logic_cards ?? [];
      const styleCards = runningRun.checkpoint_data.style_cards ?? [];

      const hardResult = applyHardFixesWithTracking(sourceText, lintReport.matches, logicCards);
      const mergedHardSpans = hardResult.appliedSpans;
      const softCards = buildSoftFixCards(logicCards, styleCards);
      outputText = hardResult.patchedText;

      // Save patched text to chapters.ai_clean_draft (and refresh human_final_draft if empty or untouched from prior AI draft)
      const nextHumanDraft =
        !prevHuman || prevHuman === prevAi ? hardResult.patchedText : ctx.chapter.human_final_draft;

      updatedChapter = {
        ...ctx.chapter,
        ai_clean_draft: hardResult.patchedText,
        human_final_draft: nextHumanDraft,
        word_count: countWords(nextHumanDraft),
        status: 'reviewing',
      };
      await ctx.adapter.saveChapter(updatedChapter);

      stepLog = {
        step: 'step6_patch',
        provider: 'pure_code',
        model: `codePatcher (${mergedHardSpans.length} hard · ${softCards.length} soft)`,
        thinking: 'off',
        input_tokens: 0,
        cached_tokens: 0,
        cache_hit_pct: 100,
        cache_mode: 'pure_code',
        output_tokens: 0,
        est_cost_usd: 0,
        duration_ms: Math.max(1, Math.round(performance.now() - t0)),
        completed_at: new Date().toISOString(),
      };

      const completedRun: PipelineRunRecord = {
        ...runningRun,
        status: 'paused_checkpoint',
        current_step: 'step7_lockin',
        checkpoint_data: {
          ...runningRun.checkpoint_data,
          step_outputs: { ...runningRun.checkpoint_data.step_outputs, step6_patch: outputText },
          step_statuses: { ...runningRun.checkpoint_data.step_statuses, step6_patch: 'completed' },
          applied_hard_patches: mergedHardSpans,
          soft_fix_cards: softCards,
        },
        step_logs: [...runningRun.step_logs.filter((l) => l.step !== 'step6_patch'), stepLog],
        updated_at: new Date().toISOString(),
      };
      await ctx.adapter.savePipelineRun(completedRun);
      return { run: completedRun, outputText, stepLog, updatedChapter };
    }

    // -----------------------------------------------------------------------
    // STEP 3 (Scene-by-Scene Seamless Stitch Mode when running whole step)
    // -----------------------------------------------------------------------
    const outlineSpec =
      runningRun.checkpoint_data.outline_spec ?? buildFallbackOutlineFromChapter(ctx.chapter);

    const hasPartialSceneDrafts = Object.values(
      runningRun.checkpoint_data.scene_drafts ?? {},
    ).some((text) => typeof text === 'string' && text.trim().length > 0);
    const distinctSceneTones = new Set(outlineSpec.scenes.map((s) => s.tone_key).filter(Boolean));
    const shouldSplitScenes =
      runningRun.mode === 'scene_by_scene' &&
      ctx.sceneNo === undefined &&
      outlineSpec.scenes.length > 1 &&
      (distinctSceneTones.size > 1 || hasPartialSceneDrafts);

    if (stepKey === 'step3_draft' && shouldSplitScenes) {
      const slot = getStepSlot(ctx.settings, stepKey);
      let sceneDrafts: Record<number, string> = { ...(runningRun.checkpoint_data.scene_drafts ?? {}) };
      const allScenesAlreadyDrafted =
        outlineSpec.scenes.length > 0 &&
        outlineSpec.scenes.every(
          (sc) => typeof sceneDrafts[sc.scene_no] === 'string' && sceneDrafts[sc.scene_no].trim().length > 0,
        );
      if (run.checkpoint_data.step_statuses.step3_draft === 'completed' || allScenesAlreadyDrafted) {
        sceneDrafts = {};
      }
      const noteBlock = ctx.userNote?.trim()
        ? `\n\n[Ghi chú bổ sung từ tác giả cho bước này]\n${ctx.userNote.trim()}`
        : '';
      let stepThinking = '';
      let emittedAnyText = false;
      let totalIn = 0;
      let totalCached = 0;
      let totalOut = 0;
      let totalCost = 0;
      let totalMs = 0;
      let lastCacheMode: PipelineStepLog['cache_mode'] = 'none';

      const toneGroups = groupContiguousScenesByTone(outlineSpec.scenes);
      for (const group of toneGroups) {
        const pendingInGroup = group.filter(
          (sc) => !(sceneDrafts[sc.scene_no] && sceneDrafts[sc.scene_no].trim().length > 0),
        );
        // Resume support: skip groups where every scene is already completed in scene_drafts
        if (pendingInGroup.length === 0) {
          continue;
        }
        const primaryScene = pendingInGroup[0];
        const groupSceneNos = pendingInGroup.map((sc) => sc.scene_no);
        if (ctx.onChunk && emittedAnyText) {
          ctx.onChunk({ type: 'text', delta: primaryScene.scene_break === true ? '\n\n***\n\n' : '\n\n' });
        }
        const compiled = compileThreeLayerContext({
          project: ctx.project,
          ruleDocs: ctx.ruleDocs,
          codexEntries: ctx.codexEntries,
          knowledgeMatrix: ctx.knowledgeMatrix,
          rpgState: ctx.rpgState,
          activeArc: ctx.activeArc,
          chapter: ctx.chapter,
          allChapters: ctx.allChapters,
          stepKey: 'step3_draft',
          fogOfWarEnabled: ctx.settings.fogOfWarEnabled,
          priorStepOutputs: runningRun.checkpoint_data.step_outputs,
          outlineSpec,
          sceneDrafts,
          selectedCodexCodes: selectedCodes,
          pinnedCodexCodes: runningRun.checkpoint_data.pinned_codex_codes,
          excludedCodexCodes: runningRun.checkpoint_data.excluded_codex_codes,
          mode: 'scene_by_scene',
          sceneNo: primaryScene.scene_no,
          ...(groupSceneNos.length > 1 ? { sceneNos: groupSceneNos } : {}),
        });

        const res = await invokeAIProxy({
          provider: slot.provider,
          model: slot.model,
          thinkingLevel: slot.thinking,
          executionMode: ctx.settings.executionMode,
          layer1FrozenPrefix: compiled.layer1FrozenCachePrefix,
          sharedContextPrefix: compiled.sharedContextPrefix,
          layer2RoleTone: compiled.layer2RoleOrTone,
          layer3DynamicPayload: compiled.layer3SurgicalDynamicPayload + noteBlock,
          prefixCacheKey: compiled.prefixCacheKey,
          explicitCacheEnabled:
            slot.provider === 'gemini' &&
            ctx.settings.explicitGeminiCacheEnabled &&
            compiled.geminiExplicitCacheEligible,
          cacheTtlMinutes: ctx.settings.explicitCacheTtlMinutes,
          runId: runningRun.id,
          stepNumber: stepIndex,
          stepKey,
          pipelineSecret: ctx.settings.pipelineWebhookSecret,
          signal,
          onChunk: ctx.onChunk
            ? (chunk) => {
                if (chunk.type === 'thinking') {
                  stepThinking += chunk.delta;
                } else {
                  emittedAnyText = true;
                }
                ctx.onChunk?.(chunk);
              }
            : undefined,
        });

        if (res.thinking && !stepThinking) {
          stepThinking = res.thinking;
        }
        sceneDrafts[primaryScene.scene_no] = res.text.trim();
        for (const extraSc of pendingInGroup.slice(1)) {
          sceneDrafts[extraSc.scene_no] = MERGED_SCENE_SENTINEL;
        }
        totalIn += res.log.input_tokens;
        totalCached += res.log.cached_tokens;
        totalOut += res.log.output_tokens;
        totalCost += res.log.est_cost_usd;
        totalMs += res.log.duration_ms;
        lastCacheMode = res.log.cache_mode;

        // Checkpoint immediately after each tone group finishes so a later failure never loses or re-bills earlier groups
        runningRun.checkpoint_data = {
          ...runningRun.checkpoint_data,
          active_scene_no: pendingInGroup[pendingInGroup.length - 1].scene_no,
          scene_drafts: { ...sceneDrafts },
          ...(stepThinking
            ? {
                step_thinking: {
                  ...(runningRun.checkpoint_data.step_thinking ?? {}),
                  step3_draft: stepThinking,
                },
              }
            : {}),
        };
        runningRun.updated_at = new Date().toISOString();
        await ctx.adapter.savePipelineRun(runningRun);
      }

      const stitchedParts: string[] = [];
      for (let i = 0; i < outlineSpec.scenes.length; i += 1) {
        const sc = outlineSpec.scenes[i];
        const text = (sceneDrafts[sc.scene_no] || '').trim();
        if (!text || text === MERGED_SCENE_SENTINEL) continue;
        if (stitchedParts.length > 0) {
          stitchedParts.push(sc.scene_break === true ? '\n\n***\n\n' : '\n\n');
        }
        stitchedParts.push(text);
      }
      outputText = stitchedParts.join('');

      stepLog = {
        step: 'step3_draft',
        provider: slot.provider,
        model: `${slot.model} (${toneGroups.length} tone groups · ${outlineSpec.scenes.length} scenes)`,
        thinking: slot.thinking,
        input_tokens: totalIn,
        cached_tokens: totalCached,
        cache_hit_pct: totalIn > 0 ? Math.round((totalCached / totalIn) * 100) : 0,
        cache_mode: lastCacheMode,
        output_tokens: totalOut,
        est_cost_usd: Number(totalCost.toFixed(6)),
        duration_ms: totalMs,
        completed_at: new Date().toISOString(),
      };

      const completedRun: PipelineRunRecord = {
        ...runningRun,
        status: 'paused_checkpoint',
        current_step: 'step4_logic_audit',
        checkpoint_data: {
          ...runningRun.checkpoint_data,
          scene_drafts: sceneDrafts,
          pre_patch_draft: undefined,
          pre_patch_spans: [],
          step_outputs: { ...runningRun.checkpoint_data.step_outputs, step3_draft: outputText },
          step_statuses: { ...runningRun.checkpoint_data.step_statuses, step3_draft: 'completed' },
          ...(stepThinking
            ? {
                step_thinking: {
                  ...(runningRun.checkpoint_data.step_thinking ?? {}),
                  step3_draft: stepThinking,
                },
              }
            : {}),
        },
        step_logs: [...runningRun.step_logs.filter((l) => l.step !== 'step3_draft'), stepLog],
        updated_at: new Date().toISOString(),
      };
      const autoFilledChapter = await maybeAutoFillChapterAfterStep3(ctx, outputText);
      await ctx.adapter.savePipelineRun(completedRun);
      return { run: completedRun, outputText, stepLog, updatedChapter: autoFilledChapter };
    }

    // -----------------------------------------------------------------------
    // STANDARD SINGLE-TURN EXECUTION (Steps 1, 2, 3 single-scene/full, 4, 5, 7)
    // -----------------------------------------------------------------------
    // Pre-Patch (0đ): Before Step 4 sends draft to AI, auto-fix deterministic
    // 00d->00c hard errors while preserving the original snapshot for undo.
    let prePatchedHardCount = 0;
    if (stepKey === 'step4_logic_audit') {
      const rawDraft =
        runningRun.checkpoint_data.step_outputs.step3_draft ||
        ctx.chapter.human_final_draft ||
        ctx.chapter.ai_clean_draft ||
        '';
      if (rawDraft.trim()) {
        const preLint = runTier1Lint(rawDraft, ctx.ruleDocs, undefined, {
          enableSystemBracketLint: ctx.project.settings?.enableSystemBracketLint ?? true,
        });
        const prePatch = applyHardFixesWithTracking(rawDraft, preLint.matches, []);
        if (prePatch.appliedSpans.length > 0) {
          prePatchedHardCount = prePatch.appliedSpans.length;
          runningRun.checkpoint_data = {
            ...runningRun.checkpoint_data,
            pre_patch_draft: runningRun.checkpoint_data.pre_patch_draft ?? rawDraft,
            pre_patch_spans: prePatch.appliedSpans,
            step_outputs: {
              ...runningRun.checkpoint_data.step_outputs,
              step3_draft: prePatch.patchedText,
            },
          };
          runningRun.updated_at = new Date().toISOString();
          await ctx.adapter.savePipelineRun(runningRun);
        }
      }
    }

    const effectiveMode: PipelineRunMode =
      stepKey === 'step3_draft' && ctx.sceneNo === undefined ? 'full_chapter' : runningRun.mode;

    const compiled = compileThreeLayerContext({
      project: ctx.project,
      ruleDocs: ctx.ruleDocs,
      codexEntries: ctx.codexEntries,
      knowledgeMatrix: ctx.knowledgeMatrix,
      rpgState: ctx.rpgState,
      activeArc: ctx.activeArc,
      chapter: ctx.chapter,
      allChapters: ctx.allChapters,
      stepKey,
      fogOfWarEnabled: ctx.settings.fogOfWarEnabled,
      priorStepOutputs: runningRun.checkpoint_data.step_outputs,
      outlineSpec: runningRun.checkpoint_data.outline_spec,
      aliasDetectedCodes,
      sceneDrafts: runningRun.checkpoint_data.scene_drafts,
      selectedCodexCodes: selectedCodes,
      pinnedCodexCodes: runningRun.checkpoint_data.pinned_codex_codes,
      excludedCodexCodes: runningRun.checkpoint_data.excluded_codex_codes,
      mode: effectiveMode,
      sceneNo: ctx.sceneNo ?? runningRun.checkpoint_data.active_scene_no ?? 1,
      prePatchedHardCount,
      targetClusterId: runningRun.checkpoint_data.selected_cluster_id,
      mergedAuditMode: Boolean(ctx.settings.mergedAuditMode),
    });

    const slot = getStepSlot(ctx.settings, stepKey);
    const noteBlock = ctx.userNote?.trim()
      ? `\n\n[Ghi chú bổ sung từ tác giả cho bước này]\n${ctx.userNote.trim()}`
      : '';
    let stepThinking = '';
    const aiResult = await invokeAIProxy({
      provider: slot.provider,
      model: slot.model,
      thinkingLevel: slot.thinking,
      executionMode: ctx.settings.executionMode,
      layer1FrozenPrefix: compiled.layer1FrozenCachePrefix,
      sharedContextPrefix: compiled.sharedContextPrefix,
      layer2RoleTone: compiled.layer2RoleOrTone,
      layer3DynamicPayload: compiled.layer3SurgicalDynamicPayload + noteBlock,
      prefixCacheKey: compiled.prefixCacheKey,
      explicitCacheEnabled:
        slot.provider === 'gemini' &&
        ctx.settings.explicitGeminiCacheEnabled &&
        compiled.geminiExplicitCacheEligible,
      cacheTtlMinutes: ctx.settings.explicitCacheTtlMinutes,
      runId: runningRun.id,
      stepNumber: stepIndex,
      stepKey,
      pipelineSecret: ctx.settings.pipelineWebhookSecret,
      signal,
      onChunk: ctx.onChunk
        ? (chunk) => {
            if (chunk.type === 'thinking') {
              stepThinking += chunk.delta;
            }
            ctx.onChunk?.(chunk);
          }
        : undefined,
    });

    if (aiResult.thinking && !stepThinking) {
      stepThinking = aiResult.thinking;
    }
    outputText = aiResult.text;
    stepLog = aiResult.log;

    // If running a specific scene in step3_draft, record it into scene_drafts and stitch
    const nextRunBase: PipelineRunRecord = { ...runningRun };
    let hasRemainingScenes = false;
    let nextPendingSceneNo: number | undefined;
    if (stepKey === 'step3_draft' && ctx.sceneNo !== undefined) {
      const nextDrafts = { ...(runningRun.checkpoint_data.scene_drafts ?? {}), [ctx.sceneNo]: outputText };
      nextRunBase.checkpoint_data = {
        ...runningRun.checkpoint_data,
        scene_drafts: nextDrafts,
      };
      const sortedNos = Object.keys(nextDrafts)
        .map(Number)
        .sort((a, b) => a - b);
      const specScenes = runningRun.checkpoint_data.outline_spec?.scenes ?? [];
      const stitchedParts: string[] = [];
      for (const n of sortedNos) {
        const part = (nextDrafts[n] || '').trim();
        if (!part || part === MERGED_SCENE_SENTINEL) continue;
        if (stitchedParts.length > 0) {
          const meta = specScenes.find((s) => s.scene_no === n);
          stitchedParts.push(meta?.scene_break === true ? '\n\n***\n\n' : '\n\n');
        }
        stitchedParts.push(part);
      }
      outputText = stitchedParts.join('');

      const remainingScene = specScenes.find(
        (s) => !nextDrafts[s.scene_no] || !nextDrafts[s.scene_no].trim(),
      );
      if (remainingScene) {
        hasRemainingScenes = true;
        nextPendingSceneNo = remainingScene.scene_no;
      }
    }

    lastRawOutput = outputText;
    const parsedRes = applyParsedArtifactsToCheckpoint(nextRunBase, stepKey, outputText, ctx);
    if (stepThinking) {
      parsedRes.checkpoint.step_thinking = {
        ...(parsedRes.checkpoint.step_thinking ?? {}),
        [stepKey]: stepThinking,
      };
    }
    if (hasRemainingScenes) {
      parsedRes.checkpoint.step_statuses.step3_draft = 'pending';
      parsedRes.checkpoint.active_scene_no = nextPendingSceneNo;
      parsedRes.pauseAtCheckpoint = null;
      parsedRes.checkpoint.awaiting_checkpoint = null;
    } else if (stepKey === 'step3_draft') {
      parsedRes.checkpoint.pre_patch_draft = undefined;
      parsedRes.checkpoint.pre_patch_spans = [];
    }

    const step2Skipped =
      stepKey === 'step1_outline' &&
      parsedRes.checkpoint.step_statuses.step2_outline_audit === 'completed';
    const step5Merged =
      stepKey === 'step4_logic_audit' &&
      Boolean(ctx.settings.mergedAuditMode) &&
      parsedRes.checkpoint.step_statuses.step5_style_audit === 'completed';
    const nextStep = hasRemainingScenes
      ? 'step3_draft'
      : step2Skipped
        ? 'step3_draft'
        : step5Merged
          ? 'step6_patch'
          : getNextStepKey(stepKey);

    const completedRun: PipelineRunRecord = {
      ...nextRunBase,
      status:
        parsedRes.pauseAtCheckpoint || nextStep ? 'paused_checkpoint' : 'completed',
      current_step:
        parsedRes.pauseAtCheckpoint === 'checkpoint2_lockin'
          ? 'step7_lockin'
          : (nextStep ?? 'step7_lockin'),
      checkpoint_data: parsedRes.checkpoint,
      step_logs: [...runningRun.step_logs.filter((l) => l.step !== stepKey), stepLog],
      updated_at: new Date().toISOString(),
    };

    const autoFilledChapter =
      stepKey === 'step3_draft' && !hasRemainingScenes
        ? await maybeAutoFillChapterAfterStep3(ctx, outputText)
        : undefined;

    await ctx.adapter.savePipelineRun(completedRun);
    return {
      run: completedRun,
      outputText,
      stepLog,
      updatedChapter: autoFilledChapter ?? parsedRes.updatedChapter,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Lỗi không xác định khi chạy bước Agent.';
    const failedRun: PipelineRunRecord = {
      ...runningRun,
      status: 'failed',
      current_step: stepKey,
      checkpoint_data: {
        ...runningRun.checkpoint_data,
        ...(lastRawOutput
          ? {
              step_outputs: {
                ...runningRun.checkpoint_data.step_outputs,
                [stepKey]: lastRawOutput,
              },
            }
          : {}),
        step_statuses: {
          ...runningRun.checkpoint_data.step_statuses,
          [stepKey]: 'failed',
        },
        step_errors: {
          ...runningRun.checkpoint_data.step_errors,
          [stepKey]: message,
        },
      },
      updated_at: new Date().toISOString(),
    };
    await ctx.adapter.savePipelineRun(failedRun);
    throw err;
  }
}

/**
 * Section 5.1 Hybrid Manual Fallback:
 * User runs a step externally (free web chat), pastes back the output,
 * and this commits it cleanly into the checkpoint & parses all JSON contracts at $0.
 */
export async function commitExternalStepOutput(
  run: PipelineRunRecord,
  stepKey: PipelineStepKey,
  pastedText: string,
  ctx: PipelineExecutionContext,
): Promise<PipelineRunRecord> {
  const cleaned = pastedText.trim();
  const parsedRes = applyParsedArtifactsToCheckpoint(run, stepKey, cleaned, ctx);
  const step2Skipped =
    stepKey === 'step1_outline' &&
    parsedRes.checkpoint.step_statuses.step2_outline_audit === 'completed';
  const step5Merged =
    stepKey === 'step4_logic_audit' &&
    Boolean(ctx.settings.mergedAuditMode) &&
    parsedRes.checkpoint.step_statuses.step5_style_audit === 'completed';
  const nextStep = step2Skipped
    ? 'step3_draft'
    : step5Merged
      ? 'step6_patch'
      : getNextStepKey(stepKey);

  const manualLog: PipelineStepLog = {
    step: stepKey,
    provider: 'manual_paste',
    model: 'Hybrid External Paste',
    thinking: 'off',
    input_tokens: 0,
    cached_tokens: 0,
    cache_hit_pct: 100,
    cache_mode: 'manual',
    output_tokens: estimateTokensAccurate(cleaned),
    est_cost_usd: 0,
    token_source: 'estimated',
    duration_ms: 1,
    completed_at: new Date().toISOString(),
  };

  const updatedRun: PipelineRunRecord = {
    ...run,
    status: parsedRes.pauseAtCheckpoint || nextStep ? 'paused_checkpoint' : 'completed',
    current_step:
      parsedRes.pauseAtCheckpoint === 'checkpoint2_lockin'
        ? 'step7_lockin'
        : (nextStep ?? 'step7_lockin'),
    checkpoint_data: parsedRes.checkpoint,
    step_logs: [...run.step_logs.filter((l) => l.step !== stepKey), manualLog],
    updated_at: new Date().toISOString(),
  };

  await ctx.adapter.savePipelineRun(updatedRun);
  return updatedRun;
}

/**
 * Section 5.3 Step 7 — 4-Step Atomic Commit Sequence after Mandatory Checkpoint 2 Preview:
 * 1. Snapshot current codex_entries, knowledge_matrix, rpg_state, active arc_outlines -> backup_snapshots (pre_lockin_ch{N})
 * 2. Overwrite codex_entries, rpg_state, knowledge_matrix + record human_edit_diffs (retention_rate)
 * 3. Append before/after records to codex_history (02. Archive)
 * 4. Update Beat Cluster status markers inside arc_outlines (03.) + lock chapter
 */
export interface AtomicLockinResult {
  snapshot: BackupSnapshotRecord;
  updatedCodex: CodexEntry[];
  updatedKnowledge: KnowledgeMatrixEntry[];
  updatedRpg: RpgStateRecord | null;
  updatedArc: ArcOutlineRecord | null;
  updatedProject?: ProjectRecord;
  lockedChapter: ChapterRecord;
  newHistory: CodexHistoryRecord[];
  diffRecord: HumanEditDiffRecord;
  historicalMode: boolean;
}

export async function commitAtomicLockinDelta(
  delta: LockinDelta,
  ctx: PipelineExecutionContext,
): Promise<AtomicLockinResult> {
  const { adapter, project, chapter, codexEntries, knowledgeMatrix, rpgState, activeArc } = ctx;
  const now = new Date().toISOString();
  const isHistoricalChapter = chapter.chapter_num < project.current_chapter - 1;

  // 1. Atomic Pre-Lockin Backup Vault Snapshot
  const snapshot = await createAtomicBackupSnapshot(adapter, {
    projectId: project.id,
    triggerReason: `pre_lockin_ch${chapter.chapter_num}`,
    chapterNum: chapter.chapter_num,
    codexEntries,
    knowledgeMatrix,
    rpgStates: rpgState ? [rpgState] : [],
    activeArcOutline: activeArc,
    chapter,
  });

  // 2 & 3. Update codex_entries & append codex_history
  const nextCodex = structuredClone(codexEntries);
  const newHistory: CodexHistoryRecord[] = [];

  for (const cu of delta.codex_updates) {
    const cuCodeUpper = cu.code.trim().toUpperCase();
    const idx = nextCodex.findIndex((c) => c.code.trim().toUpperCase() === cuCodeUpper);
    if (idx >= 0) {
      const before = structuredClone(nextCodex[idx]);
      const preserveCurrent = isHistoricalChapter && cu.action === 'update';
      const nextCurrentState = preserveCurrent
        ? before.current_state
        : (cu.current_state ?? before.current_state);
      let nextMetadata: Record<string, unknown> = { ...(before.metadata ?? {}) };
      if (cu.current_state && cu.current_state.trim() && cu.current_state !== before.current_state) {
        const existingProgressions = getCodexProgressions(before);
        const matchIdx = existingProgressions.findIndex(
          (p) => p.chapter_num === chapter.chapter_num && (p.field ?? 'current_state') === 'current_state',
        );
        const updatedProgressions =
          matchIdx >= 0
            ? existingProgressions.map((p, i) =>
                i === matchIdx ? { ...p, note: cu.current_state!.trim() } : p,
              )
            : [
                ...existingProgressions,
                {
                  id: createUuid(),
                  chapter_num: chapter.chapter_num,
                  note: cu.current_state.trim(),
                  field: 'current_state' as const,
                  created_at: now,
                },
              ];
        nextMetadata = {
          ...nextMetadata,
          progressions: updatedProgressions,
        };
      }
      const updated: CodexEntry = {
        ...before,
        status: preserveCurrent
          ? before.status
          : cu.action === 'archive'
            ? 'archived'
            : cu.action === 'dormant'
              ? 'dormant'
              : 'active',
        current_state: nextCurrentState,
        one_line_index: cu.one_line_index ?? before.one_line_index,
        metadata: nextMetadata,
        updated_at: now,
      };
      nextCodex[idx] = updated;
      await adapter.saveCodexEntry(updated);

      const hist: CodexHistoryRecord = {
        id: createUuid(),
        project_id: project.id,
        chapter_num: chapter.chapter_num,
        entity_code: before.code,
        change_type: cu.action === 'archive' ? 'archived' : 'updated',
        before_snapshot: { current_state: before.current_state, status: before.status },
        after_snapshot: {
          current_state: preserveCurrent ? (cu.current_state ?? before.current_state) : updated.current_state,
          status: updated.status,
          ...(preserveCurrent ? { historical_milestone_only: true } : {}),
        },
        created_at: now,
      };
      await adapter.saveCodexHistory(hist);
      newHistory.push(hist);
    } else if (cu.action === 'create' && cu.name) {
      const created: CodexEntry = {
        id: createUuid(),
        project_id: project.id,
        code: cu.code.trim(),
        category: (cu.category as CodexCategory) || 'character',
        name: cu.name,
        aliases: [],
        status: 'active',
        one_line_index: cu.one_line_index || cu.current_state || cu.name,
        public_layer: cu.public_layer ?? cu.current_state ?? '',
        secret_layer: cu.secret_layer ?? '',
        voice_speech: cu.voice_speech ?? '',
        current_state: cu.current_state || '',
        metadata: {},
        updated_at: now,
      };
      nextCodex.push(created);
      await adapter.saveCodexEntry(created);

      const hist: CodexHistoryRecord = {
        id: createUuid(),
        project_id: project.id,
        chapter_num: chapter.chapter_num,
        entity_code: created.code,
        change_type: 'created',
        before_snapshot: null,
        after_snapshot: { name: created.name, current_state: created.current_state },
        created_at: now,
      };
      await adapter.saveCodexHistory(hist);
      newHistory.push(hist);
    }
  }

  // Foreshadowing updates (F-xxx)
  for (const fu of delta.foreshadowing_updates) {
    const fuCodeUpper = fu.code.trim().toUpperCase();
    const idx = nextCodex.findIndex((c) => c.code.trim().toUpperCase() === fuCodeUpper);
    if (idx >= 0) {
      const before = structuredClone(nextCodex[idx]);
      const updated: CodexEntry = {
        ...before,
        status: fu.status === 'closed' ? 'archived' : before.status,
        current_state: fu.note || before.current_state,
        metadata: { ...before.metadata, foreshadow_status: fu.status },
        updated_at: now,
      };
      nextCodex[idx] = updated;
      await adapter.saveCodexEntry(updated);

      if (fu.status === 'closed') {
        const hist: CodexHistoryRecord = {
          id: createUuid(),
          project_id: project.id,
          chapter_num: chapter.chapter_num,
          entity_code: before.code,
          change_type: 'foreshadow_closed',
          before_snapshot: { current_state: before.current_state },
          after_snapshot: { current_state: updated.current_state, status: 'closed' },
          created_at: now,
        };
        await adapter.saveCodexHistory(hist);
        newHistory.push(hist);
      }
    } else if (fu.status !== 'closed') {
      const created: CodexEntry = {
        id: createUuid(),
        project_id: project.id,
        code: fu.code.trim().toUpperCase(),
        category: 'foreshadowing',
        name: fu.code.trim().toUpperCase(),
        aliases: [],
        status: 'active',
        one_line_index: (fu.note || fu.code).slice(0, 115),
        public_layer: fu.note || '',
        secret_layer: '',
        voice_speech: '',
        current_state: fu.note || '',
        metadata: { foreshadow_status: fu.status },
        updated_at: now,
      };
      nextCodex.push(created);
      await adapter.saveCodexEntry(created);

      const hist: CodexHistoryRecord = {
        id: createUuid(),
        project_id: project.id,
        chapter_num: chapter.chapter_num,
        entity_code: created.code,
        change_type: 'created',
        before_snapshot: null,
        after_snapshot: { current_state: created.current_state, status: fu.status },
        created_at: now,
      };
      await adapter.saveCodexHistory(hist);
      newHistory.push(hist);
    }
  }

  // Knowledge Matrix updates
  const nextKnowledge = structuredClone(knowledgeMatrix);
  for (const ku of delta.knowledge_updates) {
    const kuSecretUpper = ku.secret_code.trim().toUpperCase();
    const kuEntityUpper = ku.learned_by_entity.trim().toUpperCase();
    const idx = nextKnowledge.findIndex((k) => k.secret_code.trim().toUpperCase() === kuSecretUpper);
    if (idx >= 0) {
      const km = nextKnowledge[idx];
      const alreadyKnown = km.known_by.some((k) => k.entity_code.trim().toUpperCase() === kuEntityUpper);
      const updatedKm: KnowledgeMatrixEntry = {
        ...km,
        known_by: alreadyKnown
          ? km.known_by
          : [
              ...km.known_by,
              {
                entity_code: ku.learned_by_entity.trim().toUpperCase(),
                since_chapter: ku.since_chapter || chapter.chapter_num,
                note: ku.note || `Học tại Ch.${chapter.chapter_num}`,
              },
            ],
        unknown_to: km.unknown_to.filter((u) => u.trim().toUpperCase() !== kuEntityUpper),
        updated_at: now,
      };
      nextKnowledge[idx] = updatedKm;
      await adapter.saveKnowledgeEntry(updatedKm);
    } else if (ku.fact_summary) {
      const createdKm: KnowledgeMatrixEntry = {
        id: createUuid(),
        project_id: project.id,
        secret_code: ku.secret_code.trim(),
        fact_summary: ku.fact_summary,
        known_by: [
          {
            entity_code: ku.learned_by_entity.trim().toUpperCase(),
            since_chapter: ku.since_chapter || chapter.chapter_num,
            note: ku.note || '',
          },
        ],
        unknown_to: [],
        hard_guardrail: false,
        updated_at: now,
      };
      nextKnowledge.push(createdKm);
      await adapter.saveKnowledgeEntry(createdKm);
    }
  }

  // RPG State updates (defensively coerce AI numeric strings & malformed item shapes)
  const toFiniteNumber = (val: unknown): number | null => {
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    if (typeof val === 'string') {
      const cleaned = val.trim();
      if (!cleaned) return null;
      const n = Number(cleaned);
      if (Number.isFinite(n)) return n;
    }
    return null;
  };

  let updatedRpg: RpgStateRecord | null = rpgState ? structuredClone(rpgState) : null;
  if (!isHistoricalChapter && updatedRpg && delta.rpg_delta) {
    const rd = delta.rpg_delta;
    if (typeof rd.realm === 'string' && rd.realm.trim()) {
      updatedRpg.realm = rd.realm.trim();
    }
    const nextLilithTier = toFiniteNumber(rd.lilith_tier);
    if (nextLilithTier !== null) {
      updatedRpg.lilith_tier = Math.max(0, Math.min(6, Math.round(nextLilithTier)));
    }
    if (Array.isArray(rd.techniques_add) && rd.techniques_add.length > 0) {
      const existingTechs = Array.isArray(updatedRpg.techniques) ? [...updatedRpg.techniques] : [];
      const techSet = new Set(existingTechs.map((t) => t.trim().toLowerCase()));
      for (const rawTech of rd.techniques_add) {
        if (typeof rawTech !== 'string' || !rawTech.trim()) continue;
        const cleanTech = rawTech.trim();
        if (!techSet.has(cleanTech.toLowerCase())) {
          techSet.add(cleanTech.toLowerCase());
          existingTechs.push(cleanTech);
        }
      }
      updatedRpg.techniques = existingTechs;
    }
    if (Array.isArray(rd.traits_add) && rd.traits_add.length > 0) {
      const existingTraits = Array.isArray(updatedRpg.traits) ? [...updatedRpg.traits] : [];
      const traitSet = new Set(existingTraits.map((t) => t.trim().toLowerCase()));
      for (const rawTrait of rd.traits_add) {
        if (typeof rawTrait !== 'string' || !rawTrait.trim()) continue;
        const cleanTrait = rawTrait.trim();
        if (!traitSet.has(cleanTrait.toLowerCase())) {
          traitSet.add(cleanTrait.toLowerCase());
          existingTraits.push(cleanTrait);
        }
      }
      updatedRpg.traits = existingTraits;
    }
    const explicitAge = toFiniteNumber(rd.age);
    const ageDelta = toFiniteNumber(rd.age_delta);
    if (explicitAge !== null && explicitAge > 0) {
      updatedRpg.age = Math.round(explicitAge);
    } else if (ageDelta !== null && ageDelta !== 0) {
      updatedRpg.age = Math.max(1, (Number.isFinite(updatedRpg.age) ? updatedRpg.age : 0) + Math.round(ageDelta));
    } else if (delta.new_year_age_bump === true) {
      updatedRpg.age = Math.max(1, (Number.isFinite(updatedRpg.age) ? updatedRpg.age : 0) + 1);
    }
    if (rd.stat_changes && typeof rd.stat_changes === 'object') {
      for (const [k, v] of Object.entries(rd.stat_changes)) {
        if (k === 'str' || k === 'con' || k === 'agi' || k === 'spi') {
          const deltaNum = toFiniteNumber(v);
          if (deltaNum === null) continue;
          const cap = Number.isFinite(updatedRpg.stat_caps?.current_cap)
            ? updatedRpg.stat_caps.current_cap
            : 9999;
          const base = Number.isFinite(updatedRpg.stats[k]) ? updatedRpg.stats[k] : 0;
          updatedRpg.stats[k] = Math.max(0, Math.min(cap, base + deltaNum));
        }
      }
    }
    if (Array.isArray(rd.skill_updates) && rd.skill_updates.length > 0) {
      for (const su of rd.skill_updates) {
        if (!su || typeof su.name !== 'string' || !su.name.trim()) continue;
        const cleanName = su.name.trim();
        const levelNum = toFiniteNumber(su.level);
        const progressNum = toFiniteNumber(su.progress);
        const sIdx = updatedRpg.skills.findIndex((s) => s.name === cleanName);
        if (sIdx >= 0) {
          updatedRpg.skills[sIdx] = {
            ...updatedRpg.skills[sIdx],
            level: levelNum ?? updatedRpg.skills[sIdx].level,
            progress: progressNum ?? updatedRpg.skills[sIdx].progress,
            max: typeof su.max === 'boolean' ? su.max : updatedRpg.skills[sIdx].max,
          };
        } else {
          updatedRpg.skills.push({
            name: cleanName,
            level: levelNum ?? 1,
            progress: progressNum ?? 0,
            max: typeof su.max === 'boolean' ? su.max : false,
          });
        }
      }
    }
    if (rd.currency_delta && typeof rd.currency_delta === 'object') {
      const dGold = toFiniteNumber(rd.currency_delta.gold) ?? 0;
      const dSilver = toFiniteNumber(rd.currency_delta.silver) ?? 0;
      const dCopper = toFiniteNumber(rd.currency_delta.copper) ?? 0;
      const dContrib = toFiniteNumber(rd.currency_delta.contribution) ?? 0;
      updatedRpg.currency = {
        gold: Math.max(0, (Number.isFinite(updatedRpg.currency.gold) ? updatedRpg.currency.gold : 0) + dGold),
        silver: Math.max(0, (Number.isFinite(updatedRpg.currency.silver) ? updatedRpg.currency.silver : 0) + dSilver),
        copper: Math.max(0, (Number.isFinite(updatedRpg.currency.copper) ? updatedRpg.currency.copper : 0) + dCopper),
        contribution: Math.max(
          0,
          (Number.isFinite(updatedRpg.currency.contribution) ? updatedRpg.currency.contribution : 0) + dContrib,
        ),
      };
    }
    if (Array.isArray(rd.inventory_add) && rd.inventory_add.length > 0) {
      for (const item of rd.inventory_add as Array<unknown>) {
        if (typeof item === 'string' && item.trim()) {
          updatedRpg.inventory.push({ name: item.trim(), qty: '1', location: 'person' });
        } else if (item && typeof item === 'object') {
          const obj = item as { name?: unknown; qty?: unknown; location?: unknown };
          if (typeof obj.name === 'string' && obj.name.trim()) {
            updatedRpg.inventory.push({
              name: obj.name.trim(),
              qty: typeof obj.qty === 'string' || typeof obj.qty === 'number' ? String(obj.qty) : '1',
              location: typeof obj.location === 'string' && obj.location.trim() ? obj.location.trim() : 'person',
            });
          }
        }
      }
    }
    if (Array.isArray(rd.inventory_remove) && rd.inventory_remove.length > 0) {
      const removeNames = (rd.inventory_remove as Array<unknown>)
        .map((x) => {
          if (typeof x === 'string') return x.trim().toLowerCase();
          if (x && typeof x === 'object' && typeof (x as { name?: unknown }).name === 'string') {
            return ((x as { name: string }).name).trim().toLowerCase();
          }
          return '';
        })
        .filter(Boolean);
      const removeSet = new Set(removeNames);
      if (removeSet.size > 0) {
        updatedRpg.inventory = updatedRpg.inventory.filter(
          (i) => typeof i?.name === 'string' && !removeSet.has(i.name.trim().toLowerCase()),
        );
      }
    }
    updatedRpg.chapter_num = chapter.chapter_num;
    await adapter.saveRpgState(updatedRpg);
  } else if (!isHistoricalChapter && updatedRpg && delta.new_year_age_bump === true) {
    updatedRpg.age = Math.max(1, (Number.isFinite(updatedRpg.age) ? updatedRpg.age : 0) + 1);
    updatedRpg.chapter_num = chapter.chapter_num;
    await adapter.saveRpgState(updatedRpg);
  }

  // Cast-wide +1 age sync across active/dormant characters when crossing New Year's Day
  if (!isHistoricalChapter && delta.new_year_age_bump === true) {
    for (let i = 0; i < nextCodex.length; i += 1) {
      const entry = nextCodex[i];
      if (entry.category !== 'character' || entry.status === 'archived') continue;
      const pubBump = bumpVietnameseAgeInText(entry.public_layer || '');
      const idxBump = bumpVietnameseAgeInText(entry.one_line_index || '');
      if (!pubBump.changed && !idxBump.changed) continue;
      const before = structuredClone(entry);
      const updatedEntry: CodexEntry = {
        ...entry,
        public_layer: pubBump.text,
        one_line_index: idxBump.text,
        updated_at: now,
      };
      nextCodex[i] = updatedEntry;
      await adapter.saveCodexEntry(updatedEntry);

      const ageHist: CodexHistoryRecord = {
        id: createUuid(),
        project_id: project.id,
        chapter_num: chapter.chapter_num,
        entity_code: before.code,
        change_type: 'updated',
        before_snapshot: { public_layer: before.public_layer, one_line_index: before.one_line_index },
        after_snapshot: {
          note: 'Đồng bộ +1 tuổi qua năm mới',
          public_layer: updatedEntry.public_layer,
          one_line_index: updatedEntry.one_line_index,
        },
        created_at: now,
      };
      await adapter.saveCodexHistory(ageHist);
      newHistory.push(ageHist);
    }
  }

  // Update project inworld_date if changed on non-historical chapter
  let updatedProject: ProjectRecord | undefined;
  if (!isHistoricalChapter && delta.inworld_date?.trim()) {
    updatedProject = {
      ...project,
      current_inworld_date: delta.inworld_date.trim(),
    };
    await adapter.saveProject(updatedProject);
  }

  // 4. Update Beat Cluster status markers inside active arc_outlines (03.) preserving V2 Markdown tables
  let updatedArc: ArcOutlineRecord | null = activeArc ? structuredClone(activeArc) : null;
  const validArcMarks = Array.isArray(delta.arc_03_marks)
    ? delta.arc_03_marks.filter(
        (m) =>
          m &&
          typeof m.cluster_id === 'string' &&
          m.cluster_id.trim().length > 0 &&
          typeof m.new_status === 'string' &&
          m.new_status.trim().length > 0,
      )
    : [];
  if (updatedArc && validArcMarks.length > 0) {
    updatedArc = applyArc03StatusMarks(updatedArc, validArcMarks);
    updatedArc.updated_at = now;
    await adapter.saveArcOutline(updatedArc);
  }

  // Record human_edit_diffs + lock chapter with code-computed bridge_excerpt
  const humanText = chapter.human_final_draft || '';
  const aiText = chapter.ai_clean_draft || humanText;
  const codeBridge = computeBridgeExcerpt(humanText);
  const retention = computeRetentionRate(aiText, humanText);

  const diffRecord: HumanEditDiffRecord = {
    id: createUuid(),
    project_id: project.id,
    chapter_num: chapter.chapter_num,
    ai_text: aiText.slice(0, 4000),
    human_text: humanText.slice(0, 4000),
    retention_rate: retention,
    analyzed_in_batch_id: null,
    created_at: now,
  };
  await adapter.saveHumanEditDiff(diffRecord);

  const lockedChapter: ChapterRecord = {
    ...chapter,
    summary_short: delta.summary_short || chapter.summary_short,
    no_repeat_checklist: delta.no_repeat_checklist || chapter.no_repeat_checklist,
    bridge_excerpt: codeBridge,
    word_count: countWords(humanText),
    status: 'locked',
    locked_at: now,
  };
  await adapter.saveChapter(lockedChapter);

  return {
    snapshot,
    updatedCodex: nextCodex,
    updatedKnowledge: nextKnowledge,
    updatedRpg,
    updatedArc,
    ...(updatedProject ? { updatedProject } : {}),
    lockedChapter,
    newHistory,
    diffRecord,
    historicalMode: isHistoricalChapter,
  };
}

export function summarizeRunTelemetry(run: PipelineRunRecord | null): {
  totalInputTokens: number;
  totalCachedTokens: number;
  avgCacheHitPct: number;
  totalOutputTokens: number;
  totalCostUsd: number;
  completedSteps: number;
} {
  if (!run) {
    return {
      totalInputTokens: 0,
      totalCachedTokens: 0,
      avgCacheHitPct: 0,
      totalOutputTokens: 0,
      totalCostUsd: 0,
      completedSteps: 0,
    };
  }

  let totalInputTokens = 0;
  let totalCachedTokens = 0;
  let totalOutputTokens = 0;
  let totalCostUsd = 0;

  for (const log of run.step_logs) {
    totalInputTokens += log.input_tokens;
    totalCachedTokens += log.cached_tokens;
    totalOutputTokens += log.output_tokens;
    totalCostUsd += log.est_cost_usd;
  }

  const avgCacheHitPct =
    totalInputTokens > 0 ? Math.round((totalCachedTokens / totalInputTokens) * 100) : 0;

  const completedSteps = ORDERED_STEP_KEYS.filter(
    (k) => run.checkpoint_data.step_statuses[k] === 'completed',
  ).length;

  return {
    totalInputTokens,
    totalCachedTokens,
    avgCacheHitPct,
    totalOutputTokens,
    totalCostUsd: Number(totalCostUsd.toFixed(6)),
    completedSteps,
  };
}
