import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { estimateTokensAccurate } from '../../utils/tokenCounter';
import {
  Bot,
  Check,
  CloudDownload,
  Copy,
  Edit3,
  Loader2,
  MoreHorizontal,
  Play,
  RotateCcw,
  ScrollText,
  Search,
  Sparkles,
  Square,
  Wrench,
  X,
} from 'lucide-react';
import {
  MAINTENANCE_TASKS,
  resolveMaintenanceSlot,
  runMaintenanceSkill,
  type MaintenanceTaskKey,
} from '../../engines/maintenanceEngine';
import { countWords } from '../../engines/tier1Linter';
import { DEFAULT_APP_SKILL_TEMPLATES } from '../../storage/defaultAppSkills';
import { ALL_RULE_DOC_OPTIONS, PIPELINE_STEPS_META } from '../../storage/pipelineMeta';
import type {
  ArcOutlineRecord,
  ChapterRecord,
  CodexEntry,
  HumanEditDiffRecord,
  KnowledgeMatrixEntry,
  ProjectRecord,
  RpgStateRecord,
  RuleDocKey,
  RuleDocRecord,
  StudioSettings,
} from '../../types/database';
import type { PipelineStepLog } from '../../types/pipeline';
import { includesVietnamese } from '../../utils/vietnameseSearch';
import { createUuid } from '../../utils/uuid';
import { CleanMarkdownViewer } from '../ui/CleanMarkdownViewer';
import { DriveFilePickerPanel } from './DriveFilePickerPanel';

interface SkillsHubViewProps {
  project: ProjectRecord;
  ruleDocs: RuleDocRecord[];
  codexEntries: CodexEntry[];
  knowledgeMatrix: KnowledgeMatrixEntry[];
  rpgState?: RpgStateRecord | null;
  activeArc: ArcOutlineRecord | null;
  chapters: ChapterRecord[];
  humanEditDiffs: HumanEditDiffRecord[];
  settings: StudioSettings;
  onOpenSidebar: () => void;
  onOpenAgent: () => void;
  onSaveRuleDoc: (doc: RuleDocRecord) => Promise<void>;
  onSeedDefaultSkills: (overwrite?: boolean) => Promise<number>;
  onImportRuleDocFromDrive: (doc: RuleDocRecord, sourceName: string) => Promise<void>;
  onTelemetryLog?: (log: PipelineStepLog) => void;
}

type SkillFilter = 'all' | 'pipeline' | 'maintenance';

const MAINTENANCE_KEY_SET = new Set<string>(MAINTENANCE_TASKS.map((t) => t.key));

const PIPELINE_DESC_BY_SKILL: Record<string, string> = {};
for (const step of PIPELINE_STEPS_META) {
  if (step.skillDocKey) {
    PIPELINE_DESC_BY_SKILL[step.skillDocKey] = step.description;
  }
}

const MAINTENANCE_BY_KEY = new Map(MAINTENANCE_TASKS.map((t) => [t.key, t]));
const TEMPLATE_BY_KEY = new Map(DEFAULT_APP_SKILL_TEMPLATES.map((t) => [t.doc_key, t]));

function SidebarToggleIcon() {
  return (
    <span className="flex flex-col gap-[5px] w-[18px]" aria-hidden="true">
      <span className="block h-[1.8px] w-full rounded-full bg-current" />
      <span className="block h-[1.8px] w-[12px] rounded-full bg-current" />
    </span>
  );
}

function extractFirstDescriptionLine(md: string): string {
  const lines = md.split(/\r?\n/);
  for (const raw of lines) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith('#')) continue;
    return trimmed.replace(/^[-*]\s+/, '').replace(/[`*_]/g, '').trim();
  }
  return '';
}

function isMaintenanceKey(key: RuleDocKey): key is MaintenanceTaskKey {
  return MAINTENANCE_KEY_SET.has(key);
}

export const SkillsHubView: React.FC<SkillsHubViewProps> = ({
  project,
  ruleDocs,
  codexEntries,
  knowledgeMatrix,
  rpgState,
  activeArc,
  chapters,
  humanEditDiffs,
  settings,
  onOpenSidebar,
  onOpenAgent,
  onSaveRuleDoc,
  onSeedDefaultSkills,
  onImportRuleDocFromDrive,
  onTelemetryLog,
}) => {
  const [filter, setFilter] = useState<SkillFilter>('all');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [seeding, setSeeding] = useState(false);

  // Quick-action bottom sheet (`...`)
  const [menuSkillKey, setMenuSkillKey] = useState<RuleDocKey | null>(null);

  // Editor bottom sheet
  const [editingKey, setEditingKey] = useState<RuleDocKey | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftContent, setDraftContent] = useState('');
  const [saving, setSaving] = useState(false);
  const [showDrivePicker, setShowDrivePicker] = useState(false);
  const [autoOpenDriveOnEdit, setAutoOpenDriveOnEdit] = useState(false);

  // Maintenance runner bottom sheet
  const [runningKey, setRunningKey] = useState<MaintenanceTaskKey | null>(null);
  const [maintNote, setMaintNote] = useState('');
  const [maintLoading, setMaintLoading] = useState(false);
  const [maintResult, setMaintResult] = useState<string | null>(null);
  const [maintError, setMaintError] = useState<string | null>(null);
  const [copiedResult, setCopiedResult] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const skillItems = useMemo(() => {
    const docByKey = new Map(ruleDocs.map((d) => [d.doc_key, d]));
    return ALL_RULE_DOC_OPTIONS.filter((opt) => opt.key.startsWith('skill_')).map((opt) => {
      const doc = docByKey.get(opt.key);
      const isMaint = isMaintenanceKey(opt.key);
      const content = doc?.content_md ?? '';
      const hasContent = content.trim().length > 0;
      const wordCount = hasContent ? countWords(content) : 0;
      const maintMeta = isMaintenanceKey(opt.key) ? MAINTENANCE_BY_KEY.get(opt.key) : undefined;
      const description =
        maintMeta?.description ||
        PIPELINE_DESC_BY_SKILL[opt.key] ||
        extractFirstDescriptionLine(content) ||
        'Chưa có nội dung hướng dẫn cho kỹ năng này.';
      const template = TEMPLATE_BY_KEY.get(opt.key);
      return {
        key: opt.key,
        label: opt.label,
        title: doc?.title || template?.title || opt.label,
        isMaintenance: isMaint,
        doc,
        hasContent,
        wordCount,
        description,
        template,
      };
    });
  }, [ruleDocs]);

  const installedCount = useMemo(
    () => skillItems.filter((item) => item.hasContent).length,
    [skillItems],
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim();
    return skillItems.filter((item) => {
      if (filter === 'pipeline' && item.isMaintenance) return false;
      if (filter === 'maintenance' && !item.isMaintenance) return false;
      if (!q) return true;
      return (
        includesVietnamese(item.key, q) ||
        includesVietnamese(item.label, q) ||
        includesVietnamese(item.title, q) ||
        includesVietnamese(item.description, q)
      );
    });
  }, [skillItems, filter, searchQuery]);

  const menuItem = useMemo(
    () => skillItems.find((i) => i.key === menuSkillKey) ?? null,
    [skillItems, menuSkillKey],
  );

  const editingItem = useMemo(
    () => skillItems.find((i) => i.key === editingKey) ?? null,
    [skillItems, editingKey],
  );

  const runningItem = useMemo(
    () => (runningKey ? skillItems.find((i) => i.key === runningKey) ?? null : null),
    [skillItems, runningKey],
  );

  const draftWords = useMemo(() => countWords(draftContent), [draftContent]);
  const draftEstTokens = useMemo(() => estimateTokensAccurate(draftContent), [draftContent]);
  const maintenanceSlot = useMemo(() => resolveMaintenanceSlot(settings), [settings]);

  // Escape closes active overlay
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (runningKey) {
        abortRef.current?.abort();
        setRunningKey(null);
      } else if (editingKey) {
        setEditingKey(null);
        setShowDrivePicker(false);
      } else if (menuSkillKey) {
        setMenuSkillKey(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [runningKey, editingKey, menuSkillKey]);

  // Sync open editor fields when opening a skill
  useEffect(() => {
    if (!editingKey) return;
    const item = skillItems.find((i) => i.key === editingKey);
    if (!item) return;
    setDraftTitle(item.doc?.title || item.template?.title || item.label);
    setDraftContent(item.doc?.content_md ?? '');
    setShowDrivePicker(autoOpenDriveOnEdit);
    if (autoOpenDriveOnEdit) setAutoOpenDriveOnEdit(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingKey]);

  const openEditor = (key: RuleDocKey, withDrivePicker = false) => {
    setMenuSkillKey(null);
    setAutoOpenDriveOnEdit(withDrivePicker);
    setEditingKey(key);
  };

  const openMaintenanceRunner = (key: MaintenanceTaskKey) => {
    setMenuSkillKey(null);
    setRunningKey(key);
    setMaintNote('');
    setMaintResult(null);
    setMaintError(null);
    setCopiedResult(false);
  };

  const handleCloseRunner = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setMaintLoading(false);
    setRunningKey(null);
  };

  const handleSeedAll = async () => {
    if (seeding) return;
    setSeeding(true);
    try {
      await onSeedDefaultSkills(false);
    } finally {
      setSeeding(false);
    }
  };

  const handleRestoreTemplateDirect = async (key: RuleDocKey) => {
    const item = skillItems.find((i) => i.key === key);
    if (!item?.template) return;
    setMenuSkillKey(null);
    const now = new Date().toISOString();
    const doc: RuleDocRecord = {
      id: item.doc?.id ?? createUuid(),
      project_id: project.id,
      doc_key: key,
      title: item.template.title,
      content_md: item.template.content_md,
      structured_json: item.doc?.structured_json ?? null,
      updated_at: now,
    };
    await onSaveRuleDoc(doc);
  };

  const handleSaveEditor = async () => {
    if (!editingItem || saving) return;
    setSaving(true);
    try {
      const now = new Date().toISOString();
      const doc: RuleDocRecord = {
        id: editingItem.doc?.id ?? createUuid(),
        project_id: project.id,
        doc_key: editingItem.key,
        title: draftTitle.trim() || editingItem.label,
        content_md: draftContent,
        structured_json: editingItem.doc?.structured_json ?? null,
        updated_at: now,
      };
      await onSaveRuleDoc(doc);
      setEditingKey(null);
      setShowDrivePicker(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDriveImport = async (file: { fileId: string; name: string; markdown: string }) => {
    if (!editingItem) return;
    const now = new Date().toISOString();
    const nextDoc: RuleDocRecord = {
      id: editingItem.doc?.id ?? createUuid(),
      project_id: project.id,
      doc_key: editingItem.key,
      title: draftTitle.trim() || editingItem.label,
      content_md: file.markdown,
      structured_json: editingItem.doc?.structured_json ?? null,
      updated_at: now,
    };
    await onImportRuleDocFromDrive(nextDoc, file.name);
    setDraftContent(file.markdown);
    setShowDrivePicker(false);
  };

  const handleRunMaintenance = async () => {
    if (!runningKey || maintLoading) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setMaintLoading(true);
    setMaintError(null);
    setMaintResult(null);
    setCopiedResult(false);
    try {
      const res = await runMaintenanceSkill(
        {
          taskKey: runningKey,
          settings,
          ruleDocs,
          codexEntries,
          knowledgeMatrix,
          rpgState,
          activeArc,
          chapters,
          humanEditDiffs,
          userNote: maintNote.trim() || undefined,
        },
        controller.signal,
      );
      setMaintResult(res.text || '(AI không trả về nội dung)');
      onTelemetryLog?.(res.log);
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      setMaintError(err instanceof Error ? err.message : 'Không thể chạy kỹ năng bảo trì.');
    } finally {
      setMaintLoading(false);
      abortRef.current = null;
    }
  };

  const handleCopyResult = async () => {
    if (!maintResult) return;
    try {
      await navigator.clipboard.writeText(maintResult);
      setCopiedResult(true);
      setTimeout(() => setCopiedResult(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  return (
    <div className="min-h-screen flex flex-col nf-canvas-bg">
      {/* Header (Gemini Skills Mobile style: = left | rounded pill [Search | Bot] right) */}
      <header className="sticky top-0 z-30 pt-safe border-b sepia:bg-[#F4ECD8]/96 sepia:border-[#E2D6BC]/80 dark:bg-[#141414]/96 dark:border-[#242424] oled:bg-black/96 oled:border-[#1E1E1E]">
        <div className="max-w-3xl mx-auto h-14 px-3.5 sm:px-6 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onOpenSidebar}
            className="w-10 h-10 rounded-full flex items-center justify-center text-[#2A2117] dark:text-white hover:bg-black/5 dark:hover:bg-white/10 nf-tap cursor-pointer shrink-0"
            aria-label="Mở thanh điều hướng"
          >
            <SidebarToggleIcon />
          </button>

          <div className="inline-flex items-center rounded-full border sepia:border-[#DDD0B3] sepia:bg-[#FAF5E8] dark:border-[#2F2F2F] dark:bg-[#212121] oled:border-[#2E2E2E] oled:bg-[#1E1E1E] p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setSearchOpen((prev) => {
                  const next = !prev;
                  if (!next) setSearchQuery('');
                  return next;
                });
              }}
              className={`min-h-[38px] min-w-[40px] rounded-full flex items-center justify-center nf-tap cursor-pointer transition-colors ${
                searchOpen
                  ? 'sepia:bg-[#C89B54]/20 sepia:text-[#8C5E1A] dark:bg-[#333333] dark:text-white'
                  : 'text-[#5D4E3B] dark:text-[#E4E4E7] hover:bg-black/5 dark:hover:bg-white/10'
              }`}
              aria-label="Tìm kiếm kỹ năng"
              aria-expanded={searchOpen}
            >
              <Search className="w-[18px] h-[18px]" />
            </button>
            <button
              type="button"
              onClick={onOpenAgent}
              className="min-h-[38px] min-w-[40px] rounded-full flex items-center justify-center sepia:text-[#8C5E1A] dark:text-[#E4E4E7] hover:bg-black/5 dark:hover:bg-white/10 nf-tap cursor-pointer"
              aria-label="Chuyển nhanh về Trợ lý AI"
              title="Về Trợ lý AI"
            >
              <Bot className="w-[18px] h-[18px]" />
            </button>
          </div>
        </div>

        {/* Collapsible search input */}
        {searchOpen && (
          <div className="max-w-3xl mx-auto px-4 sm:px-6 pb-3 animate-nf-fade-in">
            <div className="flex items-center gap-2.5 h-11 px-3.5 rounded-full border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8] dark:border-[#303030] dark:bg-[#212121] oled:border-[#2F2F2F] oled:bg-[#212121]">
              <Search className="w-4 h-4 text-[#6F5F4B] dark:text-[#A1A1AA] shrink-0" />
              <input
                autoFocus
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm tên, mã kỹ năng (skill_draft...)"
                aria-label="Tìm kiếm kỹ năng"
                className="flex-1 min-w-0 bg-transparent text-sm text-[#231B12] dark:text-white placeholder:text-[#8E7D67] dark:placeholder:text-[#9E9E9E] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="p-1 rounded-full text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                  aria-label="Xóa từ khóa tìm kiếm"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 pt-3 pb-12 space-y-5">
        {/* Horizontal Filter Pills (minimalist, no heavy borders) */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'all', label: 'Tất cả' },
              { id: 'pipeline', label: 'Quy trình 7 bước' },
              { id: 'maintenance', label: 'Bảo trì' },
            ] as Array<{ id: SkillFilter; label: string }>
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`min-h-[38px] px-4 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 nf-tap cursor-pointer transition-colors ${
                  active
                    ? 'sepia:bg-[#C89B54]/20 sepia:text-[#8C5E1A] dark:bg-[#2A2A2A] dark:text-white'
                    : 'bg-transparent text-[#6F5F4B] dark:text-[#A1A1AA] hover:dark:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Hero Heading & Installed Count */}
        <section className="space-y-3">
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl font-semibold tracking-tight text-[#231B12] dark:text-white">
              Kỹ năng
            </h1>
            <p className="text-[13px] leading-relaxed text-[#6F5F4B] dark:text-[#A1A1AA]">
              Chỉnh sửa hướng dẫn cho từng bước viết hoặc kéo tệp kỹ năng từ Google Drive. Áp dụng riêng cho dự án hiện tại.
            </p>
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <span className="text-xs font-medium text-[#5D4E3B] dark:text-[#D4D4D8] font-mono tabular-nums">
              Đã cài đặt ({installedCount}/{skillItems.length})
            </span>

            {installedCount < skillItems.length && (
              <button
                type="button"
                onClick={() => void handleSeedAll()}
                disabled={seeding}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 rounded-full sepia:bg-[#C89B54] sepia:text-[#0E1014] dark:bg-white dark:text-black dark:hover:bg-neutral-200 text-xs font-semibold disabled:opacity-50 nf-tap cursor-pointer whitespace-nowrap shrink-0"
              >
                {seeding ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>Nạp đủ {skillItems.length} mẫu</span>
              </button>
            )}
          </div>
        </section>

        {/* Minimalist Gemini-style List (no heavy card borders around each item) */}
        {filteredItems.length === 0 ? (
          <div className="py-12 text-center space-y-2">
            <p className="text-sm font-medium text-[#231B12] dark:text-white">
              Không tìm thấy kỹ năng phù hợp
            </p>
            <p className="text-xs text-[#6F5F4B] dark:text-[#A1A1AA]">
              Thử đổi bộ lọc hoặc xóa từ khóa tìm kiếm.
            </p>
          </div>
        ) : (
          <ul className="divide-y sepia:divide-[#E2D6BC]/50 dark:divide-white/[0.06]">
            {filteredItems.map((item) => {
              const Icon = item.isMaintenance ? Wrench : ScrollText;
              return (
                <li
                  key={item.key}
                  className="min-h-[68px] py-2.5 flex items-center gap-3.5 group"
                >
                  <button
                    type="button"
                    onClick={() => openEditor(item.key, false)}
                    className="flex-1 min-w-0 flex items-center gap-3.5 text-left nf-tap cursor-pointer py-0.5"
                  >
                    <span
                      className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                        item.isMaintenance
                          ? 'sepia:bg-[#EAE0C8] sepia:text-[#8C5E1A] dark:bg-[#242424] dark:text-[#60A5FA]'
                          : 'sepia:bg-[#EAE0C8] sepia:text-[#5D4E3B] dark:bg-[#212121] dark:text-white'
                      }`}
                    >
                      <Icon className="w-[18px] h-[18px]" />
                    </span>

                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-sm font-semibold text-[#231B12] dark:text-white truncate">
                          {item.label}
                        </span>
                        {!item.hasContent && (
                          <span className="px-1.5 py-0.5 rounded-full sepia:bg-[#EAE0C8] sepia:text-[#6F5F4B] dark:bg-[#262626] dark:text-[#A1A1AA] text-[10px] font-medium whitespace-nowrap shrink-0">
                            Trống
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[#6F5F4B] dark:text-[#A1A1AA] truncate">
                        {item.hasContent ? (
                          <>
                            <span className="font-mono tabular-nums mr-1.5 opacity-85">
                              {item.wordCount.toLocaleString('vi-VN')} từ ·
                            </span>
                            {item.description}
                          </>
                        ) : (
                          item.description
                        )}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setMenuSkillKey(item.key)}
                    className="min-h-[44px] min-w-[44px] -mr-2 rounded-full flex items-center justify-center text-[#6F5F4B] dark:text-[#A1A1AA] hover:text-[#231B12] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 nf-tap cursor-pointer shrink-0"
                    aria-label={`Tùy chọn cho ${item.label}`}
                  >
                    <MoreHorizontal className="w-5 h-5" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </main>

      {/* Quick Action Bottom Sheet (`...`) */}
      {menuItem &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Thao tác cho ${menuItem.label}`}
            onClick={() => setMenuSkillKey(null)}
            className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/60 sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8] dark:border-[#303030] dark:bg-[#1E1E1E] oled:border-[#2E2E2E] oled:bg-[#171717] shadow-2xl pb-safe animate-nf-sheet-up overflow-hidden"
            >
              <div className="sm:hidden flex justify-center pt-2.5 pb-1">
                <span className="w-10 h-1 rounded-full bg-black/15 dark:bg-white/20" />
              </div>
              <div className="px-5 pt-3 pb-3 border-b sepia:border-[#E2D6BC] dark:border-[#2E2E2E]">
                <div className="text-sm font-semibold text-[#231B12] dark:text-white truncate">
                  {menuItem.label}
                </div>
                <div className="text-[11px] font-mono text-[#6F5F4B] dark:text-[#A1A1AA] mt-0.5">
                  {menuItem.key}
                  {menuItem.hasContent ? ` · ${menuItem.wordCount.toLocaleString('vi-VN')} từ` : ' · Chưa có nội dung'}
                </div>
              </div>

              <div className="p-2.5 space-y-1">
                <button
                  type="button"
                  onClick={() => openEditor(menuItem.key, false)}
                  className="w-full min-h-[46px] px-3.5 rounded-xl flex items-center gap-3 text-sm font-medium text-[#231B12] dark:text-[#F3F3F3] hover:bg-black/5 dark:hover:bg-white/10 nf-tap cursor-pointer"
                >
                  <Edit3 className="w-4 h-4 shrink-0 opacity-80" />
                  <span>Chỉnh sửa nội dung</span>
                </button>

                <button
                  type="button"
                  onClick={() => openEditor(menuItem.key, true)}
                  className="w-full min-h-[46px] px-3.5 rounded-xl flex items-center gap-3 text-sm font-medium text-[#231B12] dark:text-[#F3F3F3] hover:bg-black/5 dark:hover:bg-white/10 nf-tap cursor-pointer"
                >
                  <CloudDownload className="w-4 h-4 shrink-0 opacity-80" />
                  <span>Kéo tệp từ Google Drive</span>
                </button>

                {isMaintenanceKey(menuItem.key) && (
                  <button
                    type="button"
                    onClick={() => openMaintenanceRunner(menuItem.key as MaintenanceTaskKey)}
                    className="w-full min-h-[46px] px-3.5 rounded-xl flex items-center gap-3 text-sm font-semibold sepia:text-[#8C5E1A] dark:text-[#60A5FA] hover:bg-black/5 dark:hover:bg-white/10 nf-tap cursor-pointer"
                  >
                    <Play className="w-4 h-4 shrink-0" />
                    <span>Chạy kiểm toán ngay</span>
                  </button>
                )}

                {menuItem.template && (
                  <button
                    type="button"
                    onClick={() => void handleRestoreTemplateDirect(menuItem.key)}
                    className="w-full min-h-[46px] px-3.5 rounded-xl flex items-center gap-3 text-sm font-medium text-[#6F5F4B] dark:text-[#D4D4D8] hover:bg-black/5 dark:hover:bg-white/10 nf-tap cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4 shrink-0 opacity-80" />
                    <span>Khôi phục bản mẫu gốc</span>
                  </button>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Full-Height Skill Editor Sheet */}
      {editingItem &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Chỉnh sửa ${editingItem.label}`}
            onClick={() => {
              setEditingKey(null);
              setShowDrivePicker(false);
            }}
            className="fixed inset-0 z-[65] flex items-end sm:items-center justify-center bg-black/60 sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-2xl max-h-[90dvh] h-[88dvh] sm:h-auto flex flex-col rounded-t-3xl sm:rounded-3xl border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8] dark:border-[#303030] dark:bg-[#1A1A1A] oled:border-[#2E2E2E] oled:bg-[#171717] shadow-2xl overflow-hidden pb-safe animate-nf-sheet-up"
            >
              <div className="sm:hidden flex justify-center pt-2.5 pb-0.5 shrink-0">
                <span className="w-10 h-1 rounded-full bg-black/15 dark:bg-white/20" />
              </div>

              {/* Editor Header */}
              <div className="px-4 sm:px-5 pt-2.5 pb-3 border-b sepia:border-[#E2D6BC] dark:border-[#2E2E2E] flex items-start justify-between gap-3 shrink-0">
                <div className="min-w-0 space-y-0.5">
                  <h2 className="font-display text-base font-semibold text-[#231B12] dark:text-white truncate">
                    {editingItem.label}
                  </h2>
                  <div className="text-[11px] font-mono tabular-nums text-[#6F5F4B] dark:text-[#A1A1AA]">
                    {editingItem.key} · ~{draftWords.toLocaleString('vi-VN')} từ · ~
                    {draftEstTokens.toLocaleString('vi-VN')} tok
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingKey(null);
                    setShowDrivePicker(false);
                  }}
                  className="min-h-[40px] min-w-[40px] -mr-1.5 rounded-full flex items-center justify-center text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
                  aria-label="Đóng trình soạn thảo kỹ năng"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Toolbar */}
              <div className="px-4 sm:px-5 py-2.5 border-b sepia:border-[#E2D6BC]/70 dark:border-[#262626] flex items-center flex-wrap gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowDrivePicker((v) => !v)}
                  className={`inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-full border text-xs font-semibold nf-tap cursor-pointer transition-colors ${
                    showDrivePicker
                      ? 'sepia:border-[#C89B54] sepia:bg-[#C89B54]/16 sepia:text-[#8C5E1A] dark:border-[#3B82F6] dark:bg-[#3B82F6]/20 dark:text-[#60A5FA]'
                      : 'sepia:border-[#D5C6A5] sepia:bg-[#F4ECD8] sepia:text-[#2A2117] dark:border-[#333333] dark:bg-[#242424] dark:text-white'
                  }`}
                >
                  <CloudDownload className="w-3.5 h-3.5 shrink-0" />
                  <span>Kéo từ Drive</span>
                </button>

                {editingItem.template && (
                  <button
                    type="button"
                    onClick={() => {
                      setDraftTitle(editingItem.template!.title);
                      setDraftContent(editingItem.template!.content_md);
                    }}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-full border sepia:border-[#D5C6A5] sepia:bg-[#F4ECD8] sepia:text-[#5D4E3B] dark:border-[#333333] dark:bg-[#242424] dark:text-[#D4D4D8] text-xs font-medium nf-tap cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                    <span>Bản mẫu gốc</span>
                  </button>
                )}
              </div>

              {/* Body */}
              <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-5 py-3 flex flex-col gap-3">
                {showDrivePicker && (
                  <DriveFilePickerPanel
                    open={showDrivePicker}
                    driveBridge={settings.driveBridge}
                    title={`Chọn tệp cho ${editingItem.label}`}
                    confirmHint="Ứng dụng sẽ tự chụp Backup Vault trước khi ghi đè nội dung kỹ năng này."
                    onSelectMarkdown={handleDriveImport}
                    onClose={() => setShowDrivePicker(false)}
                  />
                )}

                <CleanMarkdownViewer
                  key={editingItem.key}
                  markdown={draftContent}
                  editable
                  defaultMode="read"
                  onChange={setDraftContent}
                  maxHeightClass="flex-1 min-h-[42vh]"
                  editRows={14}
                  placeholder="Nhập hướng dẫn cho kỹ năng này..."
                  ariaLabel="Nội dung kỹ năng"
                />
              </div>

              {/* Footer */}
              <div className="px-4 sm:px-5 py-3 border-t sepia:border-[#E2D6BC] dark:border-[#2E2E2E] flex items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setEditingKey(null);
                    setShowDrivePicker(false);
                  }}
                  className="min-h-[42px] px-4 rounded-full text-xs font-medium text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  Đóng
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveEditor()}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-5 rounded-full sepia:bg-[#C89B54] sepia:text-[#0E1014] dark:bg-[#2563EB] dark:text-white dark:hover:bg-[#1D4ED8] text-xs font-semibold disabled:opacity-50 nf-tap cursor-pointer"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                  <span>{saving ? 'Đang lưu...' : 'Lưu kỹ năng'}</span>
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Maintenance Skill Runner Bottom Sheet */}
      {runningItem &&
        runningKey &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Chạy ${runningItem.label}`}
            onClick={handleCloseRunner}
            className="fixed inset-0 z-[65] flex items-end sm:items-center justify-center bg-black/60 sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-xl max-h-[86dvh] flex flex-col rounded-t-3xl sm:rounded-3xl border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8] dark:border-[#303030] dark:bg-[#1A1A1A] oled:border-[#2E2E2E] oled:bg-[#171717] shadow-2xl overflow-hidden pb-safe animate-nf-sheet-up"
            >
              <div className="sm:hidden flex justify-center pt-2.5 pb-0.5 shrink-0">
                <span className="w-10 h-1 rounded-full bg-black/15 dark:bg-white/20" />
              </div>

              <div className="px-4 sm:px-5 pt-2.5 pb-3 border-b sepia:border-[#E2D6BC] dark:border-[#2E2E2E] flex items-start justify-between gap-3 shrink-0">
                <div className="min-w-0 space-y-1">
                  <h2 className="font-display text-base font-semibold text-[#231B12] dark:text-white truncate">
                    {runningItem.label}
                  </h2>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full sepia:bg-[#EAE0C8] sepia:text-[#6F5F4B] dark:bg-[#262626] dark:text-[#A1A1AA] text-[10.5px] font-mono whitespace-nowrap">
                    {maintenanceSlot.provider} · {maintenanceSlot.model}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleCloseRunner}
                  className="min-h-[40px] min-w-[40px] -mr-1.5 rounded-full flex items-center justify-center text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
                  aria-label="Đóng"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-5 py-4 space-y-3.5 text-xs">
                <p className="text-[#6F5F4B] dark:text-[#A1A1AA] leading-relaxed">
                  {runningItem.description}
                </p>

                <label className="block space-y-1.5">
                  <span className="font-semibold text-[#231B12] dark:text-[#ECECEC]">
                    Ghi chú trọng tâm (tùy chọn)
                  </span>
                  <textarea
                    rows={2}
                    value={maintNote}
                    onChange={(e) => setMaintNote(e.target.value)}
                    placeholder="VD: Tập trung kiểm tra xưng hô, nhịp thoại hoặc cảnh cao trào..."
                    className="w-full rounded-xl border sepia:border-[#D5C6A5] sepia:bg-[#F4ECD8] dark:border-[#303030] dark:bg-[#141414] oled:bg-black p-3 text-xs text-[#231B12] dark:text-white focus:outline-none sepia:focus:border-[#C89B54] dark:focus:border-[#525252] resize-none"
                  />
                </label>

                <div className="flex items-center gap-2">
                  {maintLoading ? (
                    <button
                      type="button"
                      onClick={() => abortRef.current?.abort()}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 rounded-full bg-red-500/15 text-red-700 dark:text-red-300 text-xs font-semibold nf-tap cursor-pointer"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                      <span>Dừng kiểm toán</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleRunMaintenance()}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-5 rounded-full sepia:bg-[#C89B54] sepia:text-[#0E1014] dark:bg-[#2563EB] dark:text-white dark:hover:bg-[#1D4ED8] text-xs font-semibold nf-tap cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Chạy kiểm toán</span>
                    </button>
                  )}

                  {maintResult && (
                    <button
                      type="button"
                      onClick={() => void handleCopyResult()}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 rounded-full border sepia:border-[#D5C6A5] sepia:bg-[#F4ECD8] sepia:text-[#2A2117] dark:border-[#333333] dark:bg-[#242424] dark:text-white text-xs font-medium nf-tap cursor-pointer"
                    >
                      {copiedResult ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                          <span>Đã chép</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Chép kết quả</span>
                        </>
                      )}
                    </button>
                  )}
                </div>

                {maintLoading && (
                  <div className="rounded-2xl border sepia:border-[#E2D6BC] sepia:bg-[#F4ECD8]/60 dark:border-[#2E2E2E] dark:bg-[#212121] p-4 flex items-center gap-2.5 text-[#6F5F4B] dark:text-[#D4D4D8]">
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span>Đang chạy phân tích bằng {maintenanceSlot.model}...</span>
                  </div>
                )}

                {maintError && (
                  <div className="rounded-2xl border border-red-500/35 bg-red-500/10 p-3.5 text-red-700 dark:text-red-300 leading-relaxed">
                    {maintError}
                  </div>
                )}

                {maintResult && (
                  <div className="rounded-2xl border sepia:border-[#D5C6A5] sepia:bg-[#F4ECD8] dark:border-[#303030] dark:bg-[#141414] oled:bg-black p-3.5 whitespace-pre-wrap leading-relaxed text-[#231B12] dark:text-[#F3F3F3]">
                    {maintResult}
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
};
