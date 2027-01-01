import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, X } from 'lucide-react';
import { formatVnd } from '../../engines/aiClient';
import type { compileThreeLayerContext } from '../../engines/contextCompiler';
import {
  analyzeMatrixCacheContinuity,
  getStepSlot,
  type summarizeRunTelemetry,
} from '../../engines/pipelineEngine';
import { AiCostCacheCard } from '../ui/AiCostCacheCard';
import type { ExtraAiTelemetryEntry } from '../../utils/aiTelemetryStats';
import type { StudioSettings, ThinkingLevel } from '../../types/database';
import type {
  PipelineRunMode,
  PipelineRunRecord,
  PipelineStepKey,
} from '../../types/pipeline';

export interface AgentSettingsSheetProps {
  open: boolean;
  onClose: () => void;
  settings: StudioSettings;
  activeMode: PipelineRunMode;
  selectedStep: PipelineStepKey;
  selectedMeta?: { index: number; shortLabel: string };
  activeRun: PipelineRunRecord | null;
  pipelineRuns?: PipelineRunRecord[];
  extraTelemetryLogs?: ExtraAiTelemetryEntry[];
  projectId?: string;
  currentChapterNum?: number;
  telemetry: ReturnType<typeof summarizeRunTelemetry>;
  strippedSecretsCount: number;
  cacheGroup: ReturnType<typeof compileThreeLayerContext>['cacheGroup'];
  prefixHash: string;
  onChangeMode: (mode: PipelineRunMode) => void;
  onToggleCheckpoint1: () => void;
  onToggleFastOutline?: () => void;
  onToggleMergedAudit?: () => void;
  onToggleFogOfWar: () => void;
  onUpdateSettings: (next: StudioSettings) => Promise<void>;
  onOpenSettings?: () => void;
}

export const AgentSettingsSheet: React.FC<AgentSettingsSheetProps> = ({
  open,
  onClose,
  settings,
  activeMode,
  selectedStep,
  selectedMeta,
  activeRun,
  pipelineRuns = [],
  extraTelemetryLogs = [],
  projectId,
  currentChapterNum,
  telemetry,
  strippedSecretsCount,
  cacheGroup,
  prefixHash,
  onChangeMode,
  onToggleCheckpoint1,
  onToggleFastOutline,
  onToggleMergedAudit,
  onToggleFogOfWar,
  onUpdateSettings,
  onOpenSettings,
}) => {
  const [showStepTelemetry, setShowStepTelemetry] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Cấu hình Trợ lý AI"
      onClick={onClose}
      className="fixed inset-0 z-[65] flex items-end sm:items-center justify-center bg-black/60 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-xl max-h-[84dvh] flex flex-col rounded-t-3xl sm:rounded-2xl border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8] dark:border-[#333333] dark:bg-[#1A1A1A] oled:border-[#2E2E2E] oled:bg-[#111111] shadow-2xl overflow-hidden pb-safe animate-nf-sheet-up"
      >
        {/* Grab handle on mobile */}
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center shrink-0">
          <span className="w-9 h-1 rounded-full sepia:bg-[#CBBBA0] dark:bg-[#2F3647] oled:bg-[#2A2F3D]" />
        </div>

        <div className="px-4 py-2.5 border-b sepia:border-[#E2D6BC] dark:border-[#2A2A2A] oled:border-[#242424] flex items-center justify-between shrink-0">
          <span className="font-display text-sm font-semibold text-[#231B12] dark:text-[#F5F5F5]">
            Cấu hình Trợ lý AI
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] min-w-[38px] -mr-1.5 flex items-center justify-center rounded-xl text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/5 nf-tap cursor-pointer"
            aria-label="Đóng cài đặt"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 pb-6 space-y-4 text-xs">
          {/* 4 Toggle gọn */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {/* Toggle 1: Mode */}
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border sepia:border-[#DFD2B6] sepia:bg-[#F4ECD8]/60 dark:border-[#2F2F2F] dark:bg-[#171717] oled:bg-black">
              <span className="font-medium text-[#2A2117] dark:text-[#F3F3F3]">Chế độ viết</span>
              <div className="flex items-center p-0.5 rounded-lg sepia:bg-[#EAE0C8] dark:bg-[#171B26]">
                {(
                  [
                    { id: 'scene_by_scene', label: 'Từng cảnh' },
                    { id: 'full_chapter', label: 'Cả chương' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onChangeMode(m.id)}
                    className={`px-2 py-1 rounded-md text-[11px] font-medium cursor-pointer ${
                      activeMode === m.id
                        ? 'sepia:bg-[#FAF5E8] dark:bg-[#262C3B] text-[#231B12] dark:text-[#FFFFFF] shadow-xs'
                        : 'text-[#6F5F4B] dark:text-[#A1A1AA]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Toggle 2: Trạm dừng 1 */}
            <button
              type="button"
              onClick={onToggleCheckpoint1}
              className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border cursor-pointer transition-colors ${
                settings.checkpoint1PauseEnabled
                  ? 'sepia:border-[#C89B54]/60 dark:border-[#3B82F6]/60 sepia:bg-[#C89B54]/10 dark:bg-[#3B82F6]/15 text-[#8C5E1A] dark:text-[#60A5FA]'
                  : 'sepia:border-[#DFD2B6] sepia:bg-[#F4ECD8]/60 dark:border-[#2F2F2F] dark:bg-[#171717] text-[#6F5F4B] dark:text-[#A1A1AA]'
              }`}
            >
              <span className="font-medium">Trạm dừng 1 (duyệt dàn ý)</span>
              <span className="font-mono text-[11px] font-semibold">
                {settings.checkpoint1PauseEnabled ? 'BẬT' : 'TẮT'}
              </span>
            </button>

            {/* Toggle 3: Dàn ý 1 lượt */}
            {onToggleFastOutline && (
              <button
                type="button"
                onClick={onToggleFastOutline}
                className={`flex items-center justify-between gap-2 min-h-[44px] px-3 py-2 rounded-xl border cursor-pointer transition-colors nf-tap ${
                  settings.fastOutlineMode
                    ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 oled:text-emerald-300'
                    : 'sepia:border-[#DFD2B6] sepia:bg-[#F4ECD8]/60 dark:border-[#2F2F2F] dark:bg-[#171717] oled:border-[#262626] oled:bg-[#0E0E0E] text-[#6F5F4B] dark:text-[#A1A1AA] oled:text-[#A1A1AA]'
                }`}
              >
                <span className="font-medium text-left">Dàn ý 1 lượt (gộp B1+B2)</span>
                <span className="font-mono text-[11px] font-semibold shrink-0">
                  {settings.fastOutlineMode ? 'BẬT' : 'TẮT'}
                </span>
              </button>
            )}

            {/* Toggle 3b: Soi gộp B4+B5 */}
            {onToggleMergedAudit && (
              <button
                type="button"
                onClick={onToggleMergedAudit}
                className={`flex items-center justify-between gap-2 min-h-[44px] px-3 py-2 rounded-xl border cursor-pointer transition-colors nf-tap ${
                  settings.mergedAuditMode
                    ? 'sepia:border-[#C89B54]/60 sepia:bg-[#C89B54]/12 dark:border-[#3B82F6]/60 dark:bg-[#3B82F6]/15 oled:border-[#3B82F6]/60 oled:bg-[#3B82F6]/15 text-[#8C5E1A] dark:text-[#60A5FA] oled:text-[#60A5FA]'
                    : 'sepia:border-[#DFD2B6] sepia:bg-[#F4ECD8]/60 dark:border-[#2F2F2F] dark:bg-[#171717] oled:border-[#262626] oled:bg-[#0E0E0E] text-[#6F5F4B] dark:text-[#A1A1AA] oled:text-[#A1A1AA]'
                }`}
              >
                <span className="font-medium text-left">Soi gộp B4+B5 (chương nhẹ)</span>
                <span className="font-mono text-[11px] font-semibold shrink-0">
                  {settings.mergedAuditMode ? 'BẬT' : 'TẮT'}
                </span>
              </button>
            )}

            {/* Toggle 4: Lọc góc nhìn */}
            <button
              type="button"
              onClick={onToggleFogOfWar}
              className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border cursor-pointer transition-colors ${
                settings.fogOfWarEnabled
                  ? 'sepia:border-[#C89B54]/60 dark:border-[#3B82F6]/60 sepia:bg-[#C89B54]/10 dark:bg-[#3B82F6]/15 text-[#8C5E1A] dark:text-[#60A5FA]'
                  : 'sepia:border-[#DFD2B6] sepia:bg-[#F4ECD8]/60 dark:border-[#2F2F2F] dark:bg-[#171717] text-[#6F5F4B] dark:text-[#A1A1AA]'
              }`}
            >
              <span className="font-medium">
                Lọc góc nhìn ({strippedSecretsCount} bí mật)
              </span>
              <span className="font-mono text-[11px] font-semibold">
                {settings.fogOfWarEnabled ? 'BẬT' : 'TẮT'}
              </span>
            </button>
          </div>

          {/* Thẻ tóm tắt gọn: Mô hình & Tư duy bước hiện tại */}
          {(() => {
            const isPerStage = settings.routingMode === 'per_stage';
            const currentSlot = isPerStage
              ? getStepSlot(settings, selectedStep)
              : {
                  provider: settings.aiProvider,
                  model:
                    settings.aiProvider === 'deepseek'
                      ? settings.deepseekModel === 'deepseek-v4-pro'
                        ? 'deepseek-v4-pro'
                        : 'deepseek-flash'
                      : settings.aiProvider === 'openai'
                        ? settings.openaiModel || 'gpt-5.4'
                        : settings.aiProvider === 'anthropic'
                          ? settings.anthropicModel || 'claude-sonnet-4-6'
                          : settings.geminiModel || 'gemini-helium',
                  thinking: settings.thinkingLevel,
                };
            const isDeepSeekSlot = currentSlot.provider === 'deepseek';
            const modelDisplay =
              currentSlot.provider === 'deepseek'
                ? `DeepSeek · ${currentSlot.model === 'deepseek-v4-pro' ? 'V4 Pro' : 'V4.1 Flash'}`
                : currentSlot.provider === 'openai'
                  ? `ChatGPT · ${currentSlot.model}`
                  : currentSlot.provider === 'anthropic'
                    ? `Claude · ${currentSlot.model}`
                    : `Gemini · ${currentSlot.model}`;
            const thinkingOptions: Array<{ value: ThinkingLevel; label: string }> =
              isDeepSeekSlot
                ? [
                    { value: 'off', label: 'Tắt' },
                    { value: 'low', label: 'Nhẹ' },
                    { value: 'high', label: 'Cao' },
                    { value: 'max', label: 'Tối đa' },
                  ]
                : [
                    { value: 'off', label: 'Tắt' },
                    { value: 'low', label: 'Nhẹ' },
                    { value: 'medium', label: 'Vừa' },
                    { value: 'high', label: 'Sâu' },
                  ];
            const activeThinking: ThinkingLevel = isDeepSeekSlot
              ? currentSlot.thinking === 'off'
                ? 'off'
                : currentSlot.thinking === 'minimal' || currentSlot.thinking === 'low'
                  ? 'low'
                  : currentSlot.thinking === 'max'
                    ? 'max'
                    : 'high'
              : currentSlot.thinking === 'on' || currentSlot.thinking === 'max'
                ? 'high'
                : currentSlot.thinking === 'minimal'
                  ? 'low'
                  : currentSlot.thinking;

            const handleSelectQuickThinking = (level: ThinkingLevel) => {
              if (isPerStage) {
                const prevSlot = settings.stepModelMatrix?.[selectedStep] ?? currentSlot;
                void onUpdateSettings({
                  ...settings,
                  stepModelMatrix: {
                    ...settings.stepModelMatrix,
                    [selectedStep]: {
                      ...prevSlot,
                      provider: currentSlot.provider,
                      model: currentSlot.model,
                      thinking: level,
                    },
                  },
                });
              } else {
                void onUpdateSettings({
                  ...settings,
                  thinkingLevel: level,
                });
              }
            };

            const cacheContinuity = analyzeMatrixCacheContinuity(settings);

            return (
              <div className="rounded-xl border sepia:border-[#DFD2B6] sepia:bg-[#F4ECD8]/50 dark:border-[#2F2F2F] dark:bg-[#171717] oled:bg-black p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#231B12] dark:text-[#F5F5F5]">
                    {isPerStage
                      ? `B${selectedMeta?.index ?? ''} · ${selectedMeta?.shortLabel ?? selectedStep}`
                      : 'Dùng chung'}
                  </span>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium border sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] sepia:text-[#6F5F4B] dark:border-[#2E2E2E] dark:bg-[#212121] dark:text-[#D4D4D8] oled:border-[#2F2F2F] oled:bg-[#171717] whitespace-nowrap">
                    {modelDisplay}
                  </span>
                </div>

                {!cacheContinuity.unified && cacheContinuity.warning && (
                  <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 flex items-start gap-1.5 text-[11px] leading-snug text-amber-800 dark:text-amber-300 oled:text-amber-300">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{cacheContinuity.warning}</span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <span className="block text-[11px] text-[#6F5F4B] dark:text-[#A1A1AA]">
                    Mức tư duy nhanh
                  </span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {thinkingOptions.map((opt) => {
                      const isActive = activeThinking === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => handleSelectQuickThinking(opt.value)}
                          className={`min-h-[38px] px-2 rounded-lg text-[11px] font-semibold border nf-tap whitespace-nowrap cursor-pointer transition-colors ${
                            isActive
                              ? 'sepia:border-[#C89B54] sepia:bg-[#C89B54]/20 sepia:text-[#8C5E1A] dark:border-[#3B82F6] dark:bg-[#3B82F6]/20 dark:text-[#93C5FD]'
                              : 'sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] sepia:text-[#6F5F4B] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] dark:text-[#A1A1AA] oled:bg-[#141414]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSettings?.();
                  }}
                  className="w-full text-left text-[11px] font-medium text-[#9A6B26] dark:text-[#60A5FA] hover:underline pt-0.5 cursor-pointer"
                >
                  Đổi model &amp; ma trận B1–B7 trong Cài đặt →
                </button>
              </div>
            );
          })()}

          {/* Thẻ Chi phí & Hiệu suất Cache AI (theo Chương & Tháng) */}
          {projectId && currentChapterNum !== undefined && (
            <AiCostCacheCard
              settings={settings}
              pipelineRuns={pipelineRuns}
              extraLogs={extraTelemetryLogs}
              projectId={projectId}
              currentChapterNum={currentChapterNum}
            />
          )}

          {/* Thống kê Token & Mã đệm */}
          <div className="rounded-xl border sepia:border-[#DFD2B6] sepia:bg-[#F4ECD8]/50 dark:border-[#2F2F2F] dark:bg-[#171717] oled:bg-black p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 tabular-nums">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[#5D4E3B] dark:text-[#A6ADB9]">
                <span className="font-semibold text-[#231B12] dark:text-[#F5F5F5]">
                  {telemetry.completedSteps}/7 bước
                </span>
                <span>·</span>
                <span
                  className={
                    telemetry.totalInputTokens === 0
                      ? 'text-[#6F5F4B] dark:text-[#A1A1AA]'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }
                >
                  Đệm {telemetry.avgCacheHitPct}%
                </span>
                <span>·</span>
                <span className="font-mono">
                  {telemetry.totalInputTokens.toLocaleString('vi-VN')} vào /{' '}
                  {telemetry.totalCachedTokens.toLocaleString('vi-VN')} đệm /{' '}
                  {telemetry.totalOutputTokens.toLocaleString('vi-VN')} ra
                </span>
                <span>·</span>
                <span className="font-mono font-semibold text-[#9A6B26] dark:text-[#60A5FA]">
                  ${telemetry.totalCostUsd.toFixed(4)} ({formatVnd(telemetry.totalCostUsd)})
                </span>
              </div>
              {cacheGroup !== 'PURE_CODE' && (
                <span className="px-1.5 py-0.5 rounded font-mono text-[10.5px] bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                  #{prefixHash}
                </span>
              )}
            </div>

            {(activeRun?.step_logs.length ?? 0) > 0 && (
              <div>
                <button
                  type="button"
                  onClick={() => setShowStepTelemetry((v) => !v)}
                  className="text-[11px] text-[#9A6B26] dark:text-[#60A5FA] hover:underline cursor-pointer"
                >
                  {showStepTelemetry
                    ? 'Ẩn chi tiết từng bước'
                    : `Xem chi tiết (${activeRun?.step_logs.length} bước)`}
                </button>
                {showStepTelemetry && activeRun && (
                  <div className="mt-2 pt-2 border-t sepia:border-[#DFD2B6] dark:border-[#1E222E] overflow-x-auto">
                    <table className="w-full text-left font-mono tabular-nums text-[10.5px]">
                      <thead className="text-[#6F5F4B] dark:text-[#9E9E9E] font-sans">
                        <tr>
                          <th className="py-1 pr-2">Bước</th>
                          <th className="py-1 pr-2">Đệm</th>
                          <th className="py-1 pr-2">Vào / Đệm / Ra</th>
                          <th className="py-1 text-right">Chi phí</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y sepia:divide-[#EAE0C8] dark:divide-[#1E222E]">
                        {activeRun.step_logs.map((log, i) => (
                          <tr key={`${log.step}-${i}`}>
                            <td className="py-1 pr-2">{log.step.replace('step', 'B')}</td>
                            <td className="py-1 pr-2 text-emerald-700 dark:text-emerald-400">
                              {log.cache_hit_pct}%
                            </td>
                            <td className="py-1 pr-2">
                              {log.input_tokens}/{log.cached_tokens}/{log.output_tokens}
                              {log.token_source === 'api' ? (
                                <span className="ml-1 text-[9.5px] font-sans text-emerald-700 dark:text-emerald-400">
                                  API
                                </span>
                              ) : log.token_source === 'estimated' ? (
                                <span className="ml-1 text-[9.5px] font-sans text-[#6F5F4B] dark:text-[#9CA3AF]">
                                  ~ước lượng
                                </span>
                              ) : null}
                            </td>
                            <td className="py-1 text-right text-[#9A6B26] dark:text-[#60A5FA]">
                              {formatVnd(log.est_cost_usd)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
};
