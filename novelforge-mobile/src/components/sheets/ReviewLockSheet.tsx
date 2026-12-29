import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  CloudUpload,
  FileCode2,
  GitCompare,
  Loader2,
  Lock,
  Save,
  ShieldAlert,
  Sparkles,
  Undo2,
  Wand2,
  X,
} from 'lucide-react';
import { runDeadlockTest } from '../../engines/deadlockTester';
import { compileStructuredRulesForDoc } from '../../engines/ruleDocParser';
import {
  MAINTENANCE_TASKS,
  resolveMaintenanceSlot,
  runMaintenanceSkill,
  type MaintenanceTaskKey,
} from '../../engines/maintenanceEngine';
import { computeBridgeExcerpt, computeRetentionRate, countWords } from '../../engines/tier1Linter';
import { ALL_RULE_DOC_OPTIONS } from '../../storage/pipelineMeta';
import { createUuid } from '../../utils/uuid';
import { CollapsibleSection } from '../ui/MobilePrimitives';
import type {
  ArcOutlineRecord,
  ChapterDeltaItem,
  ChapterRecord,
  CodexEntry,
  HumanEditDiffRecord,
  KnowledgeMatrixEntry,
  RuleDocKey,
  RuleDocRecord,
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
  allChapters?: ChapterRecord[];
  activeArc?: ArcOutlineRecord | null;
  codexEntries?: CodexEntry[];
  knowledgeMatrix?: KnowledgeMatrixEntry[];
  settings?: StudioSettings;
  ruleDocs: RuleDocRecord[];
  lintReport: Tier1LintReport;
  humanEditDiffs: HumanEditDiffRecord[];
  activeRun: PipelineRunRecord | null;
  isPipelineRunning: boolean;
  initialSubTab?: 'errors' | 'deadlock' | 'lockin' | 'evolution';
  onApplySingleFix: (match: LintMatch, replacement: string) => Promise<void>;
  onApplyAllDeterministicFixes: () => Promise<void>;
  onUndoHardPatch: (span: AppliedHardPatchSpan) => Promise<void>;
  onRespondSoftFix: (card: InteractiveSoftFixCard, decision: 'accepted' | 'rejected') => Promise<void>;
  onAcceptAllSoftFixes: () => Promise<void>;
  onApplyDeltaItem: (delta: ChapterDeltaItem) => Promise<void>;
  onUpdateChapterMeta: (patch: Partial<ChapterRecord>) => Promise<void>;
  onRunStep7ExtractDelta: () => Promise<void>;
  onCommitLockinDelta: (delta: LockinDelta) => Promise<void>;
  onLockChapter: () => Promise<void>;
  onSaveRuleDoc: (doc: RuleDocRecord) => Promise<void>;
  onPushBackupToDrive?: () => Promise<{ name: string; url?: string }>;
}

export const ReviewLockSheet: React.FC<ReviewLockSheetProps> = ({
  chapter,
  allChapters = [],
  activeArc = null,
  codexEntries = [],
  knowledgeMatrix = [],
  settings,
  ruleDocs,
  lintReport,
  humanEditDiffs,
  activeRun,
  isPipelineRunning,
  initialSubTab = 'errors',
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
  onPushBackupToDrive,
}) => {
  const [driveBackupBusy, setDriveBackupBusy] = useState(false);
  const [driveBackupNotice, setDriveBackupNotice] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const [subTab, setSubTab] = useState<'errors' | 'deadlock' | 'lockin' | 'evolution'>(
    initialSubTab,
  );
  const [locking, setLocking] = useState(false);
  const [selectedRuleKey, setSelectedRuleKey] = useState<RuleDocKey>('00d');
  const [ruleDraft, setRuleDraft] = useState('');
  const [ruleSavedMsg, setRuleSavedMsg] = useState<string | null>(null);
  const ruleTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const pendingJumpRef = useRef<{ docKey: RuleDocKey; needles: string[] } | null>(null);
  const [batchAnalysis, setBatchAnalysis] = useState<{
    analyzedCount: number;
    avgRetention: number;
    avgWordDelta: number;
    trendLabel: string;
    suggestions: string[];
  } | null>(null);
  const [selectedMaintTask, setSelectedMaintTask] = useState<MaintenanceTaskKey>('skill_evolve');
  const [maintNote, setMaintNote] = useState('');
  const [maintBusy, setMaintBusy] = useState(false);
  const [maintError, setMaintError] = useState<string | null>(null);
  const [maintOutput, setMaintOutput] = useState<{
    taskTitle: string;
    text: string;
    costUsd: number;
    tokens: number;
  } | null>(null);

  const [debouncedRuleDraft, setDebouncedRuleDraft] = useState(ruleDraft);
  const [summaryDraft, setSummaryDraft] = useState(chapter.summary_short);
  const [noRepeatDraft, setNoRepeatDraft] = useState(chapter.no_repeat_checklist);
  const metaSaveTimerRef = useRef<number | null>(null);
  const pendingMetaPatchRef = useRef<Partial<Pick<ChapterRecord, 'summary_short' | 'no_repeat_checklist'>> | null>(null);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const highlightInRuleTextarea = (text: string, needles: string[]) => {
    const el = ruleTextareaRef.current;
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const lowerText = text.toLowerCase();
    for (const raw of needles) {
      const needle = raw?.trim();
      if (!needle) continue;
      let idx = text.indexOf(needle);
      if (idx < 0) idx = lowerText.indexOf(needle.toLowerCase());
      if (idx >= 0) {
        const end = idx + needle.length;
        el.focus();
        el.setSelectionRange(idx, end);
        const before = text.slice(0, idx);
        const lineIndex = before.split('\n').length - 1;
        const computedLineHeight = Number.parseFloat(window.getComputedStyle(el).lineHeight) || 18;
        el.scrollTop = Math.max(0, lineIndex * computedLineHeight - el.clientHeight / 3);
        return;
      }
    }
    el.focus();
  };

  const handleJumpToRuleConflict = (docKey: RuleDocKey, needles: string[]) => {
    const cleanNeedles = needles.filter((n) => n.trim().length > 0);
    if (selectedRuleKey === docKey) {
      highlightInRuleTextarea(ruleDraft, cleanNeedles);
      return;
    }
    pendingJumpRef.current = { docKey, needles: cleanNeedles };
    setSelectedRuleKey(docKey);
  };

  useEffect(() => {
    const target = ruleDocs.find((d) => d.doc_key === selectedRuleKey);
    const nextContent = target?.content_md ?? '';
    setRuleDraft(nextContent);
    setDebouncedRuleDraft(nextContent);
    const pending = pendingJumpRef.current;
    if (pending && pending.docKey === selectedRuleKey) {
      pendingJumpRef.current = null;
      window.requestAnimationFrame(() => {
        window.setTimeout(() => {
          highlightInRuleTextarea(nextContent, pending.needles);
        }, 40);
      });
    }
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

  const flushPendingMetaSave = () => {
    if (metaSaveTimerRef.current) {
      window.clearTimeout(metaSaveTimerRef.current);
      metaSaveTimerRef.current = null;
    }
    if (pendingMetaPatchRef.current) {
      const patch = pendingMetaPatchRef.current;
      pendingMetaPatchRef.current = null;
      onUpdateChapterMeta(patch);
    }
  };

  useEffect(() => {
    return () => {
      flushPendingMetaSave();
    };
  }, []);

  const scheduleMetaSave = (patch: Partial<Pick<ChapterRecord, 'summary_short' | 'no_repeat_checklist'>>) => {
    pendingMetaPatchRef.current = { ...(pendingMetaPatchRef.current ?? {}), ...patch };
    if (metaSaveTimerRef.current) {
      window.clearTimeout(metaSaveTimerRef.current);
    }
    metaSaveTimerRef.current = window.setTimeout(() => {
      flushPendingMetaSave();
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

  const handleLock = async () => {
    setLocking(true);
    try {
      if (lockinDelta) {
        await onCommitLockinDelta({
          ...lockinDelta,
          summary_short: chapter.summary_short || lockinDelta.summary_short,
          no_repeat_checklist: chapter.no_repeat_checklist || lockinDelta.no_repeat_checklist,
          bridge_excerpt: liveBridge,
        });
      } else {
        await onLockChapter();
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
      {/* Sticky 4 Sub-Tabs (Horizontal Scroll — never clips at 375px) */}
      <div className="sticky top-[57px] z-20 -mx-4 sm:-mx-6 px-4 sm:px-6 pt-2.5 pb-2.5 border-b sepia:border-[#DFD2B6]/80 dark:border-[#222733]/80 oled:border-[#2A2A2A] sepia:bg-[#F4ECD8]/95 dark:bg-[#141414]/95 oled:bg-black/95 backdrop-blur-md">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar whitespace-nowrap">
          {(
            [
              { id: 'errors', label: `Lỗi (${lintReport.matches.length + pendingSoftCount})` },
              { id: 'deadlock', label: 'Kho luật' },
              { id: 'lockin', label: 'Khóa sổ' },
              { id: 'evolution', label: 'Tiến hóa' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`min-h-[44px] px-4 rounded-xl border text-xs font-semibold nf-tap whitespace-nowrap shrink-0 cursor-pointer ${
                subTab === tab.id
                  ? 'sepia:border-[#C89B54] dark:border-[#3B82F6] sepia:bg-[#C89B54]/18 dark:bg-[#3B82F6]/22 text-[#8C5E1A] dark:text-[#60A5FA] shadow-xs'
                  : 'sepia:border-[#DDD0B3] sepia:bg-[#FAF5E8] dark:border-[#242934] dark:bg-[#212121] oled:border-[#1F232D] oled:bg-[#141414] text-[#6F5F4B] dark:text-[#A1A1AA]'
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
            <div className="text-xs text-[#6F5F4B] dark:text-[#A1A1AA] tabular-nums">
              {lintReport.errorCount} lỗi đỏ · {lintReport.warningCount} cảnh báo · {pendingSoftCount} gợi ý mềm
            </div>
            {lintReport.matches.length > 0 && (
              <button
                type="button"
                onClick={onApplyAllDeterministicFixes}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-xl sepia:bg-[#C89B54] sepia:text-[#0E1014] dark:bg-[#3B82F6] dark:text-white text-xs font-semibold nf-tap cursor-pointer"
              >
                <Wand2 className="w-4 h-4" />
                <span>Áp dụng sửa tất cả (0đ)</span>
              </button>
            )}
          </div>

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
          {softCards.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#231B12] dark:text-[#F3F3F3]">
                  Gợi ý sửa mềm (Văn phong &amp; Logic nhẹ · 0 tốn phí)
                </span>
                {pendingSoftCount > 0 && (
                  <button
                    type="button"
                    onClick={onAcceptAllSoftFixes}
                    className="min-h-[44px] px-3.5 rounded-xl sepia:bg-[#C89B54] sepia:text-[#0E1014] dark:bg-[#3B82F6] dark:text-white text-xs font-semibold nf-tap cursor-pointer"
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
                    <span className="font-mono font-semibold text-[#8E5E1E] dark:text-[#60A5FA]">
                      {card.badge} · {card.action === 'DELETE' ? 'Xóa bỏ' : 'Thay thế'}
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
                        className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 rounded-xl border sepia:border-[#D5C6A5] dark:border-[#2E3545] text-xs font-medium text-[#5D4E3B] dark:text-[#B4B4B4] nf-tap cursor-pointer"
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
          {lintReport.matches.length === 0 && pendingSoftCount === 0 ? (
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 flex items-center gap-2.5 text-xs text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Bản thảo sạch từ cấm 00d và gợi ý sửa mềm. Sẵn sàng Khóa sổ chương!</span>
            </div>
          ) : (
            <div className="space-y-2.5">
              {lintReport.matches.map((m) => (
                <div
                  key={m.id}
                  className="rounded-2xl border sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] oled:border-[#2A2A2A] oled:bg-[#141414] p-4 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold text-[#8E5E1E] dark:text-[#60A5FA]">
                      {m.ruleCode} · {m.label}
                    </span>
                    <span className="text-[#6F5F4B] dark:text-[#A1A1AA]">
                      {severityViMap[m.severity] ?? m.severity}
                    </span>
                  </div>
                  <div className="text-sm font-medium text-[#231B12] dark:text-[#F5F5F5]">
                    “{m.matchedText}”
                  </div>
                  <p className="text-xs text-[#6F5F4B] dark:text-[#A1A1AA]">{m.note}</p>
                  {m.suggestions.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {m.suggestions.map((sug, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => onApplySingleFix(m, sug)}
                          className="min-h-[44px] px-3.5 rounded-xl border sepia:border-[#C89B54]/45 dark:border-[#3B82F6]/45 sepia:bg-[#C89B54]/12 dark:bg-[#3B82F6]/16 text-xs font-medium text-[#231B12] dark:text-[#F3F3F3] sepia:hover:bg-[#C89B54]/22 dark:hover:bg-[#3B82F6]/28 nf-tap cursor-pointer"
                        >
                          → {sug || '(Xóa bỏ cụm này)'}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: KHO LUẬT & TÔNG + KIỂM TRA XUNG ĐỘT TỪ CẤM */}
      {subTab === 'deadlock' && (
        <div className="space-y-4">
          <div
            className={`rounded-2xl border p-4 flex items-center gap-3 text-xs ${
              deadlockReport.passed
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300'
            }`}
          >
            {deadlockReport.passed ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <ShieldAlert className="w-4 h-4 shrink-0" />
            )}
            <span>
              Kiểm tra xung đột từ cấm ({deadlockReport.checkedRules} quy tắc · 00d ↔ 00c ↔ Tông 1–4):{' '}
              {deadlockReport.passed
                ? 'Đạt chuẩn — Không có xung đột vòng lặp.'
                : `Phát hiện ${deadlockReport.issues.length} xung đột từ vựng cần xử lý ngay.`}
            </span>
          </div>

          {deadlockReport.issues.map((issue) => {
            const sourceDocKey: RuleDocKey =
              issue.sourceDocKey ??
              (issue.type === '00c_triggers_00d'
                ? '00c'
                : issue.type === 'tone_collision' && issue.toneScope
                  ? issue.toneScope
                  : '00d');
            return (
              <div
                key={issue.id}
                className="rounded-2xl border sepia:border-[#DFD2B6] dark:border-[#2E2E2E] sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#1A1A1A] p-3.5 space-y-2 text-xs"
              >
                <div className="flex items-center gap-2 font-mono text-[11px] text-amber-700 dark:text-[#60A5FA]">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {issue.sourceRule} ↔ {issue.targetRule}
                  </span>
                </div>
                <p className="text-neutral-800 dark:text-[#F3F3F3]">{issue.summary}</p>
                <p className="text-neutral-500 dark:text-[#A1A1AA]">{issue.recommendation}</p>
                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      handleJumpToRuleConflict(sourceDocKey, [
                        issue.matchedText ?? '',
                        issue.sourceRule,
                      ])
                    }
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl border sepia:border-[#C89B54]/45 dark:border-[#3B82F6]/45 sepia:bg-[#C89B54]/10 dark:bg-[#3B82F6]/15 text-[#8C5E1A] dark:text-[#60A5FA] text-xs font-semibold sepia:hover:bg-[#C89B54]/20 dark:hover:bg-[#3B82F6]/24 nf-tap cursor-pointer"
                  >
                    <span>Sửa trong {issue.sourceRule} →</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleJumpToRuleConflict('00d', [
                        issue.targetRule,
                        issue.matchedText ?? '',
                      ])
                    }
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl border sepia:border-[#DFD2B6] dark:border-[#333333] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#242424] text-[#2A2117] dark:text-[#D4D4D8] text-xs font-semibold sepia:hover:border-[#C89B54] dark:hover:border-[#4A4A4A] nf-tap cursor-pointer"
                  >
                    <span>Xem luật {issue.targetRule} →</span>
                  </button>
                </div>
              </div>
            );
          })}

          {/* Embedded Kho luật & Tông Editor */}
          <div className="rounded-2xl border sepia:border-[#DFD2B6] dark:border-[#2E2E2E] sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#1A1A1A] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-neutral-900 dark:text-[#F5F5F5]">
                <FileCode2 className="w-4 h-4 sepia:text-[#C89B54] dark:text-[#60A5FA]" />
                <span>Kho luật &amp; Tông (00a–00d · Tông 1–4 · Kỹ năng bước)</span>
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
              className="w-full min-h-[42px] px-3 rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] text-xs text-neutral-900 dark:text-[#F5F5F5]"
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
                  {
                    label: 'Skill 7 bước',
                    keys: [
                      'skill_outline',
                      'skill_outline_audit',
                      'skill_draft',
                      'skill_logic',
                      'skill_style',
                      'skill_lockin',
                    ] as RuleDocKey[],
                  },
                  {
                    label: 'Bảo trì',
                    keys: [
                      'skill_evolve',
                      'skill_workflow_audit',
                      'skill_canon_maint',
                      'skill_story_bible',
                    ] as RuleDocKey[],
                  },
                ] as const
              ).map((group) => (
                <optgroup key={group.label} label={group.label}>
                  {group.keys.map((key) => {
                    const opt = ALL_RULE_DOC_OPTIONS.find((o) => o.key === key);
                    const existing = ruleDocs.find((d) => d.doc_key === key);
                    return (
                      <option key={key} value={key}>
                        {existing ? `${existing.title} (đã lưu)` : `${opt?.label ?? key} (trống)`}
                      </option>
                    );
                  })}
                </optgroup>
              ))}
            </select>

            <textarea
              ref={ruleTextareaRef}
              rows={8}
              value={ruleDraft}
              onChange={(e) => setRuleDraft(e.target.value)}
              spellCheck={false}
              className="w-full rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] p-3 font-mono text-xs leading-relaxed text-neutral-800 dark:text-[#ECECEC] focus:outline-none sepia:focus:border-[#C89B54] dark:focus:border-[#3B82F6]"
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
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl sepia:bg-[#C89B54] sepia:text-[#0E1014] dark:bg-[#3B82F6] dark:text-white text-xs font-semibold sepia:hover:bg-[#D4A359] dark:hover:bg-[#2563EB] cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Lưu tài liệu luật</span>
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
                onBlur={flushPendingMetaSave}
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
                onBlur={flushPendingMetaSave}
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

          {/* Trạm dừng 2 Xem trước biến động */}
          {lockinDelta && (
            <div className="rounded-2xl border sepia:border-[#C89B54]/60 dark:border-[#3B82F6]/60 sepia:bg-[#C89B54]/10 dark:bg-[#3B82F6]/15 p-4 space-y-2 text-xs">
              <div className="font-display text-sm font-semibold text-[#231B12] dark:text-[#F5F5F5]">
                Trạm dừng 2 · Xem trước biến động sẵn sàng xác nhận lưu
              </div>
              <div className="text-xs font-medium text-[#8E5E1E] dark:text-[#60A5FA]">
                Hồ sơ: {lockinDelta.codex_updates.length} · Nhận thức:{' '}
                {lockinDelta.knowledge_updates.length} · Phục bút:{' '}
                {lockinDelta.foreshadowing_updates.length} · Đánh dấu Chặng 03:{' '}
                {lockinDelta.arc_03_marks.length}
              </div>
              {lockinDelta.milestone_alerts.length > 0 && (
                <div className="text-amber-800 dark:text-amber-200">
                  Cảnh báo cột mốc: {lockinDelta.milestone_alerts.join(' · ')}
                </div>
              )}
            </div>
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
                  className="rounded-xl border sepia:border-[#EAE0C8] sepia:bg-[#F4ECD8]/70 dark:border-[#212633] dark:bg-[#171717] oled:bg-black p-3 flex items-start justify-between gap-3"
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

          {onPushBackupToDrive && (
            <button
              type="button"
              disabled={driveBackupBusy}
              onClick={async () => {
                setDriveBackupBusy(true);
                setDriveBackupNotice(null);
                try {
                  const saved = await onPushBackupToDrive();
                  setDriveBackupNotice({
                    ok: true,
                    text: `Đã đẩy bản sao lưu "${saved.name}" lên Google Drive.`,
                  });
                } catch (err) {
                  setDriveBackupNotice({
                    ok: false,
                    text: err instanceof Error ? err.message : 'Đẩy bản sao lưu lên Drive thất bại.',
                  });
                } finally {
                  setDriveBackupBusy(false);
                }
              }}
              className="w-full min-h-[46px] rounded-2xl border sepia:border-[#C89B54]/45 dark:border-[#3B82F6]/45 sepia:bg-[#C89B54]/10 dark:bg-[#3B82F6]/15 text-[#8C5E1A] dark:text-[#60A5FA] text-xs font-semibold flex items-center justify-center gap-2 sepia:hover:bg-[#C89B54]/20 dark:hover:bg-[#3B82F6]/24 disabled:opacity-50 nf-tap cursor-pointer"
            >
              {driveBackupBusy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CloudUpload className="w-4 h-4" />
              )}
              <span>
                {chapter.status === 'locked'
                  ? `Chương ${chapter.chapter_num} đã khóa sổ · Đẩy bản sao lưu lên Drive`
                  : 'Đẩy bản sao lưu đầy đủ (.json) lên Drive'}
              </span>
            </button>
          )}

          {driveBackupNotice && (
            <div
              className={`rounded-xl border px-3 py-2 text-xs ${
                driveBackupNotice.ok
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-red-500/35 bg-red-500/10 text-red-700 dark:text-red-300'
              }`}
            >
              {driveBackupNotice.text}
            </div>
          )}

          {/* Static Khóa sổ chương CTA (never floats over textarea when scrolling) */}
          <div className="mt-4 p-2.5 rounded-2xl border sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] oled:border-[#2A2A2A] oled:bg-[#141414]">
            <button
              type="button"
              disabled={locking}
              onClick={handleLock}
              className="w-full min-h-[52px] px-4 py-2 rounded-xl sepia:bg-[#C89B54] sepia:text-[#0E1014] dark:bg-[#3B82F6] dark:text-white flex flex-col items-center justify-center gap-0.5 sepia:hover:bg-[#d5a962] dark:hover:bg-[#2563EB] disabled:opacity-50 nf-tap cursor-pointer"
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
                  {lockinDelta
                    ? `Lưu 4 bước · ${liveRetention}% giữ văn AI`
                    : `${liveRetention}% giữ văn AI`}
                </span>
              )}
            </button>
          </div>
        </div>
      )}

      {/* TAB 4: NHẬT KÝ SỬA TAY & TIẾN HÓA 5 CHƯƠNG */}
      {subTab === 'evolution' && (
        <div className="space-y-4">
          <div className="rounded-2xl border sepia:border-[#DFD2B6] dark:border-[#2E2E2E] sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#1A1A1A] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <GitCompare className="w-4 h-4 sepia:text-[#C89B54] dark:text-[#60A5FA]" />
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
            <div className="rounded-2xl border sepia:border-[#C89B54]/50 dark:border-[#3B82F6]/50 bg-[#C89B54]/8 p-4 space-y-2.5 text-xs">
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

          {/* 4 SKILL BẢO TRÌ & TIẾN HÓA AI (ĐỌC TRỰC TIẾP TỪ TÀI LIỆU LUẬT) */}
          {settings && (
            <div className="rounded-2xl border sepia:border-[#DFD2B6] dark:border-[#2E2E2E] sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#1A1A1A] p-4 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 font-semibold text-neutral-900 dark:text-[#F5F5F5]">
                  <Wand2 className="w-4 h-4 sepia:text-[#C89B54] dark:text-[#60A5FA] shrink-0" />
                  <span>Trợ lý Bảo trì &amp; Tiến hóa (4 Skill)</span>
                </div>
                <span className="inline-flex items-center px-2 py-0.5 rounded-md sepia:bg-[#EAE0C8] dark:bg-[#262626] oled:bg-[#212121] text-[10px] font-mono text-[#6F5F4B] dark:text-[#A1A1AA] whitespace-nowrap shrink-0">
                  {(() => {
                    const slot = resolveMaintenanceSlot(settings);
                    return `${slot.provider} · ${slot.model}`;
                  })()}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {MAINTENANCE_TASKS.map((task) => {
                  const hasSkill = ruleDocs.some(
                    (d) => d.doc_key === task.key && d.content_md.trim().length > 0,
                  );
                  return (
                    <button
                      key={task.key}
                      type="button"
                      onClick={() => setSelectedMaintTask(task.key)}
                      className={`min-h-[38px] px-2.5 py-1.5 rounded-xl border text-left transition-colors cursor-pointer ${
                        selectedMaintTask === task.key
                          ? 'sepia:border-[#C89B54] dark:border-[#3B82F6] sepia:bg-[#C89B54]/12 dark:bg-[#3B82F6]/16 text-[#8E5E1E] dark:text-[#60A5FA]'
                          : 'sepia:border-[#DFD2B6] dark:border-[#2F2F2F] text-neutral-600 dark:text-[#A6ADB9]'
                      }`}
                    >
                      <div className="font-semibold text-[11px] truncate">{task.shortLabel}</div>
                      <div className="text-[10px] opacity-75 truncate">
                        {hasSkill ? 'Đã nạp Skill' : 'Dùng mặc định'}
                      </div>
                    </button>
                  );
                })}
              </div>

              <p className="text-[11px] text-neutral-500 dark:text-[#A1A1AA] leading-relaxed">
                {MAINTENANCE_TASKS.find((t) => t.key === selectedMaintTask)?.description}
              </p>

              <input
                value={maintNote}
                onChange={(e) => setMaintNote(e.target.value)}
                placeholder="Ghi chú trọng tâm (tùy chọn — vd: tập trung lỗi lặp từ cảnh đánh nhau)..."
                className="w-full min-h-[38px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-3 text-xs"
              />

              <button
                type="button"
                disabled={maintBusy}
                onClick={async () => {
                  setMaintBusy(true);
                  setMaintError(null);
                  try {
                    const res = await runMaintenanceSkill({
                      taskKey: selectedMaintTask,
                      settings,
                      ruleDocs,
                      codexEntries,
                      knowledgeMatrix,
                      activeArc,
                      chapters: allChapters.length > 0 ? allChapters : [chapter],
                      humanEditDiffs,
                      userNote: maintNote,
                    });
                    const activeMeta = MAINTENANCE_TASKS.find((t) => t.key === selectedMaintTask)!;
                    setMaintOutput({
                      taskTitle: activeMeta.title,
                      text: res.text,
                      costUsd: res.log.est_cost_usd,
                      tokens: res.log.input_tokens + res.log.output_tokens,
                    });
                  } catch (err) {
                    setMaintError(
                      err instanceof Error ? err.message : 'Chạy Skill bảo trì thất bại.',
                    );
                  } finally {
                    setMaintBusy(false);
                  }
                }}
                className="w-full min-h-[42px] rounded-xl sepia:bg-[#C89B54] sepia:text-[#0E1014] dark:bg-[#3B82F6] dark:text-white text-xs font-semibold sepia:hover:bg-[#d5a962] dark:hover:bg-[#2563EB] disabled:opacity-50 transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                {maintBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                <span>
                  {maintBusy
                    ? 'Đang chạy AI kiểm toán...'
                    : `Chạy ${MAINTENANCE_TASKS.find((t) => t.key === selectedMaintTask)?.shortLabel}`}
                </span>
              </button>

              {maintError && (
                <div className="rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-[11px] text-red-700 dark:text-red-300">
                  {maintError}
                </div>
              )}

              {maintOutput && (
                <div className="rounded-xl border sepia:border-[#C89B54]/40 dark:border-[#3B82F6]/40 sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold text-neutral-900 dark:text-[#F5F5F5] truncate">
                      {maintOutput.taskTitle}
                    </span>
                    <span className="font-mono text-[#9A6B26] dark:text-[#60A5FA] shrink-0">
                      {maintOutput.tokens} tok · ${maintOutput.costUsd.toFixed(4)}
                    </span>
                  </div>
                  <pre className="whitespace-pre-wrap font-sans text-xs text-neutral-800 dark:text-[#E5E0D5] max-h-72 overflow-y-auto leading-relaxed">
                    {maintOutput.text}
                  </pre>
                </div>
              )}
            </div>
          )}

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
                  <div className="h-1.5 rounded-full sepia:bg-[#EAE0C8] oled:bg-[#111318] dark:bg-[#262626] overflow-hidden">
                    <div
                      className="h-full sepia:bg-[#C89B54] dark:bg-[#3B82F6]"
                      style={{ width: `${Math.min(100, Math.max(0, diff.retention_rate))}%` }}
                    />
                  </div>
                </summary>
                <div className="mt-3 pt-3 border-t border-neutral-100 dark:border-[#1E222E] grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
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
    </div>
  );
};
