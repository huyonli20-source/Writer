import React, { useEffect, useState } from 'react';
import type { ParsedLawCodexItem } from '../../engines/ruleDocParser';
import type {
  BackupSnapshotRecord,
  ChapterRecord,
  CodexEntry,
  CodexHistoryRecord,
  KnowledgeMatrixEntry,
  RpgStateRecord,
} from '../../types/database';
import { createUuid } from '../../utils/uuid';
import { CodexActiveTab, type CodexJumpRequest } from './codex/CodexActiveTab';
import { CodexArchiveTab } from './codex/CodexArchiveTab';
import { CodexEntryForm } from './codex/CodexEntryForm';
import { CodexLawsTab } from './codex/CodexLawsTab';
import { CodexRpgTab } from './codex/CodexRpgTab';
import { CodexVaultTab } from './codex/CodexVaultTab';

type CodexSubTab = 'active' | 'laws' | 'rpg' | 'archive' | 'vault';

interface CodexSheetProps {
  projectId: string;
  currentChapterNum: number;
  codexEntries: CodexEntry[];
  knowledgeMatrix: KnowledgeMatrixEntry[];
  rpgState: RpgStateRecord | null;
  codexHistory: CodexHistoryRecord[];
  chapters?: ChapterRecord[];
  onExpandCodexEntry?: () => void;
  onJumpToChapter?: (chapterId: string) => void;
  backupSnapshots: BackupSnapshotRecord[];
  initialSubTab?: CodexSubTab;
  externalSubTab?: CodexSubTab;
  onSubTabChange?: (tab: CodexSubTab) => void;
  hideInternalTabBar?: boolean;
  doc00bContent?: string;
  onSaveCodexEntry: (entry: CodexEntry) => Promise<void>;
  onDeleteCodexEntry?: (entryId: string) => Promise<void>;
  onSaveKnowledgeEntry: (entry: KnowledgeMatrixEntry) => Promise<void>;
  onDeleteKnowledgeEntry?: (entryId: string) => Promise<void>;
  onSaveRpgState: (state: RpgStateRecord) => Promise<void>;
  onCreateManualBackup: () => Promise<void>;
  onRestoreBackup: (snapshot: BackupSnapshotRecord) => Promise<void>;
  onDeleteBackup?: (snapshotId: string) => Promise<void>;
  onClearOldBackups?: () => Promise<void>;
  onPushBackupToDrive?: () => Promise<{ name: string; url?: string }>;
  onImportLawCodexItems?: (
    items: ParsedLawCodexItem[],
    toArchiveCodes: string[],
    sourceName: string,
  ) => Promise<number>;
  focusEntryRequest?: { entryId: string; nonce: number } | null;
}

const INTERNAL_TABS: Array<{ id: CodexSubTab; label: string }> = [
  { id: 'active', label: '01. Đang dùng' },
  { id: 'laws', label: 'Luật' },
  { id: 'rpg', label: 'Chỉ số' },
  { id: 'archive', label: '02. Kho lưu' },
  { id: 'vault', label: 'Sao lưu' },
];

export const CodexSheet: React.FC<CodexSheetProps> = ({
  projectId,
  currentChapterNum,
  codexEntries,
  knowledgeMatrix,
  rpgState,
  codexHistory,
  chapters = [],
  onExpandCodexEntry,
  onJumpToChapter,
  backupSnapshots,
  initialSubTab = 'active',
  externalSubTab,
  onSubTabChange,
  hideInternalTabBar = false,
  doc00bContent,
  onSaveCodexEntry,
  onDeleteCodexEntry,
  onSaveKnowledgeEntry,
  onDeleteKnowledgeEntry,
  onSaveRpgState,
  onCreateManualBackup,
  onRestoreBackup,
  onDeleteBackup,
  onClearOldBackups,
  onPushBackupToDrive,
  onImportLawCodexItems,
  focusEntryRequest,
}) => {
  const [internalSubTab, setInternalSubTab] = useState<CodexSubTab>(initialSubTab);
  const subTab = externalSubTab ?? internalSubTab;
  const [expandedCodexIds, setExpandedCodexIds] = useState<Set<string>>(() => new Set());
  const [editingEntry, setEditingEntry] = useState<CodexEntry | null>(null);
  const [jumpRequest, setJumpRequest] = useState<CodexJumpRequest | null>(null);

  useEffect(() => {
    setInternalSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    setEditingEntry(null);
    setExpandedCodexIds(new Set());
    setJumpRequest(null);
  }, [projectId]);

  useEffect(() => {
    if (!focusEntryRequest) return;
    const target = codexEntries.find((e) => e.id === focusEntryRequest.entryId);
    if (!target) return;
    handleJumpToEntry(target);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusEntryRequest]);

  const changeSubTab = (nextTab: CodexSubTab) => {
    setInternalSubTab(nextTab);
    onSubTabChange?.(nextTab);
  };

  const toggleCodexExpand = (id: string) => {
    setExpandedCodexIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
        onExpandCodexEntry?.();
      }
      return next;
    });
  };

  const handleJumpToEntry = (target: CodexEntry) => {
    if (target.status === 'archived') {
      changeSubTab('archive');
    } else if (target.category === 'mechanic_law' || /^LAW_/i.test(target.code.trim())) {
      changeSubTab('laws');
    } else {
      changeSubTab('active');
    }
    onExpandCodexEntry?.();
    setExpandedCodexIds((prev) => {
      const next = new Set(prev);
      next.add(target.id);
      return next;
    });
    setJumpRequest((prev) => ({ entryId: target.id, nonce: (prev?.nonce ?? 0) + 1 }));
    if (target.status === 'archived') {
      window.setTimeout(() => {
        const el = document.querySelector(`[data-codex-id="${target.id}"]`);
        if (el && typeof el.scrollIntoView === 'function') {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 60);
    }
  };

  const handleCreateCodex = () => {
    setEditingEntry({
      id: createUuid(),
      project_id: projectId,
      code: `ENT_${Date.now().toString().slice(-4)}`,
      category: 'character',
      name: '',
      aliases: [],
      status: 'active',
      one_line_index: '',
      public_layer: '',
      secret_layer: '',
      voice_speech: '',
      current_state: '',
      metadata: {},
      updated_at: new Date().toISOString(),
    });
  };

  const handleCreateLawEntry = () => {
    setEditingEntry({
      id: createUuid(),
      project_id: projectId,
      code: `LAW_${Date.now().toString().slice(-4)}`,
      category: 'mechanic_law',
      name: '',
      aliases: [],
      status: 'active',
      one_line_index: '',
      public_layer: '',
      secret_layer: '',
      voice_speech: '',
      current_state: 'Luật thủ công',
      metadata: { source: 'manual' },
      updated_at: new Date().toISOString(),
    });
  };

  return (
    <div className="space-y-4">
      {/* Sticky 5 Sub-tabs (hidden when unified inside Hồ sơ & Chặng full-screen view) */}
      {!hideInternalTabBar && (
        <div className="sticky top-[calc(env(safe-area-inset-top,0px)+3.5rem)] z-20 -mx-4 sm:-mx-6 px-4 sm:px-6 py-2 border-b sepia:border-[#E2D6BC]/80 dark:border-[#242424] oled:border-[#262626] sepia:bg-[#F4ECD8]/96 dark:bg-[#141414]/96 oled:bg-black/96">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar whitespace-nowrap">
            {INTERNAL_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => changeSubTab(tab.id)}
                className={`min-h-[38px] px-4 rounded-full text-xs font-semibold nf-tap whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  subTab === tab.id
                    ? 'sepia:bg-[#C89B54]/20 sepia:text-[#8C5E1A] dark:bg-[#2A2A2A] dark:text-white'
                    : 'bg-transparent sepia:text-[#6F5F4B] dark:text-[#A1A1AA] hover:dark:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Shell-level Create/Edit Form (visible in both 01. Đang dùng and Luật tabs) */}
      {editingEntry && (subTab === 'active' || subTab === 'laws') && (
        <CodexEntryForm
          key={editingEntry.id}
          initialEntry={editingEntry}
          codexEntries={codexEntries}
          onSave={async (entry) => {
            await onSaveCodexEntry(entry);
            setEditingEntry(null);
          }}
          onCancel={() => setEditingEntry(null)}
        />
      )}

      {subTab === 'active' && (
        <CodexActiveTab
          projectId={projectId}
          currentChapterNum={currentChapterNum}
          codexEntries={codexEntries}
          knowledgeMatrix={knowledgeMatrix}
          chapters={chapters}
          expandedCodexIds={expandedCodexIds}
          jumpRequest={jumpRequest}
          onToggleExpand={toggleCodexExpand}
          onCreateEntry={handleCreateCodex}
          onEditEntry={(entry) => setEditingEntry(entry)}
          onSaveCodexEntry={onSaveCodexEntry}
          onDeleteCodexEntry={onDeleteCodexEntry}
          onSaveKnowledgeEntry={onSaveKnowledgeEntry}
          onDeleteKnowledgeEntry={onDeleteKnowledgeEntry}
          onJumpToEntry={handleJumpToEntry}
          onJumpToChapter={onJumpToChapter}
        />
      )}

      {subTab === 'laws' && (
        <CodexLawsTab
          currentChapterNum={currentChapterNum}
          codexEntries={codexEntries}
          chapters={chapters}
          doc00bContent={doc00bContent}
          expandedCodexIds={expandedCodexIds}
          jumpRequest={jumpRequest}
          onToggleExpand={toggleCodexExpand}
          onCreateLawEntry={handleCreateLawEntry}
          onEditEntry={(entry) => setEditingEntry(entry)}
          onSaveCodexEntry={onSaveCodexEntry}
          onJumpToEntry={handleJumpToEntry}
          onJumpToChapter={onJumpToChapter}
          onImportLawCodexItems={onImportLawCodexItems}
        />
      )}

      {subTab === 'rpg' && (
        <CodexRpgTab
          projectId={projectId}
          currentChapterNum={currentChapterNum}
          rpgState={rpgState}
          onSaveRpgState={onSaveRpgState}
        />
      )}

      {subTab === 'archive' && (
        <CodexArchiveTab
          codexEntries={codexEntries}
          codexHistory={codexHistory}
          onSaveCodexEntry={onSaveCodexEntry}
        />
      )}

      {subTab === 'vault' && (
        <CodexVaultTab
          backupSnapshots={backupSnapshots}
          onCreateManualBackup={onCreateManualBackup}
          onRestoreBackup={onRestoreBackup}
          onDeleteBackup={onDeleteBackup}
          onClearOldBackups={onClearOldBackups}
          onPushBackupToDrive={onPushBackupToDrive}
        />
      )}
    </div>
  );
};
