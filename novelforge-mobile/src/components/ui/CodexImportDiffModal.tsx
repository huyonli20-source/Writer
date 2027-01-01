import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  FileText,
  FileUp,
  Loader2,
  RotateCcw,
  Shield,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import type { CodexCategory, CodexEntry, StudioSettings } from '../../types/database';
import type { PipelineStepLog } from '../../types/pipeline';
import { formatVnd } from '../../engines/aiClient';
import type { ParsedCodex01Item, ParsedHotProfile01 } from '../../engines/codex01Parser';
import {
  diffCodexImportItems,
  extractCodexWithAI,
  resolveCheapIngestionSlot,
  type CodexImportDiffItem,
} from '../../engines/hybridIngestion';
import { countWords } from '../../engines/tier1Linter';

export interface CodexImportDiffModalProps {
  open: boolean;
  mode: 'file_01' | 'ai_freeform';
  initialFileName?: string;
  initialRawText?: string;
  initialParsedProfile?: ParsedHotProfile01 | null;
  codexEntries: CodexEntry[];
  settings: StudioSettings;
  onClose: () => void;
  onConfirmImport: (
    items: ParsedCodex01Item[],
    sourceName: string,
    parsedProfile: ParsedHotProfile01,
  ) => Promise<void>;
}

const CATEGORY_LABELS: Record<CodexCategory, string> = {
  character: 'Nhân vật',
  location: 'Địa điểm',
  item: 'Vật phẩm',
  mechanic_law: 'Quy luật',
  foreshadowing: 'Phục bút',
  faction: 'Thế lực',
  relationship: 'Quan hệ',
};

function getLinkedCodesFromItem(item: ParsedCodex01Item): string[] {
  const raw = item.metadata?.linked_codes;
  if (!Array.isArray(raw)) return [];
  return raw.filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
}

function buildDefaultSelectionSet(items: CodexImportDiffItem[]): Set<string> {
  const next = new Set<string>();
  for (const row of items) {
    if (row.status === 'create' || row.status === 'update') {
      next.add(row.item.code.toUpperCase());
    }
  }
  return next;
}

export const CodexImportDiffModal: React.FC<CodexImportDiffModalProps> = ({
  open,
  mode,
  initialFileName,
  initialRawText,
  initialParsedProfile,
  codexEntries,
  settings,
  onClose,
  onConfirmImport,
}) => {
  const [sourceKind, setSourceKind] = useState<'free_notes' | 'past_chapters'>('free_notes');
  const [rawText, setRawText] = useState(initialRawText ?? '');
  const [sourceName, setSourceName] = useState(initialFileName ?? '');
  const [activeProfile, setActiveProfile] = useState<ParsedHotProfile01 | null>(
    initialParsedProfile ?? null,
  );
  const [usedAiFallback, setUsedAiFallback] = useState(false);
  const [aiLog, setAiLog] = useState<PipelineStepLog | null>(null);
  const [truncated, setTruncated] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [selectedCodes, setSelectedCodes] = useState<Set<string>>(() => new Set());
  const [includeRpg, setIncludeRpg] = useState(true);
  const [includeGuardrails, setIncludeGuardrails] = useState(true);

  const abortRef = useRef<AbortController | null>(null);
  const filePickRef = useRef<HTMLInputElement | null>(null);

  const cheapSlot = useMemo(() => resolveCheapIngestionSlot(settings), [settings]);

  const diffReport = useMemo(() => {
    if (!activeProfile) return null;
    return diffCodexImportItems(activeProfile.items, codexEntries);
  }, [activeProfile, codexEntries]);

  useEffect(() => {
    if (!open) return;
    setRawText(initialRawText ?? '');
    setSourceName(
      initialFileName || (mode === 'file_01' ? '01. Hồ Sơ Nóng' : 'AI Nhập tự do'),
    );
    setActiveProfile(mode === 'file_01' ? initialParsedProfile ?? null : null);
    setUsedAiFallback(false);
    setAiLog(null);
    setTruncated(false);
    setErrorMsg(null);
    setExtracting(false);
    setSubmitting(false);
    setIncludeRpg(Boolean(initialParsedProfile?.rpgProfile));
    setIncludeGuardrails(Boolean(initialParsedProfile?.guardrails?.length));

    if (mode === 'file_01' && initialParsedProfile) {
      const report = diffCodexImportItems(initialParsedProfile.items, codexEntries);
      setSelectedCodes(buildDefaultSelectionSet(report.items));
    } else {
      setSelectedCodes(new Set());
    }

    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mode, initialFileName, initialRawText, initialParsedProfile]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !extracting && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, extracting, submitting, onClose]);

  const selectedItems = useMemo(() => {
    if (!diffReport) return [];
    return diffReport.items
      .filter((r) => selectedCodes.has(r.item.code.toUpperCase()))
      .map((r) => r.item);
  }, [diffReport, selectedCodes]);

  if (!open || typeof document === 'undefined') return null;

  const isInputStep = mode === 'ai_freeform' && !activeProfile;
  const wordCount = countWords(rawText);
  const charCount = rawText.length;

  const runAiExtraction = async (textToAnalyze: string, labelName: string, isFallback = false) => {
    const cleaned = textToAnalyze.trim();
    if (cleaned.length < 20) {
      setErrorMsg('Văn bản quá ngắn (tối thiểu 20 ký tự). Hãy dán ghi chú hoặc đoạn chương truyện dài hơn.');
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setErrorMsg(null);
    setExtracting(true);
    try {
      const result = await extractCodexWithAI({
        rawText: cleaned,
        sourceKind: isFallback ? 'free_notes' : sourceKind,
        existingCodex: codexEntries,
        settings,
        signal: controller.signal,
      });
      setActiveProfile(result.parsedProfile);
      setAiLog(result.log);
      setTruncated(result.truncated);
      setSourceName(labelName);
      setUsedAiFallback(isFallback);
      setSelectedCodes(buildDefaultSelectionSet(result.diff.items));
      setIncludeRpg(false);
      setIncludeGuardrails(result.parsedProfile.guardrails.length > 0);
    } catch (err) {
      if (controller.signal.aborted) {
        setErrorMsg('Đã dừng phân tích AI.');
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Không thể phân tích văn bản bằng AI.');
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setExtracting(false);
    }
  };

  const handleStopAi = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setExtracting(false);
  };

  const handlePickTextFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      setRawText(text);
      setSourceName(file.name);
      setErrorMsg(null);
    } catch {
      setErrorMsg('Không đọc được nội dung tệp đã chọn.');
    }
  };

  const handleToggleCode = (code: string) => {
    const key = code.toUpperCase();
    setSelectedCodes((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleSelectNewAndUpdated = () => {
    if (!diffReport) return;
    setSelectedCodes(buildDefaultSelectionSet(diffReport.items));
  };

  const handleSelectAll = () => {
    if (!diffReport) return;
    setSelectedCodes(new Set(diffReport.items.map((r) => r.item.code.toUpperCase())));
  };

  const handleClearSelection = () => {
    setSelectedCodes(new Set());
  };

  const hasRpgToImport = Boolean(activeProfile?.rpgProfile && includeRpg);
  const hasGuardrailsToImport = Boolean(
    activeProfile && activeProfile.guardrails.length > 0 && includeGuardrails,
  );
  const canConfirm =
    !submitting &&
    !extracting &&
    (selectedItems.length > 0 || hasRpgToImport || hasGuardrailsToImport);

  const handleConfirm = async () => {
    if (!activeProfile || !canConfirm) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const filteredProfile: ParsedHotProfile01 = {
        ...activeProfile,
        items: selectedItems,
        rpgProfile: hasRpgToImport ? activeProfile.rpgProfile : null,
        guardrails: hasGuardrailsToImport ? activeProfile.guardrails : [],
      };
      await onConfirmImport(selectedItems, sourceName || 'Codex Import', filteredProfile);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể nạp dữ liệu vào Codex.');
    } finally {
      setSubmitting(false);
    }
  };

  const statusMeta = (status: CodexImportDiffItem['status']) => {
    if (status === 'create') {
      return {
        label: 'Mới (+)',
        badgeClass:
          'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
      };
    }
    if (status === 'update') {
      return {
        label: 'Cập nhật (~)',
        badgeClass:
          'border-amber-500/45 bg-amber-500/12 text-amber-800 dark:text-amber-300',
      };
    }
    return {
      label: 'Giữ nguyên (=)',
      badgeClass:
        'sepia:border-[#D5C6A8] sepia:bg-[#EFE5CE] sepia:text-[#6F5F4B] dark:border-[#343434] dark:bg-[#232323] dark:text-[#A1A1AA]',
    };
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[95] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 animate-nf-fade-in"
      onClick={() => {
        if (!extracting && !submitting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={mode === 'file_01' ? 'Duyệt nạp tệp 01.' : 'AI Nhập tự do vào Codex'}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-2xl max-h-[92dvh] sm:max-h-[86dvh] flex flex-col rounded-t-3xl sm:rounded-3xl border sepia:border-[#DDD0B3] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] oled:border-[#2F2F2F] oled:bg-[#141414] shadow-2xl overflow-hidden animate-nf-sheet-up"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-4 pt-4 pb-3 border-b sepia:border-[#E5DAC0] dark:border-[#2A2A2A] oled:border-[#242424] shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              {mode === 'file_01' && !usedAiFallback ? (
                <FileText className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              ) : (
                <Sparkles className="w-4 h-4 sepia:text-[#8C5E1A] dark:text-[#60A5FA] shrink-0" />
              )}
              <h2 className="font-display text-base font-semibold sepia:text-[#2A2117] dark:text-[#F3F3F3] oled:text-white truncate">
                {isInputStep
                  ? 'AI Nhập tự do vào Codex'
                  : usedAiFallback
                    ? 'Duyệt thẻ (AI Đọc Hiểu)'
                    : 'Duyệt trước khi nạp Codex'}
              </h2>
            </div>
            <p className="text-[11px] sepia:text-[#6F5F4B] dark:text-[#9E9E9E] mt-0.5 truncate">
              {isInputStep
                ? `Dùng model rẻ ${cheapSlot.model} · Tự chống trùng mã & tên`
                : `Nguồn: ${sourceName}`}
            </p>
          </div>
          <button
            type="button"
            disabled={extracting || submitting}
            onClick={onClose}
            aria-label="Đóng hộp thoại nạp Codex"
            className="w-10 h-10 -mr-1 -mt-1 rounded-full inline-flex items-center justify-center sepia:text-[#6F5F4B] sepia:hover:bg-black/5 dark:text-[#A1A1AA] dark:hover:bg-white/10 disabled:opacity-40 nf-tap cursor-pointer shrink-0"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-3.5 overscroll-contain">
          {errorMsg && (
            <div className="rounded-2xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{errorMsg}</span>
            </div>
          )}

          {isInputStep ? (
            <>
              {/* Source Kind Pills */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={extracting}
                  onClick={() => setSourceKind('free_notes')}
                  className={`min-h-[44px] px-3 rounded-2xl border text-xs font-semibold transition-colors nf-tap cursor-pointer whitespace-nowrap ${
                    sourceKind === 'free_notes'
                      ? 'sepia:border-[#C89B54] sepia:bg-[#C89B54]/18 sepia:text-[#6A450F] dark:border-[#3B82F6] dark:bg-[#3B82F6]/16 dark:text-[#93C5FD]'
                      : 'sepia:border-[#DDD0B3] sepia:bg-[#F4ECD8]/60 sepia:text-[#5D4E3B] dark:border-[#2E2E2E] dark:bg-[#212121] dark:text-[#A1A1AA]'
                  }`}
                >
                  Ghi chú / Hồ sơ tự do
                </button>
                <button
                  type="button"
                  disabled={extracting}
                  onClick={() => setSourceKind('past_chapters')}
                  className={`min-h-[44px] px-3 rounded-2xl border text-xs font-semibold transition-colors nf-tap cursor-pointer whitespace-nowrap ${
                    sourceKind === 'past_chapters'
                      ? 'sepia:border-[#C89B54] sepia:bg-[#C89B54]/18 sepia:text-[#6A450F] dark:border-[#3B82F6] dark:bg-[#3B82F6]/16 dark:text-[#93C5FD]'
                      : 'sepia:border-[#DDD0B3] sepia:bg-[#F4ECD8]/60 sepia:text-[#5D4E3B] dark:border-[#2E2E2E] dark:bg-[#212121] dark:text-[#A1A1AA]'
                  }`}
                >
                  Hút từ chương truyện cũ
                </button>
              </div>

              {/* File pick helper + word counter */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <input
                  ref={filePickRef}
                  type="file"
                  accept=".md,.markdown,.txt"
                  onChange={handlePickTextFile}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={extracting}
                  onClick={() => filePickRef.current?.click()}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-full border sepia:border-[#DDD0B3] sepia:bg-[#F4ECD8] sepia:text-[#2A2117] dark:border-[#333333] dark:bg-[#212121] dark:text-[#E5E5E5] text-xs font-medium nf-tap cursor-pointer"
                >
                  <FileUp className="w-3.5 h-3.5" />
                  <span>Chọn tệp .md/.txt</span>
                </button>
                <span className="font-mono tabular-nums text-[11px] sepia:text-[#6F5F4B] dark:text-[#9E9E9E]">
                  {wordCount.toLocaleString('vi-VN')} từ · {charCount.toLocaleString('vi-VN')} ký tự
                </span>
              </div>

              {/* Textarea */}
              <textarea
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                disabled={extracting}
                rows={9}
                placeholder={
                  sourceKind === 'free_notes'
                    ? 'Dán ghi chú nhân vật, địa điểm, vật phẩm, luật thế giới, phục bút hoặc bí mật cần bảo vệ...'
                    : 'Dán nội dung chương truyện cũ để AI hút ngược nhân vật, trạng thái cuối chương, liên kết và bí mật...'
                }
                aria-label="Văn bản nguồn để AI chuẩn hóa vào Codex"
                className="w-full rounded-2xl border sepia:border-[#DDD0B3] sepia:bg-[#F4ECD8]/55 sepia:text-[#2A2117] sepia:placeholder:text-[#8E7D67] dark:border-[#2E2E2E] dark:bg-[#141414] dark:text-[#F3F3F3] dark:placeholder:text-[#7A7A7A] oled:border-[#2F2F2F] oled:bg-[#0A0A0A] oled:text-white px-3.5 py-3 text-sm leading-relaxed focus:outline-none sepia:focus:border-[#C89B54] dark:focus:border-[#3B82F6] resize-y min-h-[180px]"
              />

              <div className="rounded-xl border sepia:border-[#E2D6BC] sepia:bg-[#F4ECD8]/45 dark:border-[#262626] dark:bg-[#141414] px-3 py-2 text-[11px] sepia:text-[#5D4E3B] dark:text-[#A1A1AA] flex items-center justify-between gap-2">
                <span>Mô hình sẽ dùng:</span>
                <span className="font-mono font-semibold sepia:text-[#8C5E1A] dark:text-[#60A5FA]">
                  {cheapSlot.model}
                </span>
              </div>
              {charCount > 35_000 && (
                <p className="text-[11px] text-amber-700 dark:text-amber-300">
                  Văn bản vượt 35.000 ký tự — hệ thống sẽ tự cắt phần đầu để tối ưu chi phí.
                </p>
              )}
            </>
          ) : (
            diffReport &&
            activeProfile && (
              <>
                {/* Stats bar */}
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono tabular-nums">
                  <span className="px-2.5 py-1 rounded-full border border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 font-semibold whitespace-nowrap">
                    +{diffReport.createCount} mới
                  </span>
                  <span className="px-2.5 py-1 rounded-full border border-amber-500/45 bg-amber-500/12 text-amber-800 dark:text-amber-300 font-semibold whitespace-nowrap">
                    ~{diffReport.updateCount} cập nhật
                  </span>
                  <span className="px-2.5 py-1 rounded-full border sepia:border-[#D5C6A8] sepia:bg-[#EFE5CE] sepia:text-[#6F5F4B] dark:border-[#343434] dark:bg-[#232323] dark:text-[#A1A1AA] whitespace-nowrap">
                    ={diffReport.unchangedCount} giữ nguyên
                  </span>
                  {aiLog && (
                    <span className="ml-auto px-2.5 py-1 rounded-full border sepia:border-[#C89B54]/40 sepia:bg-[#C89B54]/10 sepia:text-[#8C5E1A] dark:border-[#3B82F6]/35 dark:bg-[#3B82F6]/12 dark:text-[#93C5FD] whitespace-nowrap">
                      {formatVnd(aiLog.est_cost_usd)} · {aiLog.model}
                    </span>
                  )}
                </div>

                {truncated && (
                  <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-300">
                    Văn bản gốc dài hơn 35.000 ký tự nên AI chỉ phân tích phần đầu.
                  </div>
                )}

                {/* 1-tap AI fallback banner when file_01 has 0 items or user wants deeper AI read */}
                {mode === 'file_01' && !usedAiFallback && Boolean(initialRawText?.trim()) && (
                  <div className="rounded-2xl border sepia:border-[#C89B54]/45 sepia:bg-[#C89B54]/10 dark:border-[#3B82F6]/40 dark:bg-[#3B82F6]/10 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="text-xs sepia:text-[#5D4E3B] dark:text-[#D4D4D8] leading-snug">
                      {diffReport.items.length === 0
                        ? 'Tệp 01. chưa khớp cấu trúc chuẩn (tách được 0 mục). Bạn có thể để AI đọc hiểu và chuẩn hóa tự động.'
                        : 'Cấu trúc tệp bị lệch hoặc thiếu trường? Có thể chạy AI đọc hiểu lại.'}
                    </div>
                    <button
                      type="button"
                      disabled={extracting || submitting}
                      onClick={() =>
                        void runAiExtraction(
                          initialRawText ?? '',
                          `${sourceName || '01.'} (AI Đọc Hiểu)`,
                          true,
                        )
                      }
                      className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 rounded-full sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] dark:text-white text-xs font-semibold whitespace-nowrap nf-tap cursor-pointer shrink-0 disabled:opacity-50"
                    >
                      {extracting ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Đang phân tích...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Chuyển sang AI Đọc Hiểu →</span>
                        </>
                      )}
                    </button>
                  </div>
                )}

                {/* Secondary options: RPG & Guardrails */}
                {(activeProfile.rpgProfile || activeProfile.guardrails.length > 0) && (
                  <div className="flex flex-wrap gap-2">
                    {activeProfile.rpgProfile && (
                      <label className="inline-flex items-center gap-2 min-h-[40px] px-3 rounded-xl border sepia:border-[#DDD0B3] sepia:bg-[#F4ECD8]/65 dark:border-[#2E2E2E] dark:bg-[#212121] text-xs sepia:text-[#2A2117] dark:text-[#E5E5E5] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={includeRpg}
                          onChange={(e) => setIncludeRpg(e.target.checked)}
                          className="w-4 h-4 accent-emerald-600 rounded"
                        />
                        <span>Nạp kèm chỉ số RPG</span>
                      </label>
                    )}
                    {activeProfile.guardrails.length > 0 && (
                      <label className="inline-flex items-center gap-2 min-h-[40px] px-3 rounded-xl border sepia:border-[#DDD0B3] sepia:bg-[#F4ECD8]/65 dark:border-[#2E2E2E] dark:bg-[#212121] text-xs sepia:text-[#2A2117] dark:text-[#E5E5E5] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={includeGuardrails}
                          onChange={(e) => setIncludeGuardrails(e.target.checked)}
                          className="w-4 h-4 accent-emerald-600 rounded"
                        />
                        <Shield className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                        <span>Nạp kèm {activeProfile.guardrails.length} rào chắn bí mật</span>
                      </label>
                    )}
                  </div>
                )}

                {/* Quick selection bar + re-input button */}
                {diffReport.items.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleSelectNewAndUpdated}
                      className="min-h-[36px] px-3 rounded-full border sepia:border-[#C89B54]/50 sepia:bg-[#C89B54]/12 sepia:text-[#7A5114] dark:border-[#3B82F6]/45 dark:bg-[#3B82F6]/14 dark:text-[#93C5FD] text-[11px] font-semibold whitespace-nowrap nf-tap cursor-pointer"
                    >
                      Mới & cập nhật
                    </button>
                    <button
                      type="button"
                      onClick={handleSelectAll}
                      className="min-h-[36px] px-3 rounded-full border sepia:border-[#DDD0B3] sepia:bg-[#F4ECD8]/60 sepia:text-[#5D4E3B] dark:border-[#2E2E2E] dark:bg-[#212121] dark:text-[#D4D4D8] text-[11px] font-medium whitespace-nowrap nf-tap cursor-pointer"
                    >
                      Chọn tất cả
                    </button>
                    <button
                      type="button"
                      onClick={handleClearSelection}
                      className="min-h-[36px] px-3 rounded-full border sepia:border-[#DDD0B3] sepia:bg-transparent sepia:text-[#6F5F4B] dark:border-[#2E2E2E] dark:text-[#A1A1AA] text-[11px] font-medium whitespace-nowrap nf-tap cursor-pointer"
                    >
                      Bỏ chọn hết
                    </button>
                    {mode === 'ai_freeform' && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveProfile(null);
                          setErrorMsg(null);
                        }}
                        className="ml-auto inline-flex items-center gap-1 min-h-[36px] px-3 rounded-full text-[11px] font-medium sepia:text-[#6F5F4B] dark:text-[#A1A1AA] hover:underline whitespace-nowrap cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Nhập lại</span>
                      </button>
                    )}
                  </div>
                )}

                {/* Diff items list */}
                {diffReport.items.length === 0 ? (
                  <div className="rounded-2xl border border-dashed sepia:border-[#D5C6A8] dark:border-[#333333] p-6 text-center space-y-2">
                    <p className="text-xs sepia:text-[#6F5F4B] dark:text-[#A1A1AA]">
                      Không tìm thấy thẻ Codex nào trong dữ liệu đầu vào.
                    </p>
                    {mode === 'ai_freeform' && (
                      <button
                        type="button"
                        onClick={() => setActiveProfile(null)}
                        className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-full border sepia:border-[#C89B54] sepia:text-[#8C5E1A] dark:border-[#3B82F6] dark:text-[#60A5FA] text-xs font-semibold nf-tap cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Chỉnh văn bản & thử lại</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {diffReport.items.map((row) => {
                      const codeUpper = row.item.code.toUpperCase();
                      const checked = selectedCodes.has(codeUpper);
                      const meta = statusMeta(row.status);
                      const linkedCodes = getLinkedCodesFromItem(row.item);
                      const stateChanged =
                        row.status === 'update' &&
                        Boolean(row.existingEntry) &&
                        row.changedFields.includes('Trạng thái') &&
                        (row.item.current_state ?? '').trim() !==
                          (row.existingEntry?.current_state ?? '').trim();

                      return (
                        <label
                          key={codeUpper}
                          className={`block rounded-2xl border p-3 transition-colors cursor-pointer ${
                            checked
                              ? 'sepia:border-[#C89B54]/60 sepia:bg-[#F4ECD8]/80 dark:border-[#3B82F6]/50 dark:bg-[#21242B] oled:border-[#3B82F6]/50 oled:bg-[#171B22]'
                              : 'sepia:border-[#E2D6BC] sepia:bg-[#FAF5E8] dark:border-[#2A2A2A] dark:bg-[#161616] oled:border-[#262626] oled:bg-[#0D0D0D] opacity-80'
                          }`}
                        >
                          <div className="flex items-start gap-2.5">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => handleToggleCode(row.item.code)}
                              className="mt-0.5 w-4 h-4 accent-emerald-600 rounded shrink-0"
                            />
                            <div className="flex-1 min-w-0 space-y-1.5">
                              {/* Top row: status badge + name + code */}
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold whitespace-nowrap ${meta.badgeClass}`}
                                >
                                  {meta.label}
                                </span>
                                <span className="text-xs font-semibold sepia:text-[#2A2117] dark:text-[#F3F3F3] oled:text-white truncate max-w-full">
                                  {row.item.name}
                                </span>
                                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded sepia:bg-[#EAE0C8] sepia:text-[#5D4E3B] dark:bg-[#2A2A2A] dark:text-[#D4D4D8] whitespace-nowrap">
                                  {row.item.code}
                                </span>
                                {row.item.category && (
                                  <span className="text-[10px] sepia:text-[#6F5F4B] dark:text-[#8E8E93] whitespace-nowrap">
                                    · {CATEGORY_LABELS[row.item.category] ?? row.item.category}
                                  </span>
                                )}
                                {row.resolvedFromCode && (
                                  <span className="text-[10px] font-mono text-amber-700 dark:text-amber-300 whitespace-nowrap">
                                    (gộp từ {row.resolvedFromCode})
                                  </span>
                                )}
                              </div>

                              {/* Update details */}
                              {row.status === 'update' && (
                                <div className="space-y-1 text-[11px]">
                                  <div className="sepia:text-[#7A5114] dark:text-[#FCD34D] font-medium">
                                    Thay đổi: {row.changedFields.join(', ')}
                                  </div>
                                  {stateChanged && row.existingEntry && (
                                    <div className="rounded-xl border sepia:border-[#E2D6BC] sepia:bg-[#FAF5E8] dark:border-[#2C2C2C] dark:bg-[#141414] p-2 space-y-1 leading-snug">
                                      <div className="sepia:text-[#6F5F4B] dark:text-[#9E9E9E] break-words">
                                        <strong className="sepia:text-[#5D4E3B] dark:text-[#C4C4C4]">
                                          Trước:{' '}
                                        </strong>
                                        {row.existingEntry.current_state || '(trống)'}
                                      </div>
                                      <div className="flex items-start gap-1 sepia:text-[#2A2117] dark:text-[#F3F3F3] break-words">
                                        <ArrowRight className="w-3 h-3 mt-0.5 shrink-0 sepia:text-[#8C5E1A] dark:text-[#60A5FA]" />
                                        <span>
                                          <strong>Sau: </strong>
                                          {row.item.current_state || '(trống)'}
                                        </span>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              )}

                              {/* Create details */}
                              {row.status === 'create' && (
                                <p className="text-[11px] sepia:text-[#5D4E3B] dark:text-[#B5B5B5] leading-snug line-clamp-2 break-words">
                                  {row.item.one_line_index || row.item.current_state}
                                </p>
                              )}

                              {/* Linked codes chips */}
                              {linkedCodes.length > 0 && (
                                <div className="flex flex-wrap gap-1 pt-0.5">
                                  {linkedCodes.slice(0, 6).map((lc) => (
                                    <span
                                      key={lc}
                                      className="font-mono text-[9.5px] px-1.5 py-0.5 rounded border sepia:border-[#C89B54]/35 sepia:text-[#7A5114] dark:border-[#3B82F6]/35 dark:text-[#93C5FD] whitespace-nowrap"
                                    >
                                      ↗ {lc}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                )}
              </>
            )
          )}
        </div>

        {/* Sticky Footer */}
        <div className="px-4 pt-3 pb-4 pb-safe border-t sepia:border-[#E5DAC0] dark:border-[#2A2A2A] oled:border-[#242424] shrink-0">
          {isInputStep ? (
            extracting ? (
              <div className="flex items-center gap-2">
                <div className="flex-1 min-h-[48px] px-4 rounded-full border sepia:border-[#C89B54]/40 sepia:bg-[#C89B54]/10 sepia:text-[#7A5114] dark:border-[#3B82F6]/40 dark:bg-[#3B82F6]/12 dark:text-[#93C5FD] flex items-center justify-center gap-2 text-xs font-semibold">
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  <span className="truncate">Đang phân tích bằng {cheapSlot.model}...</span>
                </div>
                <button
                  type="button"
                  onClick={handleStopAi}
                  className="min-h-[48px] px-4 rounded-full border border-red-500/45 bg-red-500/12 text-red-700 dark:text-red-300 text-xs font-semibold inline-flex items-center gap-1.5 nf-tap cursor-pointer shrink-0"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>Dừng</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={rawText.trim().length < 20}
                onClick={() =>
                  void runAiExtraction(
                    rawText,
                    sourceName || (sourceKind === 'free_notes' ? 'Ghi chú tự do (AI)' : 'Chương cũ (AI)'),
                    false,
                  )
                }
                className="w-full min-h-[48px] px-4 rounded-full sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-white dark:text-black dark:hover:bg-neutral-200 text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-40 nf-tap cursor-pointer"
              >
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>Phân tích & Chuẩn hóa bằng AI</span>
              </button>
            )
          ) : (
            <button
              type="button"
              disabled={!canConfirm}
              onClick={() => void handleConfirm()}
              className="w-full min-h-[48px] px-4 rounded-full bg-emerald-600 text-white hover:bg-emerald-500 text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-45 nf-tap cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  <span>Đang sao lưu & nạp dữ liệu...</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4 shrink-0" />
                  <span>Sao lưu & Nạp {selectedItems.length} mục đã chọn</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};
