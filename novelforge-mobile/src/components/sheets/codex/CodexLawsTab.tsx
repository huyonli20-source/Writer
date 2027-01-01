import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Loader2, Lock, Plus, Save, Search, Shield, Sparkles, X } from 'lucide-react';
import {
  diffLawCodexImport,
  parse00bMarkdownToLawItems,
  type LawCodexDiffPreview,
  type ParsedLawCodexItem,
} from '../../../engines/ruleDocParser';
import { includesVietnamese } from '../../../utils/vietnameseSearch';
import type { ChapterRecord, CodexEntry } from '../../../types/database';
import type { CodexJumpRequest } from './CodexActiveTab';
import { ExpandedCodexExtras } from './ExpandedCodexExtras';

export interface CodexLawsTabProps {
  currentChapterNum: number;
  codexEntries: CodexEntry[];
  chapters: ChapterRecord[];
  doc00bContent?: string;
  expandedCodexIds: Set<string>;
  jumpRequest?: CodexJumpRequest | null;
  onToggleExpand: (id: string) => void;
  onCreateLawEntry: () => void;
  onEditEntry: (entry: CodexEntry) => void;
  onSaveCodexEntry: (entry: CodexEntry) => Promise<void>;
  onJumpToEntry: (target: CodexEntry) => void;
  onJumpToChapter?: (chapterId: string) => void;
  onImportLawCodexItems?: (
    items: ParsedLawCodexItem[],
    toArchiveCodes: string[],
    sourceName: string,
  ) => Promise<number>;
}

export const CodexLawsTab: React.FC<CodexLawsTabProps> = ({
  currentChapterNum,
  codexEntries,
  chapters,
  doc00bContent,
  expandedCodexIds,
  jumpRequest,
  onToggleExpand,
  onCreateLawEntry,
  onEditEntry,
  onSaveCodexEntry,
  onJumpToEntry,
  onJumpToChapter,
  onImportLawCodexItems,
}) => {
  const [lawSearchQuery, setLawSearchQuery] = useState('');
  const [pendingLawImport, setPendingLawImport] = useState<{
    fileName: string;
    items: ParsedLawCodexItem[];
    diff: LawCodexDiffPreview;
  } | null>(null);
  const [importingLawFile, setImportingLawFile] = useState(false);

  useEffect(() => {
    if (!jumpRequest) return;
    const isLaw = codexEntries.some(
      (e) =>
        e.id === jumpRequest.entryId &&
        e.status !== 'archived' &&
        (e.category === 'mechanic_law' || /^LAW_/i.test(e.code.trim())),
    );
    if (!isLaw) return;
    setLawSearchQuery('');
    const timer = window.setTimeout(() => {
      const el = document.querySelector(`[data-codex-id="${jumpRequest.entryId}"]`);
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 60);
    return () => window.clearTimeout(timer);
  }, [jumpRequest, codexEntries]);

  const lawEntries = useMemo(() => {
    const q = lawSearchQuery.trim();
    return codexEntries.filter((e) => {
      if (e.status === 'archived' || e.category !== 'mechanic_law') return false;
      if (!q) return true;
      return (
        includesVietnamese(e.name, q) ||
        includesVietnamese(e.code, q) ||
        includesVietnamese(e.one_line_index, q) ||
        includesVietnamese(e.public_layer, q) ||
        (e.aliases ?? []).some((a) => includesVietnamese(a, q))
      );
    });
  }, [codexEntries, lawSearchQuery]);

  const handlePrepareLawImportFrom00b = () => {
    if (!doc00bContent?.trim()) return;
    const items = parse00bMarkdownToLawItems(doc00bContent);
    const diff = diffLawCodexImport(items, codexEntries);
    setPendingLawImport({ fileName: '00b. (hiện có trong ứng dụng)', items, diff });
  };

  const handleConfirmLawImport = async () => {
    if (!pendingLawImport || !onImportLawCodexItems || importingLawFile) return;
    setImportingLawFile(true);
    try {
      await onImportLawCodexItems(
        pendingLawImport.items,
        pendingLawImport.diff.toArchiveCodes,
        pendingLawImport.fileName,
      );
      setPendingLawImport(null);
    } finally {
      setImportingLawFile(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border sepia:border-[#C89B54]/30 sepia:bg-[#C89B54]/8 dark:border-[#2E2E2E] dark:bg-[#1A1A1A] oled:border-[#262626] oled:bg-[#141414] p-3.5 space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-xs font-bold sepia:text-[#8C5E1A] dark:text-[#60A5FA] flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5" />
              Thẻ Luật &amp; Thiết Lập ({lawEntries.length})
            </h3>
            <p className="text-[11px] text-[#5D4E3B] dark:text-[#A1A1AA] mt-0.5 leading-relaxed">
              Mỗi luật/thiết lập được gắn mã <code className="font-mono">LAW_*</code> và từ khóa
              kích hoạt. App tự quét từ khóa để chỉ nạp đúng luật liên quan — không nạp cả tệp 00b.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {onImportLawCodexItems && doc00bContent?.trim() && (
            <button
              type="button"
              onClick={handlePrepareLawImportFrom00b}
              className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 rounded-full border border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-500/20 nf-tap cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Đồng bộ từ 00b.</span>
            </button>
          )}
          <button
            type="button"
            onClick={onCreateLawEntry}
            className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 rounded-full sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-white dark:text-black dark:hover:bg-neutral-200 text-xs font-semibold nf-tap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Thêm luật</span>
          </button>
        </div>
      </div>

      {pendingLawImport && (
        <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/8 p-3.5 space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold text-emerald-800 dark:text-emerald-200">
              Xem trước cập nhật luật: {pendingLawImport.fileName}
            </p>
            <button
              type="button"
              onClick={() => setPendingLawImport(null)}
              className="p-1 text-neutral-500 hover:text-neutral-800 dark:hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex flex-wrap gap-2 text-[11px]">
            <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold">
              +{pendingLawImport.diff.toCreate.length} mới
            </span>
            <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 font-semibold">
              ~{pendingLawImport.diff.toUpdate.length} cập nhật
            </span>
            <span className="px-2 py-0.5 rounded-md bg-neutral-500/15 text-neutral-600 dark:text-neutral-300">
              ={pendingLawImport.diff.unchangedCount} giữ nguyên
            </span>
            {pendingLawImport.diff.toArchiveCodes.length > 0 && (
              <span className="px-2 py-0.5 rounded-md bg-rose-500/15 text-rose-700 dark:text-rose-300 font-semibold">
                -{pendingLawImport.diff.toArchiveCodes.length} lưu trữ
              </span>
            )}
          </div>
          <div className="max-h-36 overflow-y-auto space-y-1 text-[11px]">
            {pendingLawImport.diff.toCreate.slice(0, 6).map((it) => (
              <div key={it.code} className="truncate text-emerald-800 dark:text-emerald-200">
                + [{it.code}] {it.name}
              </div>
            ))}
            {pendingLawImport.diff.toUpdate.slice(0, 6).map((u) => (
              <div key={u.existingCode} className="truncate text-amber-800 dark:text-amber-200">
                ~ [{u.existingCode}] {u.incoming.name} ({u.prevLen}→{u.nextLen} ký tự)
              </div>
            ))}
            {pendingLawImport.diff.toArchiveCodes.slice(0, 4).map((code) => (
              <div key={code} className="truncate text-rose-700 dark:text-rose-300">
                - Lưu trữ [{code}] (không còn trong 00b.)
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleConfirmLawImport}
              disabled={importingLawFile}
              className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[40px] rounded-full bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
            >
              {importingLawFile ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>Áp dụng ({pendingLawImport.items.length} thẻ)</span>
            </button>
            <button
              type="button"
              onClick={() => setPendingLawImport(null)}
              className="px-4 min-h-[40px] rounded-full border sepia:border-[#DDD0B3] dark:border-[#2E2E2E] text-xs font-medium cursor-pointer"
            >
              Hủy
            </button>
          </div>
        </div>
      )}

      {/* Search Pill for Laws */}
      <div className="flex items-center gap-2.5 h-11 px-4 rounded-full border sepia:border-[#DDD0B3] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#212121] oled:border-[#262626] oled:bg-[#171717] focus-within:sepia:border-[#C89B54] focus-within:dark:border-[#4A4A4A]">
        <Search className="w-4 h-4 text-[#6F5F4B] dark:text-[#A1A1AA] shrink-0" />
        <input
          type="search"
          value={lawSearchQuery}
          onChange={(e) => setLawSearchQuery(e.target.value)}
          placeholder="Tìm mã LAW_*, tên luật, từ khóa..."
          aria-label="Tìm kiếm thẻ luật"
          className="flex-1 min-w-0 bg-transparent text-xs text-[#231B12] dark:text-white placeholder:text-[#8E7D67] dark:placeholder:text-[#9E9E9E] focus:outline-none"
        />
        {lawSearchQuery && (
          <button
            type="button"
            onClick={() => setLawSearchQuery('')}
            className="p-1 rounded-full text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            aria-label="Xóa tìm kiếm luật"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {lawEntries.length === 0 ? (
        <div className="rounded-2xl border border-dashed sepia:border-[#DDD0B3] dark:border-[#2E2E2E] p-6 text-center text-xs text-[#6F5F4B] dark:text-[#A1A1AA] space-y-1.5">
          <p className="font-medium">Chưa có thẻ luật nào.</p>
          <p className="text-[11px]">
            Bấm “Đồng bộ từ 00b.” để tự tách từng nhánh luật/thiết lập thành thẻ{' '}
            <code className="font-mono">LAW_*</code> có từ khóa kích hoạt.
          </p>
        </div>
      ) : (
        <div className="rounded-2xl border sepia:border-[#E2D6BC]/80 sepia:bg-[#FAF5E8]/80 dark:border-[#242424] dark:bg-[#1A1A1A]/70 oled:border-[#262626] oled:bg-[#141414] overflow-hidden divide-y sepia:divide-[#E2D6BC]/60 dark:divide-white/[0.06]">
          {lawEntries.map((entry) => {
            const isExpanded = expandedCodexIds.has(entry.id);
            return (
              <div key={entry.id} data-codex-id={entry.id} className="nf-cv-row">
                <button
                  type="button"
                  onClick={() => onToggleExpand(entry.id)}
                  className="w-full text-left px-4 py-3 flex items-center justify-between gap-2.5 hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors cursor-pointer"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <span className="font-display text-sm font-semibold text-[#231B12] dark:text-[#F5F5F5] line-clamp-1 min-w-0 flex-1">
                        {entry.name}
                      </span>
                      <span className="text-[10px] font-medium px-2 py-0.5 rounded-full sepia:bg-[#EAE0C8] dark:bg-[#262626] oled:bg-[#212121] text-[#6F5F4B] dark:text-[#A1A1AA] shrink-0 whitespace-nowrap">
                        Quy luật
                      </span>
                    </div>
                    <span className="font-mono text-[10.5px] font-bold px-2 py-0.5 rounded-full sepia:bg-[#C89B54]/15 sepia:text-[#8C5E1A] dark:bg-[#3B82F6]/18 dark:text-[#60A5FA] inline-block max-w-full truncate">
                      {entry.code}
                    </span>
                    {entry.one_line_index && (
                      <p className="text-[11px] text-[#6F5F4B] dark:text-[#A1A1AA] line-clamp-2">
                        {entry.one_line_index}
                      </p>
                    )}
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-neutral-400 shrink-0 transition-transform duration-150 ${
                      isExpanded ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {isExpanded && (
                  <div className="px-4 pb-3.5 pt-2.5 border-t sepia:border-[#E2D6BC]/60 dark:border-[#242424] space-y-2">
                    {entry.public_layer && (
                      <p className="text-xs text-[#5D4E3B] dark:text-[#D4D4D8] whitespace-pre-line">
                        {entry.public_layer}
                      </p>
                    )}
                    {typeof entry.metadata?.private_notes === 'string' &&
                      entry.metadata.private_notes.trim() && (
                        <div className="rounded-xl border sepia:border-[#DDD0B3] sepia:bg-[#F4ECD8]/75 dark:border-[#2E2E2E] dark:bg-[#141414] oled:border-[#262626] oled:bg-black px-3 py-2 text-xs space-y-0.5">
                          <div className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold text-[#6F5F4B] dark:text-[#A1A1AA]">
                            <Lock className="w-3 h-3 shrink-0" />
                            <span>Ghi chú riêng (ẩn với AI)</span>
                          </div>
                          <p className="text-[#4E3F2E] dark:text-[#D4D4D8] whitespace-pre-line leading-relaxed">
                            {entry.metadata.private_notes}
                          </p>
                        </div>
                      )}
                    {(entry.aliases ?? []).length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {(entry.aliases ?? []).slice(0, 8).map((a) => (
                          <span
                            key={a}
                            className="text-[10px] px-2 py-0.5 rounded-full sepia:bg-[#EAE0C8] oled:bg-[#212121] dark:bg-[#2A2A2A] text-[#5D4E3B] dark:text-[#A1A1AA]"
                          >
                            {a}
                          </span>
                        ))}
                        {(entry.aliases ?? []).length > 8 && (
                          <span className="text-[10px] text-neutral-400">
                            +{(entry.aliases ?? []).length - 8}
                          </span>
                        )}
                      </div>
                    )}
                    <ExpandedCodexExtras
                      entry={entry}
                      allEntries={codexEntries}
                      chapters={chapters}
                      currentChapterNum={currentChapterNum}
                      onSaveEntry={onSaveCodexEntry}
                      onJumpToEntry={onJumpToEntry}
                      onJumpToChapter={onJumpToChapter}
                    />
                    <div className="pt-1 flex justify-end">
                      <button
                        type="button"
                        onClick={() => onEditEntry(entry)}
                        className="min-h-[36px] px-4 rounded-full border sepia:border-[#DDD0B3] dark:border-[#2E2E2E] text-xs font-medium text-[#2A2117] dark:text-[#E4E4E7] hover:bg-black/5 dark:hover:bg-white/10 nf-tap cursor-pointer"
                      >
                        Sửa luật
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
