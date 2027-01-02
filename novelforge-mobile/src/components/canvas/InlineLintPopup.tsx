import React, { useEffect, useState } from 'react';
import { ArrowRight, Ban, EyeOff, Trash2, X } from 'lucide-react';
import type { LintMatch } from '../../types/linter';

interface InlineLintPopupProps {
  match: LintMatch | null;
  chapterNum?: number;
  hasBottomNav?: boolean;
  onApplyReplacement: (match: LintMatch, replacement: string) => void;
  onSaveDefaultSuggestion?: (match: LintMatch, replacement: string) => void | Promise<void>;
  onIgnoreForChapter?: (term: string) => void | Promise<void>;
  onDisableGlobally?: (term: string) => void | Promise<void>;
  onClose: () => void;
}

export const InlineLintPopup: React.FC<InlineLintPopupProps> = ({
  match,
  chapterNum,
  hasBottomNav = false,
  onApplyReplacement,
  onSaveDefaultSuggestion,
  onIgnoreForChapter,
  onDisableGlobally,
  onClose,
}) => {
  const [customRep, setCustomRep] = useState('');
  const [saveAsDefault, setSaveAsDefault] = useState(false);

  useEffect(() => {
    if (!match) return;
    setCustomRep('');
    setSaveAsDefault(match.suggestions.length === 0);
  }, [match]);

  if (!match) return null;

  const handleQuickReplace = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = customRep.trim();
    if (!clean) return;
    onApplyReplacement(match, clean);
    if (saveAsDefault && onSaveDefaultSuggestion) {
      void onSaveDefaultSuggestion(match, clean);
    }
  };

  return (
    <div
      role="dialog"
      aria-label={`Sửa lỗi từ cấm ${match.ruleCode}`}
      className={`fixed ${
        hasBottomNav
          ? 'bottom-[calc(env(safe-area-inset-bottom,0px)+4.25rem)]'
          : 'bottom-[calc(env(safe-area-inset-bottom,0px)+0.75rem)]'
      } lg:bottom-6 left-3 right-3 sm:left-1/2 sm:-translate-x-1/2 sm:w-full sm:max-w-md z-40 rounded-3xl border sepia:border-[#D5C6A5]/90 sepia:bg-[#FAF5E8]/98 dark:border-[#2A303E] dark:bg-[#151923]/98 oled:border-[#2E2E2E] oled:bg-[#0B0D12]/98 shadow-2xl shadow-black/15 dark:shadow-black/50 p-4 space-y-3 animate-nf-sheet-up`}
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

      <div className="text-xs px-3.5 py-2 rounded-xl bg-red-500/8 dark:bg-red-500/12 border border-red-500/25 dark:border-red-500/30 text-red-800 dark:text-red-200 font-mono break-words">
        “{match.matchedText}”
      </div>

      {match.suggestions.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[11px] font-medium text-[#6F5F4B] dark:text-[#A1A1AA]">
            Thay thế 1 chạm (00c)
          </div>
          <div className="space-y-1.5 max-h-32 overflow-y-auto">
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
        </div>
      )}

      {/* Inline Quick Replace + Save as default */}
      <form onSubmit={handleQuickReplace} className="space-y-2">
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={customRep}
            onChange={(e) => setCustomRep(e.target.value)}
            placeholder={`Nhập từ thay cho “${match.matchedText}”...`}
            aria-label="Từ thay thế nhanh"
            className="flex-1 min-w-0 min-h-[44px] px-3 rounded-xl border sepia:border-[#D5C6A5] sepia:bg-[#F4ECD8] dark:border-[#333333] dark:bg-[#10131A] oled:border-[#2F2F2F] oled:bg-black text-xs text-[#231B12] dark:text-[#F5F5F5] placeholder:text-[#8E7D68] dark:placeholder:text-[#737373] focus:outline-none sepia:focus:border-[#C89B54] dark:focus:border-[#3B82F6]"
          />
          <button
            type="submit"
            disabled={!customRep.trim()}
            className="min-h-[44px] px-4 rounded-xl sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] dark:text-white text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-45 nf-tap cursor-pointer"
          >
            Thay
          </button>
        </div>
        {onSaveDefaultSuggestion && (
          <label className="flex items-center gap-2 text-[11px] text-[#5D4E3B] dark:text-[#A1A1AA] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={saveAsDefault}
              onChange={(e) => setSaveAsDefault(e.target.checked)}
              className="w-4 h-4 rounded accent-[#C89B54] dark:accent-[#3B82F6] shrink-0"
            />
            <span className="truncate">
              Lưu làm gợi ý mặc định cho “{match.matchedText}”
            </span>
          </label>
        )}
      </form>

      {/* Secondary 1-tap actions: Delete / Ignore for chapter / Disable globally */}
      <div className="grid grid-cols-3 gap-1.5 pt-0.5">
        {!match.ruleId.startsWith('tone_') && (
          <button
            type="button"
            onClick={() => onApplyReplacement(match, '')}
            className="inline-flex items-center justify-center gap-1 min-h-[40px] px-1.5 rounded-xl border border-red-500/30 bg-red-500/8 text-red-700 dark:text-red-300 text-[11px] font-semibold whitespace-nowrap nf-tap cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5 shrink-0" />
            <span>Xóa cụm này</span>
          </button>
        )}
        {onIgnoreForChapter && (
          <button
            type="button"
            onClick={() => {
              void onIgnoreForChapter(match.matchedText);
              onClose();
            }}
            className="inline-flex items-center justify-center gap-1 min-h-[40px] px-1.5 rounded-xl border sepia:border-[#DDD0B3] dark:border-[#333333] sepia:bg-[#F4ECD8]/70 dark:bg-[#1E222D] oled:bg-[#171717] text-[#2A2117] dark:text-[#E5E5E5] text-[11px] font-semibold whitespace-nowrap nf-tap cursor-pointer"
          >
            <EyeOff className="w-3.5 h-3.5 shrink-0" />
            <span>{chapterNum ? `Bỏ qua Ch.${chapterNum}` : 'Bỏ qua'}</span>
          </button>
        )}
        {onDisableGlobally && (
          <button
            type="button"
            onClick={() => {
              void onDisableGlobally(match.matchedText);
              onClose();
            }}
            className="inline-flex items-center justify-center gap-1 min-h-[40px] px-1.5 rounded-xl border sepia:border-[#DDD0B3] dark:border-[#333333] sepia:bg-[#F4ECD8]/70 dark:bg-[#1E222D] oled:bg-[#171717] text-[#5D4E3B] dark:text-[#A1A1AA] text-[11px] font-semibold whitespace-nowrap nf-tap cursor-pointer"
          >
            <Ban className="w-3.5 h-3.5 shrink-0" />
            <span>Tắt từ cấm</span>
          </button>
        )}
      </div>
    </div>
  );
};

