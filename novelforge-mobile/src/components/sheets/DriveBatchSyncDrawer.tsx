import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  CloudDownload,
  FileCode2,
  FileText,
  Loader2,
  RefreshCw,
  Square,
  X,
} from 'lucide-react';
import {
  isDriveBridgeConfigured,
  listDriveFiles,
  readBatchDriveDocs,
  type DriveDocMarkdownResult,
  type DriveDocType,
  type DriveFileItem,
} from '../../engines/driveSyncClient';
import {
  parseChaptersFromFiles,
  type ParsedChapterImportItem,
} from '../../engines/chapterImportParser';
import type { DriveBridgeConfig } from '../../types/database';
import {
  parseHotProfile01Markdown,
  type ParsedCodex01Item,
  type ParsedHotProfile01,
} from '../../engines/codex01Parser';

export type { ParsedCodex01Item, ParsedHotProfile01 };

interface DriveBatchSyncDrawerProps {
  open: boolean;
  driveBridge: DriveBridgeConfig;
  onClose: () => void;
  onCommitBatchDocs: (
    docs: DriveDocMarkdownResult[],
    options?: {
      overwriteArcs?: boolean;
      onProgress?: (done: number, total: number) => void;
    },
  ) => Promise<{
    updatedRules: number;
    updatedArcs: number;
    codexDocs: DriveDocMarkdownResult[];
    chapterDocs?: DriveDocMarkdownResult[];
    snapshotReason: string;
  }>;
  onImportCodex01Items?: (
    items: ParsedCodex01Item[],
    sourceName: string,
    parsedProfile?: ParsedHotProfile01,
  ) => Promise<number>;
  onImportChapters?: (
    items: ParsedChapterImportItem[],
    options: {
      overwriteExisting: boolean;
      defaultArcCode?: string;
      sourceName: string;
      onProgress?: (done: number, total: number) => void;
    },
  ) => Promise<{ created: number; updated: number; skipped: number }>;
}

const FILTER_OPTIONS: Array<{ id: 'all' | DriveDocType; label: string }> = [
  { id: 'all', label: 'Tất cả' },
  { id: 'rule_doc', label: 'Kho luật & Skill' },
  { id: 'arc_outline', label: 'Đại cương' },
  { id: 'chapter', label: 'Chương truyện' },
  { id: 'codex_01', label: '01. Hồ sơ truyện' },
];

function badgeForDoc(file: DriveFileItem): { label: string; className: string } {
  if (file.docType === 'rule_doc') {
    return {
      label: file.suggestedKey ? `LUẬT · ${file.suggestedKey}` : 'KHO LUẬT',
      className: 'sepia:bg-[#C89B54]/15 dark:bg-[#3B82F6]/18 text-[#8C5E1A] dark:text-[#60A5FA] border-[#C89B54]/35',
    };
  }
  if (file.docType === 'arc_outline') {
    return {
      label: file.suggestedKey ? `CHẶNG · ${file.suggestedKey}` : 'TIỂU CHẶNG',
      className: 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/30',
    };
  }
  if (file.docType === 'chapter') {
    return {
      label: file.suggestedKey ? file.suggestedKey.toUpperCase() : 'CHƯƠNG',
      className: 'bg-purple-500/12 text-purple-700 dark:text-purple-300 border-purple-500/30',
    };
  }
  if (file.docType === 'codex_01') {
    return {
      label: '01. HỒ SƠ',
      className: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    };
  }
  return {
    label: 'KHÁC',
    className: 'bg-neutral-500/10 text-neutral-500 dark:text-[#A1A1AA] sepia:border-[#D5C6A5] dark:border-[#2A3040]',
  };
}

export const DriveBatchSyncDrawer: React.FC<DriveBatchSyncDrawerProps> = ({
  open,
  driveBridge,
  onClose,
  onCommitBatchDocs,
  onImportCodex01Items,
  onImportChapters,
}) => {
  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [filter, setFilter] = useState<'all' | DriveDocType>('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [overwriteChapters, setOverwriteChapters] = useState(true);
  const [progressText, setProgressText] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const [codexQueue, setCodexQueue] = useState<
    Array<{ doc: DriveDocMarkdownResult; parsed: ParsedHotProfile01 }>
  >([]);

  const configured = isDriveBridgeConfigured(driveBridge);

  const loadFiles = useCallback(async () => {
    if (!configured) {
      setError('Chưa kết nối Google Drive. Vào Cài đặt → Nơi lưu dữ liệu & Đồng bộ để đăng nhập Google Drive hoặc cấu hình cầu nối.');
      setFiles([]);
      return;
    }
    setLoading(true);
    setError(null);
    setSummary(null);
    try {
      const res = await listDriveFiles(driveBridge);
      setFiles(res.files ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lấy danh sách tệp Drive.');
    } finally {
      setLoading(false);
    }
  }, [configured, driveBridge]);

  useEffect(() => {
    if (!open) return;
    setSelectedIds(new Set());
    setCodexQueue([]);
    setProgressText(null);
    loadFiles();
  }, [open, loadFiles]);

  const filteredFiles = useMemo(() => {
    if (filter === 'all') return files;
    return files.filter((f) => f.docType === filter);
  }, [files, filter]);

  const hasSelectedChapter = useMemo(
    () => files.some((f) => selectedIds.has(f.id) && f.docType === 'chapter'),
    [files, selectedIds],
  );

  if (!open) return null;

  const toggleId = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllVisible = () => {
    const visibleIds = filteredFiles.map((f) => f.id);
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        visibleIds.forEach((id) => next.delete(id));
      } else {
        visibleIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const handleBatchSync = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0 || syncing) return;
    setSyncing(true);
    setError(null);
    setSummary(null);
    setProgressText(`Đang đọc 0/${ids.length} tệp từ Drive...`);
    try {
      const batch = await readBatchDriveDocs(driveBridge, ids, (done, total) => {
        setProgressText(`Đang đọc ${done}/${total} tệp từ Drive...`);
      });
      if (batch.docs.length === 0) {
        setError(batch.errors[0]?.error || 'Không đọc được nội dung tệp nào.');
        return;
      }
      setProgressText(`Đang lưu 0/${batch.docs.length} tài liệu...`);
      const res = await onCommitBatchDocs(batch.docs, {
        onProgress: (done, total) => {
          setProgressText(`Đang lưu ${done}/${total} tài liệu...`);
        },
      });

      let chapterStatsText = '';
      if (res.chapterDocs && res.chapterDocs.length > 0 && onImportChapters) {
        const parsedCh = parseChaptersFromFiles(
          res.chapterDocs.map((d) => ({ name: d.name, content: d.markdown })),
        );
        if (parsedCh.chapters.length > 0) {
          const chRes = await onImportChapters(parsedCh.chapters, {
            overwriteExisting: overwriteChapters,
            sourceName: 'Google Drive',
            onProgress: (done, total) => {
              setProgressText(`Đang lưu chương ${done}/${total}...`);
            },
          });
          chapterStatsText = `Chương (+${chRes.created} mới · ${chRes.updated} ghi đè${chRes.skipped > 0 ? ` · ${chRes.skipped} bỏ qua` : ''})`;
        }
      }

      const parsedCodex = res.codexDocs.map((doc) => ({
        doc,
        parsed: parseHotProfile01Markdown(doc.markdown),
      }));
      setCodexQueue(parsedCodex);
      setSelectedIds(new Set());
      const parts = [
        `Đã chụp sao lưu (${res.snapshotReason})`,
        `${res.updatedRules} tệp Kho luật`,
        `${res.updatedArcs} Đại cương Chặng`,
      ];
      if (chapterStatsText) parts.push(chapterStatsText);
      if (parsedCodex.length > 0) {
        parts.push(`${parsedCodex.length} tệp 01. sẵn sàng tách Hồ sơ truyện`);
      }
      if (batch.errors.length > 0) {
        parts.push(`${batch.errors.length} lỗi đọc tệp`);
      }
      setSummary(parts.join(' · '));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đồng bộ hàng loạt từ Drive thất bại.');
    } finally {
      setSyncing(false);
      setProgressText(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-[2px] pt-[max(0.75rem,env(safe-area-inset-top))] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Đồng bộ hàng loạt từ Google Drive"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-xl max-h-[min(90dvh,100%)] sm:max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-3xl border sepia:border-[#D5C6A5] sepia:bg-[#F7F0DE] dark:border-[#303030] dark:bg-[#11141B] oled:border-[#2A2A2A] oled:bg-[#111111] shadow-2xl overflow-hidden pb-safe animate-nf-sheet-up"
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b sepia:border-[#DFD2B6] dark:border-[#1E222E] oled:border-[#1B1E26] flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 font-display text-base font-semibold text-[#231B12] dark:text-[#FFFFFF]">
              <CloudDownload className="w-4 h-4 sepia:text-[#C89B54] dark:text-[#60A5FA] shrink-0" />
              <span className="truncate">Đồng bộ hàng loạt từ Drive</span>
            </div>
            <p className="text-xs text-[#6F5F4B] dark:text-[#A1A1AA] truncate mt-0.5">
              Tự nhận diện loại tài liệu và chụp bản sao lưu trước khi ghi đè
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              disabled={loading}
              onClick={loadFiles}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border sepia:border-[#D5C6A5] dark:border-[#303030] text-[#5D4E3B] dark:text-[#A6ADB9] nf-tap cursor-pointer"
              aria-label="Làm mới"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] -mr-1 flex items-center justify-center rounded-xl text-[#6F5F4B] hover:text-[#231B12] dark:text-[#A1A1AA] dark:hover:text-[#F3F0E8] nf-tap cursor-pointer"
              aria-label="Đóng ngăn kéo"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="px-4 sm:px-5 pt-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilter(opt.id)}
                className={`min-h-[44px] px-3 rounded-xl border text-xs font-medium nf-tap whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === opt.id
                    ? 'sepia:border-[#C89B54] dark:border-[#3B82F6] sepia:bg-[#C89B54]/18 dark:bg-[#3B82F6]/22 text-[#8C5E1A] dark:text-[#60A5FA]'
                    : 'sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#212121] oled:bg-[#141414] text-[#5D4E3B] dark:text-[#A1A1AA]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          {filteredFiles.length > 0 && (
            <button
              type="button"
              onClick={toggleSelectAllVisible}
              className="min-h-[44px] px-2 text-xs font-semibold text-[#8E5E1E] dark:text-[#60A5FA] hover:underline whitespace-nowrap shrink-0 nf-tap cursor-pointer"
            >
              {filteredFiles.every((f) => selectedIds.has(f.id)) ? 'Bỏ chọn' : 'Chọn tất cả'}
            </button>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 py-4 sm:p-5 space-y-3 text-xs">
          {summary && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-emerald-700 dark:text-emerald-300">
              {summary}
            </div>
          )}
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-red-700 dark:text-red-300"
            >
              {error}
            </div>
          )}

          {/* 01. Codex Extractor Preview */}
          {codexQueue.length > 0 && (
            <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/8 p-3.5 space-y-2.5">
              <div className="font-semibold text-emerald-800 dark:text-emerald-300">
                Trình tách tệp 01. → Hồ sơ truyện
              </div>
              {codexQueue.map(({ doc, parsed }) => {
                const items = parsed.items;
                return (
                <div
                  key={doc.fileId}
                  className="rounded-xl sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#1A1A1A] border border-emerald-500/20 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium truncate">{doc.name}</span>
                    <span className="font-mono text-[10px] text-emerald-600 dark:text-emerald-400 shrink-0">
                      {items.length} hồ sơ
                      {parsed.relationships.length > 0 ? ` · ${parsed.relationships.length} quan hệ` : ''}
                      {parsed.rpgProfile ? ' · Chỉ số RPG' : ''}
                      {parsed.guardrails.length > 0 ? ` · ${parsed.guardrails.length} rào chắn` : ''}
                      {parsed.bridgeExcerpt ? ' · Đoạn nối' : ''}
                    </span>
                  </div>
                  {(items.length > 0 || parsed.guardrails.length > 0 || parsed.bridgeExcerpt || Boolean(parsed.rpgProfile)) && (
                    <>
                      <div className="max-h-28 overflow-y-auto space-y-1 text-[11px] font-mono text-neutral-600 dark:text-[#A6ADB9]">
                        {items.slice(0, 8).map((it) => (
                          <div key={it.code} className="truncate">
                            [{it.code}] {it.name} — {it.current_state}
                          </div>
                        ))}
                      </div>
                      {onImportCodex01Items && (
                        <button
                          type="button"
                          onClick={async () => {
                            const count = await onImportCodex01Items(items, doc.name, parsed);
                            setSummary(`Đã tách & cập nhật ${count} mục từ "${doc.name}" vào Hồ sơ truyện.`);
                            setCodexQueue((q) => q.filter((x) => x.doc.fileId !== doc.fileId));
                          }}
                          className="w-full min-h-[38px] rounded-xl bg-emerald-600 text-white font-semibold text-xs hover:bg-emerald-500 cursor-pointer"
                        >
                          Nạp {items.length} hồ sơ vào Hồ sơ truyện
                        </button>
                      )}
                    </>
                  )}
                </div>
                );
              })}
            </div>
          )}

          {loading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-neutral-500">
              <Loader2 className="w-4 h-4 animate-spin sepia:text-[#C89B54] dark:text-[#60A5FA]" />
              <span>Đang quét danh sách tệp trên Drive...</span>
            </div>
          ) : filteredFiles.length === 0 ? (
            !error && (
              <div className="py-8 text-center text-neutral-500 dark:text-[#A1A1AA]">
                Không có tệp phù hợp.
              </div>
            )
          ) : (
            <div className="space-y-1.5">
              {filteredFiles.map((file) => {
                const checked = selectedIds.has(file.id);
                const badge = badgeForDoc(file);
                return (
                  <button
                    key={file.id}
                    type="button"
                    onClick={() => toggleId(file.id)}
                    className={`w-full min-h-[50px] rounded-xl border px-3 py-2 flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer ${
                      checked
                        ? 'sepia:border-[#C89B54] dark:border-[#3B82F6] bg-[#C89B54]/10'
                        : 'sepia:border-[#DFD2B6] dark:border-[#2E2E2E] sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#212121] sepia:hover:border-[#C89B54]/60 dark:hover:border-[#3B82F6]/60'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {checked ? (
                        <CheckSquare className="w-4 h-4 sepia:text-[#C89B54] dark:text-[#60A5FA] shrink-0" />
                      ) : (
                        <Square className="w-4 h-4 text-neutral-400 shrink-0" />
                      )}
                      {file.isGoogleDoc ? (
                        <FileText className="w-4 h-4 text-sky-500 shrink-0" />
                      ) : (
                        <FileCode2 className="w-4 h-4 sepia:text-[#C89B54] dark:text-[#60A5FA] shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="font-medium text-neutral-900 dark:text-[#F5F5F5] truncate">
                          {file.name}
                        </div>
                        <div className="text-[10px] font-mono text-neutral-500 dark:text-[#A1A1AA]">
                          {new Date(file.updatedAt).toLocaleString('vi-VN')}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`px-1.5 py-0.5 rounded-md border font-mono text-[10px] font-semibold shrink-0 ${badge.className}`}
                    >
                      {badge.label}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer CTA */}
        <div className="px-4 sm:px-5 py-3 border-t sepia:border-[#DFD2B6] dark:border-[#1E222E] space-y-2.5">
          {hasSelectedChapter && (
            <label className="flex items-center gap-2 text-xs text-[#231B12] dark:text-[#E5E5E5] cursor-pointer">
              <input
                type="checkbox"
                checked={overwriteChapters}
                onChange={(e) => setOverwriteChapters(e.target.checked)}
                className="w-4 h-4 accent-[#C89B54] dark:accent-[#3B82F6] shrink-0"
              />
              <span>Ghi đè chương đã có (tự chụp sao lưu trước)</span>
            </label>
          )}
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] font-mono text-neutral-500 dark:text-[#A1A1AA] truncate">
              {progressText || `Đã chọn ${selectedIds.size} tệp`}
            </span>
            <button
              type="button"
              disabled={selectedIds.size === 0 || syncing}
              onClick={handleBatchSync}
              className="min-h-[44px] px-4 rounded-xl sepia:bg-[#C89B54] sepia:text-[#0E1014] dark:bg-[#3B82F6] dark:text-white text-xs font-semibold flex items-center gap-2 sepia:hover:bg-[#d5a962] dark:hover:bg-[#2563EB] disabled:opacity-45 cursor-pointer whitespace-nowrap shrink-0"
            >
              {syncing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CloudDownload className="w-4 h-4" />
              )}
              <span>{syncing ? 'Đang đồng bộ...' : `Đồng bộ ${selectedIds.size} tệp`}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
