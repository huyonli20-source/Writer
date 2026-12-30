import React, { useMemo } from 'react';
import { ArchiveRestore, History } from 'lucide-react';
import type { CodexEntry, CodexHistoryRecord } from '../../../types/database';

const CHANGE_TYPE_LABELS: Record<string, string> = {
  created: 'Tạo mới',
  updated: 'Cập nhật',
  archived: 'Đưa vào lưu trữ',
  restored: 'Khôi phục',
};

export interface CodexArchiveTabProps {
  codexEntries: CodexEntry[];
  codexHistory: CodexHistoryRecord[];
  onSaveCodexEntry: (entry: CodexEntry) => Promise<void>;
}

export const CodexArchiveTab: React.FC<CodexArchiveTabProps> = ({
  codexEntries,
  codexHistory,
  onSaveCodexEntry,
}) => {
  const archivedEntries = useMemo(
    () => codexEntries.filter((e) => e.status === 'archived'),
    [codexEntries],
  );

  return (
    <div className="space-y-5">
      <section className="space-y-2.5">
        <h3 className="font-display text-sm font-semibold text-neutral-900 dark:text-[#F5F5F5]">
          02. Hồ sơ đã lưu trữ ({archivedEntries.length})
        </h3>
        {archivedEntries.length === 0 ? (
          <p className="text-xs text-neutral-500 dark:text-[#A1A1AA]">
            Chưa có hồ sơ nào trong kho Lưu trữ (02.).
          </p>
        ) : (
          archivedEntries.map((entry) => (
            <div
              key={entry.id}
              data-codex-id={entry.id}
              className="rounded-2xl border sepia:border-[#DFD2B6] dark:border-[#2E2E2E] sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#1A1A1A] p-3.5 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="font-mono text-[11px] text-neutral-500">{entry.code}</div>
                <div className="text-sm font-medium text-neutral-900 dark:text-[#F5F5F5] truncate">
                  {entry.name}
                </div>
                <div className="text-xs text-neutral-500 truncate">{entry.one_line_index}</div>
              </div>
              <button
                type="button"
                onClick={() =>
                  onSaveCodexEntry({
                    ...entry,
                    status: 'active',
                    updated_at: new Date().toISOString(),
                  })
                }
                className="inline-flex items-center gap-1 min-h-[38px] px-3 rounded-xl border sepia:border-[#DFD2B6] dark:border-[#333333] text-xs font-medium text-[#9A6B26] dark:text-[#60A5FA] cursor-pointer shrink-0"
              >
                <ArchiveRestore className="w-3.5 h-3.5" />
                <span>Đưa lại vào 01.</span>
              </button>
            </div>
          ))
        )}
      </section>

      <section className="space-y-2.5 pt-3 border-t sepia:border-[#DFD2B6] dark:border-[#2E2E2E]">
        <div className="flex items-center gap-2">
          <History className="w-4 h-4 sepia:text-[#C89B54] dark:text-[#60A5FA]" />
          <h3 className="font-display text-sm font-semibold text-neutral-900 dark:text-[#F5F5F5]">
            Lịch sử biến động Hồ sơ truyện ({codexHistory.length})
          </h3>
        </div>
        <div className="space-y-2">
          {codexHistory.map((h) => (
            <div
              key={h.id}
              className="rounded-2xl border sepia:border-[#DFD2B6] dark:border-[#2E2E2E] sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#1A1A1A] p-3 text-xs space-y-1"
            >
              <div className="flex items-center justify-between text-[11px] text-neutral-500">
                <span className="font-mono font-semibold text-[#9A6B26] dark:text-[#60A5FA]">
                  Ch.{h.chapter_num} · {h.entity_code}
                </span>
                <span>{CHANGE_TYPE_LABELS[h.change_type] ?? h.change_type}</span>
              </div>
              {h.after_snapshot && (
                <div className="text-neutral-700 dark:text-[#D4D4D8]">
                  {String(h.after_snapshot.current_state ?? JSON.stringify(h.after_snapshot))}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
