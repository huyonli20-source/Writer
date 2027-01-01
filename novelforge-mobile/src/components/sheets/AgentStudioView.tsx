import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDown, BookOpen, ChevronDown, EyeOff, Loader2, PenLine, Settings, Trash2, X } from 'lucide-react';
import { formatVnd } from '../../engines/aiClient';
import { compileThreeLayerContext, splitArcStaticAndProgress } from '../../engines/contextCompiler';
import { summarizeRunTelemetry } from '../../engines/pipelineEngine';
import { PIPELINE_STEPS_META } from '../../storage/pipelineMeta';
import type { UseFreeChatResult } from '../../hooks/useFreeChat';
import { QuickBanModal, type QuickBanEntry } from '../ui/QuickBanModal';
import { AgentSettingsSheet } from './AgentSettingsSheet';
import { PromptInspectorModal } from './PromptInspectorModal';
import { AgentComposer } from './agent/AgentComposer';
import { FreeChatThread } from './agent/FreeChatThread';
import { PipelineStepThread } from './agent/PipelineStepThread';
import type {
  ArcOutlineRecord,
  ChapterRecord,
  CodexEntry,
  KnowledgeMatrixEntry,
  ProjectRecord,
  RpgStateRecord,
  RuleDocRecord,
  StudioSettings,
} from '../../types/database';
import type {
  AppliedHardPatchSpan,
  InteractiveSoftFixCard,
  LockinDelta,
  PipelineRunMode,
  PipelineRunRecord,
  PipelineStepKey,
} from '../../types/pipeline';
import type { ExtraAiTelemetryEntry } from '../../utils/aiTelemetryStats';

export interface StreamingStepState {
  stepKey: PipelineStepKey;
  thinking: string;
  text: string;
  phase: 'thinking' | 'text';
}

type StudioMode = 'pipeline' | 'free_chat';

interface AgentStudioViewProps {
  project: ProjectRecord;
  chapter: ChapterRecord;
  allChapters: ChapterRecord[];
  activeArc: ArcOutlineRecord | null;
  ruleDocs: RuleDocRecord[];
  codexEntries: CodexEntry[];
  knowledgeMatrix: KnowledgeMatrixEntry[];
  rpgState: RpgStateRecord | null;
  settings: StudioSettings;
  activeRun: PipelineRunRecord | null;
  pipelineRuns?: PipelineRunRecord[];
  extraTelemetryLogs?: ExtraAiTelemetryEntry[];
  isRunning: boolean;
  streamingState: StreamingStepState | null;
  freeChat: UseFreeChatResult;
  studioMode: StudioMode;
  onChangeStudioMode: (mode: StudioMode) => void;
  pipelineNote: string;
  onChangePipelineNote: (next: string) => void;
  onChangeMode: (mode: PipelineRunMode) => void;
  onToggleFogOfWar: () => void;
  onToggleCheckpoint1: () => void;
  onToggleFastOutline?: () => void;
  onToggleMergedAudit?: () => void;
  onSelectCluster?: (clusterId: string) => void | Promise<void>;
  onUpdatePinnedCodex?: (pinnedCodes: string[], excludedCodes: string[]) => void | Promise<void>;
  onUpdateSettings: (next: StudioSettings) => Promise<void>;
  onOpenSettings?: () => void;
  onRunOrResume: (userNote?: string) => Promise<void>;
  onRunSingleStep: (stepKey: PipelineStepKey, sceneNo?: number, userNote?: string) => Promise<void>;
  onPasteExternalOutput: (stepKey: PipelineStepKey, pastedText: string) => Promise<void>;
  onPauseRun: () => void;
  onResetRun: () => Promise<void>;
  onCommitProseToCanvas: (text: string) => Promise<void>;
  onUndoHardPatch: (span: AppliedHardPatchSpan) => Promise<void>;
  onRespondSoftFix: (card: InteractiveSoftFixCard, decision: 'accepted' | 'rejected') => Promise<void>;
  onAcceptAllSoftFixes: () => Promise<void>;
  onCommitLockinDelta: (delta: LockinDelta) => Promise<void>;
  onQuickAddBannedPhrase?: (entry: QuickBanEntry) => Promise<void>;
  onPushToChapterPremise?: (text: string, mode: 'append' | 'replace') => Promise<void>;
  onOpenSidebar: () => void;
  onSwitchToWrite: () => void;
  hasBottomNav?: boolean;
}

const parseClusterDisplay = (
  rawLabel: string,
  fallbackIndex = 0,
): { headerTitle: string; line1: string; line2: string } => {
  const cleaned = rawLabel.replace(/\s+/g, ' ').trim();
  if (!cleaned) {
    const fallback = `Cụm ${fallbackIndex + 1}`;
    return { headerTitle: fallback, line1: fallback, line2: '' };
  }

  const rangeMatch = cleaned.match(/Ch\.?\s*\d+(?:\s*[–\-]\s*(?:Ch\.?\s*)?\d+)?/i);
  const rangeText = rangeMatch ? rangeMatch[0].replace(/\s+/g, '') : '';
  const clusterMatch = cleaned.match(/Cụm\s*\d+/i);
  const clusterCode = clusterMatch ? clusterMatch[0].replace(/\s+/g, ' ') : '';

  let desc = cleaned
    .replace(/^\s*\[[^\]]*\]\s*/, '')
    .replace(/^\s*Cụm\s*\d+\s*[:·\-–—]?\s*/i, '')
    .replace(/^\s*\[[^\]]*\]\s*/, '')
    .trim();

  if (rangeText && desc.startsWith(rangeText)) {
    desc = desc.slice(rangeText.length).replace(/^[\s·:\-–—]+/, '').trim();
  }

  const baseName = clusterCode || (fallbackIndex >= 0 ? `Cụm ${fallbackIndex + 1}` : desc.slice(0, 22));
  const line1 = rangeText ? `${baseName} · ${rangeText}` : baseName;
  const headerTitle = clusterCode
    ? clusterCode
    : desc
      ? desc.length > 18
        ? `${desc.slice(0, 17).trimEnd()}…`
        : desc
      : baseName;

  return { headerTitle, line1, line2: desc && desc !== baseName ? desc : '' };
};

export const AgentStudioView: React.FC<AgentStudioViewProps> = ({
  project,
  chapter,
  allChapters,
  activeArc,
  ruleDocs,
  codexEntries,
  knowledgeMatrix,
  rpgState,
  settings,
  activeRun,
  pipelineRuns = [],
  extraTelemetryLogs = [],
  isRunning,
  streamingState,
  freeChat,
  studioMode,
  onChangeStudioMode,
  pipelineNote,
  onChangePipelineNote,
  onChangeMode,
  onToggleFogOfWar,
  onToggleCheckpoint1,
  onToggleFastOutline,
  onToggleMergedAudit,
  onSelectCluster,
  onUpdatePinnedCodex,
  onUpdateSettings,
  onOpenSettings,
  onRunOrResume,
  onRunSingleStep,
  onPasteExternalOutput,
  onPauseRun,
  onResetRun,
  onCommitProseToCanvas,
  onUndoHardPatch,
  onRespondSoftFix,
  onAcceptAllSoftFixes,
  onCommitLockinDelta,
  onQuickAddBannedPhrase,
  onPushToChapterPremise,
  onOpenSidebar,
  onSwitchToWrite,
  hasBottomNav = false,
}) => {
  const [selectedStep, setSelectedStep] = useState<PipelineStepKey>(
    activeRun?.current_step ?? 'step1_outline',
  );
  const [selectedSceneNo, setSelectedSceneNo] = useState<number>(
    activeRun?.checkpoint_data.active_scene_no ?? 1,
  );
  const [showClusterMenu, setShowClusterMenu] = useState(false);
  const [showSettingsDrawer, setShowSettingsDrawer] = useState(false);
  const [showStepSheet, setShowStepSheet] = useState(false);
  const [promptModalState, setPromptModalState] = useState<{
    open: boolean;
    openEntities: boolean;
  }>({ open: false, openEntities: false });
  const [quickBanState, setQuickBanState] = useState<{ open: boolean; initialPhrase: string }>({
    open: false,
    initialPhrase: '',
  });
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [autoScrollLocked, setAutoScrollLocked] = useState(true);
  const [hasScrollableOverflow, setHasScrollableOverflow] = useState(false);

  const chatScrollRef = useRef<HTMLDivElement>(null);
  const bubbleRefs = useRef<Partial<Record<PipelineStepKey, HTMLDivElement | null>>>({});
  const lastTrackedStepRef = useRef<PipelineStepKey | undefined>(activeRun?.current_step);

  const {
    freeChatMessages,
    includeStoryContext,
    setIncludeStoryContext,
    freeChatInput,
    setFreeChatInput,
    isFreeChatStreaming,
    expandedFreeThinking,
    setExpandedFreeThinking,
    freeChatModel,
    handleClearFreeChat,
    handleSendFreeChat,
    handleRetryFreeChat,
  } = freeChat;
  const lastFreeMsg = freeChatMessages[freeChatMessages.length - 1];

  // Reset selected step/scene and close transient menus when switching chapters
  useEffect(() => {
    lastTrackedStepRef.current = activeRun?.current_step;
    setSelectedStep(activeRun?.current_step ?? 'step1_outline');
    setSelectedSceneNo(activeRun?.checkpoint_data.active_scene_no ?? 1);
    setShowClusterMenu(false);
    setShowSettingsDrawer(false);
    setShowStepSheet(false);
    setAutoScrollLocked(true);
    setHasScrollableOverflow(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapter.id]);

  useEffect(() => {
    if (!showStepSheet) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowStepSheet(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showStepSheet]);

  // Keep selectedStep synced when activeRun advances within the same chapter
  useEffect(() => {
    if (activeRun?.current_step && activeRun.current_step !== lastTrackedStepRef.current) {
      lastTrackedStepRef.current = activeRun.current_step;
      setSelectedStep(activeRun.current_step);
    }
  }, [activeRun?.current_step]);

  useEffect(() => {
    if (!isRunning) {
      setElapsedSec(0);
      return;
    }
    const started = Date.now();
    setElapsedSec(0);
    const id = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - started) / 1000));
    }, 1000);
    return () => window.clearInterval(id);
  }, [isRunning, activeRun?.current_step, streamingState?.stepKey]);

  const elapsedLabel = `${String(Math.floor(elapsedSec / 60)).padStart(2, '0')}:${String(elapsedSec % 60).padStart(2, '0')}`;
  const activeMode = activeRun?.mode ?? settings.pipelineMode;
  const outlineSpec = activeRun?.checkpoint_data.outline_spec ?? null;
  const sceneCount = outlineSpec?.scenes.length || chapter.outline_json?.scene_cards?.length || 1;

  // Clamp selectedSceneNo if outline scene count shrinks
  useEffect(() => {
    if (selectedSceneNo > sceneCount) {
      setSelectedSceneNo(Math.max(1, sceneCount));
    }
  }, [selectedSceneNo, sceneCount]);

  const telemetry = useMemo(() => summarizeRunTelemetry(activeRun), [activeRun]);

  const compiledPreview = useMemo(
    () =>
      compileThreeLayerContext({
        project,
        ruleDocs,
        codexEntries,
        knowledgeMatrix,
        rpgState,
        activeArc,
        chapter,
        allChapters,
        stepKey: selectedStep,
        fogOfWarEnabled: settings.fogOfWarEnabled,
        priorStepOutputs: activeRun?.checkpoint_data.step_outputs ?? {},
        outlineSpec,
        aliasDetectedCodes: activeRun?.checkpoint_data.alias_detected_codes ?? [],
        sceneDrafts: activeRun?.checkpoint_data.scene_drafts ?? {},
        selectedCodexCodes: activeRun?.checkpoint_data.selected_codex_codes,
        pinnedCodexCodes: activeRun?.checkpoint_data.pinned_codex_codes,
        excludedCodexCodes: activeRun?.checkpoint_data.excluded_codex_codes,
        mode: activeMode,
        sceneNo: selectedSceneNo,
        targetClusterId: activeRun?.checkpoint_data.selected_cluster_id,
      }),
    [
      project,
      ruleDocs,
      codexEntries,
      knowledgeMatrix,
      rpgState,
      activeArc,
      chapter,
      allChapters,
      selectedStep,
      settings.fogOfWarEnabled,
      activeMode,
      selectedSceneNo,
      activeRun,
      outlineSpec,
    ],
  );

  const arcClusterMeta = useMemo(() => {
    if (compiledPreview.availableClusters && compiledPreview.availableClusters.length > 0) {
      return {
        activeClusterId: compiledPreview.activeClusterId,
        availableClusters: compiledPreview.availableClusters,
      };
    }
    const split = splitArcStaticAndProgress(
      activeArc,
      chapter,
      activeRun?.checkpoint_data.selected_cluster_id,
    );
    return { activeClusterId: split.selectedClusterId, availableClusters: split.availableClusters };
  }, [
    compiledPreview.activeClusterId,
    compiledPreview.availableClusters,
    activeArc,
    chapter,
    activeRun?.checkpoint_data.selected_cluster_id,
  ]);

  const activeClusterLabel = useMemo(() => {
    const id = activeRun?.checkpoint_data.selected_cluster_id || arcClusterMeta.activeClusterId;
    if (!id) return 'Cụm nhịp';
    const matchIdx = arcClusterMeta.availableClusters.findIndex((c) => c.id === id);
    const match = matchIdx >= 0 ? arcClusterMeta.availableClusters[matchIdx] : undefined;
    return parseClusterDisplay(match?.label || id, matchIdx >= 0 ? matchIdx : 0).headerTitle;
  }, [activeRun?.checkpoint_data.selected_cluster_id, arcClusterMeta]);

  const statuses = activeRun?.checkpoint_data.step_statuses;
  const errors = activeRun?.checkpoint_data.step_errors ?? {};
  const logsByStep = useMemo(
    () => new Map((activeRun?.step_logs ?? []).map((l) => [l.step, l])),
    [activeRun?.step_logs],
  );

  const chatSteps = useMemo(
    () =>
      PIPELINE_STEPS_META.filter((step) => {
        const st = statuses?.[step.key] ?? 'pending';
        return (
          st !== 'pending' ||
          streamingState?.stepKey === step.key ||
          (isRunning && activeRun?.current_step === step.key) ||
          Boolean(activeRun?.checkpoint_data.step_outputs?.[step.key]) ||
          Boolean(activeRun?.checkpoint_data.step_thinking?.[step.key]) ||
          logsByStep.has(step.key) ||
          Boolean(errors[step.key])
        );
      }),
    [statuses, streamingState?.stepKey, isRunning, activeRun, logsByStep, errors],
  );

  // Auto-scroll smoothly when streaming or adding a new bubble, unless user scrolled up
  useEffect(() => {
    const el = chatScrollRef.current;
    if (!el) return;
    setHasScrollableOverflow(el.scrollHeight - el.clientHeight > 80);
    if (!autoScrollLocked) return;
    el.scrollTop = el.scrollHeight;
  }, [
    studioMode,
    chatSteps.length,
    streamingState?.text,
    streamingState?.thinking,
    isRunning,
    activeRun?.checkpoint_data.awaiting_checkpoint,
    freeChatMessages.length,
    lastFreeMsg?.text,
    lastFreeMsg?.thinking,
    isFreeChatStreaming,
    autoScrollLocked,
  ]);

  useEffect(() => {
    setAutoScrollLocked(true);
    const el = chatScrollRef.current;
    if (el) {
      setHasScrollableOverflow(el.scrollHeight - el.clientHeight > 80);
    }
  }, [studioMode]);

  const handleChatScroll = () => {
    const el = chatScrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setHasScrollableOverflow(el.scrollHeight - el.clientHeight > 80);
    setAutoScrollLocked(distanceFromBottom < 80);
  };

  const handleScrollToLatest = () => {
    const el = chatScrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    setAutoScrollLocked(true);
  };

  const handleJumpToStep = (stepKey: PipelineStepKey) => {
    setSelectedStep(stepKey);
    bubbleRefs.current[stepKey]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(compiledPreview.fullPromptText);
      setCopiedPrompt(true);
      window.setTimeout(() => setCopiedPrompt(false), 1800);
    } catch {
      // Clipboard blocked fallback
    }
  };

  const handleDownloadPrompt = () => {
    const blob = new Blob([compiledPreview.fullPromptText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `lenh-ai-ch${chapter.chapter_num}-${selectedStep}.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const selectedMeta = PIPELINE_STEPS_META.find((m) => m.key === selectedStep);
  const fow = compiledPreview.fogOfWarReport;
  const loadedCardCount = compiledPreview.scannerTrace?.items.length ?? fow.entityBlocks.length;

  return (
    <div
      className={`fixed top-0 left-0 right-0 ${
        hasBottomNav ? 'bottom-[calc(env(safe-area-inset-bottom,0px)+3.5rem)] lg:bottom-0' : 'bottom-0'
      } z-20 flex flex-col nf-canvas-bg overflow-hidden`}
    >
      {/* 1. Header 2 tầng gọn */}
      <header className="relative shrink-0 pt-safe border-b sepia:bg-[#F4ECD8]/96 sepia:border-[#E2D6BC]/90 dark:bg-[#141414]/96 dark:border-[#242424] oled:bg-black/96 oled:border-[#212121] z-30">
        <div className="max-w-3xl mx-auto h-12 px-2.5 sm:px-4 flex items-center justify-between gap-1.5 sm:gap-2">
          <div className="relative min-w-0 flex-1 flex items-center gap-0.5">
            <button
              type="button"
              onClick={onOpenSidebar}
              className="min-h-[40px] min-w-[36px] -ml-1 flex items-center justify-center rounded-xl text-[#2A2117] dark:text-[#F3F3F3] hover:bg-black/5 dark:hover:bg-white/5 nf-tap cursor-pointer shrink-0"
              aria-label="Mở thanh điều hướng"
            >
              <span className="flex flex-col gap-[4.5px] w-[17px]" aria-hidden="true">
                <span className="block h-[1.8px] w-full rounded-full bg-current" />
                <span className="block h-[1.8px] w-[11px] rounded-full bg-current" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowClusterMenu((v) => !v);
                setShowSettingsDrawer(false);
                setShowStepSheet(false);
              }}
              className="inline-flex items-center gap-1 min-h-[38px] min-w-0 max-w-full px-1.5 rounded-xl hover:bg-black/5 dark:hover:bg-[#191D26] text-left nf-tap cursor-pointer"
              aria-expanded={showClusterMenu}
              aria-label="Chọn cụm nhịp đề cương"
            >
              <span className="font-display text-xs sm:text-sm font-medium text-[#231B12] dark:text-[#F5F5F5] truncate">
                Ch.{chapter.chapter_num} · {activeClusterLabel}
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 shrink-0 text-[#6F5F4B] dark:text-[#A1A1AA] transition-transform ${
                  showClusterMenu ? 'rotate-180' : ''
                }`}
              />
            </button>

            {showClusterMenu && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setShowClusterMenu(false)} />
                <div className="absolute top-11 left-0 z-50 w-[min(calc(100vw-24px),360px)] max-h-72 overflow-y-auto rounded-2xl border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8]/98 dark:border-[#2A3140] dark:bg-[#212121]/98 oled:border-[#2E2E2E] oled:bg-[#141414]/98 shadow-2xl p-1.5 space-y-1 animate-nf-fade-in">
                  {arcClusterMeta.availableClusters.length > 0 ? (
                    arcClusterMeta.availableClusters.map((c, idx) => {
                      const isActive =
                        (activeRun?.checkpoint_data.selected_cluster_id || arcClusterMeta.activeClusterId) === c.id;
                      const parsed = parseClusterDisplay(c.label, idx);
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            if (onSelectCluster) void onSelectCluster(c.id);
                            setShowClusterMenu(false);
                          }}
                          className={`w-full text-left px-3 py-2 rounded-xl text-xs cursor-pointer transition-colors space-y-0.5 ${
                            isActive
                              ? 'sepia:bg-[#C89B54]/16 dark:bg-[#3B82F6]/20 text-[#8C5E1A] dark:text-[#60A5FA]'
                              : 'text-[#2A2117] dark:text-[#ECECEC] hover:bg-black/5 dark:hover:bg-[#1D2230]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className={`truncate ${isActive ? 'font-semibold' : 'font-medium'}`}>
                              {parsed.line1}
                            </span>
                            {c.status && (
                              <span
                                className={`text-[10px] px-1.5 py-0.5 rounded-full whitespace-nowrap shrink-0 border ${
                                  /xong|done/i.test(c.status)
                                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                    : 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                                }`}
                              >
                                {c.status}
                              </span>
                            )}
                          </div>
                          {parsed.line2 && <div className="text-[11px] opacity-70 truncate">{parsed.line2}</div>}
                        </button>
                      );
                    })
                  ) : (
                    <div className="px-3 py-2 text-xs text-[#6F5F4B] dark:text-[#A1A1AA]">
                      Chưa có cụm nhịp trong đề cương 03.
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <div className="inline-flex items-center p-0.5 rounded-xl border sepia:border-[#DDD0B3]/90 sepia:bg-[#EBE0C7]/85 dark:border-[#2F2F2F] dark:bg-[#212121] oled:border-[#2A2A2A] oled:bg-[#0A0C10] shrink-0">
              <button
                type="button"
                onClick={() => onChangeStudioMode('pipeline')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[9px] text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors nf-tap ${
                  studioMode === 'pipeline'
                    ? 'sepia:bg-[#FAF5E8] sepia:text-[#8C5E1A] dark:bg-[#2E2E2E] dark:text-[#60A5FA] oled:bg-[#181B24] font-semibold shadow-xs'
                    : 'text-[#6F5F4B] dark:text-[#A1A1AA]'
                }`}
              >
                <span>7 bước</span>
                {isRunning && studioMode !== 'pipeline' && (
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0 sepia:bg-[#C89B54] dark:bg-[#3B82F6] animate-pulse"
                    aria-label="Luồng 7 bước đang chạy nền"
                  />
                )}
              </button>
              <button
                type="button"
                onClick={() => onChangeStudioMode('free_chat')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[9px] text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors nf-tap ${
                  studioMode === 'free_chat'
                    ? 'sepia:bg-[#FAF5E8] sepia:text-[#8C5E1A] dark:bg-[#2E2E2E] dark:text-[#60A5FA] oled:bg-[#181B24] font-semibold shadow-xs'
                    : 'text-[#6F5F4B] dark:text-[#A1A1AA]'
                }`}
              >
                <span>Chat</span>
                {isFreeChatStreaming && studioMode !== 'free_chat' && (
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0 sepia:bg-[#C89B54] dark:bg-[#3B82F6] animate-pulse"
                    aria-label="Chat tự do đang trả lời nền"
                  />
                )}
              </button>
            </div>

            {isRunning && (
              <span className="inline-flex items-center gap-1 px-1.5 py-1 rounded-lg sepia:bg-[#C89B54]/15 dark:bg-[#3B82F6]/18 border border-[#C89B54]/35 text-[10.5px] font-mono font-semibold text-[#9A6B26] dark:text-[#60A5FA] tabular-nums">
                <Loader2 className="w-3 h-3 animate-spin" />
                {elapsedLabel}
              </span>
            )}

            <button
              type="button"
              onClick={onSwitchToWrite}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-[#8C5E1A] dark:text-[#60A5FA] sepia:hover:bg-[#C89B54]/12 dark:hover:bg-[#3B82F6]/16 transition-colors nf-tap cursor-pointer"
              aria-label="Về khung viết"
              title="Về khung viết"
            >
              <PenLine className="w-[17px] h-[17px]" />
            </button>

            <button
              type="button"
              onClick={() => {
                setShowSettingsDrawer((v) => !v);
                setShowClusterMenu(false);
                setShowStepSheet(false);
              }}
              className={`min-h-[38px] min-w-[38px] -mr-1 flex items-center justify-center rounded-xl transition-colors nf-tap cursor-pointer ${
                showSettingsDrawer
                  ? 'sepia:bg-[#C89B54]/18 dark:bg-[#3B82F6]/22 text-[#8C5E1A] dark:text-[#60A5FA]'
                  : 'text-[#5D4E3B] hover:text-[#2A2117] dark:text-[#A1A1AA] dark:hover:text-[#F3F0E8] hover:bg-black/5 dark:hover:bg-[#191D26]'
              }`}
              aria-label="Mở cài đặt Trợ lý AI"
              aria-expanded={showSettingsDrawer}
            >
              <Settings className="w-[18px] h-[18px]" />
            </button>
          </div>
        </div>

        <AgentSettingsSheet
          open={showSettingsDrawer}
          onClose={() => setShowSettingsDrawer(false)}
          settings={settings}
          activeMode={activeMode}
          selectedStep={selectedStep}
          selectedMeta={selectedMeta}
          activeRun={activeRun}
          pipelineRuns={pipelineRuns}
          extraTelemetryLogs={extraTelemetryLogs}
          projectId={project.id}
          currentChapterNum={chapter.chapter_num}
          telemetry={telemetry}
          strippedSecretsCount={fow.strippedSecrets.length}
          cacheGroup={compiledPreview.cacheGroup}
          prefixHash={compiledPreview.prefixHash}
          onChangeMode={onChangeMode}
          onToggleCheckpoint1={onToggleCheckpoint1}
          onToggleFastOutline={onToggleFastOutline}
          onToggleMergedAudit={onToggleMergedAudit}
          onToggleFogOfWar={onToggleFogOfWar}
          onUpdateSettings={onUpdateSettings}
          onOpenSettings={onOpenSettings}
        />

        {/* Tầng 2: Viên thuốc trạng thái B1–B7 + Fog-of-War hoặc điều khiển Chat tự do */}
        <div className="border-t sepia:border-[#E2D6BC]/80 dark:border-[#242424] oled:border-[#212121]">
          {studioMode === 'pipeline' ? (
            <div className="max-w-3xl mx-auto px-3 sm:px-4 min-h-[48px] py-1.5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowClusterMenu(false);
                  setShowSettingsDrawer(false);
                  setShowStepSheet(true);
                }}
                aria-haspopup="dialog"
                aria-expanded={showStepSheet}
                aria-label={`Chọn bước quy trình (đang chọn B${selectedMeta?.index ?? 1} ${selectedMeta?.shortLabel ?? ''})`}
                className="flex-1 min-w-0 min-h-[40px] px-3 rounded-full border sepia:border-[#D5C5A3] sepia:bg-[#FAF5E8] dark:border-[#353535] dark:bg-[#1A1A1A] oled:border-[#2F2F2F] oled:bg-[#141414] flex items-center justify-between gap-2 nf-tap cursor-pointer transition-colors"
              >
                <span className="min-w-0 truncate text-xs font-semibold text-[#231B12] dark:text-[#F3F3F3] oled:text-[#F0EEE9]">
                  <span className="font-mono sepia:text-[#8C5E1A] dark:text-[#60A5FA] mr-1">
                    B{selectedMeta?.index ?? 1}
                  </span>
                  <span className="opacity-50 mr-1">·</span>
                  <span>{selectedMeta?.shortLabel ?? 'Dàn ý'}</span>
                </span>
                <span className="flex items-center gap-1.5 shrink-0">
                  <span className="flex items-center gap-1" aria-hidden="true">
                    {PIPELINE_STEPS_META.map((step) => {
                      const st = statuses?.[step.key] ?? 'pending';
                      const isSelected = selectedStep === step.key;
                      const isLive =
                        streamingState?.stepKey === step.key ||
                        (isRunning && activeRun?.current_step === step.key);
                      return (
                        <span
                          key={step.key}
                          className={`w-1.5 h-1.5 rounded-full transition-colors ${
                            isLive
                              ? 'sepia:bg-[#8C5E1A] dark:bg-[#60A5FA] animate-pulse'
                              : st === 'completed'
                                ? 'bg-emerald-500'
                                : st === 'failed'
                                  ? 'bg-red-500'
                                  : isSelected
                                    ? 'sepia:bg-[#8C5E1A] dark:bg-[#60A5FA] ring-2 sepia:ring-[#C89B54]/35 dark:ring-[#3B82F6]/35'
                                    : 'bg-current opacity-25 text-[#6F5F4B] dark:text-[#A1A1AA]'
                          }`}
                        />
                      );
                    })}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-[#6F5F4B] dark:text-[#A1A1AA] shrink-0" />
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowStepSheet(false);
                  setPromptModalState({ open: true, openEntities: true });
                }}
                aria-label="Xem bộ lọc Fog-of-War và thẻ nạp cho AI"
                title="Xem bộ lọc Fog-of-War và thẻ nạp cho AI"
                className="shrink-0 min-h-[40px] px-2.5 rounded-full border sepia:border-[#D5C5A3] sepia:bg-[#FAF5E8] dark:border-[#353535] dark:bg-[#1A1A1A] oled:border-[#2F2F2F] oled:bg-[#141414] inline-flex items-center gap-1.5 text-[11px] font-mono tabular-nums font-semibold sepia:text-[#8C5E1A] dark:text-[#60A5FA] whitespace-nowrap nf-tap cursor-pointer"
              >
                <EyeOff className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {fow.strippedSecrets.length > 0
                    ? `POV · ${fow.strippedSecrets.length}`
                    : `Thẻ (${loadedCardCount})`}
                </span>
              </button>
            </div>
          ) : (
            <div className="max-w-3xl mx-auto px-3 sm:px-4 min-h-[48px] py-1.5 flex items-center justify-between gap-2">
              <button
                type="button"
                role="switch"
                aria-checked={includeStoryContext}
                onClick={() => setIncludeStoryContext((v) => !v)}
                className={`inline-flex items-center gap-2 min-h-[40px] px-3 rounded-full border text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors nf-tap ${
                  includeStoryContext
                    ? 'sepia:border-[#C89B54]/55 dark:border-[#3B82F6]/55 sepia:bg-[#C89B54]/14 dark:bg-[#3B82F6]/18 text-[#8C5E1A] dark:text-[#60A5FA]'
                    : 'sepia:border-[#D9CAAF] dark:border-[#242A38] oled:border-[#2A2A2A] text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/5'
                }`}
                title="Bật để gửi kèm 00a. (ăn Cache) + tóm tắt chặng & chỉ mục 1 dòng nhân vật"
              >
                <BookOpen className="w-3.5 h-3.5 shrink-0" />
                <span>Kèm hồ sơ truyện</span>
                <span
                  className={`w-6 h-3.5 rounded-full relative transition-colors shrink-0 ${
                    includeStoryContext ? 'sepia:bg-[#C89B54] dark:bg-[#3B82F6]' : 'bg-black/20 dark:bg-white/20'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 w-2.5 h-2.5 rounded-full bg-white transition-transform ${
                      includeStoryContext ? 'left-3' : 'left-0.5'
                    }`}
                  />
                </span>
              </button>
              <button
                type="button"
                onClick={handleClearFreeChat}
                disabled={freeChatMessages.length === 0 && !isFreeChatStreaming}
                className="inline-flex items-center gap-1 min-h-[40px] px-3 rounded-full border sepia:border-[#D9CAAF] dark:border-[#242A38] oled:border-[#2A2A2A] text-[11px] font-medium text-[#6F5F4B] dark:text-[#A1A1AA] hover:text-red-600 dark:hover:text-red-400 hover:border-red-500/40 whitespace-nowrap cursor-pointer disabled:opacity-35 nf-tap"
                title="Xóa đoạn chat để bắt đầu cuộc trò chuyện mới"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span>Xóa đoạn chat</span>
              </button>
            </div>
          )}
        </div>
      </header>

      {/* 2. Vùng Chat cuộn dọc (wrapped so ↓ Mới nhất floats inside chat area above composer) */}
      <div className="relative flex-1 min-h-0 overflow-hidden flex flex-col">
        <div
          ref={chatScrollRef}
          onScroll={handleChatScroll}
          className="flex-1 overflow-y-auto px-3 sm:px-4 py-4"
        >
          <div className="max-w-3xl mx-auto space-y-4">
            {studioMode === 'free_chat' ? (
              <FreeChatThread
                projectId={project.id}
                chapterNum={chapter.chapter_num}
                messages={freeChatMessages}
                freeChatModel={freeChatModel}
                includeStoryContext={includeStoryContext}
                expandedThinking={expandedFreeThinking}
                isStreaming={isFreeChatStreaming}
                onToggleThinking={(msgId) =>
                  setExpandedFreeThinking((prev) => ({ ...prev, [msgId]: !prev[msgId] }))
                }
                onRetryMessage={handleRetryFreeChat}
                onPushToChapterPremise={onPushToChapterPremise}
              />
            ) : (
              <PipelineStepThread
                chapter={chapter}
                codexEntries={codexEntries}
                activeRun={activeRun}
                chatSteps={chatSteps}
                logsByStep={logsByStep}
                isRunning={isRunning}
                streamingState={streamingState}
                selectedStep={selectedStep}
                selectedMeta={selectedMeta}
                onRegisterBubbleRef={(stepKey, el) => {
                  bubbleRefs.current[stepKey] = el;
                }}
                onRunOrResume={() => onRunOrResume()}
                onRunSingleStep={(stepKey) => onRunSingleStep(stepKey)}
                onCommitProseToCanvas={onCommitProseToCanvas}
                onUndoHardPatch={onUndoHardPatch}
                onRespondSoftFix={onRespondSoftFix}
                onAcceptAllSoftFixes={onAcceptAllSoftFixes}
                onCommitLockinDelta={onCommitLockinDelta}
                onOpenQuickBan={
                  onQuickAddBannedPhrase
                    ? (initialPhrase) => setQuickBanState({ open: true, initialPhrase })
                    : undefined
                }
              />
            )}
          </div>
        </div>

        {!autoScrollLocked && hasScrollableOverflow && (
          <button
            type="button"
            onClick={handleScrollToLatest}
            aria-label="Cuộn xuống tin nhắn mới nhất"
            className="absolute bottom-3 right-3 z-20 min-h-[40px] px-3 rounded-full border sepia:border-[#D5C5A3] sepia:bg-[#FAF5E8]/96 sepia:text-[#8C5E1A] dark:border-[#353535] dark:bg-[#212121]/96 dark:text-[#F3F3F3] oled:border-[#2F2F2F] oled:bg-[#171717]/96 oled:text-[#F0EEE9] shadow-lg inline-flex items-center gap-1.5 text-xs font-semibold nf-tap cursor-pointer animate-nf-fade-in"
          >
            <ArrowDown className="w-3.5 h-3.5 shrink-0" />
            <span>Mới nhất</span>
          </button>
        )}
      </div>

      {/* 3. Thanh nhập dưới đáy & Dán kết quả ngoài */}
      <AgentComposer
        studioMode={studioMode}
        chapterId={chapter.id}
        isRunning={isRunning}
        selectedStep={selectedStep}
        selectedMeta={selectedMeta}
        activeMode={activeMode}
        sceneCount={sceneCount}
        selectedSceneNo={selectedSceneNo}
        sceneDrafts={activeRun?.checkpoint_data.scene_drafts}
        loadedCardCount={loadedCardCount}
        copiedPrompt={copiedPrompt}
        freeChatModel={freeChatModel}
        includeStoryContext={includeStoryContext}
        freeChatInput={freeChatInput}
        isFreeChatStreaming={isFreeChatStreaming}
        onFreeChatInputChange={setFreeChatInput}
        onSendFreeChat={handleSendFreeChat}
        onSelectSceneNo={setSelectedSceneNo}
        onRunOrResume={() => onRunOrResume()}
        onRunSingleStep={onRunSingleStep}
        onPauseRun={onPauseRun}
        onResetRun={onResetRun}
        onOpenPromptModal={(openEntities) => setPromptModalState({ open: true, openEntities })}
        onCopyPrompt={handleCopyPrompt}
        onDownloadPrompt={handleDownloadPrompt}
        onPasteExternalOutput={onPasteExternalOutput}
        onLockAutoScroll={() => setAutoScrollLocked(true)}
        userNote={pipelineNote}
        onUserNoteChange={onChangePipelineNote}
        hasBottomNav={hasBottomNav}
      />

      <PromptInspectorModal
        open={promptModalState.open}
        initialShowLoadedEntities={promptModalState.openEntities}
        onClose={() => setPromptModalState((prev) => ({ ...prev, open: false }))}
        selectedStep={selectedStep}
        selectedMeta={selectedMeta}
        compiledPreview={compiledPreview}
        settings={settings}
        codexEntries={codexEntries}
        pinnedCodexCodes={activeRun?.checkpoint_data.pinned_codex_codes ?? []}
        excludedCodexCodes={activeRun?.checkpoint_data.excluded_codex_codes ?? []}
        copiedPrompt={copiedPrompt}
        onCopyPrompt={handleCopyPrompt}
        onDownloadPrompt={handleDownloadPrompt}
        onToggleFogOfWar={onToggleFogOfWar}
        onUpdatePinnedCodex={onUpdatePinnedCodex}
      />

      {onQuickAddBannedPhrase && (
        <QuickBanModal
          isOpen={quickBanState.open}
          initialPhrase={quickBanState.initialPhrase}
          onClose={() => setQuickBanState({ open: false, initialPhrase: '' })}
          onSave={onQuickAddBannedPhrase}
        />
      )}

      {/* 7-Step Picker Bottom Sheet (Portal, zero backdrop-blur) */}
      {showStepSheet &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Chọn bước quy trình 7 bước"
            className="fixed inset-0 z-[65] flex items-end sm:items-center justify-center bg-black/60 sm:p-4"
            onClick={() => setShowStepSheet(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md max-h-[82dvh] flex flex-col rounded-t-3xl sm:rounded-3xl border-t sm:border sepia:border-[#D5C5A3] sepia:bg-[#F4ECD8] dark:border-[#353535] dark:bg-[#1A1A1A] oled:border-[#2F2F2F] oled:bg-[#111111] shadow-2xl overflow-hidden pb-safe animate-nf-sheet-up"
            >
              <div className="pt-2.5 pb-1 flex justify-center sm:hidden shrink-0">
                <span className="w-9 h-1 rounded-full sepia:bg-[#CBBBA0] dark:bg-[#3A3A3A] oled:bg-[#2F2F2F]" />
              </div>
              <div className="px-4 py-2.5 border-b sepia:border-[#E2D6BC] dark:border-[#2A2A2A] oled:border-[#242424] flex items-center justify-between gap-2 shrink-0">
                <div className="min-w-0">
                  <h2 className="font-display text-sm font-semibold text-[#231B12] dark:text-[#F3F3F3] oled:text-[#F0EEE9] truncate">
                    Quy trình 7 bước · Ch.{chapter.chapter_num}
                  </h2>
                  <p className="text-[11px] text-[#6F5F4B] dark:text-[#A1A1AA] truncate">
                    Chạm một bước để chuyển nhanh tới thẻ tương ứng
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowStepSheet(false)}
                  aria-label="Đóng bảng chọn bước"
                  className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/10 nf-tap cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
                {PIPELINE_STEPS_META.map((step) => {
                  const st = statuses?.[step.key] ?? 'pending';
                  const isSelected = selectedStep === step.key;
                  const isLive =
                    streamingState?.stepKey === step.key ||
                    (isRunning && activeRun?.current_step === step.key);
                  const log = logsByStep.get(step.key);
                  const statusLabel = isLive
                    ? 'Đang chạy'
                    : st === 'completed'
                      ? 'Xong'
                      : st === 'failed'
                        ? 'Lỗi'
                        : 'Chờ';
                  const statusClass = isLive
                    ? 'sepia:text-[#8C5E1A] dark:text-[#60A5FA]'
                    : st === 'completed'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : st === 'failed'
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-[#6F5F4B] dark:text-[#A1A1AA]';
                  const badgeClass = isLive
                    ? 'sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#2563EB] dark:text-white animate-pulse'
                    : st === 'completed'
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                      : st === 'failed'
                        ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                        : isSelected
                          ? 'sepia:bg-[#C89B54]/20 sepia:text-[#8C5E1A] dark:bg-[#3B82F6]/20 dark:text-[#60A5FA]'
                          : 'sepia:bg-[#EAE0C8] sepia:text-[#6F5F4B] dark:bg-[#262626] dark:text-[#A1A1AA] oled:bg-[#212121]';

                  return (
                    <button
                      key={step.key}
                      type="button"
                      onClick={() => {
                        handleJumpToStep(step.key);
                        setShowStepSheet(false);
                      }}
                      className={`w-full min-h-[52px] px-3 py-2 rounded-2xl border flex items-center gap-3 text-left nf-tap cursor-pointer transition-colors ${
                        isSelected
                          ? 'sepia:border-[#C89B54]/70 sepia:bg-[#FAF5E8] dark:border-[#3B82F6]/60 dark:bg-[#212121] oled:border-[#3B82F6]/60 oled:bg-[#171717]'
                          : 'sepia:border-[#E2D6BC]/80 sepia:bg-[#FAF5E8]/60 dark:border-[#2A2A2A] dark:bg-[#171717] oled:border-[#242424] oled:bg-[#141414] hover:sepia:bg-[#FAF5E8] hover:dark:bg-[#212121]'
                      }`}
                    >
                      <span
                        className={`min-w-[34px] h-7 px-1.5 rounded-lg font-mono text-[11px] font-semibold inline-flex items-center justify-center shrink-0 ${badgeClass}`}
                      >
                        B{step.index}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-[#231B12] dark:text-[#F3F3F3] oled:text-[#F0EEE9] truncate">
                          {step.shortLabel}
                        </div>
                        <div className="text-[11px] text-[#6F5F4B] dark:text-[#A1A1AA] line-clamp-1 mt-0.5">
                          {step.description}
                        </div>
                      </div>
                      <div className="text-right shrink-0 space-y-0.5">
                        <div className={`text-[11px] font-semibold whitespace-nowrap ${statusClass}`}>
                          {statusLabel}
                        </div>
                        {log && (
                          <div className="text-[10px] font-mono tabular-nums text-[#6F5F4B] dark:text-[#A1A1AA] whitespace-nowrap">
                            {(log.duration_ms / 1000).toFixed(1)}s · {formatVnd(log.est_cost_usd)}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
};
