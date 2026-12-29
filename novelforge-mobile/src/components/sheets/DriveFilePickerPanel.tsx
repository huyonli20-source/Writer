import React, { useCallback, useEffect, useState } from 'react';
import {
  CloudDownload,
  FileCode2,
  FileText,
  Loader2,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import {
  isDriveBridgeConfigured,
  listDriveFiles,
  readDriveDocMarkdown,
  type DriveFileItem,
} from '../../engines/driveSyncClient';
import type { DriveBridgeConfig } from '../../types/database';

interface DriveFilePickerPanelProps {
  open: boolean;
  driveBridge: DriveBridgeConfig;
  title: string;
  confirmHint: string;
  onSelectMarkdown: (file: { fileId: string; name: string; markdown: string }) => Promise<void>;
  onClose: () => void;
}

function formatUpdatedAt(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const DriveFilePickerPanel: React.FC<DriveFilePickerPanelProps> = ({
  open,
  driveBridge,
  title,
  confirmHint,
  onSelectMarkdown,
  onClose,
}) => {
  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingList, setLoadingList] = useState(false);
  const [loadingFileId, setLoadingFileId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const configured = isDriveBridgeConfigured(driveBridge);

  const fetchFiles = useCallback(
    async (queryText?: string) => {
      if (!configured) {
        setFiles([]);
        setError('Chưa kết nối Google Drive. Vào Cài đặt → Nơi lưu dữ liệu & Đồng bộ để đăng nhập Google Drive hoặc cấu hình cầu nối.');
        return;
      }
      setLoadingList(true);
      setError(null);
      try {
        const res = await listDriveFiles(driveBridge, queryText);
        setFiles(res.files ?? []);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Không thể tải danh sách tệp từ Drive.');
      } finally {
        setLoadingList(false);
      }
    },
    [configured, driveBridge],
  );

  useEffect(() => {
    if (!open) return;
    fetchFiles();
  }, [open, fetchFiles]);

  if (!open) return null;

  const handlePickFile = async (file: DriveFileItem) => {
    if (loadingFileId) return;
    setLoadingFileId(file.id);
    setError(null);
    try {
      const doc = await readDriveDocMarkdown(driveBridge, file.id);
      await onSelectMarkdown({
        fileId: doc.fileId,
        name: doc.name,
        markdown: doc.markdown,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đọc nội dung tệp từ Drive.');
    } finally {
      setLoadingFileId(null);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchFiles(searchQuery);
  };

  return (
    <div className="rounded-2xl border sepia:border-[#C89B54]/45 dark:border-[#3B82F6]/45 sepia:bg-[#FAF5E8] dark:bg-[#131722] oled:bg-[#141414] p-4 space-y-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-semibold text-[#231B12] dark:text-[#F5F5F5] min-w-0">
          <CloudDownload className="w-4 h-4 sepia:text-[#C89B54] dark:text-[#60A5FA] shrink-0" />
          <span className="truncate">{title}</span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={loadingList}
            onClick={() => fetchFiles(searchQuery)}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border sepia:border-[#D5C6A5] dark:border-[#333333] text-[#5D4E3B] dark:text-[#A6ADB9] sepia:hover:border-[#C89B54] dark:hover:border-[#4A4A4A] disabled:opacity-50 nf-tap cursor-pointer"
            title="Làm mới danh sách Drive"
            aria-label="Làm mới danh sách Drive"
          >
            <RefreshCw className={`w-4 h-4 ${loadingList ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] -mr-1 flex items-center justify-center rounded-xl text-[#6F5F4B] hover:text-[#231B12] dark:text-[#A1A1AA] dark:hover:text-[#F3F0E8] nf-tap cursor-pointer"
            aria-label="Đóng bảng chọn Drive"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      <p className="text-xs text-[#6F5F4B] dark:text-[#A1A1AA]">{confirmHint}</p>

      {configured && (
        <form onSubmit={handleSearchSubmit} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#6F5F4B] dark:text-[#A1A1AA] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm theo tên tệp (.md / Google Docs)..."
              className="w-full min-h-[44px] rounded-xl border sepia:border-[#D5C6A5] sepia:bg-[#F4ECD8] dark:border-[#303030] dark:bg-[#0D1017] oled:bg-black pl-9 pr-3 text-xs text-[#231B12] dark:text-[#F5F5F5]"
            />
          </div>
          <button
            type="submit"
            disabled={loadingList}
            className="min-h-[44px] px-4 rounded-xl border sepia:border-[#D5C6A5] sepia:bg-[#F4ECD8] dark:border-[#333333] dark:bg-[#171B26] font-semibold text-[#231B12] dark:text-[#D4D4D8] sepia:hover:border-[#C89B54] dark:hover:border-[#4A4A4A] nf-tap cursor-pointer"
          >
            Tìm
          </button>
        </form>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {loadingList ? (
        <div className="py-5 flex items-center justify-center gap-2 text-[#6F5F4B] dark:text-[#A1A1AA]">
          <Loader2 className="w-4 h-4 animate-spin sepia:text-[#C89B54] dark:text-[#60A5FA]" />
          <span>Đang lấy danh sách tệp từ Google Drive...</span>
        </div>
      ) : files.length === 0 ? (
        !error && (
          <div className="py-4 text-center text-xs text-[#6F5F4B] dark:text-[#A1A1AA]">
            Không tìm thấy tài liệu Google Docs hoặc tệp văn bản nào phù hợp.
          </div>
        )
      ) : (
        <div className="max-h-60 overflow-y-auto space-y-2 pr-0.5">
          {files.map((file) => {
            const isBusy = loadingFileId === file.id;
            return (
              <button
                key={file.id}
                type="button"
                disabled={Boolean(loadingFileId)}
                onClick={() => handlePickFile(file)}
                className="w-full min-h-[48px] rounded-xl border sepia:border-[#DFD2B6] sepia:bg-[#F4ECD8] dark:border-[#242A38] dark:bg-[#171717] oled:bg-black sepia:hover:border-[#C89B54] dark:hover:border-[#4A4A4A] px-3.5 py-2.5 flex items-center justify-between gap-2 text-left nf-tap disabled:opacity-60 cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {file.isGoogleDoc ? (
                    <FileText className="w-4 h-4 text-sky-500 shrink-0" />
                  ) : (
                    <FileCode2 className="w-4 h-4 sepia:text-[#C89B54] dark:text-[#60A5FA] shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="font-semibold text-[#231B12] dark:text-[#F5F5F5] truncate">
                      {file.name}
                    </div>
                    <div className="text-[11px] font-mono text-[#6F5F4B] dark:text-[#A1A1AA]">
                      {file.isGoogleDoc ? 'Tài liệu Google Docs' : 'Tệp văn bản (.md/.txt)'} ·{' '}
                      {formatUpdatedAt(file.updatedAt)}
                    </div>
                  </div>
                </div>
                {isBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin sepia:text-[#C89B54] dark:text-[#60A5FA] shrink-0" />
                ) : (
                  <span className="text-xs font-semibold text-[#8E5E1E] dark:text-[#60A5FA] shrink-0">
                    Kéo về
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
