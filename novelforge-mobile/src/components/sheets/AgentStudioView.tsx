import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUp,
  Ban,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCopy,
  ClipboardPaste,
  Download,
  Eye,
  Flag,
  Layers,
  Loader2,
  Lock,
  MessageSquare,
  PenLine,
  Pin,
  Plus,
  RotateCcw,
  Settings,
  Sparkles,
  Square,
  StepForward,
  Trash2,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import { formatVnd } from '../../engines/aiClient';
import { compileThreeLayerContext, splitArcStaticAndProgress } from '../../engines/contextCompiler';
import { summarizeRunTelemetry } from '../../engines/pipelineEngine';
import { PIPELINE_STEPS_META } from '../../storage/pipelineMeta';
import { useFreeChat } from '../../hooks/useFreeChat';
import { QuickBanModal, type QuickBanEntry } from '../ui/QuickBanModal';
import { LockinDeltaReviewPanel } from '../ui/LockinDeltaReviewPanel';
import { AgentSettingsSheet } from './AgentSettingsSheet';
import { PromptInspectorModal } from './PromptInspectorModal';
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
  isRunning: boolean;
  streamingState: StreamingStepState | null;
  onChangeMode: (mode: PipelineRunMode) => void;
  onToggleFogOfWar: () => void;
  onToggleCheckpoint1: () => void;
  onToggleFastOutline?: () => void;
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
  onOpenSidebar: () => void;
  onSwitchToWrite: () => void;
}

const SOFT_STATUS_LABELS: Record<InteractiveSoftFixCard['status'], string> = {
  pending: 'Chờ duyệt',
  accepted: 'Đã chấp nhận',
  rejected: 'Đã bỏ qua',
};

const parseClusterDisplay = (
  rawLabel: string,
  fallbackIndex = 0,
): { headerTitle: string; line1: string; line2: string } => {
  const cleaned = rawLabel.replace(/\s+/g, ' ').trim();
  if (!cleaned) {
    const fallback = `Cụm ${fallbackIndex + 1}`;
    return { headerTitle: fallback, line1: fallback, line2: '' };
  }

  // Extract chapter range like "Ch.142–143", "Ch.142-143", or "Ch.142"
  const rangeMatch = cleaned.match(/Ch\.?\s*\d+(?:\s*[–\-]\s*(?:Ch\.?\s*)?\d+)?/i);
  const rangeText = rangeMatch ? rangeMatch[0].replace(/\s+/g, '') : '';

  // Extract cluster code like "Cụm 7" or "C7"
  const clusterMatch = cleaned.match(/Cụm\s*\d+/i);
  const clusterCode = clusterMatch ? clusterMatch[0].replace(/\s+/g, ' ') : '';

  // Strip leading bracket metadata like "[2 ch. · Ch.142–143]" and cluster prefix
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

  return {
    headerTitle,
    line1,
    line2: desc && desc !== baseName ? desc : '',
  };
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
  isRunning,
  streamingState,
  onChangeMode,
  onToggleFogOfWar,
  onToggleCheckpoint1,
  onToggleFastOutline,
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
  onOpenSidebar,
  onSwitchToWrite,
}) => {
  const [studioMode, setStudioMode] = useState<StudioMode>('pipeline');
  const [copiedFreeChatMsgId, setCopiedFreeChatMsgId] = useState<string | null>(null);
  const [quickBanState, setQuickBanState] = useState<{ open: boolean; initialPhrase: string }>({
    open: false,
    initialPhrase: '',
  });

  const [selectedStep, setSelectedStep] = useState<PipelineStepKey>(
    activeRun?.current_step ?? 'step1_outline',
  );
  const [selectedSceneNo, setSelectedSceneNo] = useState<number>(
    activeRun?.checkpoint_data.active_scene_no ?? 1,
  );
  const [userNote, setUserNote] = useState('');
  const [showClusterMenu, setShowClusterMenu] = useState(false);
  const [showSettingsDrawer, setShowSettingsDrawer] = useState(false);
  const [showPlusMenu, setShowPlusMenu] = useState(false);
  const [promptModalState, setPromptModalState] = useState<{
    open: boolean;
    openEntities: boolean;
  }>({ open: false, openEntities: false });
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteDraft, setPasteDraft] = useState('');
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [committingDelta, setCommittingDelta] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [expandedThinking, setExpandedThinking] = useState<Partial<Record<PipelineStepKey, boolean>>>({});
  const [autoScrollLocked, setAutoScrollLocked] = useState(true);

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
    handleStopFreeChat,
    handleClearFreeChat,
    handleSendFreeChat,
  } = useFreeChat({
    project,
    chapter,
    activeArc,
    ruleDocs,
    codexEntries,
    settings,
    onStreamTick: () => {
      if (chatScrollRef.current && autoScrollLocked) {
        chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
      }
    },
  });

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
    return {
      activeClusterId: split.selectedClusterId,
      availableClusters: split.availableClusters,
    };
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

  const chatSteps = useMemo(() => {
    return PIPELINE_STEPS_META.filter((step) => {
      const st = statuses?.[step.key] ?? 'pending';
      const isStreamingThis = streamingState?.stepKey === step.key;
      const isActiveNow = isRunning && activeRun?.current_step === step.key;
      const hasOutput = Boolean(activeRun?.checkpoint_data.step_outputs?.[step.key]);
      const hasThinking = Boolean(activeRun?.checkpoint_data.step_thinking?.[step.key]);
      return (
        st !== 'pending' ||
        isStreamingThis ||
        isActiveNow ||
        hasOutput ||
        hasThinking ||
        logsByStep.has(step.key) ||
        Boolean(errors[step.key])
      );
    });
  }, [statuses, streamingState?.stepKey, isRunning, activeRun, logsByStep, errors]);

  // Auto-scroll smoothly when streaming or adding a new bubble, unless user scrolled up
  useEffect(() => {
    if (!autoScrollLocked) return;
    const el = chatScrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [
    chatSteps.length,
    streamingState?.text,
    streamingState?.thinking,
    isRunning,
    activeRun?.checkpoint_data.awaiting_checkpoint,
    autoScrollLocked,
  ]);

  const handleChatScroll = () => {
    const el = chatScrollRef.current;
    if (!el) return;
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setAutoScrollLocked(distFromBottom < 80);
  };

  const handleJumpToStep = (stepKey: PipelineStepKey) => {
    setSelectedStep(stepKey);
    const target = bubbleRefs.current[stepKey];
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(compiledPreview.fullPromptText);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 1800);
    } catch {
      // Clipboard blocked fallback
    }
  };

  const handleDownloadPrompt = () => {
    const blob = new Blob([compiledPreview.fullPromptText], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `lenh-ai-ch${chapter.chapter_num}-${selectedStep}.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleApplyExternalPaste = async () => {
    if (!pasteDraft.trim()) return;
    await onPasteExternalOutput(selectedStep, pasteDraft);
    setPasteDraft('');
    setShowPasteBox(false);
    setShowPlusMenu(false);
  };

  const handleSendOrRun = async () => {
    if (isRunning) {
      onPauseRun();
      return;
    }
    const note = userNote.trim() || undefined;
    setUserNote('');
    setAutoScrollLocked(true);
    if (note) {
      await onRunSingleStep(
        selectedStep,
        selectedStep === 'step3_draft' && activeMode === 'scene_by_scene'
          ? selectedSceneNo
          : undefined,
        note,
      );
    } else {
      await onRunOrResume();
    }
  };

  const selectedMeta = PIPELINE_STEPS_META.find((m) => m.key === selectedStep);
  const fow = compiledPreview.fogOfWarReport;
  const hardPatches = activeRun?.checkpoint_data.applied_hard_patches ?? [];
  const softCards = activeRun?.checkpoint_data.soft_fix_cards ?? [];
  const pendingSoftCount = softCards.filter((c) => c.status === 'pending').length;
  const lockinDelta = activeRun?.checkpoint_data.lockin_delta ?? null;

  const isThinkingOpen = (stepKey: PipelineStepKey, isStreamingThinking: boolean): boolean => {
    const manual = expandedThinking[stepKey];
    if (manual !== undefined) return manual;
    return isStreamingThinking;
  };

  const toggleThinkingBlock = (stepKey: PipelineStepKey, currentlyOpen: boolean) => {
    setExpandedThinking((prev) => ({ ...prev, [stepKey]: !currentlyOpen }));
  };

  const getNextStepFor = (stepKey: PipelineStepKey): PipelineStepKey | null => {
    const idx = PIPELINE_STEPS_META.findIndex((s) => s.key === stepKey);
    if (idx < 0 || idx >= PIPELINE_STEPS_META.length - 1) return null;
    return PIPELINE_STEPS_META[idx + 1].key;
  };

  const handleCopyFreeChatMessage = async (msgId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedFreeChatMsgId(msgId);
      window.setTimeout(() => {
        setCopiedFreeChatMsgId((curr) => (curr === msgId ? null : curr));
      }, 1600);
    } catch {
      // Ignore clipboard write errors in restricted contexts
    }
  };

  return (
    <div className="fixed inset-0 z-20 flex flex-col nf-canvas-bg overflow-hidden">
      {/* 1. Header 2 tầng gọn: Tầng 1 (= | Cụm nhịp ▾ | 7 bước/Chat | Viết | ⚙️) */}
      <header className="relative shrink-0 pt-safe border-b sepia:bg-[#F4ECD8]/95 sepia:border-[#E2D6BC]/90 dark:bg-[#141414]/95 dark:border-[#242424] oled:bg-black/95 oled:border-[#212121] backdrop-blur-xl z-30">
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
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setShowClusterMenu(false)}
                />
                <div className="absolute top-11 left-0 z-50 w-[min(calc(100vw-24px),360px)] max-h-72 overflow-y-auto rounded-2xl border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8]/98 dark:border-[#2A3140] dark:bg-[#212121]/98 oled:border-[#2E2E2E] oled:bg-[#141414]/98 backdrop-blur-xl shadow-2xl p-1.5 space-y-1 animate-nf-fade-in">
                  {arcClusterMeta.availableClusters.length > 0 ? (
                    arcClusterMeta.availableClusters.map((c, idx) => {
                      const isActive =
                        (activeRun?.checkpoint_data.selected_cluster_id ||
                          arcClusterMeta.activeClusterId) === c.id;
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
                          {parsed.line2 && (
                            <div className="text-[11px] opacity-70 truncate">
                              {parsed.line2}
                            </div>
                          )}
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
            {/* Compact Mode Switcher: 7 bước | Chat */}
            <div className="inline-flex items-center p-0.5 rounded-xl border sepia:border-[#DDD0B3]/90 sepia:bg-[#EBE0C7]/85 dark:border-[#2F2F2F] dark:bg-[#212121] oled:border-[#2A2A2A] oled:bg-[#0A0C10] shrink-0">
              <button
                type="button"
                onClick={() => setStudioMode('pipeline')}
                className={`px-2.5 py-1 rounded-[9px] text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors nf-tap ${
                  studioMode === 'pipeline'
                    ? 'sepia:bg-[#FAF5E8] sepia:text-[#8C5E1A] dark:bg-[#2E2E2E] dark:text-[#60A5FA] oled:bg-[#181B24] font-semibold shadow-xs'
                    : 'text-[#6F5F4B] dark:text-[#A1A1AA]'
                }`}
              >
                7 bước
              </button>
              <button
                type="button"
                onClick={() => setStudioMode('free_chat')}
                className={`px-2.5 py-1 rounded-[9px] text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors nf-tap ${
                  studioMode === 'free_chat'
                    ? 'sepia:bg-[#FAF5E8] sepia:text-[#8C5E1A] dark:bg-[#2E2E2E] dark:text-[#60A5FA] oled:bg-[#181B24] font-semibold shadow-xs'
                    : 'text-[#6F5F4B] dark:text-[#A1A1AA]'
                }`}
              >
                Chat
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
          telemetry={telemetry}
          strippedSecretsCount={fow.strippedSecrets.length}
          cacheGroup={compiledPreview.cacheGroup}
          prefixHash={compiledPreview.prefixHash}
          onChangeMode={onChangeMode}
          onToggleCheckpoint1={onToggleCheckpoint1}
          onToggleFastOutline={onToggleFastOutline}
          onToggleFogOfWar={onToggleFogOfWar}
          onUpdateSettings={onUpdateSettings}
          onOpenSettings={onOpenSettings}
        />

        {/* Tầng 2 (h-10): thay đổi linh hoạt theo studioMode */}
        <div className="border-t sepia:border-[#E2D6BC]/80 dark:border-[#242424] oled:border-[#212121]">
          {studioMode === 'pipeline' ? (
            <div className="max-w-3xl mx-auto px-3 sm:px-4 h-10 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {PIPELINE_STEPS_META.map((step) => {
                const st = statuses?.[step.key] ?? 'pending';
                const isSelected = selectedStep === step.key;
                const isLive =
                  streamingState?.stepKey === step.key ||
                  (isRunning && activeRun?.current_step === step.key);
                return (
                  <button
                    key={step.key}
                    type="button"
                    onClick={() => handleJumpToStep(step.key)}
                    className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors nf-tap cursor-pointer border ${
                      isSelected
                        ? 'sepia:border-[#C89B54]/60 dark:border-[#3B82F6]/60 sepia:bg-[#C89B54]/16 dark:bg-[#3B82F6]/20 text-[#8C5E1A] dark:text-[#60A5FA] font-semibold'
                        : st === 'completed'
                          ? 'border-emerald-500/25 bg-emerald-500/8 text-emerald-700 dark:text-emerald-400'
                          : st === 'failed'
                            ? 'border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400'
                            : 'border-transparent text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/5'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        isLive
                          ? 'sepia:bg-[#C89B54] dark:bg-[#3B82F6] animate-pulse'
                          : st === 'completed'
                            ? 'bg-emerald-500'
                            : st === 'failed'
                              ? 'bg-red-500'
                              : isSelected
                                ? 'sepia:bg-[#C89B54] dark:bg-[#3B82F6]'
                                : 'bg-current opacity-30'
                      }`}
                    />
                    <span className="font-mono text-[10.5px]">B{step.index}</span>
                    <span className="hidden sm:inline">{step.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="max-w-3xl mx-auto px-3 sm:px-4 h-10 flex items-center justify-between gap-2">
              <button
                type="button"
                role="switch"
                aria-checked={includeStoryContext}
                onClick={() => setIncludeStoryContext((v) => !v)}
                className={`inline-flex items-center gap-2 h-7 px-2.5 rounded-full border text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors nf-tap ${
                  includeStoryContext
                    ? 'sepia:border-[#C89B54]/55 dark:border-[#3B82F6]/55 sepia:bg-[#C89B54]/14 dark:bg-[#3B82F6]/18 text-[#8C5E1A] dark:text-[#60A5FA]'
                    : 'sepia:border-[#D9CAAF] dark:border-[#242A38] oled:border-[#2A2A2A] text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/5'
                }`}
                title="Bật để gửi kèm 00a. (ăn Cache) + tóm tắt chặng & chỉ mục 1 dòng nhân vật"
              >
                <BookOpen className="w-3 h-3 shrink-0" />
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
                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full border sepia:border-[#D9CAAF] dark:border-[#242A38] oled:border-[#2A2A2A] text-[11px] font-medium text-[#6F5F4B] dark:text-[#A1A1AA] hover:text-red-600 dark:hover:text-red-400 hover:border-red-500/40 whitespace-nowrap cursor-pointer disabled:opacity-35 nf-tap"
                title="Xóa đoạn chat để bắt đầu cuộc trò chuyện mới"
              >
                <Trash2 className="w-3 h-3 shrink-0" />
                <span>Xóa đoạn chat</span>
              </button>
            </div>
          )}
        </div>
      </header>

      {/* 3. Vùng Chat cuộn dọc chiếm phần lớn màn hình */}
      <div
        ref={chatScrollRef}
        onScroll={handleChatScroll}
        className="flex-1 overflow-y-auto px-3 sm:px-4 py-4"
      >
        <div className="max-w-3xl mx-auto space-y-4">
          {studioMode === 'free_chat' ? (
            freeChatMessages.length === 0 ? (
              <div className="min-h-[52vh] flex items-center justify-center py-10">
                <div className="w-full max-w-sm px-4 text-center space-y-4">
                  <div className="w-12 h-12 mx-auto rounded-full sepia:bg-[#C89B54]/12 dark:bg-[#242424] flex items-center justify-center sepia:text-[#8C5E1A] dark:text-white">
                    <MessageSquare className="w-5 h-5" />
                  </div>
                  <div className="space-y-2">
                    <h2 className="font-display text-xl font-semibold tracking-tight text-[#231B12] dark:text-[#F5F5F5]">
                      Chat tự do
                    </h2>
                    <p className="text-xs text-[#7D6C56] dark:text-[#A1A1AA] leading-relaxed">
                      Hỏi đáp nhanh, bàn ý tưởng hoặc chỉnh câu văn độc lập với{' '}
                      <span className="font-mono text-[#8C5E1A] dark:text-[#60A5FA]">
                        {freeChatModel}
                      </span>
                      .
                    </p>
                    <p className="text-[11px] text-[#8E7D67] dark:text-[#8E8E8E]">
                      {includeStoryContext
                        ? 'Đang kèm 00a. (ăn Cache), tóm tắt chặng & chỉ mục nhân vật.'
                        : 'Đang tắt kèm hồ sơ truyện để tiết kiệm tối đa token.'}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              freeChatMessages.map((msg) => {
                const isUser = msg.role === 'user';
                const thinkingOpen = Boolean(expandedFreeThinking[msg.id]);
                return (
                  <div
                    key={msg.id}
                    className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[92%] sm:max-w-[85%] rounded-2xl px-4 py-3 text-[14px] leading-[1.7] space-y-2.5 ${
                        isUser
                          ? 'sepia:bg-[#C89B54]/18 dark:bg-[#3B82F6]/22 border border-[#C89B54]/30 text-[#231B12] dark:text-[#F5F5F5]'
                          : 'sepia:bg-[#FAF5E8]/90 sepia:border sepia:border-[#E2D6BC]/80 dark:bg-[#131720] dark:border dark:border-[#2A2A2A] oled:bg-[#141414] oled:border oled:border-[#1A1E28] text-[#231B12] dark:text-[#F3F3F3]'
                      }`}
                    >
                      {!isUser && (msg.model || msg.isStreaming || msg.text.trim().length > 0) && (
                        <div className="flex items-center justify-between gap-2 text-[10.5px] text-[#7D6C57] dark:text-[#858E9E]">
                          <span className="font-mono truncate">{msg.model || 'assistant'}</span>
                          {msg.isStreaming ? (
                            <span className="inline-flex items-center gap-1 text-[#9A6B26] dark:text-[#60A5FA] shrink-0">
                              <Loader2 className="w-3 h-3 animate-spin" />
                              Đang trả lời...
                            </span>
                          ) : msg.text.trim().length > 0 ? (
                            <button
                              type="button"
                              onClick={() => handleCopyFreeChatMessage(msg.id, msg.text)}
                              aria-label="Chép nội dung trả lời"
                              className="inline-flex items-center gap-1 min-h-[28px] px-2 rounded-lg text-[10.5px] font-medium whitespace-nowrap shrink-0 cursor-pointer nf-tap transition-colors sepia:text-[#6F5F4B] sepia:hover:bg-[#E7DAC0]/80 dark:text-[#A1A1AA] dark:hover:bg-[#1E2433] oled:text-[#A1A1AA] oled:hover:bg-[#1A1A1A]"
                            >
                              {copiedFreeChatMsgId === msg.id ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                  <span className="text-emerald-700 dark:text-emerald-400">Đã chép</span>
                                </>
                              ) : (
                                <>
                                  <ClipboardCopy className="w-3 h-3" />
                                  <span>Chép</span>
                                </>
                              )}
                            </button>
                          ) : null}
                        </div>
                      )}

                      {!isUser && msg.thinking && msg.thinking.trim().length > 0 && (
                        <div className="rounded-xl border sepia:border-[#E5D9BF]/80 sepia:bg-[#F4ECD8]/60 dark:border-[#202634] dark:bg-[#0D1017]/80 oled:border-[#1A1E28] oled:bg-black/80 overflow-hidden">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedFreeThinking((prev) => ({
                                ...prev,
                                [msg.id]: !prev[msg.id],
                              }))
                            }
                            className="w-full px-3 py-2 flex items-center justify-between gap-2 text-[11px] font-medium text-[#6F5F4B] dark:text-[#A1A1AA] cursor-pointer"
                          >
                            <span className="inline-flex items-center gap-1.5">
                              {thinkingOpen ? (
                                <ChevronDown className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5" />
                              )}
                              <span>Suy nghĩ của AI</span>
                            </span>
                            <span className="font-mono text-[10px] opacity-75">
                              {msg.thinking.length} ký tự
                            </span>
                          </button>
                          {thinkingOpen && (
                            <div className="px-3 pb-2.5 pt-1.5 text-[11.5px] leading-relaxed whitespace-pre-wrap break-words font-mono text-[#5D4E3B] dark:text-[#A1A1AA] border-t sepia:border-[#E5D9BF]/60 dark:border-[#1D2230]">
                              {msg.thinking}
                            </div>
                          )}
                        </div>
                      )}

                      {msg.error ? (
                        <div className="text-xs text-red-600 dark:text-red-400 flex items-start gap-1.5">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{msg.error}</span>
                        </div>
                      ) : (
                        <div className="whitespace-pre-wrap break-words text-[14px] leading-[1.7]">
                          {msg.text}
                          {msg.isStreaming && (
                            <span className="inline-block w-1.5 h-4 ml-0.5 align-middle sepia:bg-[#C89B54] dark:bg-[#3B82F6] animate-pulse rounded-[1px]" />
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )
          ) : chatSteps.length === 0 ? (
            <div className="min-h-[52vh] flex items-center justify-center py-10">
              <div className="w-full max-w-sm px-4 text-center space-y-5">
                <div className="w-12 h-12 mx-auto rounded-full sepia:bg-[#C89B54]/12 dark:bg-[#242424] flex items-center justify-center sepia:text-[#8C5E1A] dark:text-white">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div className="space-y-2">
                  <h2 className="font-display text-xl font-semibold tracking-tight text-[#231B12] dark:text-[#F5F5F5]">
                    Trợ lý AI · Chương {chapter.chapter_num}
                  </h2>
                  <p className="text-xs text-[#7D6C56] dark:text-[#A1A1AA] leading-relaxed">
                    {chapter.title} · Chọn bước trên thanh B1–B7 hoặc bấm Chạy để AI lập dàn ý, suy luận và viết trực tiếp.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => void onRunOrResume()}
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl sepia:bg-[#C89B54] sepia:text-[#0E1014] dark:bg-[#3B82F6] dark:text-white text-xs font-semibold sepia:hover:bg-[#d5a962] dark:hover:bg-[#2563EB] nf-tap cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 shrink-0" />
                    <span>Chạy quy trình 7 bước</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void onRunSingleStep(selectedStep)}
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl border sepia:border-[#D9CAAF] dark:border-[#303030] oled:border-[#2E2E2E] text-[#8C5E1A] dark:text-[#60A5FA] text-xs font-semibold sepia:hover:bg-[#C89B54]/10 dark:hover:bg-[#3B82F6]/15 nf-tap cursor-pointer"
                  >
                    <StepForward className="w-4 h-4 shrink-0" />
                    <span>Chỉ chạy {selectedMeta?.shortLabel ?? 'bước này'}</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            chatSteps.map((step) => {
              const st = statuses?.[step.key] ?? 'pending';
              const log = logsByStep.get(step.key);
              const err = errors[step.key];
              const isStreamingThis = streamingState?.stepKey === step.key;
              const isActiveNow = isStreamingThis || (isRunning && activeRun?.current_step === step.key);
              const thinkingText = isStreamingThis
                ? streamingState.thinking
                : activeRun?.checkpoint_data.step_thinking?.[step.key] ?? '';
              const outputText = isStreamingThis
                ? streamingState.text
                : activeRun?.checkpoint_data.step_outputs?.[step.key] ?? '';
              const isStreamingThinking = isStreamingThis && streamingState.phase === 'thinking';
              const thinkingOpen = isThinkingOpen(step.key, isStreamingThinking);
              const nextStepKey = getNextStepFor(step.key);
              const isCheckpoint1Here =
                activeRun?.checkpoint_data.awaiting_checkpoint === 'checkpoint1_outline' &&
                (step.key === 'step1_outline' || step.key === 'step2_outline_audit');
              const isStep6 = step.key === 'step6_patch';
              const isStep7 = step.key === 'step7_lockin';

              return (
                <div
                  key={step.key}
                  ref={(el) => {
                    bubbleRefs.current[step.key] = el;
                  }}
                  className="space-y-2 scroll-mt-4"
                >
                  {/* Bong bóng tin nhắn Assistant */}
                  <div
                    className={`rounded-2xl border p-4 space-y-3 transition-colors ${
                      st === 'failed' || err
                        ? 'border-red-500/35 bg-red-500/5'
                        : isActiveNow
                          ? 'sepia:border-[#C89B54]/50 dark:border-[#3B82F6]/50 sepia:bg-[#FAF5E8]/95 dark:bg-[#131722] oled:bg-[#141414]'
                          : 'sepia:border-[#E2D6BC]/80 sepia:bg-[#FAF5E8]/90 dark:border-[#2A2A2A] dark:bg-[#1A1A1A] oled:border-[#242424] oled:bg-[#121212]'
                    }`}
                  >
                    {/* Header nhỏ của bong bóng */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-6 h-6 rounded-lg text-[10.5px] font-mono font-bold flex items-center justify-center shrink-0 ${
                            isActiveNow
                              ? 'sepia:bg-[#C89B54] sepia:text-[#0E1014] dark:bg-[#3B82F6] dark:text-white'
                              : st === 'failed' || err
                                ? 'bg-red-500/18 text-red-600 dark:text-red-300'
                                : 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          B{step.index}
                        </span>
                        <span className="font-display text-sm font-semibold text-[#231B12] dark:text-[#F5F5F5] truncate">
                          {step.shortLabel}
                        </span>
                        {isActiveNow && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-[#9A6B26] dark:text-[#60A5FA] font-medium">
                            <Loader2 className="w-3 h-3 animate-spin" />
                            {isStreamingThinking ? 'Đang suy nghĩ...' : 'Đang viết...'}
                          </span>
                        )}
                      </div>

                      {log && !isActiveNow && (
                        <div className="flex items-center gap-1.5 text-[10.5px] font-mono text-[#6F5F4B] dark:text-[#A1A1AA] tabular-nums">
                          <span>{(log.duration_ms / 1000).toFixed(1)}s</span>
                          <span>·</span>
                          <span>{formatVnd(log.est_cost_usd)}</span>
                        </div>
                      )}
                    </div>

                    {/* Khối gập Suy nghĩ của AI (nền chìm 1 tông, viền hairline) */}
                    {thinkingText && (
                      <div className="rounded-xl border sepia:border-[#E5D9BF]/75 sepia:bg-[#F3E9D2]/55 dark:border-[#1E2432] dark:bg-[#0D1017]/80 oled:border-[#181B24] oled:bg-black/80 overflow-hidden">
                        <button
                          type="button"
                          onClick={() => toggleThinkingBlock(step.key, thinkingOpen)}
                          className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left text-[11.5px] font-medium text-[#6F5F4B] dark:text-[#9CA3B2] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-1.5 min-w-0">
                            {isStreamingThinking ? (
                              <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin sepia:text-[#C89B54] dark:text-[#60A5FA]" />
                            ) : (
                              <Sparkles className="w-3.5 h-3.5 shrink-0 sepia:text-[#C89B54] dark:text-[#60A5FA]/80" />
                            )}
                            <span className="truncate">
                              Suy nghĩ của AI
                              {isStreamingThinking
                                ? ' · đang chạy...'
                                : ` · ${thinkingText.length.toLocaleString('vi-VN')} ký tự`}
                            </span>
                          </span>
                          {thinkingOpen ? (
                            <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                          )}
                        </button>
                        {thinkingOpen && (
                          <div className="px-3 pb-3 pt-1.5 border-t sepia:border-[#E5D9BF]/60 dark:border-[#1D2230] oled:border-[#181B24] max-h-60 overflow-y-auto">
                            <pre className="whitespace-pre-wrap text-[11.5px] leading-relaxed font-sans text-[#6F5F4B] dark:text-[#969EAE]">
                              {thinkingText}
                              {isStreamingThinking && (
                                <span className="inline-block w-1.5 h-3.5 ml-0.5 align-middle sepia:bg-[#C89B54] dark:bg-[#3B82F6] animate-pulse" />
                              )}
                            </pre>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Error */}
                    {err && (
                      <div className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/8 p-3 text-xs text-red-700 dark:text-red-300">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{err}</span>
                      </div>
                    )}

                    {/* Checkpoint 1 Outline Summary Card */}
                    {isCheckpoint1Here && outlineSpec && (
                      <div className="rounded-xl border sepia:border-[#C89B54]/45 dark:border-[#3B82F6]/45 bg-[#C89B54]/8 p-3 space-y-2 text-xs">
                        <div className="font-semibold text-[#8C5E1A] dark:text-[#60A5FA] flex items-center gap-1.5">
                          <Flag className="w-3.5 h-3.5" />
                          <span>Trạm dừng 1 · Duyệt dàn ý trước khi viết</span>
                        </div>
                        <p className="text-[#5D4E3B] dark:text-[#D4D4D8] leading-relaxed">
                          {outlineSpec.chapter_goal}
                        </p>
                        <div className="space-y-1.5">
                          {outlineSpec.scenes.map((sc) => (
                            <div
                              key={sc.scene_no}
                              className="rounded-lg sepia:bg-[#FAF5E8] dark:bg-[#0F131C] p-2.5 border sepia:border-[#DFD2B6] dark:border-[#2E2E2E] space-y-1"
                            >
                              <div className="font-mono text-[10.5px] text-[#6F5F4B] dark:text-[#A1A1AA] flex justify-between gap-2">
                                <span>
                                  Cảnh {sc.scene_no} · {sc.tone_key} · POV {sc.pov_code}
                                </span>
                                <span className="truncate">{sc.codex_codes.join(', ')}</span>
                              </div>
                              {sc.beats.map((b, idx) => (
                                <div key={idx} className="text-[#2A2117] dark:text-[#F3F3F3] leading-snug">
                                  <span className="font-mono text-[10.5px] text-[#9A6B26] dark:text-[#60A5FA] mr-1">
                                    [{b.speed}]
                                  </span>
                                  {b.text}
                                </div>
                              ))}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Main Streaming / Completed Result Text */}
                    {outputText ? (
                      <div className="text-[14px] leading-[1.7] text-[#2A2117] dark:text-[#F3F3F3] whitespace-pre-wrap break-words font-sans">
                        {outputText}
                        {isStreamingThis && streamingState.phase === 'text' && (
                          <span className="inline-block w-1.5 h-4 ml-0.5 align-middle sepia:bg-[#C89B54] dark:bg-[#3B82F6] animate-pulse" />
                        )}
                      </div>
                    ) : (
                      isActiveNow &&
                      !thinkingText && (
                        <div className="flex items-center gap-2 text-xs text-[#6F5F4B] dark:text-[#A1A1AA]">
                          <Loader2 className="w-3.5 h-3.5 animate-spin sepia:text-[#C89B54] dark:text-[#60A5FA]" />
                          <span>Đang kết nối và nhận luồng phản hồi từ AI...</span>
                        </div>
                      )
                    )}

                    {/* Step 6 Patch Cards */}
                    {isStep6 && (hardPatches.length > 0 || softCards.length > 0) && (
                      <div className="space-y-2.5 pt-1">
                        {hardPatches.length > 0 && (
                          <div className="space-y-1.5">
                            <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                              Lỗi cứng đã tự vá ({hardPatches.filter((h) => !h.undone).length})
                            </div>
                            {hardPatches.slice(0, 6).map((sp) => (
                              <div
                                key={sp.id}
                                className={`rounded-lg border px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px] ${
                                  sp.undone
                                    ? 'opacity-50 line-through sepia:border-[#DFD2B6] dark:border-[#2F2F2F]'
                                    : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-900 dark:text-emerald-100'
                                }`}
                              >
                                <span className="truncate">
                                  “{sp.before}” → “{sp.after || '[XÓA]'}”
                                </span>
                                {!sp.undone && (
                                  <button
                                    type="button"
                                    onClick={() => void onUndoHardPatch(sp)}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-emerald-500/40 text-[10.5px] shrink-0 cursor-pointer"
                                  >
                                    <Undo2 className="w-3 h-3" />
                                    Hoàn tác
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                        {softCards.length > 0 && (
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold text-[#231B12] dark:text-[#F3F3F3]">
                                Gợi ý sửa mềm ({pendingSoftCount} chờ duyệt)
                              </span>
                            </div>
                            {softCards.map((card) => (
                              <div
                                key={card.id}
                                className="rounded-xl border sepia:border-[#DFD2B6] sepia:bg-[#F4ECD8]/60 dark:border-[#252C3B] dark:bg-[#0D1119] p-2.5 space-y-1.5 text-xs"
                              >
                                <div className="flex items-center justify-between text-[11px]">
                                  <span className="font-mono font-semibold text-[#8E5E1E] dark:text-[#60A5FA]">
                                    {card.badge} · {card.action === 'DELETE' ? 'Xóa' : 'Thay'}
                                  </span>
                                  <span className="text-[#6F5F4B] dark:text-[#A1A1AA]">
                                    {SOFT_STATUS_LABELS[card.status]}
                                  </span>
                                </div>
                                <div className="leading-snug">“{card.quote}”</div>
                                {card.action === 'REPLACE' && (
                                  <div className="text-emerald-700 dark:text-emerald-400">
                                    → “{card.replacement}”
                                  </div>
                                )}
                                <div className="text-[11px] text-[#6F5F4B] dark:text-[#A1A1AA]">
                                  {card.reason}
                                </div>
                                {card.status === 'pending' && (
                                  <div className="flex gap-1.5 pt-1">
                                    <button
                                      type="button"
                                      onClick={() => void onRespondSoftFix(card, 'accepted')}
                                      className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-medium cursor-pointer"
                                    >
                                      Chấp nhận
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void onRespondSoftFix(card, 'rejected')}
                                      className="px-2.5 py-1 rounded-lg border sepia:border-[#D5C6A5] dark:border-[#2E3545] text-[11px] cursor-pointer"
                                    >
                                      Bỏ qua
                                    </button>
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Step 7 LockinDelta Granular Review */}
                    {isStep7 && lockinDelta && (
                      <LockinDeltaReviewPanel
                        chapterNum={chapter.chapter_num}
                        delta={lockinDelta}
                        codexEntries={codexEntries}
                        rpgState={rpgState}
                        committing={committingDelta}
                        onCommit={async (filteredDelta) => {
                          setCommittingDelta(true);
                          try {
                            await onCommitLockinDelta(filteredDelta);
                          } finally {
                            setCommittingDelta(false);
                          }
                        }}
                      />
                    )}
                  </div>

                  {/* Các nút hành động ngay dưới bong bóng */}
                  {!isActiveNow && (
                    <div className="flex flex-wrap items-center gap-2 px-0.5">
                      {/* Duyệt & Chạy tiếp */}
                      {(isCheckpoint1Here || (st === 'completed' && nextStepKey && !isStep7)) && (
                        <button
                          type="button"
                          disabled={isRunning}
                          onClick={() =>
                            void onRunSingleStep(
                              isCheckpoint1Here ? 'step3_draft' : (nextStepKey as PipelineStepKey),
                            )
                          }
                          className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl sepia:bg-[#C89B54] sepia:text-[#0E1014] dark:bg-[#3B82F6] dark:text-white text-xs font-semibold sepia:hover:bg-[#d5a962] dark:hover:bg-[#2563EB] nf-tap cursor-pointer disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Duyệt &amp; Chạy tiếp</span>
                        </button>
                      )}

                      {/* Đưa lên Khung viết & + Cấm từ */}
                      {(step.key === 'step3_draft' || step.key === 'step6_patch') && outputText && (
                        <>
                          <button
                            type="button"
                            onClick={() => void onCommitProseToCanvas(outputText)}
                            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border sepia:border-[#C89B54]/45 dark:border-[#3B82F6]/45 text-[#8C5E1A] dark:text-[#60A5FA] sepia:hover:bg-[#C89B54]/10 dark:hover:bg-[#3B82F6]/15 text-xs font-semibold nf-tap cursor-pointer"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            <span>Đưa lên Khung viết</span>
                          </button>
                          {onQuickAddBannedPhrase && (
                            <button
                              type="button"
                              onClick={() => {
                                const selected = window.getSelection()?.toString().trim() ?? '';
                                setQuickBanState({ open: true, initialPhrase: selected });
                              }}
                              className="inline-flex items-center gap-1 min-h-[38px] px-3 rounded-xl border border-red-500/30 bg-red-500/8 text-red-700 dark:text-red-300 text-xs font-medium nf-tap cursor-pointer hover:bg-red-500/14 transition-colors"
                              title="Bôi đen cụm từ trong bản thảo rồi bấm để thêm nhanh vào 00d."
                            >
                              <Ban className="w-3.5 h-3.5" />
                              <span>+ Cấm từ</span>
                            </button>
                          )}
                        </>
                      )}

                      {/* Áp dụng sửa */}
                      {(step.key === 'step4_logic_audit' ||
                        step.key === 'step5_style_audit') &&
                        st === 'completed' && (
                          <button
                            type="button"
                            disabled={isRunning}
                            onClick={() => void onRunSingleStep('step6_patch')}
                            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border sepia:border-[#D9CAAF] dark:border-[#303030] oled:border-[#2E2E2E] text-xs font-medium text-[#2A2117] dark:text-[#F3F3F3] hover:bg-black/5 dark:hover:bg-white/5 nf-tap cursor-pointer"
                          >
                            <Layers className="w-3.5 h-3.5" />
                            <span>Áp dụng sửa</span>
                          </button>
                        )}
                      {isStep6 && pendingSoftCount > 0 && (
                        <button
                          type="button"
                          onClick={() => void onAcceptAllSoftFixes()}
                          className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-semibold nf-tap cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Áp dụng sửa ({pendingSoftCount})</span>
                        </button>
                      )}

                      {/* Khóa sổ (chỉ hiện ở cuối Step 6 để kích hoạt Step 7) */}
                      {isStep6 && st === 'completed' && (
                        <button
                          type="button"
                          disabled={isRunning}
                          onClick={() => void onRunSingleStep('step7_lockin')}
                          className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border sepia:border-[#D9CAAF] dark:border-[#303030] oled:border-[#2E2E2E] text-xs font-medium text-[#2A2117] dark:text-[#F3F3F3] hover:bg-black/5 dark:hover:bg-white/5 nf-tap cursor-pointer"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          <span>Khóa sổ</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Dán kết quả chạy ngoài (inline panel above composer when opened) */}
      {showPasteBox && (
        <div className="shrink-0 border-t sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8]/98 dark:border-[#252B39] dark:bg-[#1A1A1A]/98 oled:border-[#2A2A2A] oled:bg-[#121212]/98 backdrop-blur-xl px-3 sm:px-4 py-3 z-20 animate-nf-fade-in">
          <div className="max-w-3xl mx-auto space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[#231B12] dark:text-[#F5F5F5]">
                Dán kết quả chạy ngoài cho {selectedMeta?.shortLabel ?? selectedStep} (0đ)
              </span>
              <button
                type="button"
                onClick={() => setShowPasteBox(false)}
                className="min-h-[34px] min-w-[34px] -mr-1 flex items-center justify-center rounded-xl text-[#6F5F4B] dark:text-[#A1A1AA] hover:text-[#231B12] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                aria-label="Đóng khung dán"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <textarea
              rows={4}
              value={pasteDraft}
              onChange={(e) => setPasteDraft(e.target.value)}
              placeholder="Dán kết quả dàn ý / thẻ soi lỗi / văn xuôi / biến động khóa sổ..."
              className="w-full rounded-2xl border sepia:border-[#D5C6A5] sepia:bg-[#F4ECD8] dark:border-[#303030] dark:bg-[#171717] oled:bg-black p-3 text-xs font-mono text-[#231B12] dark:text-[#F5F5F5] focus:outline-none sepia:focus:border-[#C89B54] dark:focus:border-[#3B82F6]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPasteBox(false)}
                className="min-h-[36px] px-3.5 rounded-xl text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={!pasteDraft.trim()}
                onClick={() => void handleApplyExternalPaste()}
                className="min-h-[36px] px-4 rounded-xl sepia:bg-[#C89B54] sepia:text-[#0E1014] dark:bg-[#3B82F6] dark:text-white font-semibold sepia:hover:bg-[#d5a962] dark:hover:bg-[#2563EB] disabled:opacity-40 nf-tap cursor-pointer"
              >
                Lưu kết quả
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. Thanh nhập dưới đáy: sát đáy màn hình kiểu ChatGPT Mobile */}
      <div className="shrink-0 border-t sepia:border-[#E2D6BC]/80 sepia:bg-[#F4ECD8]/95 dark:border-[#242424] dark:bg-[#141414]/95 oled:border-[#212121] oled:bg-black/95 backdrop-blur-xl px-3 sm:px-4 pt-2 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] z-20">
        {studioMode === 'free_chat' ? (
          <div className="max-w-3xl mx-auto">
            <div className="relative flex items-center gap-2 rounded-3xl border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8] dark:border-[#303030] dark:bg-[#212121] oled:border-[#2F2F2F] oled:bg-[#212121] p-1.5 pl-2 shadow-sm">
              <input
                type="text"
                value={freeChatInput}
                onChange={(e) => setFreeChatInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSendFreeChat();
                  }
                }}
                placeholder={`Nhắn với ${freeChatModel}${includeStoryContext ? ' (kèm 00a.)' : ''}...`}
                className="flex-1 min-w-0 h-10 bg-transparent px-2.5 text-sm text-[#231B12] dark:text-[#F5F5F5] placeholder:text-[#8E7D67] dark:placeholder:text-[#8E8E8E] focus:outline-none"
              />
              <button
                type="button"
                disabled={!isFreeChatStreaming && !freeChatInput.trim()}
                onClick={() => void handleSendFreeChat()}
                className={`h-10 w-10 rounded-full inline-flex items-center justify-center shrink-0 nf-tap cursor-pointer disabled:opacity-40 ${
                  isFreeChatStreaming
                    ? 'bg-amber-600 text-white'
                    : 'sepia:bg-[#C89B54] sepia:text-[#0E1014] dark:bg-[#3B82F6] dark:text-white sepia:hover:bg-[#d5a962] dark:hover:bg-[#2563EB]'
                }`}
                aria-label={isFreeChatStreaming ? 'Dừng trả lời' : 'Gửi tin nhắn'}
                title={isFreeChatStreaming ? 'Dừng trả lời' : 'Gửi tin nhắn'}
              >
                {isFreeChatStreaming ? (
                  <Square className="w-3.5 h-3.5 fill-current" />
                ) : (
                  <ArrowUp className="w-[18px] h-[18px]" />
                )}
              </button>
            </div>
          </div>
        ) : (
        <div className="max-w-3xl mx-auto space-y-2">
          {/* Scene selector pill row when drafting scene-by-scene */}
          {selectedStep === 'step3_draft' && activeMode === 'scene_by_scene' && sceneCount > 1 && (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {Array.from({ length: sceneCount }, (_, idx) => idx + 1).map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => setSelectedSceneNo(num)}
                  className={`h-7 px-2.5 rounded-full border text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer nf-tap ${
                    selectedSceneNo === num
                      ? 'sepia:border-[#C89B54]/60 dark:border-[#3B82F6]/60 sepia:bg-[#C89B54]/16 dark:bg-[#3B82F6]/20 text-[#8C5E1A] dark:text-[#60A5FA]'
                      : 'sepia:border-[#D5C6A5] dark:border-[#303030] text-[#6F5F4B] dark:text-[#A1A1AA]'
                  }`}
                >
                  Cảnh {num} {activeRun?.checkpoint_data.scene_drafts?.[num] ? '✓' : ''}
                </button>
              ))}
            </div>
          )}

          <div className="relative flex items-center gap-1.5 rounded-3xl border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8] dark:border-[#303030] dark:bg-[#212121] oled:border-[#2F2F2F] oled:bg-[#212121] p-1.5 shadow-sm">
            {/* Nút + mở menu */}
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setShowPlusMenu((v) => !v)}
                className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors nf-tap cursor-pointer ${
                  showPlusMenu
                    ? 'sepia:bg-[#C89B54]/18 dark:bg-[#3B82F6]/22 text-[#8C5E1A] dark:text-[#60A5FA]'
                    : 'text-[#5D4E3B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/5'
                }`}
                aria-label="Mở công cụ thêm"
                aria-expanded={showPlusMenu}
              >
                <Plus className={`w-5 h-5 transition-transform ${showPlusMenu ? 'rotate-45' : ''}`} />
              </button>

              {showPlusMenu && (
                <>
                  <div
                    className="fixed inset-0 z-40 bg-black/25 backdrop-blur-[1px]"
                    onClick={() => setShowPlusMenu(false)}
                  />
                  <div className="absolute bottom-13 left-0 z-50 w-60 rounded-2xl border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8]/98 dark:border-[#2A3140] dark:bg-[#212121]/98 oled:border-[#2E2E2E] oled:bg-[#141414]/98 backdrop-blur-xl shadow-2xl p-1.5 space-y-0.5 text-xs animate-nf-fade-in">
                    <button
                      type="button"
                      onClick={() => {
                        setPromptModalState({ open: true, openEntities: false });
                        setShowPlusMenu(false);
                      }}
                      className="w-full px-3 py-2.5 rounded-xl flex items-center gap-2.5 text-left text-[#2A2117] dark:text-[#F3F3F3] hover:bg-black/5 dark:hover:bg-[#1D2230] cursor-pointer"
                    >
                      <Eye className="w-4 h-4 sepia:text-[#C89B54] dark:text-[#60A5FA]" />
                      <span>Xem lệnh AI</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPromptModalState({ open: true, openEntities: true });
                        setShowPlusMenu(false);
                      }}
                      className="w-full px-3 py-2.5 rounded-xl flex items-center gap-2.5 text-left text-[#2A2117] dark:text-[#F3F3F3] hover:bg-black/5 dark:hover:bg-[#1D2230] cursor-pointer"
                    >
                      <Pin className="w-4 h-4 sepia:text-[#C89B54] dark:text-[#60A5FA] shrink-0" />
                      <span className="truncate">
                        Chọn thẻ nạp cho AI ({compiledPreview.scannerTrace?.items.length ?? compiledPreview.fogOfWarReport.entityBlocks.length} thẻ)
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void handleCopyPrompt();
                        setShowPlusMenu(false);
                      }}
                      className="w-full px-3 py-2.5 rounded-xl flex items-center gap-2.5 text-left text-[#2A2117] dark:text-[#F3F3F3] hover:bg-black/5 dark:hover:bg-[#1D2230] cursor-pointer"
                    >
                      {copiedPrompt ? (
                        <Check className="w-4 h-4 text-emerald-500" />
                      ) : (
                        <ClipboardCopy className="w-4 h-4 sepia:text-[#C89B54] dark:text-[#60A5FA]" />
                      )}
                      <span>{copiedPrompt ? 'Đã chép lệnh' : 'Chép lệnh'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        handleDownloadPrompt();
                        setShowPlusMenu(false);
                      }}
                      className="w-full px-3 py-2.5 rounded-xl flex items-center gap-2.5 text-left text-[#2A2117] dark:text-[#F3F3F3] hover:bg-black/5 dark:hover:bg-[#1D2230] cursor-pointer"
                    >
                      <Download className="w-4 h-4 sepia:text-[#C89B54] dark:text-[#60A5FA]" />
                      <span>Tải lệnh (.txt)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowPasteBox(true);
                        setShowPlusMenu(false);
                      }}
                      className="w-full px-3 py-2.5 rounded-xl flex items-center gap-2.5 text-left text-[#2A2117] dark:text-[#F3F3F3] hover:bg-black/5 dark:hover:bg-[#1D2230] cursor-pointer"
                    >
                      <ClipboardPaste className="w-4 h-4 sepia:text-[#C89B54] dark:text-[#60A5FA]" />
                      <span>Dán kết quả chạy ngoài</span>
                    </button>
                    <div className="my-1 border-t sepia:border-[#E5D9BF] dark:border-[#242B3A]" />
                    <button
                      type="button"
                      onClick={() => {
                        setShowPlusMenu(false);
                        void onResetRun();
                      }}
                      className="w-full px-3 py-2.5 rounded-xl flex items-center gap-2.5 text-left text-red-600 dark:text-red-400 hover:bg-red-500/10 cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Reset phiên chạy</span>
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* Ô nhập ghi chú bổ sung nhanh */}
            <input
              type="text"
              value={userNote}
              onChange={(e) => setUserNote(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSendOrRun();
                }
              }}
              placeholder={`Ghi chú nhanh cho B${selectedMeta?.index ?? ''} (${selectedMeta?.shortLabel ?? 'bước sắp chạy'})...`}
              className="flex-1 min-w-0 h-10 bg-transparent px-1 text-sm text-[#231B12] dark:text-[#F5F5F5] placeholder:text-[#8E7D67] dark:placeholder:text-[#8E8E8E] focus:outline-none"
            />

            {/* Nút Chạy / Dừng tròn vàng đồng */}
            <button
              type="button"
              onClick={() => void handleSendOrRun()}
              className={`h-10 w-10 rounded-full inline-flex items-center justify-center shrink-0 nf-tap cursor-pointer ${
                isRunning
                  ? 'bg-amber-600 text-white'
                  : 'sepia:bg-[#C89B54] sepia:text-[#0E1014] dark:bg-[#3B82F6] dark:text-white sepia:hover:bg-[#d5a962] dark:hover:bg-[#2563EB]'
              }`}
              aria-label={isRunning ? 'Dừng AI' : 'Chạy bước AI'}
              title={isRunning ? 'Dừng AI' : 'Chạy bước AI'}
            >
              {isRunning ? (
                <Square className="w-3.5 h-3.5 fill-current" />
              ) : (
                <ArrowUp className="w-[18px] h-[18px]" />
              )}
            </button>
          </div>
        </div>
        )}
      </div>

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
    </div>
  );
};
