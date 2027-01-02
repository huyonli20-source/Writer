import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { StreamingStepState } from '../components/sheets/AgentStudioView';
import { computeBridgeExcerpt, countWords } from '../engines/tier1Linter';
import type { StorageAdapter } from '../storage/StorageAdapter';
import type {
  ArcOutlineRecord,
  ChapterRecord,
  CodexEntry,
  KnowledgeMatrixEntry,
  ProjectRecord,
  RpgStateRecord,
  RuleDocRecord,
  StudioSettings,
} from '../types/database';
import type {
  AppliedHardPatchSpan,
  InteractiveSoftFixCard,
  PipelineRunMode,
  PipelineRunRecord,
  PipelineStepKey,
} from '../types/pipeline';
import { createUuid } from '../utils/uuid';

export interface UsePipelineControllerParams {
  adapterRef: MutableRefObject<StorageAdapter | null>;
  project: ProjectRecord | null;
  activeChapter: ChapterRecord | null;
  chapters: ChapterRecord[];
  activeArc: ArcOutlineRecord | null;
  ruleDocs: RuleDocRecord[];
  codexEntries: CodexEntry[];
  knowledgeMatrix: KnowledgeMatrixEntry[];
  activeRpgState: RpgStateRecord | null;
  settings: StudioSettings;
  pipelineRuns: PipelineRunRecord[];
  setPipelineRuns: Dispatch<SetStateAction<PipelineRunRecord[]>>;
  setChapters: Dispatch<SetStateAction<ChapterRecord[]>>;
  persistChapter: (updated: ChapterRecord) => Promise<void>;
  showToast: (msg: string) => void;
}

export interface UsePipelineControllerResult {
  activeRun: PipelineRunRecord | null;
  isPipelineRunning: boolean;
  streamingState: StreamingStepState | null;
  upsertRun: (run: PipelineRunRecord) => void;
  abortActivePipeline: () => void;
  handleRunSingleStep: (
    stepKey: PipelineStepKey,
    sceneNo?: number,
    userNote?: string,
  ) => Promise<void>;
  handleRunOrResume: (userNote?: string) => Promise<void>;
  handlePasteExternalOutput: (stepKey: PipelineStepKey, pastedText: string) => Promise<void>;
  handlePauseRun: () => void;
  handleResetRun: () => Promise<void>;
  handleUndoHardPatch: (span: AppliedHardPatchSpan) => Promise<void>;
  handleRespondSoftFix: (
    card: InteractiveSoftFixCard,
    decision: 'accepted' | 'rejected',
  ) => Promise<void>;
  handleAcceptAllSoftFixes: () => Promise<void>;
  handleSelectCluster: (clusterId: string) => Promise<void>;
  handleUpdatePinnedCodex: (pinnedCodes: string[], excludedCodes: string[]) => Promise<void>;
  handleSyncRunMode: (mode: PipelineRunMode) => Promise<void>;
}

function buildPendingBaseRun(
  projectId: string,
  chapterNum: number,
  mode: PipelineRunMode,
): PipelineRunRecord {
  return {
    id: createUuid(),
    project_id: projectId,
    chapter_num: chapterNum,
    mode,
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
}

export function usePipelineController({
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
}: UsePipelineControllerParams): UsePipelineControllerResult {
  const [isPipelineRunning, setIsPipelineRunning] = useState(false);
  const [streamingState, setStreamingState] = useState<StreamingStepState | null>(null);
  const streamPendingRef = useRef<StreamingStepState | null>(null);
  const streamFlushTimerRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const activeRun = useMemo(() => {
    if (!activeChapter) return null;
    return (
      pipelineRuns
        .filter((r) => r.chapter_num === activeChapter.chapter_num)
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0] ?? null
    );
  }, [pipelineRuns, activeChapter]);

  const upsertRun = useCallback(
    (run: PipelineRunRecord) => {
      setPipelineRuns((prev) => {
        const exists = prev.some((r) => r.id === run.id);
        return exists ? prev.map((r) => (r.id === run.id ? run : r)) : [run, ...prev];
      });
    },
    [setPipelineRuns],
  );

  const resetStreamBuffer = useCallback(() => {
    if (streamFlushTimerRef.current !== null) {
      window.clearTimeout(streamFlushTimerRef.current);
      streamFlushTimerRef.current = null;
    }
    streamPendingRef.current = null;
    setStreamingState(null);
  }, []);

  const abortActivePipeline = useCallback(() => {
    abortRef.current?.abort();
    setIsPipelineRunning(false);
    resetStreamBuffer();
  }, [resetStreamBuffer]);

  // Clean up any active stream abort controller and pending flush timer on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (streamFlushTimerRef.current !== null) {
        window.clearTimeout(streamFlushTimerRef.current);
        streamFlushTimerRef.current = null;
      }
    };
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

  const ensureRunForChapter = useCallback(async (): Promise<PipelineRunRecord | null> => {
    if (!project || !activeChapter || !adapterRef.current) return null;
    if (activeRun) return activeRun;
    const { createPipelineRun } = await import('../engines/pipelineEngine');
    const created = createPipelineRun(
      project.id,
      activeChapter.chapter_num,
      settings.pipelineMode,
    );
    await adapterRef.current.savePipelineRun(created);
    upsertRun(created);
    return created;
  }, [adapterRef, project, activeChapter, activeRun, settings.pipelineMode, upsertRun]);

  // Step 6 Per-Span Undo for soft-green Hard Fixes
  const handleUndoHardPatch = useCallback(
    async (span: AppliedHardPatchSpan) => {
      if (!activeChapter || !activeRun || !adapterRef.current) return;
      const { undoHardPatchSpan } = await import('../engines/codePatcher');
      const currentText = activeChapter.human_final_draft || '';
      const restoredText = undoHardPatchSpan(currentText, span);
      if (restoredText === currentText) {
        showToast(
          `Không tìm thấy vị trí bản vá "${span.before}" để hoàn tác (văn bản đã thay đổi).`,
        );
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
    [adapterRef, activeChapter, activeRun, persistChapter, upsertRun, showToast],
  );

  // Step 6 Interactive Soft Fix Accept/Reject (0 Tokens)
  const handleRespondSoftFix = useCallback(
    async (card: InteractiveSoftFixCard, decision: 'accepted' | 'rejected') => {
      if (!activeChapter || !activeRun || !adapterRef.current) return;
      if (decision === 'accepted') {
        const { applySoftFixCard } = await import('../engines/codePatcher');
        const res = applySoftFixCard(activeChapter.human_final_draft || '', card);
        if (!res.applied) {
          showToast(
            `Không tìm thấy nguyên văn trích dẫn cho gợi ý ${card.badge} (có thể đã được sửa ở bước trước).`,
          );
          return;
        }
        const aiBase = activeChapter.ai_clean_draft || '';
        const aiRes = aiBase ? applySoftFixCard(aiBase, card) : null;
        await persistChapter({
          ...activeChapter,
          human_final_draft: res.patchedText,
          ai_clean_draft: aiRes?.applied ? aiRes.patchedText : activeChapter.ai_clean_draft,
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
      showToast(
        decision === 'accepted'
          ? `Đã áp dụng gợi ý ${card.badge} (0 tốn phí).`
          : `Đã bỏ qua gợi ý ${card.badge}.`,
      );
    },
    [adapterRef, activeChapter, activeRun, persistChapter, upsertRun, showToast],
  );

  const handleAcceptAllSoftFixes = useCallback(async () => {
    if (!activeChapter || !activeRun || !adapterRef.current) return;
    const { applyAllSoftFixCards } = await import('../engines/codePatcher');
    const cards = activeRun.checkpoint_data.soft_fix_cards ?? [];
    const res = applyAllSoftFixCards(activeChapter.human_final_draft || '', cards);
    const aiBase = activeChapter.ai_clean_draft || '';
    const aiRes = aiBase ? applyAllSoftFixCards(aiBase, cards) : null;
    await persistChapter({
      ...activeChapter,
      human_final_draft: res.patchedText,
      ai_clean_draft: aiRes && aiRes.appliedCount > 0 ? aiRes.patchedText : activeChapter.ai_clean_draft,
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
  }, [adapterRef, activeChapter, activeRun, persistChapter, upsertRun, showToast]);

  const handleRunSingleStep = useCallback(
    async (stepKey: PipelineStepKey, sceneNo?: number, userNote?: string) => {
      if (!project || !activeChapter || !adapterRef.current) return;
      const run = await ensureRunForChapter();
      if (!run) return;

      const controller = new AbortController();
      abortRef.current = controller;
      setIsPipelineRunning(true);
      resetStreamBuffer();
      const initialStream: StreamingStepState = {
        stepKey,
        thinking: '',
        text: '',
        phase: 'thinking',
      };
      streamPendingRef.current = initialStream;
      setStreamingState(initialStream);
      try {
        const { executePipelineStep } = await import('../engines/pipelineEngine');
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
      adapterRef,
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
      setChapters,
      setPipelineRuns,
      showToast,
      resetStreamBuffer,
      queueStreamChunk,
    ],
  );

  const handleRunOrResume = useCallback(
    async (userNote?: string) => {
      if (!project || !activeChapter || !adapterRef.current) return;
      const initialRun = await ensureRunForChapter();
      if (!initialRun) return;

      const controller = new AbortController();
      abortRef.current = controller;
      setIsPipelineRunning(true);

      try {
        const { executePipelineStep, ORDERED_STEP_KEYS } = await import(
          '../engines/pipelineEngine'
        );
        let currentRun: PipelineRunRecord = initialRun;
        let workingChapter: ChapterRecord = activeChapter;
        let pendingUserNote = userNote;
        let stepToRun: PipelineStepKey | null =
          ORDERED_STEP_KEYS.find(
            (k) => currentRun.checkpoint_data.step_statuses[k] !== 'completed',
          ) ?? null;

        while (stepToRun && !controller.signal.aborted) {
          const runningKey = stepToRun;
          resetStreamBuffer();
          const initialStream: StreamingStepState = {
            stepKey: runningKey,
            thinking: '',
            text: '',
            phase: 'thinking',
          };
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
    },
    [
      adapterRef,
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
      setChapters,
      setPipelineRuns,
      showToast,
      resetStreamBuffer,
      queueStreamChunk,
    ],
  );

  // Section 5.1 Hybrid Manual Paste-Back handler
  const handlePasteExternalOutput = useCallback(
    async (stepKey: PipelineStepKey, pastedText: string) => {
      if (!project || !activeChapter || !adapterRef.current) return;
      const run = await ensureRunForChapter();
      if (!run) return;
      const { commitExternalStepOutput } = await import('../engines/pipelineEngine');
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
      adapterRef,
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
    const { createPipelineRun } = await import('../engines/pipelineEngine');
    const fresh = createPipelineRun(
      project.id,
      activeChapter.chapter_num,
      settings.pipelineMode,
    );
    await adapterRef.current.savePipelineRun(fresh);
    upsertRun(fresh);
    showToast('Đã khởi tạo lại lượt chạy quy trình mới.');
  }, [adapterRef, project, activeChapter, settings.pipelineMode, upsertRun, showToast]);

  const handleSelectCluster = useCallback(
    async (clusterId: string) => {
      if (!adapterRef.current || !project || !activeChapter) return;
      const baseRun =
        activeRun ??
        buildPendingBaseRun(project.id, activeChapter.chapter_num, settings.pipelineMode);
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
    },
    [adapterRef, project, activeChapter, activeRun, settings.pipelineMode, upsertRun, showToast],
  );

  const handleUpdatePinnedCodex = useCallback(
    async (pinnedCodes: string[], excludedCodes: string[]) => {
      if (!adapterRef.current || !project || !activeChapter) return;
      const baseRun =
        activeRun ??
        buildPendingBaseRun(project.id, activeChapter.chapter_num, settings.pipelineMode);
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
    },
    [adapterRef, project, activeChapter, activeRun, settings.pipelineMode, upsertRun],
  );

  const handleSyncRunMode = useCallback(
    async (mode: PipelineRunMode) => {
      if (activeRun && activeRun.mode !== mode && adapterRef.current) {
        const updatedRun: PipelineRunRecord = {
          ...activeRun,
          mode,
          updated_at: new Date().toISOString(),
        };
        await adapterRef.current.savePipelineRun(updatedRun);
        upsertRun(updatedRun);
      }
    },
    [adapterRef, activeRun, upsertRun],
  );

  return {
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
  };
}
