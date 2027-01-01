import React, { useMemo, useState } from 'react';
import { BookOpen, Clock, Link2, X } from 'lucide-react';
import {
  computeCodexMentions,
  getBidirectionalLinks,
  getCodexProgressions,
} from '../../../engines/codexGraph';
import type {
  ChapterRecord,
  CodexEntry,
  CodexProgressionItem,
} from '../../../types/database';
import { createUuid } from '../../../utils/uuid';

export interface ExpandedCodexExtrasProps {
  entry: CodexEntry;
  allEntries: CodexEntry[];
  chapters: ChapterRecord[];
  currentChapterNum: number;
  onSaveEntry: (next: CodexEntry) => Promise<void>;
  onJumpToEntry: (target: CodexEntry) => void;
  onJumpToChapter?: (chapterId: string) => void;
}

export const ExpandedCodexExtras: React.FC<ExpandedCodexExtrasProps> = ({
  entry,
  allEntries,
  chapters,
  currentChapterNum,
  onSaveEntry,
  onJumpToEntry,
  onJumpToChapter,
}) => {
  const [addingProg, setAddingProg] = useState(false);
  const [progChapter, setProgChapter] = useState(String(currentChapterNum));
  const [progNote, setProgNote] = useState('');

  const links = useMemo(
    () => getBidirectionalLinks(entry, allEntries),
    [entry, allEntries],
  );
  const progressions = useMemo(() => getCodexProgressions(entry), [entry]);
  const mentions = useMemo(
    () => computeCodexMentions(entry, chapters, currentChapterNum),
    [entry, chapters, currentChapterNum],
  );

  const handleSaveProgression = async () => {
    const note = progNote.trim();
    if (!note) return;
    const chNum = Math.max(1, Math.round(Number(progChapter) || currentChapterNum));
    const newItem: CodexProgressionItem = {
      id: createUuid(),
      chapter_num: chNum,
      note,
      field: 'current_state',
      created_at: new Date().toISOString(),
    };
    const nextProgressions = [...progressions, newItem].sort((a, b) =>
      a.chapter_num !== b.chapter_num
        ? a.chapter_num - b.chapter_num
        : a.created_at.localeCompare(b.created_at),
    );
    await onSaveEntry({
      ...entry,
      metadata: {
        ...(entry.metadata ?? {}),
        progressions: nextProgressions,
      },
      updated_at: new Date().toISOString(),
    });
    setProgNote('');
    setAddingProg(false);
  };

  const handleRemoveProgression = async (progId: string) => {
    const nextProgressions = progressions.filter((p) => p.id !== progId);
    await onSaveEntry({
      ...entry,
      metadata: {
        ...(entry.metadata ?? {}),
        progressions: nextProgressions,
      },
      updated_at: new Date().toISOString(),
    });
  };

  return (
    <div className="pt-2 space-y-2.5 text-xs">
      {/* 1. Liên kết 2 chiều */}
      {(links.outgoing.length > 0 || links.incoming.length > 0) && (
        <div className="rounded-xl border sepia:border-[#E2D6BC]/80 sepia:bg-[#F4ECD8]/55 dark:border-[#2A2A2A] dark:bg-[#141414] oled:border-[#262626] oled:bg-[#0D0D0D] p-2.5 space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#5D4E3B] dark:text-[#C4C4C4]">
            <Link2 className="w-3.5 h-3.5 sepia:text-[#8C5E1A] dark:text-[#60A5FA] shrink-0" />
            <span>Liên kết 2 chiều</span>
          </div>
          {links.outgoing.length > 0 && (
            <div className="space-y-1">
              <div className="text-[10px] text-[#6F5F4B] dark:text-[#9E9E9E]">
                Liên kết tới (↗)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {links.outgoing.map(({ entry: target, label }) => (
                  <button
                    key={`out-${target.id}`}
                    type="button"
                    onClick={() => onJumpToEntry(target)}
                    className="inline-flex items-center gap-1 min-h-[30px] px-2.5 rounded-lg border sepia:border-[#C89B54]/40 sepia:bg-[#FAF5E8] sepia:text-[#7A5114] dark:border-[#3B82F6]/40 dark:bg-[#1E2430] dark:text-[#93C5FD] text-[10.5px] font-medium nf-tap cursor-pointer"
                  >
                    <span className="truncate max-w-[140px]">{target.name}</span>
                    {label && <span className="opacity-75 whitespace-nowrap">· {label}</span>}
                  </button>
                ))}
              </div>
            </div>
          )}
          {links.incoming.length > 0 && (
            <div className="space-y-1">
              <div className="text-[10px] text-[#6F5F4B] dark:text-[#9E9E9E]">
                Được liên kết từ (↙)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {links.incoming.map(({ entry: source, label }) => (
                  <button
                    key={`in-${source.id}`}
                    type="button"
                    onClick={() => onJumpToEntry(source)}
                    className="inline-flex items-center gap-1 min-h-[30px] px-2.5 rounded-lg border sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] sepia:text-[#2A2117] dark:border-[#303030] dark:bg-[#1E1E1E] dark:text-[#E5E5E5] text-[10.5px] font-medium nf-tap cursor-pointer"
                  >
                    <span className="truncate max-w-[140px]">{source.name}</span>
                    {label && <span className="opacity-70 whitespace-nowrap">· {label}</span>}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2. Mốc Tiến Trình theo chương */}
      <div className="rounded-xl border sepia:border-[#E2D6BC]/80 sepia:bg-[#F4ECD8]/55 dark:border-[#2A2A2A] dark:bg-[#141414] oled:border-[#262626] oled:bg-[#0D0D0D] p-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#5D4E3B] dark:text-[#C4C4C4]">
            <Clock className="w-3.5 h-3.5 sepia:text-[#8C5E1A] dark:text-[#60A5FA] shrink-0" />
            <span>Tiến trình theo chương ({progressions.length})</span>
          </span>
          <button
            type="button"
            onClick={() => {
              setProgChapter(String(currentChapterNum));
              setAddingProg((v) => !v);
            }}
            className="min-h-[28px] px-2 rounded-lg border sepia:border-[#C89B54]/45 sepia:text-[#8C5E1A] dark:border-[#3B82F6]/45 dark:text-[#60A5FA] text-[10.5px] font-semibold whitespace-nowrap nf-tap cursor-pointer"
          >
            + Thêm mốc
          </button>
        </div>

        {addingProg && (
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <input
              type="number"
              min={1}
              value={progChapter}
              onChange={(e) => setProgChapter(e.target.value)}
              aria-label="Số chương"
              className="w-16 min-h-[34px] rounded-lg border sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] dark:border-[#303030] dark:bg-[#1A1A1A] px-2 text-[11px] font-mono tabular-nums text-center"
            />
            <input
              value={progNote}
              onChange={(e) => setProgNote(e.target.value)}
              placeholder="Trạng thái / sự kiện tại chương này..."
              className="flex-1 min-w-[140px] min-h-[34px] rounded-lg border sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] dark:border-[#303030] dark:bg-[#1A1A1A] px-2.5 text-[11px]"
            />
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => void handleSaveProgression()}
                className="min-h-[34px] px-2.5 rounded-lg sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] dark:text-white text-[11px] font-semibold nf-tap cursor-pointer"
              >
                Lưu
              </button>
              <button
                type="button"
                onClick={() => {
                  setAddingProg(false);
                  setProgNote('');
                }}
                className="min-h-[34px] px-2 rounded-lg text-[11px] text-[#6F5F4B] dark:text-[#A1A1AA] cursor-pointer"
              >
                Hủy
              </button>
            </div>
          </div>
        )}

        {progressions.length > 0 ? (
          <div className="space-y-1.5">
            {progressions.map((prog) => (
              <div
                key={prog.id}
                className="flex items-start gap-2 rounded-lg sepia:bg-[#FAF5E8] dark:bg-[#1B1B1B] oled:bg-[#141414] px-2 py-1.5 border sepia:border-[#EAE0C8] dark:border-[#262626]"
              >
                <span className="shrink-0 font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded sepia:bg-[#C89B54]/16 sepia:text-[#8C5E1A] dark:bg-[#3B82F6]/20 dark:text-[#93C5FD] tabular-nums">
                  Ch.{prog.chapter_num}
                </span>
                <span className="flex-1 min-w-0 text-[11px] text-[#2A2117] dark:text-[#E5E5E5] leading-snug">
                  {prog.note}
                </span>
                <button
                  type="button"
                  onClick={() => void handleRemoveProgression(prog.id)}
                  className="w-5 h-5 rounded inline-flex items-center justify-center text-[#8E7D67] hover:text-red-500 cursor-pointer shrink-0"
                  aria-label={`Xóa mốc Ch.${prog.chapter_num}`}
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        ) : !addingProg ? (
          <p className="text-[10.5px] text-[#6F5F4B] dark:text-[#9E9E9E]">
            Chưa có mốc tiến trình nào.
          </p>
        ) : null}
      </div>

      {/* 3. Xuất hiện trong truyện (Mentions — 0 token) */}
      <div className="rounded-xl border sepia:border-[#E2D6BC]/80 sepia:bg-[#F4ECD8]/55 dark:border-[#2A2A2A] dark:bg-[#141414] oled:border-[#262626] oled:bg-[#0D0D0D] p-2.5 space-y-1.5">
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <BookOpen className="w-3.5 h-3.5 sepia:text-[#8C5E1A] dark:text-[#60A5FA] shrink-0" />
          {mentions.totalChapters === 0 ? (
            <span className="text-[#6F5F4B] dark:text-[#9E9E9E]">
              Chưa xuất hiện trong chương nào
            </span>
          ) : (
            <>
              <span className="text-[#2A2117] dark:text-[#E5E5E5] font-medium">
                Xuất hiện ở {mentions.totalChapters} chương · Gần nhất: Ch.{mentions.lastChapterNum}
              </span>
              {mentions.chaptersSinceLast !== null && mentions.chaptersSinceLast >= 10 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold border border-amber-500/45 bg-amber-500/12 text-amber-800 dark:text-amber-300 whitespace-nowrap">
                  Vắng {mentions.chaptersSinceLast} chương
                </span>
              )}
            </>
          )}
        </div>
        {mentions.chapterList.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {mentions.chapterList.slice(0, 8).map((ch) => (
              <button
                key={ch.chapterId}
                type="button"
                onClick={() => onJumpToChapter?.(ch.chapterId)}
                disabled={!onJumpToChapter}
                title={ch.title || `Chương ${ch.chapterNum}`}
                className="shrink-0 min-h-[28px] px-2.5 rounded-lg border sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] sepia:text-[#5D4E3B] dark:border-[#303030] dark:bg-[#1D1D1D] dark:text-[#D4D4D8] font-mono tabular-nums text-[10.5px] font-medium whitespace-nowrap nf-tap cursor-pointer disabled:opacity-60"
              >
                Ch.{ch.chapterNum}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
