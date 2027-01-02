import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Cloud,
  FileText,
  FileUp,
  Loader2,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  classifyDriveFileName,
  isDriveBridgeConfigured,
  type DriveDocMarkdownResult,
  type DriveDocType,
} from '../../engines/driveSyncClient';
import {
  analyzeImportCoverage,
  parseChaptersFromFiles,
  parseChaptersFromSingleText,
  type ImportCoverageReport,
  type ParsedChapterImportItem,
} from '../../engines/chapterImportParser';
import {
  parseHotProfile01Markdown,
  type ParsedHotProfile01,
} from '../../engines/codex01Parser';
import { parseV2ArcMarkdown } from '../../engines/markdownArcParser';
import {
  diffLawCodexImport,
  parse00bMarkdownToLawItems,
  type ParsedLawCodexItem,
} from '../../engines/ruleDocParser';
import { countWords } from '../../engines/tier1Linter';
import type { CodexEntry, RuleDocKey, StudioSettings } from '../../types/database';

type ImportSourceTab = 'local' | 'drive' | 'ai';

export interface UnifiedImportHubModalProps {
  open: boolean;
  initialTab?: ImportSourceTab;
  settings: StudioSettings;
  codexEntries: CodexEntry[];
  onClose: () => void;
  onCommitBatchDocs: (
    docs: DriveDocMarkdownResult[],
    options?: {
      overwriteArcs?: boolean;
      onProgress?: (done: number, total: number) => void;
    },
  ) => Promise<{ updatedRules: number; updatedArcs: number; codexDocs?: DriveDocMarkdownResult[] }>;
  onImportLawCodexItems?: (
    items: ParsedLawCodexItem[],
    toArchiveCodes: string[],
    sourceName: string,
  ) => Promise<number>;
  onImportChapters?: (
    items: ParsedChapterImportItem[],
    options: {
      overwriteExisting: boolean;
      defaultArcCode?: string;
      sourceName: string;
      onProgress?: (done: number, total: number) => void;
    },
  ) => Promise<{ created: number; updated: number; skipped: number }>;
  onOpenCodexDiff: (payload: {
    mode: 'file_01' | 'ai_freeform';
    fileName?: string;
    rawText?: string;
    parsedProfile?: ParsedHotProfile01 | null;
  }) => void;
  onOpenDriveBatchDrawer: () => void;
  onOpenSettings: () => void;
}

interface QueuedLocalFile {
  id: string;
  name: string;
  rawText: string;
  wordCount: number;
  target: string; // 'rule_doc:<key>' | 'codex_01' | 'arc_outline' | 'chapter_batch' | 'ignore'
}

const TARGET_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'rule_doc:00a', label: '00a · Luật cứng thế giới' },
  { value: 'rule_doc:00b', label: '00b · Hệ thống & Cơ chế' },
  { value: 'rule_doc:00c', label: '00c · Bảng từ thay thế' },
  { value: 'rule_doc:00d', label: '00d · Danh sách từ cấm' },
  { value: 'rule_doc:tone_1', label: 'Tông 1 · Đời thường' },
  { value: 'rule_doc:tone_2', label: 'Tông 2 · Chế tạo & Suy luận' },
  { value: 'rule_doc:tone_3', label: 'Tông 3 · Chiến đấu' },
  { value: 'rule_doc:tone_4', label: 'Tông 4 · Tình cảm' },
  { value: 'codex_01', label: '01. Hồ sơ truyện (Duyệt Diff)' },
  { value: 'arc_outline', label: '03. Đại cương chặng' },
  { value: 'chapter_batch', label: 'Chương truyện · Tự tách 1 hoặc nhiều chương' },
  { value: 'rule_doc:skill_outline', label: 'Kỹ năng · B1 Lập dàn ý' },
  { value: 'rule_doc:skill_outline_audit', label: 'Kỹ năng · B2 Soi dàn ý' },
  { value: 'rule_doc:skill_draft', label: 'Kỹ năng · B3 Viết nháp' },
  { value: 'rule_doc:skill_logic', label: 'Kỹ năng · B4 Soi logic' },
  { value: 'rule_doc:skill_style', label: 'Kỹ năng · B5 Soi văn' },
  { value: 'rule_doc:skill_lockin', label: 'Kỹ năng · B7 Khóa sổ' },
  { value: 'rule_doc:skill_evolve', label: 'Kỹ năng · Tiến hóa hệ thống' },
  { value: 'rule_doc:skill_workflow_audit', label: 'Kỹ năng · Kiểm toán Workflow' },
  { value: 'rule_doc:skill_canon_maint', label: 'Kỹ năng · Bảo trì Canon' },
  { value: 'rule_doc:skill_story_bible', label: 'Kỹ năng · Story Bible' },
  { value: 'ignore', label: 'Bỏ qua' },
];

function classifyToTarget(fileName: string): string {
  const { docType, suggestedKey } = classifyDriveFileName(fileName);
  if (docType === 'codex_01') return 'codex_01';
  if (docType === 'arc_outline') return 'arc_outline';
  if (docType === 'chapter') return 'chapter_batch';
  if (docType === 'rule_doc' && suggestedKey) return `rule_doc:${suggestedKey}`;
  return 'ignore';
}

function targetToDriveMeta(target: string, fileName?: string): {
  docType: DriveDocType;
  suggestedKey: string | null;
} {
  if (target === 'codex_01') return { docType: 'codex_01', suggestedKey: null };
  if (target === 'arc_outline') {
    const cls = fileName ? classifyDriveFileName(fileName) : null;
    return {
      docType: 'arc_outline',
      suggestedKey: cls?.docType === 'arc_outline' ? cls.suggestedKey : null,
    };
  }
  if (target === 'chapter_batch') return { docType: 'chapter', suggestedKey: null };
  if (target.startsWith('rule_doc:')) {
    return { docType: 'rule_doc', suggestedKey: target.slice('rule_doc:'.length) as RuleDocKey };
  }
  return { docType: 'other', suggestedKey: null };
}

export const UnifiedImportHubModal: React.FC<UnifiedImportHubModalProps> = ({
  open,
  initialTab = 'local',
  settings,
  codexEntries,
  onClose,
  onCommitBatchDocs,
  onImportLawCodexItems,
  onImportChapters,
  onOpenCodexDiff,
  onOpenDriveBatchDrawer,
  onOpenSettings,
}) => {
  const [activeTab, setActiveTab] = useState<ImportSourceTab>(initialTab);
  const [queuedFiles, setQueuedFiles] = useState<QueuedLocalFile[]>([]);
  const [autoSplit00b, setAutoSplit00b] = useState(true);
  const [overwriteExisting, setOverwriteExisting] = useState(true);
  const [progressText, setProgressText] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setActiveTab(initialTab);
    setErrorMsg(null);
    setNoticeMsg(null);
    setProgressText(null);
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, busy, onClose]);

  const driveConfigured = useMemo(
    () => isDriveBridgeConfigured(settings.driveBridge),
    [settings.driveBridge],
  );

  const selectedFiles = useMemo(
    () => queuedFiles.filter((f) => f.target !== 'ignore'),
    [queuedFiles],
  );

  const queueCounts = useMemo(() => {
    let arcs = 0;
    let chapters = 0;
    let rules = 0;
    let ignored = 0;
    for (const f of queuedFiles) {
      if (f.target === 'arc_outline') arcs += 1;
      else if (f.target === 'chapter_batch') chapters += 1;
      else if (f.target.startsWith('rule_doc:') || f.target === 'codex_01') rules += 1;
      else ignored += 1;
    }
    return { arcs, chapters, rules, ignored };
  }, [queuedFiles]);

  const coverageWarnings = useMemo<Array<{ file: QueuedLocalFile; report: ImportCoverageReport }>>(() => {
    const out: Array<{ file: QueuedLocalFile; report: ImportCoverageReport }> = [];
    for (const f of queuedFiles.slice(0, 25)) {
      if (f.target === 'codex_01') {
        const parsed = parseHotProfile01Markdown(f.rawText);
        const extracted =
          parsed.items.length +
          parsed.guardrails.length +
          parsed.relationships.length +
          (parsed.rpgProfile ? 1 : 0);
        const report = analyzeImportCoverage(f.rawText, extracted, 'codex_01');
        if (report.suggestAiFallback) out.push({ file: f, report });
      } else if (f.target === 'arc_outline') {
        const parsed = parseV2ArcMarkdown(f.rawText);
        const extracted =
          (parsed.parsed_sections.beat_cluster_table?.length ?? 0) +
          (parsed.parsed_sections.foreshadowing_table?.length ?? 0);
        const report = analyzeImportCoverage(f.rawText, extracted, 'arc_outline');
        if (report.suggestAiFallback) out.push({ file: f, report });
      } else if (f.target === 'chapter_batch') {
        const parsed = parseChaptersFromSingleText(f.rawText, f.name);
        const report = analyzeImportCoverage(f.rawText, parsed.length, 'chapter');
        if (report.suggestAiFallback) out.push({ file: f, report });
      }
    }
    return out;
  }, [queuedFiles]);

  const has00bFile = useMemo(
    () => selectedFiles.some((f) => f.target === 'rule_doc:00b'),
    [selectedFiles],
  );

  if (!open || typeof document === 'undefined') return null;

  const handleFilesPicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    setErrorMsg(null);
    setNoticeMsg(null);

    try {
      const additions: QueuedLocalFile[] = [];
      for (const file of Array.from(fileList)) {
        const rawText = await file.text();
        additions.push({
          id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: file.name,
          rawText,
          wordCount: countWords(rawText),
          target: classifyToTarget(file.name),
        });
      }
      setQueuedFiles((prev) => [...prev, ...additions]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể đọc tệp vừa chọn.');
    } finally {
      e.target.value = '';
    }
  };

  const handleOpenCodexDiffForFile = (file: QueuedLocalFile) => {
    const parsed = parseHotProfile01Markdown(file.rawText);
    onClose();
    onOpenCodexDiff({
      mode: 'file_01',
      fileName: file.name,
      rawText: file.rawText,
      parsedProfile: parsed,
    });
  };

  const handleCommitLocalQueue = async () => {
    if (selectedFiles.length === 0) return;
    const codexFiles = selectedFiles.filter((f) => f.target === 'codex_01');
    const chapterFiles = selectedFiles.filter((f) => f.target === 'chapter_batch');
    const batchFiles = selectedFiles.filter(
      (f) => f.target !== 'codex_01' && f.target !== 'chapter_batch',
    );

    // Single or multiple 01. files only -> keep remaining 01. files and diff-review the first one
    if (batchFiles.length === 0 && chapterFiles.length === 0 && codexFiles.length > 0) {
      if (codexFiles.length >= 2) {
        const remainingIds = new Set(codexFiles.slice(1).map((f) => f.id));
        setQueuedFiles((prev) => prev.filter((f) => remainingIds.has(f.id)));
        setNoticeMsg(
          `Mỗi lượt chỉ duyệt Diff 1 tệp 01. — đã mở "${codexFiles[0].name}" và giữ lại ${codexFiles.length - 1} tệp 01. khác trong hàng đợi.`,
        );
      }
      handleOpenCodexDiffForFile(codexFiles[0]);
      return;
    }

    setBusy(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    setProgressText(`Đang xử lý 0/${batchFiles.length + chapterFiles.length} tệp...`);

    try {
      let updatedRules = 0;
      let updatedArcs = 0;
      if (batchFiles.length > 0) {
        const nowIso = new Date().toISOString();
        const docsPayload: DriveDocMarkdownResult[] = batchFiles.map((f) => {
          const meta = targetToDriveMeta(f.target, f.name);
          return {
            fileId: f.id,
            name: f.name,
            mimeType: 'text/markdown',
            isGoogleDoc: false,
            docType: meta.docType,
            suggestedKey: meta.suggestedKey,
            updatedAt: nowIso,
            markdown: f.rawText,
          };
        });

        const res = await onCommitBatchDocs(docsPayload, {
          overwriteArcs: overwriteExisting,
          onProgress: (done, total) => {
            setProgressText(`Đang lưu tài liệu ${done}/${total}...`);
          },
        });
        updatedRules = res.updatedRules;
        updatedArcs = res.updatedArcs;
      }

      let chapterSummaryText = '';
      if (chapterFiles.length > 0 && onImportChapters) {
        const parsedCh = parseChaptersFromFiles(
          chapterFiles.map((f) => ({ name: f.name, content: f.rawText })),
        );
        if (parsedCh.chapters.length > 0) {
          const chRes = await onImportChapters(parsedCh.chapters, {
            overwriteExisting,
            sourceName: `${chapterFiles.length} tệp máy`,
            onProgress: (done, total) => {
              setProgressText(`Đang lưu chương ${done}/${total}...`);
            },
          });
          const dupNote =
            parsedCh.duplicateNums.length > 0
              ? ` (trùng số: ${parsedCh.duplicateNums.slice(0, 5).join(', ')})`
              : '';
          chapterSummaryText = `Chương (+${chRes.created} mới · ${chRes.updated} ghi đè${chRes.skipped > 0 ? ` · ${chRes.skipped} bỏ qua` : ''})${dupNote}`;
        }
      }

      let lawImportedCount = 0;
      if (autoSplit00b && onImportLawCodexItems) {
        const file00b = batchFiles.find((f) => f.target === 'rule_doc:00b');
        if (file00b) {
          const parsedLaws = parse00bMarkdownToLawItems(file00b.rawText);
          if (parsedLaws.length > 0) {
            const diff = diffLawCodexImport(parsedLaws, codexEntries);
            const itemsToSave = [
              ...diff.toCreate,
              ...diff.toUpdate.map((u) => u.incoming),
            ];
            if (itemsToSave.length > 0 || diff.toArchiveCodes.length > 0) {
              lawImportedCount = await onImportLawCodexItems(
                itemsToSave,
                diff.toArchiveCodes,
                `Tệp máy: ${file00b.name}`,
              );
            }
          }
        }
      }

      if (codexFiles.length >= 2) {
        const remainingIds = new Set(codexFiles.slice(1).map((f) => f.id));
        setQueuedFiles((prev) => prev.filter((f) => remainingIds.has(f.id)));
        setNoticeMsg(
          `Mỗi lượt chỉ duyệt Diff 1 tệp 01. — đã mở "${codexFiles[0].name}" và giữ lại ${codexFiles.length - 1} tệp 01. khác trong hàng đợi.`,
        );
      } else {
        setQueuedFiles([]);
      }

      if (codexFiles.length > 0) {
        // Safely open interactive diff review for 01. file after saving rules/arcs/chapters
        handleOpenCodexDiffForFile(codexFiles[0]);
        return;
      }

      const parts: string[] = [];
      if (updatedRules > 0) parts.push(`${updatedRules} tài liệu luật/kỹ năng`);
      if (updatedArcs > 0) parts.push(`${updatedArcs} đại cương chặng`);
      if (chapterSummaryText) parts.push(chapterSummaryText);
      if (lawImportedCount > 0) parts.push(`${lawImportedCount} thẻ LAW_*`);
      setNoticeMsg(
        parts.length > 0
          ? `Đã sao lưu & nạp thành công ${parts.join(' · ')}.`
          : 'Đã sao lưu & hoàn tất nạp tài liệu.',
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Nạp tài liệu thất bại.');
    } finally {
      setBusy(false);
      setProgressText(null);
    }
  };

  const tabs: Array<{
    id: ImportSourceTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'local', label: 'Tệp từ máy', icon: FileUp },
    { id: 'drive', label: 'Google Drive', icon: Cloud },
    { id: 'ai', label: 'AI Nhập tự do', icon: Sparkles },
  ];

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4 animate-nf-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Nhập tài liệu"
      onClick={() => {
        if (!busy) onClose();
      }}
    >
      <div
        className="w-full sm:max-w-lg max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-3xl border sepia:border-[#DDD0B3] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] oled:border-[#2F2F2F] oled:bg-[#141414] shadow-2xl overflow-hidden pb-safe animate-nf-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab handle */}
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center shrink-0">
          <span className="w-9 h-1 rounded-full sepia:bg-[#CBBBA0] dark:bg-[#3A3A3A] oled:bg-[#2F2F2F]" />
        </div>

        {/* Header */}
        <div className="px-4 py-3 border-b sepia:border-[#E2D6BC] dark:border-[#262626] oled:border-[#262626] flex items-start justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-base font-semibold text-[#231B12] dark:text-[#F5F5F5] flex items-center gap-2">
              <Upload className="w-4 h-4 sepia:text-[#8C5E1A] dark:text-[#60A5FA] shrink-0" />
              <span>Nhập tài liệu</span>
            </h2>
            <p className="text-[11px] text-[#6F5F4B] dark:text-[#A1A1AA] mt-0.5">
              Tự nhận diện Luật · Hồ sơ 01. · Đại cương 03. · Kỹ năng
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="min-h-[38px] min-w-[38px] -mr-1 flex items-center justify-center rounded-full text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/10 nf-tap cursor-pointer shrink-0"
            aria-label="Đóng trung tâm nhập liệu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 3-Source Pill Tabs */}
        <div className="px-4 pt-3 pb-2 shrink-0">
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl sepia:bg-[#EAE0C8]/80 dark:bg-[#212121] oled:bg-[#1D1D1D]">
            {tabs.map((t) => {
              const Icon = t.icon;
              const isActive = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(t.id);
                    setErrorMsg(null);
                  }}
                  className={`min-h-[40px] px-2 rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1 whitespace-nowrap nf-tap cursor-pointer transition-colors ${
                    isActive
                      ? 'sepia:bg-[#FAF5E8] sepia:text-[#8C5E1A] dark:bg-[#303030] dark:text-white oled:bg-[#2A2A2A] oled:text-white shadow-xs'
                      : 'text-[#6F5F4B] dark:text-[#A1A1AA]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
          {errorMsg && (
            <div className="rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}
          {noticeMsg && (
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{noticeMsg}</span>
            </div>
          )}

          {/* TAB 1: TỆP TỪ MÁY */}
          {activeTab === 'local' && (
            <div className="space-y-3">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".md,.markdown,.txt,text/markdown,text/plain"
                onChange={handleFilesPicked}
                className="hidden"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => fileInputRef.current?.click()}
                className="w-full min-h-[48px] px-4 rounded-2xl border border-dashed sepia:border-[#C89B54]/60 sepia:bg-[#F4ECD8]/70 dark:border-[#3A3A3A] dark:bg-[#212121]/70 oled:border-[#333333] oled:bg-[#171717] flex items-center justify-center gap-2 text-xs font-semibold sepia:text-[#8C5E1A] dark:text-[#60A5FA] nf-tap cursor-pointer"
              >
                <FileUp className="w-4 h-4 shrink-0" />
                <span>Chọn tệp .md / .txt từ thiết bị</span>
              </button>

              {queuedFiles.length === 0 ? (
                <p className="text-xs text-[#6F5F4B] dark:text-[#A1A1AA] text-center py-4 leading-relaxed">
                  Có thể chọn cùng lúc 60+ Đại cương, 140+ Chương cũ,{' '}
                  <span className="font-mono">00a–00d</span>, <span className="font-mono">01.</span>{' '}
                  hoặc tệp Kỹ năng. Hệ thống tự chụp bản sao lưu trước khi ghi đè.
                </p>
              ) : (
                <>
                  {/* Batch Summary & Quick Bulk Assign */}
                  <div className="rounded-xl border sepia:border-[#E2D6BC] sepia:bg-[#F4ECD8]/65 dark:border-[#2A2A2A] dark:bg-[#212121] oled:border-[#262626] oled:bg-[#171717] p-3 space-y-2 text-xs">
                    <div className="font-mono tabular-nums text-[11px] text-[#5D4E3B] dark:text-[#D4D4D8]">
                      {queueCounts.arcs} Đại cương · {queueCounts.chapters} Chương · {queueCounts.rules} Luật/Hồ sơ · {queueCounts.ignored} Chưa rõ
                    </div>
                    {queueCounts.ignored > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            setQueuedFiles((prev) =>
                              prev.map((f) =>
                                f.target === 'ignore' ? { ...f, target: 'arc_outline' } : f,
                              ),
                            )
                          }
                          className="min-h-[38px] px-3 rounded-xl border sepia:border-[#C89B54]/45 sepia:bg-[#FAF5E8] sepia:text-[#8C5E1A] dark:border-[#3B82F6]/45 dark:bg-[#1A1A1A] dark:text-[#93C5FD] text-[11px] font-semibold nf-tap cursor-pointer"
                        >
                          Gán hết làm Đại cương ({queueCounts.ignored})
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            setQueuedFiles((prev) =>
                              prev.map((f) =>
                                f.target === 'ignore' ? { ...f, target: 'chapter_batch' } : f,
                              ),
                            )
                          }
                          className="min-h-[38px] px-3 rounded-xl border sepia:border-[#C89B54]/45 sepia:bg-[#FAF5E8] sepia:text-[#8C5E1A] dark:border-[#3B82F6]/45 dark:bg-[#1A1A1A] dark:text-[#93C5FD] text-[11px] font-semibold nf-tap cursor-pointer"
                        >
                          Gán hết làm Chương ({queueCounts.ignored})
                        </button>
                      </div>
                    )}
                    <label className="flex items-center gap-2 pt-0.5 text-[11.5px] text-[#231B12] dark:text-[#ECECEC] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={overwriteExisting}
                        onChange={(e) => setOverwriteExisting(e.target.checked)}
                        className="w-4 h-4 accent-[#C89B54] dark:accent-[#3B82F6] shrink-0"
                      />
                      <span>Ghi đè bản cũ (tự chụp sao lưu trước)</span>
                    </label>
                  </div>

                  {/* Coverage Warnings */}
                  {coverageWarnings.length > 0 && (
                    <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 space-y-2 text-xs text-amber-900 dark:text-amber-200">
                      <div className="flex items-center gap-1.5 font-semibold">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>Cảnh báo độ phủ ({coverageWarnings.length} tệp)</span>
                      </div>
                      <div className="space-y-1.5">
                        {coverageWarnings.slice(0, 3).map(({ file, report }) => (
                          <div key={file.id} className="text-[11px] leading-snug space-y-1">
                            <div className="font-medium truncate">{file.name}</div>
                            <div className="opacity-90">{report.message}</div>
                          </div>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const target = coverageWarnings[0].file;
                          onClose();
                          onOpenCodexDiff({
                            mode: 'ai_freeform',
                            fileName: target.name,
                            rawText: target.rawText,
                          });
                        }}
                        className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border border-amber-600/40 sepia:bg-[#FAF5E8] dark:bg-[#1A1A1A] text-[11px] font-semibold nf-tap cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5 shrink-0" />
                        <span>Mở AI Đọc Hiểu cho tệp này →</span>
                      </button>
                    </div>
                  )}

                  <div className="divide-y sepia:divide-[#E2D6BC] dark:divide-[#262626] oled:divide-[#262626] border-y sepia:border-[#E2D6BC] dark:border-[#262626] oled:border-[#262626]">
                    {queuedFiles.map((file) => (
                      <div key={file.id} className="py-2.5 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex items-start gap-2">
                            <FileText className="w-4 h-4 mt-0.5 text-[#6F5F4B] dark:text-[#A1A1AA] shrink-0" />
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-[#231B12] dark:text-[#F5F5F5] truncate">
                                {file.name}
                              </div>
                              <div className="text-[11px] font-mono tabular-nums text-[#6F5F4B] dark:text-[#9CA3AF]">
                                {file.wordCount.toLocaleString('vi-VN')} từ
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              setQueuedFiles((prev) => prev.filter((item) => item.id !== file.id))
                            }
                            className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-full text-[#6F5F4B] dark:text-[#A1A1AA] hover:text-red-500 hover:bg-red-500/10 cursor-pointer shrink-0"
                            aria-label={`Gỡ ${file.name}`}
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="flex items-center gap-2 pl-6">
                          <select
                            value={file.target}
                            disabled={busy}
                            onChange={(e) => {
                              const nextTarget = e.target.value;
                              setQueuedFiles((prev) =>
                                prev.map((item) =>
                                  item.id === file.id ? { ...item, target: nextTarget } : item,
                                ),
                              );
                            }}
                            className="flex-1 min-w-0 min-h-[36px] px-2.5 rounded-xl border sepia:border-[#DFD2B6] sepia:bg-[#F4ECD8] dark:border-[#303030] dark:bg-[#171717] oled:border-[#2F2F2F] oled:bg-black text-xs text-[#231B12] dark:text-[#F3F3F3]"
                          >
                            {TARGET_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                          {file.target === 'codex_01' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleOpenCodexDiffForFile(file)}
                              className="min-h-[36px] px-2.5 rounded-xl border sepia:border-[#C89B54]/45 sepia:text-[#8C5E1A] dark:border-[#3B82F6]/45 dark:text-[#60A5FA] text-[11px] font-semibold whitespace-nowrap shrink-0 nf-tap cursor-pointer"
                            >
                              Duyệt Diff →
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {has00bFile && (
                <label className="flex items-start gap-2.5 pt-1 text-xs text-[#231B12] dark:text-[#E5E5E5] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoSplit00b}
                    onChange={(e) => setAutoSplit00b(e.target.checked)}
                    className="mt-0.5 accent-[#C89B54] dark:accent-[#3B82F6]"
                  />
                  <span>
                    Tự động tách thẻ Luật (<code className="font-mono">LAW_*</code>) từ tệp{' '}
                    <code className="font-mono">00b.</code>
                  </span>
                </label>
              )}
            </div>
          )}

          {/* TAB 2: GOOGLE DRIVE */}
          {activeTab === 'drive' && (
            <div className="py-3 space-y-4">
              {driveConfigured ? (
                <>
                  <p className="text-xs text-[#5D4E3B] dark:text-[#D4D4D8] leading-relaxed">
                    Google Drive đã sẵn sàng. Trình đồng bộ sẽ quét thư mục đã chọn, tự phân loại
                    Docs/Markdown (<span className="font-mono">00a–00d</span>,{' '}
                    <span className="font-mono">01.</span>, <span className="font-mono">03.</span>,
                    Kỹ năng) và tự chụp bản sao lưu trước khi cập nhật.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenDriveBatchDrawer();
                    }}
                    className="w-full min-h-[48px] px-4 rounded-2xl sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-white dark:text-black text-xs font-semibold flex items-center justify-center gap-2 nf-tap cursor-pointer"
                  >
                    <Cloud className="w-4 h-4 shrink-0" />
                    <span>Mở trình đồng bộ Google Drive</span>
                  </button>
                </>
              ) : (
                <>
                  <p className="text-xs text-[#6F5F4B] dark:text-[#A1A1AA] leading-relaxed">
                    Chưa kết nối Google Drive. Hãy thiết lập OAuth hoặc cầu nối Drive trong mục Cài
                    đặt để đồng bộ trực tiếp nhiều tài liệu từ đám mây.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenSettings();
                    }}
                    className="w-full min-h-[48px] px-4 rounded-2xl border sepia:border-[#C89B54]/55 sepia:text-[#8C5E1A] dark:border-[#3B82F6]/50 dark:text-[#60A5FA] text-xs font-semibold flex items-center justify-center gap-1.5 nf-tap cursor-pointer"
                  >
                    <span>Thiết lập Google Drive trong Cài đặt</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </button>
                </>
              )}
            </div>
          )}

          {/* TAB 3: AI NHẬP TỰ DO */}
          {activeTab === 'ai' && (
            <div className="py-3 space-y-4">
              <p className="text-xs text-[#5D4E3B] dark:text-[#D4D4D8] leading-relaxed">
                Dán ghi chú rời rạc hoặc chương truyện cũ để AI model rẻ tự chuẩn hóa thành thẻ{' '}
                <strong>Codex</strong> và <strong>Rào chắn bí mật</strong>. Bạn luôn được xem bảng
                so sánh (Diff) và chọn từng thẻ trước khi lưu.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenCodexDiff({ mode: 'ai_freeform' });
                }}
                className="w-full min-h-[48px] px-4 rounded-2xl sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-white dark:text-black text-xs font-semibold flex items-center justify-center gap-2 nf-tap cursor-pointer"
              >
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>Mở trình AI Đọc Hiểu &amp; Chuẩn Hóa →</span>
              </button>
            </div>
          )}
        </div>

        {/* Footer CTA for Local Tab */}
        {activeTab === 'local' && queuedFiles.length > 0 && (
          <div className="px-4 pt-2 pb-3 border-t sepia:border-[#E2D6BC] dark:border-[#262626] oled:border-[#262626] shrink-0">
            <button
              type="button"
              disabled={busy || selectedFiles.length === 0}
              onClick={handleCommitLocalQueue}
              className="w-full min-h-[48px] px-4 rounded-2xl sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-white dark:text-black text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-50 nf-tap cursor-pointer"
            >
              {busy ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  <span>{progressText || 'Đang sao lưu & nạp...'}</span>
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4 shrink-0" />
                  <span>
                    Sao lưu &amp; Nạp {selectedFiles.length} tệp đã chọn
                  </span>
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
};
