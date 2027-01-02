import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Ban,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Flag,
  Layers,
  Loader2,
  Lock,
  Sparkles,
  StepForward,
  Undo2,
  Upload,
} from 'lucide-react';
import { formatVnd } from '../../../engines/aiClient';
import { PIPELINE_STEPS_META } from '../../../storage/pipelineMeta';
import type { ChapterRecord, CodexEntry } from '../../../types/database';
import type {
  AppliedHardPatchSpan,
  InteractiveSoftFixCard,
  LockinDelta,
  PipelineRunRecord,
  PipelineStepKey,
  PipelineStepLog,
} from '../../../types/pipeline';
import type { StreamingStepState } from '../AgentStudioView';
import { LockinDeltaReviewPanel } from '../../ui/LockinDeltaReviewPanel';

const SOFT_STATUS_LABELS: Record<InteractiveSoftFixCard['status'], string> = {
  pending: 'Chờ duyệt',
  accepted: 'Đã chấp nhận',
  rejected: 'Đã bỏ qua',
};

function getNextStepFor(
  stepKey: PipelineStepKey,
  statuses?: PipelineRunRecord['checkpoint_data']['step_statuses'],
): PipelineStepKey | null {
  const idx = PIPELINE_STEPS_META.findIndex((s) => s.key === stepKey);
  if (idx < 0 || idx >= PIPELINE_STEPS_META.length - 1) return null;
  for (let i = idx + 1; i < PIPELINE_STEPS_META.length; i += 1) {
    const candidate = PIPELINE_STEPS_META[i].key;
    if (!statuses || statuses[candidate] !== 'completed') {
      return candidate;
    }
  }
  return null;
}

export interface PipelineStepThreadProps {
  chapter: ChapterRecord;
  codexEntries: CodexEntry[];
  activeRun: PipelineRunRecord | null;
  chatSteps: typeof PIPELINE_STEPS_META;
  logsByStep: Map<PipelineStepKey, PipelineStepLog>;
  isRunning: boolean;
  streamingState: StreamingStepState | null;
  selectedStep: PipelineStepKey;
  selectedMeta: (typeof PIPELINE_STEPS_META)[number] | undefined;
  onRegisterBubbleRef: (stepKey: PipelineStepKey, el: HTMLDivElement | null) => void;
  onRunOrResume: () => Promise<void>;
  onRunSingleStep: (stepKey: PipelineStepKey) => Promise<void>;
  onCommitProseToCanvas: (text: string) => Promise<void>;
  onUndoHardPatch: (span: AppliedHardPatchSpan) => Promise<void>;
  onRespondSoftFix: (card: InteractiveSoftFixCard, decision: 'accepted' | 'rejected') => Promise<void>;
  onAcceptAllSoftFixes: () => Promise<void>;
  onCommitLockinDelta: (delta: LockinDelta) => Promise<void>;
  onOpenQuickBan?: (initialPhrase: string) => void;
}

export const PipelineStepThread: React.FC<PipelineStepThreadProps> = ({
  chapter,
  codexEntries,
  activeRun,
  chatSteps,
  logsByStep,
  isRunning,
  streamingState,
  selectedStep,
  selectedMeta,
  onRegisterBubbleRef,
  onRunOrResume,
  onRunSingleStep,
  onCommitProseToCanvas,
  onUndoHardPatch,
  onRespondSoftFix,
  onAcceptAllSoftFixes,
  onCommitLockinDelta,
  onOpenQuickBan,
}) => {
  const [expandedThinking, setExpandedThinking] = useState<Partial<Record<PipelineStepKey, boolean>>>(
    {},
  );
  const [committingDelta, setCommittingDelta] = useState(false);

  // Reset expanded thinking toggles when switching chapters
  useEffect(() => {
    setExpandedThinking({});
  }, [chapter.id]);

  const isThinkingOpen = (stepKey: PipelineStepKey, isStreamingThinking: boolean): boolean => {
    const manual = expandedThinking[stepKey];
    if (manual !== undefined) return manual;
    return isStreamingThinking;
  };

  const toggleThinkingBlock = (stepKey: PipelineStepKey, currentlyOpen: boolean) => {
    setExpandedThinking((prev) => ({ ...prev, [stepKey]: !currentlyOpen }));
  };

  const statuses = activeRun?.checkpoint_data.step_statuses;
  const errors = activeRun?.checkpoint_data.step_errors ?? {};
  const outlineSpec = activeRun?.checkpoint_data.outline_spec ?? null;
  const hardPatches = activeRun?.checkpoint_data.applied_hard_patches ?? [];
  const softCards = activeRun?.checkpoint_data.soft_fix_cards ?? [];
  const pendingSoftCount = softCards.filter((c) => c.status === 'pending').length;
  const lockinDelta = activeRun?.checkpoint_data.lockin_delta ?? null;

  if (chatSteps.length === 0) {
    return (
      <div className="min-h-[52vh] flex items-center justify-center py-10">
        <div className="w-full max-w-sm px-4 text-center space-y-5">
          <div className="w-12 h-12 mx-auto rounded-full sepia:bg-[#C89B54]/12 dark:bg-[#242424] flex items-center justify-center sepia:text-[#8C5E1A] dark:text-white">
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="space-y-2">
            <h2 className="font-display text-xl font-semibold tracking-tight text-[#231B12] dark:text-[#F5F5F5]">
              Trợ lý AI · Chương {chapter.chapter_num}
            </h2>
            <p className="text-xs text-[#6F5F4B] dark:text-[#A1A1AA] leading-relaxed">
              {chapter.title} · Chọn bước trên thanh B1–B7 hoặc bấm Chạy để AI lập dàn ý, suy luận
              và viết trực tiếp.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => void onRunOrResume()}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl sepia:bg-[#C89B54] sepia:text-[#0E1014] dark:bg-[#2563EB] dark:text-white text-xs font-semibold sepia:hover:bg-[#d5a962] dark:hover:bg-[#1D4ED8] nf-tap cursor-pointer"
            >
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>Chạy quy trình 7 bước</span>
            </button>
            <button
              type="button"
              onClick={() => void onRunSingleStep(selectedStep)}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl border sepia:border-[#D9CAAF] dark:border-[#303030] oled:border-[#2E2E2E] text-[#8C5E1A] dark:text-[#60A5FA] text-xs font-semibold sepia:hover:bg-[#C89B54]/10 dark:hover:bg-[#3B82F6]/15 nf-tap cursor-pointer"
            >
              <StepForward className="w-4 h-4 shrink-0" />
              <span>Chỉ chạy {selectedMeta?.shortLabel ?? 'bước này'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      {chatSteps.map((step) => {
        const st = statuses?.[step.key] ?? 'pending';
        const log = logsByStep.get(step.key);
        const err = errors[step.key];
        const isStreamingThis = streamingState?.stepKey === step.key;
        const isActiveNow = isStreamingThis || (isRunning && activeRun?.current_step === step.key);
        const thinkingText = isStreamingThis
          ? streamingState.thinking
          : activeRun?.checkpoint_data.step_thinking?.[step.key] ?? '';
        const outputText = isStreamingThis
          ? streamingState.text
          : activeRun?.checkpoint_data.step_outputs?.[step.key] ?? '';
        const isStreamingThinking = isStreamingThis && streamingState.phase === 'thinking';
        const thinkingOpen = isThinkingOpen(step.key, isStreamingThinking);
        const nextStepKey = getNextStepFor(step.key, statuses);
        const isCheckpoint1Here =
          activeRun?.checkpoint_data.awaiting_checkpoint === 'checkpoint1_outline' &&
          (step.key === 'step1_outline' || step.key === 'step2_outline_audit');
        const isStep6 = step.key === 'step6_patch';
        const isStep7 = step.key === 'step7_lockin';

        return (
          <div
            key={step.key}
            ref={(el) => {
              onRegisterBubbleRef(step.key, el);
            }}
            className="nf-cv-bubble space-y-2 scroll-mt-4"
          >
            {/* Bong bóng tin nhắn Assistant */}
            <div
              className={`rounded-2xl border p-4 space-y-3 transition-colors ${
                st === 'failed' || err
                  ? 'border-red-500/35 bg-red-500/5'
                  : isActiveNow
                    ? 'sepia:border-[#C89B54]/50 dark:border-[#3B82F6]/50 sepia:bg-[#FAF5E8]/95 dark:bg-[#131722] oled:bg-[#141414]'
                    : 'sepia:border-[#E2D6BC]/80 sepia:bg-[#FAF5E8]/90 dark:border-[#2A2A2A] dark:bg-[#1A1A1A] oled:border-[#242424] oled:bg-[#121212]'
              }`}
            >
              {/* Header nhỏ của bong bóng */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-6 h-6 rounded-lg text-[10.5px] font-mono font-bold flex items-center justify-center shrink-0 ${
                      isActiveNow
                        ? 'sepia:bg-[#C89B54] sepia:text-[#0E1014] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] dark:text-white'
                        : st === 'failed' || err
                          ? 'bg-red-500/18 text-red-600 dark:text-red-300'
                          : 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    B{step.index}
                  </span>
                  <span className="font-display text-sm font-semibold text-[#231B12] dark:text-[#F5F5F5] truncate">
                    {step.shortLabel}
                  </span>
                  {isActiveNow && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-[#9A6B26] dark:text-[#60A5FA] font-medium">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      {isStreamingThinking ? 'Đang suy nghĩ...' : 'Đang viết...'}
                    </span>
                  )}
                </div>

                {log && !isActiveNow && (
                  <div className="flex items-center gap-1.5 text-[10.5px] font-mono text-[#6F5F4B] dark:text-[#A1A1AA] tabular-nums">
                    <span>{(log.duration_ms / 1000).toFixed(1)}s</span>
                    <span>·</span>
                    <span>{formatVnd(log.est_cost_usd)}</span>
                  </div>
                )}
              </div>

              {/* Khối gập Suy nghĩ của AI */}
              {thinkingText && (
                <div className="rounded-xl border sepia:border-[#E5D9BF]/75 sepia:bg-[#F3E9D2]/55 dark:border-[#1E2432] dark:bg-[#0D1017]/80 oled:border-[#181B24] oled:bg-black/80 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => toggleThinkingBlock(step.key, thinkingOpen)}
                    className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left text-[11.5px] font-medium text-[#6F5F4B] dark:text-[#9CA3B2] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      {isStreamingThinking ? (
                        <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin sepia:text-[#8C5E1A] dark:text-[#60A5FA]" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5 shrink-0 sepia:text-[#8C5E1A] dark:text-[#60A5FA]/80" />
                      )}
                      <span className="truncate">
                        Suy nghĩ của AI
                        {isStreamingThinking
                          ? ' · đang chạy...'
                          : ` · ${thinkingText.length.toLocaleString('vi-VN')} ký tự`}
                      </span>
                    </span>
                    {thinkingOpen ? (
                      <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                    )}
                  </button>
                  {thinkingOpen && (
                    <div className="px-3 pb-3 pt-1.5 border-t sepia:border-[#E5D9BF]/60 dark:border-[#1D2230] oled:border-[#181B24] max-h-60 overflow-y-auto">
                      <pre className="whitespace-pre-wrap text-[11.5px] leading-relaxed font-sans text-[#6F5F4B] dark:text-[#969EAE]">
                        {thinkingText}
                        {isStreamingThinking && (
                          <span className="inline-block w-1.5 h-3.5 ml-0.5 align-middle sepia:bg-[#C89B54] dark:bg-[#3B82F6] animate-pulse" />
                        )}
                      </pre>
                    </div>
                  )}
                </div>
              )}

              {/* Error */}
              {err && (
                <div className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/8 p-3 text-xs text-red-700 dark:text-red-300">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{err}</span>
                </div>
              )}

              {/* Checkpoint 1 Outline Summary Card */}
              {isCheckpoint1Here && outlineSpec && (
                <div className="rounded-xl border sepia:border-[#C89B54]/45 dark:border-[#3B82F6]/45 bg-[#C89B54]/8 p-3 space-y-2 text-xs">
                  <div className="font-semibold text-[#8C5E1A] dark:text-[#60A5FA] flex items-center gap-1.5">
                    <Flag className="w-3.5 h-3.5" />
                    <span>Trạm dừng 1 · Duyệt dàn ý trước khi viết</span>
                  </div>
                  <p className="text-[#5D4E3B] dark:text-[#D4D4D8] leading-relaxed">
                    {outlineSpec.chapter_goal}
                  </p>
                  <div className="space-y-1.5">
                    {outlineSpec.scenes.map((sc) => (
                      <div
                        key={sc.scene_no}
                        className="rounded-lg sepia:bg-[#FAF5E8] dark:bg-[#0F131C] p-2.5 border sepia:border-[#DFD2B6] dark:border-[#2E2E2E] space-y-1"
                      >
                        <div className="font-mono text-[10.5px] text-[#6F5F4B] dark:text-[#A1A1AA] flex justify-between gap-2">
                          <span>
                            Cảnh {sc.scene_no} · {sc.tone_key} · POV {sc.pov_code}
                          </span>
                          <span className="truncate">{sc.codex_codes.join(', ')}</span>
                        </div>
                        {sc.beats.map((b, idx) => (
                          <div key={idx} className="text-[#2A2117] dark:text-[#F3F3F3] leading-snug">
                            <span className="font-mono text-[10.5px] text-[#9A6B26] dark:text-[#60A5FA] mr-1">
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

              {/* Main Streaming / Completed Result Text */}
              {outputText ? (
                <div className="text-[14px] leading-[1.7] text-[#2A2117] dark:text-[#F3F3F3] whitespace-pre-wrap break-words font-sans">
                  {outputText}
                  {isStreamingThis && streamingState.phase === 'text' && (
                    <span className="inline-block w-1.5 h-4 ml-0.5 align-middle sepia:bg-[#C89B54] dark:bg-[#3B82F6] animate-pulse" />
                  )}
                </div>
              ) : (
                isActiveNow &&
                !thinkingText && (
                  <div className="flex items-center gap-2 text-xs text-[#6F5F4B] dark:text-[#A1A1AA]">
                    <Loader2 className="w-3.5 h-3.5 animate-spin sepia:text-[#8C5E1A] dark:text-[#60A5FA]" />
                    <span>Đang kết nối và nhận luồng phản hồi từ AI...</span>
                  </div>
                )
              )}

              {/* Step 6 Patch Cards */}
              {isStep6 && (hardPatches.length > 0 || softCards.length > 0) && (
                <div className="space-y-2.5 pt-1">
                  {hardPatches.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                        Lỗi cứng đã tự vá ({hardPatches.filter((h) => !h.undone).length})
                      </div>
                      {hardPatches.slice(0, 6).map((sp) => (
                        <div
                          key={sp.id}
                          className={`rounded-lg border px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px] ${
                            sp.undone
                              ? 'opacity-50 line-through sepia:border-[#DFD2B6] dark:border-[#2F2F2F]'
                              : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-900 dark:text-emerald-100'
                          }`}
                        >
                          <span className="truncate">
                            “{sp.before}” → “{sp.after || '[XÓA]'}”
                          </span>
                          {!sp.undone && (
                            <button
                              type="button"
                              onClick={() => void onUndoHardPatch(sp)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-emerald-500/40 text-[10.5px] shrink-0 cursor-pointer"
                            >
                              <Undo2 className="w-3 h-3" />
                              Hoàn tác
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                  {softCards.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-[#231B12] dark:text-[#F3F3F3]">
                          Gợi ý sửa mềm ({pendingSoftCount} chờ duyệt)
                        </span>
                      </div>
                      {softCards.map((card) => (
                        <div
                          key={card.id}
                          className="rounded-xl border sepia:border-[#DFD2B6] sepia:bg-[#F4ECD8]/60 dark:border-[#252C3B] dark:bg-[#0D1119] p-2.5 space-y-1.5 text-xs"
                        >
                          <div className="flex items-center justify-between text-[11px]">
                            <span
                              className={`font-mono font-semibold ${
                                card.badge === 'GU'
                                  ? 'text-violet-700 dark:text-violet-300 oled:text-violet-300'
                                  : 'text-[#8E5E1E] dark:text-[#60A5FA]'
                              }`}
                            >
                              {card.badge === 'GU' ? 'GU (Gu tác giả)' : card.badge} ·{' '}
                              {card.action === 'DELETE' ? 'Xóa' : 'Thay'}
                            </span>
                            <span className="text-[#6F5F4B] dark:text-[#A1A1AA]">
                              {SOFT_STATUS_LABELS[card.status]}
                            </span>
                          </div>
                          <div className="leading-snug">“{card.quote}”</div>
                          {card.action === 'REPLACE' && (
                            <div className="text-emerald-700 dark:text-emerald-400">
                              → “{card.replacement}”
                            </div>
                          )}
                          <div className="text-[11px] text-[#6F5F4B] dark:text-[#A1A1AA]">
                            {card.reason}
                          </div>
                          {card.status === 'pending' && (
                            <div className="flex gap-1.5 pt-1">
                              <button
                                type="button"
                                onClick={() => void onRespondSoftFix(card, 'accepted')}
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-medium cursor-pointer"
                              >
                                Chấp nhận
                              </button>
                              <button
                                type="button"
                                onClick={() => void onRespondSoftFix(card, 'rejected')}
                                className="px-2.5 py-1 rounded-lg border sepia:border-[#D5C6A5] dark:border-[#2E3545] text-[11px] cursor-pointer"
                              >
                                Bỏ qua
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Step 7 LockinDelta Granular Review */}
              {isStep7 && lockinDelta && (
                <LockinDeltaReviewPanel
                  chapterNum={chapter.chapter_num}
                  delta={lockinDelta}
                  codexEntries={codexEntries}
                  committing={committingDelta}
                  onCommit={async (filteredDelta) => {
                    setCommittingDelta(true);
                    try {
                      await onCommitLockinDelta(filteredDelta);
                    } finally {
                      setCommittingDelta(false);
                    }
                  }}
                />
              )}
            </div>

            {/* Các nút hành động ngay dưới bong bóng */}
            {!isActiveNow && (
              <div className="flex flex-wrap items-center gap-2 px-0.5">
                {(isCheckpoint1Here || (st === 'completed' && nextStepKey && !isStep7)) && (
                  <button
                    type="button"
                    disabled={isRunning}
                    onClick={() =>
                      void onRunSingleStep(
                        isCheckpoint1Here ? 'step3_draft' : (nextStepKey as PipelineStepKey),
                      )
                    }
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl sepia:bg-[#C89B54] sepia:text-[#0E1014] dark:bg-[#2563EB] dark:text-white text-xs font-semibold sepia:hover:bg-[#d5a962] dark:hover:bg-[#1D4ED8] nf-tap cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Duyệt &amp; Chạy tiếp</span>
                  </button>
                )}

                {(step.key === 'step3_draft' || step.key === 'step6_patch') && outputText && (
                  <>
                    <button
                      type="button"
                      onClick={() => void onCommitProseToCanvas(outputText)}
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border sepia:border-[#C89B54]/45 dark:border-[#3B82F6]/45 text-[#8C5E1A] dark:text-[#60A5FA] sepia:hover:bg-[#C89B54]/10 dark:hover:bg-[#3B82F6]/15 text-xs font-semibold nf-tap cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Đưa lên Khung viết</span>
                    </button>
                    {onOpenQuickBan && (
                      <button
                        type="button"
                        onClick={() => {
                          const selected = window.getSelection()?.toString().trim() ?? '';
                          onOpenQuickBan(selected);
                        }}
                        className="inline-flex items-center gap-1 min-h-[38px] px-3 rounded-xl border border-red-500/30 bg-red-500/8 text-red-700 dark:text-red-300 text-xs font-medium nf-tap cursor-pointer hover:bg-red-500/14 transition-colors"
                        title="Bôi đen cụm từ trong bản thảo rồi bấm để thêm nhanh vào 00d."
                      >
                        <Ban className="w-3.5 h-3.5" />
                        <span>+ Cấm từ</span>
                      </button>
                    )}
                  </>
                )}

                {(step.key === 'step4_logic_audit' || step.key === 'step5_style_audit') &&
                  st === 'completed' && (
                    <button
                      type="button"
                      disabled={isRunning}
                      onClick={() => void onRunSingleStep('step6_patch')}
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border sepia:border-[#D9CAAF] dark:border-[#303030] oled:border-[#2E2E2E] text-xs font-medium text-[#2A2117] dark:text-[#F3F3F3] hover:bg-black/5 dark:hover:bg-white/5 nf-tap cursor-pointer"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span>Áp dụng sửa</span>
                    </button>
                  )}

                {isStep6 && pendingSoftCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void onAcceptAllSoftFixes()}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-semibold nf-tap cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Áp dụng sửa ({pendingSoftCount})</span>
                  </button>
                )}

                {isStep6 && st === 'completed' && (
                  <button
                    type="button"
                    disabled={isRunning}
                    onClick={() => void onRunSingleStep('step7_lockin')}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border sepia:border-[#D9CAAF] dark:border-[#303030] oled:border-[#2E2E2E] text-xs font-medium text-[#2A2117] dark:text-[#F3F3F3] hover:bg-black/5 dark:hover:bg-white/5 nf-tap cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Khóa sổ</span>
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}
    </>
  );
};
