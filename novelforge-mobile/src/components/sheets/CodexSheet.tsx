import React, { useMemo, useRef, useState } from 'react';
import {
  ArchiveRestore,
  BookOpen,
  ChevronDown,
  Clock,
  CloudUpload,
  EyeOff,
  FileUp,
  History,
  Link2,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Search,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {
  BackupSnapshotRecord,
  ChapterRecord,
  CodexCategory,
  CodexEntry,
  CodexHistoryRecord,
  CodexProgressionItem,
  CodexRelationLink,
  CodexTrackingMode,
  KnowledgeMatrixEntry,
  RpgStateRecord,
} from '../../types/database';
import { getCodexScanConfig } from '../../engines/codexScanner';
import {
  computeCodexMentions,
  getBidirectionalLinks,
  getCodexProgressions,
  getCodexRelations,
} from '../../engines/codexGraph';
import {
  parseHotProfile01Markdown,
  type ParsedCodex01Item,
  type ParsedHotProfile01,
  type ParsedRelationshipRow,
} from '../../engines/codex01Parser';
import {
  diffLawCodexImport,
  parse00bMarkdownToLawItems,
  type LawCodexDiffPreview,
  type ParsedLawCodexItem,
} from '../../engines/ruleDocParser';
import { createUuid } from '../../utils/uuid';
import { HorizontalChipBar } from '../ui/MobilePrimitives';

interface ExpandedCodexExtrasProps {
  entry: CodexEntry;
  allEntries: CodexEntry[];
  chapters: ChapterRecord[];
  currentChapterNum: number;
  onSaveEntry: (next: CodexEntry) => Promise<void>;
  onJumpToEntry: (target: CodexEntry) => void;
  onJumpToChapter?: (chapterId: string) => void;
}

const ExpandedCodexExtras: React.FC<ExpandedCodexExtrasProps> = ({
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
                className="min-h-[34px] px-2.5 rounded-lg sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#3B82F6] dark:text-white text-[11px] font-semibold nf-tap cursor-pointer"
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

interface CodexSheetProps {
  projectId: string;
  currentChapterNum: number;
  codexEntries: CodexEntry[];
  knowledgeMatrix: KnowledgeMatrixEntry[];
  rpgState: RpgStateRecord | null;
  codexHistory: CodexHistoryRecord[];
  chapters?: ChapterRecord[];
  onJumpToChapter?: (chapterId: string) => void;
  backupSnapshots: BackupSnapshotRecord[];
  initialSubTab?: 'active' | 'laws' | 'rpg' | 'archive' | 'vault';
  externalSubTab?: 'active' | 'laws' | 'rpg' | 'archive' | 'vault';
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
  onImportCodex01Items?: (
    items: ParsedCodex01Item[],
    sourceName: string,
    parsedProfile?: ParsedHotProfile01,
    options?: { createBackup?: boolean },
  ) => Promise<number>;
  onImportLawCodexItems?: (
    items: ParsedLawCodexItem[],
    toArchiveCodes: string[],
    sourceName: string,
  ) => Promise<number>;
}

const CATEGORIES: Array<{ value: CodexCategory; label: string }> = [
  { value: 'character', label: 'Nhân vật' },
  { value: 'location', label: 'Địa điểm' },
  { value: 'item', label: 'Vật phẩm' },
  { value: 'mechanic_law', label: 'Quy luật' },
  { value: 'foreshadowing', label: 'Phục bút' },
  { value: 'faction', label: 'Thế lực' },
  { value: 'relationship', label: 'Quan hệ' },
];

export const CodexSheet: React.FC<CodexSheetProps> = ({
  projectId,
  currentChapterNum,
  codexEntries,
  knowledgeMatrix,
  rpgState,
  codexHistory,
  chapters = [],
  onJumpToChapter,
  backupSnapshots,
  initialSubTab = 'active',
  externalSubTab,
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
  onImportCodex01Items,
  onImportLawCodexItems,
}) => {
  const [internalSubTab, setInternalSubTab] = useState<'active' | 'laws' | 'rpg' | 'archive' | 'vault'>(
    initialSubTab,
  );
  const subTab = externalSubTab ?? internalSubTab;
  const setSubTab = setInternalSubTab;
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [lawSearchQuery, setLawSearchQuery] = useState('');
  const [expandedCodexIds, setExpandedCodexIds] = useState<Set<string>>(() => new Set());
  const toggleCodexExpand = (id: string) => {
    setExpandedCodexIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const [pendingLawImport, setPendingLawImport] = useState<{
    fileName: string;
    items: ParsedLawCodexItem[];
    diff: LawCodexDiffPreview;
  } | null>(null);
  const [importingLawFile, setImportingLawFile] = useState(false);
  const lawFileInputRef = useRef<HTMLInputElement | null>(null);
  const [editingEntry, setEditingEntry] = useState<CodexEntry | null>(null);
  const [editingAliasesText, setEditingAliasesText] = useState('');
  const [showScanSettings, setShowScanSettings] = useState(false);
  const [editingTrackingMode, setEditingTrackingMode] = useState<CodexTrackingMode>('tracked');
  const [editingCaseSensitive, setEditingCaseSensitive] = useState(false);
  const [editingExcludeTermsText, setEditingExcludeTermsText] = useState('');
  const [editingLinkedCodes, setEditingLinkedCodes] = useState<string[]>([]);
  const [editingRelationLabels, setEditingRelationLabels] = useState<Record<string, string>>({});
  const [editingPriority, setEditingPriority] = useState('50');
  const [linkedSearchQuery, setLinkedSearchQuery] = useState('');
  const [codexFormError, setCodexFormError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showAddKnowledge, setShowAddKnowledge] = useState(false);
  const [editingKmId, setEditingKmId] = useState<string | null>(null);
  const [newSecretCode, setNewSecretCode] = useState('');
  const [newFactSummary, setNewFactSummary] = useState('');
  const [newUnknownTo, setNewUnknownTo] = useState('');
  const [driveBackupBusy, setDriveBackupBusy] = useState(false);
  const [driveBackupMsg, setDriveBackupMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pendingImport, setPendingImport] = useState<{
    fileName: string;
    parsed: ParsedHotProfile01;
  } | null>(null);
  const [importingFile, setImportingFile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Local editable RPG state draft synced from prop
  const [rpgDraft, setRpgDraft] = useState<RpgStateRecord | null>(rpgState);
  const [rpgSavedToast, setRpgSavedToast] = useState(false);

  React.useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  React.useEffect(() => {
    setRpgDraft(rpgState);
  }, [rpgState]);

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

  const handleLocalFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    const parsed = parseHotProfile01Markdown(text);
    setPendingImport({ fileName: file.name, parsed });
  };

  const handleConfirmLocalImport = async () => {
    if (!pendingImport || !onImportCodex01Items || importingFile) return;
    setImportingFile(true);
    try {
      await onImportCodex01Items(pendingImport.parsed.items, pendingImport.fileName, pendingImport.parsed, {
        createBackup: true,
      });
      setPendingImport(null);
    } finally {
      setImportingFile(false);
    }
  };

  const activeEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return codexEntries.filter((e) => {
      if (e.status === 'archived') return false;
      if (categoryFilter !== 'all' && e.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        e.name.toLowerCase().includes(q) ||
        e.code.toLowerCase().includes(q) ||
        e.one_line_index.toLowerCase().includes(q) ||
        e.aliases.some((a) => a.toLowerCase().includes(q))
      );
    });
  }, [codexEntries, categoryFilter, searchQuery]);

  const archivedEntries = useMemo(
    () => codexEntries.filter((e) => e.status === 'archived'),
    [codexEntries],
  );

  const lawEntries = useMemo(() => {
    const q = lawSearchQuery.trim().toLowerCase();
    return codexEntries.filter((e) => {
      if (e.status === 'archived' || e.category !== 'mechanic_law') return false;
      if (!q) return true;
      return (
        e.name.toLowerCase().includes(q) ||
        e.code.toLowerCase().includes(q) ||
        e.one_line_index.toLowerCase().includes(q) ||
        e.public_layer.toLowerCase().includes(q) ||
        (e.aliases ?? []).some((a) => a.toLowerCase().includes(q))
      );
    });
  }, [codexEntries, lawSearchQuery]);

  const handlePrepareLawImportFrom00b = () => {
    if (!doc00bContent?.trim()) return;
    const items = parse00bMarkdownToLawItems(doc00bContent);
    const diff = diffLawCodexImport(items, codexEntries);
    setPendingLawImport({ fileName: '00b. (hiện có trong ứng dụng)', items, diff });
  };

  const handleLawFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    const items = parse00bMarkdownToLawItems(text);
    const diff = diffLawCodexImport(items, codexEntries);
    setPendingLawImport({ fileName: file.name, items, diff });
  };

  const handleConfirmLawImport = async () => {
    if (!pendingLawImport || !onImportLawCodexItems || importingLawFile) return;
    setImportingLawFile(true);
    try {
      await onImportLawCodexItems(
        pendingLawImport.items,
        pendingLawImport.diff.toArchiveCodes,
        pendingLawImport.fileName,
      );
      setPendingLawImport(null);
    } finally {
      setImportingLawFile(false);
    }
  };

  const resetScanFormState = (entry?: CodexEntry) => {
    const cfg = entry
      ? getCodexScanConfig(entry)
      : {
          tracking_mode: 'tracked' as CodexTrackingMode,
          case_sensitive: false,
          exclude_terms: [] as string[],
          linked_codes: [] as string[],
          priority: 50,
        };
    const rels = entry ? getCodexRelations(entry) : [];
    const mergedCodes = Array.from(
      new Set([...cfg.linked_codes, ...rels.map((r) => r.target_code)]),
    );
    const labelMap: Record<string, string> = {};
    for (const r of rels) {
      if (r.label) labelMap[r.target_code] = r.label;
    }
    setEditingTrackingMode(cfg.tracking_mode);
    setEditingCaseSensitive(cfg.case_sensitive);
    setEditingExcludeTermsText(cfg.exclude_terms.join(', '));
    setEditingLinkedCodes(mergedCodes);
    setEditingRelationLabels(labelMap);
    setEditingPriority(String(cfg.priority));
    setLinkedSearchQuery('');
    setShowScanSettings(false);
  };

  const handleJumpToEntry = (target: CodexEntry) => {
    if (target.status === 'archived') {
      setSubTab('archive');
    } else if (target.category === 'mechanic_law' || /^LAW_/i.test(target.code.trim())) {
      setSubTab('laws');
    } else {
      setSubTab('active');
    }
    setCategoryFilter('all');
    setSearchQuery('');
    setExpandedCodexIds((prev) => {
      const next = new Set(prev);
      next.add(target.id);
      return next;
    });
    window.setTimeout(() => {
      const el = document.querySelector(`[data-codex-id="${target.id}"]`);
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 60);
  };

  const handleCreateLawEntry = () => {
    setCodexFormError(null);
    setEditingAliasesText('');
    resetScanFormState();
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

  const openEditCodex = (entry: CodexEntry) => {
    setCodexFormError(null);
    setEditingEntry(entry);
    setEditingAliasesText((entry.aliases ?? []).join(', '));
    resetScanFormState(entry);
  };

  const handleCreateCodex = () => {
    setCodexFormError(null);
    setEditingAliasesText('');
    resetScanFormState();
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

  const handleSaveEntryForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEntry || !editingEntry.name.trim()) {
      setCodexFormError('Vui lòng nhập tên thực thể.');
      return;
    }
    const cleanCode = editingEntry.code.trim();
    if (!cleanCode) {
      setCodexFormError('Mã Codex không được để trống.');
      return;
    }
    const duplicate = codexEntries.find(
      (c) => c.id !== editingEntry.id && c.code.trim().toUpperCase() === cleanCode.toUpperCase(),
    );
    if (duplicate) {
      setCodexFormError(`Mã "${cleanCode}" đã tồn tại ở hồ sơ "${duplicate.name}".`);
      return;
    }
    const parsedAliases = Array.from(
      new Set(
        editingAliasesText
          .split(',')
          .map((a) => a.trim())
          .filter(Boolean),
      ),
    );
    const parsedExcludeTerms = Array.from(
      new Set(
        editingExcludeTermsText
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
      ),
    );
    const selfUpper = cleanCode.toUpperCase();
    const parsedLinkedCodes = Array.from(
      new Set(
        editingLinkedCodes
          .map((c) => c.trim().toUpperCase())
          .filter((c) => c.length > 0 && c !== selfUpper),
      ),
    );
    const numericPriority = Number(editingPriority);
    const clampedPriority = Number.isFinite(numericPriority)
      ? Math.max(1, Math.min(100, Math.round(numericPriority)))
      : 50;

    const parsedRelations: CodexRelationLink[] = parsedLinkedCodes.map((targetCode) => {
      const lbl = (editingRelationLabels[targetCode] ?? '').trim();
      return lbl ? { target_code: targetCode, label: lbl } : { target_code: targetCode };
    });

    let nextMetadata: Record<string, unknown> = {
      ...(editingEntry.metadata ?? {}),
      tracking_mode: editingTrackingMode,
      case_sensitive: editingCaseSensitive,
      exclude_terms: parsedExcludeTerms,
      linked_codes: parsedLinkedCodes,
      relations: parsedRelations,
      priority: clampedPriority,
    };
    if (editingEntry.category === 'relationship' || cleanCode.toUpperCase() === 'REL_MATRIX') {
      const parsedRows = editingEntry.public_layer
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
      nextMetadata = {
        ...nextMetadata,
        type: 'relationship_matrix',
        relationships: parsedRows,
      };
    }
    await onSaveCodexEntry({
      ...editingEntry,
      code: cleanCode,
      aliases: parsedAliases,
      metadata: nextMetadata,
      updated_at: new Date().toISOString(),
    });
    setCodexFormError(null);
    setEditingEntry(null);
  };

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

  const handleCreateDefaultRpg = async () => {
    const fresh: RpgStateRecord = {
      id: createUuid(),
      project_id: projectId,
      entity_code: 'CHAR_RYAN',
      chapter_num: currentChapterNum,
      is_current: true,
      age: 24,
      realm: 'Chưa thiết lập cảnh giới',
      stats: { str: 10, con: 10, agi: 10, spi: 10, hidden_decimals: {} },
      stat_caps: { cap_bonus_pct: 0, current_cap: 40 },
      lilith_tier: 0,
      skills: [],
      techniques: [],
      traits: [],
      currency: { gold: 0, silver: 0, copper: 0, contribution: 0 },
      inventory: [],
      created_at: new Date().toISOString(),
    };
    setRpgDraft(fresh);
    await onSaveRpgState(fresh);
  };

  const handleUpdateRpgCapBonus = (bonusPct: number) => {
    if (!rpgDraft) return;
    const clamped = Math.max(0, Math.min(200, bonusPct));
    const currentCap = Math.round(40 * (1 + clamped / 100));
    setRpgDraft({
      ...rpgDraft,
      stat_caps: { cap_bonus_pct: clamped, current_cap: currentCap },
    });
  };

  const handleSaveRpg = async () => {
    if (!rpgDraft) return;
    await onSaveRpgState({
      ...rpgDraft,
      chapter_num: currentChapterNum,
    });
    setRpgSavedToast(true);
    setTimeout(() => setRpgSavedToast(false), 1800);
  };

  const categoryLabelMap: Record<CodexCategory, string> = {
    character: 'Nhân vật',
    location: 'Địa điểm',
    item: 'Vật phẩm',
    mechanic_law: 'Quy luật',
    foreshadowing: 'Phục bút',
    faction: 'Thế lực',
    relationship: 'Quan hệ',
  };

  const statusLabelMap: Record<CodexEntry['status'], string> = {
    active: 'Đang dùng (01.)',
    dormant: 'Tạm khuất',
    archived: 'Lưu trữ (02.)',
  };

  const statLabelMap: Record<'str' | 'con' | 'agi' | 'spi', string> = {
    str: 'Lực Lượng',
    con: 'Thể Chất',
    agi: 'Nhanh Nhẹn',
    spi: 'Tinh Thần',
  };

  const changeTypeLabelMap: Record<string, string> = {
    created: 'Tạo mới',
    updated: 'Cập nhật',
    archived: 'Đưa vào lưu trữ',
    restored: 'Khôi phục',
  };

  return (
    <div className="space-y-4">
      {/* Sticky 5 Sub-tabs (hidden when unified inside Hồ sơ & Chặng full-screen view) */}
      {!hideInternalTabBar && (
        <div className="sticky top-[calc(env(safe-area-inset-top,0px)+3.5rem)] z-20 -mx-4 sm:-mx-6 px-4 sm:px-6 py-2 border-b sepia:border-[#E2D6BC]/80 dark:border-[#242424] oled:border-[#262626] sepia:bg-[#F4ECD8]/95 dark:bg-[#141414]/95 oled:bg-black/95 backdrop-blur-md">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar whitespace-nowrap">
            {(
              [
                { id: 'active', label: '01. Đang dùng' },
                { id: 'laws', label: 'Luật' },
                { id: 'rpg', label: 'Chỉ số' },
                { id: 'archive', label: '02. Kho lưu' },
                { id: 'vault', label: 'Sao lưu' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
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

      {/* TAB 1: 01. ACTIVE CODEX + KNOWLEDGE MATRIX */}
      {subTab === 'active' && (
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
              Tất cả ({codexEntries.filter((e) => e.status !== 'archived').length})
            </button>
            {CATEGORIES.map((c) => (
              <button
                key={c.value}
                type="button"
                onClick={() => setCategoryFilter(c.value)}
                className={`min-h-[38px] px-4 rounded-full text-xs font-medium nf-tap whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  categoryFilter === c.value
                    ? 'sepia:bg-[#C89B54]/20 sepia:text-[#8C5E1A] dark:bg-[#2A2A2A] dark:text-white'
                    : 'sepia:bg-[#EAE0C8]/60 sepia:text-[#6F5F4B] dark:bg-transparent dark:text-[#A1A1AA] hover:dark:text-white'
                }`}
              >
                {c.label}
              </button>
            ))}
          </HorizontalChipBar>

          {/* Local 01. Import + New Entry Actions */}
          <div className="flex items-center gap-2">
            {onImportCodex01Items && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".md,.markdown,.txt"
                  onChange={handleLocalFilePicked}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 rounded-full border border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-500/20 nf-tap cursor-pointer"
                >
                  <FileUp className="w-4 h-4" />
                  <span>Nhập tệp 01.</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={handleCreateCodex}
              className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 rounded-full sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-white dark:text-black dark:hover:bg-neutral-200 text-xs font-semibold nf-tap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Thêm hồ sơ</span>
            </button>
          </div>

          {/* Search Pill */}
          <div className="flex items-center gap-2.5 h-11 px-4 rounded-full border sepia:border-[#DDD0B3] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#212121] oled:border-[#262626] oled:bg-[#171717] focus-within:sepia:border-[#C89B54] focus-within:dark:border-[#4A4A4A]">
            <Search className="w-4 h-4 text-[#7D6C56] dark:text-[#A1A1AA] shrink-0" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm theo tên, mã (CHAR_...), alias hoặc tóm tắt..."
              aria-label="Tìm kiếm hồ sơ Codex"
              className="flex-1 min-w-0 bg-transparent text-xs text-[#231B12] dark:text-white placeholder:text-[#8E7D67] dark:placeholder:text-[#9E9E9E] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="p-1 rounded-full text-[#7D6C56] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                aria-label="Xóa tìm kiếm hồ sơ"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Local 01. File Import Preview */}
          {pendingImport && (
            <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/8 p-3.5 space-y-2.5 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold text-emerald-800 dark:text-emerald-300 truncate">
                    Xem trước tách tệp: {pendingImport.fileName}
                  </div>
                  <div className="font-mono text-[11px] text-emerald-700/90 dark:text-emerald-300/90 mt-0.5">
                    {pendingImport.parsed.items.filter((i) => i.category === 'character' && i.status === 'active').length} nhân vật hoạt động ·{' '}
                    {pendingImport.parsed.items.filter((i) => i.category === 'character' && i.status === 'dormant').length} tạm khuất ·{' '}
                    {pendingImport.parsed.items.filter((i) => i.category === 'location').length} địa điểm ·{' '}
                    {pendingImport.parsed.items.filter((i) => i.category === 'foreshadowing').length} phục bút
                    {pendingImport.parsed.relationships.length > 0 ? ` · ${pendingImport.parsed.relationships.length} quan hệ` : ''}
                    {pendingImport.parsed.guardrails.length > 0 ? ` · ${pendingImport.parsed.guardrails.length} rào chắn` : ''}
                    {pendingImport.parsed.rpgProfile ? ' · Chỉ số RPG' : ''}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingImport(null)}
                  className="p-1 text-neutral-500 hover:text-neutral-900 dark:hover:text-[#F3F0E8] cursor-pointer"
                  aria-label="Hủy xem trước nhập tệp"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {pendingImport.parsed.items.length > 0 ? (
                <div className="max-h-32 overflow-y-auto rounded-xl sepia:bg-[#FAF5E8]/85 dark:bg-[#1A1A1A] border border-emerald-500/20 p-2 space-y-1 font-mono text-[11px] text-neutral-600 dark:text-[#A6ADB9]">
                  {pendingImport.parsed.items.slice(0, 12).map((it) => (
                    <div key={it.code} className="truncate">
                      [{it.code}] {it.name} ({it.status === 'dormant' ? 'Tạm khuất' : it.category}) — {it.current_state}
                    </div>
                  ))}
                  {pendingImport.parsed.items.length > 12 && (
                    <div className="text-neutral-400">
                      ...và {pendingImport.parsed.items.length - 12} mục khác
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-[11px] text-amber-700 dark:text-amber-300">
                  Không tìm thấy mục nào khớp cấu trúc 01. Hồ Sơ Nóng trong tệp này.
                </p>
              )}
              <button
                type="button"
                disabled={
                  importingFile ||
                  (pendingImport.parsed.items.length === 0 &&
                    pendingImport.parsed.guardrails.length === 0 &&
                    !pendingImport.parsed.rpgProfile)
                }
                onClick={handleConfirmLocalImport}
                className="w-full min-h-[38px] rounded-xl bg-emerald-600 text-white font-semibold text-xs hover:bg-emerald-500 disabled:opacity-45 cursor-pointer"
              >
                {importingFile
                  ? 'Đang sao lưu & nạp hồ sơ...'
                  : `Sao lưu & Nạp ${pendingImport.parsed.items.length} hồ sơ vào truyện`}
              </button>
            </div>
          )}

          {/* Inline Editor Form */}
          {editingEntry && (
            <form
              onSubmit={handleSaveEntryForm}
              className="rounded-2xl border sepia:border-[#C89B54]/60 dark:border-[#3B82F6]/60 sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#212121] p-4 space-y-3"
            >
              {codexFormError && (
                <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                  {codexFormError}
                </div>
              )}
              <div className="space-y-2 sm:space-y-0 sm:grid sm:grid-cols-3 sm:gap-2">
                <input
                  value={editingEntry.code}
                  onChange={(e) => setEditingEntry({ ...editingEntry, code: e.target.value })}
                  placeholder="Mã (vd: CHAR_MC)"
                  className="w-full min-h-[40px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-3 text-xs font-mono"
                />
                <div className="grid grid-cols-2 gap-2 sm:contents">
                  <select
                    value={editingEntry.category}
                    onChange={(e) =>
                      setEditingEntry({ ...editingEntry, category: e.target.value as CodexCategory })
                    }
                    className="w-full min-h-[40px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-2.5 text-xs"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                  <select
                    value={editingEntry.status}
                    onChange={(e) =>
                      setEditingEntry({
                        ...editingEntry,
                        status: e.target.value as CodexEntry['status'],
                      })
                    }
                    className="w-full min-h-[40px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-2.5 text-xs"
                  >
                    <option value="active">Đang dùng (01.)</option>
                    <option value="dormant">Tạm khuất</option>
                    <option value="archived">Lưu trữ (02.)</option>
                  </select>
                </div>
              </div>
              <input
                value={editingEntry.name}
                onChange={(e) => setEditingEntry({ ...editingEntry, name: e.target.value })}
                placeholder="Tên nhân vật / địa điểm / phục bút"
                className="w-full min-h-[40px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-3 text-xs"
              />
              <input
                value={editingAliasesText}
                onChange={(e) => setEditingAliasesText(e.target.value)}
                placeholder="Biệt danh / Aliases (cách nhau dấu phẩy để quét tự động ở Bước 2)"
                className="w-full min-h-[40px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-3 text-xs"
              />
              <input
                value={editingEntry.one_line_index}
                onChange={(e) =>
                  setEditingEntry({ ...editingEntry, one_line_index: e.target.value })
                }
                placeholder="Tóm tắt 1 dòng (<15 từ gửi cho Bước 1 Lập dàn ý)"
                className="w-full min-h-[40px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-3 text-xs"
              />
              <textarea
                rows={2}
                value={editingEntry.current_state}
                onChange={(e) =>
                  setEditingEntry({ ...editingEntry, current_state: e.target.value })
                }
                placeholder="Trạng thái hiện tại (1–2 câu ở mốc chương đang viết)"
                className="w-full rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] p-2.5 text-xs"
              />
              <textarea
                rows={2}
                value={editingEntry.public_layer}
                onChange={(e) => setEditingEntry({ ...editingEntry, public_layer: e.target.value })}
                placeholder="Vỏ bọc bên ngoài (thông tin công khai người khác nhìn thấy)"
                className="w-full rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] p-2.5 text-xs"
              />
              <textarea
                rows={2}
                value={editingEntry.secret_layer}
                onChange={(e) => setEditingEntry({ ...editingEntry, secret_layer: e.target.value })}
                placeholder="Bí mật ẩn (chỉ mở cho góc nhìn đã biết theo Ma trận nhận thức)"
                className="w-full rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] p-2.5 text-xs"
              />
              <input
                value={editingEntry.voice_speech}
                onChange={(e) => setEditingEntry({ ...editingEntry, voice_speech: e.target.value })}
                placeholder="Khẩu khí / xưng hô / phản ứng đặc trưng"
                className="w-full min-h-[40px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-3 text-xs"
              />

              {/* Cài đặt quét & Liên kết (thu gọn mặc định) */}
              <div className="rounded-xl border sepia:border-[#DFD2B6] dark:border-[#2E2E2E] oled:border-[#2F2F2F] sepia:bg-[#F4ECD8]/60 dark:bg-[#141414] oled:bg-[#0B0B0B] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowScanSettings((v) => !v)}
                  className="w-full min-h-[42px] px-3 flex items-center justify-between gap-2 text-left text-xs font-medium text-[#2A2117] dark:text-[#F3F3F3] nf-tap cursor-pointer"
                  aria-expanded={showScanSettings}
                >
                  <span className="inline-flex items-center gap-2 min-w-0 truncate">
                    <SlidersHorizontal className="w-3.5 h-3.5 sepia:text-[#C89B54] dark:text-[#60A5FA] shrink-0" />
                    <span className="truncate">Cài đặt quét &amp; Liên kết</span>
                    {(editingTrackingMode !== 'tracked' || editingCaseSensitive || editingLinkedCodes.length > 0 || editingExcludeTermsText.trim()) && (
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-full sepia:bg-[#C89B54]/15 sepia:text-[#8C5E1A] dark:bg-[#3B82F6]/20 dark:text-[#60A5FA] shrink-0">
                        Đã chỉnh
                      </span>
                    )}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-[#6F5F4B] dark:text-[#A1A1AA] shrink-0 transition-transform ${
                      showScanSettings ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {showScanSettings && (
                  <div className="px-3 pb-3 pt-2 border-t sepia:border-[#E2D6BC]/80 dark:border-[#262626] oled:border-[#242424] space-y-3 text-xs">
                    {/* 1. Chế độ tự nạp */}
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-medium text-[#5D4E3B] dark:text-[#B4B4B4]">
                        Chế độ tự nạp
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {([
                          { value: 'tracked', label: 'Tự quét' },
                          { value: 'always', label: 'Luôn nạp' },
                          { value: 'manual', label: 'Thủ công' },
                        ] as Array<{ value: CodexTrackingMode; label: string }>).map((opt) => {
                          const active = editingTrackingMode === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => setEditingTrackingMode(opt.value)}
                              className={`min-h-[40px] px-2 rounded-xl text-[11.5px] font-medium whitespace-nowrap transition-colors nf-tap cursor-pointer border ${
                                active
                                  ? 'sepia:bg-[#C89B54] sepia:text-[#141414] sepia:border-[#C89B54] dark:bg-[#3B82F6] dark:text-white dark:border-[#3B82F6]'
                                  : 'sepia:bg-[#FAF5E8] sepia:text-[#5D4E3B] sepia:border-[#DFD2B6] dark:bg-[#1E1E1E] dark:text-[#D4D4D8] dark:border-[#2E2E2E] oled:bg-[#141414] oled:border-[#2F2F2F]'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* 2. Phân biệt chữ Hoa / thường */}
                    <button
                      type="button"
                      role="switch"
                      aria-checked={editingCaseSensitive}
                      onClick={() => setEditingCaseSensitive((v) => !v)}
                      className="w-full min-h-[42px] px-2.5 py-2 rounded-xl border sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] oled:border-[#2F2F2F] oled:bg-[#121212] flex items-center justify-between gap-3 text-left nf-tap cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-[11.5px] font-medium text-[#2A2117] dark:text-[#F3F3F3]">
                          Phân biệt chữ Hoa / thường
                        </div>
                        <div className="text-[10.5px] text-[#6F5F4B] dark:text-[#A1A1AA] leading-snug">
                          Hữu ích cho tên trùng từ thông thường như &ldquo;Mây&rdquo;, &ldquo;Bắc&rdquo;
                        </div>
                      </div>
                      <span
                        className={`w-10 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                          editingCaseSensitive
                            ? 'sepia:bg-[#C89B54] dark:bg-[#3B82F6] justify-end'
                            : 'sepia:bg-[#D5C6A5] dark:bg-[#3F3F46] justify-start'
                        }`}
                      >
                        <span className="w-5 h-5 rounded-full bg-white shadow-sm block" />
                      </span>
                    </button>

                    {/* 3. Từ loại trừ */}
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-[#5D4E3B] dark:text-[#B4B4B4]">
                        Từ loại trừ (cách nhau dấu phẩy)
                      </label>
                      <input
                        value={editingExcludeTermsText}
                        onChange={(e) => setEditingExcludeTermsText(e.target.value)}
                        placeholder="VD: phương Bắc, gió bắc"
                        className="w-full min-h-[40px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#FAF5E8] oled:bg-[#171717] dark:bg-[#171717] px-3 text-xs"
                      />
                    </div>

                    {/* 4. Liên kết kéo theo (1 tầng) */}
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-medium text-[#5D4E3B] dark:text-[#B4B4B4]">
                        Liên kết kéo theo (1 tầng)
                      </div>
                      {editingLinkedCodes.length > 0 && (
                        <div className="space-y-1.5">
                          {editingLinkedCodes.map((code) => (
                            <div
                              key={code}
                              className="flex items-center gap-1.5 rounded-xl border sepia:border-[#C89B54]/30 sepia:bg-[#C89B54]/10 dark:border-[#3B82F6]/30 dark:bg-[#3B82F6]/12 px-2 py-1"
                            >
                              <span className="font-mono text-[10.5px] font-semibold sepia:text-[#8C5E1A] dark:text-[#60A5FA] shrink-0 max-w-[120px] truncate">
                                {code}
                              </span>
                              <input
                                value={editingRelationLabels[code] ?? ''}
                                onChange={(e) =>
                                  setEditingRelationLabels((prev) => ({
                                    ...prev,
                                    [code]: e.target.value,
                                  }))
                                }
                                placeholder="Nhãn (vd: Thành viên, Chứa luật)"
                                className="flex-1 min-w-0 min-h-[30px] rounded-lg border sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#171717] oled:bg-black px-2 text-[11px]"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingLinkedCodes((prev) => prev.filter((c) => c !== code));
                                  setEditingRelationLabels((prev) => {
                                    const next = { ...prev };
                                    delete next[code];
                                    return next;
                                  });
                                }}
                                className="w-6 h-6 rounded-full inline-flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer shrink-0"
                                aria-label={`Gỡ liên kết ${code}`}
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                      <input
                        value={linkedSearchQuery}
                        onChange={(e) => setLinkedSearchQuery(e.target.value)}
                        placeholder="Tìm mã hoặc tên thẻ để liên kết 1 chạm..."
                        className="w-full min-h-[40px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#FAF5E8] oled:bg-[#171717] dark:bg-[#171717] px-3 text-xs"
                      />
                      {(() => {
                        const q = linkedSearchQuery.trim().toLowerCase();
                        const selfUpper = editingEntry.code.trim().toUpperCase();
                        const candidates = codexEntries
                          .filter(
                            (c) =>
                              c.id !== editingEntry.id &&
                              c.status !== 'archived' &&
                              c.category !== 'relationship' &&
                              c.code.trim().toUpperCase() !== 'REL_MATRIX' &&
                              c.code.trim().toUpperCase() !== selfUpper &&
                              !editingLinkedCodes.includes(c.code.trim().toUpperCase()) &&
                              (!q ||
                                c.name.toLowerCase().includes(q) ||
                                c.code.toLowerCase().includes(q)),
                          )
                          .slice(0, 6);
                        if (candidates.length === 0) return null;
                        return (
                          <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {candidates.map((c) => {
                              const upper = c.code.trim().toUpperCase();
                              return (
                                <button
                                  key={c.id}
                                  type="button"
                                  onClick={() => {
                                    setEditingLinkedCodes((prev) =>
                                      prev.includes(upper) ? prev : [...prev, upper],
                                    );
                                    setLinkedSearchQuery('');
                                  }}
                                  className="inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-xl border sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#1E1E1E] oled:border-[#2F2F2F] oled:bg-[#141414] text-[11px] text-[#2A2117] dark:text-[#E5E5E5] nf-tap cursor-pointer"
                                >
                                  <Plus className="w-3 h-3 sepia:text-[#8C5E1A] dark:text-[#60A5FA] shrink-0" />
                                  <span className="truncate max-w-[140px]">{c.name}</span>
                                </button>
                              );
                            })}
                          </div>
                        );
                      })()}
                    </div>

                    {/* 5. Độ ưu tiên (1-100) */}
                    <div className="flex items-center justify-between gap-3">
                      <label className="text-[11px] font-medium text-[#5D4E3B] dark:text-[#B4B4B4]">
                        Độ ưu tiên (1–100)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={editingPriority}
                        onChange={(e) => setEditingPriority(e.target.value)}
                        className="w-20 min-h-[40px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#FAF5E8] oled:bg-[#171717] dark:bg-[#171717] px-2.5 text-xs font-mono tabular-nums text-center"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCodexFormError(null);
                    setEditingEntry(null);
                  }}
                  className="min-h-[40px] px-3.5 rounded-xl text-xs text-neutral-500 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#3B82F6] dark:text-white text-xs font-semibold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Lưu hồ sơ</span>
                </button>
              </div>
            </form>
          )}

          {/* Active Entries List */}
          {activeEntries.length === 0 ? (
            <p className="text-xs text-neutral-500 dark:text-[#A1A1AA] text-center py-6">
              Không tìm thấy hồ sơ Codex phù hợp.
            </p>
          ) : (
            <div className="rounded-2xl border sepia:border-[#E2D6BC]/80 sepia:bg-[#FAF5E8]/80 dark:border-[#242424] dark:bg-[#1A1A1A]/70 oled:border-[#262626] oled:bg-[#141414] overflow-hidden divide-y sepia:divide-[#E2D6BC]/60 dark:divide-white/[0.06]">
              {activeEntries.map((entry) => {
                const isExpanded = expandedCodexIds.has(entry.id);
                return (
                  <div key={entry.id} data-codex-id={entry.id}>
                    <button
                      type="button"
                      onClick={() => toggleCodexExpand(entry.id)}
                      className="w-full text-left px-4 py-3 flex items-center justify-between gap-2.5 hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors cursor-pointer"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2 min-w-0">
                          <span className="font-display text-sm font-semibold text-[#231B12] dark:text-[#F5F5F5] line-clamp-1 min-w-0 flex-1">
                            {entry.name}
                          </span>
                          <span className="text-[10px] font-medium px-2 py-0.5 rounded-full sepia:bg-[#EAE0C8] dark:bg-[#262626] oled:bg-[#212121] text-[#6F5F4B] dark:text-[#A1A1AA] shrink-0 whitespace-nowrap">
                            {categoryLabelMap[entry.category] ?? entry.category}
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
                        <ExpandedCodexExtras
                          entry={entry}
                          allEntries={codexEntries}
                          chapters={chapters}
                          currentChapterNum={currentChapterNum}
                          onSaveEntry={onSaveCodexEntry}
                          onJumpToEntry={handleJumpToEntry}
                          onJumpToChapter={onJumpToChapter}
                        />
                        <div className="pt-2 flex flex-wrap items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openEditCodex(entry)}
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
          )}

          {/* Bảng Quan Hệ Đang Hoạt Động (00b. Mục III) */}
          {relationshipEntry && relationshipRows.length > 0 && (
            <section className="pt-3 border-t sepia:border-[#DFD2B6] dark:border-[#2E2E2E] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 sepia:text-[#C89B54] dark:text-[#60A5FA]" />
                  <div>
                    <h3 className="font-display text-sm font-semibold text-neutral-900 dark:text-[#F5F5F5]">
                      Bảng Quan Hệ Đang Hoạt Động ({relationshipRows.length})
                    </h3>
                    <p className="text-[11px] text-neutral-500 dark:text-[#A1A1AA]">
                      Cặp không có tên mặc định CHƯA TỪNG GẶP · tự nạp vào Bước 1, 2, 3, 4
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingEntry(relationshipEntry)}
                  className="text-xs font-medium text-[#9A6B26] dark:text-[#60A5FA] hover:underline cursor-pointer shrink-0"
                >
                  Sửa bảng
                </button>
              </div>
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
            </section>
          )}

          {/* Ma trận nhận thức Section */}
          <section className="pt-3 border-t sepia:border-[#DFD2B6] dark:border-[#2E2E2E] space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 sepia:text-[#C89B54] dark:text-[#60A5FA]" />
                <h3 className="font-display text-sm font-semibold text-neutral-900 dark:text-[#F5F5F5]">
                  Ma trận nhận thức (Ai biết / Chưa biết)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAddKnowledge((v) => !v)}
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
                    className="min-h-[38px] px-4 rounded-xl sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#3B82F6] dark:text-white text-xs font-semibold cursor-pointer"
                  >
                    Lưu rào chắn
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-2">
              {knowledgeMatrix.map((km) => (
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
          </section>
        </div>
      )}

      {/* TAB: LUẬT & THIẾT LẬP (00b. → LAW_*) */}
      {subTab === 'laws' && (
        <div className="space-y-4">
          <div className="rounded-2xl border sepia:border-[#C89B54]/30 sepia:bg-[#C89B54]/8 dark:border-[#2E2E2E] dark:bg-[#1A1A1A] oled:border-[#262626] oled:bg-[#141414] p-3.5 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold sepia:text-[#8C5E1A] dark:text-[#60A5FA] flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5" />
                  Thẻ Luật &amp; Thiết Lập ({lawEntries.length})
                </h3>
                <p className="text-[11px] text-[#5D4E3B] dark:text-[#A1A1AA] mt-0.5 leading-relaxed">
                  Mỗi luật/thiết lập được gắn mã <code className="font-mono">LAW_*</code> và từ khóa kích hoạt. App tự quét từ khóa để chỉ nạp đúng luật liên quan — không nạp cả tệp 00b.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {onImportLawCodexItems && doc00bContent?.trim() && (
                <button
                  type="button"
                  onClick={handlePrepareLawImportFrom00b}
                  className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 rounded-full border border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-500/20 nf-tap cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Đồng bộ từ 00b.</span>
                </button>
              )}
              {onImportLawCodexItems && (
                <>
                  <input
                    ref={lawFileInputRef}
                    type="file"
                    accept=".md,.markdown,.txt"
                    onChange={handleLawFilePicked}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => lawFileInputRef.current?.click()}
                    className="flex-1 min-w-[120px] inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 rounded-full border sepia:border-[#DDD0B3] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#212121] oled:border-[#262626] oled:bg-[#171717] text-[#5D4E3B] dark:text-[#E4E4E7] text-xs font-semibold nf-tap cursor-pointer"
                  >
                    <FileUp className="w-3.5 h-3.5" />
                    <span>Nhập tệp 00b.</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={handleCreateLawEntry}
                className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 rounded-full sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-white dark:text-black dark:hover:bg-neutral-200 text-xs font-semibold nf-tap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm luật</span>
              </button>
            </div>
          </div>

          {pendingLawImport && (
            <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/8 p-3.5 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold text-emerald-800 dark:text-emerald-200">
                  Xem trước cập nhật luật: {pendingLawImport.fileName}
                </p>
                <button
                  type="button"
                  onClick={() => setPendingLawImport(null)}
                  className="p-1 text-neutral-500 hover:text-neutral-800 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex flex-wrap gap-2 text-[11px]">
                <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold">
                  +{pendingLawImport.diff.toCreate.length} mới
                </span>
                <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 font-semibold">
                  ~{pendingLawImport.diff.toUpdate.length} cập nhật
                </span>
                <span className="px-2 py-0.5 rounded-md bg-neutral-500/15 text-neutral-600 dark:text-neutral-300">
                  ={pendingLawImport.diff.unchangedCount} giữ nguyên
                </span>
                {pendingLawImport.diff.toArchiveCodes.length > 0 && (
                  <span className="px-2 py-0.5 rounded-md bg-rose-500/15 text-rose-700 dark:text-rose-300 font-semibold">
                    -{pendingLawImport.diff.toArchiveCodes.length} lưu trữ
                  </span>
                )}
              </div>
              <div className="max-h-36 overflow-y-auto space-y-1 text-[11px]">
                {pendingLawImport.diff.toCreate.slice(0, 6).map((it) => (
                  <div key={it.code} className="truncate text-emerald-800 dark:text-emerald-200">
                    + [{it.code}] {it.name}
                  </div>
                ))}
                {pendingLawImport.diff.toUpdate.slice(0, 6).map((u) => (
                  <div key={u.existingCode} className="truncate text-amber-800 dark:text-amber-200">
                    ~ [{u.existingCode}] {u.incoming.name} ({u.prevLen}→{u.nextLen} ký tự)
                  </div>
                ))}
                {pendingLawImport.diff.toArchiveCodes.slice(0, 4).map((code) => (
                  <div key={code} className="truncate text-rose-700 dark:text-rose-300">
                    - Lưu trữ [{code}] (không còn trong 00b.)
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleConfirmLawImport}
                  disabled={importingLawFile}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[40px] rounded-full bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                >
                  {importingLawFile ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  <span>Áp dụng ({pendingLawImport.items.length} thẻ)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPendingLawImport(null)}
                  className="px-4 min-h-[40px] rounded-full border sepia:border-[#DDD0B3] dark:border-[#2E2E2E] text-xs font-medium cursor-pointer"
                >
                  Hủy
                </button>
              </div>
            </div>
          )}

          {/* Search Pill for Laws */}
          <div className="flex items-center gap-2.5 h-11 px-4 rounded-full border sepia:border-[#DDD0B3] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#212121] oled:border-[#262626] oled:bg-[#171717] focus-within:sepia:border-[#C89B54] focus-within:dark:border-[#4A4A4A]">
            <Search className="w-4 h-4 text-[#7D6C56] dark:text-[#A1A1AA] shrink-0" />
            <input
              type="search"
              value={lawSearchQuery}
              onChange={(e) => setLawSearchQuery(e.target.value)}
              placeholder="Tìm mã LAW_*, tên luật, từ khóa..."
              aria-label="Tìm kiếm thẻ luật"
              className="flex-1 min-w-0 bg-transparent text-xs text-[#231B12] dark:text-white placeholder:text-[#8E7D67] dark:placeholder:text-[#9E9E9E] focus:outline-none"
            />
            {lawSearchQuery && (
              <button
                type="button"
                onClick={() => setLawSearchQuery('')}
                className="p-1 rounded-full text-[#7D6C56] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                aria-label="Xóa tìm kiếm luật"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {lawEntries.length === 0 ? (
            <div className="rounded-2xl border border-dashed sepia:border-[#DDD0B3] dark:border-[#2E2E2E] p-6 text-center text-xs text-[#6F5F4B] dark:text-[#A1A1AA] space-y-1.5">
              <p className="font-medium">Chưa có thẻ luật nào.</p>
              <p className="text-[11px]">
                Bấm “Đồng bộ từ 00b.” để tự tách từng nhánh luật/thiết lập thành thẻ <code className="font-mono">LAW_*</code> có từ khóa kích hoạt.
              </p>
            </div>
          ) : (
            <div className="rounded-2xl border sepia:border-[#E2D6BC]/80 sepia:bg-[#FAF5E8]/80 dark:border-[#242424] dark:bg-[#1A1A1A]/70 oled:border-[#262626] oled:bg-[#141414] overflow-hidden divide-y sepia:divide-[#E2D6BC]/60 dark:divide-white/[0.06]">
              {lawEntries.map((entry) => {
                const isExpanded = expandedCodexIds.has(entry.id);
                return (
                  <div key={entry.id} data-codex-id={entry.id}>
                    <button
                      type="button"
                      onClick={() => toggleCodexExpand(entry.id)}
                      className="w-full text-left px-4 py-3 flex items-center justify-between gap-2.5 hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors cursor-pointer"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2 min-w-0">
                          <span className="font-display text-sm font-semibold text-[#231B12] dark:text-[#F5F5F5] line-clamp-1 min-w-0 flex-1">
                            {entry.name}
                          </span>
                          <span className="text-[10px] font-medium px-2 py-0.5 rounded-full sepia:bg-[#EAE0C8] dark:bg-[#262626] oled:bg-[#212121] text-[#6F5F4B] dark:text-[#A1A1AA] shrink-0 whitespace-nowrap">
                            Quy luật
                          </span>
                        </div>
                        <span className="font-mono text-[10.5px] font-bold px-2 py-0.5 rounded-full sepia:bg-[#C89B54]/15 sepia:text-[#8C5E1A] dark:bg-[#3B82F6]/18 dark:text-[#60A5FA] inline-block max-w-full truncate">
                          {entry.code}
                        </span>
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
                            {entry.public_layer}
                          </p>
                        )}
                        {(entry.aliases ?? []).length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-0.5">
                            {(entry.aliases ?? []).slice(0, 8).map((a) => (
                              <span
                                key={a}
                                className="text-[10px] px-2 py-0.5 rounded-full sepia:bg-[#EAE0C8] oled:bg-[#212121] dark:bg-[#2A2A2A] text-[#5D4E3B] dark:text-[#A1A1AA]"
                              >
                                {a}
                              </span>
                            ))}
                            {(entry.aliases ?? []).length > 8 && (
                              <span className="text-[10px] text-neutral-400">
                                +{(entry.aliases ?? []).length - 8}
                              </span>
                            )}
                          </div>
                        )}
                        <ExpandedCodexExtras
                          entry={entry}
                          allEntries={codexEntries}
                          chapters={chapters}
                          currentChapterNum={currentChapterNum}
                          onSaveEntry={onSaveCodexEntry}
                          onJumpToEntry={handleJumpToEntry}
                          onJumpToChapter={onJumpToChapter}
                        />
                        <div className="pt-1 flex justify-end">
                          <button
                            type="button"
                            onClick={() => openEditCodex(entry)}
                            className="min-h-[36px] px-4 rounded-full border sepia:border-[#DDD0B3] dark:border-[#2E2E2E] text-xs font-medium text-[#2A2117] dark:text-[#E4E4E7] hover:bg-black/5 dark:hover:bg-white/10 nf-tap cursor-pointer"
                          >
                            Sửa luật
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: CHỈ SỐ & KHO ĐỒ */}
      {subTab === 'rpg' && !rpgDraft && (
        <div className="rounded-2xl border border-dashed sepia:border-[#D5C6A5] dark:border-[#2E2E2E] sepia:bg-[#FAF5E8]/70 dark:bg-[#1A1A1A] p-6 text-center space-y-3">
          <p className="text-xs text-neutral-500 dark:text-[#A1A1AA]">
            Chưa có bảng chỉ số RPG. Bạn có thể nhập tệp <strong>01. Hồ Sơ Nóng</strong> ở tab <strong>01. Dùng</strong> hoặc tạo bảng mới.
          </p>
          <button
            type="button"
            onClick={handleCreateDefaultRpg}
            className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-xl sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#3B82F6] dark:text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Tạo bảng chỉ số</span>
          </button>
        </div>
      )}

      {subTab === 'rpg' && rpgDraft && (
        <div className="space-y-4">
          <div className="rounded-2xl border sepia:border-[#DFD2B6] dark:border-[#2E2E2E] sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#1A1A1A] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-mono text-[#9A6B26] dark:text-[#60A5FA]">
                  {rpgDraft.entity_code} · Mốc Chương {rpgDraft.chapter_num}
                </div>
                <h3 className="font-display text-base font-semibold text-neutral-900 dark:text-[#F5F5F5]">
                  {rpgDraft.realm}
                </h3>
              </div>
              <button
                type="button"
                onClick={handleSaveRpg}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#3B82F6] dark:text-white text-xs font-semibold cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{rpgSavedToast ? 'Đã lưu' : 'Lưu chỉ số'}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1 text-xs">
                <span className="text-neutral-500 dark:text-[#A1A1AA]">Chức nghiệp &amp; Cảnh giới</span>
                <input
                  value={rpgDraft.realm}
                  onChange={(e) => setRpgDraft({ ...rpgDraft, realm: e.target.value })}
                  className="w-full min-h-[38px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-3 text-xs"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-neutral-500 dark:text-[#A1A1AA]">Tuổi</span>
                <input
                  type="number"
                  value={rpgDraft.age}
                  onChange={(e) => setRpgDraft({ ...rpgDraft, age: Number(e.target.value) || 0 })}
                  className="w-full min-h-[38px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-3 text-xs font-mono tabular-nums"
                />
              </label>
            </div>

            {/* 4 Core Stats + Code-Calculated Cap */}
            <div className="space-y-2 pt-2 border-t border-neutral-100 dark:border-[#242424]">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-neutral-700 dark:text-[#D4D4D8]">
                  4 Thuộc tính chính (Trần hiện tại: {rpgDraft.stat_caps.current_cap})
                </span>
                <div className="flex items-center gap-2 font-mono tabular-nums text-[11px] text-neutral-500">
                  <span>Vượt trần %</span>
                  <input
                    type="number"
                    value={rpgDraft.stat_caps.cap_bonus_pct}
                    onChange={(e) => handleUpdateRpgCapBonus(Number(e.target.value) || 0)}
                    className="w-16 min-h-[32px] rounded-lg border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-2 text-right"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {(['str', 'con', 'agi', 'spi'] as const).map((statKey) => {
                  const val = rpgDraft.stats[statKey];
                  const dec = rpgDraft.stats.hidden_decimals?.[statKey] ?? 0;
                  return (
                    <label
                      key={statKey}
                      className="rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] p-2 text-center space-y-1"
                    >
                      <span className="block text-[10px] font-medium text-neutral-500">
                        {statLabelMap[statKey]}
                      </span>
                      <input
                        type="number"
                        value={val}
                        onChange={(e) =>
                          setRpgDraft({
                            ...rpgDraft,
                            stats: {
                              ...rpgDraft.stats,
                              [statKey]: Number(e.target.value) || 0,
                            },
                          })
                        }
                        className="w-full text-center bg-transparent font-mono tabular-nums text-sm font-semibold text-neutral-900 dark:text-[#F5F5F5] focus:outline-none"
                      />
                      <span className="block font-mono text-[10px] text-neutral-400">
                         lẻ +{Math.round(dec * 100)}%
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Lilith Mốc 0..6 Stepper */}
            <div className="pt-2 border-t border-neutral-100 dark:border-[#242424] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 sepia:text-[#C89B54] dark:text-[#60A5FA] shrink-0" />
                <span className="text-xs font-medium text-neutral-800 dark:text-[#F3F3F3]">
                  Mốc tiến hóa hệ thống (0–6)
                </span>
              </div>
              <div className="flex items-center gap-1">
                {[0, 1, 2, 3, 4, 5, 6].map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => setRpgDraft({ ...rpgDraft, lilith_tier: tier })}
                    className={`w-8 h-8 rounded-lg font-mono text-xs font-semibold transition-colors cursor-pointer ${
                      rpgDraft.lilith_tier === tier
                        ? 'sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#3B82F6] dark:text-white'
                        : 'sepia:bg-[#EAE0C8] oled:bg-[#212121] dark:bg-[#262626] text-neutral-500 dark:text-[#A1A1AA]'
                    }`}
                  >
                    {tier}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Skills */}
          <div className="rounded-2xl border sepia:border-[#DFD2B6] dark:border-[#2E2E2E] sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#1A1A1A] p-4 space-y-2.5">
            <h4 className="font-display text-sm font-semibold text-neutral-900 dark:text-[#F5F5F5]">
              Kỹ năng, Công pháp &amp; Sở trường
            </h4>
            <div className="space-y-2">
              {rpgDraft.skills.map((sk, idx) => (
                <div key={idx} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-neutral-800 dark:text-[#F3F3F3]">
                      • {sk.name}
                    </span>
                    <span className="font-mono tabular-nums text-[11px] text-[#9A6B26] dark:text-[#60A5FA]">
                      {sk.max ? `cấp ${sk.level} [max]` : `cấp ${sk.level} (${sk.progress}/100)`}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full sepia:bg-[#EAE0C8] oled:bg-[#212121] dark:bg-[#262626] overflow-hidden">
                    <div
                      className="h-full sepia:bg-[#C89B54] dark:bg-[#3B82F6]"
                      style={{ width: `${Math.min(100, Math.max(0, sk.progress))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
            {(rpgDraft.techniques.length > 0 || rpgDraft.traits.length > 0) && (
              <div className="pt-2 border-t border-neutral-100 dark:border-[#242424] text-xs text-neutral-600 dark:text-[#A6ADB9] space-y-1">
                <div>Công pháp: {rpgDraft.techniques.join(', ') || '—'}</div>
                <div>Đặc tính &amp; Sở trường: {rpgDraft.traits.join(' · ') || '—'}</div>
              </div>
            )}
          </div>

          {/* Currency & Inventory */}
          <div className="rounded-2xl border sepia:border-[#DFD2B6] dark:border-[#2E2E2E] sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#1A1A1A] p-4 space-y-3">
            <h4 className="font-display text-sm font-semibold text-neutral-900 dark:text-[#F5F5F5]">
              Tiền tệ &amp; Kho đồ hiện có
            </h4>
            <div className="grid grid-cols-4 gap-2 text-center">
              {(
                [
                  { k: 'gold', label: 'Kim tệ' },
                  { k: 'silver', label: 'Ngân tệ' },
                  { k: 'copper', label: 'Đồng tệ' },
                  { k: 'contribution', label: 'Cống hiến' },
                ] as const
              ).map((c) => (
                <label
                  key={c.k}
                  className="rounded-xl sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] border sepia:border-[#DFD2B6] dark:border-[#303030] p-2 space-y-1"
                >
                  <span className="block text-[10px] text-neutral-500">{c.label}</span>
                  <input
                    type="number"
                    value={rpgDraft.currency[c.k]}
                    onChange={(e) =>
                      setRpgDraft({
                        ...rpgDraft,
                        currency: {
                          ...rpgDraft.currency,
                          [c.k]: Number(e.target.value) || 0,
                        },
                      })
                    }
                    className="w-full text-center bg-transparent font-mono tabular-nums text-xs font-semibold text-neutral-900 dark:text-[#F5F5F5] focus:outline-none"
                  />
                </label>
              ))}
            </div>
            <div className="space-y-1.5 pt-1">
              {rpgDraft.inventory.map((item, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between text-xs py-1.5 border-b last:border-b-0 border-neutral-100 dark:border-[#242424]"
                >
                  <span className="text-neutral-800 dark:text-[#F3F3F3]">{item.name}</span>
                  <span className="text-[11px] text-neutral-500 dark:text-[#A1A1AA] shrink-0 ml-2">
                    {item.qty} ·{' '}
                    {item.location === 'dorm'
                      ? 'Tại tiểu viện'
                      : item.location === 'spatial_ring'
                        ? 'Vòng Không Gian'
                        : 'Mang theo'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: 02. LƯU TRỮ + LỊCH SỬ BIẾN ĐỘNG */}
      {subTab === 'archive' && (
        <div className="space-y-5">
          <section className="space-y-2.5">
            <h3 className="font-display text-sm font-semibold text-neutral-900 dark:text-[#F5F5F5]">
              02. Hồ sơ đã lưu trữ ({archivedEntries.length})
            </h3>
            {archivedEntries.length === 0 ? (
              <p className="text-xs text-neutral-500 dark:text-[#A1A1AA]">
                Chưa có hồ sơ nào trong kho Lưu trữ (02.).
              </p>
            ) : (
              archivedEntries.map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-2xl border sepia:border-[#DFD2B6] dark:border-[#2E2E2E] sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#1A1A1A] p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-mono text-[11px] text-neutral-500">{entry.code}</div>
                    <div className="text-sm font-medium text-neutral-900 dark:text-[#F5F5F5] truncate">
                      {entry.name}
                    </div>
                    <div className="text-xs text-neutral-500 truncate">{entry.one_line_index}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onSaveCodexEntry({
                        ...entry,
                        status: 'active',
                        updated_at: new Date().toISOString(),
                      })
                    }
                    className="inline-flex items-center gap-1 min-h-[38px] px-3 rounded-xl border sepia:border-[#DFD2B6] dark:border-[#333333] text-xs font-medium text-[#9A6B26] dark:text-[#60A5FA] cursor-pointer shrink-0"
                  >
                    <ArchiveRestore className="w-3.5 h-3.5" />
                    <span>Đưa lại vào 01.</span>
                  </button>
                </div>
              ))
            )}
          </section>

          <section className="space-y-2.5 pt-3 border-t sepia:border-[#DFD2B6] dark:border-[#2E2E2E]">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 sepia:text-[#C89B54] dark:text-[#60A5FA]" />
              <h3 className="font-display text-sm font-semibold text-neutral-900 dark:text-[#F5F5F5]">
                Lịch sử biến động Hồ sơ truyện ({codexHistory.length})
              </h3>
            </div>
            <div className="space-y-2">
              {codexHistory.map((h) => (
                <div
                  key={h.id}
                  className="rounded-2xl border sepia:border-[#DFD2B6] dark:border-[#2E2E2E] sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#1A1A1A] p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between text-[11px] text-neutral-500">
                    <span className="font-mono font-semibold text-[#9A6B26] dark:text-[#60A5FA]">
                      Ch.{h.chapter_num} · {h.entity_code}
                    </span>
                    <span>{changeTypeLabelMap[h.change_type] ?? h.change_type}</span>
                  </div>
                  {h.after_snapshot && (
                    <div className="text-neutral-700 dark:text-[#D4D4D8]">
                      {String(h.after_snapshot.current_state ?? JSON.stringify(h.after_snapshot))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 4: KHO SAO LƯU */}
      {subTab === 'vault' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-neutral-500 dark:text-[#A1A1AA]">
              Tự động chụp bản sao lưu toàn bộ Hồ sơ truyện, Ma trận nhận thức, Chỉ số &amp; Kho đồ và Đại cương trước mọi thao tác ghi đè.
            </p>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {onPushBackupToDrive && (
                <button
                  type="button"
                  disabled={driveBackupBusy}
                  onClick={async () => {
                    setDriveBackupBusy(true);
                    setDriveBackupMsg(null);
                    try {
                      const saved = await onPushBackupToDrive();
                      setDriveBackupMsg({
                        ok: true,
                        text: `Đã đẩy bản sao lưu "${saved.name}" lên Google Drive.`,
                      });
                    } catch (err) {
                      setDriveBackupMsg({
                        ok: false,
                        text: err instanceof Error ? err.message : 'Đẩy bản sao lưu lên Drive thất bại.',
                      });
                    } finally {
                      setDriveBackupBusy(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl border sepia:border-[#C89B54]/45 dark:border-[#3B82F6]/45 sepia:bg-[#C89B54]/12 dark:bg-[#3B82F6]/16 text-[#8C5E1A] dark:text-[#60A5FA] text-xs font-semibold sepia:hover:bg-[#C89B54]/20 dark:hover:bg-[#3B82F6]/24 disabled:opacity-50 nf-tap cursor-pointer"
                >
                  {driveBackupBusy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CloudUpload className="w-4 h-4" />
                  )}
                  <span>Đẩy Drive</span>
                </button>
              )}
              <button
                type="button"
                onClick={onCreateManualBackup}
                className="min-h-[44px] px-3.5 rounded-xl sepia:bg-[#C89B54]/18 dark:bg-[#3B82F6]/22 text-[#8E5E1E] dark:text-[#60A5FA] text-xs font-semibold nf-tap shrink-0 cursor-pointer"
              >
                + Chụp bản lưu
              </button>
              {onClearOldBackups && backupSnapshots.length > 3 && (
                confirmDeleteId === '__clear_old_backups__' ? (
                  <button
                    type="button"
                    onClick={async () => {
                      await onClearOldBackups();
                      setConfirmDeleteId(null);
                    }}
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl bg-red-600 text-white text-xs font-semibold nf-tap shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Xác nhận dọn ({backupSnapshots.length - 3})</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId('__clear_old_backups__')}
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl border sepia:border-[#DFD2B6] dark:border-[#333333] text-xs font-semibold text-neutral-600 dark:text-[#A1A1AA] hover:border-red-500/50 hover:text-red-500 nf-tap shrink-0 cursor-pointer"
                    title="Xóa các bản sao lưu cũ, giữ lại 3 bản mới nhất"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Dọn cũ (giữ 3)</span>
                  </button>
                )
              )}
            </div>
          </div>

          {driveBackupMsg && (
            <div
              className={`rounded-xl border px-3 py-2 text-xs ${
                driveBackupMsg.ok
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-red-500/35 bg-red-500/10 text-red-700 dark:text-red-300'
              }`}
            >
              {driveBackupMsg.text}
            </div>
          )}

          <div className="space-y-2.5">
            {backupSnapshots.map((snap) => (
              <div
                key={snap.id}
                className="rounded-2xl border sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] oled:border-[#2A2A2A] oled:bg-[#141414] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="font-mono text-xs font-semibold text-[#231B12] dark:text-[#F5F5F5] truncate">
                    {snap.trigger_reason}
                  </div>
                  <div className="text-xs text-[#6F5F4B] dark:text-[#A1A1AA] tabular-nums">
                    {snap.chapter_num ? `Ch.${snap.chapter_num} · ` : ''}
                    {snap.payload.codex_entries.length} hồ sơ ·{' '}
                    {snap.payload.knowledge_matrix.length} bí mật ·{' '}
                    {snap.payload.rpg_state.length} bảng chỉ số
                  </div>
                  <div className="text-[11px] text-[#6F5F4B] dark:text-[#9E9E9E]">
                    {new Date(snap.created_at).toLocaleString('vi-VN')}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onRestoreBackup(snap)}
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl border sepia:border-[#D5C6A5] dark:border-[#333333] text-xs font-semibold text-[#8E5E1E] dark:text-[#60A5FA] sepia:hover:border-[#C89B54] dark:hover:border-[#4A4A4A] nf-tap cursor-pointer shrink-0"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Khôi phục</span>
                  </button>
                  {onDeleteBackup &&
                    (confirmDeleteId === snap.id ? (
                      <button
                        type="button"
                        onClick={async () => {
                          await onDeleteBackup(snap.id);
                          setConfirmDeleteId(null);
                        }}
                        className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl bg-red-600 text-white text-xs font-semibold nf-tap cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                        <span>Xác nhận xóa</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(snap.id)}
                        className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-xl border sepia:border-[#DFD2B6] dark:border-[#333333] text-xs font-semibold text-neutral-500 dark:text-[#A1A1AA] hover:border-red-500/50 hover:text-red-500 nf-tap cursor-pointer shrink-0"
                        aria-label={`Xóa bản sao lưu ${snap.trigger_reason}`}
                      >
                        <Trash2 className="w-4 h-4" />
                        <span>Xóa</span>
                      </button>
                    ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
