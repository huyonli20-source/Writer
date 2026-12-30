import React from 'react';
import { Check, Sparkles } from 'lucide-react';
import type {
  ArcOutlineRecord,
  ChapterRecord,
  CodexEntry,
  ProjectRecord,
  RpgStateRecord,
} from '../../types/database';
import type { Tier1LintReport } from '../../types/linter';

const STAT_LABELS: Record<'str' | 'con' | 'agi' | 'spi', string> = {
  str: 'Lực',
  con: 'Thể',
  agi: 'Nhanh',
  spi: 'Thần',
};

export interface ChapterReferencePanelProps {
  project: ProjectRecord;
  chapter: ChapterRecord;
  arc: ArcOutlineRecord | undefined;
  povCharacter: CodexEntry | undefined;
  rpgState: RpgStateRecord | null;
  lintReport: Tier1LintReport;
  onOpenAgentSheet: () => void;
  onOpenReviewSheet: () => void;
  onOpenCodexRpg: () => void;
  onSelectLintMatch: (matchId: string) => void;
}

export const ChapterReferencePanel: React.FC<ChapterReferencePanelProps> = ({
  project,
  chapter,
  arc,
  povCharacter,
  rpgState,
  lintReport,
  onOpenAgentSheet,
  onOpenReviewSheet,
  onOpenCodexRpg,
  onSelectLintMatch,
}) => {
  return (
    <div className="space-y-4 sm:space-y-5">
      {/* 1. Thẻ Chặng & ngày trong truyện */}
      <div className="rounded-2xl border sepia:border-[#DDD0B3] sepia:bg-[#FAF5E8] dark:border-[#232732] dark:bg-[#212121] oled:border-[#2A2A2A] oled:bg-[#111111] p-4 sm:p-5 space-y-1">
        <div className="text-xs font-medium text-[#231B12] dark:text-[#E5E0D5] truncate">
          {arc ? `${arc.arc_code} ${arc.title}` : chapter.arc_code}
        </div>
        <div className="text-xs text-[#6F5F4B] dark:text-[#A1A1AA] truncate">
          {project.current_inworld_date}
        </div>
      </div>

      {/* 2. Trọng tâm chương hiện tại */}
      <section className="rounded-2xl border sepia:border-[#DDD0B3] sepia:bg-[#FAF5E8] dark:border-[#232732] dark:bg-[#212121] oled:border-[#2A2A2A] oled:bg-[#111111] p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold text-[#231B12] dark:text-[#F5F5F5]">
            Trọng tâm chương hiện tại
          </h2>
          <button
            type="button"
            onClick={onOpenAgentSheet}
            className="inline-flex items-center gap-1 min-h-[36px] text-xs font-medium text-[#8E5E1E] dark:text-[#60A5FA] hover:underline whitespace-nowrap shrink-0 cursor-pointer nf-tap"
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>Mở Trợ lý</span>
          </button>
        </div>
        <p className="text-xs leading-relaxed text-[#5D4E3B] dark:text-[#A6ADB9]">
          {chapter.outline_json?.premise || 'Chưa có tóm tắt định hướng chương.'}
        </p>
        <div className="pt-3 border-t sepia:border-[#E6DBC2] dark:border-[#1F2430] oled:border-[#242424] text-xs">
          <span className="text-[#6F5F4B] dark:text-[#9E9E9E]">Móc câu cuối chương: </span>
          <span className="text-[#2A2117] dark:text-[#D4D4D8]">
            {chapter.outline_json?.cliffhanger_goal || '—'}
          </span>
        </div>
      </section>

      {/* 3. Chỉ số & Kho đồ */}
      {rpgState && (
        <section className="rounded-2xl border sepia:border-[#DDD0B3] sepia:bg-[#FAF5E8] dark:border-[#232732] dark:bg-[#212121] oled:border-[#2A2A2A] oled:bg-[#111111] p-4 sm:p-5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-semibold text-[#231B12] dark:text-[#F5F5F5] min-w-0 truncate">
              Chỉ số &amp; Kho đồ · {povCharacter?.name ?? 'Nhân vật chính'}
            </h2>
            <button
              type="button"
              onClick={onOpenCodexRpg}
              className="min-h-[36px] inline-flex items-center text-xs font-medium text-[#8E5E1E] dark:text-[#60A5FA] hover:underline whitespace-nowrap shrink-0 cursor-pointer nf-tap"
            >
              Chi tiết
            </button>
          </div>
          <div className="text-xs text-[#5D4E3B] dark:text-[#A6ADB9]">
            {rpgState.realm} · Mốc hệ thống {rpgState.lilith_tier}
          </div>
          <div className="grid grid-cols-4 gap-2 pt-1 text-center">
            {(['str', 'con', 'agi', 'spi'] as const).map((k) => (
              <div
                key={k}
                className="rounded-xl sepia:bg-[#F1E7CF] sepia:border-[#DDD0B3] dark:bg-[#171717] dark:border-[#212633] oled:bg-black oled:border-[#2A2A2A] border py-1.5"
              >
                <div className="text-[10px] font-medium text-[#6F5F4B] dark:text-[#9E9E9E]">
                  {STAT_LABELS[k]}
                </div>
                <div className="font-mono tabular-nums text-xs font-semibold text-[#231B12] dark:text-[#F5F5F5]">
                  {rpgState.stats[k]}
                </div>
              </div>
            ))}
          </div>
          <div className="text-[11px] font-mono tabular-nums text-[#6F5F4B] dark:text-[#A1A1AA]">
            Trần {rpgState.stat_caps.current_cap} (+{rpgState.stat_caps.cap_bonus_pct}%) ·{' '}
            {rpgState.currency.gold} kim {rpgState.currency.silver} ngân ·{' '}
            {rpgState.currency.contribution} cống hiến
          </div>
        </section>
      )}

      {/* 4. Quét từ cấm miễn phí */}
      <section className="rounded-2xl border sepia:border-[#DDD0B3] sepia:bg-[#FAF5E8] dark:border-[#232732] dark:bg-[#212121] oled:border-[#2A2A2A] oled:bg-[#111111] p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold text-[#231B12] dark:text-[#F5F5F5]">
            Quét từ cấm (Miễn phí)
          </h2>
          <button
            type="button"
            onClick={onOpenReviewSheet}
            className="min-h-[36px] inline-flex items-center text-xs font-medium text-[#8E5E1E] dark:text-[#60A5FA] hover:underline whitespace-nowrap shrink-0 cursor-pointer nf-tap"
          >
            Khóa sổ chương
          </button>
        </div>

        {lintReport.matches.length === 0 ? (
          <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400">
            <Check className="w-4 h-4 shrink-0" />
            <span>Bản thảo hiện tại sạch từ cấm 00d.</span>
          </div>
        ) : (
          <div className="space-y-2">
            {lintReport.matches.slice(0, 5).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onSelectLintMatch(m.id)}
                className="w-full min-h-[44px] text-left p-2.5 rounded-xl border sepia:border-[#E2D6BA] sepia:bg-[#F3E9D2] dark:border-[#212633] dark:bg-[#171717] oled:border-[#2A2A2A] oled:bg-black sepia:hover:border-[#C89B54]/60 dark:hover:border-[#3B82F6]/60 transition-colors cursor-pointer nf-tap"
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-mono text-red-700 dark:text-red-400 shrink-0">
                    {m.ruleCode}
                  </span>
                  <span className="text-[#6F5F4B] dark:text-[#9E9E9E] truncate">{m.label}</span>
                </div>
                <div className="mt-1 text-xs text-[#2A2117] dark:text-[#D4D4D8] truncate">
                  “{m.matchedText}”
                </div>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
