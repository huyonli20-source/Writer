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
      className="fixed bottom-[88px] left-3 right-3 sm:left-1/2 sm:-translate-x-1/2 sm:w-full sm:max-w-md z-40 rounded-2xl border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8]/98 dark:border-[#2C3240] dark:bg-[#171B24]/98 oled:border-[#232734] oled:bg-[#0D0F14]/98 backdrop-blur-md shadow-2xl p-4 space-y-3 animate-nf-sheet-up"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-[#6F5F4B] dark:text-[#9DA3AE]">
            <span className="font-mono font-semibold text-[#8E5E1E] dark:text-[#E2B467]">
              {match.ruleCode}
            </span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{match.label}</span>
            {match.replacementCode && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-[#5D4E3B] dark:text-[#C5C0B5]">
                  {match.replacementCode}
                </span>
              </>
            )}
          </div>
          <p className="mt-1 text-xs text-[#5D4E3B] dark:text-[#B4BAC5] leading-relaxed">
            {match.note}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-h-[44px] min-w-[44px] -mt-1.5 -mr-1.5 flex items-center justify-center rounded-xl text-[#6F5F4B] hover:text-[#231B12] dark:text-[#9DA3AE] dark:hover:text-[#F3F0E8] hover:bg-black/5 dark:hover:bg-white/5 nf-tap cursor-pointer"
          aria-label="Đóng hộp gợi ý thay thế"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="text-xs px-3 py-2.5 rounded-xl bg-red-500/10 dark:bg-red-950/35 border border-red-400/40 dark:border-red-900/50 text-red-800 dark:text-red-200 font-mono truncate">
        “{match.matchedText}”
      </div>

      <div className="space-y-2">
        <div className="text-xs font-medium text-[#6F5F4B] dark:text-[#8E95A2]">
          Gợi ý thay thế 1 chạm từ 00c
        </div>
        {match.suggestions.length > 0 ? (
          <div className="space-y-2">
            {match.suggestions.map((suggestion, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => onApplyReplacement(match, suggestion)}
                className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border sepia:border-[#DDD0B3] sepia:bg-[#F4ECD8] dark:border-[#2C3240] dark:bg-[#10131A] oled:border-[#202430] oled:bg-black hover:border-[#C89B54] hover:bg-[#C89B54]/12 text-left text-sm font-medium text-[#231B12] dark:text-[#F3F0E8] flex items-center justify-between gap-3 nf-tap cursor-pointer"
              >
                <span className="truncate">
                  {suggestion === '' ? '(Xóa bỏ gọn cụm từ này)' : suggestion}
                </span>
                <ArrowRight className="w-4 h-4 shrink-0 text-[#9A6B26] dark:text-[#E2B467]" />
              </button>
            ))}
          </div>
        ) : (
          <p className="text-xs text-[#6F5F4B] dark:text-[#8E95A2]">
            Chưa có gợi ý thay thế 00c cho mục này — bạn có thể thêm trong Cài đặt → Kho luật &amp; Tông.
          </p>
        )}
      </div>
    </div>
  );
};
