import React, { useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Flame, Target, Trophy, X } from 'lucide-react';
import {
  computeWritingStreakSummary,
  type WritingStreakStore,
} from '../../utils/writingStreak';

export interface WritingStreakModalProps {
  open: boolean;
  store: WritingStreakStore;
  onChangeDailyGoal: (goal: number) => void;
  onClose: () => void;
}

const QUICK_GOALS = [500, 1000, 1500, 2000] as const;

export const WritingStreakModal: React.FC<WritingStreakModalProps> = ({
  open,
  store,
  onChangeDailyGoal,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const summary = useMemo(() => computeWritingStreakSummary(store), [store]);
  const maxChartWords = useMemo(
    () =>
      Math.max(
        summary.dailyGoal,
        ...summary.last7Days.map((d) => d.words),
        100,
      ),
    [summary],
  );

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Chuỗi ngày viết và biểu đồ 7 ngày"
      className="fixed inset-0 z-[65] flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="fixed inset-0 bg-black/60" onClick={onClose} />

      <div className="relative z-10 w-full sm:max-w-md max-h-[82dvh] flex flex-col rounded-t-3xl sm:rounded-3xl border sepia:border-[#D5C6A5] sepia:bg-[#F4ECD8] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] oled:border-[#2F2F2F] oled:bg-[#111111] shadow-2xl overflow-hidden pb-safe animate-nf-sheet-up">
        <div className="pt-2.5 pb-1 flex justify-center shrink-0 sm:hidden">
          <span className="w-9 h-1 rounded-full sepia:bg-[#CBBBA0] dark:bg-[#3A3A3A] oled:bg-[#2F2F2F]" />
        </div>

        {/* Header */}
        <div className="px-4 py-2.5 border-b sepia:border-[#E2D6BC] dark:border-[#2A2A2A] oled:border-[#242424] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Flame className="w-4 h-4 shrink-0 sepia:text-[#8C5E1A] dark:text-amber-400" />
            <h2 className="font-display text-base font-semibold sepia:text-[#2A2117] dark:text-[#F3F3F3] oled:text-[#F0EEE9] truncate">
              Chuỗi ngày viết
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng chuỗi ngày viết"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl sepia:text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/10 nf-tap cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* 3 Stat Tiles */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-2xl border sepia:border-[#DDD0B3] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#212121] oled:border-[#242424] oled:bg-[#171717] p-2.5 text-center space-y-1">
              <div className="inline-flex items-center justify-center gap-1 text-[11px] sepia:text-[#6F5F4B] dark:text-[#A1A1AA]">
                <Flame className="w-3 h-3 sepia:text-[#8C5E1A] dark:text-amber-400" />
                <span>Hiện tại</span>
              </div>
              <div className="font-mono tabular-nums text-base font-semibold sepia:text-[#2A2117] dark:text-[#F3F3F3] oled:text-[#F0EEE9]">
                {summary.currentStreak} ngày
              </div>
            </div>

            <div className="rounded-2xl border sepia:border-[#DDD0B3] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#212121] oled:border-[#242424] oled:bg-[#171717] p-2.5 text-center space-y-1">
              <div className="inline-flex items-center justify-center gap-1 text-[11px] sepia:text-[#6F5F4B] dark:text-[#A1A1AA]">
                <Trophy className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                <span>Kỷ lục</span>
              </div>
              <div className="font-mono tabular-nums text-base font-semibold sepia:text-[#2A2117] dark:text-[#F3F3F3] oled:text-[#F0EEE9]">
                {summary.longestStreak} ngày
              </div>
            </div>

            <div className="rounded-2xl border sepia:border-[#DDD0B3] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#212121] oled:border-[#242424] oled:bg-[#171717] p-2.5 text-center space-y-1">
              <div className="inline-flex items-center justify-center gap-1 text-[11px] sepia:text-[#6F5F4B] dark:text-[#A1A1AA]">
                <Target className="w-3 h-3 sepia:text-[#8C5E1A] dark:text-[#60A5FA]" />
                <span>Hôm nay</span>
              </div>
              <div className="font-mono tabular-nums text-sm font-semibold sepia:text-[#2A2117] dark:text-[#F3F3F3] oled:text-[#F0EEE9] leading-tight">
                {summary.todayWords.toLocaleString('vi-VN')}
                <span className="block text-[10px] font-normal sepia:text-[#6F5F4B] dark:text-[#A1A1AA]">
                  / {summary.dailyGoal.toLocaleString('vi-VN')} chữ
                </span>
              </div>
            </div>
          </div>

          {/* 7-Day Pure CSS Bar Chart */}
          <section className="rounded-2xl border sepia:border-[#DDD0B3] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#212121] oled:border-[#242424] oled:bg-[#171717] p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold sepia:text-[#2A2117] dark:text-[#F3F3F3] oled:text-[#F0EEE9]">
                7 ngày gần nhất
              </span>
              <span className="font-mono tabular-nums text-[11px] sepia:text-[#6F5F4B] dark:text-[#A1A1AA]">
                {summary.todayPct}% mục tiêu
              </span>
            </div>

            <div className="grid grid-cols-7 gap-1.5 items-end h-32 pt-4">
              {summary.last7Days.map((day, idx) => {
                const isToday = idx === summary.last7Days.length - 1;
                const heightPct =
                  day.words > 0
                    ? Math.max(8, Math.round((day.words / maxChartWords) * 100))
                    : 4;
                const shortWords =
                  day.words >= 1000
                    ? `${(day.words / 1000).toFixed(1).replace('.', ',')}k`
                    : day.words > 0
                      ? String(day.words)
                      : '–';

                return (
                  <div
                    key={day.dateKey}
                    className="h-full flex flex-col items-center justify-end gap-1 min-w-0"
                    title={`${day.dateKey}: ${day.words.toLocaleString('vi-VN')} chữ`}
                  >
                    <span className="font-mono tabular-nums text-[9.5px] sepia:text-[#6F5F4B] dark:text-[#A1A1AA] leading-none whitespace-nowrap">
                      {shortWords}
                    </span>
                    <div className="w-full flex-1 flex items-end justify-center">
                      <div
                        style={{ height: `${heightPct}%` }}
                        className={`w-full max-w-[26px] rounded-t-md transition-all duration-300 ${
                          day.metGoal
                            ? 'bg-emerald-500'
                            : day.words > 0
                              ? 'sepia:bg-[#8C5E1A] dark:bg-[#2563EB] oled:bg-[#2563EB]'
                              : 'sepia:bg-[#E7DCC3] dark:bg-[#2E2E2E] oled:bg-[#242424]'
                        }`}
                      />
                    </div>
                    <span
                      className={`text-[10.5px] leading-none whitespace-nowrap ${
                        isToday
                          ? 'font-semibold sepia:text-[#8C5E1A] dark:text-[#60A5FA]'
                          : 'sepia:text-[#6F5F4B] dark:text-[#A1A1AA]'
                      }`}
                    >
                      {day.dayLabel}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Daily Word Goal Quick Selector */}
          <section className="space-y-2">
            <div className="text-xs font-semibold sepia:text-[#2A2117] dark:text-[#F3F3F3] oled:text-[#F0EEE9]">
              Mục tiêu chữ mỗi ngày
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {QUICK_GOALS.map((goal) => {
                const active = summary.dailyGoal === goal;
                return (
                  <button
                    key={goal}
                    type="button"
                    onClick={() => onChangeDailyGoal(goal)}
                    className={`min-h-[42px] px-2 rounded-xl border font-mono tabular-nums text-xs font-semibold whitespace-nowrap nf-tap cursor-pointer transition-colors ${
                      active
                        ? 'sepia:bg-[#C89B54] sepia:border-[#8C5E1A]/40 sepia:text-[#141414] dark:bg-[#2563EB] dark:border-[#2563EB] dark:text-white'
                        : 'sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8] sepia:text-[#2A2117] dark:border-[#333333] dark:bg-[#212121] dark:text-[#D4D4D8] oled:border-[#2F2F2F] oled:bg-[#171717] oled:text-[#D4D4D8]'
                    }`}
                  >
                    {goal.toLocaleString('vi-VN')}
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>,
    document.body,
  );
};
