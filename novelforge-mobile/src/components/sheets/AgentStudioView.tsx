import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  AlertTriangle,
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
  EyeOff,
  Flag,
  Layers,
  Loader2,
  Lock,
  MessageSquare,
  PenLine,
  Pin,
  Plus,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Square,
  StepForward,
  Trash2,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import { formatVnd, invokeAIProxy } from '../../engines/aiClient';
import { compileThreeLayerContext, splitArcStaticAndProgress } from '../../engines/contextCompiler';
import { getStepSlot, summarizeRunTelemetry } from '../../engines/pipelineEngine';
import { PIPELINE_STEPS_META } from '../../storage/pipelineMeta';
import { createUuid } from '../../utils/uuid';
import { QuickBanModal, type QuickBanEntry } from '../ui/QuickBanModal';
import { LockinDeltaReviewPanel } from '../ui/LockinDeltaReviewPanel';
import type {
  AIProvider,
  ArcOutlineRecord,
  ChapterRecord,
  CodexEntry,
  KnowledgeMatrixEntry,
  ProjectRecord,
  RoutingMode,
  RpgStateRecord,
  RuleDocRecord,
  StudioSettings,
  ThinkingLevel,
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

interface FreeChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  thinking?: string;
  model?: string;
  error?: string;
  isStreaming?: boolean;
  createdAt: string;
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

type PromptLayerKey = 'layer1' | 'shared' | 'layer2' | 'layer3';

const escapeRegExp = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const countOccurrencesCI = (text: string, query: string): number => {
  const q = query.trim().toLowerCase();
  if (!q || !text) return 0;
  const lower = text.toLowerCase();
  let count = 0;
  let pos = 0;
  while (pos <= lower.length - q.length) {
    const idx = lower.indexOf(q, pos);
    if (idx === -1) break;
    count += 1;
    pos = idx + q.length;
  }
  return count;
};

const renderHighlightedText = (text: string, query: string): React.ReactNode => {
  const q = query.trim();
  if (!q) return text;
  const regex = new RegExp(`(${escapeRegExp(q)})`, 'gi');
  const parts = text.split(regex);
  return parts.map((part, idx) =>
    idx % 2 === 1 ? (
      <mark
        key={idx}
        className="bg-amber-300/70 dark:bg-amber-400/35 sepia:bg-amber-300/80 text-inherit rounded-[2px] px-0.5"
      >
        {part}
      </mark>
    ) : (
      part
    ),
  );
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
  const [freeChatMessages, setFreeChatMessages] = useState<FreeChatMessage[]>([]);
  const [includeStoryContext, setIncludeStoryContext] = useState(false);
  const [freeChatInput, setFreeChatInput] = useState('');
  const [isFreeChatStreaming, setIsFreeChatStreaming] = useState(false);
  const [expandedFreeThinking, setExpandedFreeThinking] = useState<Record<string, boolean>>({});
  const freeChatAbortRef = useRef<AbortController | null>(null);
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
  const [showStepTelemetry, setShowStepTelemetry] = useState(false);
  const [showPlusMenu, setShowPlusMenu] = useState(false);
  const [showPromptModal, setShowPromptModal] = useState(false);
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteDraft, setPasteDraft] = useState('');
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [showLoadedEntities, setShowLoadedEntities] = useState(false);
  const [showPinPicker, setShowPinPicker] = useState(false);
  const [pinSearchQuery, setPinSearchQuery] = useState('');
  const [showStrippedSecrets, setShowStrippedSecrets] = useState(false);
  const [promptSearchQuery, setPromptSearchQuery] = useState('');
  const [promptOnlyMatchingLines, setPromptOnlyMatchingLines] = useState(true);
  const [expandedPromptLayers, setExpandedPromptLayers] = useState<Record<PromptLayerKey, boolean>>({
    layer1: false,
    shared: false,
    layer2: false,
    layer3: true,
  });
  const [committingDelta, setCommittingDelta] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [expandedThinking, setExpandedThinking] = useState<Partial<Record<PipelineStepKey, boolean>>>({});
  const [autoScrollLocked, setAutoScrollLocked] = useState(true);

  const chatScrollRef = useRef<HTMLDivElement>(null);
  const bubbleRefs = useRef<Partial<Record<PipelineStepKey, HTMLDivElement | null>>>({});
  const lastTrackedStepRef = useRef<PipelineStepKey | undefined>(activeRun?.current_step);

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
    const match = arcClusterMeta.availableClusters.find((c) => c.id === id);
    return match?.label || id;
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

  const totalEstimatedTokens =
    compiledPreview.estimatedLayer1Tokens +
    compiledPreview.estimatedLayer2Tokens +
    compiledPreview.estimatedLayer3Tokens;

  const preflightWarnings = useMemo(() => {
    const warnings: Array<{
      severity: 'red' | 'amber';
      text: string;
      action?: 'enable_fog_of_war';
    }> = [];
    if (!compiledPreview.layer1FrozenCachePrefix.trim()) {
      warnings.push({
        severity: 'red',
        text: 'Thiếu luật lõi 00a. (Tầng 1 đang trống).',
      });
    }
    if (selectedStep !== 'step6_patch' && !compiledPreview.layer2RoleOrTone.trim()) {
      warnings.push({
        severity: 'amber',
        text: 'Thiếu Skill hoặc Tông giọng cho bước này (Tầng 2 đang trống).',
      });
    }
    if (!settings.fogOfWarEnabled) {
      warnings.push({
        severity: 'red',
        text: 'Đang tắt Lọc góc nhìn — có nguy cơ lộ bí mật POV.',
        action: 'enable_fog_of_war',
      });
    }
    if (selectedStep === 'step3_draft' && !fow.povCode?.trim()) {
      warnings.push({
        severity: 'amber',
        text: 'Chưa thiết lập POV cho chương/cảnh.',
      });
    }
    if (totalEstimatedTokens > 25000) {
      warnings.push({
        severity: 'amber',
        text: `Lệnh khá dài (~${totalEstimatedTokens.toLocaleString('vi-VN')} tok), nên kiểm tra lại tài liệu nạp.`,
      });
    }
    return warnings;
  }, [
    compiledPreview.layer1FrozenCachePrefix,
    compiledPreview.layer2RoleOrTone,
    fow.povCode,
    selectedStep,
    settings.fogOfWarEnabled,
    totalEstimatedTokens,
  ]);

  const promptLayers = useMemo(() => {
    const items: Array<{
      key: PromptLayerKey;
      label: string;
      shortLabel: string;
      tokens?: number;
      content: string;
    }> = [
      {
        key: 'layer1',
        label: 'Tầng 1 · Luật lõi cố định (00a.)',
        shortLabel: 'Tầng 1',
        tokens: compiledPreview.estimatedLayer1Tokens,
        content: compiledPreview.layer1FrozenCachePrefix,
      },
    ];
    if (compiledPreview.sharedContextPrefix.trim().length > 0) {
      items.push({
        key: 'shared',
        label: 'Phần dùng chung (Cache)',
        shortLabel: 'Dùng chung',
        content: compiledPreview.sharedContextPrefix,
      });
    }
    items.push(
      {
        key: 'layer2',
        label: 'Tầng 2 · Kỹ năng & Tông giọng',
        shortLabel: 'Tầng 2',
        tokens: compiledPreview.estimatedLayer2Tokens,
        content: compiledPreview.layer2RoleOrTone,
      },
      {
        key: 'layer3',
        label: 'Tầng 3 · Dữ liệu riêng chương/cảnh',
        shortLabel: 'Tầng 3',
        tokens: compiledPreview.estimatedLayer3Tokens,
        content: compiledPreview.layer3SurgicalDynamicPayload,
      },
    );
    return items;
  }, [
    compiledPreview.estimatedLayer1Tokens,
    compiledPreview.estimatedLayer2Tokens,
    compiledPreview.estimatedLayer3Tokens,
    compiledPreview.layer1FrozenCachePrefix,
    compiledPreview.layer2RoleOrTone,
    compiledPreview.layer3SurgicalDynamicPayload,
    compiledPreview.sharedContextPrefix,
  ]);

  const promptSearchStats = useMemo(() => {
    const q = promptSearchQuery.trim();
    const byLayer: Record<PromptLayerKey, number> = {
      layer1: 0,
      shared: 0,
      layer2: 0,
      layer3: 0,
    };
    if (!q) {
      return { query: '', total: 0, byLayer, summaryParts: [] as string[] };
    }
    let total = 0;
    const summaryParts: string[] = [];
    for (const layer of promptLayers) {
      const count = countOccurrencesCI(layer.content, q);
      byLayer[layer.key] = count;
      if (count > 0) {
        total += count;
        summaryParts.push(`${layer.shortLabel} (${count})`);
      }
    }
    return { query: q, total, byLayer, summaryParts };
  }, [promptLayers, promptSearchQuery]);

  const allPromptLayersExpanded = useMemo(
    () => promptLayers.every((layer) => expandedPromptLayers[layer.key]),
    [promptLayers, expandedPromptLayers],
  );

  const toggleAllPromptLayers = () => {
    const nextOpen = !allPromptLayersExpanded;
    setExpandedPromptLayers({
      layer1: nextOpen,
      shared: nextOpen,
      layer2: nextOpen,
      layer3: nextOpen,
    });
  };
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

  const freeChatProvider: AIProvider = settings.aiProvider;
  const freeChatModel =
    freeChatProvider === 'deepseek'
      ? settings.deepseekModel || 'deepseek-chat'
      : settings.geminiModel || 'gemini-helium';

  const handleStopFreeChat = () => {
    freeChatAbortRef.current?.abort();
    freeChatAbortRef.current = null;
    setIsFreeChatStreaming(false);
    setFreeChatMessages((prev) =>
      prev.map((m) => (m.isStreaming ? { ...m, isStreaming: false } : m)),
    );
  };

  const handleClearFreeChat = () => {
    if (isFreeChatStreaming) {
      handleStopFreeChat();
    }
    setFreeChatMessages([]);
    setExpandedFreeThinking({});
  };

  const handleSendFreeChat = async () => {
    if (isFreeChatStreaming) {
      handleStopFreeChat();
      return;
    }
    const prompt = freeChatInput.trim();
    if (!prompt) return;

    const userMsgId = `fc_u_${createUuid().slice(0, 8)}`;
    const assistantMsgId = `fc_a_${createUuid().slice(0, 8)}`;
    const nowIso = new Date().toISOString();

    const priorHistory = freeChatMessages.slice(-10);
    const userMsg: FreeChatMessage = {
      id: userMsgId,
      role: 'user',
      text: prompt,
      createdAt: nowIso,
    };
    const placeholderAssistant: FreeChatMessage = {
      id: assistantMsgId,
      role: 'assistant',
      text: '',
      thinking: '',
      model: freeChatModel,
      isStreaming: true,
      createdAt: nowIso,
    };

    setFreeChatInput('');
    setFreeChatMessages((prev) => [...prev, userMsg, placeholderAssistant]);
    setIsFreeChatStreaming(true);

    const controller = new AbortController();
    freeChatAbortRef.current = controller;

    // Auto-scroll to bottom
    window.setTimeout(() => {
      if (chatScrollRef.current) {
        chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
      }
    }, 30);

    try {
      const doc00a = ruleDocs.find((d) => d.doc_key === '00a');
      const layer1FrozenPrefix =
        includeStoryContext && doc00a
          ? `[00A · ${doc00a.title}]\n${doc00a.content_md}`
          : '';

      let layer2RoleTone =
        'Bạn là trợ lý sáng tác tiểu thuyết thông minh, súc tích, trả lời bằng tiếng Việt tự nhiên. Không tự ý viết lại bản thảo chương trừ khi tác giả yêu cầu rõ.';

      if (includeStoryContext) {
        const arcSummary = activeArc
          ? `${activeArc.arc_code ? `${activeArc.arc_code} ` : ''}${activeArc.title}` +
            (activeArc.parsed_sections.map_summary
              ? `\nTóm tắt: ${activeArc.parsed_sections.map_summary.slice(0, 260)}`
              : '')
          : 'Chưa chọn chặng.';
        const activeChars = codexEntries
          .filter((e) => e.category === 'character' && e.status === 'active')
          .slice(0, 30)
          .map(
            (e) =>
              `- ${e.code} (${e.name}): ${(e.one_line_index || e.public_layer || '').slice(0, 90)}`,
          )
          .join('\n');
        layer2RoleTone += `\n\n[NGỮ CẢNH NGẮN · CHẶNG ĐANG CHẠY]\n${arcSummary}\nChương đang mở: Ch.${chapter.chapter_num} · ${chapter.title}`;
        if (activeChars) {
          layer2RoleTone += `\n\n[CHỈ MỤC 1 DÒNG NHÂN VẬT]\n${activeChars}`;
        }
      }

      const historyBlock =
        priorHistory.length > 0
          ? `[LỊCH SỬ HỘI THOẠI GẦN NHẤT (${priorHistory.length} tin)]\n` +
            priorHistory
              .map((m) => `${m.role === 'user' ? 'Tác giả' : 'Trợ lý'}: ${m.text}`)
              .join('\n\n') +
            '\n\n'
          : '';

      const layer3DynamicPayload = `${historyBlock}[CÂU HỎI MỚI CỦA TÁC GIẢ]\n${prompt}`;

      const res = await invokeAIProxy({
        provider: freeChatProvider,
        model: freeChatModel,
        thinkingLevel: settings.thinkingLevel ?? 'low',
        executionMode: settings.executionMode,
        layer1FrozenPrefix,
        layer2RoleTone,
        layer3DynamicPayload,
        prefixCacheKey:
          includeStoryContext && doc00a
            ? `freechat_00a_${project.id}_${doc00a.updated_at}`
            : undefined,
        explicitCacheEnabled: false,
        stepKey: 'free_chat',
        signal: controller.signal,
        onChunk: (chunk) => {
          setFreeChatMessages((prev) =>
            prev.map((m) => {
              if (m.id !== assistantMsgId) return m;
              if (chunk.type === 'thinking') {
                return { ...m, thinking: (m.thinking || '') + chunk.delta };
              }
              return { ...m, text: m.text + chunk.delta };
            }),
          );
          if (chatScrollRef.current && autoScrollLocked) {
            chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
          }
        },
      });

      setFreeChatMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsgId
            ? {
                ...m,
                text: res.text || m.text,
                thinking: m.thinking || res.thinking || undefined,
                isStreaming: false,
              }
            : m,
        ),
      );
    } catch (err) {
      const aborted = controller.signal.aborted;
      const errMsg = aborted
        ? undefined
        : err instanceof Error
          ? err.message
          : 'Không thể nhận phản hồi từ AI.';
      setFreeChatMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsgId
            ? {
                ...m,
                isStreaming: false,
                error: errMsg,
                text: m.text || (aborted ? 'Đã dừng phản hồi.' : ''),
              }
            : m,
        ),
      );
    } finally {
      setIsFreeChatStreaming(false);
      freeChatAbortRef.current = null;
    }
  };

  return (
    <div className="fixed inset-0 z-20 flex flex-col nf-canvas-bg overflow-hidden">
      {/* 1. Header 2 tầng gọn: Tầng 1 (= | Cụm nhịp ▾ | 7 bước/Chat | Viết | ⚙️) */}
      <header className="relative shrink-0 pt-safe border-b sepia:bg-[#F4ECD8]/95 sepia:border-[#E2D6BC]/90 dark:bg-[#141414]/95 dark:border-[#242424] oled:bg-black/95 oled:border-[#212121] backdrop-blur-xl z-30">
        <div className="max-w-3xl mx-auto h-12 px-2.5 sm:px-4 flex items-center justify-between gap-1.5">
          <div className="relative min-w-0 flex-1 flex items-center gap-0.5">
            <button
              type="button"
              onClick={onOpenSidebar}
              className="min-h-[40px] min-w-[40px] -ml-1 flex items-center justify-center rounded-xl text-[#2A2117] dark:text-[#F3F3F3] hover:bg-black/5 dark:hover:bg-white/5 nf-tap cursor-pointer shrink-0"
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
              className="inline-flex items-center gap-1 min-h-[38px] max-w-full px-1.5 rounded-xl hover:bg-black/5 dark:hover:bg-[#191D26] text-left nf-tap cursor-pointer"
              aria-expanded={showClusterMenu}
              aria-label="Chọn cụm nhịp đề cương"
            >
              <span className="font-display text-sm font-semibold text-[#231B12] dark:text-[#F5F5F5] truncate">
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
                <div className="absolute top-11 left-0 z-50 w-72 max-w-[85vw] max-h-64 overflow-y-auto rounded-2xl border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8]/98 dark:border-[#2A3140] dark:bg-[#212121]/98 oled:border-[#2E2E2E] oled:bg-[#141414]/98 backdrop-blur-xl shadow-2xl p-1.5 space-y-1 animate-nf-fade-in">
                  {arcClusterMeta.availableClusters.length > 0 ? (
                    arcClusterMeta.availableClusters.map((c) => {
                      const isActive =
                        (activeRun?.checkpoint_data.selected_cluster_id ||
                          arcClusterMeta.activeClusterId) === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            if (onSelectCluster) void onSelectCluster(c.id);
                            setShowClusterMenu(false);
                          }}
                          className={`w-full text-left px-3 py-2 rounded-xl text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                            isActive
                              ? 'sepia:bg-[#C89B54]/16 dark:bg-[#3B82F6]/20 text-[#8C5E1A] dark:text-[#60A5FA] font-semibold'
                              : 'text-[#2A2117] dark:text-[#ECECEC] hover:bg-black/5 dark:hover:bg-[#1D2230]'
                          }`}
                        >
                          <span className="truncate">{c.label}</span>
                          {c.status && (
                            <span className="text-[10px] opacity-75 shrink-0">{c.status}</span>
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
            <div className="inline-flex items-center p-0.5 rounded-xl border sepia:border-[#DDD0B3]/90 sepia:bg-[#EBE0C7]/85 dark:border-[#2F2F2F] dark:bg-[#212121] oled:border-[#2A2A2A] oled:bg-[#0A0C10]">
              <button
                type="button"
                onClick={() => setStudioMode('pipeline')}
                className={`h-7 px-2 rounded-[9px] text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors nf-tap ${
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
                className={`h-7 px-2 rounded-[9px] text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors nf-tap ${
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

        {/* Bottom Sheet Cấu hình Trợ lý AI (rendered via portal) */}
        {showSettingsDrawer &&
          typeof document !== 'undefined' &&
          createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Cấu hình Trợ lý AI"
              onClick={() => setShowSettingsDrawer(false)}
              className="fixed inset-0 z-[65] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-[2px] sm:p-4"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full sm:max-w-xl max-h-[84dvh] flex flex-col rounded-t-3xl sm:rounded-2xl border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8] dark:border-[#333333] dark:bg-[#1A1A1A] oled:border-[#2E2E2E] oled:bg-[#111111] shadow-2xl overflow-hidden pb-safe animate-nf-sheet-up"
              >
                {/* Grab handle on mobile */}
                <div className="sm:hidden pt-2.5 pb-1 flex justify-center shrink-0">
                  <span className="w-9 h-1 rounded-full sepia:bg-[#CBBBA0] dark:bg-[#2F3647] oled:bg-[#2A2F3D]" />
                </div>

                <div className="px-4 py-2.5 border-b sepia:border-[#E2D6BC] dark:border-[#2A2A2A] oled:border-[#242424] flex items-center justify-between shrink-0">
                  <span className="font-display text-sm font-semibold text-[#231B12] dark:text-[#F5F5F5]">
                    Cấu hình Trợ lý AI
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowSettingsDrawer(false)}
                    className="min-h-[38px] min-w-[38px] -mr-1.5 flex items-center justify-center rounded-xl text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/5 nf-tap cursor-pointer"
                    aria-label="Đóng cài đặt"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-4 pb-6 space-y-4 text-xs">

                {/* 4 Toggle gọn */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {/* Toggle 1: Mode */}
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border sepia:border-[#DFD2B6] sepia:bg-[#F4ECD8]/60 dark:border-[#2F2F2F] dark:bg-[#171717] oled:bg-black">
                    <span className="font-medium text-[#2A2117] dark:text-[#F3F3F3]">Chế độ viết</span>
                    <div className="flex items-center p-0.5 rounded-lg sepia:bg-[#EAE0C8] dark:bg-[#171B26]">
                      {(
                        [
                          { id: 'scene_by_scene', label: 'Từng cảnh' },
                          { id: 'full_chapter', label: 'Cả chương' },
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => onChangeMode(m.id)}
                          className={`px-2 py-1 rounded-md text-[11px] font-medium cursor-pointer ${
                            activeMode === m.id
                              ? 'sepia:bg-[#FAF5E8] dark:bg-[#262C3B] text-[#231B12] dark:text-[#FFFFFF] shadow-xs'
                              : 'text-[#6F5F4B] dark:text-[#A1A1AA]'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Toggle 2: Trạm dừng 1 */}
                  <button
                    type="button"
                    onClick={onToggleCheckpoint1}
                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border cursor-pointer transition-colors ${
                      settings.checkpoint1PauseEnabled
                        ? 'sepia:border-[#C89B54]/60 dark:border-[#3B82F6]/60 sepia:bg-[#C89B54]/10 dark:bg-[#3B82F6]/15 text-[#8C5E1A] dark:text-[#60A5FA]'
                        : 'sepia:border-[#DFD2B6] sepia:bg-[#F4ECD8]/60 dark:border-[#2F2F2F] dark:bg-[#171717] text-[#6F5F4B] dark:text-[#A1A1AA]'
                    }`}
                  >
                    <span className="font-medium">Trạm dừng 1 (duyệt dàn ý)</span>
                    <span className="font-mono text-[11px] font-semibold">
                      {settings.checkpoint1PauseEnabled ? 'BẬT' : 'TẮT'}
                    </span>
                  </button>

                  {/* Toggle 3: Dàn ý 1 lượt */}
                  {onToggleFastOutline && (
                    <button
                      type="button"
                      onClick={onToggleFastOutline}
                      className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border cursor-pointer transition-colors ${
                        settings.fastOutlineMode
                          ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                          : 'sepia:border-[#DFD2B6] sepia:bg-[#F4ECD8]/60 dark:border-[#2F2F2F] dark:bg-[#171717] text-[#6F5F4B] dark:text-[#A1A1AA]'
                      }`}
                    >
                      <span className="font-medium">Dàn ý 1 lượt (gộp B1+B2)</span>
                      <span className="font-mono text-[11px] font-semibold">
                        {settings.fastOutlineMode ? 'BẬT' : 'TẮT'}
                      </span>
                    </button>
                  )}

                  {/* Toggle 4: Lọc góc nhìn */}
                  <button
                    type="button"
                    onClick={onToggleFogOfWar}
                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border cursor-pointer transition-colors ${
                      settings.fogOfWarEnabled
                        ? 'sepia:border-[#C89B54]/60 dark:border-[#3B82F6]/60 sepia:bg-[#C89B54]/10 dark:bg-[#3B82F6]/15 text-[#8C5E1A] dark:text-[#60A5FA]'
                        : 'sepia:border-[#DFD2B6] sepia:bg-[#F4ECD8]/60 dark:border-[#2F2F2F] dark:bg-[#171717] text-[#6F5F4B] dark:text-[#A1A1AA]'
                    }`}
                  >
                    <span className="font-medium">
                      Lọc góc nhìn ({fow.strippedSecrets.length} bí mật)
                    </span>
                    <span className="font-mono text-[11px] font-semibold">
                      {settings.fogOfWarEnabled ? 'BẬT' : 'TẮT'}
                    </span>
                  </button>
                </div>

                {/* Chọn Model & Suy luận */}
                <div className="rounded-xl border sepia:border-[#DFD2B6] sepia:bg-[#F4ECD8]/50 dark:border-[#2F2F2F] dark:bg-[#171717] oled:bg-black p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#231B12] dark:text-[#F5F5F5]">
                      Mô hình AI &amp; Suy luận
                    </span>
                    <div className="flex items-center p-0.5 rounded-lg sepia:bg-[#EAE0C8] dark:bg-[#171B26]">
                      {(
                        [
                          { id: 'global', label: 'Dùng chung' },
                          { id: 'per_stage', label: 'Theo bước' },
                        ] as Array<{ id: RoutingMode; label: string }>
                      ).map((rm) => (
                        <button
                          key={rm.id}
                          type="button"
                          onClick={() => onUpdateSettings({ ...settings, routingMode: rm.id })}
                          className={`px-2 py-1 rounded-md text-[11px] font-medium cursor-pointer ${
                            settings.routingMode === rm.id
                              ? 'sepia:bg-[#FAF5E8] dark:bg-[#262C3B] text-[#231B12] dark:text-[#FFFFFF] shadow-xs'
                              : 'text-[#6F5F4B] dark:text-[#A1A1AA]'
                          }`}
                        >
                          {rm.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {settings.routingMode === 'global' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <select
                        value={settings.aiProvider}
                        onChange={(e) => {
                          const nextProv = e.target.value as AIProvider;
                          onUpdateSettings({
                            ...settings,
                            aiProvider: nextProv,
                            thinkingLevel: nextProv === 'deepseek' ? 'off' : 'medium',
                          });
                        }}
                        className="min-h-[36px] px-2.5 rounded-lg border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#FAF5E8] dark:bg-[#1A1A1A] text-xs"
                      >
                        <option value="gemini">Gemini</option>
                        <option value="deepseek">DeepSeek</option>
                      </select>
                      {settings.aiProvider === 'gemini' ? (
                        <select
                          value={settings.geminiModel}
                          onChange={(e) =>
                            onUpdateSettings({ ...settings, geminiModel: e.target.value })
                          }
                          className="min-h-[36px] px-2.5 rounded-lg border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#FAF5E8] dark:bg-[#1A1A1A] text-xs font-mono"
                        >
                          <option value="gemini-helium">gemini-helium</option>
                          <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite</option>
                        </select>
                      ) : (
                        <select
                          value={settings.deepseekModel}
                          onChange={(e) =>
                            onUpdateSettings({ ...settings, deepseekModel: e.target.value })
                          }
                          className="min-h-[36px] px-2.5 rounded-lg border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#FAF5E8] dark:bg-[#1A1A1A] text-xs font-mono"
                        >
                          <option value="deepseek-chat">deepseek-chat</option>
                          <option value="deepseek-reasoner">deepseek-reasoner</option>
                        </select>
                      )}
                      <select
                        value={settings.thinkingLevel}
                        onChange={(e) =>
                          onUpdateSettings({
                            ...settings,
                            thinkingLevel: e.target.value as ThinkingLevel,
                            deepseekModel:
                              settings.aiProvider === 'deepseek'
                                ? e.target.value === 'on'
                                  ? 'deepseek-reasoner'
                                  : 'deepseek-chat'
                                : settings.deepseekModel,
                          })
                        }
                        className="min-h-[36px] px-2.5 rounded-lg border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#FAF5E8] dark:bg-[#1A1A1A] text-xs"
                      >
                        {settings.aiProvider === 'deepseek' ? (
                          <>
                            <option value="off">Suy luận: Tắt (nhanh)</option>
                            <option value="on">Suy luận: Sâu</option>
                          </>
                        ) : (
                          <>
                            <option value="off">Suy luận: Tắt</option>
                            <option value="low">Suy luận: Nhẹ</option>
                            <option value="medium">Suy luận: Vừa</option>
                            <option value="high">Suy luận: Sâu</option>
                          </>
                        )}
                      </select>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {PIPELINE_STEPS_META.filter((s) => !s.isPureCode).map((step) => {
                        const slot = getStepSlot(settings, step.key);
                        const updateSlot = (patch: Partial<typeof slot>) => {
                          const merged = { ...slot, ...patch };
                          if (merged.provider === 'deepseek') {
                            if (patch.model === 'deepseek-reasoner') {
                              merged.thinking = 'on';
                              merged.model = 'deepseek-reasoner';
                            } else if (patch.model === 'deepseek-chat') {
                              merged.thinking = 'off';
                              merged.model = 'deepseek-chat';
                            } else {
                              merged.thinking =
                                merged.thinking === 'on' || merged.thinking === 'high' ? 'on' : 'off';
                              merged.model =
                                merged.thinking === 'on' ? 'deepseek-reasoner' : 'deepseek-chat';
                            }
                          } else if (merged.model.startsWith('deepseek')) {
                            merged.model = 'gemini-helium';
                            merged.thinking = 'medium';
                          }
                          onUpdateSettings({
                            ...settings,
                            stepModelMatrix: {
                              ...settings.stepModelMatrix,
                              [step.key]: merged,
                            },
                          });
                        };
                        return (
                          <div
                            key={step.key}
                            className="rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#FAF5E8]/80 dark:bg-[#1A1A1A] oled:bg-[#141414] p-2.5 space-y-2 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="min-w-0 truncate font-medium text-[#2A2117] dark:text-[#F3F3F3]">
                                B{step.index} · {step.shortLabel}
                              </span>
                              <select
                                value={slot.provider}
                                onChange={(e) => updateSlot({ provider: e.target.value as AIProvider })}
                                className="min-h-[34px] shrink-0 px-2.5 rounded-lg border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F4ECD8] dark:bg-[#191E2A] oled:bg-[#212121] font-medium"
                              >
                                <option value="gemini">Gemini</option>
                                <option value="deepseek">DeepSeek</option>
                              </select>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <select
                                value={slot.model}
                                onChange={(e) => updateSlot({ model: e.target.value })}
                                className="min-h-[34px] px-2 rounded-lg border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F4ECD8] dark:bg-[#191E2A] oled:bg-[#212121] font-mono text-[11px]"
                              >
                                {slot.provider === 'gemini' ? (
                                  <>
                                    <option value="gemini-helium">gemini-helium</option>
                                    <option value="gemini-3.5-flash-lite">flash-lite</option>
                                  </>
                                ) : (
                                  <>
                                    <option value="deepseek-chat">deepseek-chat</option>
                                    <option value="deepseek-reasoner">deepseek-reasoner</option>
                                  </>
                                )}
                              </select>
                              <select
                                value={slot.thinking}
                                onChange={(e) => updateSlot({ thinking: e.target.value as ThinkingLevel })}
                                className="min-h-[34px] px-2 rounded-lg border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F4ECD8] dark:bg-[#191E2A] oled:bg-[#212121]"
                              >
                                {slot.provider === 'deepseek' ? (
                                  <>
                                    <option value="off">Suy luận: Tắt</option>
                                    <option value="on">Suy luận: Sâu</option>
                                  </>
                                ) : (
                                  <>
                                    <option value="off">Suy luận: Tắt</option>
                                    <option value="low">Suy luận: Nhẹ</option>
                                    <option value="medium">Suy luận: Vừa</option>
                                    <option value="high">Suy luận: Sâu</option>
                                  </>
                                )}
                              </select>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Thống kê Token & Mã đệm */}
                <div className="rounded-xl border sepia:border-[#DFD2B6] sepia:bg-[#F4ECD8]/50 dark:border-[#2F2F2F] dark:bg-[#171717] oled:bg-black p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 tabular-nums">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[#5D4E3B] dark:text-[#A6ADB9]">
                      <span className="font-semibold text-[#231B12] dark:text-[#F5F5F5]">
                        {telemetry.completedSteps}/7 bước
                      </span>
                      <span>·</span>
                      <span className="text-emerald-700 dark:text-emerald-400">
                        Đệm {telemetry.avgCacheHitPct}%
                      </span>
                      <span>·</span>
                      <span className="font-mono">
                        {telemetry.totalInputTokens.toLocaleString('vi-VN')} vào /{' '}
                        {telemetry.totalCachedTokens.toLocaleString('vi-VN')} đệm /{' '}
                        {telemetry.totalOutputTokens.toLocaleString('vi-VN')} ra
                      </span>
                      <span>·</span>
                      <span className="font-mono font-semibold text-[#9A6B26] dark:text-[#60A5FA]">
                        ${telemetry.totalCostUsd.toFixed(4)} ({formatVnd(telemetry.totalCostUsd)})
                      </span>
                    </div>
                    {compiledPreview.cacheGroup !== 'PURE_CODE' && (
                      <span className="px-1.5 py-0.5 rounded font-mono text-[10.5px] bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                        #{compiledPreview.prefixHash}
                      </span>
                    )}
                  </div>

                  {(activeRun?.step_logs.length ?? 0) > 0 && (
                    <div>
                      <button
                        type="button"
                        onClick={() => setShowStepTelemetry((v) => !v)}
                        className="text-[11px] text-[#9A6B26] dark:text-[#60A5FA] hover:underline cursor-pointer"
                      >
                        {showStepTelemetry
                          ? 'Ẩn chi tiết từng bước'
                          : `Xem chi tiết (${activeRun?.step_logs.length} bước)`}
                      </button>
                      {showStepTelemetry && activeRun && (
                        <div className="mt-2 pt-2 border-t sepia:border-[#DFD2B6] dark:border-[#1E222E] overflow-x-auto">
                          <table className="w-full text-left font-mono tabular-nums text-[10.5px]">
                            <thead className="text-[#6F5F4B] dark:text-[#9E9E9E] font-sans">
                              <tr>
                                <th className="py-1 pr-2">Bước</th>
                                <th className="py-1 pr-2">Đệm</th>
                                <th className="py-1 pr-2">Vào / Đệm / Ra</th>
                                <th className="py-1 text-right">Chi phí</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y sepia:divide-[#EAE0C8] dark:divide-[#1E222E]">
                              {activeRun.step_logs.map((log, i) => (
                                <tr key={`${log.step}-${i}`}>
                                  <td className="py-1 pr-2">{log.step.replace('step', 'B')}</td>
                                  <td className="py-1 pr-2 text-emerald-700 dark:text-emerald-400">
                                    {log.cache_hit_pct}%
                                  </td>
                                  <td className="py-1 pr-2">
                                    {log.input_tokens}/{log.cached_tokens}/{log.output_tokens}
                                  </td>
                                  <td className="py-1 text-right text-[#9A6B26] dark:text-[#60A5FA]">
                                    {formatVnd(log.est_cost_usd)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
            </div>,
            document.body,
          )}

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
                      {!isUser && msg.model && (
                        <div className="flex items-center justify-between gap-2 text-[10.5px] text-[#7D6C57] dark:text-[#858E9E]">
                          <span className="font-mono">{msg.model}</span>
                          {msg.isStreaming && (
                            <span className="inline-flex items-center gap-1 text-[#9A6B26] dark:text-[#60A5FA]">
                              <Loader2 className="w-3 h-3 animate-spin" />
                              Đang trả lời...
                            </span>
                          )}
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
                        setShowPromptModal(true);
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
                        setShowLoadedEntities(true);
                        setShowPromptModal(true);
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

      {/* Modal xem trước lệnh gửi AI */}
      {showPromptModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Xem trước nội dung lệnh gửi AI"
            onClick={() => setShowPromptModal(false)}
            className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-[2px] sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-2xl max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-3xl border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8] dark:border-[#333333] dark:bg-[#1A1A1A] oled:border-[#2E2E2E] oled:bg-[#111111] shadow-2xl overflow-hidden pb-safe animate-nf-sheet-up"
            >
              {/* Grab handle on mobile */}
              <div className="sm:hidden pt-2.5 pb-1 flex justify-center shrink-0">
                <span className="w-9 h-1 rounded-full sepia:bg-[#CBBBA0] dark:bg-[#2F3647] oled:bg-[#2A2F3D]" />
              </div>
              {/* Header gọn cho màn hình 375px */}
              <div className="px-3.5 sm:px-4 py-2.5 border-b sepia:border-[#E2D6BC] dark:border-[#2A2A2A] oled:border-[#242424] flex items-center justify-between gap-2 shrink-0">
                <div className="min-w-0 flex-1">
                  <h4 className="font-display text-xs sm:text-sm font-semibold text-[#231B12] dark:text-[#FFFFFF] truncate">
                    Xem lệnh AI · {selectedMeta?.shortLabel ?? selectedStep}
                  </h4>
                  <div className="text-[10.5px] font-mono tabular-nums text-[#6F5F4B] dark:text-[#A1A1AA] truncate">
                    T1 ~{compiledPreview.estimatedLayer1Tokens} · T2 ~
                    {compiledPreview.estimatedLayer2Tokens} · T3 ~
                    {compiledPreview.estimatedLayer3Tokens} (#{compiledPreview.prefixHash})
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={handleDownloadPrompt}
                    className="inline-flex items-center gap-1 min-h-[34px] px-2 sm:px-2.5 rounded-xl border sepia:border-[#D5C6A5] sepia:bg-[#F4ECD8] dark:border-[#2A3140] dark:bg-[#191E29] oled:border-[#2F2F2F] oled:bg-[#11131A] text-[#2A2117] dark:text-[#F3F3F3] text-[11px] font-medium whitespace-nowrap nf-tap cursor-pointer"
                    aria-label="Tải lệnh dưới dạng file .txt"
                  >
                    <Download className="w-3.5 h-3.5 sepia:text-[#C89B54] dark:text-[#60A5FA] shrink-0" />
                    <span>Tải .txt</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyPrompt()}
                    className="inline-flex items-center gap-1 min-h-[34px] px-2 sm:px-2.5 rounded-xl sepia:bg-[#C89B54] sepia:text-[#0E1014] dark:bg-[#3B82F6] dark:text-white text-[11px] font-semibold whitespace-nowrap nf-tap cursor-pointer"
                  >
                    {copiedPrompt ? <Check className="w-3.5 h-3.5 shrink-0" /> : <ClipboardCopy className="w-3.5 h-3.5 shrink-0" />}
                    <span>{copiedPrompt ? 'Đã chép' : 'Chép'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPromptModal(false)}
                    className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-xl text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                    aria-label="Đóng"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Body cuộn mượt */}
              <div className="flex-1 overflow-y-auto px-3 sm:px-4 pt-3 pb-8 space-y-3">
                {/* 1. Bảng Tóm Tắt & Cảnh Báo Nhanh (Pre-flight Checklist) */}
                <div className="rounded-2xl border sepia:border-[#DFD2B6] sepia:bg-[#F4ECD8]/70 dark:border-[#2F2F2F] dark:bg-[#0D1017] oled:border-[#2A2A2A] oled:bg-[#050608] p-3 space-y-2.5 text-xs">
                  {/* Cảnh báo tự động / Trạng thái xanh */}
                  {preflightWarnings.length === 0 ? (
                    <div className="flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-2 text-[11.5px] font-medium text-emerald-700 dark:text-emerald-300">
                      <ShieldCheck className="w-4 h-4 shrink-0" />
                      <span>Lệnh đầy đủ, chưa phát hiện thiếu sót</span>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {preflightWarnings.map((w, idx) => (
                        <div
                          key={idx}
                          className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-[11.5px] leading-snug ${
                            w.severity === 'red'
                              ? 'border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300'
                              : 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300 sepia:text-amber-900'
                          }`}
                        >
                          <div className="flex items-start gap-2 min-w-0">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span>{w.text}</span>
                          </div>
                          {w.action === 'enable_fog_of_war' && (
                            <button
                              type="button"
                              onClick={onToggleFogOfWar}
                              className="shrink-0 px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-semibold whitespace-nowrap nf-tap cursor-pointer"
                            >
                              Bật ngay
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Thẻ thông tin ngắn gọn */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="rounded-xl border sepia:border-[#E2D6BA] sepia:bg-[#FAF5E8] dark:border-[#1F2533] dark:bg-[#1A1A1A] oled:border-[#1C202B] oled:bg-[#141414] px-2.5 py-2 min-w-0">
                      <div className="text-[10px] text-[#6F5F4B] dark:text-[#A1A1AA]">Cụm nhịp đang nạp</div>
                      <div className="text-[11.5px] font-semibold font-mono text-[#231B12] dark:text-[#F5F5F5] line-clamp-2 break-words mt-0.5">
                        {compiledPreview.activeClusterId || 'Chưa xác định'}
                      </div>
                    </div>
                    <div className="rounded-xl border sepia:border-[#E2D6BA] sepia:bg-[#FAF5E8] dark:border-[#1F2533] dark:bg-[#1A1A1A] oled:border-[#1C202B] oled:bg-[#141414] px-2.5 py-2 min-w-0">
                      <div className="text-[10px] text-[#6F5F4B] dark:text-[#A1A1AA]">POV hiện tại</div>
                      <div className="text-[11.5px] font-semibold font-mono text-[#231B12] dark:text-[#F5F5F5] line-clamp-2 break-words mt-0.5">
                        {fow.povCode || 'Chưa chọn'}
                      </div>
                    </div>
                  </div>

                  {/* Hồ sơ & Luật đã nạp (hỗ trợ ghim / bỏ nạp trực tiếp) */}
                  {(() => {
                    const trace = compiledPreview.scannerTrace;
                    const traceItems = trace?.items ?? [];
                    const pinnedCodes = activeRun?.checkpoint_data.pinned_codex_codes ?? [];
                    const excludedCodes = activeRun?.checkpoint_data.excluded_codex_codes ?? [];
                    const pinnedUpper = new Set(pinnedCodes.map((c) => c.trim().toUpperCase()));
                    const excludedUpper = new Set(excludedCodes.map((c) => c.trim().toUpperCase()));
                    const loadedItems = trace
                      ? traceItems.map((it) => ({
                          code: it.code,
                          name: it.name,
                          reasonLabel:
                            it.reason === 'pinned'
                              ? 'Ghim tay'
                              : it.reason === 'always'
                                ? 'Luôn nạp'
                                : it.reason === 'outline'
                                  ? 'Dàn ý'
                                  : it.reason === 'linked'
                                    ? `Liên kết ← ${it.linkedFrom ?? ''}`
                                    : it.matchedTerm
                                      ? `Khớp: "${it.matchedTerm}"`
                                      : 'Khớp từ',
                          reason: it.reason,
                        }))
                      : fow.entityBlocks.map((blk) => ({
                          code: blk.entityCode,
                          name: blk.entityName || blk.entityCode,
                          reasonLabel: pinnedUpper.has(blk.entityCode.trim().toUpperCase())
                            ? 'Ghim tay'
                            : 'Đang nạp',
                          reason: pinnedUpper.has(blk.entityCode.trim().toUpperCase())
                            ? ('pinned' as const)
                            : ('outline' as const),
                        }));
                    const loadedUpperSet = new Set(loadedItems.map((i) => i.code.trim().toUpperCase()));
                    const droppedCount = trace?.droppedByBudget.length ?? 0;

                    const handleRemoveCode = (code: string) => {
                      if (!onUpdatePinnedCodex) return;
                      const upper = code.trim().toUpperCase();
                      const nextPinned = pinnedCodes.filter((c) => c.trim().toUpperCase() !== upper);
                      const nextExcluded = pinnedUpper.has(upper)
                        ? excludedCodes
                        : Array.from(new Set([...excludedCodes, upper]));
                      void onUpdatePinnedCodex(nextPinned, nextExcluded);
                    };

                    const handlePinCode = (code: string) => {
                      if (!onUpdatePinnedCodex) return;
                      const upper = code.trim().toUpperCase();
                      const nextPinned = pinnedUpper.has(upper)
                        ? pinnedCodes
                        : [...pinnedCodes, upper];
                      const nextExcluded = excludedCodes.filter((c) => c.trim().toUpperCase() !== upper);
                      void onUpdatePinnedCodex(nextPinned, nextExcluded);
                      setPinSearchQuery('');
                    };

                    const handleRestoreExcluded = () => {
                      if (!onUpdatePinnedCodex) return;
                      void onUpdatePinnedCodex(pinnedCodes, []);
                    };

                    const pinCandidates = codexEntries
                      .filter(
                        (c) =>
                          c.status !== 'archived' &&
                          c.category !== 'relationship' &&
                          c.code.trim().toUpperCase() !== 'REL_MATRIX' &&
                          !loadedUpperSet.has(c.code.trim().toUpperCase()) &&
                          (!pinSearchQuery.trim() ||
                            c.name.toLowerCase().includes(pinSearchQuery.trim().toLowerCase()) ||
                            c.code.toLowerCase().includes(pinSearchQuery.trim().toLowerCase())),
                      )
                      .slice(0, 10);

                    return (
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setShowLoadedEntities((v) => !v)}
                            className="flex-1 min-w-0 text-left flex items-center justify-between gap-2 rounded-xl border sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] dark:border-[#242B3A] dark:bg-[#141822] oled:border-[#202430] oled:bg-[#0C0E13] px-2.5 py-2 text-[11px] font-medium text-[#2A2117] dark:text-[#E5E0D5] nf-tap cursor-pointer"
                            aria-expanded={showLoadedEntities}
                          >
                            <span className="truncate whitespace-nowrap">
                              Hồ sơ &amp; Luật đã nạp ({loadedItems.length})
                            </span>
                            {showLoadedEntities ? (
                              <ChevronDown className="w-3.5 h-3.5 shrink-0 text-[#6F5F4B] dark:text-[#A1A1AA]" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5 shrink-0 text-[#6F5F4B] dark:text-[#A1A1AA]" />
                            )}
                          </button>
                          {onUpdatePinnedCodex && (
                            <button
                              type="button"
                              onClick={() => {
                                setShowLoadedEntities(true);
                                setShowPinPicker((v) => !v);
                              }}
                              className="shrink-0 inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-xl border sepia:border-[#C89B54]/45 sepia:bg-[#C89B54]/12 sepia:text-[#8C5E1A] dark:border-[#3B82F6]/45 dark:bg-[#3B82F6]/15 dark:text-[#60A5FA] text-[11px] font-semibold whitespace-nowrap nf-tap cursor-pointer"
                            >
                              <Pin className="w-3 h-3" />
                              <span>+ Ghim thẻ</span>
                            </button>
                          )}
                        </div>

                        {showLoadedEntities && (
                          <div className="space-y-2 rounded-xl border sepia:border-[#E2D6BA] sepia:bg-[#FAF5E8]/80 dark:border-[#1F2533] dark:bg-[#11151E] oled:border-[#1C202B] oled:bg-[#090B10] p-2">
                            {trace && (
                              <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-[#6F5F4B] dark:text-[#A1A1AA] px-0.5">
                                <span>Ngân sách Codex/Luật</span>
                                <span>
                                  ~{trace.totalEstimatedTokens}/{trace.budgetTokens} token
                                </span>
                              </div>
                            )}
                            {showPinPicker && onUpdatePinnedCodex && (
                              <div className="space-y-1.5 pb-2 border-b sepia:border-[#E2D6BA] dark:border-[#242B3A] oled:border-[#202430]">
                                <input
                                  value={pinSearchQuery}
                                  onChange={(e) => setPinSearchQuery(e.target.value)}
                                  placeholder="Tìm tên hoặc mã Codex/Luật để ghim..."
                                  className="w-full min-h-[36px] rounded-xl border sepia:border-[#DFD2B6] sepia:bg-[#F4ECD8] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] oled:border-[#2F2F2F] oled:bg-[#121212] px-2.5 text-[11.5px] text-[#2A2117] dark:text-[#F3F3F3]"
                                />
                                {pinCandidates.length > 0 ? (
                                  <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                                    {pinCandidates.map((c) => (
                                      <button
                                        key={c.id}
                                        type="button"
                                        onClick={() => handlePinCode(c.code)}
                                        className="inline-flex items-center gap-1 min-h-[30px] px-2 rounded-lg border sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#1E1E1E] oled:border-[#2F2F2F] oled:bg-[#141414] text-[10.5px] text-[#2A2117] dark:text-[#E5E5E5] nf-tap cursor-pointer"
                                      >
                                        <Plus className="w-3 h-3 sepia:text-[#8C5E1A] dark:text-[#60A5FA] shrink-0" />
                                        <span className="truncate max-w-[130px]">{c.name}</span>
                                        <span className="font-mono text-[9.5px] opacity-65">
                                          {c.code}
                                        </span>
                                      </button>
                                    ))}
                                  </div>
                                ) : (
                                  <div className="text-[10.5px] text-[#6F5F4B] dark:text-[#A1A1AA]">
                                    Không còn thẻ phù hợp để ghim.
                                  </div>
                                )}
                              </div>
                            )}

                            {loadedItems.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5 max-h-44 overflow-y-auto">
                                {loadedItems.map((it) => (
                                  <span
                                    key={it.code}
                                    className={`inline-flex items-center gap-1 pl-2 ${
                                      onUpdatePinnedCodex ? 'pr-1' : 'pr-2'
                                    } py-1 rounded-lg border text-[10.5px] ${
                                      it.reason === 'pinned'
                                        ? 'sepia:border-[#C89B54]/50 sepia:bg-[#C89B54]/14 sepia:text-[#6B450E] dark:border-[#3B82F6]/50 dark:bg-[#3B82F6]/18 dark:text-[#93C5FD]'
                                        : it.reason === 'always'
                                          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                                          : 'sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] dark:border-[#242B3A] dark:bg-[#141822] oled:border-[#202430] oled:bg-[#0C0E13] text-[#2A2117] dark:text-[#E5E0D5]'
                                    }`}
                                  >
                                    <span className="font-medium truncate max-w-[140px]">
                                      {it.name}
                                    </span>
                                    <span className="text-[9.5px] opacity-75 whitespace-nowrap">
                                      · {it.reasonLabel}
                                    </span>
                                    {onUpdatePinnedCodex && (
                                      <button
                                        type="button"
                                        onClick={() => handleRemoveCode(it.code)}
                                        className="w-5 h-5 rounded-md inline-flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer shrink-0"
                                        aria-label={`Bỏ nạp ${it.name}`}
                                        title={`Bỏ nạp ${it.name}`}
                                      >
                                        <X className="w-3 h-3" />
                                      </button>
                                    )}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <div className="text-[11px] text-[#6F5F4B] dark:text-[#A1A1AA] py-1">
                                Chưa có thẻ nào được nạp cho bước này.
                              </div>
                            )}

                            {(droppedCount > 0 || excludedUpper.size > 0) && (
                              <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t sepia:border-[#E2D6BA] dark:border-[#242B3A] oled:border-[#202430] text-[10.5px] text-[#6F5F4B] dark:text-[#A1A1AA]">
                                <div className="space-y-0.5 min-w-0">
                                  {droppedCount > 0 && (
                                    <div>
                                      Đã cắt {droppedCount} thẻ vượt ngân sách token:{' '}
                                      <span className="font-mono">
                                        {trace!.droppedByBudget.slice(0, 4).join(', ')}
                                        {droppedCount > 4 ? '…' : ''}
                                      </span>
                                    </div>
                                  )}
                                  {excludedUpper.size > 0 && (
                                    <div>
                                      Đang bỏ nạp {excludedUpper.size} thẻ:{' '}
                                      <span className="font-mono">
                                        {Array.from(excludedUpper).slice(0, 4).join(', ')}
                                        {excludedUpper.size > 4 ? '…' : ''}
                                      </span>
                                    </div>
                                  )}
                                </div>
                                {excludedUpper.size > 0 && onUpdatePinnedCodex && (
                                  <button
                                    type="button"
                                    onClick={handleRestoreExcluded}
                                    className="shrink-0 px-2 py-1 rounded-lg border sepia:border-[#C89B54]/45 sepia:text-[#8C5E1A] dark:border-[#3B82F6]/45 dark:text-[#60A5FA] font-medium whitespace-nowrap nf-tap cursor-pointer"
                                  >
                                    Khôi phục
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                {/* Bí mật đã che & Tường lửa */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5">
                  <div className="min-w-0">
                    {fow.strippedSecrets.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => setShowStrippedSecrets((v) => !v)}
                        className="w-full text-left flex items-center justify-between gap-2 rounded-xl border sepia:border-[#C89B54]/40 dark:border-[#3B82F6]/40 sepia:bg-[#C89B54]/10 dark:bg-[#3B82F6]/15 px-2.5 py-1.5 text-[11px] font-medium text-[#8C5E1A] dark:text-[#60A5FA] cursor-pointer"
                        aria-expanded={showStrippedSecrets}
                      >
                        <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                          <EyeOff className="w-3.5 h-3.5 shrink-0" />
                          <span>Bí mật đã che ({fow.strippedSecrets.length})</span>
                        </span>
                        {showStrippedSecrets ? (
                          <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                        )}
                      </button>
                    ) : (
                      <div className="flex items-center gap-1.5 rounded-xl border sepia:border-[#E2D6BA] dark:border-[#1F2533] px-2.5 py-1.5 text-[11px] text-[#6F5F4B] dark:text-[#A1A1AA]">
                        <EyeOff className="w-3.5 h-3.5 shrink-0 opacity-70" />
                        <span>Bí mật đã che (0)</span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 rounded-xl border sepia:border-[#E2D6BA] sepia:bg-[#FAF5E8]/70 dark:border-[#1F2533] dark:bg-[#1A1A1A] oled:border-[#1C202B] oled:bg-[#141414] px-2.5 py-1.5 text-[11px] text-[#5D4E3B] dark:text-[#A6ADB9] min-w-0">
                    <Lock className="w-3.5 h-3.5 shrink-0 sepia:text-[#C89B54] dark:text-[#60A5FA]" />
                    <span className="truncate">
                      Tường lửa: {compiledPreview.hardFirewallBlocked.length > 0 ? compiledPreview.hardFirewallBlocked.join(', ') : 'Không có'}
                    </span>
                  </div>
                </div>

                {/* Danh sách tên bí mật bị Fog-of-War lọc bỏ */}
                {showStrippedSecrets && fow.strippedSecrets.length > 0 && (
                  <div className="rounded-xl border border-[#C89B54]/30 sepia:bg-[#FAF5E8] dark:bg-[#11151E] oled:bg-[#090B10] p-2.5 space-y-1.5 max-h-36 overflow-y-auto">
                    {fow.strippedSecrets.map((sec, idx) => (
                      <div
                        key={`${sec.secretCode}-${idx}`}
                        className="text-[11px] leading-snug text-[#2A2117] dark:text-[#E5E0D5]"
                      >
                        <span className="font-mono font-semibold text-[#8C5E1A] dark:text-[#60A5FA] mr-1.5">
                          {sec.secretCode}
                        </span>
                        <span className="text-[#6F5F4B] dark:text-[#A1A1AA] mr-1">
                          ({sec.entityCode}):
                        </span>
                        <span>{sec.factSummary}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 2. Ô tìm kiếm từ khóa ngay trong lệnh */}
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 rounded-xl border sepia:border-[#D5C6A5] sepia:bg-[#F4ECD8]/80 dark:border-[#262C3B] dark:bg-[#0D1017] oled:border-[#2E2E2E] oled:bg-[#050608] px-2.5 h-9 sepia:focus-within:border-[#C89B54] dark:focus-within:border-[#525252]">
                  <Search className="w-3.5 h-3.5 text-[#8E7D67] dark:text-[#8E8E8E] shrink-0" />
                  <input
                    type="text"
                    value={promptSearchQuery}
                    onChange={(e) => setPromptSearchQuery(e.target.value)}
                    placeholder="Tìm từ khóa nhanh trong lệnh..."
                    className="flex-1 min-w-0 bg-transparent text-xs text-[#231B12] dark:text-[#F5F5F5] placeholder:text-[#8E7D67] dark:placeholder:text-[#8E8E8E] focus:outline-none"
                    aria-label="Tìm từ khóa trong lệnh AI"
                  />
                  {promptSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setPromptSearchQuery('')}
                      className="p-1 rounded-lg text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                      aria-label="Xóa từ khóa tìm kiếm"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {promptSearchStats.query && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 text-[11px]">
                    {promptSearchStats.total === 0 ? (
                      <span className="font-medium text-emerald-700 dark:text-emerald-400">
                        Không tìm thấy — an toàn
                      </span>
                    ) : (
                      <span className="font-medium text-amber-700 dark:text-amber-300 sepia:text-amber-900">
                        Tìm thấy {promptSearchStats.total} lần: {promptSearchStats.summaryParts.join(', ')}
                      </span>
                    )}
                    {promptSearchStats.total > 0 && (
                      <button
                        type="button"
                        onClick={() => setPromptOnlyMatchingLines((v) => !v)}
                        className="px-2 py-0.5 rounded-lg border sepia:border-[#D5C6A5] dark:border-[#2A3140] text-[10.5px] font-medium text-[#5D4E3B] dark:text-[#D4D4D8] sepia:hover:border-[#C89B54] dark:hover:border-[#4A4A4A] cursor-pointer"
                      >
                        {promptOnlyMatchingLines ? 'Chỉ dòng khớp ✓' : 'Đang hiện toàn bộ'}
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* 3. Thanh điều khiển Mở tất cả / Thu gọn */}
              <div className="flex items-center justify-between gap-2 px-0.5">
                <span className="text-[11px] font-medium text-[#6F5F4B] dark:text-[#A1A1AA]">
                  Nội dung lệnh ({promptLayers.length} khối)
                </span>
                <button
                  type="button"
                  onClick={toggleAllPromptLayers}
                  className="text-[11px] font-semibold text-[#9A6B26] dark:text-[#60A5FA] hover:underline cursor-pointer"
                >
                  {allPromptLayersExpanded ? 'Thu gọn tất cả' : 'Mở tất cả'}
                </button>
              </div>

              {/* 4. 4 khối Accordion gập/mở */}
              <div className="space-y-2 pb-1">
                {promptLayers.map((layer) => {
                  const matchCount = promptSearchStats.byLayer[layer.key];
                  const isSearching = Boolean(promptSearchStats.query);
                  const isOpen = isSearching
                    ? matchCount > 0 || expandedPromptLayers[layer.key]
                    : expandedPromptLayers[layer.key];
                  const toggleLayer = () =>
                    setExpandedPromptLayers((prev) => ({
                      ...prev,
                      [layer.key]: !prev[layer.key],
                    }));

                  const matchingLines =
                    isSearching && promptOnlyMatchingLines
                      ? layer.content
                          .split('\n')
                          .map((line, idx) => ({ line, lineNo: idx + 1 }))
                          .filter(({ line }) =>
                            line.toLowerCase().includes(promptSearchStats.query.toLowerCase()),
                          )
                      : null;

                  return (
                    <div
                      key={layer.key}
                      className={`rounded-2xl border overflow-hidden transition-colors ${
                        isSearching && matchCount > 0
                          ? 'border-amber-500/50 sepia:bg-[#FAF5E8] dark:bg-[#11151E] oled:bg-[#080A0E]'
                          : 'sepia:border-[#DFD2B6] sepia:bg-[#F7F1E1] dark:border-[#2F2F2F] dark:bg-[#0E121B] oled:border-[#2A2A2A] oled:bg-[#06070A]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={toggleLayer}
                        className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                        aria-expanded={isOpen}
                      >
                        <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
                          <span className="text-[11.5px] font-semibold text-[#231B12] dark:text-[#F5F5F5]">
                            {layer.label}
                          </span>
                          {typeof layer.tokens === 'number' && (
                            <span className="text-[10.5px] font-mono tabular-nums text-[#6F5F4B] dark:text-[#A1A1AA]">
                              (~{layer.tokens} tok)
                            </span>
                          )}
                          {isSearching && matchCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded-md bg-amber-500/20 text-[10px] font-mono font-semibold text-amber-800 dark:text-amber-300 sepia:text-amber-900">
                              {matchCount} khớp
                            </span>
                          )}
                        </div>
                        {isOpen ? (
                          <ChevronDown className="w-4 h-4 shrink-0 text-[#6F5F4B] dark:text-[#A1A1AA]" />
                        ) : (
                          <ChevronRight className="w-4 h-4 shrink-0 text-[#6F5F4B] dark:text-[#A1A1AA]" />
                        )}
                      </button>

                      {isOpen && (
                        <div className="px-3 pb-3 pt-2 border-t sepia:border-[#E5D9BF]/80 dark:border-[#1E2432] oled:border-[#242424] max-h-72 overflow-y-auto">
                          {!layer.content.trim() ? (
                            <div className="text-[11px] italic text-[#8E7D67] dark:text-[#8E8E8E]">
                              (Trống)
                            </div>
                          ) : matchingLines ? (
                            matchingLines.length > 0 ? (
                              <div className="space-y-1 font-mono text-[11px] leading-relaxed text-[#2A2117] dark:text-[#E5E0D5]">
                                {matchingLines.map((item) => (
                                  <div
                                    key={item.lineNo}
                                    className="flex gap-2 whitespace-pre-wrap break-words"
                                  >
                                    <span className="text-[#8E7D67] dark:text-[#8E8E8E] select-none shrink-0 tabular-nums">
                                      L{item.lineNo}:
                                    </span>
                                    <span className="min-w-0">
                                      {renderHighlightedText(item.line, promptSearchStats.query)}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <div className="text-[11px] italic text-[#8E7D67] dark:text-[#8E8E8E]">
                                Không có dòng khớp trong tầng này.
                              </div>
                            )
                          ) : (
                            <pre className="whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-[#2A2117] dark:text-[#E5E0D5]">
                              {isSearching
                                ? renderHighlightedText(layer.content, promptSearchStats.query)
                                : layer.content}
                            </pre>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
          </div>,
          document.body,
        )}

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
