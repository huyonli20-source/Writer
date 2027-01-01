import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDownToLine, Loader2, Replace, Save, X } from 'lucide-react';
import type { RuleDocRecord } from '../../types/database';

export interface RuleFocusEditorModalProps {
  open: boolean;
  doc: RuleDocRecord | null;
  focusNeedle?: string;
  focusLine?: number;
  issueSummary?: string;
  onClose: () => void;
  onSave: (updatedContentMd: string) => Promise<void>;
}

/**
 * Safe React node highlighter (no dangerouslySetInnerHTML).
 */
function renderHighlightedLine(text: string, needle?: string): React.ReactNode {
  const cleanNeedle = (needle ?? '').trim();
  if (!cleanNeedle || !text) return text;
  const lowerText = text.toLowerCase();
  const lowerNeedle = cleanNeedle.toLowerCase();
  const idx = lowerText.indexOf(lowerNeedle);
  if (idx < 0) return text;

  const before = text.slice(0, idx);
  const match = text.slice(idx, idx + cleanNeedle.length);
  const after = text.slice(idx + cleanNeedle.length);

  return (
    <>
      {before}
      <mark className="rounded px-0.5 bg-red-500/20 text-red-800 dark:bg-red-500/30 dark:text-red-100 font-semibold">
        {match}
      </mark>
      {after}
    </>
  );
}

export const RuleFocusEditorModal: React.FC<RuleFocusEditorModalProps> = ({
  open,
  doc,
  focusNeedle,
  focusLine,
  issueSummary,
  onClose,
  onSave,
}) => {
  const [draft, setDraft] = useState('');
  const [replacement, setReplacement] = useState('');
  const [saving, setSaving] = useState(false);
  const [replaceNotice, setReplaceNotice] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!open || !doc) return;
    setDraft(doc.content_md);
    setReplacement('');
    setReplaceNotice(null);
  }, [open, doc]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, saving, onClose]);

  const lines = useMemo(() => draft.split(/\r?\n/), [draft]);

  const resolvedLineNumber = useMemo(() => {
    if (focusLine && focusLine >= 1 && focusLine <= lines.length) {
      return focusLine;
    }
    const cleanNeedle = (focusNeedle ?? '').trim().toLowerCase();
    if (!cleanNeedle) return null;
    const idx = lines.findIndex((line) => line.toLowerCase().includes(cleanNeedle));
    return idx >= 0 ? idx + 1 : null;
  }, [lines, focusLine, focusNeedle]);

  const needleExistsInDraft = useMemo(() => {
    const cleanNeedle = (focusNeedle ?? '').trim().toLowerCase();
    if (!cleanNeedle) return false;
    return draft.toLowerCase().includes(cleanNeedle);
  }, [draft, focusNeedle]);

  const previewLines = useMemo(() => {
    if (!resolvedLineNumber) return [];
    const targetIdx = resolvedLineNumber - 1;
    const startIdx = Math.max(0, targetIdx - 1);
    const endIdx = Math.min(lines.length - 1, targetIdx + 1);
    const slice: Array<{ lineNo: number; text: string; isTarget: boolean }> = [];
    for (let i = startIdx; i <= endIdx; i += 1) {
      slice.push({ lineNo: i + 1, text: lines[i], isTarget: i === targetIdx });
    }
    return slice;
  }, [lines, resolvedLineNumber]);

  if (!open || !doc || typeof document === 'undefined') return null;

  const handleQuickReplace = () => {
    const cleanNeedle = (focusNeedle ?? '').trim();
    if (!cleanNeedle) return;

    const lowerNeedle = cleanNeedle.toLowerCase();
    const updatedLines = [...lines];

    // Prefer replacing on focusLine / resolvedLineNumber first
    if (resolvedLineNumber && resolvedLineNumber >= 1 && resolvedLineNumber <= updatedLines.length) {
      const idx = resolvedLineNumber - 1;
      const lineLower = updatedLines[idx].toLowerCase();
      const pos = lineLower.indexOf(lowerNeedle);
      if (pos >= 0) {
        updatedLines[idx] =
          updatedLines[idx].slice(0, pos) +
          replacement +
          updatedLines[idx].slice(pos + cleanNeedle.length);
        setDraft(updatedLines.join('\n'));
        setReplaceNotice(`Đã thay tại dòng ${resolvedLineNumber}. Nhớ bấm Lưu thay đổi.`);
        return;
      }
    }

    // Fallback: first occurrence across full document
    const docLower = draft.toLowerCase();
    const firstIdx = docLower.indexOf(lowerNeedle);
    if (firstIdx >= 0) {
      setDraft(draft.slice(0, firstIdx) + replacement + draft.slice(firstIdx + cleanNeedle.length));
      setReplaceNotice('Đã thay lần xuất hiện đầu tiên. Nhớ bấm Lưu thay đổi.');
    }
  };

  const handleScrollToLine = () => {
    const ta = textareaRef.current;
    if (!ta || !resolvedLineNumber) return;
    // Estimate line height (text-xs leading-relaxed ≈ 19.5px) without calling .focus()
    const estLineHeight = 19.5;
    const targetTop = Math.max(0, (resolvedLineNumber - 3) * estLineHeight);
    ta.scrollTop = targetTop;
  };

  const handleSaveClick = async () => {
    setSaving(true);
    try {
      await onSave(draft);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[75] flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4 animate-nf-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={`Sửa luật ${doc.title}`}
      onClick={() => {
        if (!saving) onClose();
      }}
    >
      <div
        className="w-full sm:max-w-2xl max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-3xl border sepia:border-[#DDD0B3] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] oled:border-[#2F2F2F] oled:bg-[#141414] shadow-2xl overflow-hidden pb-safe animate-nf-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab handle */}
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center shrink-0">
          <span className="w-9 h-1 rounded-full sepia:bg-[#CBBBA0] dark:bg-[#3A3A3A] oled:bg-[#2F2F2F]" />
        </div>

        {/* Fixed Context Header */}
        <div className="px-4 py-3 border-b sepia:border-[#E2D6BC] dark:border-[#262626] oled:border-[#262626] space-y-2.5 shrink-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-sm sm:text-base font-semibold text-[#231B12] dark:text-white truncate">
                  {doc.title}
                </h2>
                {resolvedLineNumber && (
                  <span className="px-2 py-0.5 rounded-full font-mono text-[10.5px] font-semibold bg-red-500/12 text-red-700 dark:text-red-300 border border-red-500/30 whitespace-nowrap">
                    Dòng {resolvedLineNumber}
                  </span>
                )}
              </div>
              {issueSummary && (
                <p className="text-[11px] text-[#6F5F4B] dark:text-[#A1A1AA] leading-relaxed">
                  {issueSummary}
                </p>
              )}
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="min-h-[38px] min-w-[38px] -mr-1 flex items-center justify-center rounded-full text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/10 nf-tap cursor-pointer shrink-0"
              aria-label="Đóng khung sửa luật"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* 3-Line Context Excerpt Viewer */}
          {previewLines.length > 0 && (
            <div className="rounded-xl border sepia:border-[#E2D6BC] sepia:bg-[#F4ECD8]/80 dark:border-[#2C2C2C] dark:bg-[#141414] oled:border-[#262626] oled:bg-black overflow-hidden font-mono text-[11px] divide-y sepia:divide-[#E6DAC0] dark:divide-[#242424]">
              {previewLines.map((row) => (
                <div
                  key={row.lineNo}
                  className={`flex items-start gap-2.5 px-2.5 py-1.5 ${
                    row.isTarget
                      ? 'bg-red-500/8 dark:bg-red-500/12 text-[#231B12] dark:text-[#F5F5F5]'
                      : 'text-[#6F5F4B] dark:text-[#9CA3AF]'
                  }`}
                >
                  <span className="w-7 text-right shrink-0 opacity-70 tabular-nums select-none">
                    {row.lineNo}
                  </span>
                  <span className="min-w-0 flex-1 break-words leading-relaxed">
                    {row.isTarget
                      ? renderHighlightedLine(row.text || ' ', focusNeedle)
                      : row.text || ' '}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* One-Tap Quick Replace Bar */}
          {needleExistsInDraft && focusNeedle && (
            <div className="flex items-center gap-2">
              <input
                value={replacement}
                onChange={(e) => setReplacement(e.target.value)}
                placeholder={`Thay “${focusNeedle.slice(0, 24)}${focusNeedle.length > 24 ? '…' : ''}” bằng...`}
                className="flex-1 min-w-0 min-h-[38px] px-3 rounded-xl border sepia:border-[#D5C6A5] sepia:bg-[#F4ECD8] dark:border-[#303030] dark:bg-[#141414] oled:bg-black text-xs text-[#231B12] dark:text-white focus:outline-none focus:sepia:border-[#C89B54] focus:dark:border-[#3B82F6]"
              />
              <button
                type="button"
                onClick={handleQuickReplace}
                className="inline-flex items-center gap-1 min-h-[38px] px-3 rounded-xl border sepia:border-[#C89B54]/50 sepia:bg-[#C89B54]/14 sepia:text-[#8C5E1A] dark:border-[#3B82F6]/50 dark:bg-[#3B82F6]/16 dark:text-[#93C5FD] text-[11px] font-semibold whitespace-nowrap shrink-0 nf-tap cursor-pointer"
              >
                <Replace className="w-3.5 h-3.5 shrink-0" />
                <span>Thay 1 chạm</span>
              </button>
            </div>
          )}

          {replaceNotice && (
            <p className="text-[11px] text-emerald-700 dark:text-emerald-400">{replaceNotice}</p>
          )}
        </div>

        {/* Full Textarea Body (NO autoFocus to prevent virtual keyboard covering text) */}
        <div className="flex-1 min-h-0 flex flex-col px-4 py-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-[#6F5F4B] dark:text-[#A1A1AA]">
              Chạm vào khung dưới để mở bàn phím chỉnh sửa toàn văn
            </span>
            {resolvedLineNumber && (
              <button
                type="button"
                onClick={handleScrollToLine}
                className="inline-flex items-center gap-1 text-[11px] font-medium sepia:text-[#8C5E1A] dark:text-[#60A5FA] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ArrowDownToLine className="w-3 h-3 shrink-0" />
                <span>Cuộn tới dòng {resolvedLineNumber}</span>
              </button>
            )}
          </div>
          <textarea
            ref={textareaRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            className="flex-1 min-h-[200px] w-full rounded-2xl border sepia:border-[#D5C6A5] sepia:bg-[#F4ECD8]/65 dark:border-[#2E2E2E] dark:bg-[#141414] oled:border-[#2A2A2A] oled:bg-black p-3 font-mono text-xs leading-relaxed text-[#231B12] dark:text-[#F3F3F3] focus:outline-none focus:sepia:border-[#C89B54] focus:dark:border-[#3B82F6] resize-none"
          />
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t sepia:border-[#E2D6BC] dark:border-[#262626] oled:border-[#262626] flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="min-h-[46px] px-4 rounded-xl border sepia:border-[#DDD0B3] dark:border-[#333333] text-xs font-medium text-[#5D4E3B] dark:text-[#D4D4D8] whitespace-nowrap nf-tap cursor-pointer"
          >
            Đóng
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveClick}
            className="inline-flex items-center justify-center gap-1.5 min-h-[46px] px-5 rounded-xl sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] dark:text-white text-xs font-semibold whitespace-nowrap disabled:opacity-50 nf-tap cursor-pointer"
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                <span>Đang lưu...</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4 shrink-0" />
                <span>Lưu thay đổi</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};
