import React from 'react';
import { ArrowRight, X } from 'lucide-react';
import type { LintMatch } from '../../types/linter';

interface InlineLintPopupProps {
  match: LintMatch | null;
  onApplyReplacement: (match: LintMatch, replacement: string) => void;
  onClose: () => void;
}

export const InlineLintPopup: React.FC<InlineLintPopupProps> = ({
  match,
  onApplyReplacement,
  onClose,
}) => {
  if (!match) return null;

  return (
    <div
      role="dialog"
      aria-label={`Sửa lỗi từ cấm ${match.ruleCode}`}
      className="fixed bottom-[calc(env(safe-area-inset-bottom)+1rem)] lg:bottom-6 left-3 right-3 sm:left-1/2 sm:-translate-x-1/2 sm:w-full sm:max-w-md z-40 rounded-3xl border sepia:border-[#D5C6A5]/90 sepia:bg-[#FAF5E8]/96 dark:border-[#2A303E] dark:bg-[#151923]/96 oled:border-[#2E2E2E] oled:bg-[#0B0D12]/96 backdrop-blur-xl shadow-2xl shadow-black/15 dark:shadow-black/50 p-4 space-y-3 animate-nf-sheet-up"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#6F5F4B] dark:text-[#A1A1AA]">
            <span className="font-mono font-semibold px-1.5 py-0.5 rounded-md sepia:bg-[#C89B54]/14 dark:bg-[#3B82F6]/18 text-[#8E5E1E] dark:text-[#60A5FA]">
              {match.ruleCode}
            </span>
            <span className="font-medium text-[#2A2117] dark:text-[#F3F3F3] truncate">
              {match.label}
            </span>
            {match.replacementCode && (
              <span className="font-mono text-[11px] text-[#6F5F4B] dark:text-[#A1A1AA]">
                → {match.replacementCode}
              </span>
            )}
          </div>
          <p className="text-xs text-[#5D4E3B] dark:text-[#A6ADB9] leading-relaxed">
            {match.note}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-h-[44px] min-w-[44px] -mt-2 -mr-2 flex items-center justify-center rounded-xl text-[#6F5F4B] hover:text-[#231B12] dark:text-[#A1A1AA] dark:hover:text-[#F3F0E8] hover:bg-black/5 dark:hover:bg-white/5 nf-tap cursor-pointer shrink-0"
          aria-label="Đóng hộp gợi ý thay thế"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="text-xs px-3.5 py-2.5 rounded-xl bg-red-500/8 dark:bg-red-500/12 border border-red-500/25 dark:border-red-500/30 text-red-800 dark:text-red-200 font-mono break-words">
        “{match.matchedText}”
      </div>

      <div className="space-y-1.5">
        <div className="text-[11px] font-medium text-[#6F5F4B] dark:text-[#A1A1AA]">
          Chọn thay thế 1 chạm (00c)
        </div>
        {match.suggestions.length > 0 ? (
          <div className="space-y-1.5">
            {match.suggestions.map((suggestion, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => onApplyReplacement(match, suggestion)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border sepia:border-[#DDD0B3] sepia:bg-[#F4ECD8]/80 dark:border-[#333333] dark:bg-[#10131A] oled:border-[#2A2A2A] oled:bg-black sepia:hover:border-[#C89B54] dark:hover:border-[#4A4A4A] sepia:hover:bg-[#C89B54]/12 dark:hover:bg-[#3B82F6]/16 text-left text-sm font-medium text-[#231B12] dark:text-[#F5F5F5] flex items-center justify-between gap-3 nf-tap cursor-pointer"
              >
                <span className="min-w-0 truncate">
                  {suggestion === '' ? '(Xóa bỏ gọn cụm từ này)' : suggestion}
                </span>
                <ArrowRight className="w-4 h-4 shrink-0 text-[#9A6B26] dark:text-[#60A5FA]" />
              </button>
            ))}
          </div>
        ) : (
          <p className="text-xs text-[#6F5F4B] dark:text-[#A1A1AA]">
            Chưa có gợi ý thay thế 00c cho mục này — bạn có thể thêm trong Kho luật &amp; Tông.
          </p>
        )}
      </div>
    </div>
  );
};
