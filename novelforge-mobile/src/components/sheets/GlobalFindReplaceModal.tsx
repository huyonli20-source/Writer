import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckSquare,
  FolderKanban,
  Loader2,
  Replace,
  Search,
  Square,
  X,
} from 'lucide-react';
import type { StorageAdapter } from '../../storage/StorageAdapter';
import type {
  ArcOutlineRecord,
  ChapterRecord,
  CodexEntry,
  ProjectRecord,
} from '../../types/database';
import {
  searchAcrossProjects,
  searchInProjectData,
  type CrossProjectSearchGroup,
  type GlobalSearchHitGroup,
  type GlobalSearchTarget,
} from '../../engines/globalSearchEngine';

const RESULT_PAGE_SIZE = 30;

export interface GlobalFindReplaceModalProps {
  open: boolean;
  adapter: StorageAdapter | null;
  projects: ProjectRecord[];
  activeProject: ProjectRecord;
  chapters: ChapterRecord[];
  arcs: ArcOutlineRecord[];
  codexEntries: CodexEntry[];
  onClose: () => void;
  onJumpToHit: (hit: GlobalSearchHitGroup) => Promise<void> | void;
  onExecuteReplace: (payload: {
    scope: 'current' | 'all';
    query: string;
    replacement: string;
    caseSensitive: boolean;
    accentInsensitive?: boolean;
    selectedHits: GlobalSearchHitGroup[];
  }) => Promise<void>;
}

const TARGET_OPTIONS: Array<{ id: GlobalSearchTarget; label: string }> = [
  { id: 'chapters', label: 'Chương' },
  { id: 'arcs', label: 'Đại cương' },
  { id: 'codex', label: 'Codex' },
];

const TARGET_BADGE_MAP: Record<GlobalSearchHitGroup['targetType'], string> = {
  chapter: 'Chương',
  arc: 'Đại cương',
  codex: 'Codex',
};

export const GlobalFindReplaceModal: React.FC<GlobalFindReplaceModalProps> = ({
  open,
  adapter,
  projects,
  activeProject,
  chapters,
  arcs,
  codexEntries,
  onClose,
  onJumpToHit,
  onExecuteReplace,
}) => {
  const [scope, setScope] = useState<'current' | 'all'>('current');
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [accentInsensitive, setAccentInsensitive] = useState(false);
  const [targets, setTargets] = useState<GlobalSearchTarget[]>(['chapters']);
  const [crossReplaceUnlocked, setCrossReplaceUnlocked] = useState(false);
  const [searchNonce, setSearchNonce] = useState(0);

  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(() => new Set());
  const [visibleLimit, setVisibleLimit] = useState(RESULT_PAGE_SIZE);

  // Confirm step: 0 = idle, 1 = confirm current or step-1 cross, 2 = step-2 cross
  const [confirmStep, setConfirmStep] = useState<0 | 1 | 2>(0);
  const [isReplacing, setIsReplacing] = useState(false);

  // Cross-project search results state
  const [crossLoading, setCrossLoading] = useState(false);
  const [crossGroups, setCrossGroups] = useState<CrossProjectSearchGroup[]>([]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isReplacing) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, isReplacing, onClose]);

  useEffect(() => {
    if (!open) {
      setConfirmStep(0);
      return;
    }
    setVisibleLimit(RESULT_PAGE_SIZE);
    setConfirmStep(0);
  }, [open, scope, query, caseSensitive, accentInsensitive, targets]);

  useEffect(() => {
    if (scope !== 'all') {
      setCrossReplaceUnlocked(false);
      setConfirmStep(0);
    }
  }, [scope]);

  // Single-project live search (instant, zero DB reads)
  const currentProjectHits = useMemo(() => {
    if (!open || scope !== 'current' || !query.trim()) return [];
    return searchInProjectData({
      projectId: activeProject.id,
      projectTitle: activeProject.title,
      query,
      caseSensitive,
      accentInsensitive,
      targets,
      chapters,
      arcs,
      codexEntries,
    });
  }, [
    open,
    scope,
    query,
    caseSensitive,
    accentInsensitive,
    targets,
    activeProject,
    chapters,
    arcs,
    codexEntries,
  ]);

  // Cross-project debounced search
  useEffect(() => {
    if (!open || scope !== 'all' || !adapter || !query.trim() || targets.length === 0) {
      setCrossGroups([]);
      setCrossLoading(false);
      return;
    }
    let cancelled = false;
    setCrossLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await searchAcrossProjects({
          adapter,
          projects,
          activeProjectId: activeProject.id,
          activeData: { chapters, arcs, codexEntries },
          query,
          caseSensitive,
          accentInsensitive,
          targets,
        });
        if (!cancelled) {
          setCrossGroups(res);
        }
      } finally {
        if (!cancelled) setCrossLoading(false);
      }
    }, 240);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    open,
    scope,
    adapter,
    projects,
    activeProject.id,
    chapters,
    arcs,
    codexEntries,
    query,
    caseSensitive,
    accentInsensitive,
    targets,
    searchNonce,
  ]);

  const flatHits = useMemo<GlobalSearchHitGroup[]>(() => {
    if (scope === 'current') return currentProjectHits;
    return crossGroups.flatMap((pg) => pg.groups);
  }, [scope, currentProjectHits, crossGroups]);

  // Default-select all matching items whenever result set changes
  useEffect(() => {
    setSelectedKeys(new Set(flatHits.map((h) => h.key)));
  }, [flatHits]);

  const totalMatches = useMemo(
    () => flatHits.reduce((sum, g) => sum + g.matchCount, 0),
    [flatHits],
  );

  const selectedHits = useMemo(
    () => flatHits.filter((h) => selectedKeys.has(h.key)),
    [flatHits, selectedKeys],
  );

  const selectedMatchTotal = useMemo(
    () => selectedHits.reduce((sum, g) => sum + g.matchCount, 0),
    [selectedHits],
  );

  const selectedProjectCount = useMemo(
    () => new Set(selectedHits.map((h) => h.projectId)).size,
    [selectedHits],
  );

  const canShowReplaceControls = scope === 'current' || crossReplaceUnlocked;

  const toggleTarget = (t: GlobalSearchTarget) => {
    setTargets((prev) => {
      if (prev.includes(t)) {
        if (prev.length === 1) return prev; // Keep at least 1 active target
        return prev.filter((item) => item !== t);
      }
      return [...prev, t];
    });
  };

  const toggleHitSelection = (key: string) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
    setConfirmStep(0);
  };

  const handleToggleSelectAll = () => {
    if (selectedKeys.size === flatHits.length) {
      setSelectedKeys(new Set());
    } else {
      setSelectedKeys(new Set(flatHits.map((h) => h.key)));
    }
    setConfirmStep(0);
  };

  const handleConfirmExecute = async () => {
    if (isReplacing || selectedHits.length === 0 || !query) return;
    setIsReplacing(true);
    try {
      await onExecuteReplace({
        scope,
        query,
        replacement,
        caseSensitive,
        accentInsensitive,
        selectedHits,
      });
      setConfirmStep(0);
      setSearchNonce((n) => n + 1);
    } finally {
      setIsReplacing(false);
    }
  };

  if (!open) return null;

  const renderHitCard = (hit: GlobalSearchHitGroup) => {
    const isChecked = selectedKeys.has(hit.key);
    return (
      <div
        key={hit.key}
        className="rounded-2xl border sepia:border-[#DDD0B3] sepia:bg-[#FFFCF4] dark:border-[#2E2E2E] dark:bg-[#171717] oled:border-[#262626] oled:bg-[#111111] p-3 space-y-2"
      >
        <div className="flex items-start gap-2.5">
          {canShowReplaceControls && (
            <button
              type="button"
              onClick={() => toggleHitSelection(hit.key)}
              aria-label={isChecked ? `Bỏ chọn ${hit.title}` : `Chọn ${hit.title}`}
              className="-ml-1.5 -mt-1 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl sepia:text-[#8C5E1A] dark:text-[#60A5FA] nf-tap cursor-pointer shrink-0"
            >
              {isChecked ? (
                <CheckSquare className="w-[18px] h-[18px]" />
              ) : (
                <Square className="w-[18px] h-[18px] opacity-55" />
              )}
            </button>
          )}

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <span className="px-1.5 py-0.5 rounded-md border sepia:border-[#DDD0B3] sepia:bg-[#EDE3CB]/75 sepia:text-[#5D4E3B] dark:border-[#333333] dark:bg-[#242424] dark:text-[#D4D4D8] text-[10px] font-semibold whitespace-nowrap shrink-0">
                {TARGET_BADGE_MAP[hit.targetType]}
              </span>
              <span className="text-xs font-semibold text-[#231B12] dark:text-white truncate">
                {hit.title}
              </span>
              <span className="font-mono tabular-nums text-[10.5px] font-semibold sepia:text-[#8C5E1A] dark:text-[#60A5FA] whitespace-nowrap shrink-0">
                {hit.matchCount} lượt
              </span>
            </div>

            {hit.subtitle && (
              <div className="text-[11px] font-mono text-[#6F5F4B] dark:text-[#9E9E9E] truncate">
                {hit.subtitle}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => void onJumpToHit(hit)}
            className="inline-flex items-center gap-1 min-h-[44px] px-3 rounded-xl border sepia:border-[#C89B54]/45 sepia:bg-[#C89B54]/12 sepia:text-[#8C5E1A] dark:border-[#3B82F6]/45 dark:bg-[#3B82F6]/16 dark:text-[#93C5FD] text-[11px] font-semibold whitespace-nowrap shrink-0 nf-tap cursor-pointer"
          >
            <span>Mở</span>
            <ArrowRight className="w-3 h-3 shrink-0" />
          </button>
        </div>

        {/* Highlighted Snippets (max 3) */}
        <div className="space-y-1.5">
          {hit.snippets.map((sn, sIdx) => (
            <div
              key={sIdx}
              className="rounded-xl border sepia:border-[#E7DCC3] sepia:bg-[#F4ECD8]/70 dark:border-[#242424] dark:bg-[#141414] oled:border-[#222222] oled:bg-black px-2.5 py-1.5 text-[11.5px] leading-relaxed text-[#2A2117] dark:text-[#E5E5E5] break-words"
            >
              <span className="mr-1.5 font-mono text-[10px] text-[#6F5F4B] dark:text-[#9E9E9E]">
                [{sn.fieldLabel}]
              </span>
              <span>{sn.before}</span>
              <mark className="rounded px-0.5 sepia:bg-[#C89B54]/35 sepia:text-[#231B12] dark:bg-[#3B82F6]/35 dark:text-white font-semibold">
                {sn.match}
              </mark>
              <span>{sn.after}</span>
            </div>
          ))}
        </div>
      </div>
    );
  };

  let remainingToRender = visibleLimit;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Tìm và thay thế toàn dự án"
      onClick={() => {
        if (!isReplacing) onClose();
      }}
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/60 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-2xl max-h-[90dvh] h-[88dvh] sm:h-auto flex flex-col rounded-t-3xl sm:rounded-3xl border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8] dark:border-[#303030] dark:bg-[#1A1A1A] oled:border-[#2E2E2E] oled:bg-[#141414] shadow-2xl overflow-hidden pb-safe animate-nf-sheet-up"
      >
        {/* Mobile grab handle */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-0.5 shrink-0">
          <span className="w-10 h-1 rounded-full bg-black/15 dark:bg-white/20" />
        </div>

        {/* Header */}
        <div className="px-4 sm:px-5 pt-2 pb-3 border-b sepia:border-[#E2D6BC] dark:border-[#2E2E2E] flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0 space-y-0.5">
            <h2 className="font-display text-base font-semibold text-[#231B12] dark:text-white truncate">
              Tìm &amp; Thay thế toàn văn
            </h2>
            <p className="text-[11px] text-[#6F5F4B] dark:text-[#A1A1AA] truncate">
              {scope === 'current'
                ? `Đang khóa phạm vi: ${activeProject.title}`
                : `Đang quét ${projects.length} dự án trong kho`}
            </p>
          </div>
          <button
            type="button"
            disabled={isReplacing}
            onClick={onClose}
            aria-label="Đóng tìm và thay thế"
            className="min-h-[44px] min-w-[44px] -mr-1.5 rounded-full flex items-center justify-center text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-40 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scope Tabs + Search Controls */}
        <div className="px-4 sm:px-5 pt-3 pb-2.5 border-b sepia:border-[#E2D6BC]/80 dark:border-[#262626] space-y-2.5 shrink-0">
          <div className="grid grid-cols-2 rounded-2xl border sepia:border-[#D5C6A5] sepia:bg-[#EAE0C8] dark:border-[#2E2E2E] dark:bg-[#141414] oled:border-[#2A2A2A] oled:bg-black p-1 gap-1">
            <button
              type="button"
              onClick={() => setScope('current')}
              className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] px-2.5 rounded-xl text-xs font-semibold whitespace-nowrap nf-tap cursor-pointer transition-colors ${
                scope === 'current'
                  ? 'sepia:bg-[#FAF5E8] sepia:text-[#231B12] dark:bg-[#2A2A2A] dark:text-white shadow-xs'
                  : 'text-[#6F5F4B] dark:text-[#A1A1AA]'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span>Dự án này</span>
            </button>
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] px-2.5 rounded-xl text-xs font-semibold whitespace-nowrap nf-tap cursor-pointer transition-colors ${
                scope === 'all'
                  ? 'sepia:bg-[#FAF5E8] sepia:text-[#231B12] dark:bg-[#2A2A2A] dark:text-white shadow-xs'
                  : 'text-[#6F5F4B] dark:text-[#A1A1AA]'
              }`}
            >
              <FolderKanban className="w-3.5 h-3.5 shrink-0" />
              <span className="tabular-nums">Xuyên dự án ({projects.length})</span>
            </button>
          </div>

          {/* Search Input + Aa */}
          <div className="flex items-center gap-1 min-h-[46px] pl-3 pr-1 rounded-xl border sepia:border-[#D5C6A5] sepia:bg-[#FFFCF4] dark:border-[#333333] dark:bg-[#141414] oled:border-[#2E2E2E] oled:bg-black focus-within:border-[#C89B54] dark:focus-within:border-[#3B82F6]">
            <Search className="w-4 h-4 text-[#6F5F4B] dark:text-[#A1A1AA] shrink-0 mr-1" />
            <input
              autoFocus
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm từ hoặc tên nhân vật..."
              aria-label="Từ khóa tìm kiếm toàn văn"
              className="flex-1 min-w-0 bg-transparent text-xs text-[#231B12] dark:text-white placeholder:text-[#8E7D67] dark:placeholder:text-[#8E8E93] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Xóa từ khóa tìm kiếm"
                className="min-w-[36px] min-h-[44px] rounded-lg flex items-center justify-center text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setCaseSensitive((v) => !v)}
              title="Phân biệt chữ HOA / thường"
              aria-pressed={caseSensitive}
              className={`min-h-[44px] min-w-[40px] px-2 rounded-lg font-mono text-[11px] font-bold border nf-tap cursor-pointer shrink-0 ${
                caseSensitive
                  ? 'sepia:border-[#C89B54] sepia:bg-[#C89B54]/20 sepia:text-[#8C5E1A] dark:border-[#3B82F6] dark:bg-[#3B82F6]/20 dark:text-[#93C5FD]'
                  : 'sepia:border-[#DDD0B3] sepia:text-[#6F5F4B] dark:border-[#333333] dark:text-[#A1A1AA]'
              }`}
            >
              Aa
            </button>
            <button
              type="button"
              onClick={() => setAccentInsensitive((v) => !v)}
              title="Bỏ dấu thông minh (Đ/D): gõ không dấu khớp cả có dấu"
              aria-label="Tìm không dấu (Smart Diacritics)"
              aria-pressed={accentInsensitive}
              className={`min-h-[44px] min-w-[44px] px-2 rounded-lg font-mono text-[11px] font-bold border nf-tap cursor-pointer shrink-0 whitespace-nowrap ${
                accentInsensitive
                  ? 'sepia:border-[#C89B54] sepia:bg-[#C89B54]/20 sepia:text-[#8C5E1A] dark:border-[#3B82F6] dark:bg-[#3B82F6]/20 dark:text-[#93C5FD]'
                  : 'sepia:border-[#DDD0B3] sepia:text-[#6F5F4B] dark:border-[#333333] dark:text-[#A1A1AA]'
              }`}
            >
              Đ/D
            </button>
          </div>

          {/* Target Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {TARGET_OPTIONS.map((opt) => {
              const active = targets.includes(opt.id);
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => toggleTarget(opt.id)}
                  className={`min-h-[44px] px-3.5 rounded-full border text-[11.5px] font-semibold whitespace-nowrap shrink-0 nf-tap cursor-pointer transition-colors ${
                    active
                      ? 'sepia:border-[#C89B54] sepia:bg-[#C89B54]/20 sepia:text-[#8C5E1A] dark:border-[#3B82F6] dark:bg-[#3B82F6]/20 dark:text-[#93C5FD]'
                      : 'sepia:border-[#DFD2B6] sepia:bg-[#F4ECD8]/60 sepia:text-[#6F5F4B] dark:border-[#2E2E2E] dark:bg-[#212121] dark:text-[#A1A1AA]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Cross-Project Replace Unlock Toggle */}
          {scope === 'all' && (
            <label className="flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/8 px-3 py-2 text-[11.5px] cursor-pointer">
              <input
                type="checkbox"
                checked={crossReplaceUnlocked}
                onChange={(e) => {
                  setCrossReplaceUnlocked(e.target.checked);
                  setConfirmStep(0);
                }}
                className="mt-0.5 w-4 h-4 accent-red-600 shrink-0"
              />
              <span className="min-w-0 space-y-0.5">
                <span className="block font-semibold text-red-700 dark:text-red-300">
                  Mở khóa thay thế xuyên dự án
                </span>
                <span className="block text-[11px] text-red-700/85 dark:text-red-200/85 leading-snug">
                  Mặc định chỉ tìm &amp; nhảy tới. Bật để thay trên nhiều bộ truyện (mỗi dự án tự chụp Backup Vault riêng).
                </span>
              </span>
            </label>
          )}

          {/* Replacement Input (hidden when cross-project is read-only) */}
          {canShowReplaceControls && (
            <div className="space-y-2 pt-0.5">
              <div className="flex items-center gap-1.5 min-h-[42px] px-3 rounded-xl border sepia:border-[#D5C6A5] sepia:bg-[#FFFCF4] dark:border-[#333333] dark:bg-[#141414] oled:border-[#2E2E2E] oled:bg-black focus-within:border-[#C89B54] dark:focus-within:border-[#3B82F6]">
                <Replace className="w-4 h-4 text-[#6F5F4B] dark:text-[#A1A1AA] shrink-0" />
                <input
                  type="text"
                  value={replacement}
                  onChange={(e) => {
                    setReplacement(e.target.value);
                    setConfirmStep(0);
                  }}
                  placeholder="Thay thế bằng..."
                  aria-label="Chuỗi thay thế"
                  className="flex-1 min-w-0 bg-transparent text-xs text-[#231B12] dark:text-white placeholder:text-[#8E7D67] dark:placeholder:text-[#8E8E93] focus:outline-none"
                />
              </div>

              {accentInsensitive && replacement.length > 0 && (
                <div
                  role="note"
                  className="rounded-xl border px-3 py-1.5 text-[11px] leading-snug sepia:border-amber-600/35 sepia:bg-amber-500/12 sepia:text-amber-900 dark:border-amber-400/30 dark:bg-amber-500/12 dark:text-amber-200 oled:border-amber-400/30 oled:bg-amber-500/12 oled:text-amber-200"
                >
                  Cảnh báo: Chế độ bỏ dấu (Đ/D) có thể khớp nhầm từ khác dấu (VD: “An” khớp “Ăn”, “Ẩn”).
                </div>
              )}

              {flatHits.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handleToggleSelectAll}
                    className="min-h-[44px] px-3 rounded-xl border sepia:border-[#DDD0B3] dark:border-[#333333] text-[11px] font-semibold text-[#5D4E3B] dark:text-[#D4D4D8] nf-tap cursor-pointer"
                  >
                    {selectedKeys.size === flatHits.length ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
                  </button>

                  {confirmStep === 0 && (
                    <button
                      type="button"
                      disabled={selectedHits.length === 0 || isReplacing || !query}
                      onClick={() => setConfirmStep(1)}
                      className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-xl text-xs font-semibold whitespace-nowrap disabled:opacity-45 nf-tap cursor-pointer ${
                        scope === 'all'
                          ? 'bg-red-600 text-white hover:bg-red-700'
                          : 'sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] dark:text-white'
                      }`}
                    >
                      <span>
                        Sao lưu &amp; Thay ({selectedHits.length} mục · {selectedMatchTotal} vị trí)
                      </span>
                    </button>
                  )}
                </div>
              )}

              {/* Confirm Step 1 */}
              {confirmStep === 1 && (
                <div
                  className={`rounded-xl border p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
                    scope === 'all'
                      ? 'border-red-500/40 bg-red-500/10 text-red-800 dark:text-red-200'
                      : 'sepia:border-[#C89B54]/45 sepia:bg-[#C89B54]/12 dark:border-[#3B82F6]/45 dark:bg-[#3B82F6]/16 text-[#231B12] dark:text-white'
                  }`}
                >
                  <span className="min-w-0 flex-1 font-medium leading-snug">
                    {scope === 'all'
                      ? `Bước 1/2: Sắp sửa ${selectedProjectCount} dự án (${selectedHits.length} mục · ${selectedMatchTotal} vị trí).`
                      : `Sao lưu & thay ${selectedMatchTotal} vị trí trong ${selectedHits.length} mục?`}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setConfirmStep(0)}
                      className="min-h-[44px] px-3 rounded-lg border sepia:border-[#DDD0B3] dark:border-[#3A3A3A] text-xs font-medium nf-tap cursor-pointer"
                    >
                      Hủy
                    </button>
                    <button
                      type="button"
                      disabled={isReplacing}
                      onClick={() => {
                        if (scope === 'all') setConfirmStep(2);
                        else void handleConfirmExecute();
                      }}
                      className={`inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-lg text-xs font-semibold text-white nf-tap cursor-pointer disabled:opacity-50 ${
                        scope === 'all'
                          ? 'bg-red-600 hover:bg-red-700'
                          : 'sepia:bg-[#8C5E1A] dark:bg-[#2563EB]'
                      }`}
                    >
                      {isReplacing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>
                        {scope === 'all'
                          ? 'Tiếp tục (2/2)'
                          : `Xác nhận thay ${selectedMatchTotal} vị trí`}
                      </span>
                    </button>
                  </div>
                </div>
              )}

              {/* Confirm Step 2 (Cross-project only) */}
              {scope === 'all' && confirmStep === 2 && (
                <div className="rounded-xl border border-red-600/60 bg-red-600/14 p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-red-900 dark:text-red-100">
                  <span className="flex items-start gap-1.5 min-w-0 flex-1 font-semibold leading-snug">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      Xác nhận cuối: Ghi đè {selectedHits.length} mục xuyên {selectedProjectCount} truyện?
                    </span>
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isReplacing}
                      onClick={() => setConfirmStep(0)}
                      className="min-h-[44px] px-3 rounded-lg border border-red-500/40 text-xs font-medium nf-tap cursor-pointer"
                    >
                      Hủy
                    </button>
                    <button
                      type="button"
                      disabled={isReplacing}
                      onClick={() => void handleConfirmExecute()}
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 nf-tap cursor-pointer disabled:opacity-50"
                    >
                      {isReplacing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>Thay xuyên dự án ngay</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Results Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-5 py-3 space-y-3">
          {!query.trim() ? (
            <div className="py-10 text-center space-y-1.5 text-xs text-[#6F5F4B] dark:text-[#A1A1AA]">
              <p className="font-medium text-[#231B12] dark:text-white">
                Nhập từ khóa để bắt đầu quét toàn văn
              </p>
              <p>Hỗ trợ tìm tiếng Việt không dấu thông minh (Đ/D), không tốn token AI.</p>
            </div>
          ) : crossLoading && scope === 'all' ? (
            <div className="py-10 flex items-center justify-center gap-2 text-xs text-[#6F5F4B] dark:text-[#A1A1AA]">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Đang quét xuyên {projects.length} dự án...</span>
            </div>
          ) : flatHits.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#6F5F4B] dark:text-[#A1A1AA]">
              Không tìm thấy “{query}” trong phạm vi đã chọn.
            </div>
          ) : (
            <>
              <div className="text-[11.5px] font-mono tabular-nums text-[#6F5F4B] dark:text-[#A1A1AA]">
                Tìm thấy <strong className="text-[#231B12] dark:text-white">{totalMatches}</strong> vị trí trong{' '}
                <strong className="text-[#231B12] dark:text-white">{flatHits.length}</strong> mục
              </div>

              {scope === 'current' ? (
                <div className="space-y-2.5">
                  {currentProjectHits.slice(0, visibleLimit).map((hit) => renderHitCard(hit))}
                </div>
              ) : (
                <div className="space-y-4">
                  {crossGroups.map((pg) => {
                    if (remainingToRender <= 0) return null;
                    const slice = pg.groups.slice(0, remainingToRender);
                    remainingToRender -= slice.length;
                    return (
                      <section key={pg.projectId} className="space-y-2">
                        <div className="flex items-center justify-between gap-2 px-1">
                          <h3 className="font-display text-xs font-semibold text-[#231B12] dark:text-white truncate">
                            {pg.projectTitle}
                            {pg.projectId === activeProject.id ? ' (đang mở)' : ''}
                          </h3>
                          <span className="font-mono tabular-nums text-[10.5px] text-[#6F5F4B] dark:text-[#A1A1AA] shrink-0">
                            {pg.groups.length} mục · {pg.totalMatches} lượt
                          </span>
                        </div>
                        <div className="space-y-2.5">
                          {slice.map((hit) => renderHitCard(hit))}
                        </div>
                      </section>
                    );
                  })}
                </div>
              )}

              {flatHits.length > visibleLimit && (
                <div className="pt-1 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((v) => v + RESULT_PAGE_SIZE)}
                    className="min-h-[42px] px-5 rounded-full border sepia:border-[#DDD0B3] sepia:bg-[#FFFCF4] dark:border-[#333333] dark:bg-[#212121] text-xs font-semibold text-[#5D4E3B] dark:text-[#E5E5E5] nf-tap cursor-pointer"
                  >
                    Xem thêm ({flatHits.length - visibleLimit} mục còn lại)
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};
