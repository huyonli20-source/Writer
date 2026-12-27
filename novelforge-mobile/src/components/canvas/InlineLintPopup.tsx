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
      className="fixed bottom-24 left-3 right-3 sm:left-1/2 sm:-translate-x-1/2 sm:w-full sm:max-w-md z-40 rounded-2xl border border-neutral-200 dark:border-[#2C3240] bg-white/98 dark:bg-[#171B24]/98 sm:backdrop-blur-md shadow-2xl p-4 space-y-3"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-neutral-500 dark:text-[#9DA3AE]">
            <span className="font-mono font-semibold text-amber-700 dark:text-[#D4A359]">
              {match.ruleCode}
            </span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{match.label}</span>
            {match.replacementCode && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-neutral-600 dark:text-[#C5C0B5]">
                  {match.replacementCode}
                </span>
              </>
            )}
          </div>
          <p className="mt-1 text-xs text-neutral-600 dark:text-[#B4BAC5] leading-relaxed">
            {match.note}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-h-[40px] min-w-[40px] -mt-1 -mr-1 flex items-center justify-center rounded-xl text-neutral-400 hover:text-neutral-900 dark:hover:text-[#F3F0E8] cursor-pointer"
          aria-label="Đóng hộp gợi ý thay thế"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="text-xs px-3 py-2 rounded-xl bg-red-50/80 dark:bg-red-950/30 border border-red-200/70 dark:border-red-900/50 text-red-800 dark:text-red-200 font-mono truncate">
        “{match.matchedText}”
      </div>

      <div className="space-y-1.5">
        <div className="text-[11px] font-medium text-neutral-500 dark:text-[#8E95A2]">
          Gợi ý thay thế 1 chạm từ 00c (tự động lưu bản chụp vào Kho sao lưu)
        </div>
        {match.suggestions.length > 0 ? (
          <div className="space-y-1.5">
            {match.suggestions.map((suggestion, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => onApplyReplacement(match, suggestion)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-neutral-200 dark:border-[#2C3240] bg-neutral-50 dark:bg-[#10131A] hover:border-[#C89B54] hover:bg-[#C89B54]/10 text-left text-sm text-neutral-900 dark:text-[#F3F0E8] flex items-center justify-between gap-3 transition-colors cursor-pointer"
              >
                <span className="truncate">
                  {suggestion === '' ? '(Xóa bỏ gọn cụm từ này)' : suggestion}
                </span>
                <ArrowRight className="w-4 h-4 shrink-0 text-[#9A6B26] dark:text-[#D4A359]" />
              </button>
            ))}
          </div>
        ) : (
          <p className="text-xs text-neutral-500 dark:text-[#8E95A2]">
            Chưa có gợi ý thay thế 00c cho mục này — bạn có thể thêm trong Cài đặt → Kho luật &amp; Tông.
          </p>
        )}
      </div>
    </div>
  );
};
