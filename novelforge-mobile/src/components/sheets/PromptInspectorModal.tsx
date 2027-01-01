import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardCopy,
  Download,
  EyeOff,
  Lock,
  Pin,
  Plus,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { compileThreeLayerContext } from '../../engines/contextCompiler';
import { estimateTokensAccurate } from '../../utils/tokenCounter';
import type { CodexEntry, StudioSettings } from '../../types/database';
import type { PipelineStepKey } from '../../types/pipeline';

type PromptLayerKey = 'layer1' | 'shared' | 'layer2' | 'layer3';

const escapeRegExp = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const countOccurrencesCI = (text: string, query: string): number => {
  const q = query.trim().toLowerCase();
  if (!q || !text) return 0;
  const lower = text.toLowerCase();
  let count = 0;
  let pos = 0;
  while (pos <= lower.length - q.length) {
    const idx = lower.indexOf(q, pos);
    if (idx === -1) break;
    count += 1;
    pos = idx + q.length;
  }
  return count;
};

const renderHighlightedText = (text: string, query: string): React.ReactNode => {
  const q = query.trim();
  if (!q) return text;
  const regex = new RegExp(`(${escapeRegExp(q)})`, 'gi');
  const parts = text.split(regex);
  return parts.map((part, idx) =>
    idx % 2 === 1 ? (
      <mark
        key={idx}
        className="bg-amber-300/70 dark:bg-amber-400/35 sepia:bg-amber-300/80 text-inherit rounded-[2px] px-0.5"
      >
        {part}
      </mark>
    ) : (
      part
    ),
  );
};

export interface PromptInspectorModalProps {
  open: boolean;
  initialShowLoadedEntities?: boolean;
  onClose: () => void;
  selectedStep: PipelineStepKey;
  selectedMeta?: { shortLabel: string };
  compiledPreview: ReturnType<typeof compileThreeLayerContext>;
  settings: StudioSettings;
  codexEntries: CodexEntry[];
  pinnedCodexCodes: string[];
  excludedCodexCodes: string[];
  copiedPrompt: boolean;
  onCopyPrompt: () => void | Promise<void>;
  onDownloadPrompt: () => void;
  onToggleFogOfWar: () => void;
  onUpdatePinnedCodex?: (pinnedCodes: string[], excludedCodes: string[]) => void | Promise<void>;
}

export const PromptInspectorModal: React.FC<PromptInspectorModalProps> = ({
  open,
  initialShowLoadedEntities = false,
  onClose,
  selectedStep,
  selectedMeta,
  compiledPreview,
  settings,
  codexEntries,
  pinnedCodexCodes,
  excludedCodexCodes,
  copiedPrompt,
  onCopyPrompt,
  onDownloadPrompt,
  onToggleFogOfWar,
  onUpdatePinnedCodex,
}) => {
  const [showLoadedEntities, setShowLoadedEntities] = useState(false);
  const [showPinPicker, setShowPinPicker] = useState(false);
  const [pinSearchQuery, setPinSearchQuery] = useState('');
  const [showStrippedSecrets, setShowStrippedSecrets] = useState(false);
  const [promptSearchQuery, setPromptSearchQuery] = useState('');
  const [promptOnlyMatchingLines, setPromptOnlyMatchingLines] = useState(true);
  const [expandedPromptLayers, setExpandedPromptLayers] = useState<Record<PromptLayerKey, boolean>>({
    layer1: false,
    shared: false,
    layer2: false,
    layer3: false,
  });

  useEffect(() => {
    if (open) {
      setExpandedPromptLayers({
        layer1: false,
        shared: false,
        layer2: false,
        layer3: false,
      });
      setShowLoadedEntities(Boolean(initialShowLoadedEntities));
    }
  }, [open, initialShowLoadedEntities]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const fow = compiledPreview.fogOfWarReport;

  const totalEstimatedTokens =
    compiledPreview.estimatedLayer1Tokens +
    compiledPreview.estimatedLayer2Tokens +
    compiledPreview.estimatedLayer3Tokens;

  const preflightWarnings = useMemo(() => {
    const warnings: Array<{
      severity: 'red' | 'amber';
      text: string;
      action?: 'enable_fog_of_war';
    }> = [];
    if (!compiledPreview.layer1FrozenCachePrefix.trim()) {
      warnings.push({
        severity: 'red',
        text: 'Thiếu luật lõi 00a. (Tầng 1 đang trống).',
      });
    }
    if (selectedStep !== 'step6_patch' && !compiledPreview.layer2RoleOrTone.trim()) {
      warnings.push({
        severity: 'amber',
        text: 'Thiếu Skill hoặc Tông giọng cho bước này (Tầng 2 đang trống).',
      });
    }
    if (!settings.fogOfWarEnabled) {
      warnings.push({
        severity: 'red',
        text: 'Đang tắt Lọc góc nhìn — có nguy cơ lộ bí mật POV.',
        action: 'enable_fog_of_war',
      });
    }
    if (selectedStep === 'step3_draft' && !fow.povCode?.trim()) {
      warnings.push({
        severity: 'amber',
        text: 'Chưa thiết lập POV cho chương/cảnh.',
      });
    }
    if (totalEstimatedTokens > 25000) {
      warnings.push({
        severity: 'amber',
        text: `Lệnh khá dài (~${totalEstimatedTokens.toLocaleString('vi-VN')} tok), nên kiểm tra lại tài liệu nạp.`,
      });
    }
    return warnings;
  }, [
    compiledPreview.layer1FrozenCachePrefix,
    compiledPreview.layer2RoleOrTone,
    fow.povCode,
    selectedStep,
    settings.fogOfWarEnabled,
    totalEstimatedTokens,
  ]);

  const estimatedSharedTokens = useMemo(
    () =>
      compiledPreview.sharedContextPrefix.trim().length > 0
        ? estimateTokensAccurate(
            compiledPreview.sharedContextPrefix,
            settings.aiProvider === 'gemini' ? 'gemini' : 'deepseek',
          )
        : 0,
    [compiledPreview.sharedContextPrefix, settings.aiProvider],
  );

  const promptLayers = useMemo(() => {
    const items: Array<{
      key: PromptLayerKey;
      label: string;
      shortLabel: string;
      tokens?: number;
      content: string;
    }> = [
      {
        key: 'layer1',
        label: 'Tầng 1 · Luật lõi cố định (00a.)',
        shortLabel: 'Tầng 1',
        tokens: compiledPreview.estimatedLayer1Tokens,
        content: compiledPreview.layer1FrozenCachePrefix,
      },
    ];
    if (compiledPreview.sharedContextPrefix.trim().length > 0) {
      items.push({
        key: 'shared',
        label: 'Phần dùng chung (Cache)',
        shortLabel: 'Dùng chung',
        tokens: estimatedSharedTokens,
        content: compiledPreview.sharedContextPrefix,
      });
    }
    items.push(
      {
        key: 'layer2',
        label: 'Tầng 2 · Kỹ năng & Tông giọng',
        shortLabel: 'Tầng 2',
        tokens: compiledPreview.estimatedLayer2Tokens,
        content: compiledPreview.layer2RoleOrTone,
      },
      {
        key: 'layer3',
        label: 'Tầng 3 · Dữ liệu riêng chương/cảnh',
        shortLabel: 'Tầng 3',
        tokens: compiledPreview.estimatedLayer3Tokens,
        content: compiledPreview.layer3SurgicalDynamicPayload,
      },
    );
    return items;
  }, [
    compiledPreview.estimatedLayer1Tokens,
    compiledPreview.estimatedLayer2Tokens,
    compiledPreview.estimatedLayer3Tokens,
    compiledPreview.layer1FrozenCachePrefix,
    compiledPreview.layer2RoleOrTone,
    compiledPreview.layer3SurgicalDynamicPayload,
    compiledPreview.sharedContextPrefix,
    estimatedSharedTokens,
  ]);

  const promptSearchStats = useMemo(() => {
    const q = promptSearchQuery.trim();
    const byLayer: Record<PromptLayerKey, number> = {
      layer1: 0,
      shared: 0,
      layer2: 0,
      layer3: 0,
    };
    if (!q) {
      return { query: '', total: 0, byLayer, summaryParts: [] as string[] };
    }
    let total = 0;
    const summaryParts: string[] = [];
    for (const layer of promptLayers) {
      const count = countOccurrencesCI(layer.content, q);
      byLayer[layer.key] = count;
      if (count > 0) {
        total += count;
        summaryParts.push(`${layer.shortLabel} (${count})`);
      }
    }
    return { query: q, total, byLayer, summaryParts };
  }, [promptLayers, promptSearchQuery]);

  const allPromptLayersExpanded = useMemo(
    () => promptLayers.every((layer) => expandedPromptLayers[layer.key]),
    [promptLayers, expandedPromptLayers],
  );

  const toggleAllPromptLayers = () => {
    const nextOpen = !allPromptLayersExpanded;
    setExpandedPromptLayers({
      layer1: nextOpen,
      shared: nextOpen,
      layer2: nextOpen,
      layer3: nextOpen,
    });
  };

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Xem trước nội dung lệnh gửi AI"
      onClick={onClose}
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/60 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-2xl max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-3xl border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8] dark:border-[#333333] dark:bg-[#1A1A1A] oled:border-[#2E2E2E] oled:bg-[#111111] shadow-2xl overflow-hidden pb-safe animate-nf-sheet-up"
      >
        {/* Grab handle on mobile */}
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center shrink-0">
          <span className="w-9 h-1 rounded-full sepia:bg-[#CBBBA0] dark:bg-[#2F3647] oled:bg-[#2A2F3D]" />
        </div>
        {/* Header gọn cho màn hình 375px */}
        <div className="px-3.5 sm:px-4 py-2.5 border-b sepia:border-[#E2D6BC] dark:border-[#2A2A2A] oled:border-[#242424] flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0 flex-1">
            <h4 className="font-display text-xs sm:text-sm font-semibold text-[#231B12] dark:text-[#FFFFFF] truncate">
              Xem lệnh AI · {selectedMeta?.shortLabel ?? selectedStep}
            </h4>
            <div className="text-[10.5px] font-mono tabular-nums text-[#6F5F4B] dark:text-[#A1A1AA] flex flex-wrap items-center gap-x-1.5 gap-y-0.5 leading-snug">
              <span>T1 ~{compiledPreview.estimatedLayer1Tokens}</span>
              {estimatedSharedTokens > 0 && (
                <>
                  <span>·</span>
                  <span>Cache ~{estimatedSharedTokens}</span>
                </>
              )}
              <span>·</span>
              <span>T2 ~{compiledPreview.estimatedLayer2Tokens}</span>
              <span>·</span>
              <span>T3 ~{compiledPreview.estimatedLayer3Tokens}</span>
              <span className="opacity-75">(#{compiledPreview.prefixHash})</span>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onDownloadPrompt}
              className="inline-flex items-center gap-1 min-h-[34px] px-2 sm:px-2.5 rounded-xl border sepia:border-[#D5C6A5] sepia:bg-[#F4ECD8] dark:border-[#2A3140] dark:bg-[#191E29] oled:border-[#2F2F2F] oled:bg-[#11131A] text-[#2A2117] dark:text-[#F3F3F3] text-[11px] font-medium whitespace-nowrap nf-tap cursor-pointer"
              aria-label="Tải lệnh dưới dạng file .txt"
            >
              <Download className="w-3.5 h-3.5 sepia:text-[#8C5E1A] dark:text-[#60A5FA] shrink-0" />
              <span>Tải .txt</span>
            </button>
            <button
              type="button"
              onClick={() => void onCopyPrompt()}
              className="inline-flex items-center gap-1 min-h-[34px] px-2 sm:px-2.5 rounded-xl sepia:bg-[#C89B54] sepia:text-[#0E1014] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] dark:text-white text-[11px] font-semibold whitespace-nowrap nf-tap cursor-pointer"
            >
              {copiedPrompt ? (
                <Check className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <ClipboardCopy className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{copiedPrompt ? 'Đã chép' : 'Chép'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-xl text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
              aria-label="Đóng"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body cuộn mượt */}
        <div className="flex-1 overflow-y-auto px-3 sm:px-4 pt-3 pb-8 space-y-3">
          {/* 1. Bảng Tóm Tắt & Cảnh Báo Nhanh (Pre-flight Checklist) */}
          <div className="rounded-2xl border sepia:border-[#DFD2B6] sepia:bg-[#F4ECD8]/70 dark:border-[#2F2F2F] dark:bg-[#0D1017] oled:border-[#2A2A2A] oled:bg-[#050608] p-3 space-y-2.5 text-xs">
            {/* Cảnh báo tự động / Trạng thái xanh */}
            {preflightWarnings.length === 0 ? (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-2 text-[11.5px] font-medium text-emerald-700 dark:text-emerald-300">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Lệnh đầy đủ, chưa phát hiện thiếu sót</span>
              </div>
            ) : (
              <div className="space-y-1.5">
                {preflightWarnings.map((w, idx) => (
                  <div
                    key={idx}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-[11.5px] leading-snug ${
                      w.severity === 'red'
                        ? 'border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300'
                        : 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300 sepia:text-amber-900'
                    }`}
                  >
                    <div className="flex items-start gap-2 min-w-0">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{w.text}</span>
                    </div>
                    {w.action === 'enable_fog_of_war' && (
                      <button
                        type="button"
                        onClick={onToggleFogOfWar}
                        className="shrink-0 px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-semibold whitespace-nowrap nf-tap cursor-pointer"
                      >
                        Bật ngay
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Thẻ thông tin ngắn gọn */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="rounded-xl border sepia:border-[#E2D6BA] sepia:bg-[#FAF5E8] dark:border-[#1F2533] dark:bg-[#1A1A1A] oled:border-[#1C202B] oled:bg-[#141414] px-2.5 py-2 min-w-0">
                <div className="text-[10px] text-[#6F5F4B] dark:text-[#A1A1AA]">Cụm nhịp đang nạp</div>
                <div className="text-[11.5px] font-semibold font-mono text-[#231B12] dark:text-[#F5F5F5] line-clamp-2 break-words mt-0.5">
                  {compiledPreview.activeClusterId || 'Chưa xác định'}
                </div>
              </div>
              <div className="rounded-xl border sepia:border-[#E2D6BA] sepia:bg-[#FAF5E8] dark:border-[#1F2533] dark:bg-[#1A1A1A] oled:border-[#1C202B] oled:bg-[#141414] px-2.5 py-2 min-w-0">
                <div className="text-[10px] text-[#6F5F4B] dark:text-[#A1A1AA]">POV hiện tại</div>
                <div className="text-[11.5px] font-semibold font-mono text-[#231B12] dark:text-[#F5F5F5] line-clamp-2 break-words mt-0.5">
                  {fow.povCode || 'Chưa chọn'}
                </div>
              </div>
            </div>

            {/* Hồ sơ & Luật đã nạp (hỗ trợ ghim / bỏ nạp trực tiếp) */}
            {(() => {
              const trace = compiledPreview.scannerTrace;
              const traceItems = trace?.items ?? [];
              const pinnedUpper = new Set(pinnedCodexCodes.map((c) => c.trim().toUpperCase()));
              const excludedUpper = new Set(excludedCodexCodes.map((c) => c.trim().toUpperCase()));
              const loadedItems = trace
                ? traceItems.map((it) => ({
                    code: it.code,
                    name: it.name,
                    reasonLabel:
                      it.reason === 'pinned'
                        ? 'Ghim tay'
                        : it.reason === 'always'
                          ? 'Luôn nạp'
                          : it.reason === 'outline'
                            ? 'Dàn ý'
                            : it.reason === 'linked'
                              ? `Liên kết ← ${it.linkedFrom ?? ''}`
                              : it.matchedTerm
                                ? `Khớp: "${it.matchedTerm}"`
                                : 'Khớp từ',
                    reason: it.reason,
                  }))
                : fow.entityBlocks.map((blk) => ({
                    code: blk.entityCode,
                    name: blk.entityName || blk.entityCode,
                    reasonLabel: pinnedUpper.has(blk.entityCode.trim().toUpperCase())
                      ? 'Ghim tay'
                      : 'Đang nạp',
                    reason: pinnedUpper.has(blk.entityCode.trim().toUpperCase())
                      ? ('pinned' as const)
                      : ('outline' as const),
                  }));
              const loadedUpperSet = new Set(loadedItems.map((i) => i.code.trim().toUpperCase()));
              const droppedCount = trace?.droppedByBudget.length ?? 0;

              const handleRemoveCode = (code: string) => {
                if (!onUpdatePinnedCodex) return;
                const upper = code.trim().toUpperCase();
                const nextPinned = pinnedCodexCodes.filter((c) => c.trim().toUpperCase() !== upper);
                const nextExcluded = pinnedUpper.has(upper)
                  ? excludedCodexCodes
                  : Array.from(new Set([...excludedCodexCodes, upper]));
                void onUpdatePinnedCodex(nextPinned, nextExcluded);
              };

              const handlePinCode = (code: string) => {
                if (!onUpdatePinnedCodex) return;
                const upper = code.trim().toUpperCase();
                const nextPinned = pinnedUpper.has(upper)
                  ? pinnedCodexCodes
                  : [...pinnedCodexCodes, upper];
                const nextExcluded = excludedCodexCodes.filter(
                  (c) => c.trim().toUpperCase() !== upper,
                );
                void onUpdatePinnedCodex(nextPinned, nextExcluded);
                setPinSearchQuery('');
              };

              const handleRestoreExcluded = () => {
                if (!onUpdatePinnedCodex) return;
                void onUpdatePinnedCodex(pinnedCodexCodes, []);
              };

              const pinCandidates = codexEntries
                .filter(
                  (c) =>
                    c.status !== 'archived' &&
                    c.category !== 'relationship' &&
                    c.code.trim().toUpperCase() !== 'REL_MATRIX' &&
                    !loadedUpperSet.has(c.code.trim().toUpperCase()) &&
                    (!pinSearchQuery.trim() ||
                      c.name.toLowerCase().includes(pinSearchQuery.trim().toLowerCase()) ||
                      c.code.toLowerCase().includes(pinSearchQuery.trim().toLowerCase())),
                )
                .slice(0, 10);

              return (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowLoadedEntities((v) => !v)}
                      className="flex-1 min-w-0 text-left flex items-center justify-between gap-2 rounded-xl border sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] dark:border-[#242B3A] dark:bg-[#141822] oled:border-[#202430] oled:bg-[#0C0E13] px-2.5 py-2 text-[11px] font-medium text-[#2A2117] dark:text-[#E5E0D5] nf-tap cursor-pointer"
                      aria-expanded={showLoadedEntities}
                    >
                      <span className="truncate whitespace-nowrap">
                        Hồ sơ &amp; Luật đã nạp ({loadedItems.length})
                      </span>
                      {showLoadedEntities ? (
                        <ChevronDown className="w-3.5 h-3.5 shrink-0 text-[#6F5F4B] dark:text-[#A1A1AA]" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5 shrink-0 text-[#6F5F4B] dark:text-[#A1A1AA]" />
                      )}
                    </button>
                    {onUpdatePinnedCodex && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowLoadedEntities(true);
                          setShowPinPicker((v) => !v);
                        }}
                        className="shrink-0 inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-xl border sepia:border-[#C89B54]/45 sepia:bg-[#C89B54]/12 sepia:text-[#8C5E1A] dark:border-[#3B82F6]/45 dark:bg-[#3B82F6]/15 dark:text-[#60A5FA] text-[11px] font-semibold whitespace-nowrap nf-tap cursor-pointer"
                      >
                        <Pin className="w-3 h-3" />
                        <span>+ Ghim thẻ</span>
                      </button>
                    )}
                  </div>

                  {showLoadedEntities && (
                    <div className="space-y-2 rounded-xl border sepia:border-[#E2D6BA] sepia:bg-[#FAF5E8]/80 dark:border-[#1F2533] dark:bg-[#11151E] oled:border-[#1C202B] oled:bg-[#090B10] p-2">
                      {trace && (
                        <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-[#6F5F4B] dark:text-[#A1A1AA] px-0.5">
                          <span>Ngân sách Codex/Luật</span>
                          <span>
                            ~{trace.totalEstimatedTokens}/{trace.budgetTokens} token
                          </span>
                        </div>
                      )}
                      {showPinPicker && onUpdatePinnedCodex && (
                        <div className="space-y-1.5 pb-2 border-b sepia:border-[#E2D6BA] dark:border-[#242B3A] oled:border-[#202430]">
                          <input
                            value={pinSearchQuery}
                            onChange={(e) => setPinSearchQuery(e.target.value)}
                            placeholder="Tìm tên hoặc mã Codex/Luật để ghim..."
                            className="w-full min-h-[36px] rounded-xl border sepia:border-[#DFD2B6] sepia:bg-[#F4ECD8] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] oled:border-[#2F2F2F] oled:bg-[#121212] px-2.5 text-[11.5px] text-[#2A2117] dark:text-[#F3F3F3]"
                          />
                          {pinCandidates.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                              {pinCandidates.map((c) => (
                                <button
                                  key={c.id}
                                  type="button"
                                  onClick={() => handlePinCode(c.code)}
                                  className="inline-flex items-center gap-1 min-h-[30px] px-2 rounded-lg border sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#1E1E1E] oled:border-[#2F2F2F] oled:bg-[#141414] text-[10.5px] text-[#2A2117] dark:text-[#E5E5E5] nf-tap cursor-pointer"
                                >
                                  <Plus className="w-3 h-3 sepia:text-[#8C5E1A] dark:text-[#60A5FA] shrink-0" />
                                  <span className="truncate max-w-[130px]">{c.name}</span>
                                  <span className="font-mono text-[9.5px] opacity-65">
                                    {c.code}
                                  </span>
                                </button>
                              ))}
                            </div>
                          ) : (
                            <div className="text-[10.5px] text-[#6F5F4B] dark:text-[#A1A1AA]">
                              Không còn thẻ phù hợp để ghim.
                            </div>
                          )}
                        </div>
                      )}

                      {loadedItems.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5 max-h-44 overflow-y-auto">
                          {loadedItems.map((it) => (
                            <span
                              key={it.code}
                              className={`inline-flex items-center gap-1 pl-2 ${
                                onUpdatePinnedCodex ? 'pr-1' : 'pr-2'
                              } py-1 rounded-lg border text-[10.5px] ${
                                it.reason === 'pinned'
                                  ? 'sepia:border-[#C89B54]/50 sepia:bg-[#C89B54]/14 sepia:text-[#6B450E] dark:border-[#3B82F6]/50 dark:bg-[#3B82F6]/18 dark:text-[#93C5FD]'
                                  : it.reason === 'always'
                                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                                    : 'sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] dark:border-[#242B3A] dark:bg-[#141822] oled:border-[#202430] oled:bg-[#0C0E13] text-[#2A2117] dark:text-[#E5E0D5]'
                              }`}
                            >
                              <span className="font-medium truncate max-w-[140px]">
                                {it.name}
                              </span>
                              <span className="text-[9.5px] opacity-75 whitespace-nowrap">
                                · {it.reasonLabel}
                              </span>
                              {onUpdatePinnedCodex && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveCode(it.code)}
                                  className="w-5 h-5 rounded-md inline-flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer shrink-0"
                                  aria-label={`Bỏ nạp ${it.name}`}
                                  title={`Bỏ nạp ${it.name}`}
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              )}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <div className="text-[11px] text-[#6F5F4B] dark:text-[#A1A1AA] py-1">
                          Chưa có thẻ nào được nạp cho bước này.
                        </div>
                      )}

                      {(droppedCount > 0 || excludedUpper.size > 0) && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t sepia:border-[#E2D6BA] dark:border-[#242B3A] oled:border-[#202430] text-[10.5px] text-[#6F5F4B] dark:text-[#A1A1AA]">
                          <div className="space-y-0.5 min-w-0">
                            {droppedCount > 0 && (
                              <div>
                                Đã cắt {droppedCount} thẻ vượt ngân sách token:{' '}
                                <span className="font-mono">
                                  {trace!.droppedByBudget.slice(0, 4).join(', ')}
                                  {droppedCount > 4 ? '…' : ''}
                                </span>
                              </div>
                            )}
                            {excludedUpper.size > 0 && (
                              <div>
                                Đang bỏ nạp {excludedUpper.size} thẻ:{' '}
                                <span className="font-mono">
                                  {Array.from(excludedUpper).slice(0, 4).join(', ')}
                                  {excludedUpper.size > 4 ? '…' : ''}
                                </span>
                              </div>
                            )}
                          </div>
                          {excludedUpper.size > 0 && onUpdatePinnedCodex && (
                            <button
                              type="button"
                              onClick={handleRestoreExcluded}
                              className="shrink-0 px-2 py-1 rounded-lg border sepia:border-[#C89B54]/45 sepia:text-[#8C5E1A] dark:border-[#3B82F6]/45 dark:text-[#60A5FA] font-medium whitespace-nowrap nf-tap cursor-pointer"
                            >
                              Khôi phục
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Bí mật đã che & Tường lửa */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5">
              <div className="min-w-0">
                {fow.strippedSecrets.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setShowStrippedSecrets((v) => !v)}
                    className="w-full text-left flex items-center justify-between gap-2 rounded-xl border sepia:border-[#C89B54]/40 dark:border-[#3B82F6]/40 sepia:bg-[#C89B54]/10 dark:bg-[#3B82F6]/15 px-2.5 py-1.5 text-[11px] font-medium text-[#8C5E1A] dark:text-[#60A5FA] cursor-pointer"
                    aria-expanded={showStrippedSecrets}
                  >
                    <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                      <EyeOff className="w-3.5 h-3.5 shrink-0" />
                      <span>Bí mật đã che ({fow.strippedSecrets.length})</span>
                    </span>
                    {showStrippedSecrets ? (
                      <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                    )}
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5 rounded-xl border sepia:border-[#E2D6BA] dark:border-[#1F2533] px-2.5 py-1.5 text-[11px] text-[#6F5F4B] dark:text-[#A1A1AA]">
                    <EyeOff className="w-3.5 h-3.5 shrink-0 opacity-70" />
                    <span>Bí mật đã che (0)</span>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1.5 rounded-xl border sepia:border-[#E2D6BA] sepia:bg-[#FAF5E8]/70 dark:border-[#1F2533] dark:bg-[#1A1A1A] oled:border-[#1C202B] oled:bg-[#141414] px-2.5 py-1.5 text-[11px] text-[#5D4E3B] dark:text-[#A6ADB9] min-w-0">
                <Lock className="w-3.5 h-3.5 shrink-0 sepia:text-[#8C5E1A] dark:text-[#60A5FA]" />
                <span className="truncate">
                  Tường lửa:{' '}
                  {compiledPreview.hardFirewallBlocked.length > 0
                    ? compiledPreview.hardFirewallBlocked.join(', ')
                    : 'Không có'}
                </span>
              </div>
            </div>

            {/* Danh sách tên bí mật bị Fog-of-War lọc bỏ */}
            {showStrippedSecrets && fow.strippedSecrets.length > 0 && (
              <div className="rounded-xl border border-[#C89B54]/30 sepia:bg-[#FAF5E8] dark:bg-[#11151E] oled:bg-[#090B10] p-2.5 space-y-1.5 max-h-36 overflow-y-auto">
                {fow.strippedSecrets.map((sec, idx) => (
                  <div
                    key={`${sec.secretCode}-${idx}`}
                    className="text-[11px] leading-snug text-[#2A2117] dark:text-[#E5E0D5]"
                  >
                    <span className="font-mono font-semibold text-[#8C5E1A] dark:text-[#60A5FA] mr-1.5">
                      {sec.secretCode}
                    </span>
                    <span className="text-[#6F5F4B] dark:text-[#A1A1AA] mr-1">
                      ({sec.entityCode}):
                    </span>
                    <span>{sec.factSummary}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 2. Ô tìm kiếm từ khóa ngay trong lệnh */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 rounded-xl border sepia:border-[#D5C6A5] sepia:bg-[#F4ECD8]/80 dark:border-[#262C3B] dark:bg-[#0D1017] oled:border-[#2E2E2E] oled:bg-[#050608] px-2.5 h-9 sepia:focus-within:border-[#C89B54] dark:focus-within:border-[#525252]">
              <Search className="w-3.5 h-3.5 text-[#8E7D67] dark:text-[#8E8E8E] shrink-0" />
              <input
                type="text"
                value={promptSearchQuery}
                onChange={(e) => setPromptSearchQuery(e.target.value)}
                placeholder="Tìm từ khóa nhanh trong lệnh..."
                className="flex-1 min-w-0 bg-transparent text-xs text-[#231B12] dark:text-[#F5F5F5] placeholder:text-[#8E7D67] dark:placeholder:text-[#8E8E8E] focus:outline-none"
                aria-label="Tìm từ khóa trong lệnh AI"
              />
              {promptSearchQuery && (
                <button
                  type="button"
                  onClick={() => setPromptSearchQuery('')}
                  className="p-1 rounded-lg text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                  aria-label="Xóa từ khóa tìm kiếm"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {promptSearchStats.query && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 text-[11px]">
                {promptSearchStats.total === 0 ? (
                  <span className="font-medium text-emerald-700 dark:text-emerald-400">
                    Không tìm thấy — an toàn
                  </span>
                ) : (
                  <span className="font-medium text-amber-700 dark:text-amber-300 sepia:text-amber-900">
                    Tìm thấy {promptSearchStats.total} lần:{' '}
                    {promptSearchStats.summaryParts.join(', ')}
                  </span>
                )}
                {promptSearchStats.total > 0 && (
                  <button
                    type="button"
                    onClick={() => setPromptOnlyMatchingLines((v) => !v)}
                    className="px-2 py-0.5 rounded-lg border sepia:border-[#D5C6A5] dark:border-[#2A3140] text-[10.5px] font-medium text-[#5D4E3B] dark:text-[#D4D4D8] sepia:hover:border-[#C89B54] dark:hover:border-[#4A4A4A] cursor-pointer"
                  >
                    {promptOnlyMatchingLines ? 'Chỉ dòng khớp ✓' : 'Đang hiện toàn bộ'}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* 3. Thanh điều khiển Mở tất cả / Thu gọn */}
          <div className="flex items-center justify-between gap-2 px-0.5">
            <span className="text-[11px] font-medium text-[#6F5F4B] dark:text-[#A1A1AA]">
              Nội dung lệnh ({promptLayers.length} khối)
            </span>
            <button
              type="button"
              onClick={toggleAllPromptLayers}
              className="text-[11px] font-semibold text-[#9A6B26] dark:text-[#60A5FA] hover:underline cursor-pointer"
            >
              {allPromptLayersExpanded ? 'Thu gọn tất cả' : 'Mở tất cả'}
            </button>
          </div>

          {/* 4. 4 khối Accordion gập/mở */}
          <div className="space-y-2 pb-1">
            {promptLayers.map((layer) => {
              const matchCount = promptSearchStats.byLayer[layer.key];
              const isSearching = Boolean(promptSearchStats.query);
              const isOpen = isSearching
                ? matchCount > 0 || expandedPromptLayers[layer.key]
                : expandedPromptLayers[layer.key];
              const toggleLayer = () =>
                setExpandedPromptLayers((prev) => ({
                  ...prev,
                  [layer.key]: !prev[layer.key],
                }));

              const matchingLines =
                isSearching && promptOnlyMatchingLines
                  ? layer.content
                      .split('\n')
                      .map((line, idx) => ({ line, lineNo: idx + 1 }))
                      .filter(({ line }) =>
                        line.toLowerCase().includes(promptSearchStats.query.toLowerCase()),
                      )
                  : null;

              return (
                <div
                  key={layer.key}
                  className={`rounded-2xl border overflow-hidden transition-colors ${
                    isSearching && matchCount > 0
                      ? 'border-amber-500/50 sepia:bg-[#FAF5E8] dark:bg-[#11151E] oled:bg-[#080A0E]'
                      : 'sepia:border-[#DFD2B6] sepia:bg-[#F7F1E1] dark:border-[#2F2F2F] dark:bg-[#0E121B] oled:border-[#2A2A2A] oled:bg-[#06070A]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={toggleLayer}
                    className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                    aria-expanded={isOpen}
                  >
                    <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
                      <span className="text-[11.5px] font-semibold text-[#231B12] dark:text-[#F5F5F5]">
                        {layer.label}
                      </span>
                      {typeof layer.tokens === 'number' && (
                        <span className="text-[10.5px] font-mono tabular-nums text-[#6F5F4B] dark:text-[#A1A1AA]">
                          (~{layer.tokens} tok)
                        </span>
                      )}
                      {isSearching && matchCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded-md bg-amber-500/20 text-[10px] font-mono font-semibold text-amber-800 dark:text-amber-300 sepia:text-amber-900">
                          {matchCount} khớp
                        </span>
                      )}
                    </div>
                    {isOpen ? (
                      <ChevronDown className="w-4 h-4 shrink-0 text-[#6F5F4B] dark:text-[#A1A1AA]" />
                    ) : (
                      <ChevronRight className="w-4 h-4 shrink-0 text-[#6F5F4B] dark:text-[#A1A1AA]" />
                    )}
                  </button>

                  {isOpen && (
                    <div className="px-3 pb-3 pt-2 border-t sepia:border-[#E5D9BF]/80 dark:border-[#1E2432] oled:border-[#242424] max-h-72 overflow-y-auto">
                      {!layer.content.trim() ? (
                        <div className="text-[11px] italic text-[#8E7D67] dark:text-[#8E8E8E]">
                          (Trống)
                        </div>
                      ) : matchingLines ? (
                        matchingLines.length > 0 ? (
                          <div className="space-y-1 font-mono text-[11px] leading-relaxed text-[#2A2117] dark:text-[#E5E0D5]">
                            {matchingLines.map((item) => (
                              <div
                                key={item.lineNo}
                                className="flex gap-2 whitespace-pre-wrap break-words"
                              >
                                <span className="text-[#8E7D67] dark:text-[#8E8E8E] select-none shrink-0 tabular-nums">
                                  L{item.lineNo}:
                                </span>
                                <span className="min-w-0">
                                  {renderHighlightedText(item.line, promptSearchStats.query)}
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="text-[11px] italic text-[#8E7D67] dark:text-[#8E8E8E]">
                            Không có dòng khớp trong tầng này.
                          </div>
                        )
                      ) : (
                        <pre className="whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-[#2A2117] dark:text-[#E5E0D5]">
                          {isSearching
                            ? renderHighlightedText(layer.content, promptSearchStats.query)
                            : layer.content}
                        </pre>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
};
