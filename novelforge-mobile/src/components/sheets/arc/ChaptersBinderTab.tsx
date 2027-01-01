import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  BookOpen,
  Edit3,
  FilePlus2,
  FolderInput,
  Lock,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { ArcOutlineRecord, ChapterRecord } from '../../../types/database';
import { includesVietnamese } from '../../../utils/vietnameseSearch';
import { HorizontalChipBar } from '../../ui/MobilePrimitives';

type ChapterStatusFilter = 'all' | 'writing' | 'reviewing' | 'locked' | 'unassigned';

const PAGE_SIZE = 30;

interface ChaptersBinderTabProps {
  arcs: ArcOutlineRecord[];
  chapters: ChapterRecord[];
  activeChapterId: string;
  arcFilterCode: string;
  onArcFilterCodeChange: (arcCode: string) => void;
  onSelectChapter: (chapterId: string) => void;
  onCreateChapter: (arcCode: string, customTitle?: string) => Promise<void>;
  onRenameChapter?: (chapterId: string, newTitle: string) => Promise<void>;
  onDeleteChapter?: (chapterId: string) => Promise<void>;
  onAssignChapterArc?: (chapterId: string, arcCode: string) => Promise<void>;
  onOpenImportHub?: () => void;
  onOpenGlobalFindReplace?: () => void;
}

function cleanChapterTitle(title: string): string {
  return (title || '')
    .trim()
    .replace(/^chương\s*\d+\s*[:.\-—–]?\s*/i, '')
    .trim();
}

export const ChaptersBinderTab: React.FC<ChaptersBinderTabProps> = ({
  arcs,
  chapters,
  activeChapterId,
  arcFilterCode,
  onArcFilterCodeChange,
  onSelectChapter,
  onCreateChapter,
  onRenameChapter,
  onDeleteChapter,
  onAssignChapterArc,
  onOpenImportHub,
  onOpenGlobalFindReplace,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<ChapterStatusFilter>('all');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  // Create chapter form
  const [showNewChapterForm, setShowNewChapterForm] = useState(false);
  const [newChapterTitle, setNewChapterTitle] = useState('');
  const [newChapterArcCode, setNewChapterArcCode] = useState('');

  // Row inline states
  const [editingChapterId, setEditingChapterId] = useState<string | null>(null);
  const [editingChapterTitle, setEditingChapterTitle] = useState('');
  const [assigningChapterId, setAssigningChapterId] = useState<string | null>(null);
  const [assignTargetArcCode, setAssignTargetArcCode] = useState('');
  const [confirmDeleteChapterId, setConfirmDeleteChapterId] = useState<string | null>(null);

  const arcCodeSet = useMemo(() => new Set(arcs.map((a) => a.arc_code)), [arcs]);

  const defaultCreateArcCode = useMemo(() => {
    if (arcFilterCode && arcCodeSet.has(arcFilterCode)) return arcFilterCode;
    return arcs.find((a) => a.status === 'active')?.arc_code ?? arcs[0]?.arc_code ?? '';
  }, [arcFilterCode, arcCodeSet, arcs]);

  // Reset pagination whenever filters/search/sort change
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [searchQuery, statusFilter, arcFilterCode, sortOrder]);

  // Ensure row inline states reset if active chapter list changes across projects
  useEffect(() => {
    setEditingChapterId(null);
    setAssigningChapterId(null);
    setConfirmDeleteChapterId(null);
  }, [arcs.length, chapters.length]);

  const statusCounts = useMemo(() => {
    let writing = 0;
    let reviewing = 0;
    let locked = 0;
    let unassigned = 0;
    for (const ch of chapters) {
      if (ch.status === 'drafting' || ch.status === 'outlining') writing += 1;
      if (ch.status === 'reviewing') reviewing += 1;
      if (ch.status === 'locked') locked += 1;
      if (!arcCodeSet.has(ch.arc_code)) unassigned += 1;
    }
    return { writing, reviewing, locked, unassigned };
  }, [chapters, arcCodeSet]);

  const filteredChapters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const qDigits = q.replace(/^ch\.?\s*/i, '').replace(/^chương\s*/i, '');

    const list = chapters.filter((ch) => {
      if (arcFilterCode && ch.arc_code !== arcFilterCode) return false;
      if (statusFilter === 'writing' && ch.status !== 'drafting' && ch.status !== 'outlining') {
        return false;
      }
      if (statusFilter === 'reviewing' && ch.status !== 'reviewing') return false;
      if (statusFilter === 'locked' && ch.status !== 'locked') return false;
      if (statusFilter === 'unassigned' && arcCodeSet.has(ch.arc_code)) return false;

      if (!q) return true;
      const numStr = String(ch.chapter_num);
      const chLabel = `ch.${numStr}`;
      return (
        numStr.includes(qDigits || q) ||
        includesVietnamese(chLabel, q) ||
        includesVietnamese(ch.title || '', searchQuery) ||
        includesVietnamese(ch.summary_short || '', searchQuery) ||
        includesVietnamese(ch.arc_code || '', searchQuery)
      );
    });

    return list.sort((a, b) =>
      sortOrder === 'desc' ? b.chapter_num - a.chapter_num : a.chapter_num - b.chapter_num,
    );
  }, [chapters, arcFilterCode, statusFilter, arcCodeSet, searchQuery, sortOrder]);

  const visibleChapters = useMemo(
    () => filteredChapters.slice(0, visibleCount),
    [filteredChapters, visibleCount],
  );
  const remainingCount = Math.max(0, filteredChapters.length - visibleChapters.length);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) || statusFilter !== 'all' || Boolean(arcFilterCode);

  const handleOpenNewChapterForm = () => {
    setNewChapterTitle('');
    setNewChapterArcCode(defaultCreateArcCode);
    setShowNewChapterForm((v) => !v);
  };

  const handleSubmitNewChapter = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetCode = newChapterArcCode || defaultCreateArcCode;
    await onCreateChapter(targetCode, newChapterTitle);
    setNewChapterTitle('');
    setShowNewChapterForm(false);
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    onArcFilterCodeChange('');
  };

  const statusChips: Array<{ id: ChapterStatusFilter; label: string; count: number }> = [
    { id: 'all', label: 'Tất cả', count: chapters.length },
    { id: 'writing', label: 'Đang viết', count: statusCounts.writing },
    { id: 'reviewing', label: 'Đang duyệt', count: statusCounts.reviewing },
    { id: 'locked', label: 'Đã khóa', count: statusCounts.locked },
    { id: 'unassigned', label: 'Chưa gắn chặng', count: statusCounts.unassigned },
  ];

  return (
    <div className="space-y-3.5">
      {/* CTA Row */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleOpenNewChapterForm}
          className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 rounded-full sepia:bg-[#C89B54] sepia:text-[#141414] sepia:hover:bg-[#d5a962] dark:bg-[#2563EB] dark:text-white dark:hover:bg-[#1D4ED8] text-xs font-semibold whitespace-nowrap nf-tap cursor-pointer"
        >
          <FilePlus2 className="w-4 h-4 shrink-0" />
          <span>Chương mới</span>
        </button>
        {onOpenImportHub && (
          <button
            type="button"
            onClick={onOpenImportHub}
            className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 rounded-full border sepia:border-[#C89B54]/50 sepia:bg-[#C89B54]/12 sepia:text-[#8C5E1A] dark:border-[#3B82F6]/45 dark:bg-[#3B82F6]/15 dark:text-[#93C5FD] text-xs font-semibold whitespace-nowrap nf-tap cursor-pointer"
          >
            <Upload className="w-4 h-4 shrink-0" />
            <span>Nhập chương</span>
          </button>
        )}
        {onOpenGlobalFindReplace && (
          <button
            type="button"
            onClick={onOpenGlobalFindReplace}
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 rounded-full border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8] sepia:text-[#5D4E3B] dark:border-[#333333] dark:bg-[#212121] dark:text-[#E5E5E5] oled:border-[#2E2E2E] oled:bg-[#171717] text-xs font-semibold whitespace-nowrap shrink-0 nf-tap cursor-pointer"
          >
            <Search className="w-4 h-4 shrink-0" />
            <span>Tìm &amp; Thay</span>
          </button>
        )}
      </div>

      {/* Create New Chapter Inline Form */}
      {showNewChapterForm && (
        <form
          onSubmit={handleSubmitNewChapter}
          className="rounded-2xl border sepia:border-[#C89B54]/50 dark:border-[#3B82F6]/45 sepia:bg-[#FAF5E8] dark:bg-[#1A1A1A] oled:bg-[#141414] p-3.5 space-y-2.5"
        >
          <div className="text-xs font-semibold text-[#231B12] dark:text-[#F5F5F5]">
            Khởi tạo chương mới
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              autoFocus
              type="text"
              value={newChapterTitle}
              onChange={(e) => setNewChapterTitle(e.target.value)}
              placeholder="Tên chương mới (có thể để trống)..."
              aria-label="Tên chương mới"
              className="min-h-[44px] px-3.5 rounded-xl border sepia:border-[#D5C6A5] sepia:bg-[#F4ECD8]/70 dark:border-[#333333] dark:bg-[#141414] oled:bg-black text-xs text-[#231B12] dark:text-[#F5F5F5] focus:outline-none sepia:focus:border-[#C89B54] dark:focus:border-[#3B82F6]"
            />
            <select
              value={newChapterArcCode}
              onChange={(e) => setNewChapterArcCode(e.target.value)}
              aria-label="Chọn chặng cho chương mới"
              className="min-h-[44px] px-3.5 rounded-xl border sepia:border-[#D5C6A5] sepia:bg-[#F4ECD8]/70 dark:border-[#333333] dark:bg-[#141414] oled:bg-black text-xs text-[#231B12] dark:text-[#F5F5F5] focus:outline-none sepia:focus:border-[#C89B54] dark:focus:border-[#3B82F6]"
            >
              <option value="">Chưa gắn chặng</option>
              {arcs.map((a) => (
                <option key={a.id} value={a.arc_code}>
                  {a.arc_code} · {a.title}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNewChapterForm(false)}
              className="min-h-[44px] px-4 rounded-xl text-xs text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/10 nf-tap cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 rounded-xl sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] dark:text-white text-xs font-semibold nf-tap cursor-pointer"
            >
              Tạo chương
            </button>
          </div>
        </form>
      )}

      {/* Search Pill */}
      <div className="flex items-center gap-2 min-h-[44px] px-3.5 rounded-full border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] oled:border-[#2A2A2A] oled:bg-[#121212] focus-within:border-[#C89B54] dark:focus-within:border-[#3B82F6]">
        <Search className="w-4 h-4 text-[#6F5F4B] dark:text-[#A1A1AA] shrink-0" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Tìm số chương, tên chương hoặc tóm tắt..."
          aria-label="Tìm kiếm chương truyện"
          className="flex-1 min-w-0 bg-transparent text-xs text-[#231B12] dark:text-white placeholder:text-[#8E7D67] dark:placeholder:text-[#8E8E93] focus:outline-none"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            aria-label="Xóa từ khóa tìm kiếm chương"
            className="w-7 h-7 rounded-full flex items-center justify-center text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Status Filter Chips */}
      <HorizontalChipBar ariaLabel="Lọc chương theo trạng thái">
        {statusChips.map((chip) => {
          const isActive = statusFilter === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => setStatusFilter(chip.id)}
              className={`inline-flex items-center gap-1 min-h-[38px] px-3.5 rounded-full border text-xs font-semibold whitespace-nowrap shrink-0 nf-tap cursor-pointer transition-colors ${
                isActive
                  ? 'sepia:border-[#C89B54] sepia:bg-[#C89B54]/20 sepia:text-[#8C5E1A] dark:border-[#3B82F6]/60 dark:bg-[#3B82F6]/20 dark:text-[#93C5FD]'
                  : 'sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] sepia:text-[#6F5F4B] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] dark:text-[#A1A1AA] oled:border-[#262626] oled:bg-[#121212]'
              }`}
            >
              <span>{chip.label}</span>
              <span className="font-mono tabular-nums text-[11px] opacity-80">({chip.count})</span>
            </button>
          );
        })}
      </HorizontalChipBar>

      {/* Secondary Controls: Arc Filter + Sort Toggle */}
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
        <select
          value={arcFilterCode}
          onChange={(e) => onArcFilterCodeChange(e.target.value)}
          aria-label="Lọc theo chặng đại cương"
          className="min-h-[44px] min-w-0 w-full px-3 rounded-xl border sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] oled:border-[#262626] oled:bg-[#121212] text-xs text-[#231B12] dark:text-[#F3F3F3] focus:outline-none sepia:focus:border-[#C89B54] dark:focus:border-[#3B82F6]"
        >
          <option value="">Tất cả chặng ({arcs.length})</option>
          {arcs.map((a) => (
            <option key={a.id} value={a.arc_code}>
              {a.arc_code} · {a.title}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'))}
          className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 rounded-xl border sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] oled:border-[#262626] oled:bg-[#121212] text-xs font-semibold text-[#231B12] dark:text-[#F3F3F3] whitespace-nowrap nf-tap cursor-pointer shrink-0"
          aria-label={sortOrder === 'desc' ? 'Đang xếp Mới đến Cũ' : 'Đang xếp Cũ đến Mới'}
        >
          {sortOrder === 'desc' ? (
            <>
              <ArrowDownWideNarrow className="w-4 h-4 sepia:text-[#8C5E1A] dark:text-[#60A5FA]" />
              <span>Mới → Cũ</span>
            </>
          ) : (
            <>
              <ArrowUpNarrowWide className="w-4 h-4 sepia:text-[#8C5E1A] dark:text-[#60A5FA]" />
              <span>Cũ → Mới</span>
            </>
          )}
        </button>
      </div>

      {/* Results meta line */}
      <div className="flex items-center justify-between gap-2 px-1 text-[11px] text-[#6F5F4B] dark:text-[#A1A1AA]">
        <span className="font-mono tabular-nums">
          Hiển thị {visibleChapters.length}/{filteredChapters.length} chương
        </span>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={handleResetFilters}
            className="font-semibold sepia:text-[#8C5E1A] dark:text-[#60A5FA] hover:underline cursor-pointer"
          >
            Xóa bộ lọc
          </button>
        )}
      </div>

      {/* Chapters List */}
      {filteredChapters.length === 0 ? (
        <div className="rounded-2xl border border-dashed sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8]/70 dark:border-[#303030] dark:bg-[#1A1A1A]/60 oled:border-[#2A2A2A] oled:bg-[#121212] p-6 text-center space-y-3">
          <div className="mx-auto w-10 h-10 rounded-full sepia:bg-[#C89B54]/14 sepia:text-[#8C5E1A] dark:bg-[#242424] dark:text-[#A1A1AA] flex items-center justify-center">
            <BookOpen className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <div className="font-display text-sm font-semibold text-[#231B12] dark:text-white">
              {hasActiveFilters ? 'Không có chương khớp bộ lọc' : 'Chưa có chương nào'}
            </div>
            <p className="text-xs text-[#6F5F4B] dark:text-[#A1A1AA]">
              {hasActiveFilters
                ? 'Thử đổi từ khóa tìm kiếm, trạng thái hoặc chọn "Tất cả chặng".'
                : 'Nhấn "Chương mới" để viết ngay hoặc "Nhập chương" để nạp hàng loạt.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={handleResetFilters}
                className="min-h-[44px] px-5 rounded-full border sepia:border-[#C89B54]/60 sepia:text-[#8C5E1A] dark:border-[#3B82F6]/60 dark:text-[#93C5FD] text-xs font-semibold nf-tap cursor-pointer"
              >
                Xóa bộ lọc
              </button>
            ) : (
              <button
                type="button"
                onClick={handleOpenNewChapterForm}
                className="min-h-[44px] px-5 rounded-full sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] dark:text-white text-xs font-semibold nf-tap cursor-pointer"
              >
                + Chương mới
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border sepia:border-[#E2D6BC]/90 sepia:bg-[#FAF5E8]/85 dark:border-[#242424] dark:bg-[#1A1A1A]/75 oled:border-[#262626] oled:bg-[#141414] overflow-hidden divide-y sepia:divide-[#E2D6BC]/60 dark:divide-white/[0.06]">
          {visibleChapters.map((ch) => {
            const isActive = ch.id === activeChapterId;
            const isEditing = editingChapterId === ch.id;
            const isAssigning = assigningChapterId === ch.id;
            const isConfirmDelete = confirmDeleteChapterId === ch.id;
            const isUnassigned = !arcCodeSet.has(ch.arc_code);
            const cleanTitle = cleanChapterTitle(ch.title);

            return (
              <div
                key={ch.id}
                className={`nf-cv-row px-3.5 py-3 transition-colors ${
                  isActive
                    ? 'sepia:bg-[#C89B54]/14 dark:bg-[#2A2A2A]/75 oled:bg-[#1A1A1A]'
                    : 'hover:bg-black/[0.02] dark:hover:bg-white/[0.02]'
                }`}
              >
                {isEditing ? (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (onRenameChapter) {
                        await onRenameChapter(ch.id, editingChapterTitle);
                      }
                      setEditingChapterId(null);
                    }}
                    className="flex items-center gap-2"
                  >
                    <span className="font-mono tabular-nums text-xs font-semibold sepia:text-[#8C5E1A] dark:text-[#60A5FA] shrink-0">
                      Ch.{ch.chapter_num}
                    </span>
                    <input
                      autoFocus
                      type="text"
                      value={editingChapterTitle}
                      onChange={(e) => setEditingChapterTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') setEditingChapterId(null);
                      }}
                      className="flex-1 min-w-0 min-h-[40px] rounded-full border sepia:border-[#C89B54] dark:border-[#3B82F6] bg-transparent px-3 text-xs text-[#231B12] dark:text-[#F5F5F5] focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="min-h-[40px] px-3.5 rounded-full sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] dark:text-white text-xs font-semibold shrink-0 cursor-pointer"
                    >
                      Lưu
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingChapterId(null)}
                      className="min-h-[40px] px-3 rounded-full text-xs text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/10 shrink-0 cursor-pointer"
                    >
                      Hủy
                    </button>
                  </form>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onSelectChapter(ch.id)}
                      className="w-full min-h-[44px] text-left flex items-start justify-between gap-2 nf-tap cursor-pointer"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-mono tabular-nums text-xs font-bold sepia:text-[#8C5E1A] dark:text-[#60A5FA] shrink-0">
                            Ch.{ch.chapter_num}
                          </span>
                          <span className="text-sm font-semibold text-[#231B12] dark:text-[#F5F5F5] truncate">
                            {cleanTitle || 'Chưa đặt tên'}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                          <span
                            className={`px-2 py-0.5 rounded-full border font-mono whitespace-nowrap ${
                              isUnassigned
                                ? 'border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                                : 'sepia:border-[#DFD2B6] sepia:bg-[#F1E8D2]/70 sepia:text-[#6F5F4B] dark:border-[#333333] dark:bg-[#232323] dark:text-[#A1A1AA]'
                            }`}
                          >
                            {isUnassigned ? 'Chưa gắn' : ch.arc_code}
                          </span>
                          {ch.status === 'locked' && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 font-semibold whitespace-nowrap">
                              <Lock className="w-3 h-3" />
                              Đã khóa
                            </span>
                          )}
                          {ch.status === 'reviewing' && (
                            <span className="px-2 py-0.5 rounded-full border border-sky-500/35 bg-sky-500/12 text-sky-700 dark:text-sky-300 font-semibold whitespace-nowrap">
                              Đang duyệt
                            </span>
                          )}
                          {isActive && (
                            <span className="px-2 py-0.5 rounded-full sepia:bg-[#C89B54]/20 sepia:text-[#8C5E1A] dark:bg-[#3B82F6]/20 dark:text-[#93C5FD] font-semibold whitespace-nowrap">
                              Đang mở
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="font-mono tabular-nums text-xs text-[#6F5F4B] dark:text-[#A1A1AA] whitespace-nowrap shrink-0 pt-0.5">
                        {ch.word_count.toLocaleString('vi-VN')} chữ
                      </span>
                    </button>

                    {ch.summary_short && (
                      <p className="mt-1 text-xs text-[#6F5F4B] dark:text-[#A1A1AA] line-clamp-2 leading-relaxed">
                        {ch.summary_short}
                      </p>
                    )}

                    {/* Inline Arc assignment picker */}
                    {isAssigning && onAssignChapterArc && (
                      <div className="mt-2 flex items-center gap-1.5">
                        <select
                          value={assignTargetArcCode}
                          onChange={(e) => setAssignTargetArcCode(e.target.value)}
                          aria-label={`Chọn chặng gắn cho Ch.${ch.chapter_num}`}
                          className="flex-1 min-w-0 min-h-[40px] px-3 rounded-xl border sepia:border-[#C89B54]/60 sepia:bg-[#F4ECD8] dark:border-[#3B82F6]/60 dark:bg-[#141414] oled:bg-black text-xs text-[#231B12] dark:text-white"
                        >
                          <option value="">Chọn chặng đích...</option>
                          {arcs.map((a) => (
                            <option key={a.id} value={a.arc_code}>
                              {a.arc_code} · {a.title}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={!assignTargetArcCode}
                          onClick={async () => {
                            if (!assignTargetArcCode) return;
                            await onAssignChapterArc(ch.id, assignTargetArcCode);
                            setAssigningChapterId(null);
                          }}
                          className="min-h-[40px] px-3.5 rounded-xl sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] dark:text-white text-xs font-semibold disabled:opacity-50 cursor-pointer shrink-0"
                        >
                          Gắn
                        </button>
                        <button
                          type="button"
                          onClick={() => setAssigningChapterId(null)}
                          className="min-h-[40px] px-3 rounded-xl text-xs text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
                        >
                          Hủy
                        </button>
                      </div>
                    )}

                    {/* Row Actions */}
                    {(onRenameChapter || onAssignChapterArc || onDeleteChapter) && !isAssigning && (
                      <div className="mt-2 flex flex-wrap items-center justify-end gap-1.5">
                        {onAssignChapterArc && arcs.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setAssignTargetArcCode(arcCodeSet.has(ch.arc_code) ? ch.arc_code : arcs[0].arc_code);
                              setAssigningChapterId(ch.id);
                              setEditingChapterId(null);
                              setConfirmDeleteChapterId(null);
                            }}
                            className={`inline-flex items-center gap-1 min-h-[34px] px-3 rounded-full border text-[11px] font-medium whitespace-nowrap nf-tap cursor-pointer ${
                              isUnassigned
                                ? 'sepia:border-[#C89B54]/60 sepia:bg-[#C89B54]/14 sepia:text-[#8C5E1A] dark:border-[#3B82F6]/50 dark:bg-[#3B82F6]/15 dark:text-[#93C5FD]'
                                : 'sepia:border-[#DDD0B3] dark:border-[#2E2E2E] text-[#5D4E3B] dark:text-[#A1A1AA]'
                            }`}
                          >
                            <FolderInput className="w-3 h-3 shrink-0" />
                            <span>Gắn chặng</span>
                          </button>
                        )}
                        {onRenameChapter && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingChapterTitle(cleanTitle);
                              setEditingChapterId(ch.id);
                              setAssigningChapterId(null);
                              setConfirmDeleteChapterId(null);
                            }}
                            className="inline-flex items-center gap-1 min-h-[34px] px-3 rounded-full border sepia:border-[#DDD0B3] dark:border-[#2E2E2E] text-[11px] text-[#5D4E3B] dark:text-[#A1A1AA] sepia:hover:border-[#C89B54] dark:hover:border-[#4A4A4A] whitespace-nowrap nf-tap cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3 shrink-0" />
                            <span>Đổi tên</span>
                          </button>
                        )}
                        {onDeleteChapter &&
                          chapters.length > 1 &&
                          (isConfirmDelete ? (
                            <button
                              type="button"
                              onClick={async () => {
                                await onDeleteChapter(ch.id);
                                setConfirmDeleteChapterId(null);
                              }}
                              className="inline-flex items-center gap-1 min-h-[34px] px-3 rounded-full bg-red-600 text-white text-[11px] font-semibold whitespace-nowrap nf-tap cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3 shrink-0" />
                              <span>Xác nhận xóa</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteChapterId(ch.id);
                                setAssigningChapterId(null);
                              }}
                              className="inline-flex items-center gap-1 min-h-[34px] px-3 rounded-full border sepia:border-[#DDD0B3] dark:border-[#2E2E2E] text-[11px] text-[#6F5F4B] dark:text-[#A1A1AA] hover:text-red-500 hover:border-red-500/40 whitespace-nowrap nf-tap cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3 shrink-0" />
                              <span>Xóa</span>
                            </button>
                          ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination Load More */}
      {remainingCount > 0 && (
        <button
          type="button"
          onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
          className="w-full min-h-[44px] rounded-full border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8] sepia:text-[#8C5E1A] dark:border-[#303030] dark:bg-[#1A1A1A] dark:text-[#93C5FD] oled:border-[#2A2A2A] oled:bg-[#141414] text-xs font-semibold nf-tap cursor-pointer"
        >
          Xem thêm {Math.min(PAGE_SIZE, remainingCount)} chương (còn {remainingCount})
        </button>
      )}
    </div>
  );
};
