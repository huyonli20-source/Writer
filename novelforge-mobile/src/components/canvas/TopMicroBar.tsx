import React, { useEffect, useRef, useState } from 'react';
import { Settings, Type } from 'lucide-react';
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
  saveState: 'saved' | 'saving' | 'unsaved';
  storageMode: 'local' | 'cloud';
  isPipelineRunning: boolean;
  hidden: boolean;
  theme: ReaderTheme;
  readerFont: ReaderFont;
  readerFontSize: ReaderFontSize;
  onOpenArcSheet: () => void;
  onOpenReviewSheet: () => void;
  onChangeTheme: (theme: ReaderTheme) => void;
  onChangeReaderFont: (font: ReaderFont) => void;
  onChangeReaderFontSize: (size: ReaderFontSize) => void;
  onOpenSettings: () => void;
}

const THEME_OPTIONS: Array<{ id: ReaderTheme; label: string; swatch: string }> = [
  { id: 'dark', label: 'Tối dịu', swatch: 'bg-[#0E1014] border-[#343B4D]' },
  { id: 'oled', label: 'Đen sâu', swatch: 'bg-black border-[#2C313E]' },
  { id: 'sepia', label: 'Giấy ấm', swatch: 'bg-[#F4ECD8] border-[#C9B794]' },
];

const FONT_SIZES: ReaderFontSize[] = [17, 18, 19];

export const TopMicroBar: React.FC<TopMicroBarProps> = ({
  project,
  chapter,
  wordCount,
  lintIssueCount,
  saveState,
  storageMode,
  isPipelineRunning,
  hidden,
  theme,
  readerFont,
  readerFontSize,
  onOpenArcSheet,
  onOpenReviewSheet,
  onChangeTheme,
  onChangeReaderFont,
  onChangeReaderFontSize,
  onOpenSettings,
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
      className={`fixed top-0 left-0 right-0 z-30 pt-safe transition-transform duration-200 ease-out backdrop-blur-md border-b sepia:bg-[#F4ECD8]/92 sepia:border-[#DDD0B3] dark:bg-[#0E1014]/92 dark:border-[#1E222B] oled:bg-black/92 oled:border-[#1A1D24] ${
        hidden && !appearanceOpen ? '-translate-y-full' : 'translate-y-0'
      }`}
    >
      <div className="max-w-7xl mx-auto h-12 px-3 sm:px-6 flex items-center justify-between gap-2">
        {/* Left: Minimal Micro-Bar Ch.137 · 1,720 chữ + live pipeline/sync status dot */}
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onOpenArcSheet}
            className="min-h-[44px] -ml-1.5 px-2 rounded-xl flex items-center gap-2 text-xs sm:text-sm truncate nf-tap hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
          >
            <span
              className={`w-2 h-2 rounded-full shrink-0 ring-2 ring-black/5 dark:ring-white/10 ${statusDotClass}`}
              title={statusTitle}
              aria-label={statusTitle}
            />
            <span className="font-mono tabular-nums font-semibold text-[#8E5E1E] dark:text-[#E2B467] whitespace-nowrap shrink-0">
              Ch.{chapter.chapter_num}
            </span>
            <span aria-hidden="true" className="text-[#B8A88C] dark:text-[#3A4152]">
              ·
            </span>
            <span className="font-mono tabular-nums text-[#5D4E3B] dark:text-[#A6ADB9] whitespace-nowrap shrink-0">
              {wordCount.toLocaleString('vi-VN')} chữ
            </span>
          </button>
          <span
            aria-hidden="true"
            className="hidden md:inline text-[#C9B794] dark:text-[#2E3442]"
          >
            ·
          </span>
          <span className="hidden md:inline text-xs text-[#6F5F4B] dark:text-[#8E95A2] truncate">
            {chapter.title} ({project.current_inworld_date})
          </span>
        </div>

        {/* Right: Quiet lint count + Aa Reader Typography/Theme + Settings */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 relative" ref={popoverRef}>
          {lintIssueCount > 0 && (
            <button
              type="button"
              onClick={onOpenReviewSheet}
              className="min-h-[44px] px-2.5 rounded-xl flex items-center gap-1 text-xs font-mono tabular-nums font-semibold text-red-700 dark:text-red-400 bg-red-500/10 hover:bg-red-500/15 nf-tap whitespace-nowrap cursor-pointer"
              title="Mở bộ quét từ cấm"
            >
              <span>{lintIssueCount}</span>
              <span className="hidden xs:inline font-sans font-medium">lỗi</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setAppearanceOpen((v) => !v)}
            className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl nf-tap cursor-pointer ${
              appearanceOpen
                ? 'bg-[#C89B54]/20 text-[#8E5E1E] dark:text-[#E2B467]'
                : 'text-[#5D4E3B] hover:text-[#2A2117] dark:text-[#9DA3AE] dark:hover:text-[#F3F0E8] hover:bg-black/5 dark:hover:bg-[#191D26]'
            }`}
            aria-label="Cỡ chữ, phông chữ và giao diện đọc"
            aria-expanded={appearanceOpen}
          >
            <Type className="w-[18px] h-[18px]" />
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="min-h-[44px] min-w-[44px] -mr-1 flex items-center justify-center rounded-xl text-[#5D4E3B] hover:text-[#2A2117] dark:text-[#9DA3AE] dark:hover:text-[#F3F0E8] hover:bg-black/5 dark:hover:bg-[#191D26] nf-tap cursor-pointer"
            aria-label="Mở cài đặt phòng viết"
          >
            <Settings className="w-[18px] h-[18px]" />
          </button>

          {/* Compact Reader Appearance Popover */}
          {appearanceOpen && (
            <div
              role="dialog"
              aria-label="Tùy chỉnh hiển thị bản thảo"
              className="absolute right-0 top-[52px] w-[min(20rem,calc(100vw-1.5rem))] rounded-2xl border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8] dark:border-[#293040] dark:bg-[#141821] oled:border-[#242834] oled:bg-[#0B0C10] shadow-2xl p-4 space-y-4 z-50 animate-nf-fade-in"
            >
              {/* Font Family Toggle */}
              <div className="space-y-2">
                <div className="text-xs font-medium text-[#6F5F4B] dark:text-[#8E95A2]">
                  Phông chữ bản thảo (giãn dòng 1,75)
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onChangeReaderFont('serif')}
                    className={`min-h-[44px] px-2 rounded-xl border text-xs font-reader-serif font-medium nf-tap cursor-pointer ${
                      readerFont === 'serif'
                        ? 'border-[#C89B54] bg-[#C89B54]/18 text-[#8E5E1E] dark:text-[#E2B467]'
                        : 'sepia:border-[#DDD0B3] sepia:bg-[#F4ECD8]/60 dark:border-[#262C3A] dark:bg-[#10131B] oled:bg-[#06070A] text-[#5D4E3B] dark:text-[#9DA3AE]'
                    }`}
                  >
                    Có chân · Văn học
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeReaderFont('sans')}
                    className={`min-h-[44px] px-2 rounded-xl border text-xs font-reader-sans font-medium nf-tap cursor-pointer ${
                      readerFont === 'sans'
                        ? 'border-[#C89B54] bg-[#C89B54]/18 text-[#8E5E1E] dark:text-[#E2B467]'
                        : 'sepia:border-[#DDD0B3] sepia:bg-[#F4ECD8]/60 dark:border-[#262C3A] dark:bg-[#10131B] oled:bg-[#06070A] text-[#5D4E3B] dark:text-[#9DA3AE]'
                    }`}
                  >
                    Không chân · Sắc nét
                  </button>
                </div>
              </div>

              {/* Font Size 17px - 19px */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-[#6F5F4B] dark:text-[#8E95A2]">
                  <span>Cỡ chữ đọc / viết</span>
                  <span className="font-mono tabular-nums font-medium">{readerFontSize}px</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {FONT_SIZES.map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => onChangeReaderFontSize(sz)}
                      className={`min-h-[44px] rounded-xl border font-mono tabular-nums text-xs font-medium nf-tap cursor-pointer ${
                        readerFontSize === sz
                          ? 'border-[#C89B54] bg-[#C89B54]/18 text-[#8E5E1E] dark:text-[#E2B467]'
                          : 'sepia:border-[#DDD0B3] sepia:bg-[#F4ECD8]/60 dark:border-[#262C3A] dark:bg-[#10131B] oled:bg-[#06070A] text-[#5D4E3B] dark:text-[#9DA3AE]'
                      }`}
                    >
                      {sz}px
                    </button>
                  ))}
                </div>
              </div>

              {/* 3 Reading Themes: Dark | OLED Black | Warm Sepia */}
              <div className="space-y-2">
                <div className="text-xs font-medium text-[#6F5F4B] dark:text-[#8E95A2]">
                  Chế độ màu nền
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {THEME_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeTheme(opt.id)}
                      className={`min-h-[48px] px-2 py-2 rounded-xl border flex flex-col items-center justify-center gap-1.5 text-xs font-medium nf-tap cursor-pointer ${
                        theme === opt.id
                          ? 'border-[#C89B54] bg-[#C89B54]/18 text-[#8E5E1E] dark:text-[#E2B467]'
                          : 'sepia:border-[#DDD0B3] sepia:bg-[#F4ECD8]/60 dark:border-[#262C3A] dark:bg-[#10131B] oled:bg-[#06070A] text-[#5D4E3B] dark:text-[#9DA3AE]'
                      }`}
                    >
                      <span className={`w-4 h-4 rounded-full border ${opt.swatch}`} />
                      <span className="whitespace-nowrap">{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
