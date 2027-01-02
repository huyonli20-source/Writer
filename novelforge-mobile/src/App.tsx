import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bot, PenLine, Settings, Upload } from 'lucide-react';
import { ManuscriptEditor } from './components/canvas/ManuscriptEditor';
import { TopMicroBar } from './components/canvas/TopMicroBar';
import { AppSidebar, type AppViewId } from './components/navigation/AppSidebar';
import { BottomNavBar } from './components/navigation/BottomNavBar';
import { HorizontalChipBar } from './components/ui/MobilePrimitives';
import {
  clearStoredAppPin,
  fetchProxyHealth,
  PIN_REQUIRED_EVENT,
} from './engines/aiClient';
import type { ParsedHotProfile01 } from './engines/codex01Parser';
import { compileStructuredRulesForDoc } from './engines/ruleDocParser';
import { createUuid } from './utils/uuid';
import { getWordGoalStatus, mergeChapterPremise } from './utils/editorHelpers';
import {
  computeBridgeExcerpt,
  computeRetentionRate,
  countWords,
} from './engines/tier1Linter';
import { readDraftRescueMap, useChapterAutoSave } from './hooks/useChapterAutoSave';
import { useFreeChat } from './hooks/useFreeChat';
import { usePipelineController } from './hooks/usePipelineController';
import { useProjectManager } from './hooks/useProjectManager';
import { useTier1LintWorker } from './hooks/useTier1LintWorker';
import { useVaultCrudHandlers } from './hooks/useVaultCrudHandlers';
import { useVirtualKeyboardOpen } from './hooks/useVirtualKeyboardOpen';
import { useWorkspaceImportHandlers } from './hooks/useWorkspaceImportHandlers';
import type { IndexedDBAdapter } from './storage/IndexedDBAdapter';
import { toDeferredBackupSnapshot, type StorageAdapter } from './storage/StorageAdapter';
import type {
  ArcOutlineRecord,
  BackupSnapshotRecord,
  ChapterDeltaItem,
  ChapterRecord,
  CodexEntry,
  CodexHistoryRecord,
  DriveBridgeConfig,
  HumanEditDiffRecord,
  KnowledgeMatrixEntry,
  ProjectRecord,
  RpgStateRecord,
  RuleDocRecord,
  StudioSettings,
  SyncProgress,
} from './types/database';
import type { LintMatch } from './types/linter';
import type {
  LockinDelta,
  PipelineRunMode,
  PipelineRunRecord,
} from './types/pipeline';

const ArcSheet = lazy(() =>
  import('./components/sheets/ArcSheet').then((m) => ({ default: m.ArcSheet })),
);
const CodexSheet = lazy(() =>
  import('./components/sheets/CodexSheet').then((m) => ({ default: m.CodexSheet })),
);
const AgentStudioView = lazy(() =>
  import('./components/sheets/AgentStudioView').then((m) => ({ default: m.AgentStudioView })),
);
const ReviewLockSheet = lazy(() =>
  import('./components/sheets/ReviewLockSheet').then((m) => ({ default: m.ReviewLockSheet })),
);
const SettingsModal = lazy(() =>
  import('./components/sheets/SettingsModal').then((m) => ({ default: m.SettingsModal })),
);
const DriveBatchSyncDrawer = lazy(() =>
  import('./components/sheets/DriveBatchSyncDrawer').then((m) => ({
    default: m.DriveBatchSyncDrawer,
  })),
);
const PinLockScreen = lazy(() =>
  import('./components/PinLockScreen').then((m) => ({ default: m.PinLockScreen })),
);
const ProjectsView = lazy(() =>
  import('./components/sheets/ProjectsView').then((m) => ({ default: m.ProjectsView })),
);
const SkillsHubView = lazy(() =>
  import('./components/sheets/SkillsHubView').then((m) => ({ default: m.SkillsHubView })),
);
const UnifiedImportHubModal = lazy(() =>
  import('./components/sheets/UnifiedImportHubModal').then((m) => ({
    default: m.UnifiedImportHubModal,
  })),
);
import {
  applyReplaceOnProjectData,
  type GlobalSearchHitGroup,
} from './engines/globalSearchEngine';
import {
  computeWritingStreakSummary,
  readWritingStreakStore,
  recordWordsDelta,
  setDailyWordGoal,
  type WritingStreakStore,
} from './utils/writingStreak';
import {
  appendExtraAiTelemetryLog,
  readExtraAiTelemetryLogs,
  type ExtraAiTelemetryEntry,
} from './utils/aiTelemetryStats';
import type { PipelineStepLog } from './types/pipeline';

const GlobalFindReplaceModal = lazy(() =>
  import('./components/sheets/GlobalFindReplaceModal').then((m) => ({
    default: m.GlobalFindReplaceModal,
  })),
);
const CodexImportDiffModal = lazy(() =>
  import('./components/ui/CodexImportDiffModal').then((m) => ({
    default: m.CodexImportDiffModal,
  })),
);
const WritingStreakModal = lazy(() =>
  import('./components/canvas/WritingStreakModal').then((m) => ({
    default: m.WritingStreakModal,
  })),
);
const ExportStudioModal = lazy(() =>
  import('./components/sheets/review/ExportStudioModal').then((m) => ({
    default: m.ExportStudioModal,
  })),
);

function SheetSuspenseFallback() {
  return (
    <div
      role="status"
      aria-label="Đang tải bảng điều khiển"
      className="py-6 space-y-3 animate-pulse"
    >
      <div className="h-10 w-3/4 rounded-2xl sepia:bg-[#E7DCC3] dark:bg-[#212121] oled:bg-[#171717]" />
      <div className="h-24 w-full rounded-2xl sepia:bg-[#EDE3CB] dark:bg-[#212121] oled:bg-[#171717]" />
      <div className="h-16 w-full rounded-2xl sepia:bg-[#EDE3CB] dark:bg-[#212121] oled:bg-[#171717]" />
    </div>
  );
}

const SETTINGS_STORAGE_KEY = 'novelforge_mobile_settings_v3';
const ACTIVE_PROJECT_STORAGE_KEY = 'novelforge_active_project_id_v1';

function getDefaultSettings(): StudioSettings {
  const envSupabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
  const envSupabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';
  return {
    storageMode: envSupabaseUrl && envSupabaseAnonKey ? 'cloud' : 'local',
    routingMode: 'per_stage',
    aiProvider: 'gemini',
    enabledProviders: ['deepseek', 'gemini'],
    geminiModel: 'gemini-helium',
    deepseekModel: 'deepseek-flash',
    openaiModel: 'gpt-5.4',
    anthropicModel: 'claude-sonnet-4-6',
    thinkingLevel: 'medium',
    executionMode: 'client',
    pipelineMode: 'scene_by_scene',
    fastOutlineMode: true,
    mergedAuditMode: false,
    checkpoint1PauseEnabled: true,
    fogOfWarEnabled: true,
    explicitGeminiCacheEnabled: true,
    explicitCacheTtlMinutes: 45,
    stepModelMatrix: {
      step1_outline: { provider: 'gemini', model: 'gemini-helium', thinking: 'medium' },
      step2_outline_audit: { provider: 'gemini', model: 'gemini-3.5-flash-lite', thinking: 'low' },
      step3_draft: { provider: 'gemini', model: 'gemini-helium', thinking: 'high' },
      step4_logic_audit: { provider: 'gemini', model: 'gemini-helium', thinking: 'medium' },
      step5_style_audit: { provider: 'gemini', model: 'gemini-helium', thinking: 'medium' },
      step7_lockin: { provider: 'gemini', model: 'gemini-3.5-flash-lite', thinking: 'low' },
    },
    supabase: {
      url: envSupabaseUrl,
      anonKey: envSupabaseAnonKey,
    },
    driveBridge: {
      mode: 'oauth',
      oauthClientId: (import.meta.env.VITE_GOOGLE_DRIVE_CLIENT_ID as string | undefined) ?? '',
      bridgeUrl: '',
      bridgeSecret: '',
      folderId: '',
    },
    theme: 'dark',
    readerFont: 'serif',
    readerFontSize: 18,
  };
}

function migrateDeepSeekModel(raw?: string): 'deepseek-flash' | 'deepseek-v4-pro' {
  return raw === 'deepseek-v4-pro' ? 'deepseek-v4-pro' : 'deepseek-flash';
}

function migrateThinkingLevel(
  rawThinking: StudioSettings['thinkingLevel'] | undefined,
  rawModel?: string,
): StudioSettings['thinkingLevel'] {
  if (rawThinking === 'on') return 'high';
  if (rawModel === 'deepseek-reasoner' && rawThinking !== 'off') return 'high';
  return rawThinking ?? 'off';
}

function loadSettings(): StudioSettings {
  const defaults = getDefaultSettings();
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Omit<Partial<StudioSettings>, 'theme'> & { theme?: string };
    const migratedTheme: StudioSettings['theme'] =
      parsed.theme === 'oled'
        ? 'oled'
        : parsed.theme === 'sepia' || parsed.theme === 'light'
          ? 'sepia'
          : 'dark';
    const migratedSize: StudioSettings['readerFontSize'] =
      parsed.readerFontSize === 16 ||
      parsed.readerFontSize === 17 ||
      parsed.readerFontSize === 18 ||
      parsed.readerFontSize === 19
        ? parsed.readerFontSize
        : defaults.readerFontSize;

    const migratedDeepSeekModel = migrateDeepSeekModel(parsed.deepseekModel);
    const migratedGlobalThinking =
      parsed.aiProvider === 'deepseek'
        ? migrateThinkingLevel(parsed.thinkingLevel, parsed.deepseekModel)
        : parsed.thinkingLevel === 'on'
          ? 'high'
          : parsed.thinkingLevel ?? defaults.thinkingLevel;

    const mergedMatrix = { ...defaults.stepModelMatrix, ...(parsed.stepModelMatrix ?? {}) };
    const migratedMatrix: StudioSettings['stepModelMatrix'] = {};
    for (const [key, slot] of Object.entries(mergedMatrix)) {
      if (slot && slot.provider === 'deepseek') {
        migratedMatrix[key] = {
          ...slot,
          model: migrateDeepSeekModel(slot.model),
          thinking: migrateThinkingLevel(slot.thinking, slot.model),
        };
      } else {
        migratedMatrix[key] = slot;
      }
    }

    const validProviders = new Set<StudioSettings['aiProvider']>([
      'deepseek',
      'gemini',
      'openai',
      'anthropic',
    ]);
    const rawEnabled = Array.isArray(parsed.enabledProviders)
      ? Array.from(new Set(parsed.enabledProviders.filter((p) => validProviders.has(p))))
      : defaults.enabledProviders ?? ['deepseek', 'gemini'];
    const migratedEnabledProviders: StudioSettings['aiProvider'][] =
      rawEnabled.length > 0 ? rawEnabled : ['deepseek'];
    const migratedAiProvider = migratedEnabledProviders.includes(parsed.aiProvider ?? defaults.aiProvider)
      ? (parsed.aiProvider ?? defaults.aiProvider)
      : migratedEnabledProviders[0];

    return {
      ...defaults,
      ...parsed,
      aiProvider: migratedAiProvider,
      enabledProviders: migratedEnabledProviders,
      deepseekModel: migratedDeepSeekModel,
      openaiModel:
        typeof parsed.openaiModel === 'string' && parsed.openaiModel.trim()
          ? parsed.openaiModel.trim()
          : defaults.openaiModel,
      anthropicModel:
        typeof parsed.anthropicModel === 'string' && parsed.anthropicModel.trim()
          ? parsed.anthropicModel.trim()
          : defaults.anthropicModel,
      thinkingLevel: migratedGlobalThinking,
      theme: migratedTheme,
      fastOutlineMode: parsed.fastOutlineMode ?? defaults.fastOutlineMode,
      mergedAuditMode: Boolean(parsed.mergedAuditMode),
      readerFont: parsed.readerFont === 'sans' ? 'sans' : 'serif',
      readerFontSize: migratedSize,
      stepModelMatrix: migratedMatrix,
      supabase: { ...defaults.supabase, ...(parsed.supabase ?? {}) },
      driveBridge: { ...defaults.driveBridge, ...(parsed.driveBridge ?? {}) },
    };
  } catch {
    return defaults;
  }
}

export default function App() {
  const [settings, setSettings] = useState<StudioSettings>(loadSettings);
  const [effectiveStorageMode, setEffectiveStorageMode] = useState<'local' | 'cloud'>(
    settings.storageMode,
  );
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Core 11-table state
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [project, setProject] = useState<ProjectRecord | null>(null);
  const [ruleDocs, setRuleDocs] = useState<RuleDocRecord[]>([]);
  const [codexEntries, setCodexEntries] = useState<CodexEntry[]>([]);
  const [knowledgeMatrix, setKnowledgeMatrix] = useState<KnowledgeMatrixEntry[]>([]);
  const [rpgStates, setRpgStates] = useState<RpgStateRecord[]>([]);
  const [arcs, setArcs] = useState<ArcOutlineRecord[]>([]);
  const [chapters, setChapters] = useState<ChapterRecord[]>([]);
  const [codexHistory, setCodexHistory] = useState<CodexHistoryRecord[]>([]);
  const [humanEditDiffs, setHumanEditDiffs] = useState<HumanEditDiffRecord[]>([]);
  const [backupSnapshots, setBackupSnapshots] = useState<BackupSnapshotRecord[]>([]);
  const [pipelineRuns, setPipelineRuns] = useState<PipelineRunRecord[]>([]);

  // Active UI state
  const [activeChapterId, setActiveChapterId] = useState<string>('');
  const [activeSheet, setActiveSheet] = useState<AppViewId>('write');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [vaultSubTab, setVaultSubTab] = useState<
    'chapters' | 'arcs' | 'active' | 'laws' | 'rpg' | 'archive' | 'vault'
  >('chapters');
  const [reviewInitialTab, setReviewInitialTab] = useState<
    'errors' | 'banned' | 'deadlock' | 'lockin' | 'evolution'
  >('errors');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [importHubOpen, setImportHubOpen] = useState(false);
  const [codexDiffModalState, setCodexDiffModalState] = useState<{
    open: boolean;
    mode: 'file_01' | 'ai_freeform';
    fileName?: string;
    rawText?: string;
    parsedProfile?: ParsedHotProfile01 | null;
  }>({ open: false, mode: 'file_01' });
  const [driveBatchConfig, setDriveBatchConfig] = useState<DriveBridgeConfig | null>(null);
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [focusArcRequest, setFocusArcRequest] = useState<{ arcId: string; nonce: number } | null>(
    null,
  );
  const [focusEntryRequest, setFocusEntryRequest] = useState<{
    entryId: string;
    nonce: number;
  } | null>(null);
  const [focusedLintMatchId, setFocusedLintMatchId] = useState<string | null>(null);
  const [hideTopBar, setHideTopBar] = useState(false);
  const [isFocusMode, setIsFocusMode] = useState(false);
  const [isGlobalInputFocused, setIsGlobalInputFocused] = useState(false);
  const isGlobalKeyboardOpen = useVirtualKeyboardOpen(isGlobalInputFocused);
  const showBottomNav = !(activeSheet === 'write' && isFocusMode) && !isGlobalKeyboardOpen;

  useEffect(() => {
    if (activeSheet !== 'write' && isFocusMode) {
      setIsFocusMode(false);
      setHideTopBar(false);
    }
  }, [activeSheet, isFocusMode]);

  useEffect(() => {
    const isTextInputEl = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName.toLowerCase();
      if (tag === 'textarea') return true;
      if (tag === 'input') {
        const type = (target as HTMLInputElement).type?.toLowerCase() ?? 'text';
        return !['checkbox', 'radio', 'range', 'button', 'submit', 'reset', 'file', 'color'].includes(type);
      }
      return target.isContentEditable;
    };
    const onFocusIn = (e: FocusEvent) => {
      if (isTextInputEl(e.target)) {
        setIsGlobalInputFocused(true);
      }
    };
    const onFocusOut = () => {
      window.setTimeout(() => {
        setIsGlobalInputFocused(isTextInputEl(document.activeElement));
      }, 60);
    };
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    return () => {
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
    };
  }, []);
  const [pinChecked, setPinChecked] = useState<boolean>(() => {
    try {
      return localStorage.getItem('novelforge_pin_required_hint') !== 'true';
    } catch {
      return true;
    }
  });
  const [pinRequired, setPinRequired] = useState(false);
  const [pinLocked, setPinLocked] = useState(false);
  const [syncProgress, setSyncProgress] = useState<SyncProgress | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const adapterRef = useRef<StorageAdapter | null>(null);
  const localAdapterRef = useRef<IndexedDBAdapter | null>(null);
  const projectLoadSeqRef = useRef(0);
  const chapterHydrateSeqRef = useRef(0);
  const chaptersHydratePromiseRef = useRef<Promise<ChapterRecord[]> | null>(null);
  const chaptersRef = useRef<ChapterRecord[]>(chapters);
  chaptersRef.current = chapters;

  const activeChapter = useMemo(
    () => chapters.find((c) => c.id === activeChapterId) ?? chapters[0] ?? null,
    [chapters, activeChapterId],
  );

  const {
    saveState,
    flushPendingChapterSaves,
    persistChapter,
    handleChangeContent,
    recoverChapters,
  } = useChapterAutoSave({
    adapterRef,
    activeChapter,
    chapters,
    storageMode: effectiveStorageMode,
    setChapters,
  });

  const [streakStore, setStreakStore] = useState<WritingStreakStore>(() =>
    readWritingStreakStore(),
  );
  const [streakOpen, setStreakOpen] = useState(false);
  const [exportStudioOpen, setExportStudioOpen] = useState(false);
  const [extraTelemetryLogs, setExtraTelemetryLogs] = useState<ExtraAiTelemetryEntry[]>(() =>
    readExtraAiTelemetryLogs(),
  );

  const streakSummary = useMemo(
    () => computeWritingStreakSummary(streakStore),
    [streakStore],
  );

  const handleChangeContentWithStreak = useCallback(
    (nextContent: string, targetChapterId?: string) => {
      const target = targetChapterId
        ? chaptersRef.current.find((c) => c.id === targetChapterId)
        : activeChapter;
      if (target && !target.body_deferred) {
        const prevWords = countWords(target.human_final_draft || '');
        const nextWords = countWords(nextContent);
        const delta = nextWords - prevWords;
        // Skip bulk paste of an entire old chapter into an empty chapter
        if (delta > 0 && !(prevWords === 0 && delta > 2000)) {
          setStreakStore(recordWordsDelta(delta));
        }
      }
      handleChangeContent(nextContent, targetChapterId);
    },
    [activeChapter, handleChangeContent],
  );

  const handleInlineEditTelemetryLog = useCallback(
    (log: PipelineStepLog) => {
      if (!project || !activeChapter) return;
      const updated = appendExtraAiTelemetryLog({
        projectId: project.id,
        chapterNum: activeChapter.chapter_num,
        log,
      });
      setExtraTelemetryLogs(updated);
    },
    [project, activeChapter],
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2800);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark', 'theme-oled', 'theme-sepia');
    let metaColor = '#141414';
    if (settings.theme === 'dark') {
      root.classList.add('dark');
      metaColor = '#141414';
    } else if (settings.theme === 'oled') {
      root.classList.add('dark', 'theme-oled');
      metaColor = '#000000';
    } else {
      root.classList.add('theme-sepia');
      metaColor = '#F4ECD8';
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', metaColor);
  }, [settings.theme]);

  const loadProjectData = useCallback(
    async (activeAdapter: StorageAdapter, activeProject: ProjectRecord) => {
      const seq = ++projectLoadSeqRef.current;
      chaptersHydratePromiseRef.current = null;
      const [
        loadedRuleDocs,
        loadedCodex,
        loadedKnowledge,
        loadedRpg,
        loadedArcs,
        loadedChaptersRaw,
      ] = await Promise.all([
        activeAdapter.getRuleDocs(activeProject.id),
        activeAdapter.getCodexEntries(activeProject.id),
        activeAdapter.getKnowledgeMatrix(activeProject.id),
        activeAdapter.getRpgStates(activeProject.id),
        activeAdapter.getArcOutlines(activeProject.id),
        activeAdapter.getChapterMetas
          ? activeAdapter.getChapterMetas(activeProject.id)
          : activeAdapter.getChapters(activeProject.id),
      ]);

      if (projectLoadSeqRef.current !== seq) return;

      const defaultChapter =
        loadedChaptersRaw.find((c) => c.chapter_num === activeProject.current_chapter) ??
        loadedChaptersRaw[loadedChaptersRaw.length - 1];

      // Hydrate active chapter body + any chapters belonging to this project that have pending draft rescue entries
      let loadedChapters = loadedChaptersRaw;
      if (activeAdapter.getChapterById) {
        const rescueMap = readDraftRescueMap();
        const idsToHydrate = new Set<string>();
        if (defaultChapter?.body_deferred) {
          idsToHydrate.add(defaultChapter.id);
        }
        for (const ch of loadedChaptersRaw) {
          if (ch.body_deferred && rescueMap[ch.id]) {
            idsToHydrate.add(ch.id);
          }
        }
        if (idsToHydrate.size > 0) {
          const fullRecords = await Promise.all(
            Array.from(idsToHydrate).map((id) => activeAdapter.getChapterById!(id)),
          );
          if (projectLoadSeqRef.current !== seq) return;
          const fullMap = new Map<string, ChapterRecord>();
          for (const rec of fullRecords) {
            if (rec) fullMap.set(rec.id, rec);
          }
          loadedChapters = loadedChaptersRaw.map((ch) => fullMap.get(ch.id) ?? ch);
        }
      }

      const hydratedChapters = recoverChapters(loadedChapters, activeAdapter);

      setProject(activeProject);
      setRuleDocs(loadedRuleDocs);
      setCodexEntries(loadedCodex);
      setKnowledgeMatrix(loadedKnowledge);
      setRpgStates(loadedRpg);
      setArcs(loadedArcs);
      setChapters(hydratedChapters);
      setActiveChapterId(defaultChapter?.id ?? '');

      try {
        localStorage.setItem(ACTIVE_PROJECT_STORAGE_KEY, activeProject.id);
      } catch {
        // Ignore storage errors
      }

      // Reset secondary lists before loading background tables for this project
      setCodexHistory([]);
      setHumanEditDiffs([]);
      setBackupSnapshots([]);
      setPipelineRuns([]);

      Promise.all([
        activeAdapter.getCodexHistory(activeProject.id),
        activeAdapter.getHumanEditDiffs(activeProject.id),
        activeAdapter.getBackupSnapshotMetas
          ? activeAdapter.getBackupSnapshotMetas(activeProject.id)
          : activeAdapter.getBackupSnapshots(activeProject.id),
        activeAdapter.getPipelineRuns(activeProject.id),
      ])
        .then(([loadedHistory, loadedDiffs, loadedBackups, loadedRuns]) => {
          if (projectLoadSeqRef.current !== seq) return;
          setCodexHistory(loadedHistory);
          setHumanEditDiffs(loadedDiffs);
          setBackupSnapshots(loadedBackups.slice(0, 20).map(toDeferredBackupSnapshot));
          setPipelineRuns(loadedRuns);
        })
        .catch((bgErr) => {
          if (projectLoadSeqRef.current !== seq) return;
          console.warn('Background secondary table hydration failed:', bgErr);
        });
    },
    [recoverChapters],
  );

  const selectAndHydrateChapter = useCallback(
    (chapterId: string) => {
      void flushPendingChapterSaves();
      setActiveChapterId(chapterId);
      const target = chaptersRef.current.find((c) => c.id === chapterId);
      const adapter = adapterRef.current;
      if (!target || !target.body_deferred || !adapter?.getChapterById) return;
      const seq = ++chapterHydrateSeqRef.current;
      const projectSeq = projectLoadSeqRef.current;
      void adapter
        .getChapterById(chapterId)
        .then((full) => {
          if (!full) return;
          if (projectLoadSeqRef.current !== projectSeq) return;
          if (chapterHydrateSeqRef.current !== seq) return;
          setChapters((prev) =>
            prev.map((c) => (c.id === full.id && c.body_deferred ? full : c)),
          );
        })
        .catch((err) => {
          console.warn('Failed to hydrate chapter body:', err);
        });
    },
    [flushPendingChapterSaves],
  );

  const ensureAllChaptersHydrated = useCallback(async (): Promise<ChapterRecord[]> => {
    const adapter = adapterRef.current;
    const currentProject = project;
    if (!adapter || !currentProject) return chaptersRef.current;
    const hasDeferred = chaptersRef.current.some((c) => c.body_deferred);
    if (!hasDeferred) return chaptersRef.current;
    if (chaptersHydratePromiseRef.current) return chaptersHydratePromiseRef.current;

    const projectSeq = projectLoadSeqRef.current;
    const promise = adapter
      .getChapters(currentProject.id)
      .then((allFull) => {
        if (projectLoadSeqRef.current !== projectSeq) return chaptersRef.current;
        const fullMap = new Map(allFull.map((c) => [c.id, c]));
        const merged = chaptersRef.current.map((existing) =>
          existing.body_deferred ? (fullMap.get(existing.id) ?? existing) : existing,
        );
        setChapters((prev) =>
          prev.map((existing) =>
            existing.body_deferred ? (fullMap.get(existing.id) ?? existing) : existing,
          ),
        );
        return merged;
      })
      .finally(() => {
        chaptersHydratePromiseRef.current = null;
      });

    chaptersHydratePromiseRef.current = promise;
    return promise;
  }, [project]);

  const hydrateWorkspace = useCallback(
    async (targetSettings: StudioSettings) => {
      setLoading(true);
      setLoadError(null);
      try {
        const { IndexedDBAdapter } = await import('./storage/IndexedDBAdapter');
        const localAdapter = new IndexedDBAdapter();
        await localAdapter.init();
        localAdapterRef.current = localAdapter;

        let activeAdapter: StorageAdapter = localAdapter;
        let fellBackToLocal = false;
        if (
          targetSettings.storageMode === 'cloud' &&
          targetSettings.supabase.url &&
          targetSettings.supabase.anonKey
        ) {
          try {
            const { SupabaseAdapter } = await import('./storage/SupabaseAdapter');
            const cloudAdapter = new SupabaseAdapter(targetSettings.supabase);
            await cloudAdapter.init();
            activeAdapter = cloudAdapter;
          } catch (cloudErr) {
            console.warn('Cloud init fallback to IndexedDB:', cloudErr);
            activeAdapter = localAdapter;
            fellBackToLocal = true;
          }
        }
        adapterRef.current = activeAdapter;
        setEffectiveStorageMode(activeAdapter.mode);
        if (fellBackToLocal) {
          showToast('Không kết nối được Đám mây — đang dùng bộ nhớ trên máy.');
        }

        const loadedProjects = await activeAdapter.getProjects();
        setProjects(loadedProjects);

        let savedProjectId: string | null = null;
        try {
          savedProjectId = localStorage.getItem(ACTIVE_PROJECT_STORAGE_KEY);
        } catch {
          // Ignore storage errors
        }

        const activeProject =
          (savedProjectId ? loadedProjects.find((p) => p.id === savedProjectId) : undefined) ??
          loadedProjects[0];
        if (!activeProject) {
          throw new Error('Không tìm thấy dữ liệu dự án trong bộ nhớ.');
        }

        await loadProjectData(activeAdapter, activeProject);
        // Unblock editor render immediately; secondary tables hydrate in background
        setLoading(false);
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : 'Không thể khởi tạo không gian làm việc.');
        setLoading(false);
      }
    },
    [loadProjectData, showToast],
  );

  useEffect(() => {
    let active = true;
    hydrateWorkspace(settings);

    // Layer 3: Request persistent storage so Android Chrome (4GB RAM) is less likely to evict IndexedDB
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      void (async () => {
        try {
          const alreadyPersisted = await navigator.storage.persisted?.();
          if (!alreadyPersisted) {
            await navigator.storage.persist();
          }
        } catch {
          // Ignore unsupported or denied storage persistence requests
        }
      })();
    }

    fetchProxyHealth(undefined, 3000)
      .then((health) => {
        if (!active) return;
        setPinRequired(health.pinRequired);
        setPinLocked(health.pinRequired && !health.pinValid);
        try {
          localStorage.setItem('novelforge_pin_required_hint', health.pinRequired ? 'true' : 'false');
        } catch {
          // Ignore storage quota errors
        }
      })
      .finally(() => {
        if (active) setPinChecked(true);
      });

    const handlePinRequired = () => {
      setPinRequired(true);
      setPinLocked(true);
      try {
        localStorage.setItem('novelforge_pin_required_hint', 'true');
      } catch {
        // Ignore
      }
    };
    window.addEventListener(PIN_REQUIRED_EVENT, handlePinRequired);
    return () => {
      active = false;
      window.removeEventListener(PIN_REQUIRED_EVENT, handlePinRequired);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeArc = useMemo(() => {
    if (!activeChapter) return arcs[0] ?? null;
    return arcs.find((a) => a.arc_code === activeChapter.arc_code) ?? arcs[0] ?? null;
  }, [arcs, activeChapter]);

  const adjacentChapters = useMemo(() => {
    if (!activeChapter) return { prevChapter: null, nextChapter: null };
    const sorted = [...chapters].sort((a, b) => a.chapter_num - b.chapter_num);
    const idx = sorted.findIndex((c) => c.id === activeChapter.id);
    if (idx < 0) return { prevChapter: null, nextChapter: null };
    const prev = idx > 0 ? sorted[idx - 1] : null;
    const next = idx < sorted.length - 1 ? sorted[idx + 1] : null;
    return {
      prevChapter: prev ? { id: prev.id, chapter_num: prev.chapter_num, title: prev.title } : null,
      nextChapter: next ? { id: next.id, chapter_num: next.chapter_num, title: next.title } : null,
    };
  }, [chapters, activeChapter]);

  const recentChapters = useMemo(
    () => [...chapters].sort((a, b) => b.chapter_num - a.chapter_num).slice(0, 3),
    [chapters],
  );

  const activeRpgState = useMemo(
    () => rpgStates.find((r) => r.is_current) ?? rpgStates[0] ?? null,
    [rpgStates],
  );

  const povCharacter = useMemo(() => {
    const code = activeChapter?.outline_json?.pov_code;
    if (!code) return undefined;
    return codexEntries.find((c) => c.code === code);
  }, [codexEntries, activeChapter]);

  const {
    activeRun,
    isPipelineRunning,
    streamingState,
    upsertRun,
    abortActivePipeline,
    handleRunSingleStep,
    handleRunOrResume,
    handlePasteExternalOutput,
    handlePauseRun,
    handleResetRun,
    handleUndoHardPatch,
    handleRespondSoftFix,
    handleAcceptAllSoftFixes,
    handleSelectCluster,
    handleUpdatePinnedCodex,
    handleSyncRunMode,
  } = usePipelineController({
    adapterRef,
    project,
    activeChapter,
    chapters,
    activeArc,
    ruleDocs,
    codexEntries,
    knowledgeMatrix,
    activeRpgState,
    settings,
    pipelineRuns,
    setPipelineRuns,
    setChapters,
    persistChapter,
    showToast,
  });

  const quickCharacters = useMemo<Array<{ code: string; name: string }>>(() => {
    const out: Array<{ code: string; name: string }> = [];
    const seen = new Set<string>();
    const byCode = new Map<string, CodexEntry>();
    for (const entry of codexEntries) {
      byCode.set(entry.code.trim().toUpperCase(), entry);
    }

    const pushCode = (rawCode?: string) => {
      if (!rawCode || out.length >= 6) return;
      const key = rawCode.trim().toUpperCase();
      if (!key || seen.has(key)) return;
      const entry = byCode.get(key);
      if (!entry || entry.category !== 'character' || !entry.name?.trim()) return;
      seen.add(key);
      out.push({ code: entry.code, name: entry.name.trim() });
    };

    if (povCharacter?.name?.trim()) {
      const key = povCharacter.code.trim().toUpperCase();
      seen.add(key);
      out.push({ code: povCharacter.code, name: povCharacter.name.trim() });
    }

    for (const card of activeChapter?.outline_json?.scene_cards ?? []) {
      for (const code of card.codex_codes ?? []) {
        pushCode(code);
      }
    }

    for (const code of activeRun?.checkpoint_data?.pinned_codex_codes ?? []) {
      pushCode(code);
    }

    if (out.length < 4) {
      for (const entry of codexEntries) {
        if (out.length >= 6) break;
        if (entry.category === 'character' && entry.status === 'active' && entry.name?.trim()) {
          const key = entry.code.trim().toUpperCase();
          if (!seen.has(key)) {
            seen.add(key);
            out.push({ code: entry.code, name: entry.name.trim() });
          }
        }
      }
    }

    return out.slice(0, 6);
  }, [codexEntries, povCharacter, activeChapter?.outline_json?.scene_cards, activeRun?.checkpoint_data?.pinned_codex_codes]);

  const freeChat = useFreeChat({
    project,
    chapter: activeChapter,
    activeArc,
    ruleDocs,
    codexEntries,
    settings,
    onTelemetryLog: handleInlineEditTelemetryLog,
  });

  const [agentStudioMode, setAgentStudioMode] = useState<'pipeline' | 'free_chat'>('pipeline');
  const [agentPipelineNote, setAgentPipelineNote] = useState<string>('');

  useEffect(() => {
    setAgentPipelineNote('');
  }, [activeChapterId]);

  const isAnyAgentBusy = isPipelineRunning || freeChat.isFreeChatStreaming;

  const {
    projectStatsMap,
    handleSelectProject,
    handleCreateProject,
    handleRenameProject,
    handleDeleteProject,
  } = useProjectManager({
    adapterRef,
    activeSheet,
    projects,
    project,
    ruleDocs,
    codexEntries,
    chapters,
    arcs,
    activeArc,
    activeChapter,
    setProjects,
    setProject,
    setActiveSheet,
    flushPendingChapterSaves,
    abortActivePipeline,
    stopFreeChat: freeChat.handleStopFreeChat,
    loadProjectData,
    showToast,
  });

  const effectiveDriveBridge = useMemo<DriveBridgeConfig>(() => {
    const projectFolder = project?.settings?.driveFolderId?.trim();
    return projectFolder
      ? { ...settings.driveBridge, folderId: projectFolder }
      : settings.driveBridge;
  }, [project?.settings?.driveFolderId, settings.driveBridge]);

  const effectiveSettings = useMemo<StudioSettings>(
    () => ({ ...settings, driveBridge: effectiveDriveBridge }),
    [settings, effectiveDriveBridge],
  );

  const isRpgEnabled = project?.settings?.enableRpgTracking !== false;
  useEffect(() => {
    if (!isRpgEnabled && vaultSubTab === 'rpg') {
      setVaultSubTab('chapters');
    }
  }, [isRpgEnabled, vaultSubTab]);

  const activeToneKey = activeChapter?.outline_json?.tone;
  const enableSystemBracketLint = project?.settings?.enableSystemBracketLint ?? true;
  const ignoredLintTerms = activeChapter?.outline_json?.ignored_lint_terms;
  const disabledLintTerms = project?.settings?.disabledLintTerms;
  const [debouncedLintText, setDebouncedLintText] = useState(
    activeChapter?.human_final_draft || '',
  );
  useEffect(() => {
    setDebouncedLintText(activeChapter?.human_final_draft || '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeChapter?.id]);
  useEffect(() => {
    const text = activeChapter?.human_final_draft || '';
    const timer = window.setTimeout(() => setDebouncedLintText(text), 350);
    return () => window.clearTimeout(timer);
  }, [activeChapter?.id, activeChapter?.human_final_draft]);

  useEffect(() => {
    if (activeSheet === 'skills' || importHubOpen || Boolean(driveBatchConfig)) {
      void ensureAllChaptersHydrated();
    }
  }, [activeSheet, importHubOpen, driveBatchConfig, ensureAllChaptersHydrated]);

  const lintReport = useTier1LintWorker(
    debouncedLintText,
    ruleDocs,
    activeToneKey,
    {
      enableSystemBracketLint,
      ignoredTerms: ignoredLintTerms,
      disabledTerms: disabledLintTerms,
    },
    activeChapter?.id,
  );

  const handleApplySingleFix = useCallback(
    async (match: LintMatch, replacement: string) => {
      if (!activeChapter) return;
      const { applySinglePatch } = await import('./engines/codePatcher');
      const patched = applySinglePatch(activeChapter.human_final_draft || '', match, replacement);
      setDebouncedLintText(patched.patchedText);
      const updated: ChapterRecord = {
        ...activeChapter,
        human_final_draft: patched.patchedText,
        word_count: countWords(patched.patchedText),
        bridge_excerpt: computeBridgeExcerpt(patched.patchedText),
      };
      await persistChapter(updated);
      showToast(
        replacement === ''
          ? `Đã xóa cụm “${match.matchedText}” khỏi bản thảo.`
          : `Đã vá “${match.matchedText}” → “${replacement}”`,
      );
    },
    [activeChapter, persistChapter, showToast],
  );

  const handleApplyAllDeterministicFixes = useCallback(async () => {
    if (!activeChapter || !project || !adapterRef.current) return;
    const autoFixableCount = lintReport.matches.filter(
      (m) => m.suggestions.length > 0 && !m.manualOnly,
    ).length;
    if (autoFixableCount === 0) {
      showToast(
        'Chưa có lỗi nào gắn từ thay thế tự động — hãy sửa từng mục hoặc gắn gợi ý trong mục Từ cấm.',
      );
      return;
    }

    const [{ createAtomicBackupSnapshot }, { applyDeterministicPatches }] = await Promise.all([
      import('./engines/backupVault'),
      import('./engines/codePatcher'),
    ]);
    const snap = await createAtomicBackupSnapshot(adapterRef.current, {
      projectId: project.id,
      triggerReason: `pre_patch_ch${activeChapter.chapter_num}`,
      chapterNum: activeChapter.chapter_num,
      codexEntries,
      knowledgeMatrix,
      rpgStates,
      activeArcOutline: activeArc,
      chapter: activeChapter,
    });
    setBackupSnapshots((prev) => [toDeferredBackupSnapshot(snap), ...prev].slice(0, 20));

    const res = applyDeterministicPatches(
      activeChapter.human_final_draft || '',
      lintReport.matches,
    );
    setDebouncedLintText(res.patchedText);
    const updated: ChapterRecord = {
      ...activeChapter,
      human_final_draft: res.patchedText,
      word_count: countWords(res.patchedText),
      bridge_excerpt: computeBridgeExcerpt(res.patchedText),
    };
    await persistChapter(updated);
    showToast(`Đã sửa ${res.appliedCount} cụm từ cấm (0 tốn phí · đã lưu bản dự phòng).`);
  }, [
    activeChapter,
    project,
    codexEntries,
    knowledgeMatrix,
    rpgStates,
    activeArc,
    lintReport.matches,
    persistChapter,
    showToast,
  ]);

  const handleIgnoreLintTermForChapter = useCallback(
    async (term: string) => {
      if (!activeChapter) return;
      const clean = term.trim().toLowerCase();
      if (!clean) return;
      const prev = activeChapter.outline_json?.ignored_lint_terms ?? [];
      if (prev.some((t) => t.trim().toLowerCase() === clean)) return;
      const updated: ChapterRecord = {
        ...activeChapter,
        outline_json: {
          ...activeChapter.outline_json,
          ignored_lint_terms: [...prev, clean],
        },
      };
      await persistChapter(updated);
      showToast(`Đã bỏ qua “${term.trim()}” trong Ch.${activeChapter.chapter_num}.`);
    },
    [activeChapter, persistChapter, showToast],
  );

  const handleRestoreChapterIgnoredTerms = useCallback(
    async (term?: string) => {
      if (!activeChapter) return;
      const prev = activeChapter.outline_json?.ignored_lint_terms ?? [];
      if (prev.length === 0) return;
      const next = term
        ? prev.filter((t) => t.trim().toLowerCase() !== term.trim().toLowerCase())
        : [];
      const updated: ChapterRecord = {
        ...activeChapter,
        outline_json: {
          ...activeChapter.outline_json,
          ignored_lint_terms: next,
        },
      };
      await persistChapter(updated);
      showToast(
        term
          ? `Đã bật lại “${term.trim()}” trong Ch.${activeChapter.chapter_num}.`
          : `Đã khôi phục tất cả từ bỏ qua ở Ch.${activeChapter.chapter_num}.`,
      );
    },
    [activeChapter, persistChapter, showToast],
  );

  const handleToggleDisabledLintTerm = useCallback(
    async (term: string, disabled: boolean) => {
      if (!project || !adapterRef.current) return;
      const clean = term.trim().toLowerCase();
      if (!clean) return;
      const prev = project.settings?.disabledLintTerms ?? [];
      const exists = prev.some((t) => t.trim().toLowerCase() === clean);
      if (disabled && exists) {
        showToast(`“${term.trim()}” đã được tắt từ trước.`);
        return;
      }
      if (!disabled && !exists) return;
      const nextTerms = disabled
        ? [...prev, clean]
        : prev.filter((t) => t.trim().toLowerCase() !== clean);
      const nextProject: ProjectRecord = {
        ...project,
        settings: {
          ...project.settings,
          disabledLintTerms: nextTerms,
        },
      };
      await adapterRef.current.saveProject(nextProject);
      setProject(nextProject);
      setProjects((list) => list.map((p) => (p.id === nextProject.id ? nextProject : p)));
      showToast(
        disabled
          ? `Đã tắt từ cấm “${term.trim()}” trên toàn truyện.`
          : `Đã bật lại từ cấm “${term.trim()}” trên toàn truyện.`,
      );
    },
    [project, showToast],
  );

  const {
    handleCreateChapter,
    handleRenameChapter,
    handleDeleteChapter,
    handleAssignChapterArc,
    handleUploadArcMarkdown,
    handleSyncSection1ToCodex,
    handleCreateArc,
    handleSaveCodexEntry,
    handleDeleteCodexEntry,
    handleSaveKnowledgeEntry,
    handleDeleteKnowledgeEntry,
    handleSaveRpgState,
    handleCreateManualBackup,
    handleRestoreBackup,
    handleDeleteBackup,
    handleClearOldBackups,
  } = useVaultCrudHandlers({
    adapterRef,
    project,
    activeChapter,
    activeChapterId,
    chapters,
    arcs,
    activeArc,
    codexEntries,
    knowledgeMatrix,
    rpgStates,
    ruleDocs,
    backupSnapshots,
    setChapters,
    setActiveChapterId,
    setActiveSheet,
    setArcs,
    setCodexEntries,
    setKnowledgeMatrix,
    setRpgStates,
    setRuleDocs,
    setBackupSnapshots,
    showToast,
  });

  // ReviewLockSheet handlers
  const handleApplyDeltaItem = useCallback(
    async (delta: ChapterDeltaItem) => {
      if (!activeChapter || !project || !adapterRef.current) return;
      const targetCodex = codexEntries.find((c) => c.code === delta.entity_code);
      const beforeSnapshot = targetCodex
        ? { current_state: targetCodex.current_state, status: targetCodex.status }
        : null;

      if (targetCodex) {
        const updatedCodex: CodexEntry = {
          ...targetCodex,
          current_state: delta.after_state,
          status: delta.change_type === 'archived' ? 'archived' : targetCodex.status,
          updated_at: new Date().toISOString(),
        };
        await adapterRef.current.saveCodexEntry(updatedCodex);
        setCodexEntries((prev) => prev.map((c) => (c.id === updatedCodex.id ? updatedCodex : c)));
      }

      const historyRec: CodexHistoryRecord = {
        id: createUuid(),
        project_id: project.id,
        chapter_num: activeChapter.chapter_num,
        entity_code: delta.entity_code,
        change_type: delta.change_type,
        before_snapshot: beforeSnapshot,
        after_snapshot: { current_state: delta.after_state, summary: delta.summary },
        created_at: new Date().toISOString(),
      };
      await adapterRef.current.saveCodexHistory(historyRec);
      setCodexHistory((prev) => [historyRec, ...prev]);

      const updatedChapter: ChapterRecord = {
        ...activeChapter,
        delta_log: activeChapter.delta_log.map((d) =>
          d.id === delta.id ? { ...d, applied: true } : d,
        ),
      };
      await persistChapter(updatedChapter);
      showToast(`Đã ghi nhận biến động ${delta.entity_code} vào Hồ sơ & Lịch sử.`);
    },
    [activeChapter, project, codexEntries, persistChapter, showToast],
  );

  const handleUpdateChapterMeta = useCallback(
    async (patch: Partial<ChapterRecord>) => {
      if (!activeChapter) return;
      await persistChapter({ ...activeChapter, ...patch });
    },
    [activeChapter, persistChapter],
  );

  const handlePushToChapterPremise = useCallback(
    async (incomingText: string, mode: 'append' | 'replace') => {
      if (!activeChapter) return;
      const nextPremise = mergeChapterPremise(
        activeChapter.outline_json?.premise,
        incomingText,
        mode,
      );
      await persistChapter({
        ...activeChapter,
        outline_json: {
          ...activeChapter.outline_json,
          premise: nextPremise,
        },
      });
      showToast(
        mode === 'replace'
          ? `Đã thay Trọng tâm Ch.${activeChapter.chapter_num}.`
          : `Đã nối vào Trọng tâm Ch.${activeChapter.chapter_num}.`,
      );
    },
    [activeChapter, persistChapter, showToast],
  );

  // Section 5.3 Step 7 — 4-Step Atomic Commit Sequence (after Checkpoint 2 Preview)
  const handleCommitLockinDelta = useCallback(
    async (delta: LockinDelta) => {
      if (!activeChapter || !project || !adapterRef.current) return;
      const { commitAtomicLockinDelta } = await import('./engines/pipelineEngine');
      const result = await commitAtomicLockinDelta(delta, {
        adapter: adapterRef.current,
        project,
        settings,
        ruleDocs,
        codexEntries,
        knowledgeMatrix,
        rpgState: activeRpgState,
        activeArc,
        chapter: activeChapter,
        allChapters: chapters,
      });

      setBackupSnapshots((prev) => [toDeferredBackupSnapshot(result.snapshot), ...prev].slice(0, 20));
      setCodexEntries(result.updatedCodex);
      setKnowledgeMatrix(result.updatedKnowledge);
      if (result.updatedRpg) {
        const uRpg = result.updatedRpg;
        setRpgStates((prev) => prev.map((r) => (r.id === uRpg.id ? uRpg : r)));
      }
      if (result.updatedArc) {
        const uArc = result.updatedArc;
        setArcs((prev) => prev.map((a) => (a.id === uArc.id ? uArc : a)));
      }
      setChapters((prev) =>
        prev.map((c) => (c.id === result.lockedChapter.id ? result.lockedChapter : c)),
      );
      if (result.newHistory.length > 0) {
        setCodexHistory((prev) => [...result.newHistory, ...prev]);
      }
      setHumanEditDiffs((prev) => [
        result.diffRecord,
        ...prev.filter((d) => d.chapter_num !== activeChapter.chapter_num),
      ]);

      if (activeRun) {
        const doneRun: PipelineRunRecord = {
          ...activeRun,
          status: 'completed',
          checkpoint_data: {
            ...activeRun.checkpoint_data,
            awaiting_checkpoint: null,
          },
          updated_at: new Date().toISOString(),
        };
        await adapterRef.current.savePipelineRun(doneRun);
        upsertRun(doneRun);
      }

      const baseProject = result.updatedProject ?? project;
      if (activeChapter.chapter_num >= baseProject.current_chapter) {
        const nextProject: ProjectRecord = {
          ...baseProject,
          current_chapter: activeChapter.chapter_num + 1,
        };
        await adapterRef.current.saveProject(nextProject);
        setProject(nextProject);
        setProjects((prev) => prev.map((p) => (p.id === nextProject.id ? nextProject : p)));
      } else if (result.updatedProject) {
        const uProj = result.updatedProject;
        setProject(uProj);
        setProjects((prev) => prev.map((p) => (p.id === uProj.id ? uProj : p)));
      }

      showToast(
        result.historicalMode
          ? `Đã khóa sổ lại Ch.${activeChapter.chapter_num} (chế độ chương cũ — giữ nguyên trạng thái hiện hành).`
          : `Atomic Commit hoàn tất · Ch.${activeChapter.chapter_num} đã Khóa Sổ (Diff ${result.diffRecord.retention_rate}%).`,
      );
    },
    [
      activeChapter,
      project,
      settings,
      ruleDocs,
      codexEntries,
      knowledgeMatrix,
      activeRpgState,
      activeArc,
      chapters,
      activeRun,
      upsertRun,
      showToast,
    ],
  );

  const handleLockChapter = useCallback(
    async (
      metaOverride?: Partial<Pick<ChapterRecord, 'summary_short' | 'no_repeat_checklist'>>,
    ) => {
      if (!activeChapter || !project || !adapterRef.current) return;
      const { createAtomicBackupSnapshot } = await import('./engines/backupVault');
      const snap = await createAtomicBackupSnapshot(adapterRef.current, {
        projectId: project.id,
        triggerReason: `pre_lockin_ch${activeChapter.chapter_num}`,
        chapterNum: activeChapter.chapter_num,
        codexEntries,
        knowledgeMatrix,
        rpgStates,
        activeArcOutline: activeArc,
        chapter: activeChapter,
      });
      setBackupSnapshots((prev) => [toDeferredBackupSnapshot(snap), ...prev].slice(0, 20));

      const humanText = activeChapter.human_final_draft || '';
      const aiText = activeChapter.ai_clean_draft || humanText;
      const bridge = computeBridgeExcerpt(humanText);
      const retention = computeRetentionRate(aiText, humanText);

      const diffRecord: HumanEditDiffRecord = {
        id: createUuid(),
        project_id: project.id,
        chapter_num: activeChapter.chapter_num,
        ai_text: aiText.slice(0, 4000),
        human_text: humanText.slice(0, 4000),
        retention_rate: retention,
        analyzed_in_batch_id: null,
        created_at: new Date().toISOString(),
      };
      await adapterRef.current.saveHumanEditDiff(diffRecord);
      setHumanEditDiffs((prev) => [
        diffRecord,
        ...prev.filter((d) => d.chapter_num !== activeChapter.chapter_num),
      ]);

      const lockedChapter: ChapterRecord = {
        ...activeChapter,
        ...(metaOverride?.summary_short !== undefined
          ? { summary_short: metaOverride.summary_short }
          : {}),
        ...(metaOverride?.no_repeat_checklist !== undefined
          ? { no_repeat_checklist: metaOverride.no_repeat_checklist }
          : {}),
        status: 'locked',
        word_count: countWords(humanText),
        bridge_excerpt: bridge,
        locked_at: new Date().toISOString(),
      };
      await persistChapter(lockedChapter);

      if (activeChapter.chapter_num >= project.current_chapter) {
        const nextProject: ProjectRecord = {
          ...project,
          current_chapter: activeChapter.chapter_num + 1,
        };
        await adapterRef.current.saveProject(nextProject);
        setProject(nextProject);
        setProjects((prev) => prev.map((p) => (p.id === nextProject.id ? nextProject : p)));
      }

      showToast(`Đã chốt Ch.${activeChapter.chapter_num} · Đã lưu sao lưu & so sánh (${retention}%).`);
    },
    [
      activeChapter,
      project,
      codexEntries,
      knowledgeMatrix,
      rpgStates,
      activeArc,
      persistChapter,
      showToast,
    ],
  );

  const handleCommitProseToCanvas = useCallback(
    async (text: string) => {
      if (!activeChapter) return;
      const updated: ChapterRecord = {
        ...activeChapter,
        ai_clean_draft: text,
        human_final_draft: text,
        word_count: countWords(text),
        bridge_excerpt: computeBridgeExcerpt(text),
        status: 'drafting',
      };
      await persistChapter(updated);
      setActiveSheet('write');
      showToast('Đã đưa bản thảo lên khung viết & lưu bản nháp AI.');
    },
    [activeChapter, persistChapter, showToast],
  );

  const {
    handleQuickAddBannedPhrase,
    handleSaveBannedRule,
    handleDeleteBannedRule,
    handleSeedDefaultSkills,
    handleImportRuleDocFromDrive,
    handlePushBackupToDrive,
    handleCommitBatchDocs,
    handleImportCodex01Items,
    handleImportLawCodexItems,
    handleImportChapters,
  } = useWorkspaceImportHandlers({
    adapterRef,
    project,
    activeChapter,
    chapters,
    ruleDocs,
    codexEntries,
    knowledgeMatrix,
    rpgStates,
    arcs,
    activeArc,
    setRuleDocs,
    setCodexEntries,
    setKnowledgeMatrix,
    setRpgStates,
    setArcs,
    setChapters,
    setBackupSnapshots,
    setProject,
    setProjects,
    showToast,
  });

  const handleSaveDefaultSuggestion = useCallback(
    async (match: LintMatch, replacement: string) => {
      const cleanRep = replacement.trim();
      if (!cleanRep) return;
      const merged = Array.from(new Set([...match.suggestions.filter(Boolean), cleanRep]));
      await handleSaveBannedRule({
        existingRuleId: match.ruleId && !match.ruleId.startsWith('fmt_') && !match.ruleId.startsWith('tone_')
          ? match.ruleId
          : undefined,
        phrase: match.matchedText,
        mode: 'replace',
        replacements: merged,
        note: match.note,
      });
    },
    [handleSaveBannedRule],
  );

  const handleSaveSettings = useCallback(
    async (next: StudioSettings) => {
      setSettings(next);
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
      const storageChanged =
        next.storageMode !== settings.storageMode ||
        (next.storageMode === 'cloud' &&
          (next.supabase.url !== settings.supabase.url ||
            next.supabase.anonKey !== settings.supabase.anonKey));
      if (storageChanged) {
        await hydrateWorkspace(next);
      }
    },
    [settings.storageMode, settings.supabase.url, settings.supabase.anonKey, hydrateWorkspace],
  );

  const handleSaveRuleDoc = useCallback(async (doc: RuleDocRecord) => {
    if (!adapterRef.current) return;
    const compiled = compileStructuredRulesForDoc(doc.doc_key, doc.content_md);
    const normalizedDoc: RuleDocRecord = {
      ...doc,
      structured_json: compiled ?? doc.structured_json,
    };
    await adapterRef.current.saveRuleDoc(normalizedDoc);
    setRuleDocs((prev) => {
      const idx = prev.findIndex(
        (d) => d.id === normalizedDoc.id || d.doc_key === normalizedDoc.doc_key,
      );
      const next =
        idx >= 0 ? prev.map((d, i) => (i === idx ? normalizedDoc : d)) : [...prev, normalizedDoc];
      return next.sort((a, b) => a.doc_key.localeCompare(b.doc_key));
    });
  }, []);

  const handleSyncLocalToCloud = useCallback(async (url: string, anonKey: string) => {
    if (!localAdapterRef.current) return;
    const { SupabaseAdapter } = await import('./storage/SupabaseAdapter');
    const cloud = new SupabaseAdapter({ url, anonKey });
    await cloud.init();
    await cloud.syncFromLocal(localAdapterRef.current, setSyncProgress);
  }, []);

  const handleOpenGlobalSearch = useCallback(async () => {
    await flushPendingChapterSaves();
    await ensureAllChaptersHydrated();
    setGlobalSearchOpen(true);
  }, [flushPendingChapterSaves, ensureAllChaptersHydrated]);

  const handleJumpToSearchHit = useCallback(
    async (hit: GlobalSearchHitGroup) => {
      await flushPendingChapterSaves();
      setGlobalSearchOpen(false);
      let switchedProject = false;
      if (project && hit.projectId !== project.id) {
        await handleSelectProject(hit.projectId);
        switchedProject = true;
      }
      if (hit.targetType === 'chapter') {
        selectAndHydrateChapter(hit.recordId);
        setActiveSheet('write');
      } else if (hit.targetType === 'arc') {
        setFocusArcRequest((prev) => ({ arcId: hit.recordId, nonce: (prev?.nonce ?? 0) + 1 }));
        setVaultSubTab('arcs');
        setActiveSheet('vault');
      } else {
        const lookupEntries =
          switchedProject && adapterRef.current
            ? await adapterRef.current.getCodexEntries(hit.projectId)
            : codexEntries;
        const targetEntry = lookupEntries.find((e) => e.id === hit.recordId);
        if (targetEntry?.status === 'archived' || hit.subtitle === '02. Kho lưu') {
          setVaultSubTab('archive');
        } else if (
          targetEntry?.category === 'mechanic_law' ||
          (targetEntry && /^LAW_/i.test(targetEntry.code.trim()))
        ) {
          setVaultSubTab('laws');
        } else {
          setVaultSubTab('active');
        }
        setFocusEntryRequest((prev) => ({ entryId: hit.recordId, nonce: (prev?.nonce ?? 0) + 1 }));
        setActiveSheet('vault');
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [flushPendingChapterSaves, project, handleSelectProject, selectAndHydrateChapter, codexEntries],
  );

  const handleExecuteGlobalReplace = useCallback(
    async (payload: {
      scope: 'current' | 'all';
      query: string;
      replacement: string;
      caseSensitive: boolean;
      accentInsensitive?: boolean;
      selectedHits: GlobalSearchHitGroup[];
    }) => {
      if (!adapterRef.current || !project) return;
      await flushPendingChapterSaves();
      const hydratedCurrentChapters = await ensureAllChaptersHydrated();
      const adapter = adapterRef.current;

      const keysByProject = new Map<string, Set<string>>();
      for (const hit of payload.selectedHits) {
        const set = keysByProject.get(hit.projectId) ?? new Set<string>();
        set.add(hit.key);
        keysByProject.set(hit.projectId, set);
      }

      let totalUpdatedItems = 0;
      let totalReplacements = 0;

      for (const [targetProjectId, keySet] of keysByProject.entries()) {
        if (targetProjectId === project.id) {
          const res = await applyReplaceOnProjectData({
            adapter,
            project,
            query: payload.query,
            replacement: payload.replacement,
            caseSensitive: payload.caseSensitive,
            accentInsensitive: payload.accentInsensitive,
            selectedKeys: keySet,
            chapters: hydratedCurrentChapters,
            arcs,
            codexEntries,
            knowledgeMatrix,
            rpgStates,
            activeArc,
            activeChapter,
            ruleDocs,
          });
          if (res.updatedCount > 0) {
            setChapters(res.updatedChapters);
            setArcs(res.updatedArcs);
            setCodexEntries(res.updatedCodex);
            if (res.snapshot) {
              setBackupSnapshots((prev) =>
                [toDeferredBackupSnapshot(res.snapshot!), ...prev].slice(0, 20),
              );
            }
            totalUpdatedItems += res.updatedCount;
            totalReplacements += res.totalReplacements;
          }
        } else {
          const targetProject = projects.find((p) => p.id === targetProjectId);
          if (!targetProject) continue;
          const [pChapters, pArcs, pCodex, pKnowledge, pRpg, pRules] = await Promise.all([
            adapter.getChapters(targetProjectId),
            adapter.getArcOutlines(targetProjectId),
            adapter.getCodexEntries(targetProjectId),
            adapter.getKnowledgeMatrix(targetProjectId),
            adapter.getRpgStates(targetProjectId),
            adapter.getRuleDocs(targetProjectId),
          ]);
          const pActiveArc = pArcs.find((a) => a.status === 'active') ?? pArcs[0] ?? null;
          const res = await applyReplaceOnProjectData({
            adapter,
            project: targetProject,
            query: payload.query,
            replacement: payload.replacement,
            caseSensitive: payload.caseSensitive,
            accentInsensitive: payload.accentInsensitive,
            selectedKeys: keySet,
            chapters: pChapters,
            arcs: pArcs,
            codexEntries: pCodex,
            knowledgeMatrix: pKnowledge,
            rpgStates: pRpg,
            activeArc: pActiveArc,
            activeChapter: null,
            ruleDocs: pRules,
          });
          totalUpdatedItems += res.updatedCount;
          totalReplacements += res.totalReplacements;
        }
      }

      if (totalUpdatedItems > 0) {
        showToast(`Đã sao lưu & thay ${totalReplacements} vị trí trong ${totalUpdatedItems} mục.`);
      } else {
        showToast('Không có mục nào khớp để thay thế.');
      }
    },
    [
      project,
      projects,
      flushPendingChapterSaves,
      ensureAllChaptersHydrated,
      arcs,
      codexEntries,
      knowledgeMatrix,
      rpgStates,
      activeArc,
      activeChapter,
      ruleDocs,
      showToast,
    ],
  );

  if (loading || !pinChecked) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center nf-canvas-bg text-[#6F5F4B] dark:text-[#A6ADB9] oled:text-[#A1A1AA] text-sm font-display">
        Đang khởi tạo không gian viết...
      </div>
    );
  }

  if (pinLocked) {
    return (
      <Suspense fallback={null}>
        <PinLockScreen onUnlocked={() => setPinLocked(false)} />
      </Suspense>
    );
  }

  if (loadError || !project || !activeChapter) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center p-6 nf-canvas-bg text-center">
        <div className="max-w-sm space-y-3">
          <h1 className="font-display text-lg font-semibold text-[#2A2117] dark:text-[#F5F5F5] oled:text-[#F0EEE9]">
            Không thể mở NovelForge
          </h1>
          <p className="text-xs text-[#6F5F4B] dark:text-[#A1A1AA] oled:text-[#A1A1AA]">
            {loadError || 'Thiếu dữ liệu khởi tạo.'}
          </p>
        </div>
      </div>
    );
  }

  const screenMeta: Record<'vault' | 'review', { title: string; subtitle: string }> = {
    vault: {
      title: 'Tài liệu dự án',
      subtitle: `${arcs.length} chặng · ${chapters.length} chương · ${codexEntries.filter((e) => e.status !== 'archived').length} hồ sơ · ${backupSnapshots.length} sao lưu`,
    },
    review: {
      title: 'Kiểm duyệt & Khóa sổ',
      subtitle: `Ch.${activeChapter.chapter_num} · ${lintReport.matches.length} lỗi từ cấm · Kho luật & khóa sổ`,
    },
  };

  const renderScreenHeader = (tab: 'vault' | 'review', extraBottom?: React.ReactNode) => (
    <header className="sticky top-0 z-30 pt-safe border-b sepia:bg-[#F4ECD8]/96 sepia:border-[#E2D6BC]/90 dark:bg-[#141414]/96 dark:border-[#242424] oled:bg-black/96 oled:border-[#262626]">
      <div className="max-w-3xl mx-auto h-14 px-3 sm:px-6 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="min-h-[40px] min-w-[40px] -ml-1 flex items-center justify-center rounded-full text-[#2A2117] dark:text-[#F3F3F3] hover:bg-black/5 dark:hover:bg-white/10 nf-tap cursor-pointer shrink-0"
            aria-label="Mở thanh điều hướng"
          >
            <span className="flex flex-col gap-[4.5px] w-[17px]" aria-hidden="true">
              <span className="block h-[1.8px] w-full rounded-full bg-current" />
              <span className="block h-[1.8px] w-[11px] rounded-full bg-current" />
            </span>
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-base font-semibold leading-tight text-[#231B12] dark:text-[#F5F5F5] truncate">
              {screenMeta[tab].title}
            </h1>
            <p className="text-[11px] text-[#6F5F4B] dark:text-[#A1A1AA] truncate">
              {screenMeta[tab].subtitle}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          {tab === 'vault' && (
            <button
              type="button"
              onClick={() => setImportHubOpen(true)}
              className="inline-flex items-center gap-1 min-h-[36px] px-3 mr-0.5 rounded-full border sepia:border-[#C89B54]/45 sepia:bg-[#C89B54]/14 sepia:text-[#8C5E1A] dark:border-[#3B82F6]/45 dark:bg-[#3B82F6]/16 dark:text-[#93C5FD] text-xs font-semibold whitespace-nowrap nf-tap cursor-pointer shrink-0"
              aria-label="Mở trung tâm nhập tài liệu"
            >
              <Upload className="w-3.5 h-3.5 shrink-0" />
              <span>Nhập</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setActiveSheet('write')}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-[#5D4E3B] dark:text-[#A1A1AA] sepia:hover:text-[#8C5E1A] dark:hover:text-[#60A5FA] hover:bg-black/5 dark:hover:bg-white/10 nf-tap cursor-pointer"
            aria-label="Về Bản thảo"
            title="Về Bản thảo"
          >
            <PenLine className="w-[17px] h-[17px]" />
          </button>
          <button
            type="button"
            onClick={() => setActiveSheet('agent')}
            className="relative min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full sepia:text-[#8C5E1A] dark:text-[#60A5FA] sepia:hover:bg-[#C89B54]/12 dark:hover:bg-[#3B82F6]/16 nf-tap cursor-pointer"
            aria-label="Mở Trợ lý AI"
            title="Mở Trợ lý AI"
          >
            <Bot className="w-[18px] h-[18px]" />
            {isAnyAgentBusy && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full sepia:bg-[#C89B54] dark:bg-[#3B82F6] animate-pulse" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="hidden sm:flex min-h-[40px] min-w-[40px] -mr-1 items-center justify-center rounded-full text-[#5D4E3B] hover:text-[#2A2117] dark:text-[#A1A1AA] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 nf-tap cursor-pointer"
            aria-label="Mở cài đặt phòng viết"
          >
            <Settings className="w-[18px] h-[18px]" />
          </button>
        </div>
      </div>
      {extraBottom}
    </header>
  );

  const skillCount = ruleDocs.filter(
    (d) => d.doc_key.startsWith('skill_') && d.content_md.trim().length > 0,
  ).length;

  const activeWordGoal = getWordGoalStatus(
    lintReport.wordCount,
    project.settings?.wordCountMin ?? 1500,
    project.settings?.wordCountMax ?? 2000,
  );

  return (
    <div className="min-h-screen nf-canvas-bg sepia:selection:bg-[#C89B54]/30 dark:selection:bg-[#3B82F6]/30">
      {/* VIEW 1: BẢN THẢO (Full-Screen Editorial Canvas) */}
      {activeSheet === 'write' && (
        <>
          <TopMicroBar
            project={project}
            chapter={activeChapter}
            wordCount={lintReport.wordCount}
            lintIssueCount={lintReport.matches.length}
            wordGoalProgressPct={activeWordGoal.progressPct}
            wordGoalState={activeWordGoal.state}
            saveState={saveState}
            storageMode={effectiveStorageMode}
            isPipelineRunning={isAnyAgentBusy}
            hidden={hideTopBar}
            theme={settings.theme}
            readerFont={settings.readerFont}
            readerFontSize={settings.readerFontSize}
            onOpenSidebar={() => setSidebarOpen(true)}
            onOpenAgent={() => setActiveSheet('agent')}
            onOpenArcSheet={() => {
              setVaultSubTab('chapters');
              setActiveSheet('vault');
            }}
            onOpenReviewSheet={() => {
              setReviewInitialTab('errors');
              setActiveSheet('review');
            }}
            onChangeTheme={(theme) => handleSaveSettings({ ...settings, theme })}
            onChangeReaderFont={(readerFont) => handleSaveSettings({ ...settings, readerFont })}
            onChangeReaderFontSize={(readerFontSize) =>
              handleSaveSettings({ ...settings, readerFontSize })
            }
            onOpenSettings={() => setSettingsOpen(true)}
            onEnterFocusMode={() => setIsFocusMode(true)}
            onOpenStreak={() => setStreakOpen(true)}
          />

          <main>
            <ManuscriptEditor
              project={project}
              chapter={activeChapter}
              arc={activeArc ?? undefined}
              povCharacter={povCharacter}
              rpgState={activeRpgState}
              lintReport={lintReport}
              readerFont={settings.readerFont}
              readerFontSize={settings.readerFontSize}
              wordCountMin={project.settings?.wordCountMin}
              wordCountMax={project.settings?.wordCountMax}
              focusedLintMatchId={focusedLintMatchId}
              onClearFocusedLintMatch={() => setFocusedLintMatchId(null)}
              onChangeContent={handleChangeContentWithStreak}
              onApplySingleFix={handleApplySingleFix}
              onApplyAllDeterministicFixes={handleApplyAllDeterministicFixes}
              onScrollDirectionChange={setHideTopBar}
              onOpenAgentSheet={() => setActiveSheet('agent')}
              onOpenReviewSheet={() => {
                setReviewInitialTab('errors');
                setActiveSheet('review');
              }}
              onOpenBannedWordsTab={() => {
                setReviewInitialTab('banned');
                setActiveSheet('review');
              }}
              onSaveDefaultSuggestion={handleSaveDefaultSuggestion}
              onIgnoreLintTermForChapter={handleIgnoreLintTermForChapter}
              onDisableLintTermGlobally={(term) => handleToggleDisabledLintTerm(term, true)}
              onExtractDeltaFromDraft={async () => {
                if (!activeChapter.human_final_draft.trim() || isPipelineRunning) return;
                await handleRunSingleStep('step7_lockin');
                setReviewInitialTab('lockin');
                setActiveSheet('review');
              }}
              isExtractingDelta={isPipelineRunning}
              onOpenCodexRpg={() => {
                setVaultSubTab('rpg');
                setActiveSheet('vault');
              }}
              onRenameChapter={handleRenameChapter}
              prevChapter={adjacentChapters.prevChapter}
              nextChapter={adjacentChapters.nextChapter}
              onSelectChapter={(chapterId) => {
                selectAndHydrateChapter(chapterId);
              }}
              focusMode={isFocusMode}
              onFocusModeChange={setIsFocusMode}
              hasBottomNav={showBottomNav}
              quickCharacters={quickCharacters}
              settings={effectiveSettings}
              ruleDocs={ruleDocs}
              codexEntries={codexEntries}
              knowledgeMatrix={knowledgeMatrix}
              allChapters={chapters}
              rpgStates={rpgStates}
              isRpgEnabled={isRpgEnabled}
              onEnsureFullChapters={() => {
                void ensureAllChaptersHydrated();
              }}
              onOpenCodexInVault={() => {
                setVaultSubTab('active');
                setActiveSheet('vault');
              }}
              currentStreak={streakSummary.currentStreak}
              onOpenStreak={() => setStreakOpen(true)}
              onOpenExportStudio={() => setExportStudioOpen(true)}
              pendingSoftFixCards={(activeRun?.checkpoint_data.soft_fix_cards ?? []).filter(
                (c) => c.status === 'pending',
              )}
              onInlineEditTelemetryLog={handleInlineEditTelemetryLog}
            />
          </main>
        </>
      )}

      {/* VIEW 2: TRỢ LÝ AI (Full-Screen Chat Studio) */}
      {activeSheet === 'agent' && (
        <Suspense fallback={<SheetSuspenseFallback />}>
          <AgentStudioView
            project={project}
            chapter={activeChapter}
            allChapters={chapters}
            activeArc={activeArc}
            ruleDocs={ruleDocs}
            codexEntries={codexEntries}
            knowledgeMatrix={knowledgeMatrix}
            rpgState={activeRpgState}
            settings={settings}
            activeRun={activeRun}
            pipelineRuns={pipelineRuns}
            extraTelemetryLogs={extraTelemetryLogs}
            isRunning={isPipelineRunning}
            streamingState={streamingState}
            freeChat={freeChat}
            studioMode={agentStudioMode}
            onChangeStudioMode={setAgentStudioMode}
            pipelineNote={agentPipelineNote}
            onChangePipelineNote={setAgentPipelineNote}
            onOpenSidebar={() => setSidebarOpen(true)}
            onSwitchToWrite={() => setActiveSheet('write')}
            hasBottomNav={showBottomNav}
            onChangeMode={async (mode: PipelineRunMode) => {
              await handleSaveSettings({ ...settings, pipelineMode: mode });
              await handleSyncRunMode(mode);
            }}
            onToggleFogOfWar={() =>
              handleSaveSettings({ ...settings, fogOfWarEnabled: !settings.fogOfWarEnabled })
            }
            onToggleCheckpoint1={() =>
              handleSaveSettings({
                ...settings,
                checkpoint1PauseEnabled: !settings.checkpoint1PauseEnabled,
              })
            }
            onToggleFastOutline={() =>
              handleSaveSettings({
                ...settings,
                fastOutlineMode: !settings.fastOutlineMode,
              })
            }
            onToggleMergedAudit={() =>
              handleSaveSettings({
                ...settings,
                mergedAuditMode: !settings.mergedAuditMode,
              })
            }
            onSelectCluster={handleSelectCluster}
            onUpdatePinnedCodex={handleUpdatePinnedCodex}
            onUpdateSettings={handleSaveSettings}
            onOpenSettings={() => setSettingsOpen(true)}
            onRunOrResume={handleRunOrResume}
            onRunSingleStep={handleRunSingleStep}
            onPasteExternalOutput={handlePasteExternalOutput}
            onPauseRun={handlePauseRun}
            onResetRun={handleResetRun}
            onCommitProseToCanvas={handleCommitProseToCanvas}
            onUndoHardPatch={handleUndoHardPatch}
            onRespondSoftFix={handleRespondSoftFix}
            onAcceptAllSoftFixes={handleAcceptAllSoftFixes}
            onCommitLockinDelta={handleCommitLockinDelta}
            onQuickAddBannedPhrase={handleQuickAddBannedPhrase}
            onPushToChapterPremise={handlePushToChapterPremise}
          />
        </Suspense>
      )}

      {/* VIEW 3: TÀI LIỆU DỰ ÁN (Full-Screen unified with single flat chip rail) */}
      {activeSheet === 'vault' && (
        <div className="min-h-screen flex flex-col">
          {renderScreenHeader(
            'vault',
            <div className="border-t sepia:border-[#E2D6BC]/60 dark:border-[#242424] oled:border-[#262626]/80">
              <div className="max-w-3xl mx-auto px-3.5 sm:px-6 py-2">
                <HorizontalChipBar ariaLabel="Mục tài liệu dự án">
                  {(
                    [
                      { id: 'chapters', label: 'Chương' },
                      { id: 'arcs', label: 'Chặng' },
                      { id: 'active', label: 'Đang dùng' },
                      { id: 'laws', label: 'Luật' },
                      ...(isRpgEnabled ? ([{ id: 'rpg', label: 'Chỉ số' }] as const) : []),
                      { id: 'archive', label: 'Kho lưu' },
                      { id: 'vault', label: 'Sao lưu' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setVaultSubTab(tab.id)}
                      className={`min-h-[40px] px-3.5 rounded-full text-xs font-semibold nf-tap whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        vaultSubTab === tab.id
                          ? 'sepia:bg-[#C89B54]/20 sepia:text-[#8C5E1A] dark:bg-[#2A2A2A] dark:text-[#F3F3F3] oled:text-[#F0EEE9]'
                          : 'bg-transparent sepia:text-[#6F5F4B] dark:text-[#A1A1AA] hover:dark:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </HorizontalChipBar>
              </div>
            </div>,
          )}
          <main
            className={`flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 pt-4 ${
              showBottomNav ? 'pb-[calc(env(safe-area-inset-bottom,0px)+5.5rem)] lg:pb-10' : 'pb-10'
            }`}
          >
            <Suspense fallback={<SheetSuspenseFallback />}>
              {vaultSubTab === 'chapters' || vaultSubTab === 'arcs' ? (
                <ArcSheet
                  arcs={arcs}
                  chapters={chapters}
                  activeChapterId={activeChapter.id}
                  onSelectChapter={(id) => {
                    selectAndHydrateChapter(id);
                    setActiveSheet('write');
                  }}
                  onCreateChapter={handleCreateChapter}
                  onRenameChapter={handleRenameChapter}
                  onDeleteChapter={handleDeleteChapter}
                  onAssignChapterArc={handleAssignChapterArc}
                  onUploadArcMarkdown={handleUploadArcMarkdown}
                  onSyncSection1ToCodex={handleSyncSection1ToCodex}
                  onCreateArc={handleCreateArc}
                  driveBridge={effectiveDriveBridge}
                  activeBinderTab={vaultSubTab}
                  onChangeBinderTab={(tab) => setVaultSubTab(tab)}
                  hideInternalTabBar
                  onOpenImportHub={() => setImportHubOpen(true)}
                  onOpenGlobalFindReplace={() => void handleOpenGlobalSearch()}
                  focusArcRequest={focusArcRequest}
                  onUpdateArcStatus={async (arc, status) => {
                    if (!adapterRef.current) return;
                    const updated: ArcOutlineRecord = {
                      ...arc,
                      status,
                      updated_at: new Date().toISOString(),
                    };
                    await adapterRef.current.saveArcOutline(updated);
                    setArcs((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
                    showToast(`Đã đổi trạng thái ${updated.arc_code}.`);
                  }}
                />
              ) : (
                <CodexSheet
                  projectId={project.id}
                  currentChapterNum={activeChapter.chapter_num}
                  codexEntries={codexEntries}
                  knowledgeMatrix={knowledgeMatrix}
                  rpgState={activeRpgState}
                  codexHistory={codexHistory}
                  chapters={chapters}
                  onExpandCodexEntry={() => void ensureAllChaptersHydrated()}
                  onJumpToChapter={(chapterId) => {
                    selectAndHydrateChapter(chapterId);
                    setActiveSheet('write');
                  }}
                  backupSnapshots={backupSnapshots}
                  externalSubTab={vaultSubTab}
                  onSubTabChange={setVaultSubTab}
                  hideInternalTabBar
                  onSaveCodexEntry={handleSaveCodexEntry}
                  onDeleteCodexEntry={handleDeleteCodexEntry}
                  onSaveKnowledgeEntry={handleSaveKnowledgeEntry}
                  onDeleteKnowledgeEntry={handleDeleteKnowledgeEntry}
                  onSaveRpgState={handleSaveRpgState}
                  onCreateManualBackup={handleCreateManualBackup}
                  onRestoreBackup={handleRestoreBackup}
                  onDeleteBackup={handleDeleteBackup}
                  onClearOldBackups={handleClearOldBackups}
                  onPushBackupToDrive={() => handlePushBackupToDrive(effectiveDriveBridge)}
                  doc00bContent={ruleDocs.find((d) => d.doc_key === '00b')?.content_md ?? ''}
                  onImportLawCodexItems={handleImportLawCodexItems}
                  focusEntryRequest={focusEntryRequest}
                />
              )}
            </Suspense>
          </main>
        </div>
      )}

      {/* VIEW 4: KIỂM DUYỆT & KHÓA SỔ (Full-Screen) */}
      {activeSheet === 'review' && (
        <div className="min-h-screen flex flex-col">
          {renderScreenHeader('review')}
          <main
            className={`flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 ${
              showBottomNav ? 'pb-[calc(env(safe-area-inset-bottom,0px)+5.5rem)] lg:pb-10' : 'pb-10'
            }`}
          >
            <Suspense fallback={<SheetSuspenseFallback />}>
              <ReviewLockSheet
                chapter={activeChapter}
                codexEntries={codexEntries}
                settings={settings}
                ruleDocs={ruleDocs}
                lintReport={lintReport}
                humanEditDiffs={humanEditDiffs}
                activeRun={activeRun}
                isPipelineRunning={isPipelineRunning}
                initialSubTab={reviewInitialTab}
                disabledLintTerms={disabledLintTerms}
                onApplySingleFix={handleApplySingleFix}
                onApplyAllDeterministicFixes={handleApplyAllDeterministicFixes}
                onUndoHardPatch={handleUndoHardPatch}
                onRespondSoftFix={handleRespondSoftFix}
                onAcceptAllSoftFixes={handleAcceptAllSoftFixes}
                onApplyDeltaItem={handleApplyDeltaItem}
                onUpdateChapterMeta={handleUpdateChapterMeta}
                onRunStep7ExtractDelta={() => handleRunSingleStep('step7_lockin')}
                onCommitLockinDelta={handleCommitLockinDelta}
                onLockChapter={handleLockChapter}
                onSaveRuleDoc={handleSaveRuleDoc}
                onSaveBannedRule={handleSaveBannedRule}
                onDeleteBannedRule={handleDeleteBannedRule}
                onToggleDisabledLintTerm={handleToggleDisabledLintTerm}
                onIgnoreLintTermForChapter={handleIgnoreLintTermForChapter}
                onRestoreChapterIgnoredTerms={handleRestoreChapterIgnoredTerms}
                onJumpToLintMatch={(matchId) => {
                  setFocusedLintMatchId(matchId);
                  setActiveSheet('write');
                }}
                onOpenSkillsHub={() => {
                  setActiveSheet('skills');
                  window.scrollTo({ top: 0, behavior: 'auto' });
                }}
                onOpenExportStudio={() => setExportStudioOpen(true)}
              />
            </Suspense>
          </main>
        </div>
      )}

      {/* VIEW 5: DỰ ÁN (ChatGPT Projects-style Multi-Project Management) */}
      {activeSheet === 'projects' && (
        <Suspense fallback={<SheetSuspenseFallback />}>
          <ProjectsView
            projects={projects}
            activeProjectId={project.id}
            statsMap={projectStatsMap}
            recentChapters={recentChapters}
            onOpenChapter={(chapterId) => {
              selectAndHydrateChapter(chapterId);
              setActiveSheet('write');
              window.scrollTo({ top: 0, behavior: 'auto' });
            }}
            onOpenBinderTab={(mode) => {
              setVaultSubTab(mode);
              setActiveSheet('vault');
              window.scrollTo({ top: 0, behavior: 'auto' });
            }}
            onOpenSidebar={() => setSidebarOpen(true)}
            onSelectProject={handleSelectProject}
            onCreateProject={handleCreateProject}
            onRenameProject={handleRenameProject}
            onDeleteProject={handleDeleteProject}
            onResumeWriting={() => {
              setActiveSheet('write');
              window.scrollTo({ top: 0, behavior: 'auto' });
            }}
            onOpenImportHub={() => setImportHubOpen(true)}
            onOpenVaultTab={(tab) => {
              setVaultSubTab(tab === 'arc' ? 'chapters' : tab);
              setActiveSheet('vault');
              window.scrollTo({ top: 0, behavior: 'auto' });
            }}
            onOpenSkills={() => {
              setActiveSheet('skills');
              window.scrollTo({ top: 0, behavior: 'auto' });
            }}
            onOpenRuleLibrary={() => {
              setReviewInitialTab('deadlock');
              setActiveSheet('review');
              window.scrollTo({ top: 0, behavior: 'auto' });
            }}
            onOpenGlobalFindReplace={() => void handleOpenGlobalSearch()}
            hasBottomNav={showBottomNav}
          />
        </Suspense>
      )}

      {activeSheet === 'skills' && (
        <Suspense fallback={<SheetSuspenseFallback />}>
          <SkillsHubView
            project={project}
            ruleDocs={ruleDocs}
            codexEntries={codexEntries}
            knowledgeMatrix={knowledgeMatrix}
            rpgState={activeRpgState}
            activeArc={activeArc}
            chapters={chapters}
            humanEditDiffs={humanEditDiffs}
            settings={effectiveSettings}
            onOpenSidebar={() => setSidebarOpen(true)}
            onOpenAgent={() => {
              setActiveSheet('agent');
              window.scrollTo({ top: 0, behavior: 'auto' });
            }}
            onSaveRuleDoc={handleSaveRuleDoc}
            onSeedDefaultSkills={handleSeedDefaultSkills}
            onImportRuleDocFromDrive={handleImportRuleDocFromDrive}
            onTelemetryLog={handleInlineEditTelemetryLog}
          />
        </Suspense>
      )}

      {/* Mobile Bottom Navigation Bar (< lg) */}
      <BottomNavBar
        activeView={activeSheet}
        sidebarOpen={sidebarOpen}
        isPipelineRunning={isAnyAgentBusy}
        lintCount={lintReport.matches.length}
        visible={showBottomNav}
        onSelectView={(view) => {
          if (view === 'review') setReviewInitialTab('errors');
          setSidebarOpen(false);
          setActiveSheet(view);
          if (view !== 'write') {
            setIsFocusMode(false);
            setHideTopBar(false);
          }
          window.scrollTo({ top: 0, behavior: 'auto' });
        }}
        onOpenMore={() => setSidebarOpen(true)}
      />

      {/* Left Sidebar Drawer (replaces fixed BottomPill) */}
      <AppSidebar
        open={sidebarOpen}
        activeView={activeSheet}
        project={project}
        projectsCount={projects.length}
        chapters={chapters}
        activeChapterId={activeChapter.id}
        skillCount={skillCount}
        lintCount={lintReport.matches.length}
        isPipelineRunning={isAnyAgentBusy}
        onClose={() => setSidebarOpen(false)}
        onSelectView={(view) => {
          if (view === 'review') setReviewInitialTab('errors');
          setActiveSheet(view);
          window.scrollTo({ top: 0, behavior: 'auto' });
        }}
        onOpenImportHub={() => setImportHubOpen(true)}
        onOpenGlobalFindReplace={() => void handleOpenGlobalSearch()}
        onOpenSkills={() => {
          setActiveSheet('skills');
          window.scrollTo({ top: 0, behavior: 'auto' });
        }}
        onSelectChapter={(chapterId) => {
          selectAndHydrateChapter(chapterId);
          setActiveSheet('write');
          window.scrollTo({ top: 0, behavior: 'auto' });
        }}
        onCreateChapter={() => {
          void handleCreateChapter(activeArc?.arc_code ?? '01.');
        }}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {globalSearchOpen && (
        <Suspense fallback={null}>
          <GlobalFindReplaceModal
            open={globalSearchOpen}
            adapter={adapterRef.current}
            projects={projects}
            activeProject={project}
            chapters={chapters}
            arcs={arcs}
            codexEntries={codexEntries}
            onClose={() => setGlobalSearchOpen(false)}
            onJumpToHit={handleJumpToSearchHit}
            onExecuteReplace={handleExecuteGlobalReplace}
          />
        </Suspense>
      )}

      {importHubOpen && (
        <Suspense fallback={null}>
          <UnifiedImportHubModal
            open={importHubOpen}
            settings={effectiveSettings}
            codexEntries={codexEntries}
            onClose={() => setImportHubOpen(false)}
            onCommitBatchDocs={handleCommitBatchDocs}
            onImportLawCodexItems={handleImportLawCodexItems}
            onImportChapters={handleImportChapters}
            onOpenCodexDiff={(payload) =>
              setCodexDiffModalState({
                open: true,
                mode: payload.mode,
                fileName: payload.fileName,
                rawText: payload.rawText,
                parsedProfile: payload.parsedProfile,
              })
            }
            onOpenDriveBatchDrawer={() => setDriveBatchConfig(effectiveDriveBridge)}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        </Suspense>
      )}

      {codexDiffModalState.open && (
        <Suspense fallback={null}>
          <CodexImportDiffModal
            open={codexDiffModalState.open}
            mode={codexDiffModalState.mode}
            initialFileName={codexDiffModalState.fileName}
            initialRawText={codexDiffModalState.rawText}
            initialParsedProfile={codexDiffModalState.parsedProfile}
            codexEntries={codexEntries}
            settings={settings}
            onClose={() => setCodexDiffModalState((prev) => ({ ...prev, open: false }))}
            onConfirmImport={async (items, sourceName, parsedProfile) => {
              await handleImportCodex01Items(items, sourceName, parsedProfile, {
                createBackup: true,
              });
            }}
          />
        </Suspense>
      )}

      {settingsOpen && (
        <Suspense fallback={null}>
          <SettingsModal
            open={settingsOpen}
            settings={settings}
            ruleDocs={ruleDocs}
            syncProgress={syncProgress}
            pipelineRuns={pipelineRuns}
            extraTelemetryLogs={extraTelemetryLogs}
            projectId={project.id}
            currentChapterNum={activeChapter.chapter_num}
            pinRequired={pinRequired}
            onLockApp={() => {
              clearStoredAppPin();
              setSettingsOpen(false);
              setPinLocked(true);
            }}
            onClose={() => setSettingsOpen(false)}
            onOpenRuleLibrary={() => {
              setReviewInitialTab('deadlock');
              setActiveSheet('review');
            }}
            onSaveSettings={handleSaveSettings}
            onOpenDriveBatchDrawer={(cfg) => setDriveBatchConfig(cfg)}
            onPushBackupToDrive={handlePushBackupToDrive}
            onSyncLocalToCloud={handleSyncLocalToCloud}
            onCloudAuthChange={async () => {
              await hydrateWorkspace(settings);
            }}
            onExportLocalJson={async () => {
              const targetAdapter = localAdapterRef.current ?? adapterRef.current;
              if (!targetAdapter) {
                showToast('Chưa sẵn sàng bộ nhớ cục bộ để xuất JSON.');
                return;
              }
              try {
                const dump = await targetAdapter.exportAll();
                const dateStamp = new Date().toISOString().slice(0, 10);
                const blob = new Blob([JSON.stringify(dump, null, 2)], {
                  type: 'application/json',
                });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `novelforge-backup-${dateStamp}.json`;
                a.click();
                window.setTimeout(() => URL.revokeObjectURL(url), 1000);
                showToast(`Đã xuất bản sao lưu JSON (novelforge-backup-${dateStamp}.json).`);
              } catch {
                showToast('Không thể xuất bản sao lưu JSON.');
              }
            }}
          />
        </Suspense>
      )}

      {driveBatchConfig && (
        <Suspense fallback={null}>
          <DriveBatchSyncDrawer
            open={Boolean(driveBatchConfig)}
            driveBridge={driveBatchConfig}
            onClose={() => setDriveBatchConfig(null)}
            onCommitBatchDocs={handleCommitBatchDocs}
            onImportCodex01Items={handleImportCodex01Items}
            onImportChapters={handleImportChapters}
          />
        </Suspense>
      )}

      {streakOpen && (
        <Suspense fallback={null}>
          <WritingStreakModal
            open={streakOpen}
            store={streakStore}
            onChangeDailyGoal={(goal) => setStreakStore(setDailyWordGoal(goal))}
            onClose={() => setStreakOpen(false)}
          />
        </Suspense>
      )}

      {exportStudioOpen && (
        <Suspense fallback={null}>
          <ExportStudioModal
            open={exportStudioOpen}
            bookTitle={project.title}
            activeChapter={activeChapter}
            chapters={chapters}
            arcs={arcs}
            onEnsureFullChapters={ensureAllChaptersHydrated}
            onClose={() => setExportStudioOpen(false)}
          />
        </Suspense>
      )}

      {toast && (
        <div
          role="status"
          className="fixed top-14 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-neutral-900 dark:bg-[#2A2A2A] text-[#F7F4EC] border sepia:border-[#C89B54]/40 dark:border-[#3B82F6]/40 text-xs shadow-lg max-w-[90vw] truncate"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
