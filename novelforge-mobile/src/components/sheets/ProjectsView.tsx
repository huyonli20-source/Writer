import React, { useMemo, useState } from 'react';
import {
  Check,
  Edit3,
  Folder,
  PenLine,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { ProjectRecord } from '../../types/database';

export interface ProjectDashboardStats {
  chapterCount: number;
  totalWords: number;
  codexCount: number;
  lawCount: number;
  arcCount: number;
  activeArcTitle?: string;
  activeChapterNum: number;
  coreRuleCount: number;
  skillCount: number;
}

interface ProjectsViewProps {
  projects: ProjectRecord[];
  activeProjectId: string;
  statsMap: Record<string, ProjectDashboardStats>;
  onOpenSidebar: () => void;
  onSelectProject: (projectId: string) => void | Promise<void>;
  onCreateProject: (payload: {
    title: string;
    inworldDate: string;
    inheritSkills: boolean;
  }) => Promise<void>;
  onRenameProject: (
    projectId: string,
    nextTitle: string,
    nextInworldDate?: string,
  ) => Promise<void>;
  onDeleteProject: (projectId: string) => Promise<void>;
  onResumeWriting: () => void;
  onOpenImportHub: () => void;
  onOpenVaultTab: (tab: 'arc' | 'active') => void;
  onOpenSkills: () => void;
  onOpenRuleLibrary: () => void;
}

function formatCompactWords(words: number): string {
  if (words >= 10_000) {
    return `${(words / 1000).toFixed(1).replace('.', ',')}k`;
  }
  return words.toLocaleString('vi-VN');
}

function SidebarToggleIcon() {
  return (
    <span className="flex flex-col gap-[5px] w-[18px]" aria-hidden="true">
      <span className="block h-[1.8px] w-full rounded-full bg-current" />
      <span className="block h-[1.8px] w-[12px] rounded-full bg-current" />
    </span>
  );
}

export const ProjectsView: React.FC<ProjectsViewProps> = ({
  projects,
  activeProjectId,
  statsMap,
  onOpenSidebar,
  onSelectProject,
  onCreateProject,
  onRenameProject,
  onDeleteProject,
  onResumeWriting,
  onOpenImportHub,
  onOpenVaultTab,
  onOpenSkills,
  onOpenRuleLibrary,
}) => {
  const [filter, setFilter] = useState<'all' | 'active'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Create modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDate, setNewDate] = useState('');
  const [inheritSkills, setInheritSkills] = useState(true);
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Rename modal state
  const [editingProject, setEditingProject] = useState<ProjectRecord | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDate, setEditDate] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete confirmation modal state
  const [deletingProject, setDeletingProject] = useState<ProjectRecord | null>(null);
  const [confirmDeleteName, setConfirmDeleteName] = useState('');
  const [deleting, setDeleting] = useState(false);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projects.filter((p) => {
      if (filter === 'active' && p.id !== activeProjectId) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        (p.current_inworld_date || '').toLowerCase().includes(q)
      );
    });
  }, [projects, activeProjectId, filter, searchQuery]);

  const handleOpenCreate = () => {
    setFormError(null);
    setNewTitle('');
    setNewDate('');
    setInheritSkills(true);
    setCreateOpen(true);
  };

  const handleSubmitCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTitle.trim();
    if (!trimmed) {
      setFormError('Vui lòng nhập tên bộ truyện.');
      return;
    }
    setCreating(true);
    setFormError(null);
    try {
      await onCreateProject({
        title: trimmed,
        inworldDate: newDate.trim(),
        inheritSkills,
      });
      setCreateOpen(false);
    } finally {
      setCreating(false);
    }
  };

  const handleOpenEdit = (proj: ProjectRecord, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingProject(proj);
    setEditTitle(proj.title);
    setEditDate(proj.current_inworld_date || '');
  };

  const handleSubmitEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProject) return;
    const trimmed = editTitle.trim();
    if (!trimmed) return;
    setSavingEdit(true);
    try {
      await onRenameProject(editingProject.id, trimmed, editDate.trim() || undefined);
      setEditingProject(null);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleOpenDelete = (proj: ProjectRecord, e: React.MouseEvent) => {
    e.stopPropagation();
    setDeletingProject(proj);
    setConfirmDeleteName('');
  };

  const handleSubmitDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deletingProject) return;
    if (confirmDeleteName.trim() !== deletingProject.title.trim()) return;
    setDeleting(true);
    try {
      await onDeleteProject(deletingProject.id);
      setDeletingProject(null);
      setConfirmDeleteName('');
    } finally {
      setDeleting(false);
    }
  };

  const activeFilteredProject = filteredProjects.find((p) => p.id === activeProjectId) ?? null;
  const otherFilteredProjects = filteredProjects.filter((p) => p.id !== activeProjectId);
  const canDeleteProjects = projects.length > 1;

  return (
    <div className="min-h-screen flex flex-col nf-canvas-bg">
      {/* Header (ChatGPT Projects style: round = button | Dự án | round + button) */}
      <header className="sticky top-0 z-30 pt-safe border-b sepia:bg-[#F4ECD8]/95 sepia:border-[#E2D6BC]/90 dark:bg-[#141414]/95 dark:border-[#242424] oled:bg-black/95 oled:border-[#1E1E1E] backdrop-blur-xl">
        <div className="max-w-3xl mx-auto h-14 px-3.5 sm:px-6 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onOpenSidebar}
            className="w-10 h-10 rounded-full border sepia:border-[#DDD0B3] sepia:bg-[#FAF5E8]/80 sepia:text-[#2A2117] dark:border-[#2F2F2F] dark:bg-[#242424] oled:border-[#2E2E2E] oled:bg-[#242424] dark:text-white flex items-center justify-center nf-tap cursor-pointer shrink-0"
            aria-label="Mở thanh điều hướng"
          >
            <SidebarToggleIcon />
          </button>

          <h1 className="font-display text-base font-semibold text-[#231B12] dark:text-white truncate">
            Dự án
          </h1>

          <button
            type="button"
            onClick={handleOpenCreate}
            className="w-10 h-10 rounded-full border sepia:border-[#DDD0B3] sepia:bg-[#FAF5E8]/80 sepia:text-[#2A2117] dark:border-[#2F2F2F] dark:bg-[#242424] oled:border-[#2E2E2E] oled:bg-[#242424] dark:text-white flex items-center justify-center sepia:hover:border-[#C89B54] dark:hover:border-[#4A4A4A] dark:hover:border-[#404040] nf-tap cursor-pointer shrink-0"
            aria-label="Tạo dự án mới"
          >
            <Plus className="w-[18px] h-[18px]" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 pt-3 pb-24 space-y-4">
        {/* Filter pills */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`min-h-[38px] px-4 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 nf-tap cursor-pointer transition-colors ${
              filter === 'all'
                ? 'sepia:bg-[#C89B54]/20 sepia:text-[#8C5E1A] dark:bg-[#2C2C2C] dark:text-white'
                : 'sepia:bg-[#EAE0C8]/70 sepia:text-[#6F5F4B] dark:bg-transparent dark:text-[#A1A1AA] hover:dark:text-white'
            }`}
          >
            Tất cả ({projects.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('active')}
            className={`min-h-[38px] px-4 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 nf-tap cursor-pointer transition-colors ${
              filter === 'active'
                ? 'sepia:bg-[#C89B54]/20 sepia:text-[#8C5E1A] dark:bg-[#2C2C2C] dark:text-white'
                : 'sepia:bg-[#EAE0C8]/70 sepia:text-[#6F5F4B] dark:bg-transparent dark:text-[#A1A1AA] hover:dark:text-white'
            }`}
          >
            Đang mở
          </button>
        </div>

        {/* Project List or Empty State */}
        {filteredProjects.length === 0 ? (
          <div className="min-h-[48vh] flex items-center justify-center py-10">
            <div className="w-full max-w-xs text-center space-y-4">
              <div className="mx-auto w-12 h-12 rounded-2xl sepia:bg-[#C89B54]/12 sepia:text-[#8C5E1A] dark:bg-[#242424] dark:text-white flex items-center justify-center">
                <Folder className="w-5 h-5" />
              </div>
              <div className="space-y-1.5">
                <h2 className="font-display text-lg font-semibold text-[#231B12] dark:text-white">
                  {searchQuery.trim() ? 'Không tìm thấy dự án' : 'Chưa có dự án'}
                </h2>
                <p className="text-xs leading-relaxed text-[#7D6C56] dark:text-[#A1A1AA]">
                  Mỗi dự án chứa riêng Đại cương, Luật, Hồ sơ Codex và các chương truyện.
                </p>
              </div>
              <button
                type="button"
                onClick={handleOpenCreate}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-6 rounded-full sepia:bg-[#C89B54] sepia:text-[#0E1014] sepia:hover:bg-[#d5a962] dark:bg-white dark:text-black dark:hover:bg-neutral-200 text-xs font-semibold nf-tap cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Dự án mới</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* A. Hero Story Dashboard Card for Active Project */}
            {activeFilteredProject && (() => {
              const s = statsMap[activeFilteredProject.id];
              const chapterCount = s?.chapterCount ?? 0;
              const totalWords = s?.totalWords ?? 0;
              const codexCount = s?.codexCount ?? 0;
              const lawCount = s?.lawCount ?? 0;
              const arcCount = s?.arcCount ?? 0;
              const coreRuleCount = s?.coreRuleCount ?? 0;
              const skillCount = s?.skillCount ?? 0;
              const activeChapterNum = s?.activeChapterNum ?? activeFilteredProject.current_chapter;
              const activeArcTitle = s?.activeArcTitle;

              return (
                <section className="rounded-3xl border sepia:border-[#C89B54]/45 sepia:bg-[#FAF5E8] dark:border-[#303030] dark:bg-[#1A1A1A] oled:border-[#2E2E2E] oled:bg-[#141414] p-4 space-y-4">
                  {/* 1. Title row */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <span className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 sepia:bg-[#C89B54]/18 sepia:text-[#8C5E1A] dark:bg-[#2C2C2C] dark:text-white">
                        <Folder className="w-[18px] h-[18px]" />
                      </span>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <h2 className="font-display text-base font-semibold text-[#231B12] dark:text-white truncate">
                            {activeFilteredProject.title}
                          </h2>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full sepia:bg-[#C89B54]/16 sepia:text-[#8C5E1A] dark:bg-[#3B82F6]/20 dark:text-[#60A5FA] text-[10px] font-semibold whitespace-nowrap shrink-0">
                            <Check className="w-3 h-3" />
                            Đang mở
                          </span>
                        </div>
                        {/* 2. Context line */}
                        <p className="text-[11px] text-[#7D6C56] dark:text-[#A1A1AA] truncate">
                          {activeArcTitle ? `${activeArcTitle} · ` : ''}
                          Chương {activeChapterNum} ·{' '}
                          {activeFilteredProject.current_inworld_date || 'Chưa đặt mốc thời gian'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => handleOpenEdit(activeFilteredProject, e)}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-[#7D6C56] dark:text-[#A1A1AA] hover:text-[#8C5E1A] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 nf-tap cursor-pointer"
                        aria-label={`Đổi tên dự án ${activeFilteredProject.title}`}
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      {canDeleteProjects && (
                        <button
                          type="button"
                          onClick={(e) => handleOpenDelete(activeFilteredProject, e)}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-[#7D6C56] dark:text-[#A1A1AA] hover:text-red-500 hover:bg-red-500/10 nf-tap cursor-pointer"
                          aria-label={`Xóa dự án ${activeFilteredProject.title}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* 3. 4 Real Stats Grid */}
                  <div className="grid grid-cols-4 gap-2">
                    {[
                      { label: 'Chương', value: chapterCount.toLocaleString('vi-VN') },
                      { label: 'Tổng chữ', value: formatCompactWords(totalWords) },
                      { label: 'Hồ sơ', value: codexCount.toLocaleString('vi-VN') },
                      { label: 'Luật', value: lawCount.toLocaleString('vi-VN') },
                    ].map((metric) => (
                      <div
                        key={metric.label}
                        className="rounded-2xl sepia:bg-[#F1E8D2]/80 dark:bg-[#232323] oled:bg-[#1E1E1E] px-2 py-2.5 text-center"
                      >
                        <div className="font-mono tabular-nums text-sm font-bold text-[#231B12] dark:text-white truncate">
                          {metric.value}
                        </div>
                        <div className="text-[10.5px] text-[#6F5F4B] dark:text-[#A1A1AA] mt-0.5 truncate">
                          {metric.label}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* 4. Document Readiness Chips (2x2 clickable) */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={onOpenRuleLibrary}
                      className="min-h-[38px] px-3 rounded-xl border sepia:border-[#E2D6BC] sepia:bg-[#F4ECD8]/65 dark:border-[#2C2C2C] dark:bg-[#212121] oled:border-[#2A2A2A] oled:bg-[#181818] flex items-center gap-2 text-left text-[11px] font-medium text-[#2A2117] dark:text-[#E5E5E5] nf-tap cursor-pointer"
                    >
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          coreRuleCount >= 2
                            ? 'bg-emerald-500'
                            : 'sepia:bg-[#C89B54]/70 dark:bg-amber-400/70'
                        }`}
                      />
                      <span className="truncate font-mono tabular-nums">
                        Luật lõi {coreRuleCount}/4
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenVaultTab('active')}
                      className="min-h-[38px] px-3 rounded-xl border sepia:border-[#E2D6BC] sepia:bg-[#F4ECD8]/65 dark:border-[#2C2C2C] dark:bg-[#212121] oled:border-[#2A2A2A] oled:bg-[#181818] flex items-center gap-2 text-left text-[11px] font-medium text-[#2A2117] dark:text-[#E5E5E5] nf-tap cursor-pointer"
                    >
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          codexCount > 0 ? 'bg-emerald-500' : 'bg-neutral-400/60'
                        }`}
                      />
                      <span className="truncate font-mono tabular-nums">
                        Hồ sơ 01. ({codexCount})
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenVaultTab('arc')}
                      className="min-h-[38px] px-3 rounded-xl border sepia:border-[#E2D6BC] sepia:bg-[#F4ECD8]/65 dark:border-[#2C2C2C] dark:bg-[#212121] oled:border-[#2A2A2A] oled:bg-[#181818] flex items-center gap-2 text-left text-[11px] font-medium text-[#2A2117] dark:text-[#E5E5E5] nf-tap cursor-pointer"
                    >
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          arcCount > 0 ? 'bg-emerald-500' : 'bg-neutral-400/60'
                        }`}
                      />
                      <span className="truncate font-mono tabular-nums">
                        Chặng 03. ({arcCount})
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={onOpenSkills}
                      className="min-h-[38px] px-3 rounded-xl border sepia:border-[#E2D6BC] sepia:bg-[#F4ECD8]/65 dark:border-[#2C2C2C] dark:bg-[#212121] oled:border-[#2A2A2A] oled:bg-[#181818] flex items-center gap-2 text-left text-[11px] font-medium text-[#2A2117] dark:text-[#E5E5E5] nf-tap cursor-pointer"
                    >
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          skillCount >= 4
                            ? 'bg-emerald-500'
                            : 'sepia:bg-[#C89B54]/70 dark:bg-amber-400/70'
                        }`}
                      />
                      <span className="truncate font-mono tabular-nums">
                        Kỹ năng {skillCount}/10
                      </span>
                    </button>
                  </div>

                  {/* 5. Quick Actions */}
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={onResumeWriting}
                      className="min-h-[44px] px-3 rounded-full sepia:bg-[#C89B54] sepia:text-[#0E1014] sepia:hover:bg-[#d5a962] dark:bg-white dark:text-black dark:hover:bg-neutral-200 text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap nf-tap cursor-pointer"
                    >
                      <PenLine className="w-4 h-4 shrink-0" />
                      <span className="truncate">Viết tiếp Ch.{activeChapterNum}</span>
                    </button>
                    <button
                      type="button"
                      onClick={onOpenImportHub}
                      className="min-h-[44px] px-3 rounded-full border sepia:border-[#C89B54]/50 sepia:text-[#8C5E1A] sepia:bg-[#C89B54]/10 dark:border-[#3A3A3A] dark:text-[#E5E5E5] dark:bg-[#232323] oled:border-[#333333] oled:bg-[#1C1C1C] text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap nf-tap cursor-pointer"
                    >
                      <Upload className="w-4 h-4 shrink-0" />
                      <span className="truncate">Nhập tài liệu</span>
                    </button>
                  </div>
                </section>
              );
            })()}

            {/* B. Other Projects List */}
            {otherFilteredProjects.length > 0 && (
              <section className="space-y-2">
                <h3 className="text-xs font-semibold text-[#6F5F4B] dark:text-[#A1A1AA] px-1">
                  Dự án khác ({otherFilteredProjects.length})
                </h3>
                <div className="space-y-2">
                  {otherFilteredProjects.map((p) => {
                    const s = statsMap[p.id];
                    return (
                      <div
                        key={p.id}
                        onClick={() => void onSelectProject(p.id)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            void onSelectProject(p.id);
                          }
                        }}
                        className="w-full rounded-2xl border sepia:border-[#E2D6BC]/80 sepia:bg-[#FAF5E8]/75 dark:border-[#282828] dark:bg-[#1A1A1A] oled:border-[#242424] oled:bg-[#121212] hover:border-[#C89B54]/45 dark:hover:border-[#3A3A3A] px-3.5 py-3 flex items-center gap-3 transition-colors nf-tap cursor-pointer"
                      >
                        <span className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 sepia:bg-[#EAE0C8]/75 sepia:text-[#6F5F4B] dark:bg-[#242424] dark:text-[#A1A1AA]">
                          <Folder className="w-[18px] h-[18px]" />
                        </span>

                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="font-display text-sm font-semibold text-[#231B12] dark:text-white truncate">
                            {p.title}
                          </div>
                          <div className="text-[11px] font-mono tabular-nums text-[#7D6C56] dark:text-[#A1A1AA] truncate">
                            {s
                              ? `${s.chapterCount} chương · ${formatCompactWords(s.totalWords)} chữ · ${s.codexCount} hồ sơ`
                              : `Chương ${p.current_chapter} · ${p.current_inworld_date || 'Đang tải...'}`}
                          </div>
                        </div>

                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => handleOpenEdit(p, e)}
                            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-[#7D6C56] dark:text-[#A1A1AA] hover:text-[#8C5E1A] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 nf-tap cursor-pointer"
                            aria-label={`Đổi tên dự án ${p.title}`}
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          {canDeleteProjects && (
                            <button
                              type="button"
                              onClick={(e) => handleOpenDelete(p, e)}
                              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-[#7D6C56] dark:text-[#A1A1AA] hover:text-red-500 hover:bg-red-500/10 nf-tap cursor-pointer"
                              aria-label={`Xóa dự án ${p.title}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* C. Single-project hint */}
            {projects.length === 1 && !searchQuery.trim() && (
              <div className="rounded-2xl border border-dashed sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8]/55 dark:border-[#303030] dark:bg-[#1A1A1A]/50 oled:border-[#2A2A2A] oled:bg-[#121212] px-4 py-5 text-center space-y-3">
                <p className="text-xs leading-relaxed text-[#6F5F4B] dark:text-[#A1A1AA]">
                  Mỗi bộ truyện có riêng Luật lõi, Hồ sơ Codex, Đại cương và bộ Chương độc lập.
                </p>
                <button
                  type="button"
                  onClick={handleOpenCreate}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-5 rounded-full border sepia:border-[#C89B54]/50 sepia:text-[#8C5E1A] dark:border-[#3A3A3A] dark:text-white text-xs font-semibold nf-tap cursor-pointer"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span>Tạo bộ truyện mới</span>
                </button>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Bottom Pill Search Bar */}
      <div className="fixed bottom-0 left-0 right-0 z-20 px-4 pt-2 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] sepia:bg-[#F4ECD8]/92 dark:bg-[#141414]/92 oled:bg-black/92 backdrop-blur-xl pointer-events-none">
        <div className="max-w-3xl mx-auto pointer-events-auto">
          <div className="flex items-center gap-2.5 h-12 px-4 rounded-full border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8] dark:border-[#303030] dark:bg-[#212121] oled:border-[#2F2F2F] oled:bg-[#212121] shadow-lg shadow-black/10 dark:shadow-black/50 focus-within:border-[#C89B54] dark:focus-within:border-[#4A4A4A]">
            <Search className="w-4 h-4 text-[#7D6C56] dark:text-[#A1A1AA] shrink-0" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm kiếm dự án..."
              aria-label="Tìm kiếm dự án"
              className="flex-1 min-w-0 bg-transparent text-sm text-[#231B12] dark:text-white placeholder:text-[#8E7D67] dark:placeholder:text-[#9E9E9E] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="p-1 rounded-full text-[#7D6C56] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                aria-label="Xóa tìm kiếm"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Create Project Modal */}
      {createOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Tạo dự án mới"
          onClick={() => setCreateOpen(false)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-[2px] sm:p-4"
        >
          <form
            onSubmit={handleSubmitCreate}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8] dark:border-[#303030] dark:bg-[#1E1E1E] oled:border-[#2E2E2E] oled:bg-[#171717] shadow-2xl p-5 pb-safe space-y-4 animate-nf-sheet-up"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[#231B12] dark:text-white">
                Tạo dự án mới
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="min-h-[38px] min-w-[38px] -mr-1.5 flex items-center justify-center rounded-full text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div className="rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                {formError}
              </div>
            )}

            <label className="block space-y-1.5 text-xs">
              <span className="font-semibold text-[#231B12] dark:text-[#ECECEC]">
                Tên bộ truyện <span className="text-red-500">*</span>
              </span>
              <input
                autoFocus
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="VD: Kiếm Đạo Trường Sinh..."
                className="w-full min-h-[44px] px-3.5 rounded-xl border sepia:border-[#D5C6A5] sepia:bg-[#F4ECD8] dark:border-[#333333] dark:bg-[#141414] oled:bg-black text-sm text-[#231B12] dark:text-white focus:outline-none focus:border-[#C89B54] dark:focus:border-[#525252]"
              />
            </label>

            <label className="block space-y-1.5 text-xs">
              <span className="font-semibold text-[#231B12] dark:text-[#ECECEC]">
                Mốc thời gian trong truyện (tùy chọn)
              </span>
              <input
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
                placeholder="VD: Đầu tháng 9/10026"
                className="w-full min-h-[44px] px-3.5 rounded-xl border sepia:border-[#D5C6A5] sepia:bg-[#F4ECD8] dark:border-[#333333] dark:bg-[#141414] oled:bg-black text-sm text-[#231B12] dark:text-white focus:outline-none focus:border-[#C89B54] dark:focus:border-[#525252]"
              />
            </label>

            <label className="flex items-start gap-2.5 p-3 rounded-xl border sepia:border-[#E2D6BC] sepia:bg-[#F4ECD8]/60 dark:border-[#2E2E2E] dark:bg-[#242424] oled:bg-[#212121] cursor-pointer text-xs">
              <input
                type="checkbox"
                checked={inheritSkills}
                onChange={(e) => setInheritSkills(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-[#3B82F6] shrink-0"
              />
              <span className="space-y-0.5">
                <span className="block font-semibold text-[#231B12] dark:text-white">
                  Kế thừa bộ Kỹ năng (Skills) hiện có
                </span>
                <span className="block text-[11px] text-[#7D6C56] dark:text-[#A1A1AA] leading-snug">
                  Sao chép các `skill_*` đang dùng (giữ sạch luật `00a–00d`, Đại cương, Hồ sơ &amp; RPG cho riêng truyện mới).
                </span>
              </span>
            </label>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="min-h-[42px] px-4 rounded-full text-xs font-medium text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={creating}
                className="min-h-[42px] px-5 rounded-full sepia:bg-[#C89B54] sepia:text-[#0E1014] sepia:hover:bg-[#d5a962] dark:bg-white dark:text-black dark:hover:bg-neutral-200 text-xs font-semibold disabled:opacity-50 nf-tap cursor-pointer"
              >
                {creating ? 'Đang tạo...' : 'Tạo dự án'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Rename Project Modal */}
      {editingProject && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Sửa thông tin dự án"
          onClick={() => setEditingProject(null)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-[2px] sm:p-4"
        >
          <form
            onSubmit={handleSubmitEdit}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8] dark:border-[#303030] dark:bg-[#1E1E1E] oled:border-[#2E2E2E] oled:bg-[#171717] shadow-2xl p-5 pb-safe space-y-4 animate-nf-sheet-up"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[#231B12] dark:text-white">
                Đổi tên dự án
              </h2>
              <button
                type="button"
                onClick={() => setEditingProject(null)}
                className="min-h-[38px] min-w-[38px] -mr-1.5 flex items-center justify-center rounded-full text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <label className="block space-y-1.5 text-xs">
              <span className="font-semibold text-[#231B12] dark:text-[#ECECEC]">
                Tên bộ truyện
              </span>
              <input
                autoFocus
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl border sepia:border-[#D5C6A5] sepia:bg-[#F4ECD8] dark:border-[#333333] dark:bg-[#141414] oled:bg-black text-sm text-[#231B12] dark:text-white focus:outline-none focus:border-[#C89B54] dark:focus:border-[#525252]"
              />
            </label>

            <label className="block space-y-1.5 text-xs">
              <span className="font-semibold text-[#231B12] dark:text-[#ECECEC]">
                Mốc thời gian trong truyện
              </span>
              <input
                value={editDate}
                onChange={(e) => setEditDate(e.target.value)}
                placeholder="VD: Đầu tháng 9/10026"
                className="w-full min-h-[44px] px-3.5 rounded-xl border sepia:border-[#D5C6A5] sepia:bg-[#F4ECD8] dark:border-[#333333] dark:bg-[#141414] oled:bg-black text-sm text-[#231B12] dark:text-white focus:outline-none focus:border-[#C89B54] dark:focus:border-[#525252]"
              />
            </label>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditingProject(null)}
                className="min-h-[42px] px-4 rounded-full text-xs font-medium text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={savingEdit || !editTitle.trim()}
                className="min-h-[42px] px-5 rounded-full sepia:bg-[#C89B54] sepia:text-[#0E1014] sepia:hover:bg-[#d5a962] dark:bg-white dark:text-black dark:hover:bg-neutral-200 text-xs font-semibold disabled:opacity-50 nf-tap cursor-pointer"
              >
                {savingEdit ? 'Đang lưu...' : 'Lưu'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Safe Delete Project Modal */}
      {deletingProject && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Xóa dự án"
          onClick={() => {
            if (!deleting) setDeletingProject(null);
          }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-[2px] sm:p-4"
        >
          <form
            onSubmit={handleSubmitDelete}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-red-500/35 sepia:bg-[#FAF5E8] dark:bg-[#1E1E1E] oled:bg-[#171717] shadow-2xl p-5 pb-safe space-y-4 animate-nf-sheet-up"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-red-700 dark:text-red-400">
                Xóa dự án
              </h2>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeletingProject(null)}
                className="min-h-[38px] min-w-[38px] -mr-1.5 flex items-center justify-center rounded-full text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs leading-relaxed text-[#5D4E3B] dark:text-[#D4D4D8]">
              Thao tác này sẽ xóa vĩnh viễn toàn bộ chương, hồ sơ Codex, luật, đại cương và sao
              lưu của dự án <strong className="text-[#231B12] dark:text-white">{deletingProject.title}</strong>.
            </p>

            <label className="block space-y-1.5 text-xs">
              <span className="font-semibold text-[#231B12] dark:text-[#ECECEC]">
                Nhập chính xác tên dự án để xác nhận
              </span>
              <input
                autoFocus
                value={confirmDeleteName}
                onChange={(e) => setConfirmDeleteName(e.target.value)}
                placeholder={deletingProject.title}
                className="w-full min-h-[44px] px-3.5 rounded-xl border sepia:border-[#D5C6A5] sepia:bg-[#F4ECD8] dark:border-[#333333] dark:bg-[#141414] oled:bg-black text-sm text-[#231B12] dark:text-white focus:outline-none focus:border-red-500"
              />
            </label>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeletingProject(null)}
                className="min-h-[42px] px-4 rounded-full text-xs font-medium text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={
                  deleting || confirmDeleteName.trim() !== deletingProject.title.trim()
                }
                className="min-h-[42px] px-5 rounded-full bg-red-600 hover:bg-red-500 text-white text-xs font-semibold disabled:opacity-40 nf-tap cursor-pointer"
              >
                {deleting ? 'Đang xóa...' : 'Xóa vĩnh viễn'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
