import React, { useState } from 'react';
import { CloudUpload, Loader2, RotateCcw, Trash2 } from 'lucide-react';
import type { BackupSnapshotRecord } from '../../../types/database';

export interface CodexVaultTabProps {
  backupSnapshots: BackupSnapshotRecord[];
  onCreateManualBackup: () => Promise<void>;
  onRestoreBackup: (snapshot: BackupSnapshotRecord) => Promise<void>;
  onDeleteBackup?: (snapshotId: string) => Promise<void>;
  onClearOldBackups?: () => Promise<void>;
  onPushBackupToDrive?: () => Promise<{ name: string; url?: string }>;
}

export const CodexVaultTab: React.FC<CodexVaultTabProps> = ({
  backupSnapshots,
  onCreateManualBackup,
  onRestoreBackup,
  onDeleteBackup,
  onClearOldBackups,
  onPushBackupToDrive,
}) => {
  const [driveBackupBusy, setDriveBackupBusy] = useState(false);
  const [driveBackupMsg, setDriveBackupMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-neutral-500 dark:text-[#A1A1AA]">
          Tự động chụp bản sao lưu toàn bộ Hồ sơ truyện, Ma trận nhận thức, Chỉ số &amp; Kho đồ và
          Đại cương trước mọi thao tác ghi đè.
        </p>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {onPushBackupToDrive && (
            <button
              type="button"
              disabled={driveBackupBusy}
              onClick={async () => {
                setDriveBackupBusy(true);
                setDriveBackupMsg(null);
                try {
                  const saved = await onPushBackupToDrive();
                  setDriveBackupMsg({
                    ok: true,
                    text: `Đã đẩy bản sao lưu "${saved.name}" lên Google Drive.`,
                  });
                } catch (err) {
                  setDriveBackupMsg({
                    ok: false,
                    text:
                      err instanceof Error
                        ? err.message
                        : 'Đẩy bản sao lưu lên Drive thất bại.',
                  });
                } finally {
                  setDriveBackupBusy(false);
                }
              }}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl border sepia:border-[#C89B54]/45 dark:border-[#3B82F6]/45 sepia:bg-[#C89B54]/12 dark:bg-[#3B82F6]/16 text-[#8C5E1A] dark:text-[#60A5FA] text-xs font-semibold sepia:hover:bg-[#C89B54]/20 dark:hover:bg-[#3B82F6]/24 disabled:opacity-50 nf-tap cursor-pointer"
            >
              {driveBackupBusy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CloudUpload className="w-4 h-4" />
              )}
              <span>Đẩy Drive</span>
            </button>
          )}
          <button
            type="button"
            onClick={onCreateManualBackup}
            className="min-h-[44px] px-3.5 rounded-xl sepia:bg-[#C89B54]/18 dark:bg-[#3B82F6]/22 text-[#8E5E1E] dark:text-[#60A5FA] text-xs font-semibold nf-tap shrink-0 cursor-pointer"
          >
            + Chụp bản lưu
          </button>
          {onClearOldBackups && backupSnapshots.length > 3 && (
            confirmDeleteId === '__clear_old_backups__' ? (
              <button
                type="button"
                onClick={async () => {
                  await onClearOldBackups();
                  setConfirmDeleteId(null);
                }}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl bg-red-600 text-white text-xs font-semibold nf-tap shrink-0 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Xác nhận dọn ({backupSnapshots.length - 3})</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDeleteId('__clear_old_backups__')}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl border sepia:border-[#DFD2B6] dark:border-[#333333] text-xs font-semibold text-neutral-600 dark:text-[#A1A1AA] hover:border-red-500/50 hover:text-red-500 nf-tap shrink-0 cursor-pointer"
                title="Xóa các bản sao lưu cũ, giữ lại 3 bản mới nhất"
              >
                <Trash2 className="w-4 h-4" />
                <span>Dọn cũ (giữ 3)</span>
              </button>
            )
          )}
        </div>
      </div>

      {driveBackupMsg && (
        <div
          className={`rounded-xl border px-3 py-2 text-xs ${
            driveBackupMsg.ok
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-red-500/35 bg-red-500/10 text-red-700 dark:text-red-300'
          }`}
        >
          {driveBackupMsg.text}
        </div>
      )}

      <div className="space-y-2.5">
        {backupSnapshots.map((snap) => (
          <div
            key={snap.id}
            className="rounded-2xl border sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] oled:border-[#2A2A2A] oled:bg-[#141414] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="min-w-0 space-y-1">
              <div className="font-mono text-xs font-semibold text-[#231B12] dark:text-[#F5F5F5] truncate">
                {snap.trigger_reason}
              </div>
              <div className="text-xs text-[#6F5F4B] dark:text-[#A1A1AA] tabular-nums">
                {snap.chapter_num ? `Ch.${snap.chapter_num} · ` : ''}
                {snap.payload_counts?.codex ?? snap.payload.codex_entries.length} hồ sơ ·{' '}
                {snap.payload_counts?.knowledge ?? snap.payload.knowledge_matrix.length} bí mật ·{' '}
                {snap.payload_counts?.rpg ?? snap.payload.rpg_state.length} bảng chỉ số
              </div>
              <div className="text-[11px] text-[#6F5F4B] dark:text-[#9E9E9E]">
                {new Date(snap.created_at).toLocaleString('vi-VN')}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => onRestoreBackup(snap)}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl border sepia:border-[#D5C6A5] dark:border-[#333333] text-xs font-semibold text-[#8E5E1E] dark:text-[#60A5FA] sepia:hover:border-[#C89B54] dark:hover:border-[#4A4A4A] nf-tap cursor-pointer shrink-0"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Khôi phục</span>
              </button>
              {onDeleteBackup &&
                (confirmDeleteId === snap.id ? (
                  <button
                    type="button"
                    onClick={async () => {
                      await onDeleteBackup(snap.id);
                      setConfirmDeleteId(null);
                    }}
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl bg-red-600 text-white text-xs font-semibold nf-tap cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Xác nhận xóa</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(snap.id)}
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl border sepia:border-[#DFD2B6] dark:border-[#333333] text-xs font-semibold text-neutral-500 dark:text-[#A1A1AA] hover:border-red-500/50 hover:text-red-500 nf-tap cursor-pointer shrink-0"
                    aria-label={`Xóa bản sao lưu ${snap.trigger_reason}`}
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Xóa</span>
                  </button>
                ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
