import React, { lazy, Suspense, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  ClipboardCopy,
  Download,
  Edit3,
  Eye,
  Flame,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  Search,
  Sparkles,
  Square,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';
import { ChapterFindReplaceBar } from './ChapterFindReplaceBar';
import { ChapterReferencePanel } from './ChapterReferencePanel';
import { LintMarkerRail } from './LintMarkerRail';
import { WritingAccessoryBar, type QuickCharacterChip } from './WritingAccessoryBar';
import { useVietnameseSpeech } from '../../hooks/useVietnameseSpeech';
import { useVirtualKeyboardOpen } from '../../hooks/useVirtualKeyboardOpen';
import { formatForPublish } from '../../utils/publishFormat';
import {
  findCodexSpansInText,
  type CodexHighlightSpan,
} from '../../utils/codexHighlighter';
import type { EditorSelectionRange } from './InlineQuickEditBar';
import {
  findTextOccurrences,
  getWordGoalStatus,
  replaceAllOccurrences,
  replaceOccurrenceAt,
} from '../../utils/editorHelpers';
import type {
  ArcOutlineRecord,
  ChapterRecord,
  CodexEntry,
  KnowledgeMatrixEntry,
  ProjectRecord,
  ReaderFont,
  ReaderFontSize,
  RpgStateRecord,
  RuleDocRecord,
  StudioSettings,
} from '../../types/database';
import type { LintMatch, Tier1LintReport } from '../../types/linter';
import type { InteractiveSoftFixCard, PipelineStepLog } from '../../types/pipeline';

export { formatForPublish };

const InlineLintPopup = lazy(() =>
  import('./InlineLintPopup').then((m) => ({ default: m.InlineLintPopup })),
);
const InlineQuickEditBar = lazy(() =>
  import('./InlineQuickEditBar').then((m) => ({ default: m.InlineQuickEditBar })),
);
const CodexQuickPeekSheet = lazy(() =>
  import('./CodexQuickPeekSheet').then((m) => ({ default: m.CodexQuickPeekSheet })),
);

interface AdjacentChapterLink {
  id: string;
  chapter_num: number;
  title: string;
}

interface ManuscriptEditorProps {
  project: ProjectRecord;
  chapter: ChapterRecord;
  arc: ArcOutlineRecord | undefined;
  povCharacter: CodexEntry | undefined;
  rpgState: RpgStateRecord | null;
  lintReport: Tier1LintReport;
  readerFont: ReaderFont;
  readerFontSize: ReaderFontSize;
  wordCountMin?: number;
  wordCountMax?: number;
  onChangeContent: (nextContent: string, targetChapterId?: string) => void;
  onApplySingleFix: (match: LintMatch, replacement: string) => Promise<void>;
  onApplyAllDeterministicFixes: () => Promise<void>;
  onScrollDirectionChange: (hideTopBar: boolean) => void;
  onOpenAgentSheet: () => void;
  onOpenReviewSheet: () => void;
  onOpenBannedWordsTab?: () => void;
  onOpenCodexRpg: () => void;
  onSaveDefaultSuggestion?: (match: LintMatch, replacement: string) => void | Promise<void>;
  onIgnoreLintTermForChapter?: (term: string) => void | Promise<void>;
  onDisableLintTermGlobally?: (term: string) => void | Promise<void>;
  onRenameChapter?: (chapterId: string, newTitle: string) => void | Promise<void>;
  onExtractDeltaFromDraft?: () => void | Promise<void>;
  isExtractingDelta?: boolean;
  focusedLintMatchId?: string | null;
  onClearFocusedLintMatch?: () => void;
  prevChapter?: AdjacentChapterLink | null;
  nextChapter?: AdjacentChapterLink | null;
  onSelectChapter?: (chapterId: string) => void;
  focusMode?: boolean;
  onFocusModeChange?: (active: boolean) => void;
  hasBottomNav?: boolean;
  quickCharacters?: QuickCharacterChip[];
  settings?: StudioSettings;
  ruleDocs?: RuleDocRecord[];
  codexEntries?: CodexEntry[];
  knowledgeMatrix?: KnowledgeMatrixEntry[];
  allChapters?: ChapterRecord[];
  rpgStates?: RpgStateRecord[];
  isRpgEnabled?: boolean;
  onEnsureFullChapters?: () => void;
  onOpenCodexInVault?: () => void;
  currentStreak?: number;
  onOpenStreak?: () => void;
  onOpenExportStudio?: () => void;
  pendingSoftFixCards?: InteractiveSoftFixCard[];
  onInlineEditTelemetryLog?: (log: PipelineStepLog) => void;
}

const TONE_LABELS: Record<string, string> = {
  tone_1: 'Tông 1 · Đời thường & Hài bựa',
  tone_2: 'Tông 2 · Chế tạo & Suy luận',
  tone_3: 'Tông 3 · Chiến đấu & Sinh tử',
  tone_4: 'Tông 4 · Tình cảm tinh tế',
};

const CHAPTER_STATUS_LABELS: Record<string, string> = {
  drafting: 'Đang viết',
  reviewing: 'Đang duyệt',
  locked: 'Đã khóa sổ',
};

const EDITOR_MODE_STORAGE_KEY = 'novelforge_editor_mode_v1';

function readSavedEditorMode(): 'lint' | 'write' {
  try {
    const saved = localStorage.getItem(EDITOR_MODE_STORAGE_KEY);
    if (saved === 'write' || saved === 'lint') return saved;
  } catch {
    // Ignore storage errors
  }
  return 'lint';
}

const FONT_SIZE_CLASS: Record<ReaderFontSize, string> = {
  16: 'text-[16px]',
  17: 'text-[17px]',
  18: 'text-[18px]',
  19: 'text-[19px]',
};

export const ManuscriptEditor: React.FC<ManuscriptEditorProps> = ({
  project,
  chapter,
  arc,
  povCharacter,
  rpgState,
  lintReport,
  readerFont,
  readerFontSize,
  wordCountMin = 1500,
  wordCountMax = 2000,
  onChangeContent,
  onApplySingleFix,
  onApplyAllDeterministicFixes,
  onScrollDirectionChange,
  onOpenAgentSheet,
  onOpenReviewSheet,
  onOpenBannedWordsTab,
  onOpenCodexRpg,
  onSaveDefaultSuggestion,
  onIgnoreLintTermForChapter,
  onDisableLintTermGlobally,
  onRenameChapter,
  onExtractDeltaFromDraft,
  isExtractingDelta = false,
  focusedLintMatchId,
  onClearFocusedLintMatch,
  prevChapter,
  nextChapter,
  onSelectChapter,
  focusMode: controlledFocusMode,
  onFocusModeChange,
  hasBottomNav = false,
  quickCharacters = [],
  settings,
  ruleDocs = [],
  codexEntries = [],
  knowledgeMatrix = [],
  allChapters = [],
  rpgStates = [],
  isRpgEnabled = false,
  onEnsureFullChapters,
  onOpenCodexInVault,
  currentStreak = 0,
  onOpenStreak,
  onOpenExportStudio,
  pendingSoftFixCards = [],
  onInlineEditTelemetryLog,
}) => {
  const [canvasMode, setCanvasMode] = useState<'lint' | 'write'>(readSavedEditorMode);
  const [internalFocusMode, setInternalFocusMode] = useState(false);
  const focusMode = controlledFocusMode ?? internalFocusMode;
  const setFocusMode = (next: boolean) => {
    setInternalFocusMode(next);
    onFocusModeChange?.(next);
  };
  const [refDrawerOpen, setRefDrawerOpen] = useState(false);
  const [isTextareaFocused, setIsTextareaFocused] = useState(false);
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const [selectionRange, setSelectionRange] = useState<EditorSelectionRange | null>(null);
  const [codexPeekEnabled, setCodexPeekEnabled] = useState(false);
  const [codexPeekEntryId, setCodexPeekEntryId] = useState<string | null>(null);
  const [copiedPublish, setCopiedPublish] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [findReplacement, setFindReplacement] = useState('');
  const [findCaseSensitive, setFindCaseSensitive] = useState(false);
  const [findAccentInsensitive, setFindAccentInsensitive] = useState(false);
  const [activeMatchIndex, setActiveMatchIndex] = useState(0);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const pendingScrollRestoreRef = useRef<number | null>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const onScrollDirectionChangeRef = useRef(onScrollDirectionChange);
  onScrollDirectionChangeRef.current = onScrollDirectionChange;
  const wordGoal = useMemo(
    () => getWordGoalStatus(lintReport.wordCount, wordCountMin, wordCountMax),
    [lintReport.wordCount, wordCountMin, wordCountMax],
  );

  const selectCanvasMode = (nextMode: 'lint' | 'write') => {
    if (nextMode !== canvasMode && scrollContainerRef.current) {
      pendingScrollRestoreRef.current = scrollContainerRef.current.scrollTop;
    }
    if (nextMode === 'lint') {
      setSelectionRange(null);
    } else {
      setCodexPeekEntryId(null);
    }
    setCanvasMode(nextMode);
    try {
      localStorage.setItem(EDITOR_MODE_STORAGE_KEY, nextMode);
    } catch {
      // Ignore storage errors
    }
  };

  const scrollToLintMatch = (matchId: string) => {
    setCanvasMode('lint');
    setSelectedMatchId(matchId);
    window.requestAnimationFrame(() => {
      const escaped =
        typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
          ? CSS.escape(matchId)
          : matchId.replace(/"/g, '\\"');
      const el = document.querySelector(`[data-lint-id="${escaped}"]`);
      if (el instanceof HTMLElement) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
  };

  useEffect(() => {
    if (!focusedLintMatchId) return;
    setFocusMode(false);
    setRefDrawerOpen(false);
    scrollToLintMatch(focusedLintMatchId);
    onClearFocusedLintMatch?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusedLintMatchId, onClearFocusedLintMatch]);

  useEffect(() => {
    if (!refDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setRefDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [refDrawerOpen]);

  useEffect(() => {
    if (!focusMode || refDrawerOpen || moreMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFocusMode(false);
        lastHiddenRef.current = false;
        onScrollDirectionChangeRef.current(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [focusMode, refDrawerOpen, moreMenuOpen]);

  useEffect(() => {
    if (!moreMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreMenuOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [moreMenuOpen]);
  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [redoStack, setRedoStack] = useState<string[]>([]);
  const [localDraft, setLocalDraft] = useState<string>(chapter.human_final_draft || '');
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const lastScrollY = useRef(0);
  const lastHiddenRef = useRef<boolean | null>(null);
  const scrollRafRef = useRef<number | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const lastUndoAtRef = useRef<number>(0);
  const commitTimerRef = useRef<number | null>(null);
  const pendingDraftRef = useRef<string | null>(null);
  const pendingChapterIdRef = useRef<string | null>(null);
  const lastCommittedRef = useRef<string>(chapter.human_final_draft || '');
  const onChangeContentRef = useRef(onChangeContent);
  onChangeContentRef.current = onChangeContent;

  const isKeyboardOpen = useVirtualKeyboardOpen(canvasMode === 'write' && isTextareaFocused);

  const flushPendingDraft = () => {
    if (commitTimerRef.current !== null) {
      window.clearTimeout(commitTimerRef.current);
      commitTimerRef.current = null;
    }
    if (pendingDraftRef.current !== null) {
      const textToCommit = pendingDraftRef.current;
      const targetChapterId = pendingChapterIdRef.current ?? undefined;
      pendingDraftRef.current = null;
      pendingChapterIdRef.current = null;
      lastCommittedRef.current = textToCommit;
      onChangeContentRef.current(textToCommit, targetChapterId);
    }
  };
  const flushPendingDraftRef = useRef(flushPendingDraft);
  flushPendingDraftRef.current = flushPendingDraft;

  const enterFocusMode = () => {
    flushPendingDraft();
    setMoreMenuOpen(false);
    setRefDrawerOpen(false);
    setSelectedMatchId(null);
    setCanvasMode('write');
    setFocusMode(true);
    lastHiddenRef.current = true;
    onScrollDirectionChangeRef.current(true);
    window.requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
  };

  const exitFocusMode = () => {
    setFocusMode(false);
    lastHiddenRef.current = false;
    onScrollDirectionChangeRef.current(false);
  };

  const prevFocusModeRef = useRef(focusMode);
  useEffect(() => {
    const wasFocused = prevFocusModeRef.current;
    prevFocusModeRef.current = focusMode;
    if (!wasFocused && focusMode) {
      flushPendingDraftRef.current();
      setMoreMenuOpen(false);
      setRefDrawerOpen(false);
      setSelectedMatchId(null);
      setCanvasMode('write');
      lastHiddenRef.current = true;
      onScrollDirectionChangeRef.current(true);
      window.requestAnimationFrame(() => {
        textareaRef.current?.focus();
      });
    } else if (wasFocused && !focusMode) {
      lastHiddenRef.current = false;
      onScrollDirectionChangeRef.current(false);
    }
  }, [focusMode]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushPendingDraftRef.current();
      }
    };
    const onFreeze = () => {
      flushPendingDraftRef.current();
    };
    const onPageHide = () => {
      flushPendingDraftRef.current();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    document.addEventListener('freeze', onFreeze);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      document.removeEventListener('freeze', onFreeze);
      window.removeEventListener('pagehide', onPageHide);
      flushPendingDraftRef.current();
      onScrollDirectionChangeRef.current(false);
      if (scrollRafRef.current !== null) {
        cancelAnimationFrame(scrollRafRef.current);
      }
    };
  }, []);

  // Sync external updates (e.g. AI commit, 1-tap lint fix, undo hard patch) into localDraft
  useEffect(() => {
    const incoming = chapter.human_final_draft || '';
    if (incoming !== lastCommittedRef.current) {
      if (commitTimerRef.current !== null) {
        window.clearTimeout(commitTimerRef.current);
        commitTimerRef.current = null;
      }
      pendingDraftRef.current = null;
      pendingChapterIdRef.current = null;
      lastCommittedRef.current = incoming;
      setLocalDraft(incoming);
    }
  }, [chapter.human_final_draft]);

  // Reset undo/redo and stop TTS when switching chapter (flush pending edits for previous chapter first)
  useEffect(() => {
    if (pendingDraftRef.current !== null && pendingChapterIdRef.current !== chapter.id) {
      flushPendingDraft();
    } else if (commitTimerRef.current !== null) {
      window.clearTimeout(commitTimerRef.current);
      commitTimerRef.current = null;
    }
    const incoming = chapter.human_final_draft || '';
    lastCommittedRef.current = incoming;
    setLocalDraft(incoming);
    setUndoStack([]);
    setRedoStack([]);
    setIsEditingTitle(false);
    setActiveMatchIndex(0);
    setFindOpen(false);
    setSelectionRange(null);
    setCodexPeekEntryId(null);
    lastUndoAtRef.current = 0;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapter.id]);

  const selectedMatch = useMemo(
    () => lintReport.matches.find((m) => m.id === selectedMatchId) ?? null,
    [lintReport.matches, selectedMatchId],
  );

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    if (focusMode) return;
    const y = e.currentTarget.scrollTop;
    if (scrollRafRef.current !== null) return;
    scrollRafRef.current = requestAnimationFrame(() => {
      scrollRafRef.current = null;
      let nextHidden = lastHiddenRef.current;
      if (y > 56 && y > lastScrollY.current + 10) {
        nextHidden = true;
      } else if (y < lastScrollY.current - 10 || y <= 36) {
        nextHidden = false;
      }
      lastScrollY.current = y;
      if (nextHidden !== null && nextHidden !== lastHiddenRef.current) {
        lastHiddenRef.current = nextHidden;
        onScrollDirectionChange(nextHidden);
      }
    });
  };

  const manuscriptText = localDraft;

  const findMatches = useMemo(
    () =>
      findTextOccurrences(manuscriptText, findQuery, {
        caseSensitive: findCaseSensitive,
        accentInsensitive: findAccentInsensitive,
      }),
    [manuscriptText, findQuery, findCaseSensitive, findAccentInsensitive],
  );

  useEffect(() => {
    if (findMatches.length === 0) {
      setActiveMatchIndex(0);
    } else if (activeMatchIndex >= findMatches.length) {
      setActiveMatchIndex(0);
    }
  }, [findMatches.length, activeMatchIndex]);

  const openFindBar = () => {
    setMoreMenuOpen(false);
    setFindOpen(true);
    if (canvasMode === 'lint') {
      selectCanvasMode('write');
      setSelectedMatchId(null);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        openFindBar();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canvasMode]);

  const focusMatchInTextarea = (match: { start: number; end: number }) => {
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(match.start, match.end);
      const container = scrollContainerRef.current;
      if (container && manuscriptText.length > 0) {
        const ratio = match.start / Math.max(1, manuscriptText.length);
        const approxY = el.offsetTop + el.scrollHeight * ratio;
        container.scrollTo({
          top: Math.max(0, approxY - container.clientHeight * 0.35),
          behavior: 'smooth',
        });
      }
    });
  };

  const handleFindNext = () => {
    if (findMatches.length === 0) return;
    const nextIdx = (activeMatchIndex + 1) % findMatches.length;
    setActiveMatchIndex(nextIdx);
    focusMatchInTextarea(findMatches[nextIdx]);
  };

  const handleFindPrev = () => {
    if (findMatches.length === 0) return;
    const prevIdx = (activeMatchIndex - 1 + findMatches.length) % findMatches.length;
    setActiveMatchIndex(prevIdx);
    focusMatchInTextarea(findMatches[prevIdx]);
  };

  const handleReplaceCurrent = () => {
    if (findMatches.length === 0) return;
    const safeIdx = Math.min(activeMatchIndex, findMatches.length - 1);
    const match = findMatches[safeIdx];
    const nextText = replaceOccurrenceAt(manuscriptText, match, findReplacement);
    if (nextText !== manuscriptText) {
      handleEditorChange(nextText, true);
    }
  };

  const handleReplaceAll = () => {
    if (findMatches.length === 0 || !findQuery) return;
    const res = replaceAllOccurrences(manuscriptText, findQuery, findReplacement, {
      caseSensitive: findCaseSensitive,
      accentInsensitive: findAccentInsensitive,
    });
    if (res.count > 0 && res.text !== manuscriptText) {
      handleEditorChange(res.text, true);
      setActiveMatchIndex(0);
    }
  };

  const deferredLintReport = useDeferredValue(lintReport);
  const deferredCodexEntries = useDeferredValue(codexEntries);

  const codexSpans = useMemo<CodexHighlightSpan[]>(() => {
    if (canvasMode !== 'lint' || !codexPeekEnabled || deferredCodexEntries.length === 0) {
      return [];
    }
    const lintBaseText = chapter.human_final_draft || '';
    if (!lintBaseText) return [];
    const excludedRanges = deferredLintReport.matches.map((m) => ({
      start: m.start,
      end: m.end,
    }));
    return findCodexSpansInText(lintBaseText, deferredCodexEntries, excludedRanges);
  }, [canvasMode, codexPeekEnabled, chapter.human_final_draft, deferredCodexEntries, deferredLintReport.matches]);

  const codexPeekEntry = useMemo(
    () => (codexPeekEntryId ? codexEntries.find((e) => e.id === codexPeekEntryId) ?? null : null),
    [codexEntries, codexPeekEntryId],
  );

  const syncTextareaSelection = (el: HTMLTextAreaElement | null) => {
    if (!el || canvasMode !== 'write') return;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    if (end - start >= 4) {
      const text = el.value.slice(start, end);
      if (text.trim().length >= 4) {
        setSelectionRange((prev) =>
          prev && prev.start === start && prev.end === end && prev.text === text
            ? prev
            : { start, end, text },
        );
        return;
      }
    }
    setSelectionRange((prev) => (prev === null ? prev : null));
  };

  useEffect(() => {
    if (canvasMode !== 'write' || !isTextareaFocused) return;
    const handleSelectionChange = () => {
      const el = textareaRef.current;
      if (!el || document.activeElement !== el) return;
      syncTextareaSelection(el);
    };
    document.addEventListener('selectionchange', handleSelectionChange);
    return () => {
      document.removeEventListener('selectionchange', handleSelectionChange);
    };
  }, [canvasMode, isTextareaFocused]);

  const handleAcceptInlineSuggestion = (
    range: EditorSelectionRange,
    suggestedText: string,
  ) => {
    const base = pendingDraftRef.current ?? manuscriptText;
    let start = range.start;
    let end = range.end;
    if (base.slice(start, end) !== range.text) {
      const foundIdx = base.indexOf(range.text);
      if (foundIdx >= 0) {
        start = foundIdx;
        end = foundIdx + range.text.length;
      } else {
        return;
      }
    }
    const nextText = `${base.slice(0, start)}${suggestedText}${base.slice(end)}`;
    handleEditorChange(nextText, true);
    setSelectionRange(null);
  };

  const handleOpenCodexPeek = (entryId: string) => {
    setSelectedMatchId(null);
    setCodexPeekEntryId(entryId);
    onEnsureFullChapters?.();
  };

  const renderTextWithTts = (
    text: string,
    segStart: number,
    keyPrefix: string,
  ): React.ReactNode => {
    const segEnd = segStart + text.length;
    if (
      ttsSpeaking &&
      activeTtsChunk &&
      segEnd > activeTtsChunk.start &&
      segStart < activeTtsChunk.end
    ) {
      const localStart = Math.max(0, activeTtsChunk.start - segStart);
      const localEnd = Math.min(text.length, activeTtsChunk.end - segStart);
      return (
        <React.Fragment key={keyPrefix}>
          {text.slice(0, localStart)}
          <mark className="rounded px-0.5 sepia:bg-[#C89B54]/24 sepia:text-[#231B12] dark:bg-[#3B82F6]/24 dark:text-[#F3F3F3] oled:bg-[#3B82F6]/28 oled:text-[#F0EEE9]">
            {text.slice(localStart, localEnd)}
          </mark>
          {text.slice(localEnd)}
        </React.Fragment>
      );
    }
    return <React.Fragment key={keyPrefix}>{text}</React.Fragment>;
  };

  const renderedSegments = useMemo(() => {
    const lintBaseText = chapter.human_final_draft || '';
    if (deferredLintReport.matches.length === 0) {
      return [
        { type: 'text' as const, value: lintBaseText, start: 0, end: lintBaseText.length, key: 'plain-0' },
      ];
    }

    const parts: Array<
      | { type: 'text'; value: string; start: number; end: number; key: string }
      | { type: 'match'; match: LintMatch; key: string }
    > = [];
    let cursor = 0;

    for (const match of deferredLintReport.matches) {
      if (
        match.start < cursor ||
        match.end > lintBaseText.length ||
        lintBaseText.slice(match.start, match.end) !== match.matchedText
      ) {
        continue;
      }
      if (match.start > cursor) {
        parts.push({
          type: 'text',
          value: lintBaseText.slice(cursor, match.start),
          start: cursor,
          end: match.start,
          key: `t-${cursor}`,
        });
      }
      parts.push({ type: 'match', match, key: match.id });
      cursor = match.end;
    }

    if (cursor < lintBaseText.length) {
      parts.push({
        type: 'text',
        value: lintBaseText.slice(cursor),
        start: cursor,
        end: lintBaseText.length,
        key: `t-${cursor}`,
      });
    }
    return parts;
  }, [chapter.human_final_draft, deferredLintReport.matches]);

  const handleTapReplacement = async (match: LintMatch, replacement: string) => {
    await onApplySingleFix(match, replacement);
    setSelectedMatchId(null);
  };

  const pushUndoSnapshot = (prevText: string, nextText: string, force = false) => {
    const now = Date.now();
    const isLargeChange = Math.abs(nextText.length - prevText.length) > 20;
    const shouldPush =
      force || undoStack.length === 0 || isLargeChange || now - lastUndoAtRef.current >= 1000;
    if (!shouldPush) return;
    lastUndoAtRef.current = now;
    setUndoStack((prev) => (prev[prev.length - 1] === prevText ? prev : [...prev.slice(-29), prevText]));
    setRedoStack([]);
  };

  const scheduleCommit = (nextText: string) => {
    pendingDraftRef.current = nextText;
    pendingChapterIdRef.current = chapter.id;
    if (commitTimerRef.current !== null) {
      window.clearTimeout(commitTimerRef.current);
    }
    commitTimerRef.current = window.setTimeout(() => {
      commitTimerRef.current = null;
      if (pendingDraftRef.current !== null) {
        const textToCommit = pendingDraftRef.current;
        const targetChapterId = pendingChapterIdRef.current ?? undefined;
        pendingDraftRef.current = null;
        pendingChapterIdRef.current = null;
        lastCommittedRef.current = textToCommit;
        onChangeContentRef.current(textToCommit, targetChapterId);
      }
    }, 250);
  };

  const handleEditorChange = (nextText: string, forceUndo = false) => {
    pushUndoSnapshot(manuscriptText, nextText, forceUndo);
    setLocalDraft(nextText);
    scheduleCommit(nextText);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((st) => st.slice(0, -1));
    setRedoStack((st) => [...st.slice(-29), manuscriptText]);
    setLocalDraft(prev);
    pendingDraftRef.current = prev;
    pendingChapterIdRef.current = chapter.id;
    flushPendingDraft();
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((st) => st.slice(0, -1));
    setUndoStack((st) => [...st.slice(-29), manuscriptText]);
    setLocalDraft(next);
    pendingDraftRef.current = next;
    pendingChapterIdRef.current = chapter.id;
    flushPendingDraft();
  };

  const handleQuickInsert = (before: string, after = '') => {
    const el = textareaRef.current;
    if (!el) {
      handleEditorChange(`${manuscriptText}${before}${after}`, true);
      return;
    }
    const start = el.selectionStart ?? manuscriptText.length;
    const end = el.selectionEnd ?? manuscriptText.length;
    const selected = manuscriptText.slice(start, end);
    const inserted = `${before}${selected}${after}`;
    const nextText = `${manuscriptText.slice(0, start)}${inserted}${manuscriptText.slice(end)}`;
    handleEditorChange(nextText, true);
    const cursorPos = selected ? start + inserted.length : start + before.length;
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(cursorPos, cursorPos);
    });
  };

  const handleInsertSmartText = (rawText: string) => {
    const clean = rawText.trim();
    if (!clean) return;
    const el = textareaRef.current;
    const baseText = pendingDraftRef.current ?? manuscriptText;
    if (!el) {
      const needsSpace = baseText.length > 0 && !/[\s"“(\[]$/.test(baseText);
      handleEditorChange(`${baseText}${needsSpace ? ' ' : ''}${clean}`, true);
      return;
    }
    const start = el.selectionStart ?? baseText.length;
    const end = el.selectionEnd ?? baseText.length;
    const charBefore = start > 0 ? baseText[start - 1] : '';
    const needsLeadingSpace = start > 0 && !/[\s"“(\[]/.test(charBefore);
    const inserted = `${needsLeadingSpace ? ' ' : ''}${clean}`;
    const nextText = `${baseText.slice(0, start)}${inserted}${baseText.slice(end)}`;
    handleEditorChange(nextText, true);
    const cursorPos = start + inserted.length;
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(cursorPos, cursorPos);
    });
  };

  const {
    sttSupported,
    isListening,
    interimTranscript,
    sttError,
    toggleListening,
    ttsSpeaking,
    ttsRate,
    cycleTtsRate,
    activeTtsChunk,
    toggleTts,
    stopTts,
  } = useVietnameseSpeech({
    chapterId: chapter.id,
    onFinalTranscript: handleInsertSmartText,
  });

  const handleToggleTts = () => {
    flushPendingDraft();
    toggleTts(manuscriptText);
  };

  const handleEditActiveTtsChunk = () => {
    if (!activeTtsChunk) return;
    const target = { start: activeTtsChunk.start, end: activeTtsChunk.end };
    stopTts();
    selectCanvasMode('write');
    setSelectedMatchId(null);
    focusMatchInTextarea(target);
  };

  const lastTextLengthRef = useRef(0);
  const lastResizeModeRef = useRef(canvasMode);
  const lastResizeFontSizeRef = useRef(readerFontSize);
  const lastResizeChapterIdRef = useRef(chapter.id);
  const resizeRafRef = useRef<number | null>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) {
      if (pendingScrollRestoreRef.current !== null) {
        const savedTop = pendingScrollRestoreRef.current;
        pendingScrollRestoreRef.current = null;
        requestAnimationFrame(() => {
          if (scrollContainerRef.current) {
            scrollContainerRef.current.scrollTop = savedTop;
          }
        });
      }
      return;
    }

    const needsShrinkMeasure =
      chapter.id !== lastResizeChapterIdRef.current ||
      canvasMode !== lastResizeModeRef.current ||
      readerFontSize !== lastResizeFontSizeRef.current ||
      manuscriptText.length < lastTextLengthRef.current;

    lastTextLengthRef.current = manuscriptText.length;
    lastResizeModeRef.current = canvasMode;
    lastResizeFontSizeRef.current = readerFontSize;
    lastResizeChapterIdRef.current = chapter.id;

    if (resizeRafRef.current !== null) {
      cancelAnimationFrame(resizeRafRef.current);
    }

    resizeRafRef.current = requestAnimationFrame(() => {
      resizeRafRef.current = null;
      const target = textareaRef.current;
      if (!target) return;
      const minH = Math.round(window.innerHeight * 0.72);
      if (needsShrinkMeasure) {
        const scrollParent =
          scrollContainerRef.current ??
          (target.closest('.overflow-y-auto') as HTMLElement | null);
        const prevScrollTop =
          pendingScrollRestoreRef.current ?? scrollParent?.scrollTop ?? window.scrollY;
        pendingScrollRestoreRef.current = null;
        target.style.height = 'auto';
        target.style.height = `${Math.max(target.scrollHeight, minH)}px`;
        if (scrollParent) {
          scrollParent.scrollTop = prevScrollTop;
        } else {
          window.scrollTo({ top: prevScrollTop });
        }
      } else if (target.scrollHeight > target.clientHeight + 2 || target.clientHeight < minH) {
        target.style.height = `${Math.max(target.scrollHeight, minH)}px`;
        if (pendingScrollRestoreRef.current !== null && scrollContainerRef.current) {
          scrollContainerRef.current.scrollTop = pendingScrollRestoreRef.current;
          pendingScrollRestoreRef.current = null;
        }
      } else if (pendingScrollRestoreRef.current !== null && scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = pendingScrollRestoreRef.current;
        pendingScrollRestoreRef.current = null;
      }
    });

    return () => {
      if (resizeRafRef.current !== null) {
        cancelAnimationFrame(resizeRafRef.current);
        resizeRafRef.current = null;
      }
    };
  }, [manuscriptText, chapter.id, canvasMode, readerFontSize]);

  const handleCopyPublish = async () => {
    flushPendingDraft();
    const formatted = formatForPublish(chapter.chapter_num, chapter.title, manuscriptText);
    try {
      await navigator.clipboard.writeText(formatted);
      setCopiedPublish(true);
      setTimeout(() => setCopiedPublish(false), 1800);
    } catch {
      // Clipboard blocked fallback ignored
    }
  };

  const toneLabel = TONE_LABELS[chapter.outline_json?.tone ?? 'tone_2'] ?? chapter.outline_json?.tone;
  const proseTypographyClass = `${
    readerFont === 'serif' ? 'font-reader-serif' : 'font-reader-sans'
  } ${FONT_SIZE_CLASS[readerFontSize]} leading-[1.75]`;

  return (
    <div
      ref={scrollContainerRef}
      onScroll={handleScroll}
      className={`h-[100dvh] overflow-y-auto px-4 sm:px-6 lg:px-10 ${
        focusMode ? '' : 'pt-14'
      } ${
        isKeyboardOpen
          ? 'pb-24'
          : hasBottomNav && !focusMode
            ? 'pb-[calc(env(safe-area-inset-bottom,0px)+5.5rem)] lg:pb-10'
            : 'pb-10'
      }`}
    >
      {/* Floating Focus Mode Exit Pill */}
      {focusMode && (
        <div className="fixed top-[calc(env(safe-area-inset-top)+0.65rem)] right-3 z-40 inline-flex items-center gap-1.5 rounded-full border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8]/98 dark:border-[#333333] dark:bg-[#1A1A1A]/98 oled:border-[#2F2F2F] oled:bg-[#141414]/98 shadow-lg pl-3 pr-1 py-0.5 animate-nf-fade-in">
          <span
            title={wordGoal.label}
            className="inline-flex items-center gap-1.5 text-[11px] font-mono tabular-nums text-[#6F5F4B] dark:text-[#A1A1AA] whitespace-nowrap"
          >
            <span
              aria-hidden="true"
              className={`w-2 h-2 rounded-full shrink-0 ${
                wordGoal.state === 'optimal'
                  ? 'bg-emerald-500'
                  : wordGoal.state === 'over'
                    ? 'bg-amber-500'
                    : wordGoal.state === 'below'
                      ? 'sepia:bg-[#C89B54] dark:bg-[#3B82F6]'
                      : 'sepia:bg-[#CBBBA0] dark:bg-[#52525B]'
              }`}
            />
            {lintReport.wordCount.toLocaleString('vi-VN')} chữ
          </span>
          <button
            type="button"
            onClick={exitFocusMode}
            className="inline-flex items-center gap-1 min-h-[44px] px-3 rounded-full sepia:bg-[#C89B54]/16 sepia:text-[#8C5E1A] dark:bg-[#2A2A2A] dark:text-[#60A5FA] oled:bg-[#212121] oled:text-[#60A5FA] text-xs font-semibold whitespace-nowrap nf-tap cursor-pointer"
            aria-label="Thoát chế độ tập trung"
          >
            <Minimize2 className="w-3.5 h-3.5 shrink-0" />
            <span>Thoát tập trung</span>
          </button>
        </div>
      )}

      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Main 95% Viewport Distraction-Free Manuscript Canvas */}
        <article
          className={`${
            focusMode ? 'lg:col-span-12 pt-[calc(env(safe-area-inset-top,0px)+4.5rem)]' : 'lg:col-span-8'
          } max-w-[68ch] w-full mx-auto space-y-4`}
        >
          {/* Quiet Editorial Chapter Header (hidden in Focus Mode) */}
          {!focusMode && (
            <header className="pt-1.5 pb-2.5 border-b sepia:border-[#E2D6BC]/80 dark:border-[#242424] oled:border-[#212121] space-y-2.5">
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11.5px] text-[#6F5F4B] dark:text-[#9E9E9E]">
                <span className="font-medium text-[#8C5E1A]/90 dark:text-[#60A5FA]/90">
                  {arc ? `${arc.arc_code} ${arc.era}` : chapter.arc_code}
                </span>
                <span aria-hidden="true" className="opacity-50">·</span>
                <span>{povCharacter?.name ?? (chapter.outline_json?.pov_code || 'Chưa chọn')}</span>
                <span aria-hidden="true" className="opacity-50">·</span>
                <span className="truncate">{toneLabel}</span>
                <span aria-hidden="true" className="opacity-50">·</span>
                <span>{CHAPTER_STATUS_LABELS[chapter.status] ?? chapter.status}</span>
                <span aria-hidden="true" className="opacity-50">·</span>
                {onOpenStreak ? (
                  <button
                    type="button"
                    onClick={onOpenStreak}
                    aria-label="Mở chuỗi ngày viết"
                    className={`inline-flex items-center gap-1 font-mono tabular-nums font-medium cursor-pointer hover:underline ${
                      wordGoal.state === 'optimal'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : wordGoal.state === 'over'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-[#6F5F4B] dark:text-[#A1A1AA]'
                    }`}
                  >
                    <span>{wordGoal.label}</span>
                    {currentStreak > 0 && (
                      <span className="inline-flex items-center gap-0.5 text-[10.5px] sepia:text-[#8C5E1A] dark:text-amber-400">
                        <Flame className="w-3 h-3 shrink-0" />
                        {currentStreak} ngày
                      </span>
                    )}
                  </button>
                ) : (
                  <span
                    className={`font-mono tabular-nums font-medium ${
                      wordGoal.state === 'optimal'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : wordGoal.state === 'over'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-[#6F5F4B] dark:text-[#A1A1AA]'
                    }`}
                  >
                    {wordGoal.label}
                  </span>
                )}
              </div>

              {(() => {
                const cleanTitle = (chapter.title || '')
                  .trim()
                  .replace(/^chương\s*\d+\s*[:.\-—]?\s*/i, '')
                  .trim();
                const commitTitle = () => {
                  setIsEditingTitle(false);
                  if (onRenameChapter) {
                    void onRenameChapter(chapter.id, titleDraft);
                  }
                };
                if (isEditingTitle && onRenameChapter) {
                  return (
                    <div className="flex items-center gap-2">
                      <span className="font-display text-xl sm:text-3xl font-semibold tracking-tight text-[#8E5E1E] dark:text-[#60A5FA] shrink-0">
                        Chương {chapter.chapter_num}:
                      </span>
                      <input
                        autoFocus
                        type="text"
                        value={titleDraft}
                        onChange={(e) => setTitleDraft(e.target.value)}
                        onBlur={commitTitle}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            commitTitle();
                          } else if (e.key === 'Escape') {
                            setIsEditingTitle(false);
                          }
                        }}
                        placeholder="Nhập tên chương..."
                        aria-label="Đổi tên chương"
                        className="flex-1 min-w-0 font-display text-xl sm:text-3xl font-semibold tracking-tight leading-snug bg-transparent border-b-2 sepia:border-[#C89B54] dark:border-[#3B82F6] text-[#231B12] dark:text-[#F3F3F3] oled:text-[#F0EEE9] focus:outline-none py-0.5"
                      />
                    </div>
                  );
                }
                return (
                  <h1
                    onClick={() => {
                      if (!onRenameChapter) return;
                      setTitleDraft(cleanTitle);
                      setIsEditingTitle(true);
                    }}
                    title={onRenameChapter ? 'Chạm để đổi tên chương' : undefined}
                    className={`group flex items-baseline gap-2 font-display text-xl sm:text-3xl font-semibold tracking-tight leading-snug text-[#231B12] dark:text-[#F3F3F3] oled:text-[#F0EEE9] ${
                      onRenameChapter ? 'cursor-pointer' : ''
                    }`}
                  >
                    <span>
                      {cleanTitle
                        ? `Chương ${chapter.chapter_num}: ${cleanTitle}`
                        : `Chương ${chapter.chapter_num}`}
                    </span>
                    {onRenameChapter && (
                      <Edit3 className="w-3.5 h-3.5 shrink-0 text-[#96836B] dark:text-[#6B7280] opacity-50 group-hover:opacity-100 group-focus-visible:opacity-100 sepia:group-hover:text-[#8C5E1A] dark:group-hover:text-[#60A5FA] transition-all" />
                    )}
                  </h1>
                );
              })()}

              {/* Segmented Mode Control + Mobile Quick Reference + Overflow Utility Menu (single row on mobile) */}
              <div className="flex items-center justify-between gap-2 pt-0.5">
                {/* Sleek iOS/Bear Segmented Control */}
                <div className="flex-1 min-w-0 grid grid-cols-2 p-0.5 rounded-xl sepia:bg-[#EBE0C7]/85 dark:bg-[#212121] oled:bg-[#0B0D12] border sepia:border-[#DFD2B6]/80 dark:border-[#2A2A2A] oled:border-[#181B24]">
                  <button
                    type="button"
                    onClick={() => {
                      flushPendingDraft();
                      selectCanvasMode('lint');
                      setIsTextareaFocused(false);
                    }}
                    className={`inline-flex items-center justify-center gap-1.5 px-2.5 min-h-[42px] rounded-[10px] text-xs font-semibold nf-tap whitespace-nowrap cursor-pointer transition-colors ${
                      canvasMode === 'lint'
                        ? 'sepia:bg-[#FAF5E8] sepia:text-[#2A2117] dark:bg-[#202533] dark:text-[#F3F3F3] oled:text-[#F0EEE9] oled:bg-[#171A24] shadow-xs'
                        : 'text-[#6F5F4B] dark:text-[#A1A1AA]'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5 shrink-0" />
                    <span>Quét từ cấm</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      selectCanvasMode('write');
                      setSelectedMatchId(null);
                    }}
                    className={`inline-flex items-center justify-center gap-1.5 px-2.5 min-h-[42px] rounded-[10px] text-xs font-semibold nf-tap whitespace-nowrap cursor-pointer transition-colors ${
                      canvasMode === 'write'
                        ? 'sepia:bg-[#FAF5E8] sepia:text-[#2A2117] dark:bg-[#202533] dark:text-[#F3F3F3] oled:text-[#F0EEE9] oled:bg-[#171A24] shadow-xs'
                        : 'text-[#6F5F4B] dark:text-[#A1A1AA]'
                    }`}
                  >
                    <Edit3 className="w-3.5 h-3.5 shrink-0" />
                    <span>Khung viết</span>
                  </button>
                </div>

                {/* Mobile/Tablet Quick Reference Drawer Trigger */}
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    setRefDrawerOpen(true);
                  }}
                  className="lg:hidden relative min-h-[44px] min-w-[44px] shrink-0 flex items-center justify-center rounded-xl border sepia:border-[#DFD2B6]/80 sepia:bg-transparent dark:border-[#2A2A2A] dark:bg-transparent oled:border-[#181B24] oled:bg-transparent text-[#5D4E3B] dark:text-[#9CA3AF] hover:bg-black/5 dark:hover:bg-white/5 nf-tap cursor-pointer transition-colors"
                  aria-label="Mở tham chiếu nhanh chương"
                  aria-expanded={refDrawerOpen}
                >
                  <BookOpen className="w-[18px] h-[18px]" />
                  {lintReport.matches.length > 0 && (
                    <span
                      aria-hidden="true"
                      className="absolute top-2 right-2 w-2 h-2 rounded-full bg-red-500 ring-2 sepia:ring-[#F4ECD8] dark:ring-[#141414] oled:ring-black"
                    />
                  )}
                </button>

                {/* Overflow Utility Menu (⋯): Focus Mode + TTS Proofread + Speed + Chép đăng */}
                <div className="relative shrink-0" ref={moreMenuRef}>
                  <button
                    type="button"
                    onClick={() => setMoreMenuOpen((v) => !v)}
                    className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border nf-tap cursor-pointer transition-colors ${
                      moreMenuOpen || ttsSpeaking
                        ? 'border-[#C89B54]/70 sepia:bg-[#C89B54]/14 dark:bg-[#3B82F6]/18 text-[#8C5E1A] dark:text-[#60A5FA]'
                        : 'sepia:border-[#DFD2B6]/80 sepia:bg-transparent dark:border-[#2A2A2A] dark:bg-transparent oled:border-[#181B24] oled:bg-transparent text-[#5D4E3B] dark:text-[#9CA3AF] hover:bg-black/5 dark:hover:bg-white/5'
                    }`}
                    aria-label="Tiện ích chương: Chế độ tập trung, Nghe duyệt, Tốc độ, Chép đăng"
                    aria-expanded={moreMenuOpen}
                  >
                    {ttsSpeaking ? (
                      <Volume2 className="w-4 h-4 animate-pulse" />
                    ) : (
                      <MoreHorizontal className="w-5 h-5" />
                    )}
                  </button>

                  {moreMenuOpen && (
                    <div
                      role="menu"
                      aria-label="Tiện ích chương"
                      className="absolute right-0 top-[52px] w-56 rounded-2xl border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8] dark:border-[#333333] dark:bg-[#212121] oled:border-[#2F2F2F] oled:bg-[#141414] shadow-2xl p-2 space-y-1.5 z-40 animate-nf-fade-in"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={enterFocusMode}
                        className="w-full min-h-[44px] px-3 rounded-xl flex items-center gap-2.5 text-xs font-medium text-[#2A2117] dark:text-[#F3F3F3] hover:bg-black/5 dark:hover:bg-white/5 nf-tap cursor-pointer"
                      >
                        <Maximize2 className="w-4 h-4 shrink-0 sepia:text-[#8C5E1A] dark:text-[#60A5FA]" />
                        <span className="whitespace-nowrap">Chế độ tập trung</span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={openFindBar}
                        className="w-full min-h-[44px] px-3 rounded-xl flex items-center gap-2.5 text-xs font-medium text-[#2A2117] dark:text-[#F3F3F3] hover:bg-black/5 dark:hover:bg-white/5 nf-tap cursor-pointer"
                      >
                        <Search className="w-4 h-4 shrink-0 sepia:text-[#8C5E1A] dark:text-[#60A5FA]" />
                        <span className="whitespace-nowrap">Tìm &amp; thay thế</span>
                      </button>

                      <div className="h-px sepia:bg-[#E7DCC3] dark:bg-[#2E2E2E] oled:bg-[#242424] my-1" />

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          handleToggleTts();
                        }}
                        className={`w-full min-h-[44px] px-3 rounded-xl flex items-center justify-between gap-2.5 text-xs font-medium nf-tap cursor-pointer ${
                          ttsSpeaking
                            ? 'sepia:bg-[#C89B54]/18 dark:bg-[#3B82F6]/22 text-[#8C5E1A] dark:text-[#60A5FA]'
                            : 'text-[#2A2117] dark:text-[#F3F3F3] hover:bg-black/5 dark:hover:bg-white/5'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2.5">
                          {ttsSpeaking ? (
                            <Square className="w-4 h-4 shrink-0" />
                          ) : (
                            <Volume2 className="w-4 h-4 shrink-0" />
                          )}
                          <span>{ttsSpeaking ? 'Dừng đọc' : 'Nghe duyệt'}</span>
                        </span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={cycleTtsRate}
                        className="w-full min-h-[44px] px-3 rounded-xl flex items-center justify-between gap-2.5 text-xs font-medium text-[#2A2117] dark:text-[#F3F3F3] hover:bg-black/5 dark:hover:bg-white/5 nf-tap cursor-pointer"
                      >
                        <span>Tốc độ đọc</span>
                        <span className="font-mono text-[11px] px-2 py-0.5 rounded-lg border sepia:border-[#D5C6A5] sepia:bg-[#F4ECD8] dark:border-[#2B3242] dark:bg-[#262626] oled:bg-[#212121] text-[#8C5E1A] dark:text-[#60A5FA]">
                          {ttsRate}x
                        </span>
                      </button>

                      <div className="h-px sepia:bg-[#E7DCC3] dark:bg-[#2E2E2E] oled:bg-[#242424] my-1" />

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          handleCopyPublish();
                          setMoreMenuOpen(false);
                        }}
                        className="w-full min-h-[44px] px-3 rounded-xl flex items-center gap-2.5 text-xs font-medium text-[#2A2117] dark:text-[#F3F3F3] hover:bg-black/5 dark:hover:bg-white/5 nf-tap cursor-pointer"
                      >
                        {copiedPublish ? (
                          <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                        ) : (
                          <ClipboardCopy className="w-4 h-4 shrink-0" />
                        )}
                        <span>{copiedPublish ? 'Đã chép sạch' : 'Chép đăng'}</span>
                      </button>

                      {onOpenExportStudio && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMoreMenuOpen(false);
                            onOpenExportStudio();
                          }}
                          className="w-full min-h-[44px] px-3 rounded-xl flex items-center gap-2.5 text-xs font-medium text-[#2A2117] dark:text-[#F3F3F3] hover:bg-black/5 dark:hover:bg-white/5 nf-tap cursor-pointer"
                        >
                          <Download className="w-4 h-4 shrink-0 sepia:text-[#8C5E1A] dark:text-[#60A5FA]" />
                          <span className="whitespace-nowrap">Xuất bản tệp...</span>
                        </button>
                      )}

                      {onExtractDeltaFromDraft && (
                        <>
                          <div className="h-px sepia:bg-[#E7DCC3] dark:bg-[#2E2E2E] oled:bg-[#242424] my-1" />
                          <button
                            type="button"
                            role="menuitem"
                            disabled={!chapter.human_final_draft.trim() || isExtractingDelta}
                            onClick={() => {
                              setMoreMenuOpen(false);
                              void onExtractDeltaFromDraft();
                            }}
                            className="w-full min-h-[44px] px-3 rounded-xl flex items-center gap-2.5 text-xs font-medium sepia:text-[#8C5E1A] dark:text-[#60A5FA] hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-45 nf-tap cursor-pointer"
                          >
                            <Sparkles className="w-4 h-4 shrink-0" />
                            <span className="whitespace-nowrap">
                              {isExtractingDelta ? 'Đang bóc tách...' : 'Bóc tách vào Codex'}
                            </span>
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </header>
          )}

          {/* Manuscript Body */}
          {canvasMode === 'write' ? (
            <div className="space-y-3">
              {findOpen && (
                <ChapterFindReplaceBar
                  query={findQuery}
                  replacement={findReplacement}
                  caseSensitive={findCaseSensitive}
                  accentInsensitive={findAccentInsensitive}
                  matchesCount={findMatches.length}
                  activeIndex={activeMatchIndex}
                  onQueryChange={(next) => {
                    setFindQuery(next);
                    setActiveMatchIndex(0);
                  }}
                  onReplacementChange={setFindReplacement}
                  onToggleCaseSensitive={() => {
                    setFindCaseSensitive((v) => !v);
                    setActiveMatchIndex(0);
                  }}
                  onToggleAccentInsensitive={() => {
                    setFindAccentInsensitive((v) => !v);
                    setActiveMatchIndex(0);
                  }}
                  onNext={handleFindNext}
                  onPrev={handleFindPrev}
                  onReplaceCurrent={handleReplaceCurrent}
                  onReplaceAll={handleReplaceAll}
                  onClose={() => setFindOpen(false)}
                />
              )}
              {findOpen && findAccentInsensitive && findReplacement.length > 0 && (
                <div
                  role="note"
                  className="rounded-xl border px-3 py-1.5 text-[11px] leading-snug sepia:border-amber-600/35 sepia:bg-amber-500/12 sepia:text-amber-900 dark:border-amber-400/30 dark:bg-amber-500/12 dark:text-amber-200 oled:border-amber-400/30 oled:bg-amber-500/12 oled:text-amber-200"
                >
                  Cảnh báo: Chế độ bỏ dấu (Đ/D) có thể khớp nhầm từ khác dấu (VD: “An” khớp “Ăn”, “Ẩn”).
                </div>
              )}

              {/* Horizontally scrollable keyboard accessory bar (zero backdrop-blur) */}
              <WritingAccessoryBar
                visible={isKeyboardOpen}
                canUndo={undoStack.length > 0}
                canRedo={redoStack.length > 0}
                sttSupported={sttSupported}
                isListening={isListening}
                interimTranscript={interimTranscript}
                sttError={sttError}
                quickCharacters={quickCharacters}
                onUndo={handleUndo}
                onRedo={handleRedo}
                onToggleMic={toggleListening}
                onQuickInsert={handleQuickInsert}
                onInsertCharacter={handleInsertSmartText}
              />

              {chapter.body_deferred && (
                <div
                  role="status"
                  aria-live="polite"
                  className="rounded-xl border px-3.5 py-2.5 text-xs flex items-center gap-2 sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] sepia:text-[#6F5F4B] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] dark:text-[#A1A1AA] oled:border-[#2A2A2A] oled:bg-[#141414] oled:text-[#A1A1AA]"
                >
                  <span
                    className="inline-block w-2 h-2 rounded-full animate-pulse sepia:bg-[#8C5E1A] dark:bg-[#60A5FA] oled:bg-[#60A5FA] shrink-0"
                    aria-hidden="true"
                  />
                  <span>Đang tải nội dung chương {chapter.chapter_num}...</span>
                </div>
              )}

              <textarea
                ref={textareaRef}
                value={manuscriptText}
                disabled={Boolean(chapter.body_deferred)}
                readOnly={Boolean(chapter.body_deferred)}
                onChange={(e) => {
                  if (chapter.body_deferred) return;
                  handleEditorChange(e.target.value);
                  syncTextareaSelection(e.currentTarget);
                }}
                onSelect={(e) => syncTextareaSelection(e.currentTarget)}
                onKeyUp={(e) => syncTextareaSelection(e.currentTarget)}
                onMouseUp={(e) => syncTextareaSelection(e.currentTarget)}
                onTouchEnd={(e) => {
                  const target = e.currentTarget;
                  window.setTimeout(() => syncTextareaSelection(target), 60);
                }}
                onFocus={() => setIsTextareaFocused(true)}
                onBlur={() => {
                  setIsTextareaFocused(false);
                  flushPendingDraft();
                }}
                aria-label="Khung viết bản thảo chương"
                placeholder={
                  chapter.body_deferred
                    ? 'Đang tải nội dung chương...'
                    : 'Viết trực tiếp trên khung viết hoặc chạm mục Trợ lý ở thanh dưới để chạy quy trình 7 bước...'
                }
                className={`w-full min-h-[72vh] overflow-hidden bg-transparent border-0 p-0 text-[#2A2117] dark:text-[#F3F3F3] oled:text-[#F0EEE9] placeholder:text-[#96836B] dark:placeholder:text-[#5C6370] focus:outline-none resize-none disabled:opacity-60 ${proseTypographyClass}`}
              />

              {settings && (
                <Suspense fallback={null}>
                  <InlineQuickEditBar
                    selection={selectionRange}
                    fullText={manuscriptText}
                    chapterNum={chapter.chapter_num}
                    toneKey={chapter.outline_json?.tone}
                    ruleDocs={ruleDocs}
                    settings={settings}
                    isKeyboardOpen={isKeyboardOpen}
                    hasBottomNav={hasBottomNav}
                    focusMode={focusMode}
                    onAcceptSuggestion={handleAcceptInlineSuggestion}
                    onTelemetryLog={onInlineEditTelemetryLog}
                    onDismiss={() => setSelectionRange(null)}
                  />
                </Suspense>
              )}
            </div>
          ) : chapter.body_deferred ? (
            <div
              role="status"
              aria-live="polite"
              className="min-h-[50vh] flex items-center justify-center py-12"
            >
              <div className="w-full max-w-sm px-4 text-center space-y-3 rounded-2xl border p-6 sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] sepia:text-[#6F5F4B] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] dark:text-[#A1A1AA] oled:border-[#2A2A2A] oled:bg-[#141414] oled:text-[#A1A1AA]">
                <div className="mx-auto w-2.5 h-2.5 rounded-full animate-pulse sepia:bg-[#8C5E1A] dark:bg-[#60A5FA] oled:bg-[#60A5FA]" />
                <p className="font-display text-sm font-semibold text-[#231B12] dark:text-[#F3F3F3] oled:text-[#F0EEE9]">
                  Đang tải nội dung chương {chapter.chapter_num}...
                </p>
                <p className="text-xs leading-relaxed">
                  Vui lòng chờ giây lát để tránh ghi đè bản thảo trên máy.
                </p>
              </div>
            </div>
          ) : !manuscriptText.trim() ? (
            <div className="min-h-[50vh] flex items-center justify-center py-12">
              <div className="w-full max-w-sm px-4 text-center space-y-5">
                <div className="mx-auto w-12 h-12 rounded-full sepia:bg-[#C89B54]/12 dark:bg-[#242424] flex items-center justify-center sepia:text-[#8C5E1A] dark:text-white">
                  <Edit3 className="w-5 h-5" />
                </div>
                <div className="space-y-2">
                  <h2 className="font-display text-xl font-semibold tracking-tight text-[#231B12] dark:text-[#F3F3F3] oled:text-[#F0EEE9]">
                    Chương {chapter.chapter_num} chưa có nội dung
                  </h2>
                  <p className="text-xs leading-relaxed text-[#6F5F4B] dark:text-[#A1A1AA]">
                    Viết trực tiếp hoặc để Trợ lý AI lập dàn ý từ đề cương chặng.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      selectCanvasMode('write');
                      setSelectedMatchId(null);
                      requestAnimationFrame(() => {
                        textareaRef.current?.focus();
                      });
                    }}
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl sepia:bg-[#C89B54] sepia:text-[#0E1014] dark:bg-[#2563EB] dark:text-white text-xs font-semibold sepia:hover:bg-[#d5a962] dark:hover:bg-[#1D4ED8] nf-tap cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4 shrink-0" />
                    <span>Bắt đầu viết ngay</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenAgentSheet}
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl border sepia:border-[#D9CAAF] dark:border-[#303030] oled:border-[#2E2E2E] text-[#8C5E1A] dark:text-[#60A5FA] text-xs font-semibold sepia:hover:bg-[#C89B54]/10 dark:hover:bg-[#3B82F6]/15 nf-tap cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 shrink-0" />
                    <span>Mở Trợ lý AI</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Lint & Soi Codex compact toolbar (never wraps awkwardly at 360px) */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCodexPeekEnabled((prev) => {
                      const next = !prev;
                      if (!next) setCodexPeekEntryId(null);
                      return next;
                    });
                  }}
                  aria-pressed={codexPeekEnabled}
                  className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 nf-tap cursor-pointer transition-colors ${
                    codexPeekEnabled
                      ? 'sepia:border-[#8C5E1A]/60 sepia:bg-[#C89B54]/18 sepia:text-[#8C5E1A] dark:border-[#3B82F6]/55 dark:bg-[#3B82F6]/20 dark:text-[#93C5FD] oled:border-[#3B82F6]/55 oled:bg-[#3B82F6]/20 oled:text-[#93C5FD]'
                      : 'sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8] sepia:text-[#6F5F4B] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] dark:text-[#A1A1AA] oled:border-[#2F2F2F] oled:bg-[#141414] oled:text-[#A1A1AA]'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5 shrink-0" />
                  <span>Soi Codex</span>
                  {codexPeekEnabled && (
                    <span className="font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded-md sepia:bg-[#FAF5E8] sepia:text-[#8C5E1A] dark:bg-[#141414] dark:text-[#60A5FA] oled:bg-black oled:text-[#60A5FA]">
                      {codexSpans.length}
                    </span>
                  )}
                </button>

                {lintReport.matches.length > 0 && (() => {
                  const autoFixableCount = lintReport.matches.filter(
                    (m) => m.suggestions.length > 0 && !m.manualOnly,
                  ).length;
                  return autoFixableCount > 0 ? (
                    <button
                      type="button"
                      onClick={onApplyAllDeterministicFixes}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 rounded-xl sepia:bg-[#C89B54]/16 dark:bg-[#3B82F6]/20 text-[#8E5E1E] dark:text-[#60A5FA] text-xs font-semibold hover:bg-[#C89B54]/24 nf-tap whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                      <span>Sửa tự động ({autoFixableCount})</span>
                    </button>
                  ) : onOpenBannedWordsTab ? (
                    <button
                      type="button"
                      onClick={onOpenBannedWordsTab}
                      className="inline-flex items-center justify-center min-h-[38px] px-3 rounded-xl border sepia:border-[#C89B54]/45 dark:border-[#3B82F6]/45 text-[#8E5E1E] dark:text-[#60A5FA] text-xs font-semibold whitespace-nowrap shrink-0 nf-tap cursor-pointer"
                    >
                      Mục Từ cấm →
                    </button>
                  ) : null;
                })()}
              </div>

              {lintReport.matches.length > 0 && (() => {
                const autoFixableCount = lintReport.matches.filter(
                  (m) => m.suggestions.length > 0 && !m.manualOnly,
                ).length;
                return (
                  <div className="py-2 px-3 rounded-2xl sepia:bg-[#EFE4CC]/60 dark:bg-[#212121] oled:bg-[#0B0D12] border sepia:border-[#E2D6BC]/80 dark:border-[#2A2A2A] oled:border-[#181B24] text-xs text-[#6F5F4B] dark:text-[#A1A1AA] leading-snug">
                    {autoFixableCount > 0
                      ? `Chạm từ gạch chân để sửa nhanh (${autoFixableCount} mục có gợi ý tự động).`
                      : 'Chạm từ gạch chân để sửa tay, xóa hoặc bỏ qua — chưa có gợi ý tự động.'}
                  </div>
                );
              })()}

              <div
                className={`min-h-[68vh] whitespace-pre-wrap text-[#2A2117] dark:text-[#F3F3F3] oled:text-[#F0EEE9] ${proseTypographyClass}`}
              >
                {renderedSegments.map((seg) => {
                  if (seg.type === 'text') {
                    if (codexPeekEnabled && codexSpans.length > 0) {
                      const localSpans = codexSpans.filter(
                        (sp) => sp.start >= seg.start && sp.end <= seg.end,
                      );
                      if (localSpans.length > 0) {
                        const nodes: React.ReactNode[] = [];
                        let cursor = seg.start;
                        for (const sp of localSpans) {
                          if (sp.start > cursor) {
                            const chunk = seg.value.slice(cursor - seg.start, sp.start - seg.start);
                            nodes.push(renderTextWithTts(chunk, cursor, `${seg.key}-p-${cursor}`));
                          }
                          const isPeekActive = codexPeekEntryId === sp.entryId;
                          nodes.push(
                            <button
                              key={`${seg.key}-cx-${sp.start}`}
                              type="button"
                              data-codex-peek={sp.entryId}
                              onClick={() => handleOpenCodexPeek(sp.entryId)}
                              title={`Tra nhanh Codex: ${sp.entryName}`}
                              className={`inline text-left rounded-[3px] px-0.5 underline decoration-dotted decoration-[1.5px] underline-offset-4 sepia:decoration-[#8C5E1A]/80 dark:decoration-[#60A5FA]/80 oled:decoration-[#60A5FA]/80 cursor-pointer transition-colors ${
                                isPeekActive
                                  ? 'sepia:bg-[#C89B54]/20 dark:bg-[#3B82F6]/20'
                                  : 'sepia:hover:bg-[#C89B54]/12 dark:hover:bg-[#3B82F6]/12'
                              }`}
                            >
                              {renderTextWithTts(sp.text, sp.start, `${seg.key}-cxt-${sp.start}`)}
                            </button>,
                          );
                          cursor = sp.end;
                        }
                        if (cursor < seg.end) {
                          const tail = seg.value.slice(cursor - seg.start);
                          nodes.push(renderTextWithTts(tail, cursor, `${seg.key}-tail-${cursor}`));
                        }
                        return <React.Fragment key={seg.key}>{nodes}</React.Fragment>;
                      }
                    }
                    return renderTextWithTts(seg.value, seg.start, seg.key);
                  }
                  const isActive = seg.match.id === selectedMatchId;
                  return (
                    <button
                      key={seg.key}
                      type="button"
                      data-lint-id={seg.match.id}
                      onClick={() => {
                        setCodexPeekEntryId(null);
                        setSelectedMatchId((prev) => (prev === seg.match.id ? null : seg.match.id));
                      }}
                      className={`inline text-left rounded-[3px] px-0.5 underline decoration-red-500/70 dark:decoration-red-400/75 decoration-wavy decoration-[1.5px] underline-offset-4 bg-red-500/8 dark:bg-red-500/14 text-[#732020] dark:text-red-100 transition-colors cursor-pointer ${
                        isActive ? 'ring-2 ring-[#C89B54]/80 bg-red-500/16 dark:bg-red-500/22' : ''
                      }`}
                    >
                      {seg.match.matchedText}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Previous / Next Chapter Navigation Bar */}
          {!focusMode && onSelectChapter && (prevChapter || nextChapter) && (
            <nav
              aria-label="Điều hướng chương liền kề"
              className="grid grid-cols-2 gap-2.5 pt-6 mt-6 border-t sepia:border-[#E2D6BC]/80 dark:border-[#242424] oled:border-[#212121]"
            >
              {prevChapter ? (
                <button
                  type="button"
                  onClick={() => {
                    flushPendingDraft();
                    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'auto' });
                    onSelectChapter(prevChapter.id);
                  }}
                  className="min-h-[54px] rounded-2xl border sepia:border-[#DDD0B3] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] oled:border-[#2F2F2F] oled:bg-[#171717] px-3.5 py-2.5 text-left nf-tap cursor-pointer transition-colors hover:sepia:border-[#C89B54]/70 hover:dark:border-[#3B82F6]/60 min-w-0"
                >
                  <div className="text-[11px] font-medium text-[#6F5F4B] dark:text-[#9E9E9E] whitespace-nowrap">
                    &larr; Chương trước
                  </div>
                  <div className="text-xs font-semibold text-[#2A2117] dark:text-[#F3F3F3] oled:text-[#F0EEE9] truncate mt-0.5">
                    Ch.{prevChapter.chapter_num}
                    {prevChapter.title?.trim() ? ` · ${prevChapter.title.trim()}` : ''}
                  </div>
                </button>
              ) : (
                <div aria-hidden="true" />
              )}

              {nextChapter ? (
                <button
                  type="button"
                  onClick={() => {
                    flushPendingDraft();
                    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'auto' });
                    onSelectChapter(nextChapter.id);
                  }}
                  className="min-h-[54px] rounded-2xl border sepia:border-[#DDD0B3] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] oled:border-[#2F2F2F] oled:bg-[#171717] px-3.5 py-2.5 text-right nf-tap cursor-pointer transition-colors hover:sepia:border-[#C89B54]/70 hover:dark:border-[#3B82F6]/60 min-w-0"
                >
                  <div className="text-[11px] font-medium text-[#6F5F4B] dark:text-[#9E9E9E] whitespace-nowrap">
                    Chương sau &rarr;
                  </div>
                  <div className="text-xs font-semibold text-[#2A2117] dark:text-[#F3F3F3] oled:text-[#F0EEE9] truncate mt-0.5">
                    Ch.{nextChapter.chapter_num}
                    {nextChapter.title?.trim() ? ` · ${nextChapter.title.trim()}` : ''}
                  </div>
                </button>
              ) : (
                <div aria-hidden="true" />
              )}
            </nav>
          )}
        </article>

        {/* Desktop Companion Margin (Hidden on Mobile and in Focus Mode) */}
        {!focusMode && (
          <aside className="hidden lg:block lg:col-span-4 sticky top-14">
            <ChapterReferencePanel
              project={project}
              chapter={chapter}
              arc={arc}
              povCharacter={povCharacter}
              rpgState={rpgState}
              lintReport={lintReport}
              onOpenAgentSheet={onOpenAgentSheet}
              onOpenReviewSheet={onOpenReviewSheet}
              onOpenCodexRpg={onOpenCodexRpg}
              onSelectLintMatch={(matchId) => scrollToLintMatch(matchId)}
            />
          </aside>
        )}
      </div>

      {/* Mobile/Tablet Quick Reference Bottom Sheet Drawer */}
      {refDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Tham chiếu nhanh chương ${chapter.chapter_num}`}
          className="fixed inset-0 z-50 flex items-end justify-center lg:hidden"
        >
          <div
            className="fixed inset-0 bg-black/60"
            onClick={() => setRefDrawerOpen(false)}
          />
          <div className="relative z-10 w-full max-h-[82dvh] flex flex-col rounded-t-3xl border-t border-x sepia:border-[#D5C6A5] sepia:bg-[#F4ECD8] dark:border-[#333333] dark:bg-[#1A1A1A] oled:border-[#2E2E2E] oled:bg-[#111111] shadow-2xl overflow-hidden pb-safe animate-nf-sheet-up">
            <div className="pt-2.5 pb-1 flex justify-center shrink-0">
              <span className="w-9 h-1 rounded-full sepia:bg-[#CBBBA0] dark:bg-[#3A3A3A] oled:bg-[#2F2F2F]" />
            </div>
            <div className="px-4 py-2 border-b sepia:border-[#E2D6BC] dark:border-[#2A2A2A] oled:border-[#242424] flex items-center justify-between gap-2 shrink-0">
              <h2 className="font-display text-sm font-semibold text-[#231B12] dark:text-[#F5F5F5] truncate">
                Tham chiếu nhanh · Ch.{chapter.chapter_num}
              </h2>
              <button
                type="button"
                onClick={() => setRefDrawerOpen(false)}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/10 nf-tap cursor-pointer shrink-0"
                aria-label="Đóng tham chiếu nhanh"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 pb-6">
              <ChapterReferencePanel
                project={project}
                chapter={chapter}
                arc={arc}
                povCharacter={povCharacter}
                rpgState={rpgState}
                lintReport={lintReport}
                onOpenAgentSheet={() => {
                  setRefDrawerOpen(false);
                  onOpenAgentSheet();
                }}
                onOpenReviewSheet={() => {
                  setRefDrawerOpen(false);
                  onOpenReviewSheet();
                }}
                onOpenCodexRpg={() => {
                  setRefDrawerOpen(false);
                  onOpenCodexRpg();
                }}
                onSelectLintMatch={(matchId) => {
                  setRefDrawerOpen(false);
                  scrollToLintMatch(matchId);
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Compact TTS Proofread Mini Bar (zero backdrop-blur, clears BottomNavBar) */}
      {ttsSpeaking && activeTtsChunk && !isKeyboardOpen && (
        <div
          role="region"
          aria-label="Thanh điều khiển nghe duyệt"
          className={`fixed left-3 right-3 z-40 mx-auto max-w-lg rounded-2xl border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8]/98 dark:border-[#303030] dark:bg-[#1E1E1E]/98 oled:border-[#2A2A2A] oled:bg-[#121212]/98 shadow-2xl px-3 py-2 space-y-1.5 animate-nf-fade-in ${
            hasBottomNav && !focusMode
              ? 'bottom-[calc(env(safe-area-inset-bottom,0px)+4.65rem)] lg:bottom-4'
              : 'bottom-[calc(env(safe-area-inset-bottom,0px)+0.75rem)]'
          }`}
        >
          <div className="flex items-center justify-between gap-2 min-w-0">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono tabular-nums sepia:text-[#8C5E1A] dark:text-[#60A5FA] shrink-0 whitespace-nowrap">
              <Volume2 className="w-3.5 h-3.5 animate-pulse shrink-0" />
              Đoạn {activeTtsChunk.index + 1}/{activeTtsChunk.total}
            </span>
            <p className="flex-1 min-w-0 text-[11.5px] text-[#2A2117] dark:text-[#E5E7EB] oled:text-[#F0EEE9] line-clamp-1">
              {activeTtsChunk.text}
            </p>
          </div>
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={cycleTtsRate}
              aria-label={`Đổi tốc độ đọc, hiện tại ${ttsRate}x`}
              className="min-h-[36px] px-2.5 rounded-xl border sepia:border-[#D5C6A5] sepia:bg-[#F4ECD8] sepia:text-[#8C5E1A] dark:border-[#333333] dark:bg-[#262626] dark:text-[#60A5FA] oled:border-[#2F2F2F] oled:bg-[#1A1A1A] oled:text-[#60A5FA] font-mono text-[11px] font-semibold whitespace-nowrap nf-tap cursor-pointer shrink-0"
            >
              {ttsRate}x
            </button>
            <button
              type="button"
              onClick={handleEditActiveTtsChunk}
              className="min-h-[36px] px-3 rounded-xl border sepia:border-[#C89B54]/55 sepia:bg-[#C89B54]/14 sepia:text-[#8C5E1A] dark:border-[#3B82F6]/45 dark:bg-[#3B82F6]/16 dark:text-[#93C5FD] text-xs font-semibold whitespace-nowrap nf-tap cursor-pointer shrink-0"
            >
              Sửa câu này
            </button>
            <button
              type="button"
              onClick={stopTts}
              className="inline-flex items-center gap-1 min-h-[36px] px-3 rounded-xl sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] dark:text-white text-xs font-semibold whitespace-nowrap nf-tap cursor-pointer shrink-0"
            >
              <Square className="w-3 h-3 shrink-0" />
              <span>Dừng</span>
            </button>
          </div>
        </div>
      )}

      {/* 1-Tap 00c Replacement Bubble */}
      {selectedMatch && (
        <Suspense fallback={null}>
          <InlineLintPopup
            match={selectedMatch}
            chapterNum={chapter.chapter_num}
            hasBottomNav={hasBottomNav && !focusMode && !isKeyboardOpen}
            onApplyReplacement={handleTapReplacement}
            onSaveDefaultSuggestion={onSaveDefaultSuggestion}
            onIgnoreForChapter={onIgnoreLintTermForChapter}
            onDisableGlobally={onDisableLintTermGlobally}
            onClose={() => setSelectedMatchId(null)}
          />
        </Suspense>
      )}

      {/* 1-Tap Codex Quick Peek Bottom Sheet */}
      {codexPeekEntry && (
        <Suspense fallback={null}>
          <CodexQuickPeekSheet
            entry={codexPeekEntry}
            chapterNum={chapter.chapter_num}
            allChapters={allChapters}
            codexEntries={codexEntries}
            knowledgeMatrix={knowledgeMatrix}
            rpgStates={rpgStates}
            isRpgEnabled={isRpgEnabled}
            onSelectEntry={(nextId) => {
              setCodexPeekEntryId(nextId);
              onEnsureFullChapters?.();
            }}
            onJumpToChapter={onSelectChapter}
            onOpenCodexInVault={onOpenCodexInVault}
            onClose={() => setCodexPeekEntryId(null)}
          />
        </Suspense>
      )}

      {/* Slim Right-Edge Lint & Soft-Fix Marker Rail */}
      {canvasMode === 'lint' && !focusMode && manuscriptText.trim().length > 0 && (
        <LintMarkerRail
          text={chapter.human_final_draft || manuscriptText}
          lintMatches={deferredLintReport.matches}
          pendingSoftFixCards={pendingSoftFixCards}
          hasBottomNav={hasBottomNav && !isKeyboardOpen}
          onJumpToLintMatch={scrollToLintMatch}
          onOpenReviewSheet={onOpenReviewSheet}
        />
      )}
    </div>
  );
};
