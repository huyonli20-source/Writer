import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bot, PenLine, Settings, Upload } from 'lucide-react';
import { ManuscriptEditor } from './components/canvas/ManuscriptEditor';
import { TopMicroBar } from './components/canvas/TopMicroBar';
import { AppSidebar, type AppViewId } from './components/navigation/AppSidebar';
import {
  clearStoredAppPin,
  fetchProxyHealth,
  PIN_REQUIRED_EVENT,
} from './engines/aiClient';
import type { DriveDocMarkdownResult } from './engines/driveSyncClient';
import type { ParsedCodex01Item, ParsedHotProfile01 } from './engines/codex01Parser';
import { compileStructuredRulesForDoc } from './engines/ruleDocParser';
import { createUuid } from './utils/uuid';
import {
  computeBridgeExcerpt,
  computeRetentionRate,
  countWords,
  runTier1Lint,
} from './engines/tier1Linter';
import type { IndexedDBAdapter } from './storage/IndexedDBAdapter';
import type { StorageAdapter } from './storage/StorageAdapter';
import type {
  ArcEra,
  ArcMapMode,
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
  StructuredRuleItem,
  StudioSettings,
  SyncProgress,
} from './types/database';
import type { QuickBanEntry } from './components/ui/QuickBanModal';
import type { LintMatch } from './types/linter';
import type {
  AppliedHardPatchSpan,
  InteractiveSoftFixCard,
  LockinDelta,
  PipelineRunMode,
  PipelineRunRecord,
  PipelineStepKey,
} from './types/pipeline';

const ArcSheet = lazy(() =>
  import('./components/sheets/ArcSheet').then((m) => ({ default: m.ArcSheet })),
);
const CodexSheet = lazy(() =>
  import('./components/sheets/CodexSheet').then((m) => ({ default: m.CodexSheet })),
);
import type { StreamingStepState } from './components/sheets/AgentStudioView';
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
import type { ProjectDashboardStats } from './components/sheets/ProjectsView';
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
const CodexImportDiffModal = lazy(() =>
  import('./components/ui/CodexImportDiffModal').then((m) => ({
    default: m.CodexImportDiffModal,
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
    geminiModel: 'gemini-helium',
    deepseekModel: 'deepseek-flash',
    thinkingLevel: 'medium',
    executionMode: 'client',
    pipelineMode: 'scene_by_scene',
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
      parsed.readerFontSize === 17 || parsed.readerFontSize === 18 || parsed.readerFontSize === 19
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

    return {
      ...defaults,
      ...parsed,
      deepseekModel: migratedDeepSeekModel,
      thinkingLevel: migratedGlobalThinking,
      theme: migratedTheme,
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
  const [vaultSubTab, setVaultSubTab] = useState<'arc' | 'active' | 'laws' | 'rpg' | 'archive' | 'vault'>('arc');
  const [reviewInitialTab, setReviewInitialTab] = useState<'errors' | 'deadlock' | 'lockin' | 'evolution'>('errors');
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
  const [otherProjectsStats, setOtherProjectsStats] = useState<
    Record<string, ProjectDashboardStats>
  >({});
  const [focusedLintMatchId, setFocusedLintMatchId] = useState<string | null>(null);
  const [hideTopBar, setHideTopBar] = useState(false);
  const [pinChecked, setPinChecked] = useState<boolean>(() => {
    try {
      return localStorage.getItem('novelforge_pin_required_hint') !== 'true';
    } catch {
      return true;
    }
  });
  const [pinRequired, setPinRequired] = useState(false);
  const [pinLocked, setPinLocked] = useState(false);
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'unsaved'>('saved');
  const [isPipelineRunning, setIsPipelineRunning] = useState(false);
  const [streamingState, setStreamingState] = useState<StreamingStepState | null>(null);
  const streamPendingRef = useRef<StreamingStepState | null>(null);
  const streamFlushTimerRef = useRef<number | null>(null);
  const [syncProgress, setSyncProgress] = useState<SyncProgress | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const adapterRef = useRef<StorageAdapter | null>(null);
  const localAdapterRef = useRef<IndexedDBAdapter | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);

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
      const [
        loadedRuleDocs,
        loadedCodex,
        loadedKnowledge,
        loadedRpg,
        loadedArcs,
        loadedChapters,
      ] = await Promise.all([
        activeAdapter.getRuleDocs(activeProject.id),
        activeAdapter.getCodexEntries(activeProject.id),
        activeAdapter.getKnowledgeMatrix(activeProject.id),
        activeAdapter.getRpgStates(activeProject.id),
        activeAdapter.getArcOutlines(activeProject.id),
        activeAdapter.getChapters(activeProject.id),
      ]);

      let hydratedChapters = loadedChapters;
      try {
        const rescueRaw = localStorage.getItem('novelforge_draft_rescue_v1');
        if (rescueRaw) {
          const rescue = JSON.parse(rescueRaw) as {
            chapterId?: string;
            content?: string;
            savedAt?: number;
          };
          if (rescue.chapterId && typeof rescue.content === 'string') {
            const target = loadedChapters.find((c) => c.id === rescue.chapterId);
            if (target && target.human_final_draft !== rescue.content) {
              const recovered: ChapterRecord = {
                ...target,
                human_final_draft: rescue.content,
                word_count: countWords(rescue.content),
                bridge_excerpt: computeBridgeExcerpt(rescue.content),
              };
              hydratedChapters = loadedChapters.map((c) =>
                c.id === recovered.id ? recovered : c,
              );
              void activeAdapter.saveChapter(recovered).catch(() => {
                pendingChapterSavesRef.current.set(recovered.id, recovered);
              });
              localStorage.removeItem('novelforge_draft_rescue_v1');
            } else if (target) {
              localStorage.removeItem('novelforge_draft_rescue_v1');
            }
          }
        }
      } catch {
        // Ignore storage errors
      }

      setProject(activeProject);
      setRuleDocs(loadedRuleDocs);
      setCodexEntries(loadedCodex);
      setKnowledgeMatrix(loadedKnowledge);
      setRpgStates(loadedRpg);
      setArcs(loadedArcs);
      setChapters(hydratedChapters);

      const defaultChapter =
        hydratedChapters.find((c) => c.chapter_num === activeProject.current_chapter) ??
        hydratedChapters[hydratedChapters.length - 1];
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
        activeAdapter.getBackupSnapshots(activeProject.id),
        activeAdapter.getPipelineRuns(activeProject.id),
      ])
        .then(([loadedHistory, loadedDiffs, loadedBackups, loadedRuns]) => {
          setCodexHistory(loadedHistory);
          setHumanEditDiffs(loadedDiffs);
          setBackupSnapshots(loadedBackups.slice(0, 20));
          setPipelineRuns(loadedRuns);
        })
        .catch((bgErr) => {
          console.warn('Background secondary table hydration failed:', bgErr);
        });
    },
    [],
  );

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
          }
        }
        adapterRef.current = activeAdapter;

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
    [loadProjectData],
  );

  useEffect(() => {
    let active = true;
    hydrateWorkspace(settings);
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

  const activeChapter = useMemo(
    () => chapters.find((c) => c.id === activeChapterId) ?? chapters[0] ?? null,
    [chapters, activeChapterId],
  );

  const activeArc = useMemo(() => {
    if (!activeChapter) return arcs[0] ?? null;
    return arcs.find((a) => a.arc_code === activeChapter.arc_code) ?? arcs[0] ?? null;
  }, [arcs, activeChapter]);

  const activeProjectStats = useMemo<ProjectDashboardStats>(() => {
    const coreRuleKeys = new Set(['00a', '00b', '00c', '00d']);
    const coreRuleCount = ruleDocs.filter(
      (d) => coreRuleKeys.has(d.doc_key) && d.content_md.trim().length > 0,
    ).length;
    const skillCount = ruleDocs.filter(
      (d) => d.doc_key.startsWith('skill_') && d.content_md.trim().length > 0,
    ).length;
    const codexCount = codexEntries.filter(
      (e) =>
        e.status !== 'archived' &&
        e.category !== 'mechanic_law' &&
        !/^LAW_/i.test(e.code.trim()) &&
        e.category !== 'relationship' &&
        e.code.trim().toUpperCase() !== 'REL_MATRIX',
    ).length;
    const lawCount = codexEntries.filter(
      (e) =>
        e.status !== 'archived' &&
        (e.category === 'mechanic_law' || /^LAW_/i.test(e.code.trim())),
    ).length;
    const totalWords = chapters.reduce((sum, ch) => sum + (ch.word_count || 0), 0);
    return {
      chapterCount: chapters.length,
      totalWords,
      codexCount,
      lawCount,
      arcCount: arcs.length,
      activeArcTitle: activeArc?.title || undefined,
      activeChapterNum: activeChapter?.chapter_num ?? project?.current_chapter ?? 1,
      coreRuleCount,
      skillCount,
    };
  }, [ruleDocs, codexEntries, chapters, arcs, activeArc, activeChapter, project?.current_chapter]);

  const projectStatsMap = useMemo<Record<string, ProjectDashboardStats>>(() => {
    if (!project) return otherProjectsStats;
    return {
      ...otherProjectsStats,
      [project.id]: activeProjectStats,
    };
  }, [otherProjectsStats, project, activeProjectStats]);

  useEffect(() => {
    if (activeSheet !== 'projects' || !project || !adapterRef.current) return;
    const others = projects.filter((p) => p.id !== project.id);
    if (others.length === 0) return;
    let cancelled = false;
    const adapter = adapterRef.current;

    void (async () => {
      const next: Record<string, ProjectDashboardStats> = {};
      for (const p of others) {
        try {
          const [pChapters, pCodex, pRules, pArcs] = await Promise.all([
            adapter.getChapters(p.id),
            adapter.getCodexEntries(p.id),
            adapter.getRuleDocs(p.id),
            adapter.getArcOutlines(p.id),
          ]);
          const coreRuleKeys = new Set(['00a', '00b', '00c', '00d']);
          next[p.id] = {
            chapterCount: pChapters.length,
            totalWords: pChapters.reduce((sum, ch) => sum + (ch.word_count || 0), 0),
            codexCount: pCodex.filter(
              (e) =>
                e.status !== 'archived' &&
                e.category !== 'mechanic_law' &&
                !/^LAW_/i.test(e.code.trim()) &&
                e.category !== 'relationship' &&
                e.code.trim().toUpperCase() !== 'REL_MATRIX',
            ).length,
            lawCount: pCodex.filter(
              (e) =>
                e.status !== 'archived' &&
                (e.category === 'mechanic_law' || /^LAW_/i.test(e.code.trim())),
            ).length,
            arcCount: pArcs.length,
            activeArcTitle: pArcs[0]?.title || undefined,
            activeChapterNum: pChapters[0]?.chapter_num ?? p.current_chapter ?? 1,
            coreRuleCount: pRules.filter(
              (d) => coreRuleKeys.has(d.doc_key) && d.content_md.trim().length > 0,
            ).length,
            skillCount: pRules.filter(
              (d) => d.doc_key.startsWith('skill_') && d.content_md.trim().length > 0,
            ).length,
          };
        } catch {
          // Skip unavailable project stats without blocking UI
        }
      }
      if (!cancelled) {
        setOtherProjectsStats(next);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeSheet, projects, project]);

  const activeRpgState = useMemo(
    () => rpgStates.find((r) => r.is_current) ?? rpgStates[0] ?? null,
    [rpgStates],
  );

  const povCharacter = useMemo(() => {
    const code = activeChapter?.outline_json?.pov_code;
    if (!code) return undefined;
    return codexEntries.find((c) => c.code === code);
  }, [codexEntries, activeChapter]);

  const activeRun = useMemo(() => {
    if (!activeChapter) return null;
    return (
      pipelineRuns
        .filter((r) => r.chapter_num === activeChapter.chapter_num)
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0] ?? null
    );
  }, [pipelineRuns, activeChapter]);

  const activeToneKey = activeChapter?.outline_json?.tone;
  const [debouncedLintText, setDebouncedLintText] = useState(
    activeChapter?.human_final_draft || '',
  );
  useEffect(() => {
    const text = activeChapter?.human_final_draft || '';
    const timer = window.setTimeout(() => setDebouncedLintText(text), 350);
    return () => window.clearTimeout(timer);
  }, [activeChapter?.id, activeChapter?.human_final_draft]);

  const lintReport = useMemo(
    () => runTier1Lint(debouncedLintText, ruleDocs, activeToneKey),
    [debouncedLintText, ruleDocs, activeToneKey],
  );

  const pendingChapterSavesRef = useRef<Map<string, ChapterRecord>>(new Map());

  const flushPendingChapterSaves = useCallback(async () => {
    const adapter = adapterRef.current;
    if (!adapter || pendingChapterSavesRef.current.size === 0) return;
    const entries = Array.from(pendingChapterSavesRef.current.values());
    setSaveState('saving');
    let failed = false;
    for (const ch of entries) {
      try {
        await adapter.saveChapter(ch);
        pendingChapterSavesRef.current.delete(ch.id);
      } catch {
        failed = true;
      }
    }
    setSaveState(failed ? 'unsaved' : 'saved');
  }, []);

  useEffect(() => {
    const onOnline = () => {
      void flushPendingChapterSaves();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        void flushPendingChapterSaves();
      }
    };
    const onPageHide = () => {
      void flushPendingChapterSaves();
    };
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [flushPendingChapterSaves]);

  const persistChapter = useCallback(async (updated: ChapterRecord) => {
    setChapters((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    if (adapterRef.current) {
      try {
        await adapterRef.current.saveChapter(updated);
        pendingChapterSavesRef.current.delete(updated.id);
      } catch {
        pendingChapterSavesRef.current.set(updated.id, updated);
        setSaveState('unsaved');
      }
    }
  }, []);

  const upsertRun = useCallback((run: PipelineRunRecord) => {
    setPipelineRuns((prev) => {
      const exists = prev.some((r) => r.id === run.id);
      return exists ? prev.map((r) => (r.id === run.id ? run : r)) : [run, ...prev];
    });
  }, []);

  const handleChangeContent = useCallback(
    (nextContent: string) => {
      if (!activeChapter) return;
      const updatedBase: ChapterRecord = {
        ...activeChapter,
        human_final_draft: nextContent,
        word_count: countWords(nextContent),
      };
      setChapters((prev) => prev.map((c) => (c.id === updatedBase.id ? updatedBase : c)));
      pendingChapterSavesRef.current.set(updatedBase.id, updatedBase);
      setSaveState('unsaved');

      // Synchronous emergency mirror so instant page reload / crash / cloud lag never loses typing
      try {
        localStorage.setItem(
          'novelforge_draft_rescue_v1',
          JSON.stringify({
            chapterId: updatedBase.id,
            content: nextContent,
            savedAt: Date.now(),
          }),
        );
      } catch {
        // Ignore quota errors
      }

      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = window.setTimeout(async () => {
        setSaveState('saving');
        const updatedWithBridge: ChapterRecord = {
          ...updatedBase,
          bridge_excerpt: computeBridgeExcerpt(nextContent),
        };
        try {
          if (typeof navigator !== 'undefined' && navigator.onLine === false && settings.storageMode === 'cloud') {
            pendingChapterSavesRef.current.set(updatedWithBridge.id, updatedWithBridge);
            setSaveState('unsaved');
            return;
          }
          if (adapterRef.current) {
            await adapterRef.current.saveChapter(updatedWithBridge);
            pendingChapterSavesRef.current.delete(updatedWithBridge.id);
          }
          try {
            localStorage.removeItem('novelforge_draft_rescue_v1');
          } catch {
            // Ignore storage errors
          }
          setChapters((prev) =>
            prev.map((c) =>
              c.id === updatedWithBridge.id && c.human_final_draft === nextContent
                ? { ...c, bridge_excerpt: updatedWithBridge.bridge_excerpt }
                : c,
            ),
          );
          setSaveState('saved');
        } catch {
          pendingChapterSavesRef.current.set(updatedWithBridge.id, updatedWithBridge);
          setSaveState('unsaved');
        }
      }, 500);
    },
    [activeChapter, settings.storageMode],
  );

  const handleApplySingleFix = useCallback(
    async (match: LintMatch, replacement: string) => {
      if (!activeChapter) return;
      const { applySinglePatch } = await import('./engines/codePatcher');
      const patched = applySinglePatch(activeChapter.human_final_draft || '', match, replacement);
      const updated: ChapterRecord = {
        ...activeChapter,
        human_final_draft: patched.patchedText,
        word_count: countWords(patched.patchedText),
        bridge_excerpt: computeBridgeExcerpt(patched.patchedText),
      };
      await persistChapter(updated);
      showToast(`Đã vá "${match.matchedText}" → "${replacement}"`);
    },
    [activeChapter, persistChapter, showToast],
  );

  const handleApplyAllDeterministicFixes = useCallback(async () => {
    if (!activeChapter || !project || !adapterRef.current) return;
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
    setBackupSnapshots((prev) => [snap, ...prev].slice(0, 20));

    const res = applyDeterministicPatches(
      activeChapter.human_final_draft || '',
      lintReport.matches,
    );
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

  // Step 6 Per-Span Undo for soft-green Hard Fixes
  const handleUndoHardPatch = useCallback(
    async (span: AppliedHardPatchSpan) => {
      if (!activeChapter || !activeRun || !adapterRef.current) return;
      const { undoHardPatchSpan } = await import('./engines/codePatcher');
      const currentText = activeChapter.human_final_draft || '';
      const restoredText = undoHardPatchSpan(currentText, span);
      if (restoredText === currentText) {
        showToast(`Không tìm thấy vị trí bản vá "${span.before}" để hoàn tác (văn bản đã thay đổi).`);
        return;
      }
      const delta = span.before.length - span.after.length;
      await persistChapter({
        ...activeChapter,
        human_final_draft: restoredText,
        word_count: countWords(restoredText),
        bridge_excerpt: computeBridgeExcerpt(restoredText),
      });
      const updatedRun: PipelineRunRecord = {
        ...activeRun,
        checkpoint_data: {
          ...activeRun.checkpoint_data,
          applied_hard_patches: (activeRun.checkpoint_data.applied_hard_patches ?? []).map((s) => {
            if (s.id === span.id) return { ...s, undone: true };
            if (!s.undone && s.start >= span.end && delta !== 0) {
              return { ...s, start: s.start + delta, end: s.end + delta };
            }
            return s;
          }),
        },
        updated_at: new Date().toISOString(),
      };
      await adapterRef.current.savePipelineRun(updatedRun);
      upsertRun(updatedRun);
      showToast(`Đã hoàn tác bản vá "${span.before}".`);
    },
    [activeChapter, activeRun, persistChapter, upsertRun, showToast],
  );

  // Step 6 Interactive Soft Fix Accept/Reject (0 Tokens)
  const handleRespondSoftFix = useCallback(
    async (card: InteractiveSoftFixCard, decision: 'accepted' | 'rejected') => {
      if (!activeChapter || !activeRun || !adapterRef.current) return;
      if (decision === 'accepted') {
        const { applySoftFixCard } = await import('./engines/codePatcher');
        const res = applySoftFixCard(activeChapter.human_final_draft || '', card);
        if (!res.applied) {
          showToast(
            `Không tìm thấy nguyên văn trích dẫn cho gợi ý ${card.badge} (có thể đã được sửa ở bước trước).`,
          );
          return;
        }
        await persistChapter({
          ...activeChapter,
          human_final_draft: res.patchedText,
          ai_clean_draft: res.patchedText,
          word_count: countWords(res.patchedText),
          bridge_excerpt: computeBridgeExcerpt(res.patchedText),
        });
      }
      const updatedRun: PipelineRunRecord = {
        ...activeRun,
        checkpoint_data: {
          ...activeRun.checkpoint_data,
          soft_fix_cards: (activeRun.checkpoint_data.soft_fix_cards ?? []).map((c) =>
            c.id === card.id ? { ...c, status: decision } : c,
          ),
        },
        updated_at: new Date().toISOString(),
      };
      await adapterRef.current.savePipelineRun(updatedRun);
      upsertRun(updatedRun);
      showToast(decision === 'accepted' ? `Đã áp dụng gợi ý ${card.badge} (0 tốn phí).` : `Đã bỏ qua gợi ý ${card.badge}.`);
    },
    [activeChapter, activeRun, persistChapter, upsertRun, showToast],
  );

  const handleAcceptAllSoftFixes = useCallback(async () => {
    if (!activeChapter || !activeRun || !adapterRef.current) return;
    const { applyAllSoftFixCards } = await import('./engines/codePatcher');
    const cards = activeRun.checkpoint_data.soft_fix_cards ?? [];
    const res = applyAllSoftFixCards(activeChapter.human_final_draft || '', cards);
    await persistChapter({
      ...activeChapter,
      human_final_draft: res.patchedText,
      ai_clean_draft: res.patchedText,
      word_count: countWords(res.patchedText),
      bridge_excerpt: computeBridgeExcerpt(res.patchedText),
    });
    const updatedRun: PipelineRunRecord = {
      ...activeRun,
      checkpoint_data: {
        ...activeRun.checkpoint_data,
        soft_fix_cards: res.updatedCards,
      },
      updated_at: new Date().toISOString(),
    };
    await adapterRef.current.savePipelineRun(updatedRun);
    upsertRun(updatedRun);
    showToast(`Đã áp dụng ${res.appliedCount} gợi ý sửa (0 tốn phí).`);
  }, [activeChapter, activeRun, persistChapter, upsertRun, showToast]);

  // ArcSheet handlers
  const handleCreateChapter = useCallback(
    async (arcCode: string, customTitle?: string) => {
      if (!project || !adapterRef.current) return;
      const maxNum = chapters.reduce((acc, c) => Math.max(acc, c.chapter_num), 0);
      const nextNum = maxNum + 1;
      const cleanedTitle = (customTitle ?? '').trim().replace(/^chương\s*\d+\s*[:.\-—]?\s*/i, '').trim();
      const created: ChapterRecord = {
        id: createUuid(),
        project_id: project.id,
        arc_code: arcCode,
        chapter_num: nextNum,
        title: cleanedTitle || 'Chưa đặt tên',
        status: 'outlining',
        outline_json: {
          pov_code: '',
          tone: 'tone_1',
          premise: 'Khởi tạo nhịp mới từ đề cương.',
          cliffhanger_goal: 'Mở móc xích sang chương kế tiếp.',
          scene_cards: [],
        },
        scenes_json: [],
        ai_clean_draft: '',
        human_final_draft: '',
        summary_short: '',
        no_repeat_checklist: '',
        bridge_excerpt: '',
        delta_log: [],
        word_count: 0,
        locked_at: null,
      };
      await adapterRef.current.saveChapter(created);
      setChapters((prev) => [...prev, created]);
      setActiveChapterId(created.id);
      setActiveSheet('write');
      showToast(`Đã tạo Chương ${nextNum}.`);
    },
    [project, chapters, showToast],
  );

  const handleRenameChapter = useCallback(
    async (chapterId: string, newTitle: string) => {
      const target = chapters.find((c) => c.id === chapterId);
      if (!target || !adapterRef.current) return;
      const cleaned = newTitle.trim().replace(/^chương\s*\d+\s*[:.\-—]?\s*/i, '').trim() || 'Chưa đặt tên';
      if (cleaned === target.title) return;
      const updated: ChapterRecord = { ...target, title: cleaned };
      await adapterRef.current.saveChapter(updated);
      setChapters((prev) => prev.map((c) => (c.id === chapterId ? updated : c)));
      showToast(`Đã đổi tên Chương ${target.chapter_num}: ${cleaned}`);
    },
    [chapters, showToast],
  );

  const handleDeleteChapter = useCallback(
    async (chapterId: string) => {
      if (chapters.length <= 1) {
        showToast('Không thể xóa chương duy nhất còn lại.');
        return;
      }
      const target = chapters.find((c) => c.id === chapterId);
      if (!target || !adapterRef.current) return;
      await adapterRef.current.deleteChapter(chapterId);
      const remaining = chapters.filter((c) => c.id !== chapterId);
      setChapters(remaining);
      if (activeChapterId === chapterId) {
        const idx = chapters.findIndex((c) => c.id === chapterId);
        const fallback = remaining[Math.max(0, Math.min(idx, remaining.length - 1))];
        if (fallback) setActiveChapterId(fallback.id);
      }
      showToast(`Đã xóa Chương ${target.chapter_num}.`);
    },
    [chapters, activeChapterId, showToast],
  );

  const handleUploadArcMarkdown = useCallback(
    async (updatedArc: ArcOutlineRecord, _parsedWarnings: string[]) => {
      if (!project || !adapterRef.current) return;
      const prevArc = arcs.find((a) => a.id === updatedArc.id) ?? activeArc;
      const { createAtomicBackupSnapshot } = await import('./engines/backupVault');
      const snap = await createAtomicBackupSnapshot(adapterRef.current, {
        projectId: project.id,
        triggerReason: `pre_upload_${updatedArc.arc_code}`,
        chapterNum: activeChapter?.chapter_num ?? null,
        codexEntries,
        knowledgeMatrix,
        rpgStates,
        activeArcOutline: prevArc,
        chapter: activeChapter,
      });
      setBackupSnapshots((prev) => [snap, ...prev].slice(0, 20));
      await adapterRef.current.saveArcOutline(updatedArc);
      setArcs((prev) => prev.map((a) => (a.id === updatedArc.id ? updatedArc : a)));
      showToast(`Đã sao lưu pre_upload_${updatedArc.arc_code} & cập nhật raw_md.`);
    },
    [project, arcs, activeArc, activeChapter, codexEntries, knowledgeMatrix, rpgStates, showToast],
  );

  const handleSyncSection1ToCodex = useCallback(
    async (arc: ArcOutlineRecord) => {
      if (!project || !adapterRef.current) {
        return { codexCount: 0, knowledgeCount: 0 };
      }
      const { buildSection1SyncPayload } = await import('./engines/markdownArcParser');
      const { codexToUpsert, knowledgeToUpsert } = buildSection1SyncPayload({
        arc,
        projectId: project.id,
        existingCodex: codexEntries,
        existingKnowledge: knowledgeMatrix,
      });

      for (const entry of codexToUpsert) {
        await adapterRef.current.saveCodexEntry(entry);
      }
      for (const km of knowledgeToUpsert) {
        await adapterRef.current.saveKnowledgeEntry(km);
      }

      if (codexToUpsert.length > 0) {
        setCodexEntries((prev) => {
          const next = [...prev];
          for (const entry of codexToUpsert) {
            const idx = next.findIndex((c) => c.id === entry.id || c.code === entry.code);
            if (idx >= 0) next[idx] = entry;
            else next.unshift(entry);
          }
          return next;
        });
      }

      if (knowledgeToUpsert.length > 0) {
        setKnowledgeMatrix((prev) => {
          const next = [...prev];
          for (const km of knowledgeToUpsert) {
            const idx = next.findIndex(
              (k) => k.id === km.id || k.secret_code === km.secret_code,
            );
            if (idx >= 0) next[idx] = km;
            else next.unshift(km);
          }
          return next;
        });
      }

      showToast(
        `Đồng bộ Section I (${arc.arc_code}): +${codexToUpsert.length} Codex · +${knowledgeToUpsert.length} Knowledge Matrix.`,
      );
      return {
        codexCount: codexToUpsert.length,
        knowledgeCount: knowledgeToUpsert.length,
      };
    },
    [project, codexEntries, knowledgeMatrix, showToast],
  );

  const handleCreateArc = useCallback(
    async (input: {
      arc_code: string;
      title: string;
      era: ArcEra;
      map_mode: ArcMapMode;
    }): Promise<ArcOutlineRecord | null> => {
      if (!project || !adapterRef.current) return null;
      const templateMd = `# ${input.arc_code} ${input.title}
Era: ${input.era}
MapMode: ${input.map_mode}

## I. Phục bút & Ma trận Tri thức (Foreshadowing & Knowledge Matrix)
### Bảng Phục Bút (F-xxx)
| Mã | Nội dung Phục bút | Trạng thái | Điểm nổ dự kiến |
| :--- | :--- | :--- | :--- |
| F-101 | Phục bút mở đầu cho ${input.title}. | open | Ch.TBD |

### Ma Trận Tri Thức (ĐÃ BIẾT / CHƯA BIẾT)
| Mã bí mật | Sự thật cốt lõi | ĐÃ BIẾT | CHƯA BIẾT (CẤM LỘ) |
| :--- | :--- | :--- | :--- |
| SEC_NEW | Ghi chú sự thật cốt lõi của chặng. | CHAR_SUPPORT (Ch.1) | CHAR_POV |

## II. Biến động nhân vật (Character Delta)
- CHAR_POV: Trạng thái mục tiêu mới tại ${input.title}.

## III. Cụm diễn biến (Beat Clusters)
| Cụm | Nhịp & Diễn biến cốt lõi | Tông | Hook & Điểm mù POV |
| :--- | :--- | :--- | :--- |
| Cụm 1 | [»] Mở màn chặng ${input.arc_code}. | T2 | Hook: Mồi câu cuối cụm 1. |

## IV. Bản đồ & Quy luật đặc thù (Map Summary & Exclusive Laws)
Mô tả không gian tổng quát (4–6 dòng) của ${input.title}.
- [W1] Quy Luật Đặc Thù 1 — Ràng buộc cứng của bản đồ mới.`;

      const { parseV2ArcMarkdown } = await import('./engines/markdownArcParser');
      const parsed = parseV2ArcMarkdown(templateMd, input);
      const created: ArcOutlineRecord = {
        id: createUuid(),
        project_id: project.id,
        era: input.era,
        arc_code: input.arc_code,
        title: input.title,
        map_mode: input.map_mode,
        status: 'upcoming',
        raw_md: templateMd,
        parsed_sections: parsed.parsed_sections,
        updated_at: new Date().toISOString(),
      };
      await adapterRef.current.saveArcOutline(created);
      setArcs((prev) => [...prev, created]);
      showToast(`Đã tạo Sub-Arc độc lập ${created.arc_code}.`);
      return created;
    },
    [project, showToast],
  );

  // Codex / Knowledge / RPG / Vault handlers
  const handleSaveCodexEntry = useCallback(
    async (entry: CodexEntry) => {
      if (!adapterRef.current) return;
      await adapterRef.current.saveCodexEntry(entry);
      setCodexEntries((prev) => {
        const exists = prev.some((c) => c.id === entry.id);
        return exists ? prev.map((c) => (c.id === entry.id ? entry : c)) : [entry, ...prev];
      });
      showToast(`Đã lưu Codex ${entry.code}.`);
    },
    [showToast],
  );

  const handleDeleteCodexEntry = useCallback(
    async (entryId: string) => {
      if (!adapterRef.current) return;
      await adapterRef.current.deleteCodexEntry(entryId);
      setCodexEntries((prev) => prev.filter((c) => c.id !== entryId));
      showToast('Đã xóa hồ sơ Codex.');
    },
    [showToast],
  );

  const handleSaveKnowledgeEntry = useCallback(
    async (entry: KnowledgeMatrixEntry) => {
      if (!adapterRef.current) return;
      await adapterRef.current.saveKnowledgeEntry(entry);
      setKnowledgeMatrix((prev) => {
        const exists = prev.some((k) => k.id === entry.id);
        return exists ? prev.map((k) => (k.id === entry.id ? entry : k)) : [entry, ...prev];
      });
      showToast(`Đã cập nhật Knowledge Matrix ${entry.secret_code}.`);
    },
    [showToast],
  );

  const handleDeleteKnowledgeEntry = useCallback(
    async (entryId: string) => {
      if (!adapterRef.current) return;
      await adapterRef.current.deleteKnowledgeEntry(entryId);
      setKnowledgeMatrix((prev) => prev.filter((k) => k.id !== entryId));
      showToast('Đã xóa mục Ma trận nhận thức.');
    },
    [showToast],
  );

  const handleSaveRpgState = useCallback(
    async (state: RpgStateRecord) => {
      if (!adapterRef.current) return;
      await adapterRef.current.saveRpgState(state);
      setRpgStates((prev) => {
        const exists = prev.some((r) => r.id === state.id || (r.entity_code === state.entity_code && r.chapter_num === state.chapter_num));
        return exists
          ? prev.map((r) =>
              r.id === state.id || (r.entity_code === state.entity_code && r.chapter_num === state.chapter_num)
                ? state
                : r,
            )
          : [...prev, state];
      });
      showToast(`Đã lưu chỉ số ${state.entity_code}.`);
    },
    [showToast],
  );

  const handleCreateManualBackup = useCallback(async () => {
    if (!project || !adapterRef.current) return;
    const { createAtomicBackupSnapshot } = await import('./engines/backupVault');
    const snap = await createAtomicBackupSnapshot(adapterRef.current, {
      projectId: project.id,
      triggerReason: `manual_backup_ch${activeChapter?.chapter_num ?? project.current_chapter}`,
      chapterNum: activeChapter?.chapter_num ?? project.current_chapter,
      codexEntries,
      knowledgeMatrix,
      rpgStates,
      activeArcOutline: activeArc,
      chapter: activeChapter,
      ruleDocs,
    });
    setBackupSnapshots((prev) => [snap, ...prev].slice(0, 20));
    showToast('Đã chụp Backup Vault thành công.');
  }, [
    project,
    activeChapter,
    codexEntries,
    knowledgeMatrix,
    rpgStates,
    activeArc,
    ruleDocs,
    showToast,
  ]);

  const handleRestoreBackup = useCallback(
    async (snapshot: BackupSnapshotRecord) => {
      if (!adapterRef.current) return;
      const { restoreBackupSnapshot } = await import('./engines/backupVault');
      const restored = await restoreBackupSnapshot(adapterRef.current, snapshot);
      setCodexEntries(restored.codexEntries);
      setKnowledgeMatrix(restored.knowledgeMatrix);
      setRpgStates(restored.rpgStates);
      if (restored.activeArcOutline) {
        const arc = restored.activeArcOutline;
        setArcs((prev) => prev.map((a) => (a.id === arc.id ? arc : a)));
      }
      if (restored.chapter) {
        const ch = restored.chapter;
        setChapters((prev) => prev.map((c) => (c.id === ch.id ? ch : c)));
      }
      if (restored.ruleDocs && restored.ruleDocs.length > 0) {
        setRuleDocs(restored.ruleDocs);
      }
      showToast(`Đã khôi phục toàn bộ trạng thái từ ${snapshot.trigger_reason}.`);
    },
    [showToast],
  );

  const handleDeleteBackup = useCallback(
    async (snapshotId: string) => {
      if (!adapterRef.current) return;
      await adapterRef.current.deleteBackupSnapshot(snapshotId);
      setBackupSnapshots((prev) => prev.filter((s) => s.id !== snapshotId));
      showToast('Đã xóa bản sao lưu.');
    },
    [showToast],
  );

  const handleClearOldBackups = useCallback(async () => {
    if (!adapterRef.current) return;
    const sorted = [...backupSnapshots].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    );
    const keepIds = new Set(sorted.slice(0, 3).map((s) => s.id));
    const toDelete = sorted.slice(3);
    if (toDelete.length === 0) return;
    await Promise.all(toDelete.map((s) => adapterRef.current!.deleteBackupSnapshot(s.id)));
    setBackupSnapshots((prev) => prev.filter((s) => keepIds.has(s.id)));
    showToast(`Đã dọn ${toDelete.length} bản sao lưu cũ (giữ 3 bản mới nhất).`);
  }, [backupSnapshots, showToast]);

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

      setBackupSnapshots((prev) => [result.snapshot, ...prev].slice(0, 20));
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

      if (activeChapter.chapter_num >= project.current_chapter) {
        const nextProject: ProjectRecord = {
          ...project,
          current_chapter: activeChapter.chapter_num + 1,
        };
        await adapterRef.current.saveProject(nextProject);
        setProject(nextProject);
      }

      showToast(
        `Atomic Commit hoàn tất · Ch.${activeChapter.chapter_num} đã Khóa Sổ (Diff ${result.diffRecord.retention_rate}%).`,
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

  const handleLockChapter = useCallback(async () => {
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
    setBackupSnapshots((prev) => [snap, ...prev].slice(0, 20));

    const humanText = activeChapter.human_final_draft || '';
    const aiText = activeChapter.ai_clean_draft || humanText;
    const bridge = computeBridgeExcerpt(humanText);
    const retention = computeRetentionRate(aiText, humanText);

    const diffRecord: HumanEditDiffRecord = {
      id: createUuid(),
      project_id: project.id,
      chapter_num: activeChapter.chapter_num,
      ai_text: aiText.slice(0, 600),
      human_text: humanText.slice(0, 600),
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
    }

    showToast(`Đã chốt Ch.${activeChapter.chapter_num} · Đã lưu sao lưu & so sánh (${retention}%).`);
  }, [
    activeChapter,
    project,
    codexEntries,
    knowledgeMatrix,
    rpgStates,
    activeArc,
    persistChapter,
    showToast,
  ]);

  // 7-Step Pipeline handlers
  const ensureRunForChapter = useCallback(async (): Promise<PipelineRunRecord | null> => {
    if (!project || !activeChapter || !adapterRef.current) return null;
    if (activeRun) return activeRun;
    const { createPipelineRun } = await import('./engines/pipelineEngine');
    const created = createPipelineRun(project.id, activeChapter.chapter_num, settings.pipelineMode);
    await adapterRef.current.savePipelineRun(created);
    upsertRun(created);
    return created;
  }, [project, activeChapter, activeRun, settings.pipelineMode, upsertRun]);

  const resetStreamBuffer = useCallback(() => {
    if (streamFlushTimerRef.current !== null) {
      window.clearTimeout(streamFlushTimerRef.current);
      streamFlushTimerRef.current = null;
    }
    streamPendingRef.current = null;
    setStreamingState(null);
  }, []);

  const queueStreamChunk = useCallback(
    (stepKey: PipelineStepKey, chunk: { type: 'thinking' | 'text'; delta: string }) => {
      const prev = streamPendingRef.current;
      if (!prev || prev.stepKey !== stepKey) {
        streamPendingRef.current = {
          stepKey,
          thinking: chunk.type === 'thinking' ? chunk.delta : '',
          text: chunk.type === 'text' ? chunk.delta : '',
          phase: chunk.type,
        };
      } else {
        streamPendingRef.current = {
          stepKey,
          thinking: chunk.type === 'thinking' ? prev.thinking + chunk.delta : prev.thinking,
          text: chunk.type === 'text' ? prev.text + chunk.delta : prev.text,
          phase: chunk.type,
        };
      }
      if (streamFlushTimerRef.current === null) {
        streamFlushTimerRef.current = window.setTimeout(() => {
          streamFlushTimerRef.current = null;
          if (streamPendingRef.current) {
            setStreamingState({ ...streamPendingRef.current });
          }
        }, 50);
      }
    },
    [],
  );

  const handleRunSingleStep = useCallback(
    async (stepKey: PipelineStepKey, sceneNo?: number, userNote?: string) => {
      if (!project || !activeChapter || !adapterRef.current) return;
      const run = await ensureRunForChapter();
      if (!run) return;

      const controller = new AbortController();
      abortRef.current = controller;
      setIsPipelineRunning(true);
      resetStreamBuffer();
      const initialStream: StreamingStepState = { stepKey, thinking: '', text: '', phase: 'thinking' };
      streamPendingRef.current = initialStream;
      setStreamingState(initialStream);
      try {
        const { executePipelineStep } = await import('./engines/pipelineEngine');
        const res = await executePipelineStep(
          run,
          stepKey,
          {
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
            sceneNo,
            userNote,
            onChunk: (chunk) => queueStreamChunk(stepKey, chunk),
          },
          controller.signal,
        );
        upsertRun(res.run);
        if (res.updatedChapter) {
          setChapters((prev) =>
            prev.map((c) => (c.id === res.updatedChapter!.id ? res.updatedChapter! : c)),
          );
        }
        showToast(
          stepKey === 'step3_draft' && res.updatedChapter
            ? `Hoàn tất ${stepKey} (${res.stepLog.duration_ms}ms) · Đã tự điền sang tab Viết.`
            : `Hoàn tất ${stepKey} (${res.stepLog.duration_ms}ms).`,
        );
      } catch (err) {
        if (adapterRef.current && project) {
          const freshRuns = await adapterRef.current.getPipelineRuns(project.id);
          setPipelineRuns(freshRuns);
        }
        const msg = err instanceof Error ? err.message : 'Step execution paused.';
        showToast(msg);
      } finally {
        setIsPipelineRunning(false);
        resetStreamBuffer();
        abortRef.current = null;
      }
    },
    [
      project,
      activeChapter,
      chapters,
      ensureRunForChapter,
      settings,
      ruleDocs,
      codexEntries,
      knowledgeMatrix,
      activeRpgState,
      activeArc,
      upsertRun,
      showToast,
      resetStreamBuffer,
      queueStreamChunk,
    ],
  );

  const handleRunOrResume = useCallback(async (userNote?: string) => {
    if (!project || !activeChapter || !adapterRef.current) return;
    const initialRun = await ensureRunForChapter();
    if (!initialRun) return;

    const controller = new AbortController();
    abortRef.current = controller;
    setIsPipelineRunning(true);

    try {
      const {
        executePipelineStep,
        ORDERED_STEP_KEYS,
      } = await import('./engines/pipelineEngine');
      let currentRun: PipelineRunRecord = initialRun;
      let workingChapter: ChapterRecord = activeChapter;
      let pendingUserNote = userNote;
      let stepToRun: PipelineStepKey | null =
        ORDERED_STEP_KEYS.find((k) => currentRun.checkpoint_data.step_statuses[k] !== 'completed') ??
        null;

      while (stepToRun && !controller.signal.aborted) {
        const runningKey = stepToRun;
        resetStreamBuffer();
        const initialStream: StreamingStepState = { stepKey: runningKey, thinking: '', text: '', phase: 'thinking' };
        streamPendingRef.current = initialStream;
        setStreamingState(initialStream);
        const noteForStep = pendingUserNote;
        pendingUserNote = undefined;

        const res = await executePipelineStep(
          currentRun,
          runningKey,
          {
            adapter: adapterRef.current,
            project,
            settings,
            ruleDocs,
            codexEntries,
            knowledgeMatrix,
            rpgState: activeRpgState,
            activeArc,
            chapter: workingChapter,
            allChapters: chapters,
            userNote: noteForStep,
            onChunk: (chunk) => queueStreamChunk(runningKey, chunk),
          },
          controller.signal,
        );
        currentRun = res.run;
        upsertRun(currentRun);
        if (res.updatedChapter) {
          workingChapter = res.updatedChapter;
          setChapters((prev) =>
            prev.map((c) => (c.id === res.updatedChapter!.id ? res.updatedChapter! : c)),
          );
        }
        // Respect Optional Checkpoint 1 & Mandatory Checkpoint 2 pauses
        if (currentRun.checkpoint_data.awaiting_checkpoint) {
          showToast(
            currentRun.checkpoint_data.awaiting_checkpoint === 'checkpoint1_outline'
              ? 'Tạm dừng tại Checkpoint 1 · Duyệt Dàn Ý trước Step 3.'
              : 'Tạm dừng tại Checkpoint 2 · Xem trước LockinDelta trước khi Khóa Sổ.',
          );
          break;
        }
        // Advance strictly to the next uncompleted step (automatically honors Step 2 Tông-1 skip & merged B4+B5!)
        stepToRun =
          ORDERED_STEP_KEYS.find(
            (k) => currentRun.checkpoint_data.step_statuses[k] !== 'completed',
          ) ?? null;
      }
      if (!controller.signal.aborted && !currentRun.checkpoint_data.awaiting_checkpoint) {
        showToast('Đã chạy hoàn tất quy trình 7 bước.');
      }
    } catch (err) {
      if (adapterRef.current && project) {
        const freshRuns = await adapterRef.current.getPipelineRuns(project.id);
        setPipelineRuns(freshRuns);
      }
      const msg = err instanceof Error ? err.message : 'Đã tạm dừng tại checkpoint.';
      showToast(msg);
    } finally {
      setIsPipelineRunning(false);
      resetStreamBuffer();
      abortRef.current = null;
    }
  }, [
    project,
    activeChapter,
    chapters,
    ensureRunForChapter,
    settings,
    ruleDocs,
    codexEntries,
    knowledgeMatrix,
    activeRpgState,
    activeArc,
    upsertRun,
    showToast,
    resetStreamBuffer,
    queueStreamChunk,
  ]);

  // Section 5.1 Hybrid Manual Paste-Back handler
  const handlePasteExternalOutput = useCallback(
    async (stepKey: PipelineStepKey, pastedText: string) => {
      if (!project || !activeChapter || !adapterRef.current) return;
      const run = await ensureRunForChapter();
      if (!run) return;
      const { commitExternalStepOutput } = await import('./engines/pipelineEngine');
      const updatedRun = await commitExternalStepOutput(run, stepKey, pastedText, {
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
      upsertRun(updatedRun);
      showToast(`Đã nạp kết quả thủ công cho ${stepKey} (0 tốn phí).`);
    },
    [
      project,
      activeChapter,
      chapters,
      ensureRunForChapter,
      settings,
      ruleDocs,
      codexEntries,
      knowledgeMatrix,
      activeRpgState,
      activeArc,
      upsertRun,
      showToast,
    ],
  );

  const handlePauseRun = useCallback(() => {
    abortRef.current?.abort();
    setIsPipelineRunning(false);
    showToast('Đã tạm dừng an toàn tại điểm dừng hiện tại.');
  }, [showToast]);

  const handleResetRun = useCallback(async () => {
    if (!project || !activeChapter || !adapterRef.current) return;
    const { createPipelineRun } = await import('./engines/pipelineEngine');
    const fresh = createPipelineRun(project.id, activeChapter.chapter_num, settings.pipelineMode);
    await adapterRef.current.savePipelineRun(fresh);
    upsertRun(fresh);
    showToast('Đã khởi tạo lại lượt chạy quy trình mới.');
  }, [project, activeChapter, settings.pipelineMode, upsertRun, showToast]);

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

  const handleQuickAddBannedPhrase = useCallback(
    async (entry: QuickBanEntry) => {
      if (!project || !adapterRef.current) return;
      const phrase = entry.phrase.trim();
      if (!phrase) return;

      const escapeRx = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const existing00d = ruleDocs.find((d) => d.doc_key === '00d');
      const baseStructured: StructuredRuleItem[] = Array.isArray(existing00d?.structured_json)
        ? [...existing00d.structured_json]
        : existing00d
          ? [...(compileStructuredRulesForDoc('00d', existing00d.content_md) ?? [])]
          : [];

      const phraseLower = phrase.toLowerCase();
      const replacements =
        entry.mode === 'delete'
          ? ['']
          : entry.replacement
              .split('/')
              .map((s) => s.trim())
              .filter(Boolean);

      const nextUserRuleIndex = baseStructured.filter((r) => r.code.startsWith('00d.U')).length + 1;
      const newRule: StructuredRuleItem = {
        id: `manual_ban_${createUuid().slice(0, 8)}`,
        code: `00d.U${nextUserRuleIndex}`,
        label: phrase,
        pattern: escapeRx(phrase),
        flags: 'giu',
        severity: 'error',
        replacements,
        note:
          entry.note?.trim() ||
          (entry.mode === 'delete'
            ? 'Tự động xóa bỏ cụm từ cấm (thêm nhanh)'
            : `Thay bằng: ${replacements.join(' / ')}`),
      };

      const dupIdx = baseStructured.findIndex(
        (r) => r.label.trim().toLowerCase() === phraseLower || r.pattern === newRule.pattern,
      );
      const nextStructured =
        dupIdx >= 0
          ? baseStructured.map((r, i) => (i === dupIdx ? { ...r, ...newRule, id: r.id, code: r.code } : r))
          : [...baseStructured, newRule];

      const mdLine =
        entry.mode === 'delete'
          ? `- "${phrase}" → "" (tự động xóa bỏ)`
          : `- "${phrase}" → "${replacements.join(' / ')}"`;

      const prevMd = existing00d?.content_md ?? '# 00d. Danh sách từ cấm';
      const nextMd = prevMd.includes('### Cụm từ cấm thêm nhanh')
        ? `${prevMd.trimEnd()}\n${mdLine}`
        : `${prevMd.trimEnd()}\n\n### Cụm từ cấm thêm nhanh\n${mdLine}`;

      const updatedDoc: RuleDocRecord = existing00d
        ? {
            ...existing00d,
            content_md: nextMd,
            structured_json: nextStructured,
            updated_at: new Date().toISOString(),
          }
        : {
            id: createUuid(),
            project_id: project.id,
            doc_key: '00d',
            title: '00d. Danh sách từ cấm',
            content_md: nextMd,
            structured_json: nextStructured,
            updated_at: new Date().toISOString(),
          };

      await adapterRef.current.saveRuleDoc(updatedDoc);
      setRuleDocs((prev) => {
        const idx = prev.findIndex((d) => d.id === updatedDoc.id || d.doc_key === '00d');
        const next =
          idx >= 0 ? prev.map((d, i) => (i === idx ? updatedDoc : d)) : [...prev, updatedDoc];
        return next.sort((a, b) => a.doc_key.localeCompare(b.doc_key));
      });
      showToast(
        entry.mode === 'delete'
          ? `Đã thêm "${phrase}" (tự động xóa bỏ) vào 00d.`
          : `Đã thêm "${phrase}" → "${replacements.join(' / ')}" vào 00d.`,
      );
    },
    [project, ruleDocs, showToast],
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

  const handleSeedDefaultSkills = useCallback(
    async (overwrite = false): Promise<number> => {
      if (!project || !adapterRef.current) return 0;
      const { buildDefaultSkillRuleDocs } = await import('./storage/defaultAppSkills');
      const toSave = buildDefaultSkillRuleDocs(project.id, ruleDocs, overwrite);
      if (toSave.length === 0) return 0;
      const nextRules = [...ruleDocs];
      for (const doc of toSave) {
        await adapterRef.current.saveRuleDoc(doc);
        const idx = nextRules.findIndex((d) => d.doc_key === doc.doc_key);
        if (idx >= 0) nextRules[idx] = doc;
        else nextRules.push(doc);
      }
      setRuleDocs(nextRules.sort((a, b) => a.doc_key.localeCompare(b.doc_key)));
      showToast(`Đã nạp ${toSave.length} Skill mẫu vào Tài liệu luật (sửa tự do không cần sửa code).`);
      return toSave.length;
    },
    [project, ruleDocs, showToast],
  );

  const handleImportRuleDocFromDrive = useCallback(
    async (doc: RuleDocRecord, sourceName: string) => {
      if (!project || !adapterRef.current) return;
      const { createAtomicBackupSnapshot } = await import('./engines/backupVault');
      const snap = await createAtomicBackupSnapshot(adapterRef.current, {
        projectId: project.id,
        triggerReason: `pre_drive_rule_${doc.doc_key}`,
        chapterNum: activeChapter?.chapter_num ?? project.current_chapter,
        codexEntries,
        knowledgeMatrix,
        rpgStates,
        activeArcOutline: activeArc,
        chapter: activeChapter,
        ruleDocs,
      });
      setBackupSnapshots((prev) => [snap, ...prev].slice(0, 20));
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
      showToast(
        `Đã chụp Vault (pre_drive_rule_${doc.doc_key}) & nạp "${sourceName}" vào ${doc.doc_key.toUpperCase()}.`,
      );
    },
    [
      project,
      activeChapter,
      codexEntries,
      knowledgeMatrix,
      rpgStates,
      activeArc,
      ruleDocs,
      showToast,
    ],
  );

  const handlePushBackupToDrive = useCallback(
    async (config: DriveBridgeConfig) => {
      if (!adapterRef.current || !activeChapter) {
        throw new Error('Workspace chưa sẵn sàng để sao lưu.');
      }
      const dump = await adapterRef.current.exportAll();
      const { saveDriveBackup } = await import('./engines/driveSyncClient');
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const filename = `novelforge-backup-ch${activeChapter.chapter_num}-${stamp}.json`;
      const res = await saveDriveBackup(config, {
        filename,
        content: JSON.stringify(dump, null, 2),
        mimeType: 'application/json',
      });
      showToast(`Đã lưu backup "${res.name}" lên Google Drive.`);
      return { name: res.name, url: res.url };
    },
    [activeChapter, showToast],
  );

  const handleCommitBatchDocs = useCallback(
    async (docs: DriveDocMarkdownResult[]) => {
      if (!project || !adapterRef.current) {
        throw new Error('Workspace chưa sẵn sàng.');
      }

      const snapshotReason = `pre_drive_batch_ch${activeChapter?.chapter_num ?? project.current_chapter}`;
      const { createAtomicBackupSnapshot } = await import('./engines/backupVault');
      const snap = await createAtomicBackupSnapshot(adapterRef.current, {
        projectId: project.id,
        triggerReason: snapshotReason,
        chapterNum: activeChapter?.chapter_num ?? project.current_chapter,
        codexEntries,
        knowledgeMatrix,
        rpgStates,
        activeArcOutline: activeArc,
        chapter: activeChapter,
        ruleDocs,
      });
      setBackupSnapshots((prev) => [snap, ...prev].slice(0, 20));

      let updatedRules = 0;
      let updatedArcs = 0;
      const codexDocs: typeof docs = [];
      const nextRules = [...ruleDocs];
      const nextArcs = [...arcs];

      for (const doc of docs) {
        if (doc.docType === 'rule_doc' && doc.suggestedKey) {
          const docKey = doc.suggestedKey as RuleDocRecord['doc_key'];
          const idx = nextRules.findIndex((r) => r.doc_key === docKey);
          const now = new Date().toISOString();
          const compiled = compileStructuredRulesForDoc(docKey, doc.markdown);
          if (idx >= 0) {
            const updated: RuleDocRecord = {
              ...nextRules[idx],
              content_md: doc.markdown,
              structured_json: compiled ?? nextRules[idx].structured_json,
              updated_at: now,
            };
            await adapterRef.current.saveRuleDoc(updated);
            nextRules[idx] = updated;
          } else {
            const created: RuleDocRecord = {
              id: createUuid(),
              project_id: project.id,
              doc_key: docKey,
              title: doc.name,
              content_md: doc.markdown,
              structured_json: compiled,
              updated_at: now,
            };
            await adapterRef.current.saveRuleDoc(created);
            nextRules.push(created);
          }
          updatedRules += 1;
        } else if (doc.docType === 'arc_outline') {
          const { parseV2ArcMarkdown } = await import('./engines/markdownArcParser');
          const key = doc.suggestedKey || '03.';
          const existingIdx = nextArcs.findIndex((a) => a.arc_code === key);
          const fallbackMeta =
            existingIdx >= 0
              ? {
                  title: nextArcs[existingIdx].title,
                  arc_code: nextArcs[existingIdx].arc_code,
                  era: nextArcs[existingIdx].era,
                  map_mode: nextArcs[existingIdx].map_mode,
                }
              : {
                  title: doc.name.replace(/\.(md|markdown|txt)$/i, ''),
                  arc_code: key,
                  era: 'Kỷ Nguyên II' as ArcEra,
                  map_mode: 'SAME_MAP' as ArcMapMode,
                };
          const parsed = parseV2ArcMarkdown(doc.markdown, fallbackMeta);
          const savedArc: ArcOutlineRecord =
            existingIdx >= 0
              ? {
                  ...nextArcs[existingIdx],
                  title: parsed.title,
                  arc_code: parsed.arc_code,
                  era: parsed.era,
                  map_mode: parsed.map_mode,
                  raw_md: doc.markdown,
                  parsed_sections: parsed.parsed_sections,
                  updated_at: new Date().toISOString(),
                }
              : {
                  id: createUuid(),
                  project_id: project.id,
                  title: parsed.title,
                  arc_code: parsed.arc_code,
                  era: parsed.era,
                  map_mode: parsed.map_mode,
                  status: 'upcoming',
                  raw_md: doc.markdown,
                  parsed_sections: parsed.parsed_sections,
                  updated_at: new Date().toISOString(),
                };
          await adapterRef.current.saveArcOutline(savedArc);
          if (existingIdx >= 0) nextArcs[existingIdx] = savedArc;
          else nextArcs.push(savedArc);
          updatedArcs += 1;
        } else if (doc.docType === 'codex_01') {
          codexDocs.push(doc);
        }
      }

      if (updatedRules > 0) setRuleDocs(nextRules);
      if (updatedArcs > 0) setArcs(nextArcs);
      showToast(
        `Đồng bộ Drive xong: ${updatedRules} Rule Docs · ${updatedArcs} Sub-Arc (đã chụp ${snapshotReason}).`,
      );
      return { updatedRules, updatedArcs, codexDocs, snapshotReason };
    },
    [
      project,
      activeChapter,
      codexEntries,
      knowledgeMatrix,
      rpgStates,
      activeArc,
      ruleDocs,
      arcs,
      showToast,
    ],
  );

  const handleImportCodex01Items = useCallback(
    async (
      items: ParsedCodex01Item[],
      sourceName: string,
      parsedProfile?: ParsedHotProfile01,
      options?: { createBackup?: boolean },
    ) => {
      if (!project || !adapterRef.current) return 0;

      if (options?.createBackup) {
        const { createAtomicBackupSnapshot } = await import('./engines/backupVault');
        const snap = await createAtomicBackupSnapshot(adapterRef.current, {
          projectId: project.id,
          triggerReason: `pre_import_01_ch${activeChapter?.chapter_num ?? project.current_chapter}`,
          chapterNum: activeChapter?.chapter_num ?? project.current_chapter,
          codexEntries,
          knowledgeMatrix,
          rpgStates,
          activeArcOutline: activeArc,
          chapter: activeChapter,
          ruleDocs,
        });
        setBackupSnapshots((prev) => [snap, ...prev].slice(0, 20));
      }

      const nextCodex = [...codexEntries];
      const now = new Date().toISOString();
      let count = 0;

      for (const it of items) {
        const idx = nextCodex.findIndex((c) => c.code.toUpperCase() === it.code.toUpperCase());
        if (idx >= 0) {
          const prev = nextCodex[idx];
          const updated: CodexEntry = {
            ...prev,
            name: it.name || prev.name,
            category: it.category || prev.category,
            status: it.status || prev.status,
            one_line_index: it.one_line_index || prev.one_line_index,
            public_layer: it.public_layer || prev.public_layer,
            secret_layer: it.secret_layer || prev.secret_layer,
            voice_speech: it.voice_speech || prev.voice_speech,
            current_state: it.current_state || prev.current_state,
            aliases: it.aliases?.length
              ? Array.from(new Set([...prev.aliases, ...it.aliases]))
              : prev.aliases,
            metadata: it.metadata
              ? { ...prev.metadata, ...it.metadata, source: sourceName }
              : { ...prev.metadata, source: sourceName },
            updated_at: now,
          };
          await adapterRef.current.saveCodexEntry(updated);
          nextCodex[idx] = updated;
        } else {
          const category: CodexEntry['category'] =
            it.category ??
            (it.code === 'REL_MATRIX' || it.code.startsWith('REL_')
              ? 'relationship'
              : it.code.startsWith('LOC_')
                ? 'location'
                : it.code.startsWith('ITEM_')
                  ? 'item'
                  : it.code.startsWith('LAW_') || it.code.startsWith('W')
                    ? 'mechanic_law'
                    : it.code.startsWith('F-')
                      ? 'foreshadowing'
                      : it.code.startsWith('FAC_')
                        ? 'faction'
                        : 'character');
          const created: CodexEntry = {
            id: createUuid(),
            project_id: project.id,
            code: it.code,
            category,
            name: it.name || it.code,
            aliases: it.aliases ?? [it.name || it.code],
            status: it.status ?? 'active',
            one_line_index: (it.one_line_index || it.current_state || it.name).slice(0, 115),
            public_layer: it.public_layer || it.current_state || '',
            secret_layer: it.secret_layer || '',
            voice_speech: it.voice_speech || '',
            current_state: it.current_state || '',
            metadata: { ...(it.metadata ?? {}), source: sourceName },
            updated_at: now,
          };
          await adapterRef.current.saveCodexEntry(created);
          nextCodex.unshift(created);
        }
        count += 1;
      }
      if (count > 0) setCodexEntries(nextCodex);

      // Import Mục II RPG stats, skills, currency, and inventory into rpg_state
      if (parsedProfile?.rpgProfile) {
        const rp = parsedProfile.rpgProfile;
        const targetChapter = rp.chapter_num ?? activeChapter?.chapter_num ?? project.current_chapter;
        const existingRpg =
          rpgStates.find((r) => r.is_current && r.entity_code === rp.entity_code) ??
          rpgStates.find((r) => r.is_current) ??
          rpgStates[0] ??
          null;

        const nextRpg: RpgStateRecord = existingRpg
          ? {
              ...existingRpg,
              entity_code: rp.entity_code || existingRpg.entity_code,
              chapter_num: targetChapter,
              is_current: true,
              age: rp.age ?? existingRpg.age,
              realm: rp.realm ?? existingRpg.realm,
              stats: rp.stats
                ? {
                    ...rp.stats,
                    hidden_decimals: existingRpg.stats.hidden_decimals ?? {},
                  }
                : existingRpg.stats,
              stat_caps: rp.stat_caps ?? existingRpg.stat_caps,
              lilith_tier: rp.lilith_tier ?? existingRpg.lilith_tier,
              skills: rp.skills && rp.skills.length > 0 ? rp.skills : existingRpg.skills,
              techniques: rp.techniques && rp.techniques.length > 0 ? rp.techniques : existingRpg.techniques,
              traits: rp.traits && rp.traits.length > 0 ? rp.traits : existingRpg.traits,
              currency: rp.currency ?? existingRpg.currency,
              inventory: rp.inventory && rp.inventory.length > 0 ? rp.inventory : existingRpg.inventory,
            }
          : {
              id: createUuid(),
              project_id: project.id,
              entity_code: rp.entity_code || 'CHAR_MC',
              chapter_num: targetChapter,
              is_current: true,
              age: rp.age ?? 20,
              realm: rp.realm ?? '',
              stats: {
                str: rp.stats?.str ?? 10,
                con: rp.stats?.con ?? 10,
                agi: rp.stats?.agi ?? 10,
                spi: rp.stats?.spi ?? 10,
                hidden_decimals: {},
              },
              stat_caps: rp.stat_caps ?? { cap_bonus_pct: 0, current_cap: 40 },
              lilith_tier: rp.lilith_tier ?? 0,
              skills: rp.skills ?? [],
              techniques: rp.techniques ?? [],
              traits: rp.traits ?? [],
              currency: rp.currency ?? { gold: 0, silver: 0, copper: 0, contribution: 0 },
              inventory: rp.inventory ?? [],
              created_at: now,
            };

        await adapterRef.current.saveRpgState(nextRpg);
        setRpgStates((prev) => {
          const exists = prev.some((r) => r.id === nextRpg.id);
          return exists ? prev.map((r) => (r.id === nextRpg.id ? nextRpg : r)) : [nextRpg, ...prev];
        });
        count += 1;
      }

      // Import Mục I guardrails into knowledge_matrix (preserving entity bindings!)
      if (parsedProfile?.guardrails?.length) {
        const targetChNum =
          parsedProfile.rpgProfile?.chapter_num ?? activeChapter?.chapter_num ?? project.current_chapter;
        const nextKm = [...knowledgeMatrix];
        for (const g of parsedProfile.guardrails) {
          const mappedKnown = (g.known_by ?? []).map((entityCode) => ({
            entity_code: entityCode.trim().toUpperCase(),
            since_chapter: targetChNum,
            note: `Nhập từ ${sourceName}`,
          }));
          const mappedUnknown = (g.unknown_to ?? []).map((u) => u.trim().toUpperCase());

          const existIdx = nextKm.findIndex(
            (k) =>
              k.secret_code.trim().toUpperCase() === g.secret_code.trim().toUpperCase() ||
              k.fact_summary.toLowerCase() === g.fact_summary.toLowerCase(),
          );
          if (existIdx >= 0) {
            const prev = nextKm[existIdx];
            const needsBindingUpdate =
              (prev.known_by.length === 0 && mappedKnown.length > 0) ||
              (prev.unknown_to.length === 0 && mappedUnknown.length > 0) ||
              prev.fact_summary !== g.fact_summary;
            if (needsBindingUpdate) {
              const updatedKm: KnowledgeMatrixEntry = {
                ...prev,
                fact_summary: g.fact_summary,
                known_by: prev.known_by.length > 0 ? prev.known_by : mappedKnown,
                unknown_to: prev.unknown_to.length > 0 ? prev.unknown_to : mappedUnknown,
                hard_guardrail: prev.hard_guardrail || g.hard_guardrail,
                updated_at: now,
              };
              await adapterRef.current.saveKnowledgeEntry(updatedKm);
              nextKm[existIdx] = updatedKm;
              count += 1;
            }
          } else {
            const entry: KnowledgeMatrixEntry = {
              id: createUuid(),
              project_id: project.id,
              secret_code: g.secret_code,
              fact_summary: g.fact_summary,
              known_by: mappedKnown,
              unknown_to: mappedUnknown,
              hard_guardrail: g.hard_guardrail,
              updated_at: now,
            };
            await adapterRef.current.saveKnowledgeEntry(entry);
            nextKm.push(entry);
            count += 1;
          }
        }
        setKnowledgeMatrix(nextKm);
      }

      // Import Mục VI no_repeat_checklist & bridge_excerpt onto the latest chapter before activeChapter (or activeChapter if Ch.1)
      if (parsedProfile && (parsedProfile.noRepeatChecklist || parsedProfile.bridgeExcerpt)) {
        const prevChapters = chapters
          .filter((c) => activeChapter && c.chapter_num < activeChapter.chapter_num)
          .sort((a, b) => b.chapter_num - a.chapter_num);
        const targetCh = prevChapters[0] ?? activeChapter;
        if (targetCh) {
          const updatedCh: ChapterRecord = {
            ...targetCh,
            no_repeat_checklist: parsedProfile.noRepeatChecklist || targetCh.no_repeat_checklist,
            bridge_excerpt: parsedProfile.bridgeExcerpt || targetCh.bridge_excerpt,
            summary_short: parsedProfile.latestChapterSummary || targetCh.summary_short,
          };
          await adapterRef.current.saveChapter(updatedCh);
          setChapters((prev) => prev.map((c) => (c.id === updatedCh.id ? updatedCh : c)));
        }
      }

      showToast(`Đã nạp ${count} mục từ "${sourceName}" vào Hồ sơ.`);
      return count;
    },
    [
      project,
      codexEntries,
      knowledgeMatrix,
      rpgStates,
      activeArc,
      ruleDocs,
      chapters,
      activeChapter,
      showToast,
    ],
  );

  const handleImportLawCodexItems = useCallback(
    async (
      items: Array<{
        code: string;
        name: string;
        aliases: string[];
        one_line_index: string;
        public_layer: string;
        current_state: string;
        section_heading: string;
        source: '00b';
      }>,
      toArchiveCodes: string[],
      sourceName: string,
    ) => {
      if (!project || !adapterRef.current) return 0;

      const { createAtomicBackupSnapshot } = await import('./engines/backupVault');
      const snap = await createAtomicBackupSnapshot(adapterRef.current, {
        projectId: project.id,
        triggerReason: `pre_import_00b_laws_ch${activeChapter?.chapter_num ?? project.current_chapter}`,
        chapterNum: activeChapter?.chapter_num ?? project.current_chapter,
        codexEntries,
        knowledgeMatrix,
        rpgStates,
        activeArcOutline: activeArc,
        chapter: activeChapter,
        ruleDocs,
      });
      setBackupSnapshots((prev) => [snap, ...prev].slice(0, 20));

      const nextCodex = [...codexEntries];
      const now = new Date().toISOString();
      let count = 0;

      for (const it of items) {
        const idx = nextCodex.findIndex(
          (c) => c.code.trim().toUpperCase() === it.code.trim().toUpperCase(),
        );
        if (idx >= 0) {
          const prev = nextCodex[idx];
          const updated: CodexEntry = {
            ...prev,
            category: 'mechanic_law',
            name: it.name,
            aliases: Array.from(new Set([...(prev.aliases ?? []), ...it.aliases])),
            status: 'active',
            one_line_index: it.one_line_index,
            public_layer: it.public_layer,
            current_state: it.current_state,
            metadata: {
              ...(prev.metadata ?? {}),
              source: '00b',
              section_heading: it.section_heading,
              last_import_source: sourceName,
            },
            updated_at: now,
          };
          await adapterRef.current.saveCodexEntry(updated);
          nextCodex[idx] = updated;
        } else {
          const created: CodexEntry = {
            id: createUuid(),
            project_id: project.id,
            code: it.code,
            category: 'mechanic_law',
            name: it.name,
            aliases: it.aliases,
            status: 'active',
            one_line_index: it.one_line_index,
            public_layer: it.public_layer,
            secret_layer: '',
            voice_speech: '',
            current_state: it.current_state,
            metadata: {
              source: '00b',
              section_heading: it.section_heading,
              last_import_source: sourceName,
            },
            updated_at: now,
          };
          await adapterRef.current.saveCodexEntry(created);
          nextCodex.push(created);
        }
        count += 1;
      }

      const archiveSet = new Set(toArchiveCodes.map((c) => c.trim().toUpperCase()));
      for (let i = 0; i < nextCodex.length; i += 1) {
        if (archiveSet.has(nextCodex[i].code.trim().toUpperCase())) {
          const archived: CodexEntry = {
            ...nextCodex[i],
            status: 'archived',
            updated_at: now,
          };
          await adapterRef.current.saveCodexEntry(archived);
          nextCodex[i] = archived;
        }
      }

      setCodexEntries(nextCodex);
      showToast(
        `Đã đồng bộ ${count} thẻ Luật (LAW_*)${toArchiveCodes.length ? `, lưu trữ ${toArchiveCodes.length} thẻ cũ` : ''}.`,
      );
      return count;
    },
    [project, codexEntries, knowledgeMatrix, rpgStates, activeArc, ruleDocs, activeChapter, showToast],
  );

  const handleSyncLocalToCloud = useCallback(async (url: string, anonKey: string) => {
    if (!localAdapterRef.current) return;
    const { SupabaseAdapter } = await import('./storage/SupabaseAdapter');
    const cloud = new SupabaseAdapter({ url, anonKey });
    await cloud.init();
    await cloud.syncFromLocal(localAdapterRef.current, setSyncProgress);
  }, []);

  if (loading || !pinChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8F7F4] dark:bg-[#141414] text-neutral-600 dark:text-[#A6ADB9] text-sm font-display">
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
      <div className="min-h-screen flex items-center justify-center p-6 bg-[#F8F7F4] dark:bg-[#141414] text-center">
        <div className="max-w-sm space-y-3">
          <h1 className="font-display text-lg font-semibold text-neutral-900 dark:text-[#F5F5F5]">
            Không thể mở NovelForge
          </h1>
          <p className="text-xs text-neutral-500 dark:text-[#A1A1AA]">
            {loadError || 'Thiếu dữ liệu khởi tạo.'}
          </p>
        </div>
      </div>
    );
  }

  const handleSelectProject = async (targetProjectId: string) => {
    const adapter = adapterRef.current;
    if (!adapter) return;
    if (project && project.id === targetProjectId) {
      setActiveSheet('write');
      return;
    }
    const target = projects.find((p) => p.id === targetProjectId);
    if (!target) return;
    await flushPendingChapterSaves();
    abortRef.current?.abort();
    setIsPipelineRunning(false);
    resetStreamBuffer();
    await loadProjectData(adapter, target);
    setActiveSheet('write');
    window.scrollTo({ top: 0, behavior: 'auto' });
    showToast(`Đã chuyển sang dự án "${target.title}".`);
  };

  const handleCreateProject = async (payload: {
    title: string;
    inworldDate: string;
    inheritSkills: boolean;
  }) => {
    const adapter = adapterRef.current;
    if (!adapter) return;
    await flushPendingChapterSaves();
    abortRef.current?.abort();
    setIsPipelineRunning(false);
    resetStreamBuffer();

    const now = new Date().toISOString();
    const newProject: ProjectRecord = {
      id: createUuid(),
      title: payload.title.trim(),
      current_chapter: 1,
      current_inworld_date: payload.inworldDate.trim() || 'Chưa thiết lập mốc thời gian',
      settings: {},
      created_at: now,
    };
    await adapter.saveProject(newProject);

    const starterChapter: ChapterRecord = {
      id: createUuid(),
      project_id: newProject.id,
      arc_code: '01.',
      chapter_num: 1,
      title: 'Chương 1',
      status: 'drafting',
      outline_json: {
        pov_code: '',
        tone: 'tone_1',
        premise: '',
        cliffhanger_goal: '',
        scene_cards: [],
      },
      scenes_json: [],
      ai_clean_draft: '',
      human_final_draft: '',
      summary_short: '',
      no_repeat_checklist: '',
      bridge_excerpt: '',
      delta_log: [],
      word_count: 0,
      locked_at: null,
    };
    await adapter.saveChapter(starterChapter);

    if (payload.inheritSkills) {
      const currentSkills = ruleDocs.filter(
        (d) => d.doc_key.startsWith('skill_') && d.content_md.trim().length > 0,
      );
      if (currentSkills.length > 0) {
        await Promise.all(
          currentSkills.map((sk) =>
            adapter.saveRuleDoc({
              ...sk,
              id: createUuid(),
              project_id: newProject.id,
              updated_at: now,
            }),
          ),
        );
      } else {
        const { buildDefaultSkillRuleDocs } = await import('./storage/defaultAppSkills');
        const defaultSkills = buildDefaultSkillRuleDocs(newProject.id, [], false);
        await Promise.all(defaultSkills.map((sk) => adapter.saveRuleDoc(sk)));
      }
    }

    setProjects((prev) => [newProject, ...prev]);
    await loadProjectData(adapter, newProject);
    setActiveSheet('write');
    window.scrollTo({ top: 0, behavior: 'auto' });
    showToast(`Đã tạo dự án "${newProject.title}".`);
  };

  const handleRenameProject = async (
    projectId: string,
    nextTitle: string,
    nextInworldDate?: string,
  ) => {
    const adapter = adapterRef.current;
    const target = projects.find((p) => p.id === projectId);
    if (!adapter || !target) return;
    const updated: ProjectRecord = {
      ...target,
      title: nextTitle.trim(),
      current_inworld_date:
        nextInworldDate !== undefined
          ? nextInworldDate.trim() || 'Chưa thiết lập mốc thời gian'
          : target.current_inworld_date,
    };
    await adapter.saveProject(updated);
    setProjects((prev) => prev.map((p) => (p.id === projectId ? updated : p)));
    if (project.id === projectId) {
      setProject(updated);
    }
    showToast(`Đã cập nhật dự án "${updated.title}".`);
  };

  const handleDeleteProject = async (projectId: string) => {
    const adapter = adapterRef.current;
    if (!adapter) return;
    if (projects.length <= 1) {
      showToast('Cần giữ lại ít nhất 1 dự án.');
      return;
    }
    const target = projects.find((p) => p.id === projectId);
    if (!target) return;

    const remaining = projects.filter((p) => p.id !== projectId);
    if (project && project.id === projectId) {
      const fallback = remaining[0];
      await loadProjectData(adapter, fallback);
    }

    await adapter.deleteProject(projectId);
    setProjects(remaining);
    setOtherProjectsStats((prev) => {
      const next = { ...prev };
      delete next[projectId];
      return next;
    });
    showToast(`Đã xóa dự án "${target.title}".`);
  };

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
    <header className="sticky top-0 z-30 pt-safe border-b sepia:bg-[#F4ECD8]/95 sepia:border-[#E2D6BC]/90 dark:bg-[#141414]/95 dark:border-[#242424] oled:bg-black/95 oled:border-[#262626] backdrop-blur-xl">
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
            {isPipelineRunning && (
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
            saveState={saveState}
            storageMode={settings.storageMode}
            isPipelineRunning={isPipelineRunning}
            hidden={hideTopBar}
            theme={settings.theme}
            readerFont={settings.readerFont}
            readerFontSize={settings.readerFontSize}
            onOpenSidebar={() => setSidebarOpen(true)}
            onOpenAgent={() => setActiveSheet('agent')}
            onOpenArcSheet={() => {
              setVaultSubTab('arc');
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
              focusedLintMatchId={focusedLintMatchId}
              onClearFocusedLintMatch={() => setFocusedLintMatchId(null)}
              onChangeContent={handleChangeContent}
              onApplySingleFix={handleApplySingleFix}
              onApplyAllDeterministicFixes={handleApplyAllDeterministicFixes}
              onScrollDirectionChange={setHideTopBar}
              onOpenAgentSheet={() => setActiveSheet('agent')}
              onOpenReviewSheet={() => {
                setReviewInitialTab('errors');
                setActiveSheet('review');
              }}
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
            isRunning={isPipelineRunning}
            streamingState={streamingState}
            onOpenSidebar={() => setSidebarOpen(true)}
            onSwitchToWrite={() => setActiveSheet('write')}
            onChangeMode={async (mode: PipelineRunMode) => {
              await handleSaveSettings({ ...settings, pipelineMode: mode });
              if (activeRun && activeRun.mode !== mode && adapterRef.current) {
                const updatedRun: PipelineRunRecord = {
                  ...activeRun,
                  mode,
                  updated_at: new Date().toISOString(),
                };
                await adapterRef.current.savePipelineRun(updatedRun);
                upsertRun(updatedRun);
              }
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
            onSelectCluster={async (clusterId: string) => {
              if (!adapterRef.current || !project) return;
              const baseRun: PipelineRunRecord = activeRun ?? {
                id: createUuid(),
                project_id: project.id,
                chapter_num: activeChapter.chapter_num,
                mode: settings.pipelineMode,
                status: 'paused_checkpoint',
                current_step: 'step1_outline',
                checkpoint_data: {
                  step_outputs: {},
                  step_statuses: {
                    step1_outline: 'pending',
                    step2_outline_audit: 'pending',
                    step3_draft: 'pending',
                    step4_logic_audit: 'pending',
                    step5_style_audit: 'pending',
                    step6_patch: 'pending',
                    step7_lockin: 'pending',
                  },
                },
                step_logs: [],
                updated_at: new Date().toISOString(),
              };
              const updatedRun: PipelineRunRecord = {
                ...baseRun,
                checkpoint_data: {
                  ...baseRun.checkpoint_data,
                  selected_cluster_id: clusterId,
                },
                updated_at: new Date().toISOString(),
              };
              await adapterRef.current.savePipelineRun(updatedRun);
              upsertRun(updatedRun);
              showToast(`Đã chọn cụm nhịp: ${clusterId}`);
            }}
            onUpdatePinnedCodex={async (pinnedCodes: string[], excludedCodes: string[]) => {
              if (!adapterRef.current || !project) return;
              const baseRun: PipelineRunRecord = activeRun ?? {
                id: createUuid(),
                project_id: project.id,
                chapter_num: activeChapter.chapter_num,
                mode: settings.pipelineMode,
                status: 'paused_checkpoint',
                current_step: 'step1_outline',
                checkpoint_data: {
                  step_outputs: {},
                  step_statuses: {
                    step1_outline: 'pending',
                    step2_outline_audit: 'pending',
                    step3_draft: 'pending',
                    step4_logic_audit: 'pending',
                    step5_style_audit: 'pending',
                    step6_patch: 'pending',
                    step7_lockin: 'pending',
                  },
                },
                step_logs: [],
                updated_at: new Date().toISOString(),
              };
              const updatedRun: PipelineRunRecord = {
                ...baseRun,
                checkpoint_data: {
                  ...baseRun.checkpoint_data,
                  pinned_codex_codes: pinnedCodes,
                  excluded_codex_codes: excludedCodes,
                },
                updated_at: new Date().toISOString(),
              };
              await adapterRef.current.savePipelineRun(updatedRun);
              upsertRun(updatedRun);
            }}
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
          />
        </Suspense>
      )}

      {/* VIEW 3: TÀI LIỆU DỰ ÁN (Full-Screen unified with scrollable sub-tabs) */}
      {activeSheet === 'vault' && (
        <div className="min-h-screen flex flex-col">
          {renderScreenHeader(
            'vault',
            <div className="border-t sepia:border-[#E2D6BC]/60 dark:border-[#242424] oled:border-[#262626]/80">
              <div className="max-w-3xl mx-auto px-3.5 sm:px-6 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar whitespace-nowrap">
                {(
                  [
                    { id: 'arc', label: 'Chặng & Chương' },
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
                    onClick={() => setVaultSubTab(tab.id)}
                    className={`min-h-[38px] px-4 rounded-full text-xs font-semibold nf-tap whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      vaultSubTab === tab.id
                        ? 'sepia:bg-[#C89B54]/20 sepia:text-[#8C5E1A] dark:bg-[#2A2A2A] dark:text-white'
                        : 'bg-transparent sepia:text-[#6F5F4B] dark:text-[#A1A1AA] hover:dark:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>,
          )}
          <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 pt-4 pb-10">
            <Suspense fallback={<SheetSuspenseFallback />}>
              {vaultSubTab === 'arc' ? (
                <ArcSheet
                  arcs={arcs}
                  chapters={chapters}
                  activeChapterId={activeChapter.id}
                  onSelectChapter={(id) => {
                    setActiveChapterId(id);
                    setActiveSheet('write');
                  }}
                  onCreateChapter={handleCreateChapter}
                  onRenameChapter={handleRenameChapter}
                  onDeleteChapter={handleDeleteChapter}
                  onUploadArcMarkdown={handleUploadArcMarkdown}
                  onSyncSection1ToCodex={handleSyncSection1ToCodex}
                  onCreateArc={handleCreateArc}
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
                  onJumpToChapter={(chapterId) => {
                    setActiveChapterId(chapterId);
                    setActiveSheet('write');
                  }}
                  backupSnapshots={backupSnapshots}
                  externalSubTab={vaultSubTab}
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
                  onPushBackupToDrive={() => handlePushBackupToDrive(settings.driveBridge)}
                  doc00bContent={ruleDocs.find((d) => d.doc_key === '00b')?.content_md ?? ''}
                  onImportLawCodexItems={handleImportLawCodexItems}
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
          <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 pb-10">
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
                onJumpToLintMatch={(matchId) => {
                  setFocusedLintMatchId(matchId);
                  setActiveSheet('write');
                }}
                onOpenSkillsHub={() => {
                  setActiveSheet('skills');
                  window.scrollTo({ top: 0, behavior: 'auto' });
                }}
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
              setVaultSubTab(tab);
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
            activeArc={activeArc}
            chapters={chapters}
            humanEditDiffs={humanEditDiffs}
            settings={settings}
            onOpenSidebar={() => setSidebarOpen(true)}
            onOpenAgent={() => {
              setActiveSheet('agent');
              window.scrollTo({ top: 0, behavior: 'auto' });
            }}
            onSaveRuleDoc={handleSaveRuleDoc}
            onSeedDefaultSkills={handleSeedDefaultSkills}
            onImportRuleDocFromDrive={handleImportRuleDocFromDrive}
          />
        </Suspense>
      )}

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
        isPipelineRunning={isPipelineRunning}
        onClose={() => setSidebarOpen(false)}
        onSelectView={(view) => {
          if (view === 'review') setReviewInitialTab('errors');
          setActiveSheet(view);
          window.scrollTo({ top: 0, behavior: 'auto' });
        }}
        onOpenImportHub={() => setImportHubOpen(true)}
        onOpenSkills={() => {
          setActiveSheet('skills');
          window.scrollTo({ top: 0, behavior: 'auto' });
        }}
        onSelectChapter={(chapterId) => {
          setActiveChapterId(chapterId);
          setActiveSheet('write');
          window.scrollTo({ top: 0, behavior: 'auto' });
        }}
        onCreateChapter={() => {
          void handleCreateChapter(activeArc?.arc_code ?? '01.');
        }}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {importHubOpen && (
        <Suspense fallback={null}>
          <UnifiedImportHubModal
            open={importHubOpen}
            settings={settings}
            codexEntries={codexEntries}
            onClose={() => setImportHubOpen(false)}
            onCommitBatchDocs={handleCommitBatchDocs}
            onImportLawCodexItems={handleImportLawCodexItems}
            onOpenCodexDiff={(payload) =>
              setCodexDiffModalState({
                open: true,
                mode: payload.mode,
                fileName: payload.fileName,
                rawText: payload.rawText,
                parsedProfile: payload.parsedProfile,
              })
            }
            onOpenDriveBatchDrawer={() => setDriveBatchConfig(settings.driveBridge)}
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
