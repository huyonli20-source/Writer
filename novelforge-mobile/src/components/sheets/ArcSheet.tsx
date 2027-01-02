import React, { useEffect, useState } from 'react';
import { BookOpen, FolderTree } from 'lucide-react';
import type {
  ArcEra,
  ArcMapMode,
  ArcOutlineRecord,
  ArcStatus,
  ChapterRecord,
  DriveBridgeConfig,
} from '../../types/database';
import { ChaptersBinderTab } from './arc/ChaptersBinderTab';
import { ArcsLibraryTab } from './arc/ArcsLibraryTab';

export type ArcBinderTab = 'chapters' | 'arcs';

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
  driveBridge?: DriveBridgeConfig;
  onUpdateArcStatus?: (arc: ArcOutlineRecord, status: ArcStatus) => Promise<void>;
  activeBinderTab?: ArcBinderTab;
  onChangeBinderTab?: (tab: ArcBinderTab) => void;
  hideInternalTabBar?: boolean;
  onOpenImportHub?: () => void;
  onOpenGlobalFindReplace?: () => void;
  focusArcRequest?: { arcId: string; nonce: number } | null;
}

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
  driveBridge,
  onUpdateArcStatus,
  activeBinderTab,
  onChangeBinderTab,
  hideInternalTabBar = false,
  onOpenImportHub,
  onOpenGlobalFindReplace,
  focusArcRequest,
}) => {
  const [internalTab, setInternalTab] = useState<ArcBinderTab>('chapters');
  const [selectedArcId, setSelectedArcId] = useState<string>(
    arcs.find((a) => a.status === 'active')?.id ?? arcs[0]?.id ?? '',
  );
  const [arcFilterCode, setArcFilterCode] = useState<string>('');

  const currentTab = activeBinderTab ?? internalTab;

  const setTab = (next: ArcBinderTab) => {
    if (onChangeBinderTab) {
      onChangeBinderTab(next);
    } else {
      setInternalTab(next);
    }
  };

  useEffect(() => {
    if (!focusArcRequest) return;
    if (arcs.some((a) => a.id === focusArcRequest.arcId)) {
      setSelectedArcId(focusArcRequest.arcId);
    }
  }, [focusArcRequest, arcs]);

  useEffect(() => {
    if (arcs.length === 0) {
      if (selectedArcId !== '') setSelectedArcId('');
      if (arcFilterCode !== '') setArcFilterCode('');
      return;
    }
    const stillExists = arcs.some((a) => a.id === selectedArcId);
    if (!stillExists) {
      const nextArcId = arcs.find((a) => a.status === 'active')?.id ?? arcs[0].id;
      setSelectedArcId(nextArcId);
    }
    if (arcFilterCode && !arcs.some((a) => a.arc_code === arcFilterCode)) {
      setArcFilterCode('');
    }
  }, [arcs, selectedArcId, arcFilterCode]);

  const handleViewArcChapters = (arcCode: string) => {
    setArcFilterCode(arcCode);
    setTab('chapters');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="space-y-4">
      {/* 2-Tab Binder Segmented Control (hidden when rendered inside flat Vault chip bar) */}
      {!hideInternalTabBar && (
        <div
          role="tablist"
          aria-label="Không gian Bản thảo và Đại cương"
          className="grid grid-cols-2 rounded-2xl border sepia:border-[#D5C6A5] sepia:bg-[#EAE0C8] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] oled:border-[#262626] oled:bg-[#121212] p-1 gap-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={currentTab === 'chapters'}
            onClick={() => setTab('chapters')}
            className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 rounded-xl text-xs font-semibold whitespace-nowrap nf-tap cursor-pointer transition-colors ${
              currentTab === 'chapters'
                ? 'sepia:bg-[#FAF5E8] sepia:text-[#231B12] dark:bg-[#2E2E2E] dark:text-[#F3F3F3] oled:bg-[#2A2A2A] oled:text-[#F0EEE9] shadow-xs'
                : 'text-[#6F5F4B] dark:text-[#A1A1AA] hover:text-[#231B12] dark:hover:text-white'
            }`}
          >
            <BookOpen className="w-4 h-4 shrink-0" />
            <span className="tabular-nums">Bản thảo ({chapters.length})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={currentTab === 'arcs'}
            onClick={() => setTab('arcs')}
            className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 rounded-xl text-xs font-semibold whitespace-nowrap nf-tap cursor-pointer transition-colors ${
              currentTab === 'arcs'
                ? 'sepia:bg-[#FAF5E8] sepia:text-[#231B12] dark:bg-[#2E2E2E] dark:text-[#F3F3F3] oled:bg-[#2A2A2A] oled:text-[#F0EEE9] shadow-xs'
                : 'text-[#6F5F4B] dark:text-[#A1A1AA] hover:text-[#231B12] dark:hover:text-white'
            }`}
          >
            <FolderTree className="w-4 h-4 shrink-0" />
            <span className="tabular-nums">Đại cương ({arcs.length})</span>
          </button>
        </div>
      )}

      {currentTab === 'chapters' ? (
        <ChaptersBinderTab
          arcs={arcs}
          chapters={chapters}
          activeChapterId={activeChapterId}
          arcFilterCode={arcFilterCode}
          onArcFilterCodeChange={setArcFilterCode}
          onSelectChapter={onSelectChapter}
          onCreateChapter={onCreateChapter}
          onRenameChapter={onRenameChapter}
          onDeleteChapter={onDeleteChapter}
          onAssignChapterArc={onAssignChapterArc}
          onOpenImportHub={onOpenImportHub}
          onOpenGlobalFindReplace={onOpenGlobalFindReplace}
        />
      ) : (
        <ArcsLibraryTab
          arcs={arcs}
          chapters={chapters}
          selectedArcId={selectedArcId}
          onSelectArcId={setSelectedArcId}
          onUploadArcMarkdown={onUploadArcMarkdown}
          onSyncSection1ToCodex={onSyncSection1ToCodex}
          onCreateArc={onCreateArc}
          driveBridge={driveBridge}
          onUpdateArcStatus={onUpdateArcStatus}
          onOpenImportHub={onOpenImportHub}
          onViewArcChapters={handleViewArcChapters}
        />
      )}
    </div>
  );
};
