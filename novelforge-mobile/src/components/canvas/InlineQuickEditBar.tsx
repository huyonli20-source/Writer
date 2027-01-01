import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Expand,
  Minimize2,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Wand2,
  X,
} from 'lucide-react';
import { formatVnd } from '../../engines/aiClient';
import {
  INLINE_EDIT_CONTEXT_CHARS,
  INLINE_EDIT_MAX_WORDS,
  INLINE_QUICK_EDIT_LABELS,
  runInlineQuickEdit,
  type InlineQuickEditAction,
} from '../../engines/inlineQuickEdit';
import { countWords } from '../../engines/tier1Linter';
import type { RuleDocRecord, StudioSettings, ToneKey } from '../../types/database';
import type { PipelineStepLog } from '../../types/pipeline';

export interface EditorSelectionRange {
  start: number;
  end: number;
  text: string;
}

export interface InlineQuickEditBarProps {
  selection: EditorSelectionRange | null;
  fullText: string;
  chapterNum: number;
  toneKey?: ToneKey | string;
  ruleDocs: RuleDocRecord[];
  settings: StudioSettings;
  isKeyboardOpen: boolean;
  hasBottomNav: boolean;
  focusMode: boolean;
  onAcceptSuggestion: (range: EditorSelectionRange, suggestedText: string) => void;
  onTelemetryLog?: (log: PipelineStepLog) => void;
  onDismiss: () => void;
}

const ACTION_BUTTONS: Array<{
  id: InlineQuickEditAction;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'rewrite', label: 'Viết lại', icon: Sparkles },
  { id: 'sensory', label: 'Tả sâu', icon: Wand2 },
  { id: 'expand', label: 'Mở rộng', icon: Expand },
  { id: 'shorten', label: 'Rút gọn', icon: Minimize2 },
  { id: 'custom', label: 'Lệnh riêng', icon: Send },
];

export const InlineQuickEditBar: React.FC<InlineQuickEditBarProps> = ({
  selection,
  fullText,
  chapterNum,
  toneKey,
  ruleDocs,
  settings,
  isKeyboardOpen,
  hasBottomNav,
  focusMode,
  onAcceptSuggestion,
  onTelemetryLog,
  onDismiss,
}) => {
  const [customOpen, setCustomOpen] = useState(false);
  const [customInstruction, setCustomInstruction] = useState('');

  // Active diff sheet state
  const [sheetOpen, setSheetOpen] = useState(false);
  const [lockedSelection, setLockedSelection] = useState<EditorSelectionRange | null>(null);
  const [activeAction, setActiveAction] = useState<InlineQuickEditAction>('rewrite');
  const [lastCustomInstruction, setLastCustomInstruction] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [suggestionText, setSuggestionText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [stepLog, setStepLog] = useState<PipelineStepLog | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  // Reset custom input when selection is cleared while sheet is closed
  useEffect(() => {
    if (!selection && !sheetOpen) {
      setCustomOpen(false);
    }
  }, [selection, sheetOpen]);

  // Close sheet on Escape key
  useEffect(() => {
    if (!sheetOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleCancelSheet();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheetOpen]);

  const selectedWordCount = useMemo(
    () => (selection ? countWords(selection.text) : 0),
    [selection],
  );
  const isOverLimit = selectedWordCount > INLINE_EDIT_MAX_WORDS;

  const origWords = useMemo(
    () => (lockedSelection ? countWords(lockedSelection.text) : 0),
    [lockedSelection],
  );
  const nextWords = useMemo(() => countWords(suggestionText), [suggestionText]);
  const wordDelta = nextWords - origWords;

  const executeAction = async (
    action: InlineQuickEditAction,
    targetSelection: EditorSelectionRange,
    customText: string,
  ) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLockedSelection(targetSelection);
    setActiveAction(action);
    setLastCustomInstruction(customText);
    setSheetOpen(true);
    setStreaming(true);
    setSuggestionText('');
    setErrorMsg(null);
    setStepLog(null);

    const contextBefore = fullText.slice(
      Math.max(0, targetSelection.start - INLINE_EDIT_CONTEXT_CHARS),
      targetSelection.start,
    );
    const contextAfter = fullText.slice(
      targetSelection.end,
      Math.min(fullText.length, targetSelection.end + INLINE_EDIT_CONTEXT_CHARS),
    );

    try {
      const res = await runInlineQuickEdit({
        action,
        selectedText: targetSelection.text,
        contextBefore,
        contextAfter,
        ruleDocs,
        chapterNum,
        toneKey,
        customInstruction: customText,
        settings,
        signal: controller.signal,
        onChunk: (chunk) => {
          if (chunk.type === 'text' && chunk.delta) {
            setSuggestionText((prev) => prev + chunk.delta);
          }
        },
      });
      if (!controller.signal.aborted) {
        setSuggestionText(res.text);
        setStepLog(res.log);
        onTelemetryLog?.(res.log);
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      const msg =
        err instanceof Error
          ? err.message
          : 'Không thể kết nối máy chủ AI để sửa nhanh đoạn văn.';
      setErrorMsg(msg);
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setStreaming(false);
    }
  };

  const handleActionClick = (action: InlineQuickEditAction) => {
    if (!selection) return;
    if (action === 'custom') {
      setCustomOpen((v) => !v);
      return;
    }
    setCustomOpen(false);
    void executeAction(action, selection, '');
  };

  const handleRunCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selection) return;
    const clean = customInstruction.trim();
    if (!clean) return;
    setCustomOpen(false);
    void executeAction('custom', selection, clean);
  };

  const handleStopStreaming = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
  };

  const handleRetry = () => {
    if (!lockedSelection) return;
    void executeAction(activeAction, lockedSelection, lastCustomInstruction);
  };

  const handleCancelSheet = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
    setSheetOpen(false);
    setLockedSelection(null);
    setSuggestionText('');
    setErrorMsg(null);
    setStepLog(null);
  };

  const handleAccept = () => {
    if (!lockedSelection || !suggestionText.trim() || streaming) return;
    onAcceptSuggestion(lockedSelection, suggestionText.trim());
    handleCancelSheet();
  };

  const activeModelName =
    stepLog?.model ||
    (settings.routingMode === 'per_stage' && settings.stepModelMatrix?.step3_draft?.model
      ? settings.stepModelMatrix.step3_draft.model
      : settings.aiProvider === 'deepseek'
        ? settings.deepseekModel
        : settings.aiProvider === 'openai'
          ? settings.openaiModel || 'gpt-5.4'
          : settings.aiProvider === 'anthropic'
            ? settings.anthropicModel || 'claude-sonnet-4-6'
            : settings.geminiModel);

  const pillPositionClass = isKeyboardOpen
    ? 'bottom-[4.15rem]'
    : hasBottomNav && !focusMode
      ? 'bottom-[calc(env(safe-area-inset-bottom,0px)+4.25rem)] lg:bottom-4'
      : 'bottom-[calc(env(safe-area-inset-bottom,0px)+0.75rem)] lg:bottom-4';

  return (
    <>
      {/* Floating Inline Quick Edit Pill Bar (zero backdrop-blur) */}
      {selection && !sheetOpen && (
        <div
          role="toolbar"
          aria-label="Thanh lệnh AI sửa nhanh đoạn bôi đen"
          className={`fixed left-2 right-2 z-40 mx-auto max-w-lg ${pillPositionClass} rounded-2xl border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8]/98 dark:border-[#2E3444] dark:bg-[#1A1A1A]/98 oled:border-[#2A2A2A] oled:bg-[#111111]/98 shadow-2xl p-1.5 space-y-1.5 animate-nf-fade-in`}
        >
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar touch-pan-x">
            <span
              className={`min-h-[38px] px-2.5 shrink-0 inline-flex items-center rounded-xl font-mono tabular-nums text-[11px] font-semibold whitespace-nowrap ${
                isOverLimit
                  ? 'border border-amber-500/50 bg-amber-500/15 text-amber-800 dark:text-amber-300'
                  : 'sepia:bg-[#EDE3CB] sepia:text-[#6F5F4B] dark:bg-[#262626] dark:text-[#A1A1AA] oled:bg-[#1D1D1D] oled:text-[#A1A1AA]'
              }`}
              title={
                isOverLimit
                  ? `Vượt giới hạn ${INLINE_EDIT_MAX_WORDS.toLocaleString('vi-VN')} từ`
                  : 'Số từ đang chọn'
              }
            >
              {selectedWordCount.toLocaleString('vi-VN')} từ
            </span>

            {ACTION_BUTTONS.map(({ id, label, icon: Icon }) => {
              const isCustomActive = id === 'custom' && customOpen;
              return (
                <button
                  key={id}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleActionClick(id)}
                  className={`min-h-[38px] px-2.5 shrink-0 inline-flex items-center gap-1 rounded-xl text-xs font-semibold whitespace-nowrap nf-tap cursor-pointer transition-colors ${
                    isCustomActive
                      ? 'sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#2563EB] dark:text-white'
                      : 'sepia:text-[#2A2117] sepia:hover:bg-[#C89B54]/14 dark:text-[#F3F3F3] dark:hover:bg-[#2A2A2A] oled:text-[#F0EEE9] oled:hover:bg-[#212121]'
                  }`}
                >
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isCustomActive
                        ? ''
                        : 'sepia:text-[#8C5E1A] dark:text-[#60A5FA]'
                    }`}
                  />
                  <span>{label}</span>
                </button>
              );
            })}

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={onDismiss}
              aria-label="Đóng thanh sửa nhanh"
              className="min-h-[38px] min-w-[38px] shrink-0 inline-flex items-center justify-center rounded-xl sepia:text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/10 nf-tap cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {customOpen && (
            <form onSubmit={handleRunCustom} className="flex items-center gap-1.5 pt-0.5">
              <input
                type="text"
                autoFocus
                value={customInstruction}
                onChange={(e) => setCustomInstruction(e.target.value)}
                placeholder="VD: đổi nhịp câu dồn dập hơn, giữ giọng mỉa mai..."
                aria-label="Lệnh chỉnh sửa riêng"
                className="flex-1 min-w-0 min-h-[40px] px-3 rounded-xl border sepia:border-[#D5C6A5] sepia:bg-[#F4ECD8] sepia:text-[#2A2117] dark:border-[#333333] dark:bg-[#10131A] dark:text-[#F3F3F3] oled:border-[#2F2F2F] oled:bg-black oled:text-[#F0EEE9] placeholder:text-[#6F5F4B] dark:placeholder:text-[#737373] text-[16px] sm:text-xs focus:outline-none sepia:focus:border-[#C89B54] dark:focus:border-[#3B82F6]"
              />
              <button
                type="submit"
                disabled={!customInstruction.trim()}
                className="min-h-[40px] px-3.5 rounded-xl sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] dark:text-white text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-45 nf-tap cursor-pointer"
              >
                Chạy
              </button>
            </form>
          )}
        </div>
      )}

      {/* Diff Comparison Bottom Sheet via Portal (zero backdrop-blur) */}
      {sheetOpen &&
        lockedSelection &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Đối chiếu sửa nhanh: ${INLINE_QUICK_EDIT_LABELS[activeAction]}`}
            className="fixed inset-0 z-[65] flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <div
              className="fixed inset-0 bg-black/60"
              onClick={handleCancelSheet}
            />

            <div className="relative z-10 w-full sm:max-w-2xl max-h-[85dvh] flex flex-col rounded-t-3xl sm:rounded-3xl border sepia:border-[#D5C6A5] sepia:bg-[#F4ECD8] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] oled:border-[#2F2F2F] oled:bg-[#111111] shadow-2xl overflow-hidden pb-safe animate-nf-sheet-up">
              {/* Drag handle (mobile) */}
              <div className="pt-2.5 pb-1 flex justify-center shrink-0 sm:hidden">
                <span className="w-9 h-1 rounded-full sepia:bg-[#CBBBA0] dark:bg-[#3A3A3A] oled:bg-[#2F2F2F]" />
              </div>

              {/* Header */}
              <div className="px-4 py-2.5 border-b sepia:border-[#E2D6BC] dark:border-[#2A2A2A] oled:border-[#242424] flex items-center justify-between gap-2 shrink-0">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <Sparkles className="w-4 h-4 shrink-0 sepia:text-[#8C5E1A] dark:text-[#60A5FA]" />
                    <h2 className="font-display text-sm font-semibold sepia:text-[#2A2117] dark:text-[#F3F3F3] oled:text-[#F0EEE9] truncate">
                      {INLINE_QUICK_EDIT_LABELS[activeAction]}
                    </h2>
                    <span className="text-[11px] font-mono px-1.5 py-0.5 rounded-md sepia:bg-[#EDE3CB] sepia:text-[#6F5F4B] dark:bg-[#262626] dark:text-[#A1A1AA] oled:bg-[#1E1E1E] oled:text-[#A1A1AA] truncate max-w-[140px]">
                      {activeModelName}
                    </span>
                  </div>
                  {stepLog ? (
                    <div className="flex flex-wrap items-center gap-x-2 text-[11px] font-mono tabular-nums sepia:text-[#6F5F4B] dark:text-[#A1A1AA]">
                      <span>{formatVnd(stepLog.est_cost_usd)}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          stepLog.cache_hit_pct >= 50
                            ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                            : ''
                        }
                      >
                        Cache {stepLog.cache_hit_pct}%
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{(stepLog.duration_ms / 1000).toFixed(1)}s</span>
                    </div>
                  ) : streaming ? (
                    <div className="text-[11px] sepia:text-[#8C5E1A] dark:text-[#60A5FA]">
                      Đang viết gợi ý trực tiếp...
                    </div>
                  ) : errorMsg ? (
                    <div className="text-[11px] text-red-700 dark:text-red-400">
                      Có lỗi khi gọi AI
                    </div>
                  ) : null}
                </div>

                {streaming ? (
                  <button
                    type="button"
                    onClick={handleStopStreaming}
                    className="inline-flex items-center gap-1 min-h-[38px] px-3 rounded-xl border border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300 text-xs font-semibold whitespace-nowrap shrink-0 nf-tap cursor-pointer"
                  >
                    <Square className="w-3 h-3 shrink-0" />
                    <span>Dừng</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleCancelSheet}
                    aria-label="Đóng bảng đối chiếu"
                    className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl sepia:text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/10 nf-tap cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Body: Original vs AI Suggestion */}
              <div className="flex-1 overflow-y-auto p-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Original */}
                  <section className="rounded-2xl border sepia:border-[#DDD0B3] sepia:bg-[#EDE3CB]/60 dark:border-[#2E2E2E] dark:bg-[#141414] oled:border-[#242424] oled:bg-black p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                      <span className="sepia:text-[#6F5F4B] dark:text-[#A1A1AA]">
                        Bản gốc
                      </span>
                      <span className="font-mono tabular-nums sepia:text-[#6F5F4B] dark:text-[#A1A1AA]">
                        {origWords.toLocaleString('vi-VN')} từ
                      </span>
                    </div>
                    <p className="text-sm leading-relaxed whitespace-pre-wrap sepia:text-[#2A2117] dark:text-[#D4D4D8] oled:text-[#D4D4D8] font-reader-serif">
                      {lockedSelection.text}
                    </p>
                  </section>

                  {/* AI Suggestion */}
                  <section className="rounded-2xl border sepia:border-[#C89B54]/60 sepia:bg-[#FAF5E8] dark:border-[#3B82F6]/45 dark:bg-[#212121] oled:border-[#3B82F6]/45 oled:bg-[#171717] p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                      <span className="sepia:text-[#8C5E1A] dark:text-[#60A5FA]">
                        Gợi ý AI
                      </span>
                      <span className="font-mono tabular-nums sepia:text-[#6F5F4B] dark:text-[#A1A1AA]">
                        {nextWords.toLocaleString('vi-VN')} từ
                        {suggestionText.trim() && (
                          <span
                            className={`ml-1 ${
                              wordDelta > 0
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : wordDelta < 0
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : ''
                            }`}
                          >
                            ({wordDelta > 0 ? `+${wordDelta}` : wordDelta})
                          </span>
                        )}
                      </span>
                    </div>

                    {errorMsg ? (
                      <div className="rounded-xl border border-red-500/35 bg-red-500/10 p-3 text-xs leading-relaxed text-red-800 dark:text-red-200">
                        {errorMsg}
                      </div>
                    ) : (
                      <p className="text-sm leading-relaxed whitespace-pre-wrap sepia:text-[#2A2117] dark:text-[#F3F3F3] oled:text-[#F0EEE9] font-reader-serif min-h-[3rem]">
                        {suggestionText || (streaming ? '' : 'Chưa có nội dung gợi ý.')}
                        {streaming && (
                          <span
                            aria-hidden="true"
                            className="inline-block w-1.5 h-4 ml-0.5 align-middle sepia:bg-[#8C5E1A] dark:bg-[#60A5FA] animate-pulse"
                          />
                        )}
                      </p>
                    )}
                  </section>
                </div>
              </div>

              {/* Footer: Accept / Retry / Cancel */}
              <div className="px-4 py-3 border-t sepia:border-[#E2D6BC] dark:border-[#2A2A2A] oled:border-[#242424] grid grid-cols-3 gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleAccept}
                  disabled={streaming || !suggestionText.trim()}
                  className="min-h-[44px] px-2 rounded-xl sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] dark:text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-45 nf-tap cursor-pointer"
                >
                  <Check className="w-4 h-4 shrink-0" />
                  <span>Chấp nhận</span>
                </button>
                <button
                  type="button"
                  onClick={handleRetry}
                  disabled={streaming}
                  className="min-h-[44px] px-2 rounded-xl border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8] sepia:text-[#2A2117] dark:border-[#333333] dark:bg-[#212121] dark:text-[#F3F3F3] oled:border-[#2F2F2F] oled:bg-[#171717] oled:text-[#F0EEE9] text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-45 nf-tap cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span>Thử lại</span>
                </button>
                <button
                  type="button"
                  onClick={handleCancelSheet}
                  className="min-h-[44px] px-2 rounded-xl border sepia:border-[#D5C6A5] sepia:bg-transparent sepia:text-[#6F5F4B] dark:border-[#333333] dark:bg-transparent dark:text-[#A1A1AA] oled:border-[#2F2F2F] oled:text-[#A1A1AA] text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap nf-tap cursor-pointer"
                >
                  <X className="w-3.5 h-3.5 shrink-0" />
                  <span>Hủy</span>
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
};
