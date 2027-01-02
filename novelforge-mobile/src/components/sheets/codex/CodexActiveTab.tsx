import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, EyeOff, Lock, Plus, Search, Shield, Users, X } from 'lucide-react';
import type { ParsedRelationshipRow } from '../../../engines/codex01Parser';
import { getCodexScanConfig } from '../../../engines/codexScanner';
import type {
  ChapterRecord,
  CodexCategory,
  CodexEntry,
  KnowledgeMatrixEntry,
} from '../../../types/database';
import { includesVietnamese } from '../../../utils/vietnameseSearch';
import { createUuid } from '../../../utils/uuid';
import { HorizontalChipBar } from '../../ui/MobilePrimitives';
import { ExpandedCodexExtras } from './ExpandedCodexExtras';

const STORY_CATEGORIES: Array<{ value: CodexCategory; label: string }> = [
  { value: 'character', label: 'Nhân vật' },
  { value: 'location', label: 'Địa điểm' },
  { value: 'item', label: 'Vật phẩm' },
  { value: 'foreshadowing', label: 'Phục bút' },
  { value: 'faction', label: 'Thế lực' },
];

const CATEGORY_LABELS: Record<CodexCategory, string> = {
  character: 'Nhân vật',
  location: 'Địa điểm',
  item: 'Vật phẩm',
  mechanic_law: 'Quy luật',
  foreshadowing: 'Phục bút',
  faction: 'Thế lực',
  relationship: 'Quan hệ',
};

type ActiveCategoryFilter =
  | 'all'
  | 'character'
  | 'location'
  | 'item'
  | 'foreshadowing'
  | 'faction'
  | '__relationships'
  | '__knowledge';

export interface CodexJumpRequest {
  entryId: string;
  nonce: number;
}

export interface CodexActiveTabProps {
  projectId: string;
  currentChapterNum: number;
  codexEntries: CodexEntry[];
  knowledgeMatrix: KnowledgeMatrixEntry[];
  chapters: ChapterRecord[];
  expandedCodexIds: Set<string>;
  jumpRequest?: CodexJumpRequest | null;
  onToggleExpand: (id: string) => void;
  onCreateEntry: () => void;
  onEditEntry: (entry: CodexEntry) => void;
  onSaveCodexEntry: (entry: CodexEntry) => Promise<void>;
  onDeleteCodexEntry?: (entryId: string) => Promise<void>;
  onSaveKnowledgeEntry: (entry: KnowledgeMatrixEntry) => Promise<void>;
  onDeleteKnowledgeEntry?: (entryId: string) => Promise<void>;
  onJumpToEntry: (target: CodexEntry) => void;
  onJumpToChapter?: (chapterId: string) => void;
}

export const CodexActiveTab: React.FC<CodexActiveTabProps> = ({
  projectId,
  currentChapterNum,
  codexEntries,
  knowledgeMatrix,
  chapters,
  expandedCodexIds,
  jumpRequest,
  onToggleExpand,
  onCreateEntry,
  onEditEntry,
  onSaveCodexEntry,
  onDeleteCodexEntry,
  onSaveKnowledgeEntry,
  onDeleteKnowledgeEntry,
  onJumpToEntry,
  onJumpToChapter,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<ActiveCategoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showAddKnowledge, setShowAddKnowledge] = useState(false);
  const [editingKmId, setEditingKmId] = useState<string | null>(null);
  const [newSecretCode, setNewSecretCode] = useState('');
  const [newFactSummary, setNewFactSummary] = useState('');
  const [newUnknownTo, setNewUnknownTo] = useState('');

  useEffect(() => {
    if (!jumpRequest) return;
    const isInActive = codexEntries.some(
      (e) =>
        e.id === jumpRequest.entryId &&
        e.status !== 'archived' &&
        e.category !== 'mechanic_law' &&
        !/^LAW_/i.test(e.code.trim()),
    );
    if (!isInActive) return;

    const target = codexEntries.find((e) => e.id === jumpRequest.entryId);
    if (target && (target.category === 'relationship' || target.code.trim().toUpperCase() === 'REL_MATRIX')) {
      setCategoryFilter('__relationships');
    } else {
      setCategoryFilter('all');
    }
    setSearchQuery('');

    const timer = window.setTimeout(() => {
      const el = document.querySelector(`[data-codex-id="${jumpRequest.entryId}"]`);
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 60);
    return () => window.clearTimeout(timer);
  }, [jumpRequest, codexEntries]);

  const relationshipEntry = useMemo(
    () =>
      codexEntries.find(
        (e) => e.status !== 'archived' && (e.code === 'REL_MATRIX' || e.category === 'relationship'),
      ) ?? null,
    [codexEntries],
  );

  const relationshipRows = useMemo<ParsedRelationshipRow[]>(() => {
    if (!relationshipEntry) return [];
    const metaRows = relationshipEntry.metadata?.relationships;
    if (Array.isArray(metaRows)) {
      return metaRows.filter(
        (r): r is ParsedRelationshipRow =>
          Boolean(r && typeof r === 'object' && typeof (r as ParsedRelationshipRow).pair === 'string'),
      );
    }
    return relationshipEntry.public_layer
      .split(/\r?\n/)
      .map((l) => l.replace(/^[-*•]\s*/, '').trim())
      .filter(Boolean)
      .map((line) => {
        const m = line.match(/^([^[:]+?)(?:\s*\[([^\]]+)\])?\s*(?::\s*(.*))?$/);
        return {
          pair: m?.[1]?.trim() || line,
          level: m?.[2]?.trim() || '',
          boundary: m?.[3]?.trim() || '',
        };
      });
  }, [relationshipEntry]);

  const storyEntityEntries = useMemo(
    () =>
      codexEntries.filter(
        (e) =>
          e.status !== 'archived' &&
          e.category !== 'mechanic_law' &&
          !/^LAW_/i.test(e.code.trim()) &&
          e.category !== 'relationship' &&
          e.code.trim().toUpperCase() !== 'REL_MATRIX',
      ),
    [codexEntries],
  );

  const activeEntries = useMemo(() => {
    if (categoryFilter === '__relationships' || categoryFilter === '__knowledge') return [];
    const q = searchQuery.trim();
    return storyEntityEntries.filter((e) => {
      if (categoryFilter !== 'all' && e.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        includesVietnamese(e.name, q) ||
        includesVietnamese(e.code, q) ||
        includesVietnamese(e.one_line_index, q) ||
        e.aliases.some((a) => includesVietnamese(a, q))
      );
    });
  }, [storyEntityEntries, categoryFilter, searchQuery]);

  const filteredKnowledgeMatrix = useMemo(() => {
    const q = searchQuery.trim();
    if (!q) return knowledgeMatrix;
    return knowledgeMatrix.filter(
      (km) =>
        includesVietnamese(km.secret_code, q) ||
        includesVietnamese(km.fact_summary, q) ||
        km.unknown_to.some((u) => includesVietnamese(u, q)),
    );
  }, [knowledgeMatrix, searchQuery]);

  const handleOpenEditKnowledge = (km: KnowledgeMatrixEntry) => {
    setEditingKmId(km.id);
    setNewSecretCode(km.secret_code);
    setNewFactSummary(km.fact_summary);
    setNewUnknownTo(km.unknown_to.join(', '));
    setShowAddKnowledge(true);
  };

  const handleAddKnowledge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSecretCode.trim() || !newFactSummary.trim()) return;
    const existing = editingKmId ? knowledgeMatrix.find((k) => k.id === editingKmId) : null;
    await onSaveKnowledgeEntry({
      id: existing?.id ?? createUuid(),
      project_id: projectId,
      secret_code: newSecretCode.trim(),
      fact_summary: newFactSummary.trim(),
      known_by: existing?.known_by ?? [],
      unknown_to: newUnknownTo
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean),
      hard_guardrail: existing?.hard_guardrail ?? true,
      updated_at: new Date().toISOString(),
    });
    setEditingKmId(null);
    setNewSecretCode('');
    setNewFactSummary('');
    setNewUnknownTo('');
    setShowAddKnowledge(false);
  };

  return (
    <div className="space-y-4">
      {/* Category Filter Chips (Thumb-scrollable, minimalist pills) */}
      <HorizontalChipBar ariaLabel="Lọc phân loại hồ sơ truyện">
        <button
          type="button"
          onClick={() => setCategoryFilter('all')}
          className={`min-h-[38px] px-4 rounded-full text-xs font-semibold nf-tap whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
            categoryFilter === 'all'
              ? 'sepia:bg-[#C89B54]/20 sepia:text-[#8C5E1A] dark:bg-[#2A2A2A] dark:text-white'
              : 'sepia:bg-[#EAE0C8]/60 sepia:text-[#6F5F4B] dark:bg-transparent dark:text-[#A1A1AA] hover:dark:text-white'
          }`}
        >
          Tất cả ({storyEntityEntries.length})
        </button>
        {STORY_CATEGORIES.map((c) => (
          <button
            key={c.value}
            type="button"
            onClick={() => setCategoryFilter(c.value as ActiveCategoryFilter)}
            className={`min-h-[38px] px-4 rounded-full text-xs font-medium nf-tap whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              categoryFilter === c.value
                ? 'sepia:bg-[#C89B54]/20 sepia:text-[#8C5E1A] dark:bg-[#2A2A2A] dark:text-white'
                : 'sepia:bg-[#EAE0C8]/60 sepia:text-[#6F5F4B] dark:bg-transparent dark:text-[#A1A1AA] hover:dark:text-white'
            }`}
          >
            {c.label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setCategoryFilter('__relationships')}
          className={`min-h-[38px] px-4 rounded-full text-xs font-medium nf-tap whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
            categoryFilter === '__relationships'
              ? 'sepia:bg-[#C89B54]/20 sepia:text-[#8C5E1A] dark:bg-[#2A2A2A] dark:text-white'
              : 'sepia:bg-[#EAE0C8]/60 sepia:text-[#6F5F4B] dark:bg-transparent dark:text-[#A1A1AA] hover:dark:text-white'
          }`}
        >
          Quan hệ ({relationshipRows.length})
        </button>
        <button
          type="button"
          onClick={() => setCategoryFilter('__knowledge')}
          className={`min-h-[38px] px-4 rounded-full text-xs font-medium nf-tap whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
            categoryFilter === '__knowledge'
              ? 'sepia:bg-[#C89B54]/20 sepia:text-[#8C5E1A] dark:bg-[#2A2A2A] dark:text-white'
              : 'sepia:bg-[#EAE0C8]/60 sepia:text-[#6F5F4B] dark:bg-transparent dark:text-[#A1A1AA] hover:dark:text-white'
          }`}
        >
          Nhận thức ({knowledgeMatrix.length})
        </button>
      </HorizontalChipBar>

      {/* New Entry Action */}
      {categoryFilter !== '__relationships' && categoryFilter !== '__knowledge' && (
        <button
          type="button"
          onClick={onCreateEntry}
          className="w-full inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-full sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-white dark:text-black dark:hover:bg-neutral-200 text-xs font-semibold whitespace-nowrap nf-tap cursor-pointer"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>Thêm hồ sơ</span>
        </button>
      )}

      {/* Search Pill (shared for entity list & knowledge matrix) */}
      {categoryFilter !== '__relationships' && (
        <div className="flex items-center gap-2.5 h-11 px-4 rounded-full border sepia:border-[#DDD0B3] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#212121] oled:border-[#262626] oled:bg-[#171717] focus-within:sepia:border-[#C89B54] focus-within:dark:border-[#4A4A4A]">
          <Search className="w-4 h-4 text-[#6F5F4B] dark:text-[#A1A1AA] shrink-0" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              categoryFilter === '__knowledge'
                ? 'Tìm mã bí mật, tóm tắt hoặc nhân vật chưa biết...'
                : 'Tìm theo tên, mã (CHAR_...), alias hoặc tóm tắt...'
            }
            aria-label={
              categoryFilter === '__knowledge'
                ? 'Tìm kiếm ma trận nhận thức'
                : 'Tìm kiếm hồ sơ Codex'
            }
            className="flex-1 min-w-0 bg-transparent text-xs text-[#231B12] dark:text-white placeholder:text-[#8E7D67] dark:placeholder:text-[#9E9E9E] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="p-1 rounded-full text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              aria-label="Xóa tìm kiếm"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Active Entries List */}
      {categoryFilter !== '__relationships' &&
        categoryFilter !== '__knowledge' &&
        (activeEntries.length === 0 ? (
          <p className="text-xs text-neutral-500 dark:text-[#A1A1AA] text-center py-6">
            Không tìm thấy hồ sơ Codex phù hợp.
          </p>
        ) : (
          <div className="rounded-2xl border sepia:border-[#E2D6BC]/80 sepia:bg-[#FAF5E8]/80 dark:border-[#242424] dark:bg-[#1A1A1A]/70 oled:border-[#262626] oled:bg-[#141414] overflow-hidden divide-y sepia:divide-[#E2D6BC]/60 dark:divide-white/[0.06]">
            {activeEntries.map((entry) => {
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
                          {CATEGORY_LABELS[entry.category] ?? entry.category}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <span className="font-mono text-[10.5px] font-semibold px-2 py-0.5 rounded-full sepia:bg-[#C89B54]/14 sepia:text-[#8C5E1A] dark:bg-[#3B82F6]/18 dark:text-[#60A5FA] inline-block max-w-full truncate">
                          {entry.code}
                        </span>
                        {(() => {
                          const cfg = getCodexScanConfig(entry);
                          return (
                            <>
                              {cfg.tracking_mode === 'always' && (
                                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                                  Luôn nạp
                                </span>
                              )}
                              {cfg.tracking_mode === 'manual' && (
                                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full border sepia:border-[#D5C6A5] sepia:bg-[#EAE0C8]/70 dark:border-[#3A3A3A] dark:bg-[#262626] text-[#6F5F4B] dark:text-[#A1A1AA] whitespace-nowrap">
                                  Thủ công
                                </span>
                              )}
                              {cfg.linked_codes.length > 0 && (
                                <span className="text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded-full sepia:bg-[#C89B54]/12 sepia:text-[#8C5E1A] dark:bg-[#3B82F6]/12 dark:text-[#93C5FD] whitespace-nowrap">
                                  ↗ {cfg.linked_codes.length} liên kết
                                </span>
                              )}
                            </>
                          );
                        })()}
                      </div>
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
                          <span className="text-[#8E7D67] dark:text-[#9E9E9E]">Hồ sơ / Vỏ bọc: </span>
                          {entry.public_layer}
                        </p>
                      )}
                      {entry.voice_speech && (
                        <p className="text-xs text-[#5D4E3B] dark:text-[#D4D4D8]">
                          <span className="text-[#8E7D67] dark:text-[#9E9E9E]">Khẩu khí &amp; Xưng hô: </span>
                          {entry.voice_speech}
                        </p>
                      )}
                      {entry.current_state && (
                        <p className="text-xs text-[#5D4E3B] dark:text-[#D4D4D8]">
                          <span className="text-[#8E7D67] dark:text-[#9E9E9E]">Hiện tại: </span>
                          {entry.current_state}
                        </p>
                      )}
                      {entry.secret_layer && (
                        <p className="text-xs sepia:text-[#8C5E1A] dark:text-[#60A5FA]/90 flex items-start gap-1.5">
                          <EyeOff className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                          <span>
                            <strong className="font-medium">Bí mật ẩn:</strong> {entry.secret_layer}
                          </span>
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
                      <ExpandedCodexExtras
                        entry={entry}
                        allEntries={codexEntries}
                        chapters={chapters}
                        currentChapterNum={currentChapterNum}
                        onSaveEntry={onSaveCodexEntry}
                        onJumpToEntry={onJumpToEntry}
                        onJumpToChapter={onJumpToChapter}
                      />
                      <div className="pt-2 flex flex-wrap items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => onEditEntry(entry)}
                          className="min-h-[38px] px-4 rounded-full border sepia:border-[#DDD0B3] dark:border-[#2E2E2E] text-xs font-medium text-[#2A2117] dark:text-[#E4E4E7] hover:bg-black/5 dark:hover:bg-white/10 nf-tap cursor-pointer"
                        >
                          Sửa
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onSaveCodexEntry({
                              ...entry,
                              status: 'archived',
                              updated_at: new Date().toISOString(),
                            })
                          }
                          className="min-h-[38px] px-4 rounded-full border sepia:border-[#DDD0B3] dark:border-[#2E2E2E] text-xs font-medium text-[#6F5F4B] dark:text-[#A1A1AA] hover:text-amber-600 nf-tap cursor-pointer"
                        >
                          Lưu trữ
                        </button>
                        {onDeleteCodexEntry &&
                          (confirmDeleteId === entry.id ? (
                            <button
                              type="button"
                              onClick={async () => {
                                await onDeleteCodexEntry(entry.id);
                                setConfirmDeleteId(null);
                              }}
                              className="min-h-[38px] px-4 rounded-full bg-red-600 text-white text-xs font-semibold nf-tap cursor-pointer"
                            >
                              Xác nhận xóa
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(entry.id)}
                              className="min-h-[38px] px-4 rounded-full border sepia:border-[#DDD0B3] dark:border-[#2E2E2E] text-xs font-medium text-[#6F5F4B] dark:text-[#A1A1AA] hover:text-red-500 hover:border-red-500/40 nf-tap cursor-pointer"
                            >
                              Xóa
                            </button>
                          ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}

      {/* Bảng Quan Hệ Đang Hoạt Động (chỉ hiện khi chọn pill Quan hệ) */}
      {categoryFilter === '__relationships' && (
        <section
          className="space-y-2.5"
          data-codex-id={relationshipEntry?.id}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Users className="w-4 h-4 sepia:text-[#8C5E1A] dark:text-[#60A5FA] shrink-0" />
              <div className="min-w-0">
                <h3 className="font-display text-sm font-semibold text-neutral-900 dark:text-[#F5F5F5]">
                  Bảng Quan Hệ Đang Hoạt Động ({relationshipRows.length})
                </h3>
                <p className="text-[11px] text-neutral-500 dark:text-[#A1A1AA]">
                  Cặp không có tên mặc định CHƯA TỪNG GẶP · tự nạp vào Bước 1, 2, 3, 4
                </p>
              </div>
            </div>
            {relationshipEntry && (
              <button
                type="button"
                onClick={() => onEditEntry(relationshipEntry)}
                className="text-xs font-medium text-[#9A6B26] dark:text-[#60A5FA] hover:underline whitespace-nowrap cursor-pointer shrink-0"
              >
                Sửa bảng
              </button>
            )}
          </div>
          {relationshipRows.length === 0 ? (
            <div className="rounded-2xl border border-dashed sepia:border-[#DFD2B6] dark:border-[#2E2E2E] sepia:bg-[#FAF5E8]/60 dark:bg-[#1A1A1A]/60 oled:bg-[#141414] p-6 text-center space-y-2">
              <p className="text-xs text-neutral-500 dark:text-[#A1A1AA]">
                Chưa có bảng quan hệ đang hoạt động.
              </p>
              <button
                type="button"
                onClick={onCreateEntry}
                className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-4 rounded-full sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-white dark:text-black text-xs font-semibold nf-tap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm hồ sơ quan hệ</span>
              </button>
            </div>
          ) : (
            <div className="space-y-1.5">
              {relationshipRows.map((row, idx) => (
                <div
                  key={`${row.pair}_${idx}`}
                  className="rounded-xl border sepia:border-[#DFD2B6] dark:border-[#2E2E2E] sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#1A1A1A] px-3 py-2 text-xs space-y-0.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span className="font-semibold text-neutral-900 dark:text-[#F5F5F5]">
                      {row.pair}
                    </span>
                    {row.level && (
                      <span className="px-2 py-0.5 rounded-md sepia:bg-[#C89B54]/12 dark:bg-[#3B82F6]/16 text-[#9A6B26] dark:text-[#60A5FA] text-[10px] font-medium">
                        {row.level}
                      </span>
                    )}
                  </div>
                  {row.boundary && (
                    <p className="text-[11px] text-neutral-600 dark:text-[#A6ADB9]">
                      {row.boundary}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Ma trận nhận thức Section (chỉ hiện khi chọn pill Nhận thức) */}
      {categoryFilter === '__knowledge' && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Shield className="w-4 h-4 sepia:text-[#8C5E1A] dark:text-[#60A5FA] shrink-0" />
              <h3 className="font-display text-sm font-semibold text-neutral-900 dark:text-[#F5F5F5]">
                Ma trận nhận thức (Ai biết / Chưa biết)
              </h3>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingKmId(null);
                setNewSecretCode('');
                setNewFactSummary('');
                setNewUnknownTo('');
                setShowAddKnowledge((v) => !v);
              }}
              className="whitespace-nowrap shrink-0 text-xs font-medium text-[#9A6B26] dark:text-[#60A5FA] hover:underline cursor-pointer"
            >
              {showAddKnowledge ? 'Đóng' : '+ Thêm bí mật'}
            </button>
          </div>

          {showAddKnowledge && (
            <form
              onSubmit={handleAddKnowledge}
              className="rounded-2xl border sepia:border-[#C89B54]/50 dark:border-[#3B82F6]/50 sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#212121] p-3.5 space-y-2.5"
            >
              <input
                value={newSecretCode}
                onChange={(e) => setNewSecretCode(e.target.value)}
                placeholder="Mã bí mật (vd: F-001 hoặc SEC_01)"
                className="w-full min-h-[38px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-3 text-xs font-mono"
              />
              <textarea
                rows={2}
                value={newFactSummary}
                onChange={(e) => setNewFactSummary(e.target.value)}
                placeholder="Tóm tắt sự thật cần kiểm soát ranh giới Ai biết / Chưa biết"
                className="w-full rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] p-2.5 text-xs"
              />
              <input
                value={newUnknownTo}
                onChange={(e) => setNewUnknownTo(e.target.value)}
                placeholder="Nhân vật chưa biết (cách nhau dấu phẩy, vd: CHAR_A, CHAR_B)"
                className="w-full min-h-[38px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-3 text-xs font-mono"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="min-h-[38px] px-4 rounded-xl sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] dark:text-white text-xs font-semibold cursor-pointer"
                >
                  Lưu rào chắn
                </button>
              </div>
            </form>
          )}

          {filteredKnowledgeMatrix.length === 0 ? (
            <p className="text-xs text-neutral-500 dark:text-[#A1A1AA] text-center py-6">
              {searchQuery.trim()
                ? 'Không tìm thấy bí mật phù hợp từ khóa.'
                : 'Chưa có bí mật nào trong ma trận nhận thức.'}
            </p>
          ) : (
            <div className="space-y-2">
              {filteredKnowledgeMatrix.map((km) => (
                <div
                  key={km.id}
                  className="rounded-2xl border sepia:border-[#DFD2B6] dark:border-[#2E2E2E] sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#1A1A1A] p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="min-w-0 flex-1 font-mono text-xs font-semibold text-[#9A6B26] dark:text-[#60A5FA] break-words">
                      {km.secret_code}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onSaveKnowledgeEntry({
                          ...km,
                          hard_guardrail: !km.hard_guardrail,
                          updated_at: new Date().toISOString(),
                        })
                      }
                      className={`whitespace-nowrap shrink-0 min-h-[30px] px-2.5 rounded-lg border text-[11px] font-semibold nf-tap cursor-pointer ${
                        km.hard_guardrail
                          ? 'border-red-500/40 bg-red-500/12 text-red-700 dark:text-red-300'
                          : 'sepia:border-[#DFD2B6] sepia:bg-[#EAE0C8]/70 dark:border-[#2E2E2E] dark:bg-[#262626] oled:border-[#2F2F2F] oled:bg-[#212121] text-[#6F5F4B] dark:text-[#9CA3AF]'
                      }`}
                    >
                      {km.hard_guardrail ? 'Khóa cứng' : 'Nhắc nhẹ'}
                    </button>
                  </div>
                  <p className="text-xs text-neutral-700 dark:text-[#D4D4D8] leading-relaxed">
                    {km.fact_summary}
                  </p>
                  <div className="text-[11px] text-neutral-500 dark:text-[#A1A1AA] space-y-0.5">
                    <div>
                      Đã biết:{' '}
                      {km.known_by.length > 0
                        ? km.known_by
                            .map((k) => `${k.entity_code} (từ Ch.${k.since_chapter})`)
                            .join(', ')
                        : 'Chưa ai biết'}
                    </div>
                    <div className="text-amber-700 dark:text-[#60A5FA]">
                      [CHƯA BIẾT / CẤM LỘ]: {km.unknown_to.join(', ') || '—'}
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2 pt-2 border-t sepia:border-[#E7DCC3] dark:border-[#242424] oled:border-[#262626]">
                    <button
                      type="button"
                      onClick={() => handleOpenEditKnowledge(km)}
                      className="min-h-[36px] px-3 rounded-lg border sepia:border-[#DFD2B6] dark:border-[#333333] text-xs font-medium text-[#2A2117] dark:text-[#B4B4B4] sepia:hover:border-[#C89B54] dark:hover:border-[#4A4A4A] whitespace-nowrap nf-tap cursor-pointer"
                    >
                      Sửa
                    </button>
                    {onDeleteKnowledgeEntry && (
                      <button
                        type="button"
                        onClick={() => onDeleteKnowledgeEntry(km.id)}
                        className="min-h-[36px] px-3 rounded-lg border sepia:border-[#DFD2B6] dark:border-[#333333] text-xs font-medium text-[#6F5F4B] dark:text-[#A1A1AA] hover:text-red-500 hover:border-red-500/40 whitespace-nowrap nf-tap cursor-pointer"
                      >
                        Xóa
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
