import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ClipboardCopy,
  ClipboardPaste,
  Cpu,
  Eye,
  EyeOff,
  Flag,
  Layers,
  Lock,
  Pause,
  Play,
  RotateCcw,
  ShieldBan,
  StepForward,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import { formatVnd } from '../../engines/aiClient';
import { compileThreeLayerContext } from '../../engines/contextCompiler';
import { getStepSlot, summarizeRunTelemetry } from '../../engines/pipelineEngine';
import { PIPELINE_STEPS_META } from '../../storage/pipelineMeta';
import type {
  AIProvider,
  ArcOutlineRecord,
  ChapterRecord,
  CodexEntry,
  KnowledgeMatrixEntry,
  ProjectRecord,
  RoutingMode,
  RpgStateRecord,
  RuleDocRecord,
  StudioSettings,
  ThinkingLevel,
} from '../../types/database';
import type {
  AppliedHardPatchSpan,
  InteractiveSoftFixCard,
  LockinDelta,
  PipelineRunMode,
  PipelineRunRecord,
  PipelineStepKey,
} from '../../types/pipeline';

interface AgentSheetProps {
  project: ProjectRecord;
  chapter: ChapterRecord;
  allChapters: ChapterRecord[];
  activeArc: ArcOutlineRecord | null;
  ruleDocs: RuleDocRecord[];
  codexEntries: CodexEntry[];
  knowledgeMatrix: KnowledgeMatrixEntry[];
  rpgState: RpgStateRecord | null;
  settings: StudioSettings;
  activeRun: PipelineRunRecord | null;
  isRunning: boolean;
  onChangeMode: (mode: PipelineRunMode) => void;
  onToggleFogOfWar: () => void;
  onToggleCheckpoint1: () => void;
  onToggleFastOutline?: () => void;
  onUpdateSettings: (next: StudioSettings) => Promise<void>;
  onRunOrResume: () => Promise<void>;
  onRunSingleStep: (stepKey: PipelineStepKey, sceneNo?: number) => Promise<void>;
  onPasteExternalOutput: (stepKey: PipelineStepKey, pastedText: string) => Promise<void>;
  onPauseRun: () => void;
  onResetRun: () => Promise<void>;
  onCommitProseToCanvas: (text: string) => Promise<void>;
  onUndoHardPatch: (span: AppliedHardPatchSpan) => Promise<void>;
  onRespondSoftFix: (card: InteractiveSoftFixCard, decision: 'accepted' | 'rejected') => Promise<void>;
  onAcceptAllSoftFixes: () => Promise<void>;
  onCommitLockinDelta: (delta: LockinDelta) => Promise<void>;
}

export const AgentSheet: React.FC<AgentSheetProps> = ({
  project,
  chapter,
  allChapters,
  activeArc,
  ruleDocs,
  codexEntries,
  knowledgeMatrix,
  rpgState,
  settings,
  activeRun,
  isRunning,
  onChangeMode,
  onToggleFogOfWar,
  onToggleCheckpoint1,
  onToggleFastOutline,
  onUpdateSettings,
  onRunOrResume,
  onRunSingleStep,
  onPasteExternalOutput,
  onPauseRun,
  onResetRun,
  onCommitProseToCanvas,
  onUndoHardPatch,
  onRespondSoftFix,
  onAcceptAllSoftFixes,
  onCommitLockinDelta,
}) => {
  const [selectedStep, setSelectedStep] = useState<PipelineStepKey>(
    activeRun?.current_step ?? 'step3_draft',
  );
  const [selectedSceneNo, setSelectedSceneNo] = useState<number>(
    activeRun?.checkpoint_data.active_scene_no ?? 1,
  );
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [showModelMatrix, setShowModelMatrix] = useState(false);
  const [showPromptModal, setShowPromptModal] = useState(false);
  const [showStepTelemetry, setShowStepTelemetry] = useState(false);
  const [pasteDraft, setPasteDraft] = useState('');
  const [committingDelta, setCommittingDelta] = useState(false);

  const activeMode = activeRun?.mode ?? settings.pipelineMode;
  const outlineSpec = activeRun?.checkpoint_data.outline_spec ?? null;
  const sceneCount = outlineSpec?.scenes.length || chapter.outline_json?.scene_cards?.length || 1;
  const telemetry = useMemo(() => summarizeRunTelemetry(activeRun), [activeRun]);

  const compiledPreview = useMemo(
    () =>
      compileThreeLayerContext({
        project,
        ruleDocs,
        codexEntries,
        knowledgeMatrix,
        rpgState,
        activeArc,
        chapter,
        allChapters,
        stepKey: selectedStep,
        fogOfWarEnabled: settings.fogOfWarEnabled,
        priorStepOutputs: activeRun?.checkpoint_data.step_outputs ?? {},
        outlineSpec,
        aliasDetectedCodes: activeRun?.checkpoint_data.alias_detected_codes ?? [],
        sceneDrafts: activeRun?.checkpoint_data.scene_drafts ?? {},
        selectedCodexCodes: activeRun?.checkpoint_data.selected_codex_codes,
        mode: activeMode,
        sceneNo: selectedSceneNo,
      }),
    [
      project,
      ruleDocs,
      codexEntries,
      knowledgeMatrix,
      rpgState,
      activeArc,
      chapter,
      allChapters,
      selectedStep,
      settings.fogOfWarEnabled,
      activeMode,
      selectedSceneNo,
      activeRun,
      outlineSpec,
    ],
  );

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(compiledPreview.fullPromptText);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 1800);
    } catch {
      // Clipboard blocked fallback ignored
    }
  };

  const handleApplyExternalPaste = async () => {
    if (!pasteDraft.trim()) return;
    await onPasteExternalOutput(selectedStep, pasteDraft);
    setPasteDraft('');
    setShowPasteBox(false);
  };

  const selectedOutput = activeRun?.checkpoint_data.step_outputs[selectedStep] ?? '';
  const selectedError = activeRun?.checkpoint_data.step_errors?.[selectedStep];
  const selectedLog = activeRun?.step_logs.find((l) => l.step === selectedStep);
  const selectedMeta = PIPELINE_STEPS_META.find((m) => m.key === selectedStep);
  const selectedSlot = getStepSlot(settings, selectedStep);
  const fow = compiledPreview.fogOfWarReport;

  const hardPatches = activeRun?.checkpoint_data.applied_hard_patches ?? [];
  const softCards = activeRun?.checkpoint_data.soft_fix_cards ?? [];
  const pendingSoftCount = softCards.filter((c) => c.status === 'pending').length;
  const lockinDelta = activeRun?.checkpoint_data.lockin_delta ?? null;

  const thinkingLabelMap: Record<ThinkingLevel, string> = {
    off: 'Tắt',
    minimal: 'Rất nhẹ',
    low: 'Nhẹ',
    medium: 'Vừa',
    high: 'Sâu',
    on: 'Bật (Sâu)',
  };

  const softStatusLabel: Record<InteractiveSoftFixCard['status'], string> = {
    pending: 'Chờ duyệt',
    accepted: 'Đã chấp nhận',
    rejected: 'Đã bỏ qua',
  };

  const cacheGroupViLabel: Record<string, string> = {
    A: 'Nhóm đệm A · Lập dàn ý & Soi logic (Bước 1, 2, 4)',
    B: 'Nhóm đệm B · Viết bản thảo (Bước 3)',
    C: 'Nhóm đệm C · Soi văn phong (Bước 5)',
    D: 'Nhóm đệm D · Khóa sổ chương (Bước 7)',
    PURE_CODE: 'Bộ xử lý tự động trên máy (Bước 6)',
  };

  return (
    <div className="space-y-4">
      {/* Mode, Trạm dừng 1, Cấu hình AI & Lọc góc nhìn */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center p-0.5 rounded-xl bg-neutral-100 dark:bg-[#141720] border border-neutral-200 dark:border-[#242934]">
          {(
            [
              { id: 'scene_by_scene', label: 'Viết từng cảnh' },
              { id: 'full_chapter', label: 'Viết cả chương' },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onChangeMode(m.id)}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                activeMode === m.id
                  ? 'bg-white dark:bg-[#232836] text-neutral-950 dark:text-[#F7F4EC] shadow-sm'
                  : 'text-neutral-500 dark:text-[#8E95A2]'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleCheckpoint1}
            className={`inline-flex items-center gap-1.5 min-h-[38px] px-2.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
              settings.checkpoint1PauseEnabled
                ? 'border-[#C89B54]/60 bg-[#C89B54]/10 text-[#9A6B26] dark:text-[#D4A359]'
                : 'border-neutral-200 dark:border-[#272D3B] text-neutral-500 dark:text-[#8E95A2]'
            }`}
            title="Dừng tại Trạm dừng 1 sau Bước 2 để duyệt dàn ý trước khi AI viết"
          >
            <Flag className="w-3.5 h-3.5" />
            <span>Trạm dừng 1: {settings.checkpoint1PauseEnabled ? 'Bật' : 'Tắt'}</span>
          </button>

          {onToggleFastOutline && (
            <button
              type="button"
              onClick={onToggleFastOutline}
              className={`inline-flex items-center gap-1.5 min-h-[38px] px-2.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                settings.fastOutlineMode
                  ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-neutral-200 dark:border-[#272D3B] text-neutral-500 dark:text-[#8E95A2]'
              }`}
              title="Gộp Bước 1 + Bước 2 thành 1 lượt gọi AI (tự nạp nhánh 00b., 00c. và quét alias bằng code)"
            >
              <span>Dàn ý 1 lượt: {settings.fastOutlineMode ? 'Bật' : 'Tắt'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowModelMatrix((v) => !v)}
            className={`inline-flex items-center gap-1.5 min-h-[38px] px-2.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
              showModelMatrix
                ? 'border-[#C89B54] bg-[#C89B54]/15 text-[#9A6B26] dark:text-[#E2B467]'
                : 'border-neutral-200 dark:border-[#272D3B] text-neutral-600 dark:text-[#A6ADB9]'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            <span>{settings.routingMode === 'per_stage' ? 'Theo từng bước' : 'Dùng chung'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleFogOfWar}
            className={`inline-flex items-center gap-1.5 min-h-[38px] px-2.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
              settings.fogOfWarEnabled
                ? 'border-[#C89B54]/60 bg-[#C89B54]/10 text-[#9A6B26] dark:text-[#D4A359]'
                : 'border-neutral-200 dark:border-[#272D3B] text-neutral-500'
            }`}
            title="Chặn bí mật nhân vật góc nhìn chưa biết theo Ma trận nhận thức"
          >
            <EyeOff className="w-3.5 h-3.5" />
            <span>
              Lọc góc nhìn {settings.fogOfWarEnabled ? `(${fow.strippedSecrets.length})` : 'Tắt'}
            </span>
          </button>
        </div>
      </div>

      {/* Inline Model & Thinking Matrix Selector */}
      {showModelMatrix && (
        <div className="rounded-2xl border border-[#C89B54]/45 bg-white dark:bg-[#12151D] p-3.5 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-display text-sm font-semibold text-neutral-900 dark:text-[#F3F0E8]">
              Mô hình AI &amp; Mức suy luận
            </span>
            <div className="flex items-center p-0.5 rounded-xl bg-neutral-100 dark:bg-[#161A24] border border-neutral-200 dark:border-[#242934]">
              {(
                [
                  { id: 'global', label: 'Dùng chung' },
                  { id: 'per_stage', label: 'Theo từng bước' },
                ] as Array<{ id: RoutingMode; label: string }>
              ).map((rm) => (
                <button
                  key={rm.id}
                  type="button"
                  onClick={() => onUpdateSettings({ ...settings, routingMode: rm.id })}
                  className={`min-h-[32px] px-3 rounded-lg text-xs font-medium cursor-pointer ${
                    settings.routingMode === rm.id
                      ? 'bg-white dark:bg-[#232836] text-neutral-950 dark:text-[#F7F4EC] shadow-xs'
                      : 'text-neutral-500 dark:text-[#8E95A2]'
                  }`}
                >
                  {rm.label}
                </button>
              ))}
            </div>
          </div>

          {settings.routingMode === 'global' ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                value={settings.aiProvider}
                onChange={(e) => {
                  const nextProv = e.target.value as AIProvider;
                  onUpdateSettings({
                    ...settings,
                    aiProvider: nextProv,
                    thinkingLevel: nextProv === 'deepseek' ? 'off' : 'medium',
                  });
                }}
                className="min-h-[38px] px-2.5 rounded-xl border border-neutral-200 dark:border-[#262C3A] bg-neutral-50 dark:bg-[#0D1016] text-xs"
              >
                <option value="gemini">Gemini</option>
                <option value="deepseek">DeepSeek</option>
              </select>
              {settings.aiProvider === 'gemini' ? (
                <select
                  value={settings.geminiModel}
                  onChange={(e) => onUpdateSettings({ ...settings, geminiModel: e.target.value })}
                  className="min-h-[38px] px-2.5 rounded-xl border border-neutral-200 dark:border-[#262C3A] bg-neutral-50 dark:bg-[#0D1016] text-xs font-mono"
                >
                  <option value="gemini-helium">gemini-helium</option>
                  <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite</option>
                </select>
              ) : (
                <select
                  value={settings.deepseekModel}
                  onChange={(e) => onUpdateSettings({ ...settings, deepseekModel: e.target.value })}
                  className="min-h-[38px] px-2.5 rounded-xl border border-neutral-200 dark:border-[#262C3A] bg-neutral-50 dark:bg-[#0D1016] text-xs font-mono"
                >
                  <option value="deepseek-chat">deepseek-chat</option>
                  <option value="deepseek-reasoner">deepseek-reasoner</option>
                </select>
              )}
              <select
                value={settings.thinkingLevel}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    thinkingLevel: e.target.value as ThinkingLevel,
                    deepseekModel:
                      settings.aiProvider === 'deepseek'
                        ? e.target.value === 'on'
                          ? 'deepseek-reasoner'
                          : 'deepseek-chat'
                        : settings.deepseekModel,
                  })
                }
                className="min-h-[38px] px-2.5 rounded-xl border border-neutral-200 dark:border-[#262C3A] bg-neutral-50 dark:bg-[#0D1016] text-xs"
              >
                {settings.aiProvider === 'deepseek' ? (
                  <>
                    <option value="off">Mức suy luận: Tắt (nhanh)</option>
                    <option value="on">Mức suy luận: Sâu</option>
                  </>
                ) : (
                  <>
                    <option value="off">Mức suy luận: Tắt</option>
                    <option value="low">Mức suy luận: Nhẹ</option>
                    <option value="medium">Mức suy luận: Vừa</option>
                    <option value="high">Mức suy luận: Sâu</option>
                  </>
                )}
              </select>
            </div>
          ) : (
            <div className="space-y-1.5">
              {PIPELINE_STEPS_META.filter((s) => !s.isPureCode).map((step) => {
                const slot = getStepSlot(settings, step.key);
                const updateSlot = (patch: Partial<typeof slot>) => {
                  const merged = { ...slot, ...patch };
                  if (merged.provider === 'deepseek') {
                    if (patch.model === 'deepseek-reasoner') {
                      merged.thinking = 'on';
                      merged.model = 'deepseek-reasoner';
                    } else if (patch.model === 'deepseek-chat') {
                      merged.thinking = 'off';
                      merged.model = 'deepseek-chat';
                    } else {
                      merged.thinking = merged.thinking === 'on' || merged.thinking === 'high' ? 'on' : 'off';
                      merged.model = merged.thinking === 'on' ? 'deepseek-reasoner' : 'deepseek-chat';
                    }
                  } else if (merged.model.startsWith('deepseek')) {
                    merged.model = 'gemini-helium';
                    merged.thinking = 'medium';
                  }
                  onUpdateSettings({
                    ...settings,
                    stepModelMatrix: {
                      ...settings.stepModelMatrix,
                      [step.key]: merged,
                    },
                  });
                };
                return (
                  <div
                    key={step.key}
                    className="grid grid-cols-12 gap-1.5 items-center text-[11px]"
                  >
                    <span className="col-span-3 truncate text-neutral-700 dark:text-[#D5D0C5]">
                      B{step.index} {step.shortLabel}
                    </span>
                    <select
                      value={slot.provider}
                      onChange={(e) => updateSlot({ provider: e.target.value as AIProvider })}
                      className="col-span-3 min-h-[34px] px-1.5 rounded-lg border border-neutral-200 dark:border-[#262C3A] bg-neutral-50 dark:bg-[#0D1016]"
                    >
                      <option value="gemini">Gemini</option>
                      <option value="deepseek">DeepSeek</option>
                    </select>
                    <select
                      value={slot.model}
                      onChange={(e) => updateSlot({ model: e.target.value })}
                      className="col-span-3 min-h-[34px] px-1.5 rounded-lg border border-neutral-200 dark:border-[#262C3A] bg-neutral-50 dark:bg-[#0D1016] font-mono"
                    >
                      {slot.provider === 'gemini' ? (
                        <>
                          <option value="gemini-helium">helium</option>
                          <option value="gemini-3.5-flash-lite">flash-lite</option>
                        </>
                      ) : (
                        <>
                          <option value="deepseek-chat">chat</option>
                          <option value="deepseek-reasoner">reasoner</option>
                        </>
                      )}
                    </select>
                    <select
                      value={slot.thinking}
                      onChange={(e) => updateSlot({ thinking: e.target.value as ThinkingLevel })}
                      className="col-span-3 min-h-[34px] px-1.5 rounded-lg border border-neutral-200 dark:border-[#262C3A] bg-neutral-50 dark:bg-[#0D1016]"
                    >
                      {slot.provider === 'deepseek' ? (
                        <>
                          <option value="off">Tắt</option>
                          <option value="on">Sâu</option>
                        </>
                      ) : (
                        <>
                          <option value="off">Tắt</option>
                          <option value="low">Nhẹ</option>
                          <option value="medium">Vừa</option>
                          <option value="high">Sâu</option>
                        </>
                      )}
                    </select>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Thống kê chi phí & Tỷ lệ tiết kiệm bộ nhớ đệm */}
      <div className="rounded-2xl border border-neutral-200 dark:border-[#232836] bg-white dark:bg-[#12151D] px-4 py-3 space-y-2.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 tabular-nums text-neutral-600 dark:text-[#A6ADB9]">
            <span className="text-neutral-900 dark:text-[#F3F0E8] font-semibold">
              {telemetry.completedSteps}/7 bước
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-emerald-700 dark:text-emerald-400">
              Tiết kiệm đệm {telemetry.avgCacheHitPct}%
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">
              {telemetry.totalInputTokens.toLocaleString('vi-VN')} vào /{' '}
              {telemetry.totalCachedTokens.toLocaleString('vi-VN')} đệm /{' '}
              {telemetry.totalOutputTokens.toLocaleString('vi-VN')} ra
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-[#9A6B26] dark:text-[#D4A359] font-mono font-semibold">
              ${telemetry.totalCostUsd.toFixed(4)} ({formatVnd(telemetry.totalCostUsd)})
            </span>
            {compiledPreview.cacheGroup !== 'PURE_CODE' && (
              <>
                <span aria-hidden="true">·</span>
                <span
                  className="px-1.5 py-0.5 rounded font-mono bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25"
                  title="Mã băm 8 ký tự của Tầng 1 Bộ nhớ đệm cố định — giữ nguyên xuyên suốt cả chặng"
                >
                  Mã đệm #{compiledPreview.prefixHash}
                </span>
              </>
            )}
          </div>
          {(activeRun?.step_logs.length ?? 0) > 0 && (
            <button
              type="button"
              onClick={() => setShowStepTelemetry((v) => !v)}
              className="text-[11px] text-[#9A6B26] dark:text-[#D4A359] hover:underline cursor-pointer"
            >
              {showStepTelemetry ? 'Ẩn thống kê bước' : `Thống kê chi phí (${activeRun?.step_logs.length})`}
            </button>
          )}
        </div>

        {showStepTelemetry && activeRun && activeRun.step_logs.length > 0 && (
          <div className="pt-2 border-t border-neutral-100 dark:border-[#1E222E] overflow-x-auto">
            <table className="w-full text-left font-mono tabular-nums text-[11px]">
              <thead className="text-neutral-400 dark:text-[#7E8594] font-sans">
                <tr>
                  <th className="py-1 pr-2 font-medium">Bước</th>
                  <th className="py-1 pr-2 font-medium">Tỷ lệ tiết kiệm</th>
                  <th className="py-1 pr-2 font-medium">Vào / Đệm / Ra</th>
                  <th className="py-1 text-right font-medium">Chi phí (USD / VNĐ)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-[#1E222E] text-neutral-700 dark:text-[#D5D0C5]">
                {activeRun.step_logs.map((log, i) => (
                  <tr key={`${log.step}-${i}`}>
                    <td className="py-1 pr-2">{log.step.replace('step', 'B')}</td>
                    <td className="py-1 pr-2 text-emerald-700 dark:text-emerald-400">
                      {log.cache_hit_pct}%
                    </td>
                    <td className="py-1 pr-2">
                      {log.input_tokens.toLocaleString('vi-VN')} /{' '}
                      {log.cached_tokens.toLocaleString('vi-VN')} /{' '}
                      {log.output_tokens.toLocaleString('vi-VN')}
                    </td>
                    <td className="py-1 text-right text-[#9A6B26] dark:text-[#D4A359]">
                      ${log.est_cost_usd.toFixed(4)}{' '}
                      <span className="text-neutral-400">({formatVnd(log.est_cost_usd)})</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Trạm dừng 1 Banner (after Step 2 Outline Audit) */}
      {activeRun?.checkpoint_data.awaiting_checkpoint === 'checkpoint1_outline' && outlineSpec && (
        <div className="rounded-2xl border border-[#C89B54] bg-[#C89B54]/10 p-4 space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-sm font-semibold text-neutral-900 dark:text-[#F3F0E8]">
              Trạm dừng 1 · Duyệt Dàn Ý Trước Khi Viết
            </span>
            <button
              type="button"
              disabled={isRunning}
              onClick={() => onRunSingleStep('step3_draft')}
              className="min-h-[36px] px-3 rounded-xl bg-[#C89B54] text-[#0E1014] font-semibold cursor-pointer"
            >
              Duyệt &amp; Chạy Bước 3
            </button>
          </div>
          <p className="text-neutral-700 dark:text-[#D5D0C5]">{outlineSpec.chapter_goal}</p>
          {activeRun.checkpoint_data.alias_detected_codes &&
            activeRun.checkpoint_data.alias_detected_codes.length > 0 && (
              <div className="text-[11px] font-mono text-[#9A6B26] dark:text-[#D4A359]">
                Quét biệt danh bổ sung: {activeRun.checkpoint_data.alias_detected_codes.join(', ')}
              </div>
            )}
          <div className="space-y-1.5">
            {outlineSpec.scenes.map((sc) => (
              <div
                key={sc.scene_no}
                className="rounded-xl bg-white/80 dark:bg-[#12151D] border border-neutral-200/80 dark:border-[#232836] p-2.5 space-y-1"
              >
                <div className="flex items-center justify-between font-mono text-[11px] text-neutral-500">
                  <span>
                    Cảnh {sc.scene_no} · {sc.tone_key} · Góc nhìn {sc.pov_code}
                  </span>
                  <span>{sc.codex_codes.join(', ')}</span>
                </div>
                {sc.beats.map((b, i) => (
                  <div key={i} className="text-neutral-800 dark:text-[#EAE6DD]">
                    <span className="font-mono text-[10px] text-[#9A6B26] dark:text-[#D4A359] mr-1.5">
                      [{b.speed}]
                    </span>
                    {b.text}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Primary Action Bar + Manual Paste-Back */}
      <div className="flex flex-wrap items-center gap-2">
        {isRunning ? (
          <button
            type="button"
            onClick={onPauseRun}
            className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-amber-600 text-white text-xs font-semibold cursor-pointer"
          >
            <Pause className="w-4 h-4" />
            <span>Dừng tại trạm</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onRunOrResume}
            className="flex-1 min-w-full sm:min-w-0 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-[#C89B54] text-[#0E1014] text-xs font-semibold hover:bg-[#d5a962] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Play className="w-4 h-4" />
            <span>
              {activeRun && telemetry.completedSteps > 0
                ? `Chạy tiếp từ Bước ${
                    PIPELINE_STEPS_META.find((m) => m.key === activeRun.current_step)?.index ?? ''
                  }`
                : 'Chạy Trợ lý tự động 7 bước'}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setShowPromptModal(true)}
          className="min-h-[44px] inline-flex items-center gap-1.5 px-3 rounded-xl border border-neutral-200 dark:border-[#272D3B] text-xs font-medium text-neutral-700 dark:text-[#D5D0C5] hover:border-[#C89B54] cursor-pointer"
        >
          <Eye className="w-4 h-4" />
          <span>Xem lệnh AI</span>
        </button>

        <button
          type="button"
          onClick={handleCopyPrompt}
          className="min-h-[44px] inline-flex items-center gap-1.5 px-3 rounded-xl border border-neutral-200 dark:border-[#272D3B] text-xs font-medium text-neutral-700 dark:text-[#D5D0C5] hover:border-[#C89B54] cursor-pointer"
        >
          {copiedPrompt ? (
            <Check className="w-4 h-4 text-emerald-500" />
          ) : (
            <ClipboardCopy className="w-4 h-4" />
          )}
          <span>{copiedPrompt ? 'Đã chép' : 'Chép lệnh'}</span>
        </button>

        <button
          type="button"
          onClick={() => setShowPasteBox((v) => !v)}
          className={`min-h-[44px] inline-flex items-center gap-1.5 px-3 rounded-xl border text-xs font-medium cursor-pointer ${
            showPasteBox
              ? 'border-[#C89B54] bg-[#C89B54]/12 text-[#9A6B26] dark:text-[#E2B467]'
              : 'border-neutral-200 dark:border-[#272D3B] text-neutral-700 dark:text-[#D5D0C5]'
          }`}
        >
          <ClipboardPaste className="w-4 h-4" />
          <span>Dán kết quả ngoài</span>
        </button>

        <button
          type="button"
          onClick={onResetRun}
          className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-neutral-200 dark:border-[#272D3B] text-neutral-500 hover:text-neutral-900 dark:hover:text-[#F3F0E8] cursor-pointer"
          aria-label="Đặt lại phiên chạy trợ lý"
          title="Đặt lại phiên chạy trợ lý"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>

      {/* Chế độ dán kết quả chạy ngoài */}
      {showPasteBox && (
        <div className="rounded-2xl border border-[#C89B54]/60 bg-white dark:bg-[#141720] p-3.5 space-y-2.5 text-xs">
          <div className="font-medium text-neutral-900 dark:text-[#F3F0E8]">
            Chế độ thủ công · Dán kết quả chạy ngoài cho {selectedMeta?.title ?? selectedStep} (0đ)
          </div>
          <textarea
            rows={5}
            value={pasteDraft}
            onChange={(e) => setPasteDraft(e.target.value)}
            placeholder="Dán kết quả dàn ý / thẻ soi lỗi / biến động khóa sổ hoặc văn xuôi Bước 3 tại đây..."
            className="w-full rounded-xl border border-neutral-200 dark:border-[#262B38] bg-neutral-50 dark:bg-[#0D1016] p-2.5 text-xs font-mono"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowPasteBox(false)}
              className="min-h-[38px] px-3 rounded-xl text-neutral-500 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={!pasteDraft.trim()}
              onClick={handleApplyExternalPaste}
              className="min-h-[38px] px-4 rounded-xl bg-[#C89B54] text-[#0E1014] font-semibold disabled:opacity-40 cursor-pointer"
            >
              Lưu vào Trạm dừng &amp; Tiếp tục
            </button>
          </div>
        </div>
      )}

      {/* 7-Step Selector Strip */}
      <div className="grid grid-cols-7 gap-1">
        {PIPELINE_STEPS_META.map((step) => {
          const st = activeRun?.checkpoint_data.step_statuses[step.key] ?? 'pending';
          const isSelected = selectedStep === step.key;
          return (
            <button
              key={step.key}
              type="button"
              onClick={() => setSelectedStep(step.key)}
              className={`min-h-[52px] rounded-xl border p-1 flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                isSelected
                  ? 'border-[#C89B54] bg-[#C89B54]/15 text-[#9A6B26] dark:text-[#E2B467]'
                  : st === 'completed'
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : st === 'failed'
                      ? 'border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400'
                      : 'border-neutral-200 dark:border-[#232836] bg-white dark:bg-[#12151D] text-neutral-500 dark:text-[#8E95A2]'
              }`}
            >
              <span className="font-mono text-[11px] font-semibold">B{step.index}</span>
              <span className="text-[9px] leading-tight truncate max-w-full">{step.shortLabel}</span>
            </button>
          );
        })}
      </div>

      {/* Selected Step Inspector */}
      {selectedMeta && (
        <section className="rounded-2xl border border-neutral-200 dark:border-[#232836] bg-white dark:bg-[#12151D] p-4 space-y-3.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-semibold text-neutral-900 dark:text-[#F3F0E8]">
                {selectedMeta.title}
              </h3>
              <p className="text-xs text-neutral-500 dark:text-[#8E95A2] mt-0.5">
                {selectedMeta.description}
              </p>
              <div className="mt-1.5 text-[11px] text-neutral-500 dark:text-[#8E95A2]">
                {selectedMeta.isPureCode
                  ? 'Bộ xử lý tự động trên máy · Không tốn phí AI (0đ)'
                  : `${
                      settings.routingMode === 'per_stage' ? 'Theo từng bước' : 'Dùng chung'
                    } · ${selectedSlot.provider} · ${selectedSlot.model} · Suy luận: ${
                      thinkingLabelMap[selectedSlot.thinking] ?? selectedSlot.thinking
                    }`}
              </div>
            </div>

            <button
              type="button"
              disabled={isRunning}
              onClick={() =>
                onRunSingleStep(
                  selectedStep,
                  selectedStep === 'step3_draft' && activeMode === 'scene_by_scene'
                    ? selectedSceneNo
                    : undefined,
                )
              }
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border border-[#C89B54]/60 text-xs font-medium text-[#9A6B26] dark:text-[#D4A359] hover:bg-[#C89B54]/10 disabled:opacity-50 cursor-pointer"
            >
              <StepForward className="w-3.5 h-3.5" />
              <span>
                {selectedStep === 'step3_draft' && activeMode === 'scene_by_scene'
                  ? `Chạy Cảnh ${selectedSceneNo}`
                  : 'Chạy bước này'}
              </span>
            </button>
          </div>

          {/* Group B Scene-by-Scene Selector */}
          {selectedStep === 'step3_draft' && activeMode === 'scene_by_scene' && sceneCount > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {Array.from({ length: sceneCount }, (_, idx) => idx + 1).map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => setSelectedSceneNo(num)}
                  className={`min-h-[34px] px-3 rounded-xl border text-xs font-medium cursor-pointer ${
                    selectedSceneNo === num
                      ? 'border-[#C89B54] bg-[#C89B54]/15 text-[#9A6B26] dark:text-[#E2B467]'
                      : 'border-neutral-200 dark:border-[#262B38] text-neutral-500 dark:text-[#8E95A2]'
                  }`}
                >
                  Cảnh {num} {activeRun?.checkpoint_data.scene_drafts?.[num] ? '✓' : ''}
                </button>
              ))}
            </div>
          )}

          {/* Bộ biên dịch ngữ cảnh 3 tầng & Rào chắn */}
          {compiledPreview.cacheGroup !== 'PURE_CODE' && (
            <div className="rounded-xl border border-neutral-200/80 dark:border-[#222735] bg-neutral-50/70 dark:bg-[#0D1016] p-3 space-y-2 text-[11px]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-neutral-800 dark:text-[#EAE6DD]">
                  <Layers className="w-3.5 h-3.5 text-[#C89B54]" />
                  <span>
                    {cacheGroupViLabel[compiledPreview.cacheGroup] ?? compiledPreview.cacheGroupLabel}
                  </span>
                </span>
                <span className="font-mono text-neutral-500 dark:text-[#8E95A2]">
                  Mã đệm #{compiledPreview.prefixHash}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 tabular-nums">
                <div className="rounded-lg bg-white dark:bg-[#141720] border border-neutral-200/70 dark:border-[#222735] p-2">
                  <div className="text-[10px] text-neutral-400">Tầng 1 · Bộ nhớ đệm cố định</div>
                  <div className="font-mono font-semibold text-neutral-900 dark:text-[#F3F0E8]">
                    ~{compiledPreview.estimatedLayer1Tokens.toLocaleString('vi-VN')}
                  </div>
                </div>
                <div className="rounded-lg bg-white dark:bg-[#141720] border border-neutral-200/70 dark:border-[#222735] p-2">
                  <div className="text-[10px] text-neutral-400">Tầng 2 · Vai trò / Tông giọng</div>
                  <div className="font-mono font-semibold text-neutral-900 dark:text-[#F3F0E8]">
                    ~{compiledPreview.estimatedLayer2Tokens.toLocaleString('vi-VN')}
                  </div>
                </div>
                <div className="rounded-lg bg-white dark:bg-[#141720] border border-neutral-200/70 dark:border-[#222735] p-2">
                  <div className="text-[10px] text-neutral-400">Tầng 3 · Dữ liệu chương động</div>
                  <div className="font-mono font-semibold text-neutral-900 dark:text-[#F3F0E8]">
                    ~{compiledPreview.estimatedLayer3Tokens.toLocaleString('vi-VN')}
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-1.5 text-red-700/90 dark:text-red-400/90 pt-1 border-t border-neutral-200/70 dark:border-[#1E222E]">
                <ShieldBan className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                <span>Tách biệt chống nhiễu: {compiledPreview.hardFirewallBlocked.join(' · ')}</span>
              </div>
            </div>
          )}

          {/* Bước 6 Lỗi cứng (tự sửa) & Gợi ý sửa mềm */}
          {selectedStep === 'step6_patch' && (hardPatches.length > 0 || softCards.length > 0) && (
            <div className="space-y-3">
              {hardPatches.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    Lỗi cứng đã tự động sửa ({hardPatches.filter((h) => !h.undone).length})
                  </div>
                  {hardPatches.map((sp) => (
                    <div
                      key={sp.id}
                      className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2 text-xs ${
                        sp.undone
                          ? 'border-neutral-200 dark:border-[#242936] opacity-50 line-through'
                          : 'border-emerald-500/35 bg-emerald-500/12 text-emerald-900 dark:text-emerald-100'
                      }`}
                    >
                      <div className="min-w-0 truncate">
                        <span className="font-mono text-[10px] mr-1.5">{sp.ruleCode}</span>
                        <span>“{sp.before}” → “{sp.after || '[XÓA]'}”</span>
                      </div>
                      {!sp.undone && (
                        <button
                          type="button"
                          onClick={() => onUndoHardPatch(sp)}
                          className="inline-flex items-center gap-1 min-h-[32px] px-2 rounded-lg border border-emerald-500/40 text-[11px] font-medium cursor-pointer shrink-0"
                        >
                          <Undo2 className="w-3 h-3" />
                          <span>Hoàn tác</span>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {softCards.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-neutral-800 dark:text-[#EAE6DD]">
                      Gợi ý sửa mềm (Văn phong &amp; Logic nhẹ · 0 tốn phí)
                    </span>
                    {pendingSoftCount > 0 && (
                      <button
                        type="button"
                        onClick={onAcceptAllSoftFixes}
                        className="min-h-[32px] px-2.5 rounded-lg bg-[#C89B54] text-[#0E1014] text-[11px] font-semibold cursor-pointer"
                      >
                        Chấp nhận tất cả ({pendingSoftCount})
                      </button>
                    )}
                  </div>
                  {softCards.map((card) => (
                    <div
                      key={card.id}
                      className="rounded-xl border border-neutral-200 dark:border-[#242936] bg-neutral-50/70 dark:bg-[#0F1218] p-3 space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[11px] font-semibold text-[#9A6B26] dark:text-[#D4A359]">
                          {card.badge} · {card.action === 'DELETE' ? 'Xóa bỏ' : 'Thay thế'}
                        </span>
                        <span className="text-[11px] text-neutral-400">
                          {softStatusLabel[card.status] ?? card.status}
                        </span>
                      </div>
                      <div className="text-neutral-900 dark:text-[#F3F0E8]">“{card.quote}”</div>
                      {card.action === 'REPLACE' && (
                        <div className="text-emerald-700 dark:text-emerald-400">
                          → “{card.replacement}”
                        </div>
                      )}
                      <div className="text-neutral-500 dark:text-[#8E95A2]">{card.reason}</div>
                      {card.status === 'pending' && (
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => onRespondSoftFix(card, 'accepted')}
                            className="inline-flex items-center gap-1 min-h-[34px] px-3 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Chấp nhận</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onRespondSoftFix(card, 'rejected')}
                            className="inline-flex items-center gap-1 min-h-[34px] px-3 rounded-lg border border-neutral-300 dark:border-[#2E3545] text-[11px] text-neutral-600 dark:text-[#B4BAC5] cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Bỏ qua</span>
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Trạm dừng 2 (Bắt buộc) — Xem trước biến động trước khi Khóa sổ chương */}
          {selectedStep === 'step7_lockin' && lockinDelta && (
            <div className="rounded-2xl border border-[#C89B54] bg-[#C89B54]/10 p-3.5 space-y-2.5 text-xs">
              <div className="font-display text-sm font-semibold text-neutral-900 dark:text-[#F3F0E8]">
                Trạm dừng 2 (Bắt buộc) · Xem trước biến động trước khi Khóa sổ chương
              </div>
              <div className="space-y-1 text-neutral-700 dark:text-[#D5D0C5]">
                <div>
                  <strong>Tóm tắt:</strong> {lockinDelta.summary_short}
                </div>
                <div>
                  <strong>Danh sách cấm lặp:</strong> {lockinDelta.no_repeat_checklist || '—'}
                </div>
                <div className="text-[11px] text-[#9A6B26] dark:text-[#D4A359]">
                  Hồ sơ: {lockinDelta.codex_updates.length} · Nhận thức:{' '}
                  {lockinDelta.knowledge_updates.length} · Phục bút:{' '}
                  {lockinDelta.foreshadowing_updates.length} · Đánh dấu Chặng 03:{' '}
                  {lockinDelta.arc_03_marks.length}
                </div>
              </div>
              <button
                type="button"
                disabled={committingDelta}
                onClick={async () => {
                  setCommittingDelta(true);
                  try {
                    await onCommitLockinDelta(lockinDelta);
                  } finally {
                    setCommittingDelta(false);
                  }
                }}
                className="w-full min-h-[44px] rounded-xl bg-[#C89B54] text-[#0E1014] font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Lock className="w-4 h-4" />
                <span>
                  {committingDelta
                    ? 'Đang xác nhận lưu đồng bộ...'
                    : 'Xác nhận lưu (Kho sao lưu → Hồ sơ → Lịch sử → Chặng 03)'}
                </span>
              </button>
            </div>
          )}

          {selectedLog && (
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{selectedLog.model}</span>
              <span>·</span>
              <span>Tiết kiệm đệm {selectedLog.cache_hit_pct}%</span>
              <span>·</span>
              <span>{selectedLog.duration_ms}ms</span>
              <span>·</span>
              <span>
                ${selectedLog.est_cost_usd.toFixed(4)} ({formatVnd(selectedLog.est_cost_usd)})
              </span>
            </div>
          )}

          {selectedError && (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300">
              {selectedError}
            </div>
          )}

          {selectedOutput ? (
            <div className="space-y-2.5">
              <pre className="max-h-56 overflow-y-auto whitespace-pre-wrap rounded-xl bg-neutral-50 dark:bg-[#0D1016] border border-neutral-200/80 dark:border-[#202532] p-3 text-xs leading-relaxed text-neutral-800 dark:text-[#E5E0D5] font-sans">
                {selectedOutput}
              </pre>
              {(selectedStep === 'step3_draft' || selectedStep === 'step6_patch') && (
                <button
                  type="button"
                  onClick={() => onCommitProseToCanvas(selectedOutput)}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-[#C89B54]/15 text-[#9A6B26] dark:text-[#D4A359] text-xs font-semibold hover:bg-[#C89B54]/25 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Đưa bản thảo này lên Khung viết</span>
                </button>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-neutral-200 dark:border-[#262C3A] p-4 text-xs text-neutral-500 dark:text-[#8E95A2]">
              Chưa có kết quả lưu tại trạm dừng này. Bấm “Chạy bước này” hoặc dùng “Chép lệnh” + “Dán kết quả ngoài” (0đ).
            </div>
          )}
        </section>
      )}

      {/* Hộp xem trước nội dung lệnh gửi AI */}
      {showPromptModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Xem trước nội dung lệnh gửi AI"
          onClick={() => setShowPromptModal(false)}
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs pt-[max(0.75rem,env(safe-area-inset-top))] sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-2xl max-h-[min(86dvh,100%)] sm:max-h-[86dvh] flex flex-col rounded-t-3xl sm:rounded-2xl border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8] dark:border-[#293040] dark:bg-[#121620] oled:border-[#222632] oled:bg-[#090A0D] shadow-2xl overflow-hidden pb-safe"
          >
            <div className="px-4 py-3 border-b sepia:border-[#DFD2B6] dark:border-[#222733] flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h4 className="font-display text-sm font-semibold text-neutral-900 dark:text-[#F7F4EC] truncate">
                  Nội dung lệnh gửi AI · {selectedMeta?.title ?? selectedStep}
                </h4>
                <div className="text-[11px] font-mono tabular-nums text-neutral-500 dark:text-[#8E95A2]">
                  Tầng 1 ~{compiledPreview.estimatedLayer1Tokens} · Tầng 2 ~
                  {compiledPreview.estimatedLayer2Tokens} · Tầng 3 ~
                  {compiledPreview.estimatedLayer3Tokens} (Mã đệm #{compiledPreview.prefixHash})
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleCopyPrompt}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl bg-[#C89B54] text-[#0E1014] text-xs font-semibold cursor-pointer"
                >
                  {copiedPrompt ? <Check className="w-3.5 h-3.5" /> : <ClipboardCopy className="w-3.5 h-3.5" />}
                  <span>{copiedPrompt ? 'Đã chép' : 'Chép toàn bộ lệnh'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowPromptModal(false)}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-neutral-500 hover:text-neutral-900 dark:hover:text-[#F3F0E8] cursor-pointer"
                  aria-label="Đóng hộp xem lệnh"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              <pre className="whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-neutral-800 dark:text-[#E5E0D5]">
                {compiledPreview.fullPromptText}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
