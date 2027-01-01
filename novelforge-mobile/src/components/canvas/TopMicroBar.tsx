import React, { useEffect, useRef, useState } from 'react';
import { Bot, ChevronDown, Maximize2, Settings, Type } from 'lucide-react';
import type {
  ChapterRecord,
  ProjectRecord,
  ReaderFont,
  ReaderFontSize,
  ReaderTheme,
} from '../../types/database';

interface TopMicroBarProps {
  project: ProjectRecord;
  chapter: ChapterRecord;
  wordCount: number;
  lintIssueCount: number;
  wordGoalProgressPct?: number;
  wordGoalState?: 'empty' | 'below' | 'optimal' | 'over';
  saveState: 'saved' | 'saving' | 'unsaved';
  storageMode: 'local' | 'cloud';
  isPipelineRunning: boolean;
  hidden: boolean;
  theme: ReaderTheme;
  readerFont: ReaderFont;
  readerFontSize: ReaderFontSize;
  onOpenSidebar: () => void;
  onOpenAgent: () => void;
  onOpenArcSheet: () => void;
  onOpenReviewSheet: () => void;
  onChangeTheme: (theme: ReaderTheme) => void;
  onChangeReaderFont: (font: ReaderFont) => void;
  onChangeReaderFontSize: (size: ReaderFontSize) => void;
  onOpenSettings: () => void;
  onEnterFocusMode?: () => void;
  onOpenStreak?: () => void;
}

const THEME_OPTIONS: Array<{
  id: ReaderTheme;
  label: string;
  previewBg: string;
  previewInk: string;
  previewBorder: string;
}> = [
  {
    id: 'dark',
    label: 'Tối dịu',
    previewBg: 'bg-[#141414]',
    previewInk: 'text-[#F3F3F3]',
    previewBorder: 'border-[#333333]',
  },
  {
    id: 'oled',
    label: 'Đen sâu',
    previewBg: 'bg-black',
    previewInk: 'text-white',
    previewBorder: 'border-[#2E2E2E]',
  },
  {
    id: 'sepia',
    label: 'Giấy ấm',
    previewBg: 'bg-[#F4ECD8]',
    previewInk: 'text-[#2A2117]',
    previewBorder: 'border-[#CFC0A0]',
  },
];

const FONT_SIZES: ReaderFontSize[] = [16, 17, 18, 19];

export const TopMicroBar: React.FC<TopMicroBarProps> = React.memo(({
  project,
  chapter,
  wordCount,
  lintIssueCount,
  wordGoalProgressPct,
  wordGoalState,
  saveState,
  storageMode,
  isPipelineRunning,
  hidden,
  theme,
  readerFont,
  readerFontSize,
  onOpenSidebar,
  onOpenAgent,
  onOpenArcSheet,
  onOpenReviewSheet,
  onChangeTheme,
  onChangeReaderFont,
  onChangeReaderFontSize,
  onOpenSettings,
  onEnterFocusMode,
  onOpenStreak,
}) => {
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!appearanceOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setAppearanceOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAppearanceOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [appearanceOpen]);

  const statusDotClass = isPipelineRunning
    ? 'bg-[#D4A359]'
    : saveState === 'saving'
      ? 'bg-sky-400'
      : saveState === 'unsaved'
        ? 'bg-amber-400'
        : 'bg-emerald-500';

  const statusTitle = isPipelineRunning
    ? 'Trợ lý tự động đang chạy'
    : saveState === 'saving'
      ? 'Đang đồng bộ...'
      : saveState === 'unsaved'
        ? 'Chưa lưu'
        : storageMode === 'cloud'
          ? 'Đã đồng bộ đám mây'
          : 'Đã lưu trên thiết bị';

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-30 pt-safe transition-transform duration-200 ease-out border-b sepia:bg-[#F4ECD8]/96 sepia:border-[#DDD0B3] dark:bg-[#141414]/96 dark:border-[#2A2A2A] oled:bg-black/96 oled:border-[#242424] ${
        hidden && !appearanceOpen ? '-translate-y-full' : 'translate-y-0'
      }`}
    >
      <div className="max-w-7xl mx-auto h-12 px-2 sm:px-6 flex items-center justify-between gap-1">
        {/* Left: Minimal = Sidebar button (44x44) + Ch.137 ▾ · 1,720 chữ */}
        <div className="flex items-center gap-0.5 sm:gap-1.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={onOpenSidebar}
            className="min-h-[44px] min-w-[44px] -ml-1 flex items-center justify-center rounded-xl text-[#2A2117] dark:text-[#F3F3F3] hover:bg-black/5 dark:hover:bg-white/5 nf-tap cursor-pointer shrink-0"
            aria-label="Mở thanh điều hướng"
          >
            <span className="flex flex-col gap-[4.5px] w-[17px]" aria-hidden="true">
              <span className="block h-[1.8px] w-full rounded-full bg-current" />
              <span className="block h-[1.8px] w-[11px] rounded-full bg-current" />
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenArcSheet}
            className="min-h-[44px] px-1.5 rounded-xl flex items-center gap-1.5 text-xs sm:text-sm min-w-0 truncate nf-tap hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
          >
            <span
              className={`w-2 h-2 rounded-full shrink-0 ring-2 ring-black/5 dark:ring-white/10 ${statusDotClass}`}
              title={statusTitle}
              aria-label={statusTitle}
            />
            <span className="inline-flex items-center gap-0.5 font-mono tabular-nums font-semibold text-[#8E5E1E] dark:text-[#60A5FA] whitespace-nowrap shrink-0">
              <span>Ch.{chapter.chapter_num}</span>
              <ChevronDown className="w-3.5 h-3.5 opacity-75 shrink-0" />
            </span>
            <span aria-hidden="true" className="text-[#C7B79A] dark:text-[#3E3E3E] shrink-0">
              ·
            </span>
            <span className="font-mono tabular-nums text-[11px] sm:text-xs text-[#6F5F4B]/85 dark:text-[#A1A1AA] whitespace-nowrap shrink-0">
              {wordCount.toLocaleString('vi-VN')} chữ
            </span>
          </button>
          <span
            aria-hidden="true"
            className="hidden md:inline text-[#C9B794] dark:text-[#383838]"
          >
            ·
          </span>
          <span className="hidden md:inline text-xs text-[#6F5F4B] dark:text-[#A1A1AA] truncate">
            {chapter.title} ({project.current_inworld_date})
          </span>
        </div>

        {/* Right: Mobile (< lg) max 2 buttons (Aa + Focus Mode); Desktop (lg+) adds lint pill + Bot + Settings */}
        <div className="flex items-center gap-0.5 sm:gap-1 shrink-0 relative" ref={popoverRef}>
          {lintIssueCount > 0 && (
            <button
              type="button"
              onClick={onOpenReviewSheet}
              className="hidden lg:flex min-h-[44px] px-1 items-center nf-tap cursor-pointer"
              title="Mở bộ quét từ cấm"
            >
              <span className="inline-flex items-center gap-1 min-h-[26px] px-2 rounded-full text-[11px] font-mono tabular-nums font-semibold text-red-700 dark:text-red-300 bg-red-500/12 border border-red-500/20 hover:bg-red-500/18 whitespace-nowrap">
                <span>{lintIssueCount}</span>
                <span className="font-sans font-medium">lỗi</span>
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenAgent}
            className="hidden lg:flex relative min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#8C5E1A] dark:text-[#60A5FA] sepia:hover:bg-[#C89B54]/12 dark:hover:bg-[#3B82F6]/16 nf-tap cursor-pointer"
            aria-label="Mở Trợ lý AI"
            title="Chuyển nhanh sang Trợ lý AI"
          >
            <Bot className="w-[18px] h-[18px]" />
            {isPipelineRunning && (
              <span className="absolute top-2 right-2 w-2 h-2 rounded-full sepia:bg-[#C89B54] dark:bg-[#3B82F6] animate-pulse ring-2 sepia:ring-[#F4ECD8] dark:ring-[#141414] oled:ring-black" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setAppearanceOpen((v) => !v)}
            className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl nf-tap cursor-pointer ${
              appearanceOpen
                ? 'sepia:bg-[#C89B54]/18 dark:bg-[#3B82F6]/22 text-[#8E5E1E] dark:text-[#60A5FA]'
                : 'text-[#5D4E3B] hover:text-[#2A2117] dark:text-[#A1A1AA] dark:hover:text-[#F3F0E8] hover:bg-black/5 dark:hover:bg-[#191D26]'
            }`}
            aria-label="Cỡ chữ, phông chữ và giao diện đọc"
            aria-expanded={appearanceOpen}
          >
            <Type className="w-[18px] h-[18px]" />
          </button>

          {onEnterFocusMode && (
            <button
              type="button"
              onClick={() => {
                setAppearanceOpen(false);
                onEnterFocusMode();
              }}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#5D4E3B] hover:text-[#2A2117] dark:text-[#A1A1AA] dark:hover:text-[#F3F0E8] hover:bg-black/5 dark:hover:bg-[#191D26] nf-tap cursor-pointer"
              aria-label="Bật chế độ tập trung"
              title="Chế độ tập trung"
            >
              <Maximize2 className="w-[17px] h-[17px]" />
            </button>
          )}

          <button
            type="button"
            onClick={onOpenSettings}
            className="hidden sm:flex min-h-[44px] min-w-[44px] -mr-1 items-center justify-center rounded-xl text-[#5D4E3B] hover:text-[#2A2117] dark:text-[#A1A1AA] dark:hover:text-[#F3F0E8] hover:bg-black/5 dark:hover:bg-[#191D26] nf-tap cursor-pointer"
            aria-label="Mở cài đặt phòng viết"
          >
            <Settings className="w-[18px] h-[18px]" />
          </button>

          {/* Apple Books / Readwise Reader style Appearance Popover */}
          {appearanceOpen && (
            <div
              role="dialog"
              aria-label="Tùy chỉnh hiển thị bản thảo"
              className="absolute right-0 top-[52px] w-[min(20.5rem,calc(100vw-1.5rem))] rounded-3xl border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8]/98 dark:border-[#333333] dark:bg-[#212121]/98 oled:border-[#2F2F2F] oled:bg-[#141414]/98 shadow-2xl shadow-black/15 dark:shadow-black/60 p-4 space-y-4 z-50 animate-nf-fade-in"
            >
              {/* 3 Reading Themes with live "Aa" swatch cards */}
              <div className="space-y-2">
                <div className="text-[11px] font-medium text-[#6F5F4B] dark:text-[#A1A1AA]">
                  Chế độ màu nền
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {THEME_OPTIONS.map((opt) => {
                    const isSelected = theme === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChangeTheme(opt.id)}
                        className={`min-h-[68px] p-2 rounded-2xl border flex flex-col items-center justify-center gap-1.5 text-xs nf-tap cursor-pointer transition-colors ${
                          isSelected
                            ? 'sepia:border-[#C89B54] dark:border-[#3B82F6] ring-1 sepia:ring-[#C89B54]/40 dark:ring-[#3B82F6]/40 sepia:bg-[#C89B54]/10 dark:bg-[#3B82F6]/15 text-[#8E5E1E] dark:text-[#60A5FA] font-semibold'
                            : 'sepia:border-[#DDD0B3] sepia:bg-[#F4ECD8]/50 dark:border-[#2F2F2F] dark:bg-[#1A1A1A] oled:border-[#2A2A2A] oled:bg-[#06070A] text-[#5D4E3B] dark:text-[#A1A1AA] font-medium'
                        }`}
                      >
                        <span
                          className={`w-full h-8 rounded-xl border flex items-center justify-center text-sm font-semibold ${
                            readerFont === 'serif' ? 'font-reader-serif' : 'font-reader-sans'
                          } ${opt.previewBg} ${opt.previewInk} ${opt.previewBorder}`}
                        >
                          Aa
                        </span>
                        <span className="text-[11px] whitespace-nowrap leading-none">
                          {opt.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p className="text-[10.5px] leading-snug text-[#6F5F4B] dark:text-[#A1A1AA]">
                  Khuyên dùng Giấy ấm hoặc Tối dịu trên màn hình LCD.
                </p>
              </div>

              {/* Font Size 16px - 19px (clean segmented bar) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px] text-[#6F5F4B] dark:text-[#A1A1AA]">
                  <span className="font-medium">Cỡ chữ bản thảo</span>
                  <span className="font-mono tabular-nums font-medium">{readerFontSize}px</span>
                </div>
                <div className="grid grid-cols-4 gap-1 p-1 rounded-2xl border sepia:border-[#DDD0B3] sepia:bg-[#EFE4CC]/70 dark:border-[#2F2F2F] dark:bg-[#171717] oled:border-[#2A2A2A] oled:bg-[#050608]">
                  {FONT_SIZES.map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => onChangeReaderFontSize(sz)}
                      className={`min-h-[40px] rounded-xl font-mono tabular-nums text-xs nf-tap cursor-pointer transition-colors ${
                        readerFontSize === sz
                          ? 'sepia:bg-[#FAF5E8] sepia:text-[#231B12] dark:bg-[#2E2E2E] dark:text-[#F3F3F3] oled:bg-[#262626] oled:text-[#F0EEE9] font-semibold shadow-xs'
                          : 'text-[#6F5F4B] dark:text-[#A1A1AA] font-medium'
                      }`}
                    >
                      {sz}px
                    </button>
                  ))}
                </div>
              </div>

              {/* Font Family Toggle */}
              <div className="space-y-2">
                <div className="text-[11px] font-medium text-[#6F5F4B] dark:text-[#A1A1AA]">
                  Phông chữ (giãn dòng 1,75)
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onChangeReaderFont('serif')}
                    className={`min-h-[44px] px-2.5 rounded-xl border text-xs font-reader-serif font-medium nf-tap cursor-pointer whitespace-nowrap ${
                      readerFont === 'serif'
                        ? 'sepia:border-[#C89B54] dark:border-[#3B82F6] sepia:bg-[#C89B54]/14 dark:bg-[#3B82F6]/18 text-[#8E5E1E] dark:text-[#60A5FA]'
                        : 'sepia:border-[#DDD0B3] sepia:bg-[#F4ECD8]/50 dark:border-[#2F2F2F] dark:bg-[#1A1A1A] oled:border-[#2A2A2A] oled:bg-[#06070A] text-[#5D4E3B] dark:text-[#A1A1AA]'
                    }`}
                  >
                    Có chân · Văn học
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeReaderFont('sans')}
                    className={`min-h-[44px] px-2.5 rounded-xl border text-xs font-reader-sans font-medium nf-tap cursor-pointer whitespace-nowrap ${
                      readerFont === 'sans'
                        ? 'sepia:border-[#C89B54] dark:border-[#3B82F6] sepia:bg-[#C89B54]/14 dark:bg-[#3B82F6]/18 text-[#8E5E1E] dark:text-[#60A5FA]'
                        : 'sepia:border-[#DDD0B3] sepia:bg-[#F4ECD8]/50 dark:border-[#2F2F2F] dark:bg-[#1A1A1A] oled:border-[#2A2A2A] oled:bg-[#06070A] text-[#5D4E3B] dark:text-[#A1A1AA]'
                    }`}
                  >
                    Không chân · Sắc nét
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Ultra-thin 2px word goal progress indicator flush with bottom edge of TopMicroBar */}
      {wordGoalProgressPct !== undefined && (
        onOpenStreak ? (
          <button
            type="button"
            onClick={onOpenStreak}
            aria-label="Xem chuỗi ngày viết"
            title="Chạm để xem chuỗi ngày viết & biểu đồ 7 ngày"
            className="absolute bottom-0 left-0 right-0 h-3 flex items-end cursor-pointer bg-transparent border-0 p-0 focus:outline-none"
          >
            <div className="w-full h-[2px] sepia:bg-[#E7DCC3]/70 dark:bg-[#242424] oled:bg-[#1A1A1A] overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  wordGoalState === 'optimal'
                    ? 'bg-emerald-500'
                    : wordGoalState === 'over'
                      ? 'bg-amber-500'
                      : 'sepia:bg-[#8C5E1A] dark:bg-[#2563EB] oled:bg-[#2563EB]'
                }`}
                style={{ width: `${Math.max(0, Math.min(100, wordGoalProgressPct))}%` }}
              />
            </div>
          </button>
        ) : (
          <div
            aria-hidden="true"
            className="absolute bottom-0 left-0 right-0 h-[2px] sepia:bg-[#E7DCC3]/70 dark:bg-[#242424] oled:bg-[#1A1A1A] overflow-hidden pointer-events-none"
          >
            <div
              className={`h-full transition-all duration-300 ${
                wordGoalState === 'optimal'
                  ? 'bg-emerald-500'
                  : wordGoalState === 'over'
                    ? 'bg-amber-500'
                    : 'sepia:bg-[#8C5E1A] dark:bg-[#2563EB] oled:bg-[#2563EB]'
              }`}
              style={{ width: `${Math.max(0, Math.min(100, wordGoalProgressPct))}%` }}
            />
          </div>
        )
      )}
    </header>
  );
});
