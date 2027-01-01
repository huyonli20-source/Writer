import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  Cloud,
  Download,
  EyeOff,
  FileText,
  FolderPlus,
  FolderTree,
  Layers,
  RefreshCw,
  Save,
  Search,
  ShieldAlert,
  Upload,
  X,
} from 'lucide-react';
import {
  getExactRawMarkdownForExport,
  parseV2ArcMarkdown,
} from '../../../engines/markdownArcParser';
import type {
  ArcEra,
  ArcMapMode,
  ArcOutlineRecord,
  ArcStatus,
  ChapterRecord,
  DriveBridgeConfig,
} from '../../../types/database';
import { includesVietnamese } from '../../../utils/vietnameseSearch';
import { CleanMarkdownViewer } from '../../ui/CleanMarkdownViewer';
import { HorizontalChipBar } from '../../ui/MobilePrimitives';
import { DriveFilePickerPanel } from '../DriveFilePickerPanel';

const ERA_ORDER: ArcEra[] = ['Kỷ Nguyên I', 'Kỷ Nguyên II', 'Kỷ Nguyên III'];

const ARC_STATUS_OPTIONS: Array<{ id: ArcStatus; label: string; badgeClass: string }> = [
  {
    id: 'active',
    label: 'Đang chạy',
    badgeClass:
      'bg-emerald-500/14 text-emerald-700 dark:text-emerald-300 border-emerald-500/35',
  },
  {
    id: 'draft',
    label: 'Bản nháp',
    badgeClass: 'bg-amber-500/14 text-amber-800 dark:text-amber-300 border-amber-500/35',
  },
  {
    id: 'upcoming',
    label: 'Sắp tới',
    badgeClass: 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/30',
  },
  {
    id: 'completed',
    label: 'Đã xong',
    badgeClass:
      'sepia:bg-[#EAE0C8] sepia:text-[#6F5F4B] sepia:border-[#D5C6A5] dark:bg-[#2A2A2A] dark:text-[#A1A1AA] dark:border-[#3A3A3A]',
  },
];

function getArcStatusMeta(status: ArcStatus) {
  return ARC_STATUS_OPTIONS.find((o) => o.id === status) ?? ARC_STATUS_OPTIONS[2];
}

interface ArcsLibraryTabProps {
  arcs: ArcOutlineRecord[];
  chapters: ChapterRecord[];
  selectedArcId: string;
  onSelectArcId: (arcId: string) => void;
  onUploadArcMarkdown: (arc: ArcOutlineRecord, parsedWarnings: string[]) => Promise<void>;
  onSyncSection1ToCodex: (arc: ArcOutlineRecord) => Promise<{
    codexCount: number;
    knowledgeCount: number;
  }>;
  onCreateArc: (input: {
    arc_code: string;
    title: string;
    era: ArcEra;
    map_mode: ArcMapMode;
  }) => Promise<ArcOutlineRecord | null>;
  driveBridge?: DriveBridgeConfig;
  onUpdateArcStatus?: (arc: ArcOutlineRecord, status: ArcStatus) => Promise<void>;
  onOpenImportHub?: () => void;
  onViewArcChapters?: (arcCode: string) => void;
}

export const ArcsLibraryTab: React.FC<ArcsLibraryTabProps> = ({
  arcs,
  chapters,
  selectedArcId,
  onSelectArcId,
  onUploadArcMarkdown,
  onSyncSection1ToCodex,
  onCreateArc,
  driveBridge,
  onUpdateArcStatus,
  onOpenImportHub,
  onViewArcChapters,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ArcStatus>('all');
  const [expandedEras, setExpandedEras] = useState<Set<string>>(() => new Set());
  const [expandedSection, setExpandedSection] = useState<1 | 2 | 3 | 4 | null>(null);
  const [expandedForeshadow, setExpandedForeshadow] = useState<Set<number>>(() => new Set());
  const [expandedKnowledge, setExpandedKnowledge] = useState<Set<number>>(() => new Set());
  const [expandedBeats, setExpandedBeats] = useState<Set<number>>(() => new Set());
  const [viewMode, setViewMode] = useState<'structured' | 'raw_md'>('structured');
  const [rawDraft, setRawDraft] = useState<string>('');
  const [isSyncingSec1, setIsSyncingSec1] = useState(false);
  const [showNewArcForm, setShowNewArcForm] = useState(false);
  const [newArcCode, setNewArcCode] = useState('05.2');
  const [newArcTitle, setNewArcTitle] = useState('');
  const [newArcEra, setNewArcEra] = useState<string>('Kỷ Nguyên III');
  const [newArcMapMode, setNewArcMapMode] = useState<ArcMapMode>('CHANGE_MAP');
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [drivePickerOpen, setDrivePickerOpen] = useState(false);

  const overwriteFileInputRef = useRef<HTMLInputElement | null>(null);
  const listTopRef = useRef<HTMLDivElement | null>(null);
  const detailRef = useRef<HTMLElement | null>(null);

  const selectedArc = useMemo(
    () => arcs.find((a) => a.id === selectedArcId) ?? arcs[0] ?? null,
    [arcs, selectedArcId],
  );

  // Sync rawDraft when selectedArc changes externally
  useEffect(() => {
    setRawDraft(selectedArc?.raw_md ?? '');
    setViewMode(selectedArc?.parsed_sections?.parser_fallback_used ? 'raw_md' : 'structured');
    setExpandedForeshadow(new Set());
    setExpandedKnowledge(new Set());
    setExpandedBeats(new Set());
    setDrivePickerOpen(false);
    setImportNotice(null);
  }, [selectedArc?.id]);

  // Default expand only the era group containing selectedArc
  useEffect(() => {
    if (!selectedArc?.era) return;
    setExpandedEras((prev) => {
      if (prev.size === 0) return new Set([selectedArc.era]);
      if (prev.has(selectedArc.era)) return prev;
      return new Set([selectedArc.era]);
    });
  }, [selectedArc?.era]);

  const eraSuggestions = useMemo(() => {
    const custom = Array.from(
      new Set(arcs.map((a) => a.era).filter((era) => era && !ERA_ORDER.includes(era))),
    ).sort((a, b) => a.localeCompare(b, 'vi'));
    return [...ERA_ORDER, ...custom];
  }, [arcs]);

  const chapterCountByArc = useMemo(() => {
    const map = new Map<string, number>();
    for (const ch of chapters) {
      map.set(ch.arc_code, (map.get(ch.arc_code) ?? 0) + 1);
    }
    return map;
  }, [chapters]);

  const statusCounts = useMemo(() => {
    const counts: Record<ArcStatus, number> = {
      active: 0,
      draft: 0,
      upcoming: 0,
      completed: 0,
    };
    for (const a of arcs) {
      if (a.status in counts) counts[a.status] += 1;
    }
    return counts;
  }, [arcs]);

  const filteredArcs = useMemo(() => {
    const q = searchQuery.trim();
    return arcs.filter((a) => {
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (!q) return true;
      return (
        includesVietnamese(a.arc_code, q) ||
        includesVietnamese(a.title, q) ||
        includesVietnamese(a.era, q)
      );
    });
  }, [arcs, statusFilter, searchQuery]);

  const erasWithArcs = useMemo(() => {
    const knownSet = new Set<string>(ERA_ORDER);
    const customEras = Array.from(
      new Set(filteredArcs.map((a) => a.era).filter((era) => era && !knownSet.has(era))),
    ).sort((a, b) => a.localeCompare(b, 'vi'));
    const allEras: ArcEra[] = [...ERA_ORDER, ...customEras];
    return allEras
      .map((era) => ({
        era,
        items: filteredArcs.filter((a) => a.era === era),
      }))
      .filter((group) => group.items.length > 0);
  }, [filteredArcs]);

  const isSearching = Boolean(searchQuery.trim());

  const toggleEra = (era: string) => {
    setExpandedEras((prev) => {
      const next = new Set(prev);
      if (next.has(era)) next.delete(era);
      else next.add(era);
      return next;
    });
  };

  const handleSelectArc = (arc: ArcOutlineRecord) => {
    onSelectArcId(arc.id);
    setRawDraft(arc.raw_md);
    setImportNotice(null);
    setDrivePickerOpen(false);
    setExpandedEras((prev) => new Set(prev).add(arc.era));
    window.setTimeout(() => {
      detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  };

  const handleScrollToList = () => {
    listTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleOpenRawMode = () => {
    if (selectedArc) {
      setRawDraft(selectedArc.raw_md);
    }
    setViewMode('raw_md');
  };

  const handleDownloadMd = (arc: ArcOutlineRecord) => {
    const exactMd = getExactRawMarkdownForExport(arc);
    const blob = new Blob([exactMd], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const safeCode = arc.arc_code.replace(/\.$/, '').replace(/[^a-z0-9.]+/gi, '_');
    const safeTitle = arc.title
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/^-+|-+$/g, '');
    link.download = `${safeCode}_${safeTitle || 'sub-arc'}.md`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const commitRawMarkdown = async (rawMd: string, sourceLabel: string) => {
    if (!selectedArc) return;
    const parsed = parseV2ArcMarkdown(rawMd, {
      title: selectedArc.title,
      arc_code: selectedArc.arc_code,
      era: selectedArc.era,
      map_mode: selectedArc.map_mode,
    });

    const updatedArc: ArcOutlineRecord = {
      ...selectedArc,
      title: parsed.title,
      arc_code: selectedArc.arc_code,
      era: parsed.era,
      map_mode: parsed.map_mode,
      raw_md: rawMd,
      parsed_sections: parsed.parsed_sections,
      updated_at: new Date().toISOString(),
    };

    await onUploadArcMarkdown(updatedArc, parsed.warnings);
    setRawDraft(rawMd);
    if (parsed.fallbackUsed) {
      setImportNotice(
        `Đã chụp bản sao lưu (${selectedArc.arc_code}) & lưu nguyên vẹn bản gốc từ ${sourceLabel}. Cấu trúc tự do — Bộ nhớ đệm vẫn hoạt động 100%.`,
      );
    } else if (parsed.warnings.length > 0) {
      setImportNotice(
        `Đã chụp bản sao lưu (${selectedArc.arc_code}) & nạp ${sourceLabel}. Lưu ý: ${parsed.warnings.join(' ')}`,
      );
    } else {
      setImportNotice(
        `Đã chụp bản sao lưu (${selectedArc.arc_code}) & tách gọn 4 mục từ ${sourceLabel}.`,
      );
    }
  };

  const handleOverwriteFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedArc) return;
    try {
      const content = await file.text();
      await commitRawMarkdown(content, `tệp "${file.name}"`);
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveRawInline = async () => {
    if (!selectedArc) return;
    const parsedCheck = parseV2ArcMarkdown(rawDraft, {
      title: selectedArc.title,
      arc_code: selectedArc.arc_code,
      era: selectedArc.era,
      map_mode: selectedArc.map_mode,
    });
    await commitRawMarkdown(rawDraft, 'Khung sửa văn bản gốc');
    setViewMode(parsedCheck.fallbackUsed ? 'raw_md' : 'structured');
  };

  const handleSyncSec1 = async () => {
    if (!selectedArc || isSyncingSec1) return;
    setIsSyncingSec1(true);
    try {
      const res = await onSyncSection1ToCodex(selectedArc);
      setImportNotice(
        `Đã đồng bộ Mục I (${selectedArc.arc_code}): ${res.codexCount} Phục bút → Hồ sơ truyện · ${res.knowledgeCount} mục → Ma trận nhận thức.`,
      );
    } finally {
      setIsSyncingSec1(false);
    }
  };

  const handleCreateNewArcSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEra = newArcEra.trim() || 'Kỷ Nguyên I';
    if (!newArcCode.trim() || !newArcTitle.trim()) return;
    const created = await onCreateArc({
      arc_code: newArcCode.trim(),
      title: newArcTitle.trim(),
      era: trimmedEra as ArcEra,
      map_mode: newArcMapMode,
    });
    if (created) {
      onSelectArcId(created.id);
      setRawDraft(created.raw_md);
      setExpandedEras((prev) => new Set(prev).add(created.era));
      setShowNewArcForm(false);
      setNewArcTitle('');
      setImportNotice(`Đã tạo tiểu chặng độc lập ${created.arc_code} (${created.era}).`);
    }
  };

  const parsed = selectedArc?.parsed_sections;
  const foreshadowRows = parsed?.foreshadowing_table ?? [];
  const knowledgeRows = parsed?.knowledge_matrix_table ?? [];
  const charDeltaItems = parsed?.char_delta_list ?? [];
  const beatRows = parsed?.beat_cluster_table ?? [];
  const exclusiveLaws = parsed?.exclusive_laws ?? [];
  const mapSummary = parsed?.map_summary ?? '';
  const hasSyncableSec1 = foreshadowRows.length > 0 || knowledgeRows.length > 0;
  const hasFallbackWarning =
    Boolean(parsed?.parser_fallback_used) || (parsed?.parse_warnings?.length ?? 0) > 0;
  const mapModeLabel = (m: ArcMapMode) => (m === 'CHANGE_MAP' ? 'Đổi bản đồ' : 'Cùng bản đồ');
  const selectedArcChapterCount = selectedArc ? chapterCountByArc.get(selectedArc.arc_code) ?? 0 : 0;

  return (
    <div className="space-y-4">
      <div ref={listTopRef} className="space-y-3">
        {/* Top CTA Buttons */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowNewArcForm((v) => !v)}
            className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-full sepia:bg-[#C89B54] sepia:text-[#141414] sepia:hover:bg-[#d5a962] dark:bg-[#2563EB] dark:text-white dark:hover:bg-[#1D4ED8] text-xs font-semibold whitespace-nowrap nf-tap cursor-pointer"
          >
            <FolderPlus className="w-4 h-4 shrink-0" />
            <span>Tiểu chặng mới</span>
          </button>
          {onOpenImportHub && (
            <button
              type="button"
              onClick={onOpenImportHub}
              className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-full border sepia:border-[#C89B54]/50 sepia:bg-[#C89B54]/12 sepia:text-[#8C5E1A] dark:border-[#3B82F6]/45 dark:bg-[#3B82F6]/15 dark:text-[#93C5FD] text-xs font-semibold whitespace-nowrap nf-tap cursor-pointer"
            >
              <Upload className="w-4 h-4 shrink-0" />
              <span>Nhập nhiều .md</span>
            </button>
          )}
        </div>

        {/* Create New Arc Form (supports custom Era/Volume/Book names) */}
        {showNewArcForm && (
          <form
            onSubmit={handleCreateNewArcSubmit}
            className="rounded-2xl border sepia:border-[#C89B54]/45 dark:border-[#3B82F6]/45 sepia:bg-[#C89B54]/8 dark:bg-[#1A1A1A] oled:bg-[#141414] p-4 space-y-3"
          >
            <div className="text-xs font-semibold text-[#231B12] dark:text-[#F5F5F5]">
              Tạo Tiểu chặng độc lập (khung chuẩn 4 mục)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                value={newArcCode}
                onChange={(e) => setNewArcCode(e.target.value)}
                placeholder="Mã tiểu chặng (VD: 05.1c, 05.2a)"
                className="min-h-[44px] px-3.5 rounded-xl border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8] dark:border-[#333333] dark:bg-[#141414] oled:bg-black text-xs font-mono text-[#231B12] dark:text-[#F5F5F5]"
                required
              />
              <input
                type="text"
                value={newArcTitle}
                onChange={(e) => setNewArcTitle(e.target.value)}
                placeholder="Tên tiểu chặng (VD: Chặng 1 — Khởi đầu)"
                className="min-h-[44px] px-3.5 rounded-xl border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8] dark:border-[#333333] dark:bg-[#141414] oled:bg-black text-xs text-[#231B12] dark:text-[#F5F5F5]"
                required
              />
              <input
                type="text"
                list="nf-era-suggestions"
                value={newArcEra}
                onChange={(e) => setNewArcEra(e.target.value)}
                placeholder="Tập / Quyển / Kỷ nguyên..."
                aria-label="Tập, Quyển hoặc Kỷ nguyên"
                className="min-h-[44px] px-3.5 rounded-xl border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8] dark:border-[#333333] dark:bg-[#141414] oled:bg-black text-xs text-[#231B12] dark:text-[#F5F5F5]"
              />
              <datalist id="nf-era-suggestions">
                {eraSuggestions.map((era) => (
                  <option key={era} value={era} />
                ))}
              </datalist>
              <select
                value={newArcMapMode}
                onChange={(e) => setNewArcMapMode(e.target.value as ArcMapMode)}
                className="min-h-[44px] px-3.5 rounded-xl border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8] dark:border-[#333333] dark:bg-[#141414] oled:bg-black text-xs text-[#231B12] dark:text-[#F5F5F5]"
              >
                <option value="SAME_MAP">Cùng bản đồ (Giữ nguyên bối cảnh)</option>
                <option value="CHANGE_MAP">Đổi bản đồ (Sang vùng đất mới)</option>
              </select>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNewArcForm(false)}
                className="min-h-[44px] px-4 rounded-xl text-xs text-[#6F5F4B] hover:text-[#231B12] dark:text-[#A1A1AA] nf-tap cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-4 rounded-xl sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#2563EB] dark:text-white text-xs font-semibold sepia:hover:bg-[#D4A359] dark:hover:bg-[#1D4ED8] nf-tap cursor-pointer"
              >
                Tạo Tiểu chặng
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
            placeholder="Tìm mã chặng, tên đại cương hoặc quyển..."
            aria-label="Tìm kiếm đại cương"
            className="flex-1 min-w-0 bg-transparent text-xs text-[#231B12] dark:text-white placeholder:text-[#8E7D67] dark:placeholder:text-[#8E8E93] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Xóa từ khóa tìm đại cương"
              className="w-7 h-7 rounded-full flex items-center justify-center text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Status Filter Chips */}
        <HorizontalChipBar ariaLabel="Lọc đại cương theo trạng thái">
          {(
            [
              { id: 'all', label: 'Tất cả', count: arcs.length },
              { id: 'active', label: 'Đang chạy', count: statusCounts.active },
              { id: 'draft', label: 'Bản nháp', count: statusCounts.draft },
              { id: 'upcoming', label: 'Sắp tới', count: statusCounts.upcoming },
              { id: 'completed', label: 'Đã xong', count: statusCounts.completed },
            ] as const
          ).map((chip) => {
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

        {/* Era Accordion List */}
        {erasWithArcs.length === 0 ? (
          <div className="rounded-2xl border border-dashed sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8]/70 dark:border-[#303030] dark:bg-[#1A1A1A]/60 oled:border-[#2A2A2A] oled:bg-[#121212] p-6 text-center space-y-2.5">
            <div className="mx-auto w-10 h-10 rounded-full sepia:bg-[#C89B54]/14 sepia:text-[#8C5E1A] dark:bg-[#242424] dark:text-[#A1A1AA] flex items-center justify-center">
              <FolderTree className="w-5 h-5" />
            </div>
            <div className="font-display text-sm font-semibold text-[#231B12] dark:text-white">
              {arcs.length === 0 ? 'Chưa có đại cương chặng nào' : 'Không tìm thấy đại cương phù hợp'}
            </div>
            <p className="text-xs text-[#6F5F4B] dark:text-[#A1A1AA]">
              {arcs.length === 0
                ? 'Tạo tiểu chặng mới hoặc nhập hàng loạt tệp đại cương .md.'
                : 'Thử xóa từ khóa hoặc chuyển bộ lọc trạng thái về "Tất cả".'}
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {erasWithArcs.map((group) => {
              const isOpen = isSearching || expandedEras.has(group.era);
              return (
                <div
                  key={group.era}
                  className="rounded-2xl border sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8]/80 dark:border-[#2A2A2A] dark:bg-[#171717] oled:border-[#242424] oled:bg-[#101010] overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => toggleEra(group.era)}
                    aria-expanded={isOpen}
                    className="w-full min-h-[44px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-left nf-tap cursor-pointer"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="text-xs font-bold uppercase tracking-wider text-[#6F5F4B] dark:text-[#A1A1AA] truncate">
                        {group.era}
                      </span>
                      <span className="font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded-full sepia:bg-[#EAE0C8] sepia:text-[#6F5F4B] dark:bg-[#242424] dark:text-[#A1A1AA] shrink-0">
                        {group.items.length}
                      </span>
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#6F5F4B] dark:text-[#A1A1AA] shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {isOpen && (
                    <div className="px-2.5 pb-2.5 pt-1 border-t sepia:border-[#EAE0C8]/70 dark:border-[#242424] oled:border-[#212121] grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {group.items.map((arc) => {
                        const isSelected = selectedArc?.id === arc.id;
                        const count = chapterCountByArc.get(arc.arc_code) ?? 0;
                        const statusMeta = getArcStatusMeta(arc.status);
                        return (
                          <button
                            key={arc.id}
                            type="button"
                            onClick={() => handleSelectArc(arc)}
                            className={`text-left rounded-xl border p-3 nf-tap cursor-pointer transition-colors ${
                              isSelected
                                ? 'sepia:border-[#C89B54] dark:border-[#3B82F6] sepia:bg-[#C89B54]/14 dark:bg-[#3B82F6]/16'
                                : 'sepia:border-[#DFD2B6] sepia:bg-[#F4ECD8]/55 dark:border-[#2E2E2E] dark:bg-[#1E1E1E] oled:border-[#262626] oled:bg-[#161616] sepia:hover:border-[#C89B54]/50 dark:hover:border-[#3B82F6]/50'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 text-xs text-[#6F5F4B] dark:text-[#A1A1AA]">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="font-mono font-semibold text-[#8E5E1E] dark:text-[#60A5FA] shrink-0">
                                  {arc.arc_code}
                                </span>
                                <span
                                  className={`px-1.5 py-0.5 rounded-full border text-[10px] font-semibold whitespace-nowrap ${statusMeta.badgeClass}`}
                                >
                                  {statusMeta.label}
                                </span>
                              </div>
                              <span className="tabular-nums shrink-0 text-[11px]">
                                {count} ch.
                              </span>
                            </div>
                            <div className="mt-1 font-display text-sm font-semibold text-[#231B12] dark:text-[#F5F5F5] truncate">
                              {arc.title}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Selected Arc Detail Panel */}
      {selectedArc && (
        <section
          ref={detailRef}
          className="rounded-3xl border sepia:border-[#C89B54]/40 sepia:bg-[#FAF5E8]/85 dark:border-[#303030] dark:bg-[#181818] oled:border-[#2A2A2A] oled:bg-[#121212] p-4 space-y-3.5"
        >
          {/* Back to list shortcut */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleScrollToList}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 -ml-2 rounded-full text-xs font-medium sepia:text-[#8C5E1A] dark:text-[#93C5FD] hover:bg-black/5 dark:hover:bg-white/10 nf-tap cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              <span>Danh sách đại cương ({arcs.length})</span>
            </button>
            <span className="font-mono tabular-nums text-[11px] text-[#6F5F4B] dark:text-[#A1A1AA]">
              {selectedArc.raw_md.length.toLocaleString('vi-VN')} ký tự
            </span>
          </div>

          <input
            ref={overwriteFileInputRef}
            type="file"
            accept=".md,.markdown,.txt,text/markdown,text/plain"
            onChange={handleOverwriteFilePicked}
            className="hidden"
          />

          {/* Selected Arc Title */}
          <div className="space-y-0.5 min-w-0">
            <h3 className="font-display text-base font-semibold text-[#231B12] dark:text-[#F5F5F5]">
              {selectedArc.arc_code} {selectedArc.title}
            </h3>
            <div className="text-xs text-[#6F5F4B] dark:text-[#A1A1AA]">
              {selectedArc.era} · {mapModeLabel(selectedArc.map_mode)}
            </div>
          </div>

          {/* Phase 2 Overwrite & Export Actions */}
          <HorizontalChipBar ariaLabel="Thao tác đại cương đang chọn">
            <button
              type="button"
              onClick={() => overwriteFileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-full border sepia:border-[#C89B54]/50 sepia:bg-[#C89B54]/12 dark:border-[#3B82F6]/45 dark:bg-[#3B82F6]/16 text-xs font-semibold sepia:text-[#8C5E1A] dark:text-[#93C5FD] nf-tap whitespace-nowrap shrink-0 cursor-pointer"
              title={`Ghi đè nội dung .md vào ${selectedArc.arc_code} (tự chụp sao lưu trước)`}
            >
              <Upload className="w-4 h-4 shrink-0" />
              <span>Ghi đè từ máy (.md)</span>
            </button>
            {driveBridge && (
              <button
                type="button"
                onClick={() => setDrivePickerOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-full border sepia:border-[#DDD0B3] sepia:bg-[#F4ECD8] dark:border-[#2E2E2E] dark:bg-[#212121] oled:border-[#262626] oled:bg-[#171717] text-xs font-medium sepia:text-[#8C5E1A] dark:text-[#60A5FA] nf-tap whitespace-nowrap shrink-0 cursor-pointer"
                title={`Kéo tệp từ Google Drive để ghi đè vào ${selectedArc.arc_code}`}
              >
                <Cloud className="w-4 h-4 shrink-0" />
                <span>Ghi đè từ Drive</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => handleDownloadMd(selectedArc)}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-full border sepia:border-[#DDD0B3] sepia:bg-[#F4ECD8] dark:border-[#2E2E2E] dark:bg-[#212121] oled:border-[#262626] oled:bg-[#171717] text-xs font-medium text-[#5D4E3B] dark:text-[#D4D4D8] nf-tap whitespace-nowrap shrink-0 cursor-pointer"
              title="Tải nguyên văn tệp đại cương .md về thiết bị"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>Tải xuống .md</span>
            </button>
          </HorizontalChipBar>

          {drivePickerOpen && driveBridge && (
            <DriveFilePickerPanel
              open={drivePickerOpen}
              driveBridge={driveBridge}
              title={`Ghi đè vào ${selectedArc.arc_code} từ Google Drive`}
              confirmHint={`Chọn 1 tệp Google Docs hoặc .md để ghi đè nguyên văn vào ${selectedArc.arc_code} (hệ thống tự chụp sao lưu trước).`}
              onClose={() => setDrivePickerOpen(false)}
              onSelectMarkdown={async (file) => {
                await commitRawMarkdown(file.markdown, `Google Drive "${file.name}"`);
              }}
            />
          )}

          {importNotice && (
            <div className="rounded-xl border sepia:border-[#C89B54]/40 dark:border-[#3B82F6]/40 sepia:bg-[#C89B54]/10 dark:bg-[#3B82F6]/15 px-3.5 py-2.5 text-xs text-[#2A2117] dark:text-[#F3F3F3]">
              {importNotice}
            </div>
          )}

          {/* Quick Status Selector */}
          {onUpdateArcStatus && (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {ARC_STATUS_OPTIONS.map((opt) => {
                const isActiveStatus = selectedArc.status === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => void onUpdateArcStatus(selectedArc, opt.id)}
                    className={`min-h-[40px] px-3.5 rounded-full border text-xs font-semibold whitespace-nowrap shrink-0 nf-tap cursor-pointer transition-colors ${
                      isActiveStatus
                        ? opt.badgeClass
                        : 'sepia:border-[#DFD2B6] sepia:bg-[#F4ECD8]/60 sepia:text-[#6F5F4B] dark:border-[#2E2E2E] dark:bg-[#212121] dark:text-[#A1A1AA] oled:border-[#262626] oled:bg-[#171717]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* View Mode Switcher */}
          <div className="grid grid-cols-2 rounded-2xl border sepia:border-[#D5C6A5] sepia:bg-[#EAE0C8] dark:border-[#333333] dark:bg-[#141414] oled:border-[#262626] oled:bg-black p-1">
            <button
              type="button"
              onClick={() => setViewMode('structured')}
              className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 rounded-xl text-xs font-semibold nf-tap cursor-pointer ${
                viewMode === 'structured'
                  ? 'sepia:bg-[#FAF5E8] sepia:text-[#231B12] dark:bg-[#2E2E2E] dark:text-[#F5F5F5] oled:bg-[#2A2A2A] shadow-xs'
                  : 'text-[#6F5F4B] dark:text-[#A1A1AA]'
              }`}
            >
              <Layers className="w-4 h-4" />
              <span>Khung 4 mục</span>
            </button>
            <button
              type="button"
              onClick={handleOpenRawMode}
              className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 rounded-xl text-xs font-semibold nf-tap cursor-pointer ${
                viewMode === 'raw_md'
                  ? 'sepia:bg-[#FAF5E8] sepia:text-[#231B12] dark:bg-[#2E2E2E] dark:text-[#F5F5F5] oled:bg-[#2A2A2A] shadow-xs'
                  : 'text-[#6F5F4B] dark:text-[#A1A1AA]'
              }`}
            >
              <FileText className="w-4 h-4" />
              <span>Đọc toàn văn</span>
            </button>
          </div>

          {hasFallbackWarning && (
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <div className="space-y-0.5">
                <div className="font-semibold">
                  Bảo toàn văn bản gốc · Nội dung giữ nguyên 100% cho Bộ nhớ đệm
                </div>
                <div className="opacity-90">
                  {(parsed?.parse_warnings ?? []).join(' ')}
                </div>
              </div>
            </div>
          )}

          {viewMode === 'raw_md' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <p className="text-[#6F5F4B] dark:text-[#A1A1AA]">
                  Đọc sạch, nhảy mục lục hoặc sửa từng mục — tự động sao lưu trước khi ghi đè.
                </p>
                {rawDraft !== selectedArc.raw_md && (
                  <span className="px-2 py-0.5 rounded-full border border-amber-500/40 bg-amber-500/12 text-[11px] font-semibold text-amber-800 dark:text-amber-300 whitespace-nowrap shrink-0">
                    Có thay đổi chưa lưu
                  </span>
                )}
              </div>
              <CleanMarkdownViewer
                key={selectedArc.id}
                markdown={rawDraft}
                editable
                defaultMode="read"
                onChange={setRawDraft}
                maxHeightClass="max-h-[58vh]"
                editRows={16}
                ariaLabel="Toàn văn đại cương chặng"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setViewMode('structured')}
                  className="min-h-[44px] px-4 rounded-xl border sepia:border-[#D5C6A5] dark:border-[#333333] text-xs font-medium text-[#5D4E3B] dark:text-[#A6ADB9] nf-tap cursor-pointer"
                >
                  Đóng
                </button>
                <button
                  type="button"
                  onClick={handleSaveRawInline}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#2563EB] dark:text-white text-xs font-semibold sepia:hover:bg-[#D4A359] dark:hover:bg-[#1D4ED8] nf-tap cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>Sao lưu &amp; Lưu thay đổi</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {/* SECTION I */}
              <div className="rounded-2xl border sepia:border-[#DFD2B6] sepia:bg-[#F4ECD8]/55 dark:border-[#2E2E2E] dark:bg-[#1F1F1F] oled:border-[#2A2A2A] oled:bg-[#161616] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setExpandedSection(expandedSection === 1 ? null : 1)}
                  className="w-full min-h-[50px] px-4 py-3 flex items-center justify-between text-left nf-tap cursor-pointer"
                >
                  <div>
                    <div className="text-xs font-semibold text-[#231B12] dark:text-[#F3F3F3]">
                      I. Sổ Phục Bút (F-xxx) &amp; Ma Trận Nhận Thức
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-[#6F5F4B] dark:text-[#A1A1AA] mt-0.5">
                      {foreshadowRows.length} phục bút · {knowledgeRows.length} mục nhận thức
                    </div>
                  </div>
                  {expandedSection === 1 ? (
                    <ChevronDown className="w-4 h-4 text-[#6F5F4B] dark:text-[#A1A1AA] shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-[#6F5F4B] dark:text-[#A1A1AA] shrink-0" />
                  )}
                </button>

                {expandedSection === 1 && (
                  <div className="px-4 pb-4 pt-2 border-t sepia:border-[#EAE0C8] dark:border-[#2A2A2A] space-y-3.5">
                    {hasSyncableSec1 && (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl border sepia:border-[#C89B54]/35 dark:border-[#3B82F6]/35 sepia:bg-[#C89B54]/10 dark:bg-[#3B82F6]/15 p-3">
                        <span className="text-xs text-[#5D4E3B] dark:text-[#D4D4D8]">
                          Đồng bộ 1 chạm bảng Mục I vào Hồ sơ truyện &amp; Ma trận nhận thức (không ghi đè dữ liệu cũ).
                        </span>
                        <button
                          type="button"
                          onClick={handleSyncSec1}
                          disabled={isSyncingSec1}
                          className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-xl sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] dark:text-white text-xs font-semibold disabled:opacity-60 nf-tap shrink-0 cursor-pointer"
                        >
                          <RefreshCw className={`w-4 h-4 ${isSyncingSec1 ? 'animate-spin' : ''}`} />
                          <span>
                            Đồng bộ {foreshadowRows.length} phục bút · {knowledgeRows.length} nhận thức
                          </span>
                        </button>
                      </div>
                    )}

                    {foreshadowRows.length > 0 && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400 dark:text-[#9E9E9E]">
                            Bảng Phục Bút (F-xxx)
                          </div>
                          {foreshadowRows.length >= 2 && (
                            <button
                              type="button"
                              onClick={() => {
                                setExpandedForeshadow((prev) =>
                                  prev.size >= foreshadowRows.length
                                    ? new Set()
                                    : new Set(foreshadowRows.map((_, i) => i)),
                                );
                              }}
                              className="min-h-[30px] px-2.5 rounded-full border sepia:border-[#DDD0B3] sepia:bg-[#FFFCF4] sepia:text-[#8C5E1A] dark:border-[#333333] dark:bg-[#242424] dark:text-[#93C5FD] text-[10.5px] font-semibold whitespace-nowrap nf-tap cursor-pointer"
                            >
                              {expandedForeshadow.size >= foreshadowRows.length
                                ? 'Thu gọn'
                                : 'Mở hết'}
                            </button>
                          )}
                        </div>
                        <div className="space-y-2">
                          {foreshadowRows.map((row, idx) => {
                            const isOpen = expandedForeshadow.has(idx);
                            return (
                              <div
                                key={`${row.code}-${idx}`}
                                className="rounded-xl border sepia:border-[#DFD2B6] sepia:bg-[#FFFCF4] dark:border-[#2E2E2E] dark:bg-[#171717] oled:border-[#262626] oled:bg-[#111111] overflow-hidden"
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedForeshadow((prev) => {
                                      const next = new Set(prev);
                                      if (next.has(idx)) next.delete(idx);
                                      else next.add(idx);
                                      return next;
                                    })
                                  }
                                  aria-expanded={isOpen}
                                  className="w-full min-h-[44px] px-3 py-2.5 text-left space-y-1.5 nf-tap cursor-pointer"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                      <span className="font-mono text-xs font-semibold text-[#9A6B26] dark:text-[#60A5FA] whitespace-nowrap">
                                        {row.code}
                                      </span>
                                      {row.status && (
                                        <span className="px-2 py-0.5 rounded-full border sepia:border-[#DDD0B3] sepia:bg-[#F1E8D2] sepia:text-[#5D4E3B] dark:border-[#333333] dark:bg-[#242424] dark:text-[#D4D4D8] font-mono text-[10px] truncate max-w-[140px]">
                                          {row.status}
                                        </span>
                                      )}
                                      {row.target && (
                                        <span className="font-mono text-[10px] text-[#6F5F4B] dark:text-[#A1A1AA] truncate max-w-[90px]">
                                          → {row.target}
                                        </span>
                                      )}
                                    </div>
                                    <ChevronDown
                                      className={`w-4 h-4 text-[#6F5F4B] dark:text-[#A1A1AA] shrink-0 transition-transform duration-150 ${
                                        isOpen ? 'rotate-180' : ''
                                      }`}
                                    />
                                  </div>
                                  <p
                                    className={`text-xs leading-relaxed text-[#2A2117] dark:text-[#E5E5E5] break-words ${
                                      isOpen ? '' : 'line-clamp-2'
                                    }`}
                                  >
                                    {row.summary}
                                  </p>
                                </button>
                                {isOpen && (row.status || row.target) && (
                                  <div className="px-3 pb-2.5 pt-2 border-t sepia:border-[#EAE0C8] dark:border-[#242424] flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-mono text-[#6F5F4B] dark:text-[#A1A1AA]">
                                    <span>Trạng thái: {row.status || '—'}</span>
                                    <span>Mốc giải: {row.target || '—'}</span>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {knowledgeRows.length > 0 && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400 dark:text-[#9E9E9E]">
                            Ma Trận Nhận Thức (Ai biết / Chưa biết)
                          </div>
                          {knowledgeRows.length >= 2 && (
                            <button
                              type="button"
                              onClick={() => {
                                setExpandedKnowledge((prev) =>
                                  prev.size >= knowledgeRows.length
                                    ? new Set()
                                    : new Set(knowledgeRows.map((_, i) => i)),
                                );
                              }}
                              className="min-h-[30px] px-2.5 rounded-full border sepia:border-[#DDD0B3] sepia:bg-[#FFFCF4] sepia:text-[#8C5E1A] dark:border-[#333333] dark:bg-[#242424] dark:text-[#93C5FD] text-[10.5px] font-semibold whitespace-nowrap nf-tap cursor-pointer"
                            >
                              {expandedKnowledge.size >= knowledgeRows.length
                                ? 'Thu gọn'
                                : 'Mở hết'}
                            </button>
                          )}
                        </div>
                        <div className="space-y-2">
                          {knowledgeRows.map((row, idx) => {
                            const isOpen = expandedKnowledge.has(idx);
                            return (
                              <div
                                key={`${row.secret_code}-${idx}`}
                                className="rounded-xl border sepia:border-[#DFD2B6] sepia:bg-[#FFFCF4] dark:border-[#2E2E2E] dark:bg-[#171717] oled:border-[#262626] oled:bg-[#111111] overflow-hidden"
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedKnowledge((prev) => {
                                      const next = new Set(prev);
                                      if (next.has(idx)) next.delete(idx);
                                      else next.add(idx);
                                      return next;
                                    })
                                  }
                                  aria-expanded={isOpen}
                                  className="w-full min-h-[44px] px-3 py-2.5 text-left space-y-1.5 nf-tap cursor-pointer"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                      <span className="font-mono text-xs font-semibold text-[#9A6B26] dark:text-[#60A5FA] break-all">
                                        {row.secret_code}
                                      </span>
                                      <span className="px-2 py-0.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                                        Đã biết
                                      </span>
                                      {row.unknown_to_raw && (
                                        <span className="px-2 py-0.5 rounded-full border border-amber-500/35 bg-amber-500/10 text-[10px] font-semibold text-amber-800 dark:text-amber-300 whitespace-nowrap">
                                          Cấm lộ
                                        </span>
                                      )}
                                    </div>
                                    <ChevronDown
                                      className={`w-4 h-4 text-[#6F5F4B] dark:text-[#A1A1AA] shrink-0 transition-transform duration-150 ${
                                        isOpen ? 'rotate-180' : ''
                                      }`}
                                    />
                                  </div>
                                  <p
                                    className={`text-xs leading-relaxed text-[#2A2117] dark:text-[#E5E5E5] break-words ${
                                      isOpen ? '' : 'line-clamp-2'
                                    }`}
                                  >
                                    {row.fact_summary}
                                  </p>
                                </button>
                                {isOpen && (
                                  <div className="px-3 pb-3 pt-2 border-t sepia:border-[#EAE0C8] dark:border-[#242424] space-y-2 text-xs">
                                    <div className="space-y-0.5">
                                      <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#6F5F4B] dark:text-[#9E9E9E]">
                                        Sự thật cốt lõi
                                      </div>
                                      <div className="leading-relaxed text-[#2A2117] dark:text-[#E5E5E5] break-words">
                                        {row.fact_summary || '—'}
                                      </div>
                                    </div>
                                    <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/8 px-2.5 py-2 space-y-0.5">
                                      <div className="text-[10.5px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                                        ĐÃ BIẾT
                                      </div>
                                      <div className="text-[11.5px] leading-relaxed text-emerald-900 dark:text-emerald-200 break-words">
                                        {row.known_by_raw || '—'}
                                      </div>
                                    </div>
                                    <div className="rounded-lg border border-amber-500/30 bg-amber-500/8 px-2.5 py-2 space-y-0.5">
                                      <div className="text-[10.5px] font-semibold uppercase tracking-wider text-amber-800 dark:text-amber-400">
                                        CHƯA BIẾT / CẤM LỘ
                                      </div>
                                      <div className="text-[11.5px] leading-relaxed text-amber-900 dark:text-amber-200 break-words">
                                        {row.unknown_to_raw || '—'}
                                      </div>
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {foreshadowRows.length === 0 && knowledgeRows.length === 0 && (
                      <div className="text-xs leading-relaxed text-neutral-600 dark:text-[#A6ADB9] whitespace-pre-wrap">
                        {parsed?.sec1_foreshadowing || '—'}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* SECTION II */}
              <div className="rounded-2xl border sepia:border-[#DFD2B6] dark:border-[#2E2E2E] sepia:bg-[#F4ECD8]/55 oled:bg-[#161616] dark:bg-[#1F1F1F] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setExpandedSection(expandedSection === 2 ? null : 2)}
                  className="w-full min-h-[46px] px-4 py-2.5 flex items-center justify-between text-left nf-tap cursor-pointer"
                >
                  <div>
                    <div className="text-xs font-semibold text-neutral-900 dark:text-[#F3F3F3]">
                      II. Biến động nhân vật trong chặng
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-neutral-500 dark:text-[#A1A1AA]">
                      {charDeltaItems.length} nhân vật hoạt động
                    </div>
                  </div>
                  {expandedSection === 2 ? (
                    <ChevronDown className="w-4 h-4 text-neutral-400 shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
                  )}
                </button>
                {expandedSection === 2 && (
                  <div className="px-4 pb-4 pt-2 border-t sepia:border-[#EAE0C8] dark:border-[#2A2A2A] space-y-2">
                    {charDeltaItems.length > 0 ? (
                      charDeltaItems.map((item, idx) => (
                        <div
                          key={`${item.entity_code}-${idx}`}
                          className="rounded-xl border border-neutral-100 dark:border-[#2E2E2E] bg-neutral-50/60 dark:bg-[#242424] px-3 py-2 text-xs leading-relaxed"
                        >
                          <span className="font-mono font-semibold text-[#9A6B26] dark:text-[#60A5FA] mr-2">
                            {item.entity_code === 'NOTE' ? '•' : item.entity_code}
                          </span>
                          <span className="text-neutral-700 dark:text-[#D4D4D8]">{item.delta}</span>
                        </div>
                      ))
                    ) : (
                      <div className="text-xs text-neutral-600 dark:text-[#A6ADB9] whitespace-pre-wrap">
                        {parsed?.sec2_char_delta || '—'}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* SECTION III */}
              <div className="rounded-2xl border sepia:border-[#DFD2B6] dark:border-[#2E2E2E] sepia:bg-[#F4ECD8]/55 oled:bg-[#161616] dark:bg-[#1F1F1F] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setExpandedSection(expandedSection === 3 ? null : 3)}
                  className="w-full min-h-[46px] px-4 py-2.5 flex items-center justify-between text-left nf-tap cursor-pointer"
                >
                  <div>
                    <div className="text-xs font-semibold text-neutral-900 dark:text-[#F3F3F3]">
                      III. Bảng Cụm Nhịp Chi Tiết (4 cột)
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-neutral-500 dark:text-[#A1A1AA]">
                      {beatRows.length} cụm nhịp · ký hiệu [»] [◎] || · T1–T4
                    </div>
                  </div>
                  {expandedSection === 3 ? (
                    <ChevronDown className="w-4 h-4 text-neutral-400 shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
                  )}
                </button>
                {expandedSection === 3 && (
                  <div className="px-4 pb-4 pt-2 border-t sepia:border-[#EAE0C8] dark:border-[#2A2A2A] space-y-2">
                    {beatRows.length > 0 ? (
                      <>
                        {beatRows.length >= 2 && (
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() => {
                                setExpandedBeats((prev) =>
                                  prev.size >= beatRows.length
                                    ? new Set()
                                    : new Set(beatRows.map((_, i) => i)),
                                );
                              }}
                              className="min-h-[30px] px-2.5 rounded-full border sepia:border-[#DDD0B3] sepia:bg-[#FFFCF4] sepia:text-[#8C5E1A] dark:border-[#333333] dark:bg-[#242424] dark:text-[#93C5FD] text-[10.5px] font-semibold whitespace-nowrap nf-tap cursor-pointer"
                            >
                              {expandedBeats.size >= beatRows.length ? 'Thu gọn' : 'Mở hết'}
                            </button>
                          </div>
                        )}
                        <div className="space-y-2">
                          {beatRows.map((row, idx) => {
                            const isOpen = expandedBeats.has(idx);
                            return (
                              <div
                                key={`${row.cluster_id}-${idx}`}
                                className="rounded-xl border sepia:border-[#DFD2B6] sepia:bg-[#FFFCF4] dark:border-[#2E2E2E] dark:bg-[#171717] oled:border-[#262626] oled:bg-[#111111] overflow-hidden"
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedBeats((prev) => {
                                      const next = new Set(prev);
                                      if (next.has(idx)) next.delete(idx);
                                      else next.add(idx);
                                      return next;
                                    })
                                  }
                                  aria-expanded={isOpen}
                                  className="w-full min-h-[44px] px-3 py-2.5 text-left space-y-1.5 nf-tap cursor-pointer"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                      <span className="font-mono text-xs font-semibold text-[#9A6B26] dark:text-[#60A5FA] whitespace-nowrap">
                                        {row.cluster_id}
                                      </span>
                                      {row.status && (
                                        <span className="px-2 py-0.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 truncate max-w-[140px]">
                                          {row.status}
                                        </span>
                                      )}
                                      {row.tone_tags.length > 0 && (
                                        <span className="px-2 py-0.5 rounded-full border sepia:border-[#DDD0B3] sepia:bg-[#F1E8D2] sepia:text-[#5D4E3B] dark:border-[#333333] dark:bg-[#242424] dark:text-[#D4D4D8] font-mono text-[10px] whitespace-nowrap">
                                          {row.tone_tags.join(' · ')}
                                        </span>
                                      )}
                                    </div>
                                    <ChevronDown
                                      className={`w-4 h-4 text-[#6F5F4B] dark:text-[#A1A1AA] shrink-0 transition-transform duration-150 ${
                                        isOpen ? 'rotate-180' : ''
                                      }`}
                                    />
                                  </div>
                                  <p
                                    className={`text-xs leading-relaxed text-[#2A2117] dark:text-[#E5E5E5] break-words ${
                                      isOpen ? '' : 'line-clamp-2'
                                    }`}
                                  >
                                    {row.pacing_markers.length > 0 &&
                                      !row.summary.trimStart().startsWith(row.pacing_markers[0]) && (
                                        <span className="font-mono text-[11px] font-semibold text-[#9A6B26] dark:text-[#60A5FA] mr-1.5">
                                          {row.pacing_markers.join(' ')}
                                        </span>
                                      )}
                                    <span>{row.summary}</span>
                                  </p>
                                </button>
                                {isOpen && (row.hook || row.pov_blindspot) && (
                                  <div className="px-3 pb-3 pt-2 border-t sepia:border-[#EAE0C8] dark:border-[#242424] space-y-2 text-xs">
                                    {row.hook && (
                                      <div className="space-y-0.5">
                                        <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#6F5F4B] dark:text-[#9E9E9E]">
                                          Móc câu (Hook)
                                        </div>
                                        <div className="leading-relaxed text-[#2A2117] dark:text-[#E5E5E5] break-words">
                                          {row.hook}
                                        </div>
                                      </div>
                                    )}
                                    {row.pov_blindspot && (
                                      <div className="rounded-lg border border-amber-500/30 bg-amber-500/8 px-2.5 py-2 flex items-start gap-1.5 text-[11px] text-amber-800 dark:text-amber-300">
                                        <EyeOff className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                        <span className="font-mono break-words leading-relaxed">
                                          {row.pov_blindspot}
                                        </span>
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </>
                    ) : (
                      <div className="text-xs text-neutral-500">—</div>
                    )}
                  </div>
                )}
              </div>

              {/* SECTION IV */}
              <div className="rounded-2xl border sepia:border-[#DFD2B6] dark:border-[#2E2E2E] sepia:bg-[#F4ECD8]/55 oled:bg-[#161616] dark:bg-[#1F1F1F] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setExpandedSection(expandedSection === 4 ? null : 4)}
                  className="w-full min-h-[46px] px-4 py-2.5 flex items-center justify-between text-left nf-tap cursor-pointer"
                >
                  <div>
                    <div className="text-xs font-semibold text-neutral-900 dark:text-[#F3F3F3]">
                      IV. Tóm tắt Bản đồ &amp; Kho Luật Độc Quyền Chặng ([W1], [W2]...)
                    </div>
                    <div className="text-[11px] tabular-nums text-neutral-500 dark:text-[#A1A1AA]">
                      {exclusiveLaws.length} quy luật đặc thù · {mapModeLabel(selectedArc.map_mode)}
                    </div>
                  </div>
                  {expandedSection === 4 ? (
                    <ChevronDown className="w-4 h-4 text-neutral-400 shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
                  )}
                </button>
                {expandedSection === 4 && (
                  <div className="px-4 pb-4 pt-2 border-t sepia:border-[#EAE0C8] dark:border-[#2A2A2A] space-y-3">
                    {mapSummary && (
                      <div className="rounded-xl border border-neutral-100 dark:border-[#2E2E2E] bg-neutral-50/70 dark:bg-[#242424] p-3 text-xs leading-relaxed text-neutral-700 dark:text-[#D4D4D8] whitespace-pre-line">
                        {mapSummary}
                      </div>
                    )}
                    {exclusiveLaws.length > 0 ? (
                      <div className="space-y-2">
                        {exclusiveLaws.map((law, idx) => (
                          <div
                            key={`${law.code}-${idx}`}
                            className="rounded-xl border border-neutral-200/80 dark:border-[#2E2E2E] px-3 py-2.5 text-xs space-y-0.5"
                          >
                            <div className="flex items-center gap-2">
                              <ShieldAlert className="w-3.5 h-3.5 sepia:text-[#8C5E1A] dark:text-[#60A5FA] shrink-0" />
                              <span className="font-mono font-semibold text-[#9A6B26] dark:text-[#60A5FA]">
                                [{law.code.replace(/^\[|\]$/g, '')}]
                              </span>
                              <span className="font-semibold text-neutral-900 dark:text-[#F5F5F5]">
                                {law.title.replace(
                                  new RegExp(`^\\[?${law.code.replace(/^\[|\]$/g, '')}\\]?\\s*`),
                                  '',
                                )}
                              </span>
                            </div>
                            <p className="text-neutral-600 dark:text-[#A6ADB9] pl-5.5 leading-relaxed">
                              {law.rule}
                            </p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <ul className="space-y-1.5 list-disc pl-4 text-xs text-neutral-600 dark:text-[#A6ADB9]">
                        {(parsed?.sec4_map_and_laws ?? []).map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Cross-tab Link to Chapters */}
          {onViewArcChapters && (
            <button
              type="button"
              onClick={() => onViewArcChapters(selectedArc.arc_code)}
              className="w-full min-h-[44px] px-4 rounded-xl border sepia:border-[#C89B54]/45 sepia:bg-[#C89B54]/10 sepia:text-[#8C5E1A] dark:border-[#3B82F6]/45 dark:bg-[#3B82F6]/14 dark:text-[#93C5FD] text-xs font-semibold flex items-center justify-center gap-1.5 nf-tap cursor-pointer"
            >
              <span>Xem {selectedArcChapterCount} chương thuộc chặng này →</span>
            </button>
          )}
        </section>
      )}
    </div>
  );
};
