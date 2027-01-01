import React, { useMemo, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { formatVnd } from '../../engines/aiClient';
import { analyzeMatrixCacheContinuity } from '../../engines/pipelineEngine';
import type { StudioSettings } from '../../types/database';
import type { PipelineRunRecord } from '../../types/pipeline';
import {
  aggregateAiTelemetry,
  formatCompactTokens,
  type ExtraAiTelemetryEntry,
} from '../../utils/aiTelemetryStats';

export interface AiCostCacheCardProps {
  settings: StudioSettings;
  pipelineRuns: PipelineRunRecord[];
  extraLogs?: ExtraAiTelemetryEntry[];
  projectId: string;
  currentChapterNum: number;
}

export const AiCostCacheCard: React.FC<AiCostCacheCardProps> = ({
  settings,
  pipelineRuns,
  extraLogs = [],
  projectId,
  currentChapterNum,
}) => {
  const [scope, setScope] = useState<'chapter' | 'month'>('chapter');

  const summary = useMemo(
    () =>
      aggregateAiTelemetry({
        pipelineRuns,
        extraLogs,
        projectId,
        currentChapterNum,
      }),
    [pipelineRuns, extraLogs, projectId, currentChapterNum],
  );

  const continuity = useMemo(
    () => analyzeMatrixCacheContinuity(settings),
    [settings],
  );

  const activeBucket = scope === 'chapter' ? summary.chapter : summary.month;

  return (
    <section
      aria-label="Thẻ chi phí và hiệu suất bộ nhớ đệm AI"
      className="rounded-2xl border sepia:border-[#DDD0B3] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] oled:border-[#242424] oled:bg-[#141414] p-3.5 space-y-2.5 text-xs"
    >
      {/* Header + Scope toggle */}
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold sepia:text-[#2A2117] dark:text-[#F3F3F3] oled:text-[#F0EEE9] whitespace-nowrap">
          Chi phí &amp; Cache AI
        </span>
        <div className="inline-flex items-center p-0.5 rounded-xl border sepia:border-[#DDD0B3] sepia:bg-[#EDE3CB] dark:border-[#2E2E2E] dark:bg-[#141414] oled:border-[#2A2A2A] oled:bg-black shrink-0">
          <button
            type="button"
            onClick={() => setScope('chapter')}
            className={`min-h-[34px] px-2.5 rounded-lg font-mono tabular-nums text-[11px] font-semibold whitespace-nowrap nf-tap cursor-pointer transition-colors ${
              scope === 'chapter'
                ? 'sepia:bg-[#FAF5E8] sepia:text-[#8C5E1A] dark:bg-[#2A2A2A] dark:text-[#F3F3F3] oled:bg-[#212121] oled:text-[#F0EEE9] shadow-xs'
                : 'sepia:text-[#6F5F4B] dark:text-[#A1A1AA]'
            }`}
          >
            Ch.{currentChapterNum}
          </button>
          <button
            type="button"
            onClick={() => setScope('month')}
            className={`min-h-[34px] px-2.5 rounded-lg font-mono tabular-nums text-[11px] font-semibold whitespace-nowrap nf-tap cursor-pointer transition-colors ${
              scope === 'month'
                ? 'sepia:bg-[#FAF5E8] sepia:text-[#8C5E1A] dark:bg-[#2A2A2A] dark:text-[#F3F3F3] oled:bg-[#212121] oled:text-[#F0EEE9] shadow-xs'
                : 'sepia:text-[#6F5F4B] dark:text-[#A1A1AA]'
            }`}
          >
            Tháng {summary.monthLabel}
          </button>
        </div>
      </div>

      {/* 3 Metric Tiles */}
      <div className="grid grid-cols-3 gap-2 font-mono tabular-nums">
        <div className="rounded-xl border sepia:border-[#E7DCC3] sepia:bg-[#F4ECD8] dark:border-[#2E2E2E] dark:bg-[#141414] oled:border-[#242424] oled:bg-black px-2 py-2 text-center min-w-0">
          <div className="font-sans text-[10.5px] sepia:text-[#6F5F4B] dark:text-[#A1A1AA] truncate">
            Cache Hit
          </div>
          <div
            className={`mt-0.5 text-sm font-semibold ${
              activeBucket.callCount > 0 && activeBucket.cacheHitPct >= 50
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'sepia:text-[#2A2117] dark:text-[#F3F3F3] oled:text-[#F0EEE9]'
            }`}
          >
            {activeBucket.cacheHitPct}%
          </div>
          <div className="font-sans text-[10px] sepia:text-[#6F5F4B] dark:text-[#A1A1AA] truncate">
            {activeBucket.callCount} lượt API
          </div>
        </div>

        <div className="rounded-xl border sepia:border-[#E7DCC3] sepia:bg-[#F4ECD8] dark:border-[#2E2E2E] dark:bg-[#141414] oled:border-[#242424] oled:bg-black px-1.5 py-2 text-center min-w-0">
          <div className="font-sans text-[10.5px] sepia:text-[#6F5F4B] dark:text-[#A1A1AA] truncate">
            Token
          </div>
          <div className="mt-0.5 text-[11px] font-semibold sepia:text-[#2A2117] dark:text-[#F3F3F3] oled:text-[#F0EEE9] whitespace-nowrap">
            {formatCompactTokens(activeBucket.inputTokens)}/
            {formatCompactTokens(activeBucket.cachedTokens)}/
            {formatCompactTokens(activeBucket.outputTokens)}
          </div>
          <div className="font-sans text-[10px] sepia:text-[#6F5F4B] dark:text-[#A1A1AA] truncate">
            Vào/Đệm/Ra
          </div>
        </div>

        <div className="rounded-xl border sepia:border-[#E7DCC3] sepia:bg-[#F4ECD8] dark:border-[#2E2E2E] dark:bg-[#141414] oled:border-[#242424] oled:bg-black px-2 py-2 text-center min-w-0">
          <div className="font-sans text-[10.5px] sepia:text-[#6F5F4B] dark:text-[#A1A1AA] truncate">
            Chi phí
          </div>
          <div className="mt-0.5 text-xs font-semibold sepia:text-[#8C5E1A] dark:text-[#60A5FA] truncate">
            {formatVnd(activeBucket.costUsd)}
          </div>
          <div className="text-[10px] sepia:text-[#6F5F4B] dark:text-[#A1A1AA] truncate">
            ${activeBucket.costUsd.toFixed(4)}
          </div>
        </div>
      </div>

      {/* Cache Continuity Warning */}
      {!continuity.unified && continuity.warning && (
        <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 flex items-start gap-1.5 text-[11px] leading-snug text-amber-800 dark:text-amber-300">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span className="line-clamp-2">{continuity.warning}</span>
        </div>
      )}
    </section>
  );
};
