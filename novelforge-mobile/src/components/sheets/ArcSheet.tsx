import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Code2,
  Download,
  Edit3,
  EyeOff,
  FilePlus2,
  FolderPlus,
  FolderTree,
  Layers,
  Lock,
  RefreshCw,
  Save,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import {
  getExactRawMarkdownForExport,
  parseV2ArcMarkdown,
} from '../../engines/markdownArcParser';
import type {
  ArcEra,
  ArcMapMode,
  ArcOutlineRecord,
  ChapterRecord,
} from '../../types/database';
import { HorizontalChipBar } from '../ui/MobilePrimitives';

interface ArcSheetProps {
  arcs: ArcOutlineRecord[];
  chapters: ChapterRecord[];
  activeChapterId: string;
  onSelectChapter: (chapterId: string) => void;
  onCreateChapter: (arcCode: string, customTitle?: string) => Promise<void>;
  onRenameChapter?: (chapterId: string, newTitle: string) => Promise<void>;
  onDeleteChapter?: (chapterId: string) => Promise<void>;
  onAssignChapterArc?: (chapterId: string, arcCode: string) => Promise<void>;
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
}

const ERA_ORDER: ArcEra[] = ['Kỷ Nguyên I', 'Kỷ Nguyên II', 'Kỷ Nguyên III'];

export const ArcSheet: React.FC<ArcSheetProps> = ({
  arcs,
  chapters,
  activeChapterId,
  onSelectChapter,
  onCreateChapter,
  onRenameChapter,
  onDeleteChapter,
  onAssignChapterArc,
  onUploadArcMarkdown,
  onSyncSection1ToCodex,
  onCreateArc,
}) => {
  const [selectedArcId, setSelectedArcId] = useState<string>(
    arcs.find((a) => a.status === 'active')?.id ?? arcs[0]?.id ?? '',
  );
  const [expandedSection, setExpandedSection] = useState<1 | 2 | 3 | 4 | null>(null);
  const [viewMode, setViewMode] = useState<'structured' | 'raw_md'>('structured');
  const [rawDraft, setRawDraft] = useState<string>('');
  const [isSyncingSec1, setIsSyncingSec1] = useState(false);
  const [showNewArcForm, setShowNewArcForm] = useState(false);
  const [newArcCode, setNewArcCode] = useState('05.2');
  const [newArcTitle, setNewArcTitle] = useState('');
  const [newArcEra, setNewArcEra] = useState<ArcEra>('Kỷ Nguyên III');
  const [newArcMapMode, setNewArcMapMode] = useState<ArcMapMode>('CHANGE_MAP');
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [showNewChapterInput, setShowNewChapterInput] = useState(false);
  const [newChapterTitle, setNewChapterTitle] = useState('');
  const [editingChapterId, setEditingChapterId] = useState<string | null>(null);
  const [editingChapterTitle, setEditingChapterTitle] = useState('');
  const [confirmDeleteChapterId, setConfirmDeleteChapterId] = useState<string | null>(null);

  const selectedArc = useMemo(
    () => arcs.find((a) => a.id === selectedArcId) ?? arcs[0] ?? null,
    [arcs, selectedArcId],
  );

  useEffect(() => {
    if (arcs.length === 0) {
      if (selectedArcId !== '') setSelectedArcId('');
      setViewMode('structured');
      setImportNotice(null);
      setEditingChapterId(null);
      setConfirmDeleteChapterId(null);
      return;
    }
    const stillExists = arcs.some((a) => a.id === selectedArcId);
    if (!stillExists) {
      const nextArcId = arcs.find((a) => a.status === 'active')?.id ?? arcs[0].id;
      setSelectedArcId(nextArcId);
      setViewMode('structured');
      setImportNotice(null);
      setEditingChapterId(null);
      setConfirmDeleteChapterId(null);
    }
  }, [arcs, selectedArcId]);

  const erasWithArcs = useMemo(() => {
    return ERA_ORDER.map((era) => ({
      era,
      items: arcs.filter((a) => a.era === era),
    })).filter((group) => group.items.length > 0);
  }, [arcs]);

  const unassignedChapters = useMemo(() => {
    const arcCodeSet = new Set(arcs.map((a) => a.arc_code));
    return chapters
      .filter((c) => !arcCodeSet.has(c.arc_code))
      .sort((a, b) => b.chapter_num - a.chapter_num);
  }, [arcs, chapters]);

  const handleSelectArc = (arc: ArcOutlineRecord) => {
    setSelectedArcId(arc.id);
    setRawDraft(arc.raw_md);
    setImportNotice(null);
  };

  const handleOpenRawMode = () => {
    if (selectedArc) {
      setRawDraft(selectedArc.raw_md);
    }
    setViewMode('raw_md');
  };

  /**
   * Section 6 Export .md: Downloads exact `raw_md` verbatim directly to device storage.
   */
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

  /**
   * Section 6 Import / Overwrite .md:
   * 1. Auto-creates `backup_snapshots` (`pre_upload_{arc_code}`) containing previous `raw_md` (handled in App).
   * 2. Overwrites `raw_md` verbatim.
   * 3. Runs resilient V2 4-section Markdown parser.
   * 4. Parser Fallback Guarantee: even on deviated structure, `raw_md` remains 100% intact for Layer 1 Cache.
   */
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
      arc_code: parsed.arc_code,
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
        `Đã chụp bản sao lưu trước khi tải lên (${selectedArc.arc_code}) & lưu nguyên vẹn bản gốc từ ${sourceLabel}. Cấu trúc tự do — Bộ nhớ đệm vẫn hoạt động 100% bình thường.`,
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

  const handleSaveRawInline = async () => {
    if (!selectedArc) return;
    await commitRawMarkdown(rawDraft, 'Khung sửa văn bản gốc');
    setViewMode('structured');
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
    if (!newArcCode.trim() || !newArcTitle.trim()) return;
    const created = await onCreateArc({
      arc_code: newArcCode.trim(),
      title: newArcTitle.trim(),
      era: newArcEra,
      map_mode: newArcMapMode,
    });
    if (created) {
      setSelectedArcId(created.id);
      setRawDraft(created.raw_md);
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

  return (
    <div className="space-y-5">
      {/* Era Tree & Sub-Arc Switcher */}
      <section className="space-y-3">
        <div className="flex items-center gap-2 text-xs font-medium text-[#6F5F4B] dark:text-[#A1A1AA]">
          <FolderTree className="w-4 h-4 sepia:text-[#C89B54] dark:text-[#60A5FA] shrink-0" />
          <span className="truncate">Đại cương Chặng &amp; Tiểu chặng · 03. / 05.1a / 05.1b / 10.</span>
        </div>

        <HorizontalChipBar ariaLabel="Thao tác đại cương chặng">
          <button
            type="button"
            onClick={() => setShowNewArcForm((v) => !v)}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-full border sepia:border-[#DDD0B3] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#212121] oled:border-[#262626] oled:bg-[#171717] text-xs font-medium text-[#231B12] dark:text-[#F3F3F3] sepia:hover:border-[#C89B54] dark:hover:border-[#4A4A4A] nf-tap whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FolderPlus className="w-4 h-4 shrink-0 sepia:text-[#8C5E1A] dark:text-[#60A5FA]" />
            <span>Tiểu chặng mới</span>
          </button>
          {selectedArc && (
            <button
              type="button"
              onClick={() => handleDownloadMd(selectedArc)}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-full border sepia:border-[#DDD0B3] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#212121] oled:border-[#262626] oled:bg-[#171717] text-xs font-medium text-[#5D4E3B] dark:text-[#D4D4D8] sepia:hover:border-[#C89B54] dark:hover:border-[#4A4A4A] nf-tap whitespace-nowrap shrink-0 cursor-pointer"
              title="Tải nguyên văn tệp đại cương .md về thiết bị"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>Tải xuống .md</span>
            </button>
          )}
        </HorizontalChipBar>

        {/* Create new independent Sub-Arc */}
        {showNewArcForm && (
          <form
            onSubmit={handleCreateNewArcSubmit}
            className="rounded-2xl border sepia:border-[#C89B54]/45 dark:border-[#3B82F6]/45 sepia:bg-[#C89B54]/8 dark:bg-[#1A1A1A] p-4 space-y-3"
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
              <select
                value={newArcEra}
                onChange={(e) => setNewArcEra(e.target.value as ArcEra)}
                className="min-h-[44px] px-3.5 rounded-xl border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8] dark:border-[#333333] dark:bg-[#141414] oled:bg-black text-xs text-[#231B12] dark:text-[#F5F5F5]"
              >
                {ERA_ORDER.map((era) => (
                  <option key={era} value={era}>
                    {era}
                  </option>
                ))}
              </select>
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
                className="min-h-[44px] px-4 rounded-xl sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#3B82F6] dark:text-white text-xs font-semibold sepia:hover:bg-[#D4A359] dark:hover:bg-[#2563EB] nf-tap cursor-pointer"
              >
                Tạo Tiểu chặng
              </button>
            </div>
          </form>
        )}

        {importNotice && (
          <div className="rounded-xl border sepia:border-[#C89B54]/40 dark:border-[#3B82F6]/40 sepia:bg-[#C89B54]/10 dark:bg-[#3B82F6]/15 px-3.5 py-2.5 text-xs text-[#2A2117] dark:text-[#F3F3F3]">
            {importNotice}
          </div>
        )}

        <div className="space-y-3">
          {erasWithArcs.map((group) => (
            <div key={group.era} className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6F5F4B] dark:text-[#9E9E9E]">
                {group.era}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {group.items.map((arc) => {
                  const isSelected = selectedArc?.id === arc.id;
                  const arcChapters = chapters.filter((c) => c.arc_code === arc.arc_code);
                  return (
                    <button
                      key={arc.id}
                      type="button"
                      onClick={() => handleSelectArc(arc)}
                      className={`text-left rounded-2xl border p-3.5 nf-tap cursor-pointer ${
                        isSelected
                          ? 'sepia:border-[#C89B54] dark:border-[#3B82F6] sepia:bg-[#C89B54]/14 dark:bg-[#3B82F6]/16'
                          : 'sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] oled:border-[#2A2A2A] oled:bg-[#141414] sepia:hover:border-[#C89B54]/50 dark:hover:border-[#3B82F6]/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs text-[#6F5F4B] dark:text-[#A1A1AA]">
                        <span className="font-mono font-semibold text-[#8E5E1E] dark:text-[#60A5FA]">
                          {arc.arc_code}
                        </span>
                        <span className="tabular-nums">
                          {mapModeLabel(arc.map_mode)} · {arcChapters.length} chương
                        </span>
                      </div>
                      <div className="mt-1 font-display text-sm font-semibold text-[#231B12] dark:text-[#F5F5F5] truncate">
                        {arc.title}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Selected Arc Header + Mode Switcher */}
      {selectedArc && (
        <section className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="min-w-0">
              <h3 className="font-display text-base font-semibold text-[#231B12] dark:text-[#F5F5F5] truncate">
                {selectedArc.arc_code} {selectedArc.title}
              </h3>
              <div className="text-xs text-[#6F5F4B] dark:text-[#A1A1AA]">
                {selectedArc.era} · {mapModeLabel(selectedArc.map_mode)} ·{' '}
                {selectedArc.raw_md.length.toLocaleString('vi-VN')} ký tự
              </div>
            </div>
            <div className="grid grid-cols-2 rounded-2xl border sepia:border-[#D5C6A5] sepia:bg-[#EAE0C8] dark:border-[#333333] dark:bg-[#1A1A1A] oled:border-[#262626] oled:bg-[#121212] p-1">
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
                <Code2 className="w-4 h-4" />
                <span>Bản gốc .md</span>
              </button>
            </div>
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
            <div className="rounded-2xl border sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] oled:border-[#2A2A2A] oled:bg-[#141414] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs text-[#6F5F4B] dark:text-[#A1A1AA]">
                <span>
                  Chỉnh sửa trực tiếp văn bản đại cương gốc — tự động chụp bản sao lưu vào Kho sao lưu trước khi ghi đè.
                </span>
              </div>
              <textarea
                value={rawDraft}
                onChange={(e) => setRawDraft(e.target.value)}
                rows={16}
                spellCheck={false}
                className="w-full rounded-xl border sepia:border-[#D5C6A5] sepia:bg-[#F4ECD8] dark:border-[#333333] dark:bg-[#141414] oled:bg-black p-3 font-mono text-xs leading-relaxed text-[#231B12] dark:text-[#ECECEC] focus:outline-none sepia:focus:border-[#C89B54] dark:focus:border-[#3B82F6]"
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
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#3B82F6] dark:text-white text-xs font-semibold sepia:hover:bg-[#D4A359] dark:hover:bg-[#2563EB] nf-tap cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>Sao lưu &amp; Lưu bản gốc</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {/* SECTION I: Foreshadowing Table + Knowledge Matrix Table + 1-Tap Sync */}
              <div className="rounded-2xl border sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] oled:border-[#2A2A2A] oled:bg-[#141414] overflow-hidden">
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
                  <div className="px-4 pb-4 pt-2 border-t sepia:border-[#EAE0C8] dark:border-[#242424] space-y-3.5">
                    {hasSyncableSec1 && (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl border sepia:border-[#C89B54]/35 dark:border-[#3B82F6]/35 sepia:bg-[#C89B54]/10 dark:bg-[#3B82F6]/15 p-3">
                        <span className="text-xs text-[#5D4E3B] dark:text-[#D4D4D8]">
                          Đồng bộ 1 chạm bảng Mục I vào Hồ sơ truyện &amp; Ma trận nhận thức (không ghi đè dữ liệu cũ).
                        </span>
                        <button
                          type="button"
                          onClick={handleSyncSec1}
                          disabled={isSyncingSec1}
                          className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-xl sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#3B82F6] dark:text-white text-xs font-semibold sepia:hover:bg-[#D4A359] dark:hover:bg-[#2563EB] disabled:opacity-60 nf-tap shrink-0 cursor-pointer"
                        >
                          <RefreshCw className={`w-4 h-4 ${isSyncingSec1 ? 'animate-spin' : ''}`} />
                          <span>
                            Đồng bộ {foreshadowRows.length} phục bút · {knowledgeRows.length} nhận thức
                          </span>
                        </button>
                      </div>
                    )}

                    {/* Foreshadowing Table */}
                    {foreshadowRows.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400 dark:text-[#9E9E9E]">
                          Bảng Phục Bút (F-xxx)
                        </div>
                        <div className="overflow-x-auto rounded-xl border sepia:border-[#DFD2B6] dark:border-[#2E2E2E]">
                          <table className="w-full text-left text-xs border-collapse">
                            <thead className="sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#212121] text-[11px] text-neutral-500 dark:text-[#A1A1AA]">
                              <tr>
                                <th className="px-3 py-2 font-mono font-medium">Mã</th>
                                <th className="px-3 py-2 font-medium">Nội dung</th>
                                <th className="px-3 py-2 font-mono font-medium">Trạng thái</th>
                                <th className="px-3 py-2 font-mono font-medium">Mốc giải</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-neutral-100 dark:divide-[#242424]">
                              {foreshadowRows.map((row, idx) => (
                                <tr key={`${row.code}-${idx}`}>
                                  <td className="px-3 py-2 font-mono font-semibold text-[#9A6B26] dark:text-[#60A5FA] whitespace-nowrap align-top">
                                    {row.code}
                                  </td>
                                  <td className="px-3 py-2 text-neutral-700 dark:text-[#D4D4D8] align-top">
                                    {row.summary}
                                  </td>
                                  <td className="px-3 py-2 font-mono text-[11px] text-neutral-500 dark:text-[#A1A1AA] whitespace-nowrap align-top">
                                    {row.status}
                                  </td>
                                  <td className="px-3 py-2 font-mono text-[11px] text-neutral-500 dark:text-[#A1A1AA] whitespace-nowrap align-top">
                                    {row.target || '—'}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {/* Knowledge Matrix Table */}
                    {knowledgeRows.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400 dark:text-[#9E9E9E]">
                          Ma Trận Nhận Thức (Ai biết / Chưa biết)
                        </div>
                        <div className="overflow-x-auto rounded-xl border sepia:border-[#DFD2B6] dark:border-[#2E2E2E]">
                          <table className="w-full text-left text-xs border-collapse">
                            <thead className="sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#212121] text-[11px] text-neutral-500 dark:text-[#A1A1AA]">
                              <tr>
                                <th className="px-3 py-2 font-mono font-medium">Đối tượng / Mã</th>
                                <th className="px-3 py-2 font-medium">Sự thật cốt lõi</th>
                                <th className="px-3 py-2 font-medium text-emerald-700 dark:text-emerald-400">
                                  ĐÃ BIẾT
                                </th>
                                <th className="px-3 py-2 font-medium text-amber-700 dark:text-amber-400">
                                  CHƯA BIẾT / CẤM LỘ
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-neutral-100 dark:divide-[#242424]">
                              {knowledgeRows.map((row, idx) => (
                                <tr key={`${row.secret_code}-${idx}`}>
                                  <td className="px-3 py-2 font-mono font-semibold text-[#9A6B26] dark:text-[#60A5FA] whitespace-nowrap align-top">
                                    {row.secret_code}
                                  </td>
                                  <td className="px-3 py-2 text-neutral-700 dark:text-[#D4D4D8] align-top">
                                    {row.fact_summary}
                                  </td>
                                  <td className="px-3 py-2 font-mono text-[11px] text-emerald-700 dark:text-emerald-400 align-top">
                                    {row.known_by_raw}
                                  </td>
                                  <td className="px-3 py-2 font-mono text-[11px] text-amber-700 dark:text-amber-400 align-top">
                                    {row.unknown_to_raw}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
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

              {/* SECTION II: Character Delta List */}
              <div className="rounded-2xl border sepia:border-[#DFD2B6] dark:border-[#2E2E2E] sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#1A1A1A] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setExpandedSection(expandedSection === 2 ? null : 2)}
                  className="w-full min-h-[46px] px-4 py-2.5 flex items-center justify-between text-left cursor-pointer"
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
                  <div className="px-4 pb-4 pt-2 border-t border-neutral-100 dark:border-[#242424] space-y-2">
                    {charDeltaItems.length > 0 ? (
                      charDeltaItems.map((item, idx) => (
                        <div
                          key={`${item.entity_code}-${idx}`}
                          className="rounded-xl border border-neutral-100 dark:border-[#242424] bg-neutral-50/60 dark:bg-[#212121] px-3 py-2 text-xs leading-relaxed"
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

              {/* SECTION III: 4-Column Beat Cluster Table */}
              <div className="rounded-2xl border sepia:border-[#DFD2B6] dark:border-[#2E2E2E] sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#1A1A1A] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setExpandedSection(expandedSection === 3 ? null : 3)}
                  className="w-full min-h-[46px] px-4 py-2.5 flex items-center justify-between text-left cursor-pointer"
                >
                  <div>
                    <div className="text-xs font-semibold text-neutral-900 dark:text-[#F3F3F3]">
                      III. Bảng Cụm Nhịp Chi Tiết (4 cột)
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-neutral-500 dark:text-[#A1A1AA]">
                      {beatRows.length} cụm nhịp · ký hiệu [»] [◎] || · T1–T4 · Móc câu · [MC CHƯA BIẾT]
                    </div>
                  </div>
                  {expandedSection === 3 ? (
                    <ChevronDown className="w-4 h-4 text-neutral-400 shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
                  )}
                </button>
                {expandedSection === 3 && (
                  <div className="px-4 pb-4 pt-2 border-t border-neutral-100 dark:border-[#242424]">
                    {beatRows.length > 0 ? (
                      <div className="overflow-x-auto rounded-xl border sepia:border-[#DFD2B6] dark:border-[#2E2E2E]">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead className="sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#212121] text-[11px] text-neutral-500 dark:text-[#A1A1AA]">
                            <tr>
                              <th className="px-3 py-2 font-mono font-medium">Cụm nhịp</th>
                              <th className="px-3 py-2 font-medium">Chuỗi diễn biến</th>
                              <th className="px-3 py-2 font-mono font-medium whitespace-nowrap">Tông</th>
                              <th className="px-3 py-2 font-medium">Móc câu &amp; Cấm lộ</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-neutral-100 dark:divide-[#242424]">
                            {beatRows.map((row, idx) => (
                              <tr key={`${row.cluster_id}-${idx}`}>
                                <td className="px-3 py-2.5 align-top">
                                  <div className="font-mono font-semibold text-[#9A6B26] dark:text-[#60A5FA]">
                                    {row.cluster_id}
                                  </div>
                                  {row.status && (
                                    <div className="mt-1 font-mono text-[10px] text-emerald-700 dark:text-emerald-400">
                                      {row.status}
                                    </div>
                                  )}
                                </td>
                                <td className="px-3 py-2.5 align-top text-neutral-700 dark:text-[#D4D4D8] leading-relaxed">
                                  {row.pacing_markers.length > 0 &&
                                    !row.summary.trimStart().startsWith(row.pacing_markers[0]) && (
                                    <span className="font-mono text-[11px] font-semibold text-[#9A6B26] dark:text-[#60A5FA] mr-1.5">
                                      {row.pacing_markers.join(' ')}
                                    </span>
                                  )}
                                  <span>{row.summary}</span>
                                </td>
                                <td className="px-3 py-2.5 align-top text-[11px] text-neutral-600 dark:text-[#A6ADB9]">
                                  {row.tone_tags.length > 0 ? row.tone_tags.join(' · ') : '—'}
                                </td>
                                <td className="px-3 py-2.5 align-top space-y-1.5">
                                  {row.hook && (
                                    <div className="text-neutral-700 dark:text-[#D4D4D8]">
                                      {row.hook}
                                    </div>
                                  )}
                                  {row.pov_blindspot && (
                                    <div className="inline-flex items-center gap-1 font-mono text-[11px] text-amber-700 dark:text-amber-400">
                                      <EyeOff className="w-3 h-3 shrink-0" />
                                      <span>{row.pov_blindspot}</span>
                                    </div>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div className="text-xs text-neutral-500">—</div>
                    )}
                  </div>
                )}
              </div>

              {/* SECTION IV: Map Summary (4-6 lines) + Exclusive Laws ([W1], [W2]...) */}
              <div className="rounded-2xl border sepia:border-[#DFD2B6] dark:border-[#2E2E2E] sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#1A1A1A] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setExpandedSection(expandedSection === 4 ? null : 4)}
                  className="w-full min-h-[46px] px-4 py-2.5 flex items-center justify-between text-left cursor-pointer"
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
                  <div className="px-4 pb-4 pt-2 border-t border-neutral-100 dark:border-[#242424] space-y-3">
                    {mapSummary && (
                      <div className="rounded-xl border border-neutral-100 dark:border-[#242424] bg-neutral-50/70 dark:bg-[#212121] p-3 text-xs leading-relaxed text-neutral-700 dark:text-[#D4D4D8] whitespace-pre-line">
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
                              <ShieldAlert className="w-3.5 h-3.5 sepia:text-[#C89B54] dark:text-[#60A5FA] shrink-0" />
                              <span className="font-mono font-semibold text-[#9A6B26] dark:text-[#60A5FA]">
                                [{law.code.replace(/^\[|\]$/g, '')}]
                              </span>
                              <span className="font-semibold text-neutral-900 dark:text-[#F5F5F5]">
                                {law.title.replace(new RegExp(`^\\[?${law.code.replace(/^\[|\]$/g, '')}\\]?\\s*`), '')}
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
        </section>
      )}

      {/* Chapters inside Selected Arc */}
      {(() => {
        const renderChapterRow = (ch: ChapterRecord, allowAssignArc: boolean) => {
          const isActive = ch.id === activeChapterId;
          const isEditing = editingChapterId === ch.id;
          const isConfirmDelete = confirmDeleteChapterId === ch.id;
          const cleanTitle = (ch.title || '')
            .trim()
            .replace(/^chương\s*\d+\s*[:.\-—]?\s*/i, '')
            .trim();
          return (
            <div
              key={ch.id}
              className={`w-full text-left px-4 py-3 transition-colors ${
                isActive
                  ? 'sepia:bg-[#C89B54]/12 dark:bg-[#2A2A2A]/70 oled:bg-[#171717]'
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
                    className="flex-1 min-w-0 min-h-[36px] rounded-full border sepia:border-[#C89B54] dark:border-[#3B82F6] bg-transparent px-3 text-xs text-[#231B12] dark:text-[#F5F5F5] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="min-h-[36px] px-3.5 rounded-full sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#3B82F6] dark:text-white text-xs font-semibold shrink-0 cursor-pointer"
                  >
                    Lưu
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingChapterId(null)}
                    className="min-h-[36px] px-3 rounded-full text-xs text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/10 shrink-0 cursor-pointer"
                  >
                    Hủy
                  </button>
                </form>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectChapter(ch.id)}
                      className="flex-1 min-w-0 text-left flex items-center justify-between gap-2 nf-tap cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono tabular-nums text-xs font-semibold sepia:text-[#8C5E1A] dark:text-[#60A5FA] shrink-0">
                          Ch.{ch.chapter_num}
                        </span>
                        <span className="text-sm font-semibold text-[#231B12] dark:text-[#F5F5F5] truncate">
                          {cleanTitle || 'Chưa đặt tên'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-[#6F5F4B] dark:text-[#A1A1AA] shrink-0">
                        {ch.status === 'locked' && <Lock className="w-3.5 h-3.5 text-emerald-500" />}
                        <span className="font-mono tabular-nums">
                          {ch.word_count.toLocaleString('vi-VN')} chữ
                        </span>
                      </div>
                    </button>
                  </div>

                  {ch.summary_short && (
                    <p className="mt-1 text-xs text-[#6F5F4B] dark:text-[#A1A1AA] line-clamp-2 leading-relaxed">
                      {ch.summary_short}
                    </p>
                  )}

                  {((allowAssignArc && selectedArc && onAssignChapterArc) ||
                    onRenameChapter ||
                    onDeleteChapter) && (
                    <div className="mt-2 flex flex-wrap items-center justify-end gap-1.5">
                      {allowAssignArc && selectedArc && onAssignChapterArc && (
                        <button
                          type="button"
                          onClick={async () => {
                            await onAssignChapterArc(ch.id, selectedArc.arc_code);
                          }}
                          className="inline-flex items-center gap-1 min-h-[36px] px-3 rounded-full border sepia:border-[#C89B54]/60 sepia:bg-[#C89B54]/14 sepia:text-[#8C5E1A] dark:border-[#3B82F6]/50 dark:bg-[#3B82F6]/15 dark:text-[#60A5FA] oled:border-[#3B82F6]/55 oled:bg-[#3B82F6]/18 oled:text-[#60A5FA] text-[11px] font-semibold whitespace-nowrap nf-tap cursor-pointer"
                        >
                          <span>Gắn vào {selectedArc.arc_code}</span>
                        </button>
                      )}
                      {onRenameChapter && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingChapterTitle(cleanTitle);
                            setEditingChapterId(ch.id);
                            setConfirmDeleteChapterId(null);
                          }}
                          className="inline-flex items-center gap-1 min-h-[30px] px-3 rounded-full border sepia:border-[#DDD0B3] dark:border-[#2E2E2E] text-[11px] text-[#5D4E3B] dark:text-[#A1A1AA] sepia:hover:border-[#C89B54] dark:hover:border-[#4A4A4A] whitespace-nowrap cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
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
                            className="inline-flex items-center gap-1 min-h-[30px] px-3 rounded-full bg-red-600 text-white text-[11px] font-semibold whitespace-nowrap cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Xác nhận xóa</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteChapterId(ch.id)}
                            className="inline-flex items-center gap-1 min-h-[30px] px-3 rounded-full border sepia:border-[#DDD0B3] dark:border-[#2E2E2E] text-[11px] text-[#6F5F4B] dark:text-[#A1A1AA] hover:text-red-500 hover:border-red-500/40 whitespace-nowrap cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Xóa</span>
                          </button>
                        ))}
                    </div>
                  )}
                </>
              )}
            </div>
          );
        };

        const newChapterForm = (targetArcCode: string) =>
          showNewChapterInput ? (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await onCreateChapter(targetArcCode, newChapterTitle);
                setNewChapterTitle('');
                setShowNewChapterInput(false);
              }}
              className="flex items-center gap-2 rounded-full border sepia:border-[#C89B54]/50 dark:border-[#3B82F6]/50 sepia:bg-[#FAF5E8] dark:bg-[#1A1A1A] oled:bg-[#141414] p-1.5 pl-4"
            >
              <input
                autoFocus
                type="text"
                value={newChapterTitle}
                onChange={(e) => setNewChapterTitle(e.target.value)}
                placeholder="Tên chương mới (Enter để tạo ngay)..."
                aria-label="Tên chương mới"
                className="flex-1 min-w-0 min-h-[36px] bg-transparent text-xs text-[#231B12] dark:text-[#F5F5F5] focus:outline-none"
              />
              <button
                type="submit"
                className="min-h-[36px] px-4 rounded-full sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#3B82F6] dark:text-white text-xs font-semibold sepia:hover:bg-[#D4A359] dark:hover:bg-[#2563EB] nf-tap shrink-0 cursor-pointer"
              >
                Tạo
              </button>
              <button
                type="button"
                onClick={() => setShowNewChapterInput(false)}
                className="min-h-[36px] px-3 rounded-full text-xs text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/10 shrink-0 cursor-pointer"
              >
                Hủy
              </button>
            </form>
          ) : null;

        return (
          <>
            {selectedArc && (
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-base font-semibold text-[#231B12] dark:text-[#F5F5F5]">
                    Danh Sách Chương ({selectedArc.arc_code})
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setNewChapterTitle('');
                      setShowNewChapterInput((v) => !v);
                    }}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-full sepia:bg-[#C89B54]/18 sepia:text-[#8C5E1A] dark:bg-[#2A2A2A] dark:text-white text-xs font-semibold sepia:hover:bg-[#C89B54]/28 dark:hover:bg-[#333333] nf-tap shrink-0 cursor-pointer whitespace-nowrap"
                  >
                    <FilePlus2 className="w-4 h-4" />
                    <span>Chương mới</span>
                  </button>
                </div>

                {newChapterForm(selectedArc.arc_code)}

                <div className="rounded-2xl border sepia:border-[#E2D6BC]/80 sepia:bg-[#FAF5E8]/80 dark:border-[#242424] dark:bg-[#1A1A1A]/70 oled:border-[#262626] oled:bg-[#141414] overflow-hidden divide-y sepia:divide-[#E2D6BC]/60 dark:divide-white/[0.06]">
                  {chapters
                    .filter((c) => c.arc_code === selectedArc.arc_code)
                    .sort((a, b) => b.chapter_num - a.chapter_num)
                    .map((ch) => renderChapterRow(ch, false))}
                  {chapters.filter((c) => c.arc_code === selectedArc.arc_code).length === 0 && (
                    <div className="p-5 text-center text-xs text-[#6F5F4B] dark:text-[#A1A1AA]">
                      Chưa có chương nào trong chặng {selectedArc.arc_code}. Nhấn &ldquo;Chương mới&rdquo; để khởi tạo.
                    </div>
                  )}
                </div>
              </section>
            )}

            {(unassignedChapters.length > 0 || arcs.length === 0) && (
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-base font-semibold text-[#231B12] dark:text-[#F5F5F5]">
                    Chương chưa gắn chặng ({unassignedChapters.length})
                  </h3>
                  {arcs.length === 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setNewChapterTitle('');
                        setShowNewChapterInput((v) => !v);
                      }}
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-full sepia:bg-[#C89B54]/18 sepia:text-[#8C5E1A] dark:bg-[#2A2A2A] dark:text-white text-xs font-semibold sepia:hover:bg-[#C89B54]/28 dark:hover:bg-[#333333] nf-tap shrink-0 cursor-pointer whitespace-nowrap"
                    >
                      <FilePlus2 className="w-4 h-4" />
                      <span>Chương mới</span>
                    </button>
                  )}
                </div>

                {arcs.length === 0 && newChapterForm('')}

                <div className="rounded-2xl border sepia:border-[#E2D6BC]/80 sepia:bg-[#FAF5E8]/80 dark:border-[#242424] dark:bg-[#1A1A1A]/70 oled:border-[#262626] oled:bg-[#141414] overflow-hidden divide-y sepia:divide-[#E2D6BC]/60 dark:divide-white/[0.06]">
                  {unassignedChapters.map((ch) => renderChapterRow(ch, true))}
                  {unassignedChapters.length === 0 && (
                    <div className="p-5 text-center text-xs text-[#6F5F4B] dark:text-[#A1A1AA]">
                      Chưa có chương nào. Nhấn &ldquo;Chương mới&rdquo; hoặc tạo tiểu chặng mới để bắt đầu.
                    </div>
                  )}
                </div>
              </section>
            )}
          </>
        );
      })()}
    </div>
  );
};
