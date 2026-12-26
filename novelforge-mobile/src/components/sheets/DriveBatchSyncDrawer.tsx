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
import type { DriveBridgeConfig } from '../../types/database';

export interface ParsedCodex01Item {
  code: string;
  name: string;
  current_state: string;
}

interface DriveBatchSyncDrawerProps {
  open: boolean;
  driveBridge: DriveBridgeConfig;
  onClose: () => void;
  onCommitBatchDocs: (docs: DriveDocMarkdownResult[]) => Promise<{
    updatedRules: number;
    updatedArcs: number;
    codexDocs: DriveDocMarkdownResult[];
    snapshotReason: string;
  }>;
  onImportCodex01Items?: (items: ParsedCodex01Item[], sourceName: string) => Promise<number>;
}

const FILTER_OPTIONS: Array<{ id: 'all' | DriveDocType; label: string }> = [
  { id: 'all', label: 'Tất cả' },
  { id: 'rule_doc', label: 'Kho luật 00a–00d / Tông' },
  { id: 'arc_outline', label: 'Đại cương 03./05.x' },
  { id: 'codex_01', label: '01. Hồ sơ truyện' },
];

function badgeForDoc(file: DriveFileItem): { label: string; className: string } {
  if (file.docType === 'rule_doc') {
    return {
      label: file.suggestedKey ? `LUẬT · ${file.suggestedKey}` : 'KHO LUẬT',
      className: 'bg-[#C89B54]/15 text-[#8C5E1A] dark:text-[#E2B467] border-[#C89B54]/35',
    };
  }
  if (file.docType === 'arc_outline') {
    return {
      label: file.suggestedKey ? `CHẶNG · ${file.suggestedKey}` : 'TIỂU CHẶNG',
      className: 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/30',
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
    className: 'bg-neutral-500/10 text-neutral-500 dark:text-[#8E95A2] border-neutral-300 dark:border-[#2A3040]',
  };
}

/**
 * Lightweight parser extracting `CODE | Name | State` rows or `- CODE: State` bullets from 01. Markdown.
 */
function parseCodex01Markdown(markdown: string): ParsedCodex01Item[] {
  const results: ParsedCodex01Item[] = [];
  const seen = new Set<string>();

  for (const rawLine of markdown.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || /^\|?\s*:?-{2,}/.test(line)) continue;

    if (line.startsWith('|') && line.includes('|')) {
      const cells = line
        .replace(/^\|/, '')
        .replace(/\|$/, '')
        .split('|')
        .map((c) => c.trim());
      if (cells.length >= 2 && /^(CHAR|LOC|ITEM|LAW|FAC|F-\d|W\d)/i.test(cells[0])) {
        const code = cells[0].toUpperCase();
        if (!seen.has(code)) {
          seen.add(code);
          results.push({
            code,
            name: cells[1] || code,
            current_state: cells.slice(2).join(' · ') || cells[1] || '',
          });
        }
      }
      continue;
    }

    const bullet = line.match(/^[-*•]\s*(?:\*\*)?((?:CHAR|LOC|ITEM|LAW|FAC)_[A-Z0-9_]+|F-\d+|W\d+)(?:\*\*)?\s*(?:[—–:-]|·)\s*(.+)$/i);
    if (bullet) {
      const code = bullet[1].toUpperCase();
      if (!seen.has(code)) {
        seen.add(code);
        const rest = bullet[2].trim();
        const splitIdx = rest.search(/\s*[—–:]\s*/);
        results.push({
          code,
          name: splitIdx > 0 ? rest.slice(0, splitIdx).trim() : code,
          current_state: splitIdx > 0 ? rest.slice(splitIdx + 1).replace(/^[—–:\s]+/, '').trim() : rest,
        });
      }
    }
  }

  return results;
}

export const DriveBatchSyncDrawer: React.FC<DriveBatchSyncDrawerProps> = ({
  open,
  driveBridge,
  onClose,
  onCommitBatchDocs,
  onImportCodex01Items,
}) => {
  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [filter, setFilter] = useState<'all' | DriveDocType>('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const [codexQueue, setCodexQueue] = useState<
    Array<{ doc: DriveDocMarkdownResult; items: ParsedCodex01Item[] }>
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
    loadFiles();
  }, [open, loadFiles]);

  const filteredFiles = useMemo(() => {
    if (filter === 'all') return files;
    return files.filter((f) => f.docType === filter);
  }, [files, filter]);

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
        visibleIds.slice(0, 20).forEach((id) => next.add(id));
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
    try {
      const batch = await readBatchDriveDocs(driveBridge, ids);
      if (batch.docs.length === 0) {
        setError(batch.errors[0]?.error || 'Không đọc được nội dung tệp nào.');
        return;
      }
      const res = await onCommitBatchDocs(batch.docs);
      const parsedCodex = res.codexDocs.map((doc) => ({
        doc,
        items: parseCodex01Markdown(doc.markdown),
      }));
      setCodexQueue(parsedCodex);
      setSelectedIds(new Set());
      const parts = [
        `Đã chụp sao lưu (${res.snapshotReason})`,
        `${res.updatedRules} tệp Kho luật`,
        `${res.updatedArcs} Đại cương Chặng`,
      ];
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
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs pt-[max(0.75rem,env(safe-area-inset-top))] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Đồng bộ hàng loạt từ Google Drive"
    >
      <div className="w-full sm:max-w-xl max-h-[min(88dvh,100%)] sm:max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-3xl border border-neutral-200 dark:border-[#262C3A] bg-[#F8F7F4] dark:bg-[#11141B] shadow-2xl overflow-hidden pb-safe">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-neutral-200 dark:border-[#1E222E] flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 font-display text-sm font-semibold text-neutral-950 dark:text-[#F7F4EC]">
              <CloudDownload className="w-4 h-4 text-[#C89B54]" />
              <span>Đồng bộ hàng loạt từ Drive</span>
            </div>
            <p className="text-[11px] text-neutral-500 dark:text-[#8E95A2] truncate">
              Tự nhận diện loại tài liệu và chụp bản sao lưu trước khi ghi đè
            </p>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={loading}
              onClick={loadFiles}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-neutral-200 dark:border-[#262C3A] text-neutral-600 dark:text-[#A6ADB9] cursor-pointer"
              aria-label="Làm mới"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-neutral-500 hover:text-neutral-900 dark:hover:text-[#F3F0E8] cursor-pointer"
              aria-label="Đóng ngăn kéo"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="px-5 pt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilter(opt.id)}
                className={`min-h-[32px] px-2.5 rounded-lg border text-[11px] font-medium cursor-pointer ${
                  filter === opt.id
                    ? 'border-[#C89B54] bg-[#C89B54]/15 text-[#8C5E1A] dark:text-[#E2B467]'
                    : 'border-neutral-200 dark:border-[#232836] text-neutral-500 dark:text-[#8E95A2]'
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
              className="text-[11px] font-medium text-[#9A6B26] dark:text-[#E2B467] hover:underline cursor-pointer"
            >
              {filteredFiles.every((f) => selectedIds.has(f.id)) ? 'Bỏ chọn' : 'Chọn tất cả'}
            </button>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3 text-xs">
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
              {codexQueue.map(({ doc, items }) => (
                <div
                  key={doc.fileId}
                  className="rounded-xl bg-white dark:bg-[#121620] border border-emerald-500/20 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium truncate">{doc.name}</span>
                    <span className="font-mono text-[10px] text-emerald-600 dark:text-emerald-400 shrink-0">
                      {items.length} mục
                    </span>
                  </div>
                  {items.length > 0 && (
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
                            const count = await onImportCodex01Items(items, doc.name);
                            setSummary(`Đã tách & cập nhật ${count} mục từ "${doc.name}" vào Hồ sơ truyện.`);
                            setCodexQueue((q) => q.filter((x) => x.doc.fileId !== doc.fileId));
                          }}
                          className="w-full min-h-[38px] rounded-xl bg-emerald-600 text-white font-semibold text-xs hover:bg-emerald-500 cursor-pointer"
                        >
                          Nạp {items.length} mục vào Hồ sơ truyện
                        </button>
                      )}
                    </>
                  )}
                </div>
              ))}
            </div>
          )}

          {loading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-neutral-500">
              <Loader2 className="w-4 h-4 animate-spin text-[#C89B54]" />
              <span>Đang quét danh sách tệp trên Drive...</span>
            </div>
          ) : filteredFiles.length === 0 ? (
            !error && (
              <div className="py-8 text-center text-neutral-500 dark:text-[#8E95A2]">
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
                        ? 'border-[#C89B54] bg-[#C89B54]/10'
                        : 'border-neutral-200 dark:border-[#232836] bg-white dark:bg-[#141720] hover:border-[#C89B54]/60'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {checked ? (
                        <CheckSquare className="w-4 h-4 text-[#C89B54] shrink-0" />
                      ) : (
                        <Square className="w-4 h-4 text-neutral-400 shrink-0" />
                      )}
                      {file.isGoogleDoc ? (
                        <FileText className="w-4 h-4 text-sky-500 shrink-0" />
                      ) : (
                        <FileCode2 className="w-4 h-4 text-[#C89B54] shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="font-medium text-neutral-900 dark:text-[#F3F0E8] truncate">
                          {file.name}
                        </div>
                        <div className="text-[10px] font-mono text-neutral-500 dark:text-[#8E95A2]">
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
        <div className="px-5 py-3.5 border-t border-neutral-200 dark:border-[#1E222E] flex items-center justify-between gap-3">
          <span className="text-[11px] font-mono text-neutral-500 dark:text-[#8E95A2]">
            Đã chọn {selectedIds.size}/20 tệp
          </span>
          <button
            type="button"
            disabled={selectedIds.size === 0 || syncing}
            onClick={handleBatchSync}
            className="min-h-[42px] px-4 rounded-xl bg-[#C89B54] text-[#0E1014] text-xs font-semibold flex items-center gap-2 hover:bg-[#d5a962] disabled:opacity-45 cursor-pointer"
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
  );
};
