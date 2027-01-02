import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Check,
  CheckCircle2,
  EyeOff,
  FileCode2,
  GitCompare,
  Lock,
  Plus,
  Save,
  ShieldAlert,
  Sparkles,
  Trash2,
  Undo2,
  Wand2,
  X,
} from 'lucide-react';
import { normalizeToneCompareText, runDeadlockTest } from '../../engines/deadlockTester';
import {
  compileStructuredRulesForDoc,
  extractRawLiteralFromPattern,
} from '../../engines/ruleDocParser';
import {
  MAINTENANCE_TASKS,
  resolveMaintenanceSlot,
} from '../../engines/maintenanceEngine';
import { computeBridgeExcerpt, computeRetentionRate, countWords } from '../../engines/tier1Linter';
import { ALL_RULE_DOC_OPTIONS } from '../../storage/pipelineMeta';
import { createUuid } from '../../utils/uuid';
import { CollapsibleSection } from '../ui/MobilePrimitives';
import { CleanMarkdownViewer } from '../ui/CleanMarkdownViewer';
import { LockinDeltaReviewPanel } from '../ui/LockinDeltaReviewPanel';
import { RuleFocusEditorModal } from '../ui/RuleFocusEditorModal';
import {
  BannedWordsTab,
  type BannedWordsFilter,
  type SaveBannedRulePayload,
} from './review/BannedWordsTab';
import type {
  ChapterDeltaItem,
  ChapterRecord,
  CodexEntry,
  HumanEditDiffRecord,
  RuleDocKey,
  RuleDocRecord,
  StructuredRuleItem,
  StudioSettings,
} from '../../types/database';
import type { LintMatch, Tier1LintReport } from '../../types/linter';
import type {
  AppliedHardPatchSpan,
  InteractiveSoftFixCard,
  LockinDelta,
  PipelineRunRecord,
} from '../../types/pipeline';

interface ReviewLockSheetProps {
  chapter: ChapterRecord;
  codexEntries?: CodexEntry[];
  settings?: StudioSettings;
  ruleDocs: RuleDocRecord[];
  lintReport: Tier1LintReport;
  humanEditDiffs: HumanEditDiffRecord[];
  activeRun: PipelineRunRecord | null;
  isPipelineRunning: boolean;
  initialSubTab?: 'errors' | 'banned' | 'deadlock' | 'lockin' | 'evolution';
  disabledLintTerms?: string[];
  onApplySingleFix: (match: LintMatch, replacement: string) => Promise<void>;
  onApplyAllDeterministicFixes: () => Promise<void>;
  onUndoHardPatch: (span: AppliedHardPatchSpan) => Promise<void>;
  onRespondSoftFix: (card: InteractiveSoftFixCard, decision: 'accepted' | 'rejected') => Promise<void>;
  onAcceptAllSoftFixes: () => Promise<void>;
  onApplyDeltaItem: (delta: ChapterDeltaItem) => Promise<void>;
  onUpdateChapterMeta: (patch: Partial<ChapterRecord>) => Promise<void>;
  onRunStep7ExtractDelta: () => Promise<void>;
  onCommitLockinDelta: (delta: LockinDelta) => Promise<void>;
  onLockChapter: (
    metaOverride?: Partial<Pick<ChapterRecord, 'summary_short' | 'no_repeat_checklist'>>,
  ) => Promise<void>;
  onSaveRuleDoc: (doc: RuleDocRecord) => Promise<void>;
  onSaveBannedRule?: (input: SaveBannedRulePayload) => Promise<void>;
  onDeleteBannedRule?: (rule: StructuredRuleItem) => Promise<void>;
  onToggleDisabledLintTerm?: (term: string, disabled: boolean) => Promise<void>;
  onIgnoreLintTermForChapter?: (term: string) => Promise<void>;
  onRestoreChapterIgnoredTerms?: (term?: string) => Promise<void>;
  onOpenSkillsHub?: () => void;
  onOpenExportStudio?: () => void;
  onJumpToLintMatch?: (matchId: string) => void;
}

function renderHighlightedSnippet(
  text: string,
  needle?: string,
  tone: 'red' | 'amber' = 'red',
): React.ReactNode {
  const clean = (needle ?? '').trim();
  if (!clean || !text) return text;
  const idx = text.toLowerCase().indexOf(clean.toLowerCase());
  if (idx < 0) return text;
  const markClass =
    tone === 'amber'
      ? 'rounded px-0.5 bg-amber-500/20 text-amber-900 dark:bg-amber-500/28 dark:text-amber-100 font-semibold'
      : 'rounded px-0.5 bg-red-500/20 text-red-800 dark:bg-red-500/28 dark:text-red-100 font-semibold';
  return (
    <>
      {text.slice(0, idx)}
      <mark className={markClass}>{text.slice(idx, idx + clean.length)}</mark>
      {text.slice(idx + clean.length)}
    </>
  );
}

function buildLintContextSnippet(
  fullText: string,
  start: number,
  end: number,
): { prefix: string; matched: string; suffix: string } {
  const safeStart = Math.max(0, Math.min(fullText.length, start));
  const safeEnd = Math.max(safeStart, Math.min(fullText.length, end));
  const windowStart = Math.max(0, safeStart - 55);
  const windowEnd = Math.min(fullText.length, safeEnd + 55);
  const rawPrefix = fullText.slice(windowStart, safeStart).replace(/\r?\n/g, ' ');
  const rawSuffix = fullText.slice(safeEnd, windowEnd).replace(/\r?\n/g, ' ');
  return {
    prefix: `${windowStart > 0 ? '…' : ''}${rawPrefix}`,
    matched: fullText.slice(safeStart, safeEnd),
    suffix: `${rawSuffix}${windowEnd < fullText.length ? '…' : ''}`,
  };
}

export const ReviewLockSheet: React.FC<ReviewLockSheetProps> = ({
  chapter,
  codexEntries = [],
  settings,
  ruleDocs,
  lintReport,
  humanEditDiffs,
  activeRun,
  isPipelineRunning,
  initialSubTab = 'errors',
  disabledLintTerms = [],
  onApplySingleFix,
  onApplyAllDeterministicFixes,
  onUndoHardPatch,
  onRespondSoftFix,
  onAcceptAllSoftFixes,
  onApplyDeltaItem,
  onUpdateChapterMeta,
  onRunStep7ExtractDelta,
  onCommitLockinDelta,
  onLockChapter,
  onSaveRuleDoc,
  onSaveBannedRule,
  onDeleteBannedRule,
  onToggleDisabledLintTerm,
  onIgnoreLintTermForChapter,
  onRestoreChapterIgnoredTerms,
  onOpenSkillsHub,
  onOpenExportStudio,
  onJumpToLintMatch,
}) => {
  const [subTab, setSubTab] = useState<'errors' | 'banned' | 'deadlock' | 'lockin' | 'evolution'>(
    initialSubTab,
  );
  const [bannedTabFilter, setBannedTabFilter] = useState<BannedWordsFilter>('all');
  const [bannedPrefill, setBannedPrefill] = useState<{
    nonce: number;
    phrase: string;
    ruleId?: string;
    note?: string;
  } | null>(null);
  const [errorFilter, setErrorFilter] = useState<'all' | 'error' | 'warning' | 'soft'>('all');
  const [deadlockFilter, setDeadlockFilter] = useState<'all' | 'critical' | 'warning'>('all');
  const [focusEditorState, setFocusEditorState] = useState<{
    open: boolean;
    docKey: RuleDocKey;
    focusNeedle?: string;
    focusLine?: number;
    issueSummary?: string;
  }>({ open: false, docKey: '00d' });
  const [locking, setLocking] = useState(false);
  const [selectedRuleKey, setSelectedRuleKey] = useState<RuleDocKey>('00d');
  const [ruleDraft, setRuleDraft] = useState('');
  const [ruleSavedMsg, setRuleSavedMsg] = useState<string | null>(null);
  const [batchAnalysis, setBatchAnalysis] = useState<{
    analyzedCount: number;
    avgRetention: number;
    avgWordDelta: number;
    trendLabel: string;
    suggestions: string[];
  } | null>(null);

  const [debouncedRuleDraft, setDebouncedRuleDraft] = useState(ruleDraft);
  const [summaryDraft, setSummaryDraft] = useState(chapter.summary_short);
  const [noRepeatDraft, setNoRepeatDraft] = useState(chapter.no_repeat_checklist);
  const metaSaveTimerRef = useRef<number | null>(null);
  const onUpdateChapterMetaRef = useRef(onUpdateChapterMeta);
  onUpdateChapterMetaRef.current = onUpdateChapterMeta;
  const pendingMetaPatchRef = useRef<{
    chapterId: string;
    patch: Partial<Pick<ChapterRecord, 'summary_short' | 'no_repeat_checklist'>>;
  } | null>(null);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    setBatchAnalysis(null);
    setRuleSavedMsg(null);
    setFocusEditorState((prev) => (prev.open ? { ...prev, open: false } : prev));
  }, [chapter.project_id]);

  useEffect(() => {
    const target = ruleDocs.find((d) => d.doc_key === selectedRuleKey);
    const nextContent = target?.content_md ?? '';
    setRuleDraft(nextContent);
    setDebouncedRuleDraft(nextContent);
  }, [selectedRuleKey, ruleDocs]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedRuleDraft(ruleDraft), 300);
    return () => window.clearTimeout(timer);
  }, [ruleDraft]);

  useEffect(() => {
    setSummaryDraft(chapter.summary_short);
  }, [chapter.id, chapter.summary_short]);

  useEffect(() => {
    setNoRepeatDraft(chapter.no_repeat_checklist);
  }, [chapter.id, chapter.no_repeat_checklist]);

  const flushPendingMetaSave = (expectedChapterId?: string) => {
    if (metaSaveTimerRef.current) {
      window.clearTimeout(metaSaveTimerRef.current);
      metaSaveTimerRef.current = null;
    }
    const pending = pendingMetaPatchRef.current;
    if (!pending) return;
    if (expectedChapterId && pending.chapterId !== expectedChapterId) {
      pendingMetaPatchRef.current = null;
      return;
    }
    pendingMetaPatchRef.current = null;
    onUpdateChapterMetaRef.current(pending.patch);
  };

  useEffect(() => {
    const currentId = chapter.id;
    return () => {
      flushPendingMetaSave(currentId);
    };
  }, [chapter.id]);

  const scheduleMetaSave = (
    patch: Partial<Pick<ChapterRecord, 'summary_short' | 'no_repeat_checklist'>>,
  ) => {
    const prev = pendingMetaPatchRef.current;
    pendingMetaPatchRef.current = {
      chapterId: chapter.id,
      patch: prev && prev.chapterId === chapter.id ? { ...prev.patch, ...patch } : patch,
    };
    if (metaSaveTimerRef.current) {
      window.clearTimeout(metaSaveTimerRef.current);
    }
    metaSaveTimerRef.current = window.setTimeout(() => {
      flushPendingMetaSave(chapter.id);
    }, 350);
  };

  const deadlockReport = useMemo(() => {
    const compiled = compileStructuredRulesForDoc(selectedRuleKey, debouncedRuleDraft);
    const hasExisting = ruleDocs.some((d) => d.doc_key === selectedRuleKey);
    const simulated = hasExisting
      ? ruleDocs.map((d) =>
          d.doc_key === selectedRuleKey
            ? { ...d, content_md: debouncedRuleDraft, structured_json: compiled ?? d.structured_json }
            : d,
        )
      : [
          ...ruleDocs,
          {
            id: `draft_${selectedRuleKey}`,
            project_id: chapter.project_id,
            doc_key: selectedRuleKey,
            title: selectedRuleKey.toUpperCase(),
            content_md: debouncedRuleDraft,
            structured_json: compiled,
            updated_at: '',
          },
        ];
    return runDeadlockTest(simulated);
  }, [ruleDocs, selectedRuleKey, debouncedRuleDraft, chapter.project_id]);

  const liveBridge = useMemo(
    () => computeBridgeExcerpt(chapter.human_final_draft || ''),
    [chapter.human_final_draft],
  );
  const liveBridgeWordCount = useMemo(() => countWords(liveBridge), [liveBridge]);
  const liveRetention = useMemo(
    () => computeRetentionRate(chapter.ai_clean_draft || '', chapter.human_final_draft || ''),
    [chapter.ai_clean_draft, chapter.human_final_draft],
  );

  const recentFiveDiffs = useMemo(
    () => [...humanEditDiffs].sort((a, b) => b.chapter_num - a.chapter_num).slice(0, 5),
    [humanEditDiffs],
  );
  const avgRetention = useMemo(() => {
    if (recentFiveDiffs.length === 0) return 0;
    const sum = recentFiveDiffs.reduce((acc, d) => acc + d.retention_rate, 0);
    return Math.round((sum / recentFiveDiffs.length) * 10) / 10;
  }, [recentFiveDiffs]);

  const hardPatches = activeRun?.checkpoint_data.applied_hard_patches ?? [];
  const softCards = activeRun?.checkpoint_data.soft_fix_cards ?? [];
  const pendingSoftCount = softCards.filter((c) => c.status === 'pending').length;
  const lockinDelta = activeRun?.checkpoint_data.lockin_delta ?? null;
  const ignoredTerms = chapter.outline_json?.ignored_lint_terms ?? [];

  const autoFixableCount = useMemo(
    () => lintReport.matches.filter((m) => m.suggestions.length > 0 && !m.manualOnly).length,
    [lintReport.matches],
  );

  const activeBannedCount = useMemo(() => {
    const doc00d = ruleDocs.find((d) => d.doc_key === '00d');
    if (!doc00d) return 0;
    const rules = Array.isArray(doc00d.structured_json)
      ? doc00d.structured_json
      : (compileStructuredRulesForDoc('00d', doc00d.content_md) ?? []);
    const disabledSet = new Set(disabledLintTerms.map((t) => t.trim().toLowerCase()).filter(Boolean));
    return rules.filter((r) => {
      const lit = (r.pattern ? extractRawLiteralFromPattern(r.pattern) : '') || r.label;
      return !disabledSet.has(lit.trim().toLowerCase());
    }).length;
  }, [ruleDocs, disabledLintTerms]);

  const handleLock = async () => {
    if (metaSaveTimerRef.current) {
      window.clearTimeout(metaSaveTimerRef.current);
      metaSaveTimerRef.current = null;
    }
    pendingMetaPatchRef.current = null;
    const metaOverride = {
      summary_short: summaryDraft,
      no_repeat_checklist: noRepeatDraft,
    };
    setLocking(true);
    try {
      if (lockinDelta) {
        await onCommitLockinDelta({
          ...lockinDelta,
          summary_short: summaryDraft.trim() || lockinDelta.summary_short,
          no_repeat_checklist: noRepeatDraft.trim() || lockinDelta.no_repeat_checklist,
          bridge_excerpt: liveBridge,
        });
      } else {
        await onLockChapter(metaOverride);
      }
    } finally {
      setLocking(false);
    }
  };

  const severityViMap: Record<string, string> = {
    error: 'Lỗi đỏ',
    warning: 'Cảnh báo',
    style: 'Văn phong',
  };

  const softStatusLabel: Record<InteractiveSoftFixCard['status'], string> = {
    pending: 'Chờ duyệt',
    accepted: 'Đã chấp nhận',
    rejected: 'Đã bỏ qua',
  };

  return (
    <div className="space-y-4">
      {/* Sticky 5 Sub-Tabs (safe-area aware, horizontal scroll — never clips at 375px) */}
      <div className="sticky top-[calc(env(safe-area-inset-top,0px)+3.5rem)] z-20 -mx-4 sm:-mx-6 px-4 sm:px-6 py-2 border-b sepia:border-[#E2D6BC]/80 dark:border-[#242424] oled:border-[#262626] sepia:bg-[#F4ECD8]/96 dark:bg-[#141414]/96 oled:bg-black/96">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar whitespace-nowrap">
          {(
            [
              { id: 'errors', label: `Lỗi (${lintReport.matches.length + pendingSoftCount})` },
              { id: 'banned', label: `Từ cấm (${activeBannedCount})` },
              { id: 'deadlock', label: 'Kho luật' },
              { id: 'lockin', label: 'Khóa sổ' },
              { id: 'evolution', label: 'Tiến hóa' },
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

      {/* TAB 1: QUÉT TỪ CẤM + LỖI CỨNG + GỢI Ý SỬA MỀM */}
      {subTab === 'errors' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {(
                [
                  { id: 'all', label: `Tất cả (${lintReport.matches.length + pendingSoftCount})` },
                  { id: 'error', label: `Lỗi đỏ (${lintReport.errorCount})` },
                  {
                    id: 'warning',
                    label: `Cảnh báo (${lintReport.warningCount + lintReport.styleCount})`,
                  },
                  { id: 'soft', label: `Gợi ý mềm (${pendingSoftCount})` },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setErrorFilter(pill.id)}
                  className={`min-h-[36px] px-3 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 border nf-tap cursor-pointer transition-colors ${
                    errorFilter === pill.id
                      ? 'sepia:border-[#C89B54] sepia:bg-[#C89B54]/18 sepia:text-[#8C5E1A] dark:border-[#3B82F6] dark:bg-[#3B82F6]/20 dark:text-[#93C5FD]'
                      : 'sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] sepia:text-[#6F5F4B] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] dark:text-[#A1A1AA]'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>
            {autoFixableCount > 0 && (
              <button
                type="button"
                onClick={onApplyAllDeterministicFixes}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-xl sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] dark:text-white text-xs font-semibold whitespace-nowrap shrink-0 nf-tap cursor-pointer"
              >
                <Wand2 className="w-4 h-4 shrink-0" />
                <span>Áp dụng sửa tự động ({autoFixableCount}) · 0đ</span>
              </button>
            )}
          </div>

          {/* Guidance row when matches exist but none have automatic replacements */}
          {lintReport.matches.length > 0 && autoFixableCount === 0 && (
            <div className="rounded-xl border sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] dark:border-[#2A2A2A] dark:bg-[#1A1A1A] oled:border-[#262626] oled:bg-[#141414] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
              <span className="text-[#6F5F4B] dark:text-[#A1A1AA] min-w-0 leading-snug">
                Chưa có lỗi nào gắn từ thay thế tự động.
              </span>
              <button
                type="button"
                onClick={() => {
                  setBannedTabFilter('no_rep');
                  setSubTab('banned');
                }}
                className="min-h-[36px] px-3 rounded-lg border sepia:border-[#C89B54]/45 sepia:text-[#8C5E1A] dark:border-[#3B82F6]/45 dark:text-[#60A5FA] text-[11px] font-semibold whitespace-nowrap shrink-0 nf-tap cursor-pointer"
              >
                Gắn trong Từ cấm →
              </button>
            </div>
          )}

          {/* Compact chip row if current chapter has ignored terms */}
          {ignoredTerms.length > 0 && (
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl sepia:bg-[#EDE3CB]/70 dark:bg-[#1F1F1F] oled:bg-[#141414] text-[11px]">
              <span className="text-[#5D4E3B] dark:text-[#A1A1AA] truncate">
                Đang bỏ qua <strong>{ignoredTerms.length}</strong> từ ở Ch.{chapter.chapter_num}
              </span>
              <button
                type="button"
                onClick={() => {
                  setBannedTabFilter('ignored');
                  setSubTab('banned');
                }}
                className="min-h-[32px] px-2.5 rounded-full sepia:bg-[#C89B54]/18 sepia:text-[#8C5E1A] dark:bg-[#2A2A2A] dark:text-[#60A5FA] font-semibold whitespace-nowrap shrink-0 nf-tap cursor-pointer"
              >
                Quản lý →
              </button>
            </div>
          )}

          {/* Per-Scene AI Cliché Frequency Counter (> 2x/scene) */}
          {lintReport.sceneClicheAlerts.length > 0 && (
            <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3.5 space-y-1 text-xs">
              <div className="font-semibold text-amber-800 dark:text-[#60A5FA]">
                Cảnh báo lặp từ tủ AI (&gt;2 lần trong cùng một cảnh)
              </div>
              <div className="flex flex-wrap gap-2 pt-0.5 font-mono text-[11px] text-amber-900 dark:text-amber-100">
                {lintReport.sceneClicheAlerts.map((a, idx) => (
                  <span key={idx}>
                    Cảnh {a.sceneNo}: “{a.term}” ({a.count} lần)
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Lỗi cứng đã tự sửa */}
          {hardPatches.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                Lỗi cứng đã tự động sửa (Từ cấm 00d &amp; Logic C1)
              </div>
              {hardPatches.map((sp) => (
                <div
                  key={sp.id}
                  className={`rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2 text-xs ${
                    sp.undone
                      ? 'sepia:border-[#DFD2B6] dark:border-[#2F2F2F] opacity-50 line-through'
                      : 'border-emerald-500/35 bg-emerald-500/12 text-emerald-900 dark:text-emerald-100'
                  }`}
                >
                  <span className="truncate">
                    [{sp.ruleCode}] “{sp.before}” → “{sp.after || '[XÓA]'}”
                  </span>
                  {!sp.undone && (
                    <button
                      type="button"
                      onClick={() => onUndoHardPatch(sp)}
                      className="inline-flex items-center gap-1 min-h-[44px] px-3 rounded-xl border border-emerald-500/40 text-xs font-medium nf-tap cursor-pointer shrink-0"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                      <span>Hoàn tác</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Gợi ý sửa mềm */}
          {softCards.length > 0 && (errorFilter === 'all' || errorFilter === 'soft') && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#231B12] dark:text-[#F3F3F3]">
                  Gợi ý sửa mềm (Văn phong &amp; Logic nhẹ · 0 tốn phí)
                </span>
                {pendingSoftCount > 0 && (
                  <button
                    type="button"
                    onClick={onAcceptAllSoftFixes}
                    className="min-h-[44px] px-3.5 rounded-xl sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] dark:text-white text-xs font-semibold nf-tap cursor-pointer"
                  >
                    Chấp nhận tất cả ({pendingSoftCount})
                  </button>
                )}
              </div>
              {softCards.map((card) => (
                <div
                  key={card.id}
                  className="rounded-2xl border sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] oled:border-[#2A2A2A] oled:bg-[#141414] p-4 space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span
                      className={`font-mono font-semibold ${
                        card.badge === 'GU'
                          ? 'text-violet-700 dark:text-violet-300 oled:text-violet-300'
                          : 'text-[#8E5E1E] dark:text-[#60A5FA]'
                      }`}
                    >
                      {card.badge === 'GU' ? 'GU (Gu tác giả)' : card.badge} ·{' '}
                      {card.action === 'DELETE' ? 'Xóa bỏ' : 'Thay thế'}
                    </span>
                    <span className="text-[#6F5F4B] dark:text-[#A1A1AA]">
                      {softStatusLabel[card.status] ?? card.status}
                    </span>
                  </div>
                  <div className="text-[#231B12] dark:text-[#F5F5F5] leading-relaxed">“{card.quote}”</div>
                  {card.action === 'REPLACE' && (
                    <div className="text-emerald-700 dark:text-emerald-400 leading-relaxed">
                      → “{card.replacement}”
                    </div>
                  )}
                  <p className="text-[#6F5F4B] dark:text-[#A1A1AA]">{card.reason}</p>
                  {card.status === 'pending' && (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onRespondSoftFix(card, 'accepted')}
                        className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 rounded-xl bg-emerald-600 text-white text-xs font-semibold nf-tap cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                        <span>Chấp nhận</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRespondSoftFix(card, 'rejected')}
                        className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 rounded-xl border sepia:border-[#D5C6A5] dark:border-[#2E2E2E] text-xs font-medium text-[#5D4E3B] dark:text-[#B4B4B4] nf-tap cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                        <span>Bỏ qua</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Tier-1 00d Matches */}
          {(() => {
            const visibleMatches =
              errorFilter === 'soft'
                ? []
                : lintReport.matches.filter((m) => {
                    if (errorFilter === 'error') return m.severity === 'error';
                    if (errorFilter === 'warning')
                      return m.severity === 'warning' || m.severity === 'style';
                    return true;
                  });

            if (lintReport.matches.length === 0 && pendingSoftCount === 0) {
              return (
                <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 flex items-center gap-2.5 text-xs text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Bản thảo sạch từ cấm 00d và gợi ý sửa mềm. Sẵn sàng Khóa sổ chương!</span>
                </div>
              );
            }

            if (errorFilter !== 'soft' && visibleMatches.length === 0) {
              return (
                <p className="text-xs text-[#6F5F4B] dark:text-[#A1A1AA] text-center py-6">
                  Không có lỗi nào thuộc nhóm đã chọn.
                </p>
              );
            }

            if (errorFilter === 'soft' && softCards.length === 0) {
              return (
                <p className="text-xs text-[#6F5F4B] dark:text-[#A1A1AA] text-center py-6">
                  Chưa có gợi ý sửa mềm nào cho chương này.
                </p>
              );
            }

            return (
              <div className="space-y-2.5">
                {visibleMatches.map((m) => {
                  const ctx = buildLintContextSnippet(
                    chapter.human_final_draft,
                    m.start,
                    m.end,
                  );
                  return (
                    <div
                      key={m.id}
                      className="rounded-2xl border sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] oled:border-[#2A2A2A] oled:bg-[#141414] p-4 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono font-semibold text-[#8E5E1E] dark:text-[#60A5FA] min-w-0 truncate">
                          {m.ruleCode} · {m.label}
                        </span>
                        <span className="text-[#6F5F4B] dark:text-[#A1A1AA] whitespace-nowrap shrink-0">
                          {severityViMap[m.severity] ?? m.severity}
                        </span>
                      </div>
                      <div className="rounded-xl border sepia:border-[#E6DAC0] sepia:bg-[#F4ECD8]/70 dark:border-[#262626] dark:bg-[#141414] oled:border-[#222222] oled:bg-black px-3 py-2 text-xs leading-relaxed text-[#231B12] dark:text-[#E5E5E5]">
                        <span>{ctx.prefix}</span>
                        <mark className="rounded px-0.5 bg-red-500/20 text-red-800 dark:bg-red-500/28 dark:text-red-100 font-semibold">
                          {ctx.matched || m.matchedText}
                        </mark>
                        <span>{ctx.suffix}</span>
                      </div>
                      <p className="text-xs text-[#6F5F4B] dark:text-[#A1A1AA]">{m.note}</p>
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {onJumpToLintMatch && (
                          <button
                            type="button"
                            onClick={() => onJumpToLintMatch(m.id)}
                            className="min-h-[38px] px-3 rounded-xl border sepia:border-[#DFD2B6] dark:border-[#333333] sepia:bg-[#F1E8D2] dark:bg-[#232323] oled:bg-[#1B1B1B] text-xs font-semibold text-[#231B12] dark:text-[#E5E5E5] whitespace-nowrap nf-tap cursor-pointer"
                          >
                            Xem trong bản thảo →
                          </button>
                        )}
                        {m.suggestions.map((sug, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => onApplySingleFix(m, sug)}
                            className="min-h-[38px] px-3 rounded-xl border sepia:border-[#C89B54]/45 dark:border-[#3B82F6]/45 sepia:bg-[#C89B54]/12 dark:bg-[#3B82F6]/16 text-xs font-medium text-[#231B12] dark:text-[#F3F3F3] sepia:hover:bg-[#C89B54]/22 dark:hover:bg-[#3B82F6]/28 nf-tap cursor-pointer"
                          >
                            → {sug || '(Xóa bỏ cụm này)'}
                          </button>
                        ))}
                        {m.suggestions.length === 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setBannedPrefill({
                                nonce: Date.now(),
                                phrase: m.matchedText,
                                ruleId:
                                  m.ruleId && !m.ruleId.startsWith('fmt_') && !m.ruleId.startsWith('tone_')
                                    ? m.ruleId
                                    : undefined,
                                note: m.note,
                              });
                              setBannedTabFilter('all');
                              setSubTab('banned');
                            }}
                            className="inline-flex items-center gap-1 min-h-[38px] px-2.5 rounded-xl border sepia:border-[#C89B54]/45 dark:border-[#3B82F6]/45 sepia:bg-[#C89B54]/10 dark:bg-[#3B82F6]/14 text-[11px] font-semibold sepia:text-[#8C5E1A] dark:text-[#93C5FD] whitespace-nowrap nf-tap cursor-pointer"
                          >
                            <Plus className="w-3 h-3 shrink-0" />
                            <span>Gắn từ thay</span>
                          </button>
                        )}
                        {!m.ruleId.startsWith('tone_') && (
                          <button
                            type="button"
                            onClick={() => void onApplySingleFix(m, '')}
                            className="inline-flex items-center gap-1 min-h-[38px] px-2.5 rounded-xl border border-red-500/30 bg-red-500/8 text-[11px] font-semibold text-red-700 dark:text-red-300 whitespace-nowrap nf-tap cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3 shrink-0" />
                            <span>Xóa cụm này</span>
                          </button>
                        )}
                        {onIgnoreLintTermForChapter && (
                          <button
                            type="button"
                            onClick={() => void onIgnoreLintTermForChapter(m.matchedText)}
                            className="inline-flex items-center gap-1 min-h-[38px] px-2.5 rounded-xl border sepia:border-[#DFD2B6] dark:border-[#333333] text-[11px] font-medium text-[#2A2117] dark:text-[#D4D4D8] whitespace-nowrap nf-tap cursor-pointer"
                          >
                            <EyeOff className="w-3 h-3 shrink-0" />
                            <span>Bỏ qua Ch.{chapter.chapter_num}</span>
                          </button>
                        )}
                        {onToggleDisabledLintTerm && (
                          <button
                            type="button"
                            onClick={() => void onToggleDisabledLintTerm(m.matchedText, true)}
                            className="inline-flex items-center gap-1 min-h-[38px] px-2.5 rounded-xl border sepia:border-[#DFD2B6] dark:border-[#333333] text-[11px] font-medium text-[#6F5F4B] dark:text-[#A1A1AA] whitespace-nowrap nf-tap cursor-pointer"
                          >
                            <Ban className="w-3 h-3 shrink-0" />
                            <span>Tắt từ cấm</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </div>
      )}

      {/* TAB 2: QUẢN LÝ THẺ TỪ CẤM & TỪ THAY THẾ */}
      {subTab === 'banned' && (
        <BannedWordsTab
          ruleDocs={ruleDocs}
          chapterNum={chapter.chapter_num}
          disabledTerms={disabledLintTerms}
          ignoredTerms={ignoredTerms}
          initialFilter={bannedTabFilter}
          prefillRequest={bannedPrefill}
          onSaveBannedRule={async (payload) => {
            if (onSaveBannedRule) await onSaveBannedRule(payload);
          }}
          onDeleteBannedRule={async (rule) => {
            if (onDeleteBannedRule) await onDeleteBannedRule(rule);
          }}
          onToggleDisabledTerm={async (term, disabled) => {
            if (onToggleDisabledLintTerm) await onToggleDisabledLintTerm(term, disabled);
          }}
          onRestoreIgnoredTerm={async (term) => {
            if (onRestoreChapterIgnoredTerms) await onRestoreChapterIgnoredTerms(term);
          }}
        />
      )}

      {/* TAB 2: KHO LUẬT & TÔNG + KIỂM TRA XUNG ĐỘT TỪ CẤM */}
      {subTab === 'deadlock' && (
        <div className="space-y-4">
          {(() => {
            const criticalCount = deadlockReport.issues.filter(
              (i) => i.severity === 'critical',
            ).length;
            const toneWarningCount = deadlockReport.issues.filter(
              (i) => i.type === 'tone_collision',
            ).length;
            const totalWarnings = deadlockReport.issues.filter(
              (i) => i.severity !== 'critical',
            ).length;
            const isClean = criticalCount === 0 && totalWarnings === 0;
            const isWarningOnly = criticalCount === 0 && totalWarnings > 0;
            return (
              <div
                className={`rounded-2xl border p-4 flex items-center gap-3 text-xs ${
                  isClean
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : isWarningOnly
                      ? 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                      : 'border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300'
                }`}
              >
                {isClean ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : isWarningOnly ? (
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                ) : (
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                )}
                <span>
                  {isClean
                    ? `Kiểm tra xung đột từ cấm (${deadlockReport.checkedRules} quy tắc · 00d ↔ 00c ↔ Tông 1–4): Đạt chuẩn — Không có xung đột vòng lặp.`
                    : isWarningOnly
                      ? toneWarningCount === totalWarnings
                        ? `Không có xung đột cứng (00d ↔ 00c) · Có ${toneWarningCount} cảnh báo văn mẫu Tông`
                        : `Không có xung đột cứng (00d ↔ 00c) · Có ${totalWarnings} cảnh báo (${toneWarningCount} văn mẫu Tông)`
                      : `Kiểm tra xung đột từ cấm (${deadlockReport.checkedRules} quy tắc · 00d ↔ 00c ↔ Tông 1–4): Phát hiện ${deadlockReport.issues.length} xung đột từ vựng cần xử lý ngay.`}
                </span>
              </div>
            );
          })()}

          {deadlockReport.issues.length > 1 && (() => {
            const criticalCount = deadlockReport.issues.filter(
              (i) => i.severity === 'critical',
            ).length;
            const warningCount = deadlockReport.issues.filter(
              (i) => i.severity === 'warning',
            ).length;
            return (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {(
                  [
                    { id: 'all', label: `Tất cả (${deadlockReport.issues.length})` },
                    { id: 'critical', label: `Nghiêm trọng (${criticalCount})` },
                    { id: 'warning', label: `Cảnh báo (${warningCount})` },
                  ] as const
                ).map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setDeadlockFilter(pill.id)}
                    className={`min-h-[34px] px-3 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 border nf-tap cursor-pointer transition-colors ${
                      deadlockFilter === pill.id
                        ? 'sepia:border-[#C89B54] sepia:bg-[#C89B54]/18 sepia:text-[#8C5E1A] dark:border-[#3B82F6] dark:bg-[#3B82F6]/20 dark:text-[#93C5FD]'
                        : 'sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] sepia:text-[#6F5F4B] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] dark:text-[#A1A1AA]'
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>
            );
          })()}

          {deadlockReport.issues
            .filter((issue) => deadlockFilter === 'all' || issue.severity === deadlockFilter)
            .map((issue) => {
              const sourceDocKey: RuleDocKey =
                issue.sourceDocKey ??
                (issue.type === '00c_triggers_00d'
                  ? '00c'
                  : issue.type === 'tone_collision' && issue.toneScope
                    ? issue.toneScope
                    : '00d');
              const isCritical = issue.severity === 'critical';
              const handleIgnoreInTone = async () => {
                if (!issue.matchedText || issue.type !== 'tone_collision') return;
                const candidateKey = issue.sourceDocKey ?? issue.toneScope;
                const validToneKeys: RuleDocKey[] = ['tone_1', 'tone_2', 'tone_3', 'tone_4'];
                if (!candidateKey || !validToneKeys.includes(candidateKey)) return;
                const toneDoc = ruleDocs.find((d) => d.doc_key === candidateKey);
                if (!toneDoc) return;
                const trimmedTerm = issue.matchedText.trim().replace(/\s*-->\s*/g, ' ');
                const normalizedNew = normalizeToneCompareText(trimmedTerm);
                const commentLine = `<!-- allow-in-tone: ${trimmedTerm} -->`;
                const existingComments = Array.from(
                  toneDoc.content_md.matchAll(/<!--\s*allow-in-tone\s*:\s*([\s\S]*?)-->/gi),
                ).flatMap((m) => (m[1] ?? '').split(/[;\r\n]+/));
                const alreadyAllowed = existingComments.some(
                  (part) => normalizeToneCompareText(part) === normalizedNew,
                );
                const nextContent =
                  alreadyAllowed || toneDoc.content_md.includes(commentLine)
                    ? toneDoc.content_md
                    : `${toneDoc.content_md.trimEnd()}\n${commentLine}\n`;
                await onSaveRuleDoc({
                  ...toneDoc,
                  content_md: nextContent,
                  updated_at: new Date().toISOString(),
                });
                setRuleSavedMsg(`Đã bỏ qua “${trimmedTerm}” ở ${toneDoc.title}.`);
                setTimeout(() => setRuleSavedMsg(null), 2200);
              };

              return (
                <div
                  key={issue.id}
                  className="rounded-2xl border sepia:border-[#DFD2B6] dark:border-[#2E2E2E] sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#1A1A1A] p-3.5 space-y-2 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold whitespace-nowrap ${
                          isCritical
                            ? 'bg-red-500/14 text-red-700 dark:text-red-300 border border-red-500/30'
                            : 'bg-amber-500/14 text-amber-800 dark:text-amber-300 border border-amber-500/30'
                        }`}
                      >
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        <span>{isCritical ? 'Nghiêm trọng' : 'Cảnh báo'}</span>
                      </span>
                      <span className="font-mono text-[11px] font-semibold sepia:text-[#8C5E1A] dark:text-[#60A5FA]">
                        {issue.sourceRule} ↔ {issue.targetRule}
                      </span>
                    </div>
                    {issue.sourceLine && (
                      <span className="font-mono text-[10.5px] text-[#6F5F4B] dark:text-[#A1A1AA] whitespace-nowrap">
                        Dòng {issue.sourceLine}
                      </span>
                    )}
                  </div>

                  {issue.sourceExcerpt && (
                    <div className="rounded-xl border sepia:border-[#E6DAC0] sepia:bg-[#F4ECD8]/70 dark:border-[#262626] dark:bg-[#141414] oled:border-[#222222] oled:bg-black px-3 py-2 font-mono text-[11px] leading-relaxed text-[#231B12] dark:text-[#E5E5E5] break-words">
                      {renderHighlightedSnippet(
                        issue.sourceExcerpt,
                        issue.matchedText,
                        isCritical ? 'red' : 'amber',
                      )}
                    </div>
                  )}

                  <p className="text-neutral-800 dark:text-[#F3F3F3] leading-relaxed">
                    {issue.summary}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        setFocusEditorState({
                          open: true,
                          docKey: sourceDocKey,
                          focusNeedle: issue.matchedText,
                          focusLine: issue.sourceLine,
                          issueSummary: issue.summary,
                        })
                      }
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl border sepia:border-[#C89B54]/45 dark:border-[#3B82F6]/45 sepia:bg-[#C89B54]/10 dark:bg-[#3B82F6]/15 text-[#8C5E1A] dark:text-[#60A5FA] text-xs font-semibold whitespace-nowrap nf-tap cursor-pointer"
                    >
                      <span>Sửa trong {issue.sourceRule}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        let needle = issue.matchedText || issue.targetRule;
                        if (issue.targetRule) {
                          const doc00d = ruleDocs.find((d) => d.doc_key === '00d');
                          if (doc00d) {
                            const rules00d = Array.isArray(doc00d.structured_json)
                              ? doc00d.structured_json
                              : (compileStructuredRulesForDoc('00d', doc00d.content_md) ?? []);
                            const matchedRule = rules00d.find(
                              (r) =>
                                r.code.trim().toLowerCase() ===
                                issue.targetRule!.trim().toLowerCase(),
                            );
                            if (matchedRule) {
                              const lit = matchedRule.pattern
                                ? extractRawLiteralFromPattern(matchedRule.pattern)
                                : '';
                              needle = (lit || matchedRule.label || needle).trim();
                            }
                          }
                        }
                        setFocusEditorState({
                          open: true,
                          docKey: '00d',
                          focusNeedle: needle,
                          focusLine: issue.targetLine,
                          issueSummary: issue.summary,
                        });
                      }}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl border sepia:border-[#DFD2B6] dark:border-[#333333] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#242424] text-[#2A2117] dark:text-[#D4D4D8] text-xs font-semibold whitespace-nowrap nf-tap cursor-pointer"
                    >
                      <span>Xem luật {issue.targetRule}</span>
                    </button>
                    {issue.type === 'tone_collision' && issue.matchedText && (
                      <button
                        type="button"
                        onClick={() => void handleIgnoreInTone()}
                        className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl border sepia:border-[#DFD2B6] dark:border-[#333333] text-[11px] font-medium text-[#6F5F4B] dark:text-[#A1A1AA] hover:text-[#231B12] dark:hover:text-white whitespace-nowrap nf-tap cursor-pointer"
                      >
                        <span>Bỏ qua ở Tông này</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

          {/* Embedded Kho luật & Tông Editor */}
          <div className="rounded-2xl border sepia:border-[#DFD2B6] dark:border-[#2E2E2E] sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#1A1A1A] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-neutral-900 dark:text-[#F5F5F5]">
                <FileCode2 className="w-4 h-4 sepia:text-[#8C5E1A] dark:text-[#60A5FA]" />
                <span>Kho luật &amp; Tông (00a–00d · Tông 1–4)</span>
              </div>
              {ruleSavedMsg && (
                <span className="text-[11px] text-emerald-600 dark:text-emerald-400">
                  {ruleSavedMsg}
                </span>
              )}
            </div>

            <select
              value={selectedRuleKey}
              onChange={(e) => setSelectedRuleKey(e.target.value as RuleDocKey)}
              className="w-full min-h-[42px] px-3.5 rounded-xl border sepia:border-[#DDD0B3] dark:border-[#2E2E2E] sepia:bg-[#EDE3CB] oled:bg-[#171717] dark:bg-[#212121] text-xs text-neutral-900 dark:text-[#F5F5F5]"
            >
              {(
                [
                  {
                    label: 'Luật lõi (00a–00d)',
                    keys: ['00a', '00b', '00c', '00d'] as RuleDocKey[],
                  },
                  {
                    label: 'Tông giọng (Tông 1–4)',
                    keys: ['tone_1', 'tone_2', 'tone_3', 'tone_4'] as RuleDocKey[],
                  },
                ] as const
              ).map((group) => (
                <optgroup key={group.label} label={group.label}>
                  {group.keys.map((key) => {
                    const opt = ALL_RULE_DOC_OPTIONS.find((o) => o.key === key);
                    const existing = ruleDocs.find((d) => d.doc_key === key);
                    const displayTitle = existing
                      ? existing.title.replace(/^00D\b/, '00d')
                      : (opt?.label ?? key);
                    return (
                      <option key={key} value={key}>
                        {existing ? `${displayTitle} (đã lưu)` : `${displayTitle} (trống)`}
                      </option>
                    );
                  })}
                </optgroup>
              ))}
            </select>

            {onOpenSkillsHub && (
              <div className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 sepia:bg-[#EDE3CB]/60 dark:bg-[#212121] oled:bg-[#171717] text-[11px]">
                <span className="text-[#6F5F4B] dark:text-[#A1A1AA]">
                  Các prompt kỹ năng (6 bước + 4 bảo trì) nằm ở màn hình riêng.
                </span>
                <button
                  type="button"
                  onClick={onOpenSkillsHub}
                  className="min-h-[32px] px-3 rounded-full sepia:bg-[#C89B54]/18 sepia:text-[#8C5E1A] dark:bg-[#2A2A2A] dark:text-[#60A5FA] font-semibold whitespace-nowrap shrink-0 nf-tap cursor-pointer"
                >
                  Quản lý 10 Kỹ năng →
                </button>
              </div>
            )}

            <CleanMarkdownViewer
              key={selectedRuleKey}
              markdown={ruleDraft}
              editable
              defaultMode="read"
              onChange={setRuleDraft}
              maxHeightClass="max-h-[55vh]"
              editRows={12}
              placeholder="Nội dung tài liệu luật hoặc tông giọng..."
              ariaLabel="Nội dung tài liệu luật và tông"
            />

            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-neutral-500 dark:text-[#A1A1AA]">
                Tự động kiểm tra xung đột từ cấm ngay khi bạn chỉnh sửa.
              </span>
              <button
                type="button"
                onClick={async () => {
                  const target = ruleDocs.find((d) => d.doc_key === selectedRuleKey);
                  const payload: RuleDocRecord = target
                    ? {
                        ...target,
                        content_md: ruleDraft,
                        updated_at: new Date().toISOString(),
                      }
                    : {
                        id: createUuid(),
                        project_id: chapter.project_id,
                        doc_key: selectedRuleKey,
                        title: selectedRuleKey.toUpperCase(),
                        content_md: ruleDraft,
                        structured_json: null,
                        updated_at: new Date().toISOString(),
                      };
                  await onSaveRuleDoc(payload);
                  setRuleSavedMsg(`Đã lưu ${payload.title}`);
                  setTimeout(() => setRuleSavedMsg(null), 1800);
                }}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#2563EB] dark:text-white text-xs font-semibold sepia:hover:bg-[#D4A359] dark:hover:bg-[#1D4ED8] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5 shrink-0" />
                <span>Lưu luật</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: KHÓA SỔ CHƯƠNG */}
      {subTab === 'lockin' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-neutral-500 dark:text-[#A1A1AA]">
              Tỷ lệ giữ văn AI hiện tại: <strong className="font-mono">{liveRetention}%</strong>
            </span>
            <button
              type="button"
              disabled={isPipelineRunning}
              onClick={onRunStep7ExtractDelta}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border sepia:border-[#C89B54]/60 dark:border-[#3B82F6]/60 text-xs font-medium text-[#9A6B26] dark:text-[#60A5FA] sepia:hover:bg-[#C89B54]/10 dark:hover:bg-[#3B82F6]/15 disabled:opacity-50 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Trợ lý trích xuất biến động (Bước 7)</span>
            </button>
          </div>

          {/* Summary & No-Repeat Checklist */}
          <div className="rounded-2xl border sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] oled:border-[#2A2A2A] oled:bg-[#141414] p-4 space-y-3">
            <label className="block space-y-1.5 text-xs">
              <span className="font-semibold text-[#231B12] dark:text-[#D4D4D8]">
                Tóm tắt ngắn chương này (≤120 từ)
              </span>
              <textarea
                rows={3}
                value={summaryDraft}
                onChange={(e) => {
                  const val = e.target.value;
                  setSummaryDraft(val);
                  scheduleMetaSave({ summary_short: val });
                }}
                onBlur={() => flushPendingMetaSave(chapter.id)}
                className="w-full rounded-xl border sepia:border-[#D5C6A5] sepia:bg-[#F4ECD8] dark:border-[#303030] dark:bg-[#171717] oled:bg-black p-3 text-xs text-[#231B12] dark:text-[#F5F5F5] focus:outline-none sepia:focus:border-[#C89B54] dark:focus:border-[#3B82F6]"
              />
            </label>
            <label className="block space-y-1.5 text-xs">
              <span className="font-semibold text-[#231B12] dark:text-[#D4D4D8]">
                Danh sách chi tiết cấm lặp ở chương sau
              </span>
              <textarea
                rows={2}
                value={noRepeatDraft}
                onChange={(e) => {
                  const val = e.target.value;
                  setNoRepeatDraft(val);
                  scheduleMetaSave({ no_repeat_checklist: val });
                }}
                onBlur={() => flushPendingMetaSave(chapter.id)}
                className="w-full rounded-xl border sepia:border-[#D5C6A5] sepia:bg-[#F4ECD8] dark:border-[#303030] dark:bg-[#171717] oled:bg-black p-3 text-xs text-[#231B12] dark:text-[#F5F5F5] focus:outline-none sepia:focus:border-[#C89B54] dark:focus:border-[#3B82F6]"
              />
            </label>
          </div>

          {/* Đoạn nối cuối chương (Collapsible to keep lock-in screen concise) */}
          <CollapsibleSection
            title="Đoạn nối cuối chương"
            subtitle={`Tự cắt tròn đoạn 200–250 từ · Hiện có ${liveBridgeWordCount} từ`}
            defaultOpen={false}
          >
            <p className="text-xs leading-relaxed text-[#5D4E3B] dark:text-[#A6ADB9] max-h-40 overflow-y-auto whitespace-pre-wrap">
              {liveBridge || 'Chưa đủ văn bản để trích đoạn nối chương.'}
            </p>
          </CollapsibleSection>

          {/* Trạm dừng 2 Bảng Duyệt Biến Động Từng Dòng */}
          {lockinDelta && (
            <LockinDeltaReviewPanel
              chapterNum={chapter.chapter_num}
              delta={lockinDelta}
              codexEntries={codexEntries}
              committing={locking}
              onCommit={async (filteredDelta) => {
                flushPendingMetaSave(chapter.id);
                setLocking(true);
                try {
                  const hasMeta = Boolean(
                    filteredDelta.summary_short?.trim() || filteredDelta.no_repeat_checklist?.trim(),
                  );
                  await onCommitLockinDelta({
                    ...filteredDelta,
                    summary_short: hasMeta
                      ? summaryDraft.trim() || filteredDelta.summary_short
                      : filteredDelta.summary_short,
                    no_repeat_checklist: hasMeta
                      ? noRepeatDraft.trim() || filteredDelta.no_repeat_checklist
                      : filteredDelta.no_repeat_checklist,
                    bridge_excerpt: liveBridge || filteredDelta.bridge_excerpt,
                  });
                } finally {
                  setLocking(false);
                }
              }}
            />
          )}

          {/* Biến động chờ duyệt -> Hồ sơ truyện & Lịch sử */}
          <div className="rounded-2xl border sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] oled:border-[#2A2A2A] oled:bg-[#141414] p-4 space-y-3">
            <h4 className="font-display text-sm font-semibold text-[#231B12] dark:text-[#F5F5F5]">
              Biến động chờ duyệt → Hồ sơ truyện &amp; Lịch sử
            </h4>
            {chapter.delta_log.length === 0 ? (
              <p className="text-xs text-[#6F5F4B] dark:text-[#A1A1AA]">Không có biến động nào đang chờ duyệt.</p>
            ) : (
              chapter.delta_log.map((delta) => (
                <div
                  key={delta.id}
                  className="rounded-xl border sepia:border-[#EAE0C8] sepia:bg-[#F4ECD8]/70 dark:border-[#242424] dark:bg-[#171717] oled:bg-black p-3 flex items-start justify-between gap-3"
                >
                  <div className="space-y-0.5 text-xs min-w-0">
                    <div className="font-mono text-xs font-semibold text-[#8E5E1E] dark:text-[#60A5FA]">
                      {delta.entity_code} ·{' '}
                      {delta.change_type === 'archived'
                        ? 'Lưu trữ'
                        : delta.change_type === 'created'
                          ? 'Tạo mới'
                          : 'Cập nhật'}
                    </div>
                    <div className="text-[#231B12] dark:text-[#F3F3F3]">{delta.summary}</div>
                    <div className="text-[#6F5F4B] dark:text-[#A1A1AA]">{delta.after_state}</div>
                  </div>
                  <button
                    type="button"
                    disabled={delta.applied}
                    onClick={() => onApplyDeltaItem(delta)}
                    className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold nf-tap shrink-0 cursor-pointer ${
                      delta.applied
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : 'sepia:bg-[#C89B54]/18 dark:bg-[#3B82F6]/22 text-[#8E5E1E] dark:text-[#60A5FA] sepia:hover:bg-[#C89B54]/28 dark:hover:bg-[#3B82F6]/30'
                    }`}
                  >
                    {delta.applied ? <Check className="w-4 h-4" /> : 'Áp dụng'}
                  </button>
                </div>
              ))
            )}
          </div>

          {/* Static Khóa sổ chương CTA (only shown when no LockinDeltaReviewPanel is active) */}
          {!lockinDelta && (
            <div className="mt-4 p-2.5 rounded-2xl border sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] oled:border-[#2A2A2A] oled:bg-[#141414]">
              <button
                type="button"
                disabled={locking}
                onClick={handleLock}
                className="w-full min-h-[52px] px-4 py-2 rounded-xl sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#2563EB] dark:text-white flex flex-col items-center justify-center gap-0.5 sepia:hover:bg-[#d5a962] dark:hover:bg-[#1D4ED8] disabled:opacity-50 nf-tap cursor-pointer"
              >
                <span className="inline-flex items-center gap-2 text-sm font-semibold">
                  <Lock className="w-4 h-4 shrink-0" />
                  <span>
                    {locking
                      ? 'Đang khóa sổ...'
                      : `Khóa sổ Ch.${chapter.chapter_num}`}
                  </span>
                </span>
                {!locking && (
                  <span className="text-[11px] font-medium opacity-80 font-mono tabular-nums">
                    {`${liveRetention}% giữ văn AI`}
                  </span>
                )}
              </button>
            </div>
          )}

          {onOpenExportStudio && (
            <button
              type="button"
              onClick={onOpenExportStudio}
              className="w-full min-h-[44px] px-4 rounded-2xl border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8] sepia:text-[#8C5E1A] dark:border-[#333333] dark:bg-[#1A1A1A] dark:text-[#60A5FA] oled:border-[#2F2F2F] oled:bg-[#141414] oled:text-[#60A5FA] text-xs font-semibold inline-flex items-center justify-center gap-2 nf-tap cursor-pointer"
            >
              <span>Xuất bản (.txt / .md / .epub / .docx)</span>
            </button>
          )}
        </div>
      )}

      {/* TAB 4: NHẬT KÝ SỬA TAY & TIẾN HÓA 5 CHƯƠNG */}
      {subTab === 'evolution' && (
        <div className="space-y-4">
          <div className="rounded-2xl border sepia:border-[#DFD2B6] dark:border-[#2E2E2E] sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#1A1A1A] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <GitCompare className="w-4 h-4 sepia:text-[#8C5E1A] dark:text-[#60A5FA]" />
                <div>
                  <div className="text-xs font-medium text-neutral-900 dark:text-[#F5F5F5]">
                    Nhật ký sửa tay · Tiến hóa 5 chương
                  </div>
                  <div className="text-[11px] text-neutral-500 dark:text-[#A1A1AA]">
                    Ch.{chapter.chapter_num} hiện tại: giữ {liveRetention}% văn AI (chưa khóa sổ)
                  </div>
                </div>
              </div>
              <div className="font-mono tabular-nums text-lg font-semibold text-[#9A6B26] dark:text-[#60A5FA]">
                {avgRetention}%
              </div>
            </div>

            <button
              type="button"
              disabled={recentFiveDiffs.length === 0}
              onClick={() => {
                const deltas = recentFiveDiffs.map(
                  (d) => countWords(d.human_text) - countWords(d.ai_text),
                );
                const avgDelta =
                  deltas.length > 0
                    ? Math.round(deltas.reduce((a, b) => a + b, 0) / deltas.length)
                    : 0;
                const trendLabel =
                  avgDelta > 2
                    ? `Tác giả thường viết mở rộng thêm ~${avgDelta} từ/đoạn để tăng chi tiết thực chiến & cử chỉ.`
                    : avgDelta < -2
                      ? `Tác giả thường cắt gọn ~${Math.abs(avgDelta)} từ/đoạn để nhịp văn dứt khoát hơn.`
                      : 'Độ dài bản thảo AI gần khớp nhịp đọc tay của tác giả.';
                const suggestions: string[] = [
                  avgRetention < 85
                    ? 'Tỷ lệ giữ văn dưới 85%: nên bổ sung thêm cặp từ thay thế vào 00c và khóa từ tủ AI vào 00d.'
                    : 'Tỷ lệ giữ văn ổn định (≥85%): văn phong AI đang bám sát khẩu khí gốc của truyện.',
                  avgDelta > 2
                    ? 'Gợi ý cập nhật Tông 2 / 00a: khuyến khích tả rõ thao tác vật lý và phản ứng sinh động của dàn nữ chính.'
                    : 'Gợi ý cập nhật 00a: duy trì tách đoạn 1–2 câu thoáng mắt trên điện thoại cho cảnh hành động/cơ quan.',
                ];
                setBatchAnalysis({
                  analyzedCount: recentFiveDiffs.length,
                  avgRetention,
                  avgWordDelta: avgDelta,
                  trendLabel,
                  suggestions,
                });
              }}
              className="w-full min-h-[42px] rounded-xl sepia:bg-[#C89B54]/15 dark:bg-[#3B82F6]/18 text-[#8E5E1E] dark:text-[#60A5FA] text-xs font-semibold sepia:hover:bg-[#C89B54]/25 dark:hover:bg-[#3B82F6]/30 disabled:opacity-50 transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Phân tích thói quen sửa tay ({recentFiveDiffs.length} chương gần nhất)</span>
            </button>
          </div>

          {batchAnalysis && (
            <div className="rounded-2xl border sepia:border-[#C89B54]/50 dark:border-[#3B82F6]/50 sepia:bg-[#C89B54]/8 dark:bg-[#1A1A1A] p-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-sm font-semibold text-neutral-900 dark:text-[#F5F5F5]">
                  Kết quả phân tích nhật ký sửa tay ({batchAnalysis.analyzedCount} chương)
                </span>
                <span className="font-mono tabular-nums text-[11px] text-[#9A6B26] dark:text-[#60A5FA]">
                  Chênh lệch {batchAnalysis.avgWordDelta >= 0 ? `+${batchAnalysis.avgWordDelta}` : batchAnalysis.avgWordDelta} từ/mẫu
                </span>
              </div>
              <p className="text-neutral-700 dark:text-[#D4D4D8]">{batchAnalysis.trendLabel}</p>
              <ul className="space-y-1 list-disc pl-4 text-neutral-600 dark:text-[#A6ADB9]">
                {batchAnalysis.suggestions.map((sug, i) => (
                  <li key={i}>{sug}</li>
                ))}
              </ul>
              <div className="pt-1 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedRuleKey('00d');
                    setSubTab('deadlock');
                  }}
                  className="min-h-[36px] px-3 rounded-xl border sepia:border-[#C89B54]/60 dark:border-[#3B82F6]/60 text-xs font-medium text-[#8E5E1E] dark:text-[#60A5FA] sepia:hover:bg-[#C89B54]/15 dark:hover:bg-[#3B82F6]/18 cursor-pointer"
                >
                  Sửa luật 00d &amp; Kiểm tra xung đột
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedRuleKey('tone_2');
                    setSubTab('deadlock');
                  }}
                  className="min-h-[36px] px-3 rounded-xl border sepia:border-[#DFD2B6] dark:border-[#333333] text-xs font-medium text-neutral-700 dark:text-[#D4D4D8] cursor-pointer"
                >
                  Tinh chỉnh Tông 2
                </button>
              </div>
            </div>
          )}

          {/* Compact Link Card to SkillsHubView (removes duplicate inline maintenance runner) */}
          {settings &&
            (() => {
              const readyCount = MAINTENANCE_TASKS.filter((task) =>
                ruleDocs.some((d) => d.doc_key === task.key && d.content_md.trim().length > 0),
              ).length;
              const slot = resolveMaintenanceSlot(settings);
              return (
                <div className="rounded-2xl border sepia:border-[#DDD0B3] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] oled:border-[#262626] oled:bg-[#141414] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5 font-semibold text-[#231B12] dark:text-[#F5F5F5]">
                      <Wand2 className="w-4 h-4 sepia:text-[#8C5E1A] dark:text-[#60A5FA] shrink-0" />
                      <span>Kỹ năng Bảo trì &amp; Tiến hóa ({readyCount}/{MAINTENANCE_TASKS.length})</span>
                    </div>
                    <p className="text-[11px] text-[#6F5F4B] dark:text-[#A1A1AA] leading-relaxed">
                      Đã nạp {readyCount}/{MAINTENANCE_TASKS.length} skill bảo trì · mô hình{' '}
                      <span className="font-mono">{slot.provider} · {slot.model}</span>
                    </p>
                  </div>
                  {onOpenSkillsHub && (
                    <button
                      type="button"
                      onClick={onOpenSkillsHub}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 rounded-full sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-white dark:text-black dark:hover:bg-neutral-200 text-xs font-semibold whitespace-nowrap shrink-0 nf-tap cursor-pointer"
                    >
                      <span>Mở Kỹ năng Bảo trì →</span>
                    </button>
                  )}
                </div>
              );
            })()}

          <div className="space-y-2.5">
            {recentFiveDiffs.map((diff) => (
              <details
                key={diff.id}
                className="rounded-2xl border sepia:border-[#DFD2B6] dark:border-[#2E2E2E] sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#1A1A1A] p-3.5 group"
              >
                <summary className="list-none cursor-pointer space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold text-neutral-900 dark:text-[#F5F5F5]">
                      Chương {diff.chapter_num}
                    </span>
                    <span className="font-mono tabular-nums text-[#9A6B26] dark:text-[#60A5FA]">
                      Giữ văn AI {diff.retention_rate}%
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full sepia:bg-[#EAE0C8] oled:bg-[#212121] dark:bg-[#262626] overflow-hidden">
                    <div
                      className="h-full sepia:bg-[#C89B54] dark:bg-[#3B82F6]"
                      style={{ width: `${Math.min(100, Math.max(0, diff.retention_rate))}%` }}
                    />
                  </div>
                </summary>
                <div className="mt-3 pt-3 border-t border-neutral-100 dark:border-[#242424] grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="space-y-1">
                    <div className="text-[11px] font-medium text-neutral-400">
                      Bản nháp AI đã lọc sạch
                    </div>
                    <p className="text-neutral-600 dark:text-[#A6ADB9] leading-relaxed">
                      {diff.ai_text}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <div className="text-[11px] font-medium text-[#9A6B26] dark:text-[#60A5FA]">
                      Bản thảo tác giả chốt cuối
                    </div>
                    <p className="text-neutral-800 dark:text-[#F3F3F3] leading-relaxed">
                      {diff.human_text}
                    </p>
                  </div>
                </div>
              </details>
            ))}
          </div>
        </div>
      )}

      <RuleFocusEditorModal
        open={focusEditorState.open}
        doc={ruleDocs.find((d) => d.doc_key === focusEditorState.docKey) ?? null}
        focusNeedle={focusEditorState.focusNeedle}
        focusLine={focusEditorState.focusLine}
        issueSummary={focusEditorState.issueSummary}
        onClose={() => setFocusEditorState((prev) => ({ ...prev, open: false }))}
        onSave={async (updatedContentMd) => {
          const target = ruleDocs.find((d) => d.doc_key === focusEditorState.docKey);
          if (!target) return;
          const payload: RuleDocRecord = {
            ...target,
            content_md: updatedContentMd,
            structured_json: compileStructuredRulesForDoc(target.doc_key, updatedContentMd),
            updated_at: new Date().toISOString(),
          };
          await onSaveRuleDoc(payload);
          if (selectedRuleKey === target.doc_key) {
            setRuleDraft(updatedContentMd);
          }
          setRuleSavedMsg(`Đã lưu ${target.title}`);
          setTimeout(() => setRuleSavedMsg(null), 2000);
        }}
      />
    </div>
  );
};
