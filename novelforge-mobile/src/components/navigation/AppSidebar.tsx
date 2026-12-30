import React, { useEffect, useMemo } from 'react';
import {
  BookOpen,
  Bot,
  CheckSquare,
  FolderKanban,
  PenLine,
  Plus,
  ScrollText,
  Search,
  Settings,
  Upload,
  X,
} from 'lucide-react';
import type { ChapterRecord, ProjectRecord } from '../../types/database';

export type AppViewId = 'write' | 'agent' | 'vault' | 'review' | 'projects' | 'skills';

interface AppSidebarProps {
  open: boolean;
  activeView: AppViewId;
  project: ProjectRecord;
  projectsCount: number;
  chapters: ChapterRecord[];
  activeChapterId: string;
  skillCount: number;
  lintCount: number;
  isPipelineRunning: boolean;
  onClose: () => void;
  onSelectView: (view: AppViewId) => void;
  onOpenImportHub?: () => void;
  onOpenGlobalFindReplace?: () => void;
  onOpenSkills?: () => void;
  onSelectChapter: (chapterId: string) => void;
  onCreateChapter: () => void;
  onOpenSettings: () => void;
}

export const AppSidebar: React.FC<AppSidebarProps> = React.memo(({
  open,
  activeView,
  project,
  projectsCount,
  chapters,
  activeChapterId,
  skillCount,
  lintCount,
  isPipelineRunning,
  onClose,
  onSelectView,
  onOpenImportHub,
  onOpenGlobalFindReplace,
  onOpenSkills,
  onSelectChapter,
  onCreateChapter,
  onOpenSettings,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const recentChapters = useMemo(() => {
    return [...chapters]
      .sort((a, b) => b.chapter_num - a.chapter_num)
      .slice(0, 6);
  }, [chapters]);

  const activeChapterNum = useMemo(() => {
    return chapters.find((c) => c.id === activeChapterId)?.chapter_num ?? project.current_chapter;
  }, [chapters, activeChapterId, project.current_chapter]);

  if (!open) return null;

  const navItems: Array<{
    id: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    active: boolean;
    meta?: React.ReactNode;
    onClick: () => void;
  }> = [
    {
      id: 'agent',
      label: 'Trợ lý AI',
      icon: Bot,
      active: activeView === 'agent',
      meta: isPipelineRunning ? (
        <span className="w-2 h-2 rounded-full sepia:bg-[#C89B54] dark:bg-[#3B82F6] animate-pulse shrink-0" />
      ) : undefined,
      onClick: () => {
        onSelectView('agent');
        onClose();
      },
    },
    {
      id: 'write',
      label: 'Bản thảo',
      icon: PenLine,
      active: activeView === 'write',
      meta: (
        <span className="font-mono tabular-nums text-[11px] text-[#7D6C56] dark:text-[#7E8594]">
          Ch.{activeChapterNum}
        </span>
      ),
      onClick: () => {
        onSelectView('write');
        onClose();
      },
    },
    {
      id: 'projects',
      label: 'Dự án',
      icon: FolderKanban,
      active: activeView === 'projects',
      meta: (
        <span className="font-mono tabular-nums text-[11px] text-[#7D6C56] dark:text-[#7E8594]">
          {projectsCount}
        </span>
      ),
      onClick: () => {
        onSelectView('projects');
        onClose();
      },
    },
    {
      id: 'vault',
      label: 'Tài liệu dự án',
      icon: BookOpen,
      active: activeView === 'vault',
      onClick: () => {
        onSelectView('vault');
        onClose();
      },
    },
    ...(onOpenImportHub
      ? [
          {
            id: 'import_hub',
            label: 'Nhập tài liệu',
            icon: Upload,
            active: false,
            onClick: () => {
              onClose();
              onOpenImportHub();
            },
          },
        ]
      : []),
    ...(onOpenGlobalFindReplace
      ? [
          {
            id: 'global_find_replace',
            label: 'Tìm & Thay thế',
            icon: Search,
            active: false,
            onClick: () => {
              onClose();
              onOpenGlobalFindReplace();
            },
          },
        ]
      : []),
    {
      id: 'skills',
      label: 'Kỹ năng',
      icon: ScrollText,
      active: activeView === 'skills',
      meta: (
        <span className="font-mono tabular-nums text-[11px] text-[#7D6C56] dark:text-[#7E8594]">
          {skillCount}/10
        </span>
      ),
      onClick: () => {
        if (onOpenSkills) {
          onOpenSkills();
        } else {
          onSelectView('skills');
        }
        onClose();
      },
    },
    {
      id: 'review',
      label: 'Kiểm duyệt & Khóa sổ',
      icon: CheckSquare,
      active: activeView === 'review',
      meta:
        lintCount > 0 ? (
          <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-red-500/15 text-red-700 dark:text-red-300 text-[10.5px] font-mono tabular-nums font-semibold flex items-center justify-center">
            {lintCount}
          </span>
        ) : undefined,
      onClick: () => {
        onSelectView('review');
        onClose();
      },
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex"
      role="dialog"
      aria-modal="true"
      aria-label="Thanh điều hướng NovelForge"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
      />

      {/* Drawer */}
      <aside className="relative z-10 w-[82vw] max-w-[300px] h-full flex flex-col pt-safe pb-safe sepia:bg-[#F4ECD8] dark:bg-[#181818] oled:bg-[#171717] border-r sepia:border-[#DDD0B3] dark:border-[#2C2C2C] oled:border-[#2E2E2E] shadow-2xl">
        {/* 1. Header + Active Project pill */}
        <div className="px-4 pt-3 pb-3 space-y-3 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-lg font-semibold tracking-tight text-[#231B12] dark:text-white">
              NovelForge
            </span>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] min-w-[40px] -mr-1.5 flex items-center justify-center rounded-full text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/10 nf-tap cursor-pointer"
              aria-label="Đóng thanh điều hướng"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              onSelectView('projects');
              onClose();
            }}
            className="w-full min-h-[48px] px-3 py-2 rounded-2xl border sepia:border-[#DDD0B3]/90 sepia:bg-[#FAF5E8]/80 dark:border-[#303030] dark:bg-[#212121] oled:border-[#2F2F2F] oled:bg-[#212121] flex items-center gap-2.5 text-left nf-tap cursor-pointer hover:border-[#C89B54]/60 dark:hover:border-[#404040] transition-colors"
          >
            <span className="w-8 h-8 rounded-full sepia:bg-[#C89B54]/14 sepia:text-[#8C5E1A] dark:bg-[#2E2E2E] dark:text-white flex items-center justify-center shrink-0">
              <FolderKanban className="w-4 h-4" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="font-display text-xs font-semibold text-[#231B12] dark:text-white truncate">
                {project.title}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-[#7D6C56] dark:text-[#A1A1AA] truncate">
                Ch.{project.current_chapter} · Chạm để đổi dự án
              </div>
            </div>
          </button>
        </div>

        {/* 2. Scrollable nav + Recent chapters */}
        <div className="flex-1 overflow-y-auto px-2.5 py-1 space-y-4">
          <nav aria-label="Điều hướng chính" className="space-y-0.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.onClick}
                  className={`w-full min-h-[44px] px-3 rounded-xl flex items-center justify-between gap-2.5 text-[13.5px] transition-colors nf-tap cursor-pointer ${
                    item.active
                      ? 'sepia:bg-[#C89B54]/15 sepia:text-[#8C5E1A] dark:bg-[#2A2A2A] dark:text-white font-semibold'
                      : 'text-[#2A2117] dark:text-[#ECECEC] hover:bg-black/5 dark:hover:bg-white/8 font-medium'
                  }`}
                >
                  <span className="inline-flex items-center gap-3 min-w-0">
                    <Icon className="w-[18px] h-[18px] shrink-0 opacity-90" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.meta}
                </button>
              );
            })}
          </nav>

          {/* 3. Recent chapters */}
          {recentChapters.length > 0 && (
            <div className="pt-3 border-t sepia:border-[#E2D6BC]/80 dark:border-[#2E2E2E] oled:border-[#2E2E2E] space-y-1">
              <div className="px-3 pb-1 text-[11px] font-medium text-[#7D6C56] dark:text-[#9E9E9E]">
                Chương gần đây
              </div>
              {recentChapters.map((ch) => {
                const isActive = ch.id === activeChapterId && activeView === 'write';
                const cleanTitle = (ch.title || '')
                  .trim()
                  .replace(/^chương\s*\d+\s*[:.\-—]?\s*/i, '')
                  .trim();
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => {
                      onSelectChapter(ch.id);
                      onClose();
                    }}
                    className={`w-full min-h-[42px] px-3 rounded-xl flex items-center justify-between gap-2 text-left text-xs transition-colors nf-tap cursor-pointer ${
                      isActive
                        ? 'sepia:bg-[#EAE0C8]/80 sepia:text-[#8C5E1A] dark:bg-[#2A2A2A] dark:text-white font-semibold'
                        : 'text-[#4F4232] dark:text-[#B4B4B4] hover:bg-black/5 dark:hover:bg-white/8'
                    }`}
                  >
                    <span className="truncate">
                      <span className="font-mono tabular-nums mr-1.5 opacity-80">
                        Ch.{ch.chapter_num}
                      </span>
                      {cleanTitle || 'Chưa đặt tên'}
                    </span>
                    <span className="font-mono tabular-nums text-[10px] opacity-60 shrink-0">
                      {ch.word_count.toLocaleString('vi-VN')}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* 4. Bottom Action Row (ChatGPT-style blue pill + round Settings button) */}
        <div className="px-3 pt-2.5 pb-3 border-t sepia:border-[#E2D6BC]/80 dark:border-[#2E2E2E] oled:border-[#2E2E2E] flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              onCreateChapter();
              onClose();
            }}
            className="flex-1 min-h-[44px] px-4 rounded-full sepia:bg-[#C89B54] sepia:text-[#0E1014] sepia:hover:bg-[#d5a962] dark:bg-[#3B82F6] dark:text-white dark:hover:bg-[#2563EB] text-xs font-semibold inline-flex items-center justify-center gap-1.5 nf-tap cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Chương mới</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onOpenSettings();
              onClose();
            }}
            className="w-11 h-11 rounded-full border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8] sepia:text-[#5D4E3B] dark:border-[#353535] dark:bg-[#262626] dark:text-white sepia:hover:border-[#C89B54] dark:hover:border-[#4A4A4A] flex items-center justify-center nf-tap cursor-pointer shrink-0"
            aria-label="Mở cài đặt phòng viết"
          >
            <Settings className="w-[18px] h-[18px]" />
          </button>
        </div>
      </aside>
    </div>
  );
});
