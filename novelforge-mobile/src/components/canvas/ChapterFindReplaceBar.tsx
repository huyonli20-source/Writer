import React, { useEffect, useRef } from 'react';
import { ChevronDown, ChevronUp, Search, X } from 'lucide-react';

export interface ChapterFindReplaceBarProps {
  query: string;
  replacement: string;
  caseSensitive: boolean;
  accentInsensitive: boolean;
  matchesCount: number;
  activeIndex: number;
  onQueryChange: (next: string) => void;
  onReplacementChange: (next: string) => void;
  onToggleCaseSensitive: () => void;
  onToggleAccentInsensitive: () => void;
  onNext: () => void;
  onPrev: () => void;
  onReplaceCurrent: () => void;
  onReplaceAll: () => void;
  onClose: () => void;
}

export const ChapterFindReplaceBar: React.FC<ChapterFindReplaceBarProps> = ({
  query,
  replacement,
  caseSensitive,
  accentInsensitive,
  matchesCount,
  activeIndex,
  onQueryChange,
  onReplacementChange,
  onToggleCaseSensitive,
  onToggleAccentInsensitive,
  onNext,
  onPrev,
  onReplaceCurrent,
  onReplaceAll,
  onClose,
}) => {
  const queryInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    queryInputRef.current?.focus();
    queryInputRef.current?.select();
  }, []);

  const counterLabel =
    query.length === 0
      ? ''
      : matchesCount > 0
        ? `${Math.min(activeIndex, matchesCount - 1) + 1}/${matchesCount}`
        : '0/0';

  return (
    <div
      role="region"
      aria-label="Tìm và thay thế trong chương"
      className="rounded-2xl border sepia:border-[#DDD0B3] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] oled:border-[#2F2F2F] oled:bg-[#171717] p-2.5 space-y-2 animate-nf-fade-in"
    >
      {/* Row 1: Find input, counter, Aa & Đ/D toggles, Prev/Next, Close */}
      <div className="flex items-center gap-1 min-w-0">
        <div className="flex-1 min-w-0 flex items-center gap-1.5 min-h-[40px] px-2.5 rounded-xl border sepia:border-[#D5C6A5] sepia:bg-[#F4ECD8] dark:border-[#303030] dark:bg-[#141414] oled:border-[#2F2F2F] oled:bg-black focus-within:sepia:border-[#C89B54] focus-within:dark:border-[#3B82F6]">
          <Search className="w-3.5 h-3.5 shrink-0 text-[#6F5F4B] dark:text-[#9E9E9E]" />
          <input
            ref={queryInputRef}
            type="text"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                if (e.shiftKey) {
                  onPrev();
                } else {
                  onNext();
                }
              } else if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              }
            }}
            placeholder="Tìm trong chương..."
            aria-label="Tìm trong chương"
            className="flex-1 min-w-0 bg-transparent text-[16px] sm:text-xs text-[#2A2117] dark:text-[#F3F3F3] oled:text-[#F0EEE9] placeholder:text-[#8E7D67] dark:placeholder:text-[#8E8E8E] focus:outline-none"
          />
          {counterLabel && (
            <span className="font-mono tabular-nums text-[11px] text-[#6F5F4B] dark:text-[#A1A1AA] whitespace-nowrap shrink-0">
              {counterLabel}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleCaseSensitive}
          aria-pressed={caseSensitive}
          aria-label="Phân biệt chữ hoa, chữ thường"
          title="Phân biệt chữ hoa, chữ thường"
          className={`min-h-[38px] min-w-[34px] px-1.5 shrink-0 rounded-xl border text-[11px] font-mono font-semibold flex items-center justify-center nf-tap cursor-pointer transition-colors ${
            caseSensitive
              ? 'sepia:border-[#C89B54] sepia:bg-[#C89B54]/18 sepia:text-[#8C5E1A] dark:border-[#3B82F6] dark:bg-[#3B82F6]/20 dark:text-[#60A5FA] oled:border-[#3B82F6] oled:bg-[#3B82F6]/22 oled:text-[#60A5FA]'
              : 'sepia:border-[#DDD0B3] sepia:bg-[#F4ECD8] sepia:text-[#6F5F4B] dark:border-[#2E2E2E] dark:bg-[#212121] dark:text-[#A1A1AA] oled:border-[#2F2F2F] oled:bg-[#212121] oled:text-[#A1A1AA]'
          }`}
        >
          Aa
        </button>

        <button
          type="button"
          onClick={onToggleAccentInsensitive}
          aria-pressed={accentInsensitive}
          aria-label="Tìm không dấu (Smart Diacritics)"
          title="Bỏ dấu thông minh (Đ/D): gõ không dấu khớp cả có dấu"
          className={`min-h-[38px] min-w-[34px] px-1.5 shrink-0 rounded-xl border text-[11px] font-mono font-semibold flex items-center justify-center nf-tap cursor-pointer transition-colors whitespace-nowrap ${
            accentInsensitive
              ? 'sepia:border-[#C89B54] sepia:bg-[#C89B54]/18 sepia:text-[#8C5E1A] dark:border-[#3B82F6] dark:bg-[#3B82F6]/20 dark:text-[#60A5FA] oled:border-[#3B82F6] oled:bg-[#3B82F6]/22 oled:text-[#60A5FA]'
              : 'sepia:border-[#DDD0B3] sepia:bg-[#F4ECD8] sepia:text-[#6F5F4B] dark:border-[#2E2E2E] dark:bg-[#212121] dark:text-[#A1A1AA] oled:border-[#2F2F2F] oled:bg-[#212121] oled:text-[#A1A1AA]'
          }`}
        >
          Đ/D
        </button>

        <button
          type="button"
          disabled={matchesCount === 0}
          onClick={onPrev}
          aria-label="Kết quả trước"
          title="Kết quả trước"
          className="min-h-[38px] min-w-[34px] shrink-0 rounded-xl border sepia:border-[#DDD0B3] dark:border-[#2E2E2E] oled:border-[#2F2F2F] flex items-center justify-center text-[#5D4E3B] dark:text-[#D4D4D8] disabled:opacity-35 nf-tap cursor-pointer"
        >
          <ChevronUp className="w-4 h-4" />
        </button>

        <button
          type="button"
          disabled={matchesCount === 0}
          onClick={onNext}
          aria-label="Kết quả tiếp theo"
          title="Kết quả tiếp theo"
          className="min-h-[38px] min-w-[34px] shrink-0 rounded-xl border sepia:border-[#DDD0B3] dark:border-[#2E2E2E] oled:border-[#2F2F2F] flex items-center justify-center text-[#5D4E3B] dark:text-[#D4D4D8] disabled:opacity-35 nf-tap cursor-pointer"
        >
          <ChevronDown className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng Tìm và thay thế"
          title="Đóng"
          className="min-h-[38px] min-w-[34px] shrink-0 rounded-xl flex items-center justify-center text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/10 nf-tap cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Row 2: Replace input, Thay, Thay hết */}
      <div className="flex items-center gap-1.5 min-w-0">
        <input
          type="text"
          value={replacement}
          onChange={(e) => onReplacementChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && matchesCount > 0) {
              e.preventDefault();
              onReplaceCurrent();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              onClose();
            }
          }}
          placeholder="Thay thế bằng..."
          aria-label="Thay thế bằng"
          className="flex-1 min-w-0 min-h-[40px] px-2.5 rounded-xl border sepia:border-[#D5C6A5] sepia:bg-[#F4ECD8] dark:border-[#303030] dark:bg-[#141414] oled:border-[#2F2F2F] oled:bg-black text-[16px] sm:text-xs text-[#2A2117] dark:text-[#F3F3F3] oled:text-[#F0EEE9] placeholder:text-[#8E7D67] dark:placeholder:text-[#8E8E8E] focus:outline-none focus:sepia:border-[#C89B54] focus:dark:border-[#3B82F6]"
        />

        <button
          type="button"
          disabled={matchesCount === 0}
          onClick={onReplaceCurrent}
          className="min-h-[40px] px-3 shrink-0 rounded-xl border sepia:border-[#D5C6A5] sepia:bg-[#EDE3CB] sepia:text-[#2A2117] dark:border-[#303030] dark:bg-[#212121] dark:text-[#F3F3F3] oled:border-[#2F2F2F] oled:bg-[#212121] oled:text-white text-xs font-semibold whitespace-nowrap disabled:opacity-40 nf-tap cursor-pointer"
        >
          Thay
        </button>

        <button
          type="button"
          disabled={matchesCount === 0}
          onClick={onReplaceAll}
          className="min-h-[40px] px-3 shrink-0 rounded-xl sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] dark:text-white text-xs font-semibold whitespace-nowrap disabled:opacity-40 nf-tap cursor-pointer"
        >
          Thay hết
        </button>
      </div>
    </div>
  );
};
