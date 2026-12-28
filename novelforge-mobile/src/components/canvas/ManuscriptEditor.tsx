import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ClipboardCopy,
  Edit3,
  Eye,
  MoreHorizontal,
  Redo2,
  Sparkles,
  Square,
  Undo2,
  Volume2,
  Wand2,
} from 'lucide-react';
import { useVirtualKeyboardOpen } from '../../hooks/useVirtualKeyboardOpen';
import { formatForPublish } from '../../utils/publishFormat';
import type {
  ArcOutlineRecord,
  ChapterRecord,
  CodexEntry,
  ProjectRecord,
  ReaderFont,
  ReaderFontSize,
  RpgStateRecord,
} from '../../types/database';
import type { LintMatch, Tier1LintReport } from '../../types/linter';

export { formatForPublish };

const InlineLintPopup = lazy(() =>
  import('./InlineLintPopup').then((m) => ({ default: m.InlineLintPopup })),
);

interface ManuscriptEditorProps {
  project: ProjectRecord;
  chapter: ChapterRecord;
  arc: ArcOutlineRecord | undefined;
  povCharacter: CodexEntry | undefined;
  rpgState: RpgStateRecord | null;
  lintReport: Tier1LintReport;
  readerFont: ReaderFont;
  readerFontSize: ReaderFontSize;
  onChangeContent: (nextContent: string) => void;
  onApplySingleFix: (match: LintMatch, replacement: string) => Promise<void>;
  onApplyAllDeterministicFixes: () => Promise<void>;
  onScrollDirectionChange: (hideTopBar: boolean) => void;
  onVirtualKeyboardChange?: (open: boolean) => void;
  onOpenAgentSheet: () => void;
  onOpenReviewSheet: () => void;
  onOpenCodexRpg: () => void;
  onRenameChapter?: (chapterId: string, newTitle: string) => void | Promise<void>;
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

const STAT_LABELS: Record<'str' | 'con' | 'agi' | 'spi', string> = {
  str: 'Lực',
  con: 'Thể',
  agi: 'Nhanh',
  spi: 'Thần',
};

const FONT_SIZE_CLASS: Record<ReaderFontSize, string> = {
  17: 'text-[17px]',
  18: 'text-[18px]',
  19: 'text-[19px]',
};

const TTS_RATES = [1.2, 1.35, 1.5] as const;

export const ManuscriptEditor: React.FC<ManuscriptEditorProps> = ({
  project,
  chapter,
  arc,
  povCharacter,
  rpgState,
  lintReport,
  readerFont,
  readerFontSize,
  onChangeContent,
  onApplySingleFix,
  onApplyAllDeterministicFixes,
  onScrollDirectionChange,
  onVirtualKeyboardChange,
  onOpenAgentSheet,
  onOpenReviewSheet,
  onOpenCodexRpg,
  onRenameChapter,
}) => {
  const [canvasMode, setCanvasMode] = useState<'lint' | 'write'>('lint');
  const [isTextareaFocused, setIsTextareaFocused] = useState(false);
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const [copiedPublish, setCopiedPublish] = useState(false);
  const [ttsSpeaking, setTtsSpeaking] = useState(false);
  const [ttsRate, setTtsRate] = useState<number>(1.2);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement>(null);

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
      pendingDraftRef.current = null;
      lastCommittedRef.current = textToCommit;
      onChangeContentRef.current(textToCommit);
    }
  };

  useEffect(() => {
    onVirtualKeyboardChange?.(isKeyboardOpen);
  }, [isKeyboardOpen, onVirtualKeyboardChange]);

  useEffect(() => {
    return () => {
      flushPendingDraft();
      if (scrollRafRef.current !== null) {
        cancelAnimationFrame(scrollRafRef.current);
      }
      onVirtualKeyboardChange?.(false);
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [onVirtualKeyboardChange]);

  // Sync external updates (e.g. AI commit, 1-tap lint fix, undo hard patch) into localDraft
  useEffect(() => {
    const incoming = chapter.human_final_draft || '';
    if (incoming !== lastCommittedRef.current) {
      if (commitTimerRef.current !== null) {
        window.clearTimeout(commitTimerRef.current);
        commitTimerRef.current = null;
      }
      pendingDraftRef.current = null;
      lastCommittedRef.current = incoming;
      setLocalDraft(incoming);
    }
  }, [chapter.human_final_draft]);

  // Reset undo/redo and stop TTS when switching chapter
  useEffect(() => {
    if (commitTimerRef.current !== null) {
      window.clearTimeout(commitTimerRef.current);
      commitTimerRef.current = null;
    }
    pendingDraftRef.current = null;
    const incoming = chapter.human_final_draft || '';
    lastCommittedRef.current = incoming;
    setLocalDraft(incoming);
    setUndoStack([]);
    setRedoStack([]);
    setIsEditingTitle(false);
    lastUndoAtRef.current = 0;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setTtsSpeaking(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapter.id]);

  const selectedMatch = useMemo(
    () => lintReport.matches.find((m) => m.id === selectedMatchId) ?? null,
    [lintReport.matches, selectedMatchId],
  );

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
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

  const renderedSegments = useMemo(() => {
    const lintBaseText = chapter.human_final_draft || '';
    if (lintReport.matches.length === 0) {
      return [{ type: 'text' as const, value: lintBaseText, key: 'plain-0' }];
    }

    const parts: Array<
      | { type: 'text'; value: string; key: string }
      | { type: 'match'; match: LintMatch; key: string }
    > = [];
    let cursor = 0;

    for (const match of lintReport.matches) {
      if (match.start > cursor) {
        parts.push({
          type: 'text',
          value: lintBaseText.slice(cursor, match.start),
          key: `t-${cursor}`,
        });
      }
      parts.push({ type: 'match', match, key: match.id });
      cursor = match.end;
    }

    if (cursor < lintBaseText.length) {
      parts.push({ type: 'text', value: lintBaseText.slice(cursor), key: `t-${cursor}` });
    }
    return parts;
  }, [chapter.human_final_draft, lintReport.matches]);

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
    if (commitTimerRef.current !== null) {
      window.clearTimeout(commitTimerRef.current);
    }
    commitTimerRef.current = window.setTimeout(() => {
      commitTimerRef.current = null;
      if (pendingDraftRef.current !== null) {
        const textToCommit = pendingDraftRef.current;
        pendingDraftRef.current = null;
        lastCommittedRef.current = textToCommit;
        onChangeContentRef.current(textToCommit);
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
    flushPendingDraft();
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((st) => st.slice(0, -1));
    setUndoStack((st) => [...st.slice(-29), manuscriptText]);
    setLocalDraft(next);
    pendingDraftRef.current = next;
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

  const ttsCancelledRef = useRef(false);

  const handleToggleTts = () => {
    flushPendingDraft();
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (ttsSpeaking) {
      ttsCancelledRef.current = true;
      window.speechSynthesis.cancel();
      setTtsSpeaking(false);
      return;
    }
    const cleanText = manuscriptText.trim();
    if (!cleanText) return;
    window.speechSynthesis.cancel();
    ttsCancelledRef.current = false;

    // Split into <= 220-char chunks at paragraph/sentence boundaries so Chrome/Android never truncates at ~15s
    const chunks: string[] = [];
    for (const para of cleanText.split(/\n+/)) {
      const p = para.trim();
      if (!p) continue;
      if (p.length <= 220) {
        chunks.push(p);
      } else {
        const sentences = p.split(/(?<=[.!?…])\s+/);
        let buf = '';
        for (const s of sentences) {
          if (!buf) {
            buf = s;
          } else if (buf.length + 1 + s.length <= 220) {
            buf = `${buf} ${s}`;
          } else {
            chunks.push(buf);
            buf = s;
          }
        }
        if (buf) chunks.push(buf);
      }
    }
    if (chunks.length === 0) return;

    const voices = window.speechSynthesis.getVoices();
    const viVoice = voices.find((v) => v.lang.toLowerCase().startsWith('vi'));
    let idx = 0;

    const speakNext = () => {
      if (ttsCancelledRef.current || idx >= chunks.length) {
        setTtsSpeaking(false);
        return;
      }
      const utter = new SpeechSynthesisUtterance(chunks[idx]);
      idx += 1;
      utter.lang = 'vi-VN';
      utter.rate = ttsRate;
      if (viVoice) utter.voice = viVoice;
      utter.onend = () => {
        if (!ttsCancelledRef.current) speakNext();
      };
      utter.onerror = () => setTtsSpeaking(false);
      window.speechSynthesis.speak(utter);
    };

    setTtsSpeaking(true);
    speakNext();
  };

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    const scrollParent = el.closest('.overflow-y-auto') as HTMLElement | null;
    const prevScrollTop = scrollParent?.scrollTop ?? window.scrollY;
    el.style.height = 'auto';
    el.style.height = `${Math.max(el.scrollHeight, Math.round(window.innerHeight * 0.72))}px`;
    if (scrollParent) {
      scrollParent.scrollTop = prevScrollTop;
    } else {
      window.scrollTo({ top: prevScrollTop });
    }
  }, [manuscriptText, canvasMode, readerFontSize]);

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
      onScroll={handleScroll}
      className={`h-screen overflow-y-auto pt-14 px-4 sm:px-6 lg:px-10 ${
        isKeyboardOpen ? 'pb-24' : 'pb-28'
      }`}
    >
      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Main 95% Viewport Distraction-Free Manuscript Canvas */}
        <article className="lg:col-span-8 max-w-[68ch] w-full mx-auto space-y-5">
          {/* Quiet Editorial Chapter Header */}
          <header className="pt-2 pb-4 border-b sepia:border-[#DDD0B3] dark:border-[#1E222B] oled:border-[#1B1E26] space-y-3.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#6F5F4B] dark:text-[#8E95A2]">
              <span className="font-medium text-[#8E5E1E] dark:text-[#D4A359]">
                {arc ? `${arc.arc_code} ${arc.era}` : chapter.arc_code}
              </span>
              <span aria-hidden="true">·</span>
              <span>{povCharacter?.name ?? (chapter.outline_json?.pov_code || 'Chưa chọn')}</span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{toneLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{CHAPTER_STATUS_LABELS[chapter.status] ?? chapter.status}</span>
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
                    <span className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#8E5E1E] dark:text-[#D4A359] shrink-0">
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
                      className="flex-1 min-w-0 font-display text-2xl sm:text-3xl font-semibold tracking-tight leading-snug bg-transparent border-b-2 border-[#C89B54] text-[#231B12] dark:text-[#F7F4EC] focus:outline-none py-0.5"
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
                  className={`group flex items-baseline gap-2 font-display text-2xl sm:text-3xl font-semibold tracking-tight leading-snug text-[#231B12] dark:text-[#F7F4EC] ${
                    onRenameChapter ? 'cursor-pointer' : ''
                  }`}
                >
                  <span>
                    {cleanTitle
                      ? `Chương ${chapter.chapter_num}: ${cleanTitle}`
                      : `Chương ${chapter.chapter_num}`}
                  </span>
                  {onRenameChapter && (
                    <Edit3 className="w-4 h-4 shrink-0 text-[#96836B] dark:text-[#6B7280] group-hover:text-[#C89B54] transition-colors" />
                  )}
                </h1>
              );
            })()}

            {/* Segmented Mode Control + Overflow Utility Menu (single row on mobile) */}
            <div className="flex items-center justify-between gap-2.5 pt-0.5">
              {/* Segmented Inline Lint View vs Direct Write Mode */}
              <div className="flex-1 min-w-0 grid grid-cols-2 p-1 rounded-2xl sepia:bg-[#EAE0C8] sepia:border-[#D5C6A5] dark:bg-[#151820] dark:border-[#242934] oled:bg-[#0D0F14] oled:border-[#1F232D] border">
                <button
                  type="button"
                  onClick={() => {
                    flushPendingDraft();
                    setCanvasMode('lint');
                    setIsTextareaFocused(false);
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[44px] rounded-xl text-xs font-semibold nf-tap whitespace-nowrap cursor-pointer ${
                    canvasMode === 'lint'
                      ? 'sepia:bg-[#FAF5E8] sepia:text-[#2A2117] dark:bg-[#232836] dark:text-[#F7F4EC] oled:bg-[#1A1E28] shadow-sm'
                      : 'text-[#6F5F4B] dark:text-[#8E95A2]'
                  }`}
                >
                  <Eye className="w-4 h-4 shrink-0" />
                  <span>Quét từ cấm</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCanvasMode('write');
                    setSelectedMatchId(null);
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[44px] rounded-xl text-xs font-semibold nf-tap whitespace-nowrap cursor-pointer ${
                    canvasMode === 'write'
                      ? 'sepia:bg-[#FAF5E8] sepia:text-[#2A2117] dark:bg-[#232836] dark:text-[#F7F4EC] oled:bg-[#1A1E28] shadow-sm'
                      : 'text-[#6F5F4B] dark:text-[#8E95A2]'
                  }`}
                >
                  <Edit3 className="w-4 h-4 shrink-0" />
                  <span>Khung viết</span>
                </button>
              </div>

              {/* Overflow Utility Menu (⋯): TTS Proofread + Speed + Chép đăng */}
              <div className="relative shrink-0" ref={moreMenuRef}>
                <button
                  type="button"
                  onClick={() => setMoreMenuOpen((v) => !v)}
                  className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border nf-tap cursor-pointer ${
                    moreMenuOpen || ttsSpeaking
                      ? 'border-[#C89B54] bg-[#C89B54]/18 text-[#8C5E1A] dark:text-[#E2B467]'
                      : 'sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8] dark:border-[#242934] dark:bg-[#141720] oled:border-[#1F232D] oled:bg-[#0D0F14] text-[#5D4E3B] dark:text-[#A6ADB9] hover:border-[#C89B54]'
                  }`}
                  aria-label="Tiện ích chương: Nghe duyệt, Tốc độ, Chép đăng"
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
                    className="absolute right-0 top-[52px] w-56 rounded-2xl border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8] dark:border-[#293040] dark:bg-[#141821] oled:border-[#242834] oled:bg-[#0B0C10] shadow-2xl p-2 space-y-1.5 z-40 animate-nf-fade-in"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        handleToggleTts();
                      }}
                      className={`w-full min-h-[44px] px-3 rounded-xl flex items-center justify-between gap-2.5 text-xs font-medium nf-tap cursor-pointer ${
                        ttsSpeaking
                          ? 'bg-[#C89B54]/18 text-[#8C5E1A] dark:text-[#E2B467]'
                          : 'text-[#2A2117] dark:text-[#EAE6DD] hover:bg-black/5 dark:hover:bg-white/5'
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
                      onClick={() => {
                        const idx = TTS_RATES.indexOf(ttsRate as (typeof TTS_RATES)[number]);
                        const nextRate = TTS_RATES[(idx + 1) % TTS_RATES.length];
                        setTtsRate(nextRate);
                      }}
                      className="w-full min-h-[44px] px-3 rounded-xl flex items-center justify-between gap-2.5 text-xs font-medium text-[#2A2117] dark:text-[#EAE6DD] hover:bg-black/5 dark:hover:bg-white/5 nf-tap cursor-pointer"
                    >
                      <span>Tốc độ đọc</span>
                      <span className="font-mono text-[11px] px-2 py-0.5 rounded-lg border sepia:border-[#D5C6A5] sepia:bg-[#F4ECD8] dark:border-[#2B3242] dark:bg-[#1B202B] oled:bg-[#14171F] text-[#8C5E1A] dark:text-[#E2B467]">
                        {ttsRate}x
                      </span>
                    </button>

                    <div className="h-px sepia:bg-[#E7DCC3] dark:bg-[#232836] oled:bg-[#1A1D24] my-1" />

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        handleCopyPublish();
                        setMoreMenuOpen(false);
                      }}
                      className="w-full min-h-[44px] px-3 rounded-xl flex items-center gap-2.5 text-xs font-medium text-[#2A2117] dark:text-[#EAE6DD] hover:bg-black/5 dark:hover:bg-white/5 nf-tap cursor-pointer"
                    >
                      {copiedPublish ? (
                        <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                      ) : (
                        <ClipboardCopy className="w-4 h-4 shrink-0" />
                      )}
                      <span>{copiedPublish ? 'Đã chép sạch' : 'Chép đăng'}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </header>

          {/* Manuscript Body */}
          {canvasMode === 'write' ? (
            <div className="space-y-3">
              {/* Inline Quick-Insert Bar when virtual keyboard is closed; floats above keyboard when open */}
              <div
                aria-label="Thanh chèn nhanh ký tự đặc thù"
                className={
                  isKeyboardOpen
                    ? 'fixed bottom-2 left-2 right-2 z-40 mx-auto max-w-md rounded-2xl border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8]/98 dark:border-[#2A3142] dark:bg-[#141824]/98 oled:border-[#1F232D] oled:bg-[#0A0C12]/98 backdrop-blur-md shadow-2xl p-1.5 grid grid-cols-6 gap-1'
                    : 'rounded-2xl border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8] dark:border-[#242934] dark:bg-[#141720] oled:border-[#1F232D] oled:bg-[#0D0F14] p-1.5 grid grid-cols-6 gap-1'
                }
              >
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleQuickInsert('[', ']')}
                  className="min-h-[44px] rounded-xl font-mono text-xs font-semibold text-[#5D4E3B] dark:text-[#EAE6DD] hover:bg-[#C89B54]/15 nf-tap cursor-pointer"
                  title="Chèn cặp ngoặc vuông [...]"
                >
                  [...]
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleQuickInsert('"', '"')}
                  className="min-h-[44px] rounded-xl font-mono text-xs font-semibold text-[#5D4E3B] dark:text-[#EAE6DD] hover:bg-[#C89B54]/15 nf-tap cursor-pointer"
                  title='Chèn cặp ngoặc thoại "..."'
                >
                  &quot;...&quot;
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleQuickInsert('\n\n***\n\n')}
                  className="min-h-[44px] rounded-xl font-mono text-xs font-semibold text-[#9A6B26] dark:text-[#E2B467] hover:bg-[#C89B54]/15 nf-tap cursor-pointer"
                  title="Chèn dấu ngắt cảnh ***"
                >
                  ***
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleQuickInsert('— ')}
                  className="min-h-[44px] rounded-xl font-mono text-sm font-semibold text-[#5D4E3B] dark:text-[#EAE6DD] hover:bg-[#C89B54]/15 nf-tap cursor-pointer"
                  title="Chèn gạch ngang thoại —"
                >
                  —
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  disabled={undoStack.length === 0}
                  onClick={handleUndo}
                  aria-label="Hoàn tác"
                  className="min-h-[44px] rounded-xl flex items-center justify-center text-[#5D4E3B] dark:text-[#EAE6DD] hover:bg-[#C89B54]/15 disabled:opacity-35 nf-tap cursor-pointer"
                >
                  <Undo2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  disabled={redoStack.length === 0}
                  onClick={handleRedo}
                  aria-label="Làm lại"
                  className="min-h-[44px] rounded-xl flex items-center justify-center text-[#5D4E3B] dark:text-[#EAE6DD] hover:bg-[#C89B54]/15 disabled:opacity-35 nf-tap cursor-pointer"
                >
                  <Redo2 className="w-4 h-4" />
                </button>
              </div>

              <textarea
                ref={textareaRef}
                value={manuscriptText}
                onChange={(e) => handleEditorChange(e.target.value)}
                onFocus={() => setIsTextareaFocused(true)}
                onBlur={() => {
                  setIsTextareaFocused(false);
                  flushPendingDraft();
                }}
                aria-label="Khung viết bản thảo chương"
                placeholder="Viết trực tiếp trên khung viết hoặc chạm mục Trợ lý ở thanh dưới để chạy quy trình 7 bước..."
                className={`w-full min-h-[72vh] overflow-hidden bg-transparent border-0 p-0 text-[#2A2117] dark:text-[#EAE6DD] oled:text-[#F0EEE9] placeholder:text-[#96836B] dark:placeholder:text-[#5C6370] focus:outline-none resize-none ${proseTypographyClass}`}
              />
            </div>
          ) : (
            <div className="space-y-4">
              {lintReport.matches.length > 0 && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-2xl border sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] dark:border-[#232836] dark:bg-[#141720] oled:border-[#1D2029] oled:bg-[#0B0C10] text-xs text-[#6F5F4B] dark:text-[#8E95A2]">
                  <span>Chạm cụm từ gạch chân đỏ để chọn từ thay thế 1 chạm theo bảng 00c.</span>
                  <button
                    type="button"
                    onClick={onApplyAllDeterministicFixes}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-[#C89B54]/20 text-[#8E5E1E] dark:text-[#E2B467] font-semibold hover:bg-[#C89B54]/28 nf-tap whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Wand2 className="w-4 h-4" />
                    <span>Áp dụng sửa ({lintReport.matches.length})</span>
                  </button>
                </div>
              )}

              <div
                className={`min-h-[68vh] whitespace-pre-wrap text-[#2A2117] dark:text-[#EAE6DD] oled:text-[#F0EEE9] ${proseTypographyClass}`}
              >
                {renderedSegments.map((seg) => {
                  if (seg.type === 'text') {
                    return <React.Fragment key={seg.key}>{seg.value}</React.Fragment>;
                  }
                  const isActive = seg.match.id === selectedMatchId;
                  return (
                    <button
                      key={seg.key}
                      type="button"
                      onClick={() =>
                        setSelectedMatchId((prev) => (prev === seg.match.id ? null : seg.match.id))
                      }
                      className={`inline text-left rounded px-0.5 underline decoration-red-500 decoration-wavy decoration-2 underline-offset-4 bg-red-500/10 dark:bg-red-500/16 text-[#691616] dark:text-red-100 transition-colors cursor-pointer ${
                        isActive ? 'ring-2 ring-[#C89B54] bg-red-500/20' : ''
                      }`}
                    >
                      {seg.match.matchedText}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </article>

        {/* Desktop Companion Margin (Hidden on Mobile so Canvas stays 95% Viewport) */}
        <aside className="hidden lg:block lg:col-span-4 sticky top-14 space-y-5">
          <div className="rounded-2xl border sepia:border-[#DDD0B3] sepia:bg-[#FAF5E8] dark:border-[#232732] dark:bg-[#14171F] oled:border-[#1D2029] oled:bg-[#090A0D] p-5 space-y-1">
            <div className="text-xs font-medium text-[#231B12] dark:text-[#E5E0D5] truncate">
              {arc ? `${arc.arc_code} ${arc.title}` : chapter.arc_code}
            </div>
            <div className="text-xs text-[#6F5F4B] dark:text-[#8E95A2] truncate">
              {project.current_inworld_date}
            </div>
          </div>

          {/* Tóm tắt trọng tâm chương */}
          <section className="rounded-2xl border sepia:border-[#DDD0B3] sepia:bg-[#FAF5E8] dark:border-[#232732] dark:bg-[#14171F] oled:border-[#1D2029] oled:bg-[#090A0D] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-[#231B12] dark:text-[#F3F0E8]">
                Trọng tâm chương hiện tại
              </h2>
              <button
                type="button"
                onClick={onOpenAgentSheet}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#8E5E1E] dark:text-[#D4A359] hover:underline cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Mở Trợ lý</span>
              </button>
            </div>
            <p className="text-xs leading-relaxed text-[#5D4E3B] dark:text-[#A6ADB9]">
              {chapter.outline_json?.premise || 'Chưa có tóm tắt định hướng chương.'}
            </p>
            <div className="pt-3 border-t sepia:border-[#E6DBC2] dark:border-[#1F2430] text-xs">
              <span className="text-[#6F5F4B] dark:text-[#7E8594]">Móc câu cuối chương: </span>
              <span className="text-[#2A2117] dark:text-[#D5D0C5]">
                {chapter.outline_json?.cliffhanger_goal || '—'}
              </span>
            </div>
          </section>

          {/* Chỉ số & Kho đồ */}
          {rpgState && (
            <section className="rounded-2xl border sepia:border-[#DDD0B3] sepia:bg-[#FAF5E8] dark:border-[#232732] dark:bg-[#14171F] oled:border-[#1D2029] oled:bg-[#090A0D] p-5 space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-semibold text-[#231B12] dark:text-[#F3F0E8]">
                  Chỉ số &amp; Kho đồ · {povCharacter?.name ?? 'Nhân vật chính'}
                </h2>
                <button
                  type="button"
                  onClick={onOpenCodexRpg}
                  className="text-xs font-medium text-[#8E5E1E] dark:text-[#D4A359] hover:underline cursor-pointer"
                >
                  Chi tiết
                </button>
              </div>
              <div className="text-xs text-[#5D4E3B] dark:text-[#A6ADB9]">
                {rpgState.realm} · Mốc hệ thống {rpgState.lilith_tier}
              </div>
              <div className="grid grid-cols-4 gap-2 pt-1 text-center">
                {(['str', 'con', 'agi', 'spi'] as const).map((k) => (
                  <div
                    key={k}
                    className="rounded-xl sepia:bg-[#F1E7CF] sepia:border-[#DDD0B3] dark:bg-[#0F1218] dark:border-[#212633] oled:bg-black oled:border-[#1D2029] border py-1.5"
                  >
                    <div className="text-[10px] font-medium text-[#6F5F4B] dark:text-[#7E8594]">
                      {STAT_LABELS[k]}
                    </div>
                    <div className="font-mono tabular-nums text-xs font-semibold text-[#231B12] dark:text-[#F3F0E8]">
                      {rpgState.stats[k]}
                    </div>
                  </div>
                ))}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-[#6F5F4B] dark:text-[#8E95A2]">
                Trần {rpgState.stat_caps.current_cap} (+{rpgState.stat_caps.cap_bonus_pct}%) ·{' '}
                {rpgState.currency.gold} kim {rpgState.currency.silver} ngân ·{' '}
                {rpgState.currency.contribution} cống hiến
              </div>
            </section>
          )}

          {/* Live 0-Token Tier-1 Linter Margin Summary */}
          <section className="rounded-2xl border sepia:border-[#DDD0B3] sepia:bg-[#FAF5E8] dark:border-[#232732] dark:bg-[#14171F] oled:border-[#1D2029] oled:bg-[#090A0D] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-[#231B12] dark:text-[#F3F0E8]">
                Quét từ cấm (Miễn phí)
              </h2>
              <button
                type="button"
                onClick={onOpenReviewSheet}
                className="text-xs font-medium text-[#8E5E1E] dark:text-[#D4A359] hover:underline cursor-pointer"
              >
                Khóa sổ chương
              </button>
            </div>

            {lintReport.matches.length === 0 ? (
              <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400">
                <Check className="w-4 h-4 shrink-0" />
                <span>Bản thảo hiện tại sạch từ cấm 00d.</span>
              </div>
            ) : (
              <div className="space-y-2">
                {lintReport.matches.slice(0, 5).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setCanvasMode('lint');
                      setSelectedMatchId(m.id);
                    }}
                    className="w-full text-left p-2.5 rounded-xl border sepia:border-[#E2D6BA] sepia:bg-[#F3E9D2] dark:border-[#212633] dark:bg-[#0F1218] oled:border-[#1D2029] oled:bg-black hover:border-[#C89B54]/60 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-mono text-red-700 dark:text-red-400">{m.ruleCode}</span>
                      <span className="text-[#6F5F4B] dark:text-[#7E8594] truncate">{m.label}</span>
                    </div>
                    <div className="mt-1 text-xs text-[#2A2117] dark:text-[#D5D0C5] truncate">
                      “{m.matchedText}”
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        </aside>
      </div>

      {/* 1-Tap 00c Replacement Bubble */}
      {selectedMatch && (
        <Suspense fallback={null}>
          <InlineLintPopup
            match={selectedMatch}
            onApplyReplacement={handleTapReplacement}
            onClose={() => setSelectedMatchId(null)}
          />
        </Suspense>
      )}
    </div>
  );
};
