import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  CloudDownload,
  CloudUpload,
  Copy,
  Cpu,
  Database,
  Eye,
  EyeOff,
  FileCode2,
  HardDrive,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  Save,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { fetchProxyHealth, type ProxyHealthStatus } from '../../engines/aiClient';
import { runDeadlockTest } from '../../engines/deadlockTester';
import { compileStructuredRulesForDoc } from '../../engines/ruleDocParser';
import {
  getEffectiveOAuthClientId,
  getGoogleDriveAuthState,
  isDriveBridgeConfigured,
  pingDriveBridge,
  resolveDriveSyncMode,
  signInGoogleDrive,
  signOutGoogleDrive,
  type GoogleDriveAuthState,
} from '../../engines/driveSyncClient';
import {
  ALL_RULE_DOC_OPTIONS,
  DEEPSEEK_OPTIMAL_MATRIX,
  DEFAULT_PROJECT_ID,
  PIPELINE_STEPS_META,
} from '../../storage/pipelineMeta';
import { createUuid } from '../../utils/uuid';
import type {
  AIProvider,
  DriveBridgeConfig,
  RoutingMode,
  RuleDocKey,
  RuleDocRecord,
  StudioSettings,
  SyncProgress,
  ThinkingLevel,
} from '../../types/database';
import { PWAInstallButton } from '../PWAInstallButton';
import { DriveFilePickerPanel } from './DriveFilePickerPanel';

interface SettingsModalProps {
  open: boolean;
  projectId?: string;
  settings: StudioSettings;
  ruleDocs: RuleDocRecord[];
  syncProgress: SyncProgress | null;
  pinRequired?: boolean;
  onLockApp?: () => void;
  onClose: () => void;
  onSaveSettings: (next: StudioSettings) => Promise<void>;
  onSaveRuleDoc: (doc: RuleDocRecord) => Promise<void>;
  onSeedDefaultSkills?: (overwrite?: boolean) => Promise<number>;
  onImportRuleDocFromDrive?: (doc: RuleDocRecord, sourceName: string) => Promise<void>;
  onOpenDriveBatchDrawer?: (config: DriveBridgeConfig) => void;
  onPushBackupToDrive?: (
    config: DriveBridgeConfig,
  ) => Promise<{ name: string; url?: string }>;
  onSyncLocalToCloud: (url: string, anonKey: string) => Promise<void>;
}

const GEMINI_MODELS = ['gemini-helium', 'gemini-3.5-flash-lite'];
const GEMINI_THINKING: ThinkingLevel[] = ['off', 'low', 'medium', 'high'];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  projectId,
  settings,
  ruleDocs,
  syncProgress,
  pinRequired = false,
  onLockApp,
  onClose,
  onSaveSettings,
  onSaveRuleDoc,
  onSeedDefaultSkills,
  onImportRuleDocFromDrive,
  onOpenDriveBatchDrawer,
  onPushBackupToDrive,
  onSyncLocalToCloud,
}) => {
  const [tab, setTab] = useState<'models' | 'storage' | 'rules'>('models');
  const [draft, setDraft] = useState<StudioSettings>(settings);
  const [health, setHealth] = useState<ProxyHealthStatus>({
    gemini: false,
    deepseek: false,
    pinRequired: false,
    pinValid: true,
  });
  const [selectedDocKey, setSelectedDocKey] = useState<RuleDocKey>('00d');
  const [docContentDraft, setDocContentDraft] = useState('');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [showDriveSecret, setShowDriveSecret] = useState(false);
  const [driveTestState, setDriveTestState] = useState<{
    busy: boolean;
    ok?: boolean;
    message?: string;
  }>({ busy: false });
  const [driveBackupBusy, setDriveBackupBusy] = useState(false);
  const [showRuleDrivePicker, setShowRuleDrivePicker] = useState(false);
  const [driveAuth, setDriveAuth] = useState<GoogleDriveAuthState>(() => getGoogleDriveAuthState());
  const [driveAuthBusy, setDriveAuthBusy] = useState(false);
  const [copiedOrigin, setCopiedOrigin] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDraft(settings);
    setDriveAuth(getGoogleDriveAuthState());
    fetchProxyHealth().then(setHealth);
  }, [open, settings]);

  const [debouncedDocContent, setDebouncedDocContent] = useState('');

  useEffect(() => {
    const doc = ruleDocs.find((d) => d.doc_key === selectedDocKey);
    const next = doc?.content_md ?? '';
    setDocContentDraft(next);
    setDebouncedDocContent(next);
  }, [selectedDocKey, ruleDocs]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedDocContent(docContentDraft), 300);
    return () => window.clearTimeout(timer);
  }, [docContentDraft]);

  // Section 5.3 Step 5 — Debounced Live Deadlock Unit Test inside Rule Editor (300ms)
  const liveDeadlockReport = useMemo(() => {
    const compiled = compileStructuredRulesForDoc(selectedDocKey, debouncedDocContent);
    const hasExisting = ruleDocs.some((d) => d.doc_key === selectedDocKey);
    const simulatedDocs = hasExisting
      ? ruleDocs.map((d) =>
          d.doc_key === selectedDocKey
            ? { ...d, content_md: debouncedDocContent, structured_json: compiled ?? d.structured_json }
            : d,
        )
      : [
          ...ruleDocs,
          {
            id: `draft_${selectedDocKey}`,
            project_id: projectId ?? ruleDocs[0]?.project_id ?? DEFAULT_PROJECT_ID,
            doc_key: selectedDocKey,
            title: selectedDocKey.toUpperCase(),
            content_md: debouncedDocContent,
            structured_json: compiled,
            updated_at: '',
          },
        ];
    return runDeadlockTest(simulatedDocs);
  }, [ruleDocs, selectedDocKey, debouncedDocContent, projectId]);

  if (!open) return null;

  const handleSave = async () => {
    await onSaveSettings(draft);
    setSavedNotice('Đã lưu cấu hình Studio.');
    setTimeout(() => setSavedNotice(null), 1800);
  };

  const buildRuleDocPayload = (key: RuleDocKey, contentMd: string, titleOverride?: string): RuleDocRecord => {
    const existing = ruleDocs.find((d) => d.doc_key === key);
    const compiled = compileStructuredRulesForDoc(key, contentMd);
    if (existing) {
      return {
        ...existing,
        content_md: contentMd,
        structured_json: compiled ?? existing.structured_json,
        updated_at: new Date().toISOString(),
      };
    }
    const meta = ALL_RULE_DOC_OPTIONS.find((opt) => opt.key === key);
    return {
      id: createUuid(),
      project_id: projectId ?? ruleDocs[0]?.project_id ?? DEFAULT_PROJECT_ID,
      doc_key: key,
      title: titleOverride ?? meta?.label ?? key.toUpperCase(),
      content_md: contentMd,
      structured_json: compiled,
      updated_at: new Date().toISOString(),
    };
  };

  const handleSaveDoc = async () => {
    await onSaveRuleDoc(buildRuleDocPayload(selectedDocKey, docContentDraft));
    setSavedNotice(`Đã lưu tài liệu ${selectedDocKey.toUpperCase()}.`);
    setTimeout(() => setSavedNotice(null), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-[2px] pt-[max(0.75rem,env(safe-area-inset-top))] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Studio settings"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-2xl max-h-[min(92dvh,100%)] sm:max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-3xl border sepia:border-[#D5C6A5] sepia:bg-[#F7F0DE] dark:border-[#262C3A] dark:bg-[#11141B] oled:border-[#1E222C] oled:bg-[#090A0D] shadow-2xl overflow-hidden pb-safe animate-nf-sheet-up"
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b sepia:border-[#DFD2B6] dark:border-[#1E222E] oled:border-[#1B1E26] flex items-center justify-between shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-semibold text-[#231B12] dark:text-[#F7F4EC] truncate">
              Cài đặt NovelForge
            </h2>
            <p className="text-xs text-[#6F5F4B] dark:text-[#8E95A2] truncate mt-0.5">
              Mô hình AI · Lưu trữ kép · Tài liệu luật &amp; Xung đột
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] -mr-1.5 flex items-center justify-center rounded-xl text-[#6F5F4B] hover:text-[#231B12] dark:text-[#9DA3AE] dark:hover:text-[#F3F0E8] hover:bg-black/5 dark:hover:bg-white/5 nf-tap cursor-pointer shrink-0"
            aria-label="Đóng cài đặt"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sticky Sub-nav */}
        <div className="px-4 sm:px-5 pt-3 pb-2 shrink-0">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl sepia:bg-[#EAE0C8] sepia:border-[#D5C6A5] dark:bg-[#141720] dark:border-[#242934] oled:bg-[#0D0F14] oled:border-[#1F232D] border">
            {(
              [
                { id: 'models', label: 'Mô hình AI', icon: Cpu },
                { id: 'storage', label: 'Lưu trữ', icon: Database },
                { id: 'rules', label: `Luật (${ruleDocs.length})`, icon: FileCode2 },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`min-h-[44px] px-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 nf-tap whitespace-nowrap cursor-pointer ${
                    tab === t.id
                      ? 'sepia:bg-[#FAF5E8] sepia:text-[#231B12] dark:bg-[#232836] dark:text-[#F7F4EC] oled:bg-[#1A1E28] shadow-sm'
                      : 'text-[#6F5F4B] dark:text-[#8E95A2]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 py-3 sm:p-5 space-y-4">
          {savedNotice && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-700 dark:text-emerald-300">
              {savedNotice}
            </div>
          )}

          {/* TAB 1: MODELS & ROUTING */}
          {tab === 'models' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-neutral-200 dark:border-[#232836] bg-white dark:bg-[#151822] p-4 space-y-2 text-xs">
                <div className="flex items-center gap-2 font-medium text-neutral-900 dark:text-[#F3F0E8]">
                  <ShieldCheck className="w-4 h-4 text-[#C89B54]" />
                  <span>Server-Side AI Proxy (/api/ai-proxy)</span>
                </div>
                <p className="text-neutral-500 dark:text-[#8E95A2]">
                  API keys được bảo vệ ở biến môi trường máy chủ (Secrets), không lưu trên trình duyệt.
                </p>
                <div className="flex flex-wrap items-center gap-4 pt-1 font-mono text-[11px]">
                  <span
                    className={
                      health.gemini ? 'text-emerald-600 dark:text-emerald-400' : 'text-neutral-400'
                    }
                  >
                    Gemini: {health.gemini ? 'Ready' : 'Check env'}
                  </span>
                  <span
                    className={
                      health.deepseek ? 'text-emerald-600 dark:text-emerald-400' : 'text-neutral-400'
                    }
                  >
                    DeepSeek: {health.deepseek ? 'Ready' : 'Optional'}
                  </span>
                  <span
                    className={
                      pinRequired || health.pinRequired
                        ? 'text-amber-600 dark:text-[#E2B467]'
                        : 'text-neutral-400'
                    }
                  >
                    PIN: {pinRequired || health.pinRequired ? 'Protected' : 'Off'}
                  </span>
                </div>
                {(pinRequired || health.pinRequired) && onLockApp && (
                  <button
                    type="button"
                    onClick={onLockApp}
                    className="mt-2 inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-xl border border-[#C89B54]/40 bg-[#C89B54]/10 text-[#8C5E1A] dark:text-[#E2B467] font-medium hover:bg-[#C89B54]/20 transition-colors cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Khóa ngay</span>
                  </button>
                )}
              </div>

              {/* Section 5.1 Global Default Mode vs Per-Stage Override Mode */}
              <div className="rounded-2xl border border-neutral-200 dark:border-[#232836] bg-white dark:bg-[#151822] p-4 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-neutral-900 dark:text-[#F3F0E8]">
                    Chế độ chọn mô hình AI
                  </span>
                  <div className="flex items-center p-0.5 rounded-xl bg-neutral-100 dark:bg-[#0F1218] border border-neutral-200 dark:border-[#242934]">
                    {(
                      [
                        { id: 'global', label: 'Global Default' },
                        { id: 'per_stage', label: 'Per-Stage Matrix' },
                      ] as Array<{ id: RoutingMode; label: string }>
                    ).map((rm) => (
                      <button
                        key={rm.id}
                        type="button"
                        onClick={() => setDraft({ ...draft, routingMode: rm.id })}
                        className={`min-h-[34px] px-3 rounded-lg text-[11px] font-medium cursor-pointer ${
                          draft.routingMode === rm.id
                            ? 'bg-white dark:bg-[#232836] text-neutral-950 dark:text-[#F7F4EC] shadow-xs'
                            : 'text-neutral-500 dark:text-[#8E95A2]'
                        }`}
                      >
                        {rm.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 1-Tap 100% DeepSeek Optimal Preset */}
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/8 p-3 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5 font-semibold text-emerald-800 dark:text-emerald-300">
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      <span>Preset: Tối ưu 100% DeepSeek</span>
                    </div>
                    <p className="text-[11px] text-neutral-600 dark:text-[#A6ADB9]">
                      <span className="font-mono">reasoner</span> cho B1, B2, B4 (tư duy/logic) ·{' '}
                      <span className="font-mono">chat</span> cho B3, B5, B7 (văn mượt &amp; JSON)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const next: StudioSettings = {
                        ...draft,
                        routingMode: 'per_stage',
                        aiProvider: 'deepseek',
                        deepseekModel: 'deepseek-chat',
                        thinkingLevel: 'off',
                        stepModelMatrix: {
                          ...draft.stepModelMatrix,
                          ...DEEPSEEK_OPTIMAL_MATRIX,
                        },
                      };
                      setDraft(next);
                      await onSaveSettings(next);
                      setSavedNotice(
                        'Đã áp dụng Preset 100% DeepSeek (Reasoner: B1/B2/B4 · Chat: B3/B5/B7).',
                      );
                      setTimeout(() => setSavedNotice(null), 2600);
                    }}
                    className="min-h-[36px] px-3 rounded-xl bg-emerald-600 text-white text-[11px] font-semibold hover:bg-emerald-500 transition-colors cursor-pointer shrink-0"
                  >
                    Áp dụng 1 chạm
                  </button>
                </div>

                {/* Global Default Controls */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                  <label className="space-y-1">
                    <span className="text-neutral-500">Provider</span>
                    <select
                      value={draft.aiProvider}
                      onChange={(e) => {
                        const nextProv = e.target.value as AIProvider;
                        setDraft({
                          ...draft,
                          aiProvider: nextProv,
                          thinkingLevel: nextProv === 'deepseek' ? 'off' : 'medium',
                        });
                      }}
                      className="w-full min-h-[38px] rounded-xl border border-neutral-200 dark:border-[#262B38] bg-neutral-50 dark:bg-[#0F1218] px-2.5"
                    >
                      <option value="gemini">Gemini</option>
                      <option value="deepseek">DeepSeek</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="text-neutral-500">Model</span>
                    {draft.aiProvider === 'gemini' ? (
                      <select
                        value={draft.geminiModel}
                        onChange={(e) => setDraft({ ...draft, geminiModel: e.target.value })}
                        className="w-full min-h-[38px] rounded-xl border border-neutral-200 dark:border-[#262B38] bg-neutral-50 dark:bg-[#0F1218] px-2.5 font-mono text-[11px]"
                      >
                        {GEMINI_MODELS.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="min-h-[38px] rounded-xl border border-neutral-200 dark:border-[#262B38] bg-neutral-50 dark:bg-[#0F1218] px-2.5 flex items-center font-mono text-[11px] text-neutral-600 dark:text-[#B4BAC5]">
                        {draft.thinkingLevel === 'on' ? 'deepseek-reasoner' : 'deepseek-chat'}
                      </div>
                    )}
                  </label>

                  <label className="space-y-1">
                    <span className="text-neutral-500">Thinking</span>
                    {draft.aiProvider === 'deepseek' ? (
                      <select
                        value={draft.thinkingLevel === 'on' ? 'on' : 'off'}
                        onChange={(e) => {
                          const lv = e.target.value as 'off' | 'on';
                          setDraft({
                            ...draft,
                            thinkingLevel: lv,
                            deepseekModel: lv === 'on' ? 'deepseek-reasoner' : 'deepseek-chat',
                          });
                        }}
                        className="w-full min-h-[38px] rounded-xl border border-neutral-200 dark:border-[#262B38] bg-neutral-50 dark:bg-[#0F1218] px-2.5"
                      >
                        <option value="off">off (deepseek-chat)</option>
                        <option value="on">on (deepseek-reasoner)</option>
                      </select>
                    ) : (
                      <select
                        value={
                          GEMINI_THINKING.includes(draft.thinkingLevel)
                            ? draft.thinkingLevel
                            : 'medium'
                        }
                        onChange={(e) =>
                          setDraft({ ...draft, thinkingLevel: e.target.value as ThinkingLevel })
                        }
                        className="w-full min-h-[38px] rounded-xl border border-neutral-200 dark:border-[#262B38] bg-neutral-50 dark:bg-[#0F1218] px-2.5"
                      >
                        {GEMINI_THINKING.map((lv) => (
                          <option key={lv} value={lv}>
                            {lv}
                          </option>
                        ))}
                      </select>
                    )}
                  </label>
                </div>

                {/* Per-Stage Matrix */}
                {draft.routingMode === 'per_stage' && (
                  <div className="space-y-2 pt-2 border-t border-neutral-100 dark:border-[#1E222E]">
                    {PIPELINE_STEPS_META.filter((s) => !s.isPureCode).map((step) => {
                      const slot = draft.stepModelMatrix[step.key] ?? {
                        provider: draft.aiProvider,
                        model: draft.geminiModel,
                        thinking: draft.thinkingLevel,
                      };
                      const isDeepSeek = slot.provider === 'deepseek';
                      return (
                        <div
                          key={step.key}
                          className="rounded-xl border border-neutral-200 dark:border-[#232836] bg-neutral-50/70 dark:bg-[#0F1218] p-2.5 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                        >
                          <div className="sm:col-span-4 font-medium text-neutral-900 dark:text-[#F3F0E8]">
                            S{step.index} · {step.shortLabel}
                          </div>
                          <select
                            value={slot.provider}
                            onChange={(e) => {
                              const nextProv = e.target.value as AIProvider;
                              setDraft({
                                ...draft,
                                stepModelMatrix: {
                                  ...draft.stepModelMatrix,
                                  [step.key]: {
                                    provider: nextProv,
                                    model: nextProv === 'deepseek' ? 'deepseek-chat' : GEMINI_MODELS[0],
                                    thinking: nextProv === 'deepseek' ? 'off' : 'medium',
                                  },
                                },
                              });
                            }}
                            className="sm:col-span-3 min-h-[36px] rounded-lg border border-neutral-200 dark:border-[#262B38] bg-white dark:bg-[#151822] px-2"
                          >
                            <option value="gemini">Gemini</option>
                            <option value="deepseek">DeepSeek</option>
                          </select>
                          {isDeepSeek ? (
                            <div className="sm:col-span-3 min-h-[36px] rounded-lg border border-neutral-200 dark:border-[#262B38] bg-white dark:bg-[#151822] px-2 flex items-center font-mono text-[10px] text-neutral-500">
                              {slot.thinking === 'on' ? 'deepseek-reasoner' : 'deepseek-chat'}
                            </div>
                          ) : (
                            <select
                              value={slot.model}
                              onChange={(e) =>
                                setDraft({
                                  ...draft,
                                  stepModelMatrix: {
                                    ...draft.stepModelMatrix,
                                    [step.key]: { ...slot, model: e.target.value },
                                  },
                                })
                              }
                              className="sm:col-span-3 min-h-[36px] rounded-lg border border-neutral-200 dark:border-[#262B38] bg-white dark:bg-[#151822] px-2 font-mono text-[11px]"
                            >
                              {GEMINI_MODELS.map((m) => (
                                <option key={m} value={m}>
                                  {m}
                                </option>
                              ))}
                            </select>
                          )}
                          <select
                            value={
                              isDeepSeek
                                ? slot.thinking === 'on'
                                  ? 'on'
                                  : 'off'
                                : GEMINI_THINKING.includes(slot.thinking)
                                  ? slot.thinking
                                  : 'medium'
                            }
                            onChange={(e) => {
                              const lv = e.target.value as ThinkingLevel;
                              setDraft({
                                ...draft,
                                stepModelMatrix: {
                                  ...draft.stepModelMatrix,
                                  [step.key]: {
                                    ...slot,
                                    thinking: lv,
                                    model: isDeepSeek
                                      ? lv === 'on'
                                        ? 'deepseek-reasoner'
                                        : 'deepseek-chat'
                                      : slot.model,
                                  },
                                },
                              });
                            }}
                            className="sm:col-span-2 min-h-[36px] rounded-lg border border-neutral-200 dark:border-[#262B38] bg-white dark:bg-[#151822] px-2"
                          >
                            {(isDeepSeek ? (['off', 'on'] as ThinkingLevel[]) : GEMINI_THINKING).map(
                              (lv) => (
                                <option key={lv} value={lv}>
                                  {lv}
                                </option>
                              ),
                            )}
                          </select>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Execution & Checkpoint 1 & Prompt Cache Controls */}
              <div className="rounded-2xl border border-neutral-200 dark:border-[#232836] bg-white dark:bg-[#151822] p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-medium text-neutral-900 dark:text-[#F3F0E8]">
                      Điểm dừng 1 (Tạm dừng sau Bước 2 Soi dàn ý)
                    </div>
                    <div className="text-[11px] text-neutral-500 dark:text-[#8E95A2]">
                      Dừng lại xem nhanh thẻ cảnh &amp; hồ sơ trước khi AI viết Bước 3.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={draft.checkpoint1PauseEnabled}
                    onChange={(e) =>
                      setDraft({ ...draft, checkpoint1PauseEnabled: e.target.checked })
                    }
                    aria-label="Bật điểm dừng 1 sau Bước 2"
                    className="w-5 h-5 accent-[#C89B54] cursor-pointer"
                  />
                </div>

                <div className="pt-2 border-t border-neutral-100 dark:border-[#1E222E] flex items-center justify-between gap-2">
                  <div>
                    <div className="font-medium text-neutral-900 dark:text-[#F3F0E8]">
                      Bộ nhớ đệm Gemini (tối thiểu 2.048 token)
                    </div>
                    <div className="text-[11px] text-neutral-500 dark:text-[#8E95A2]">
                      Giữ cố định phần luật tĩnh (30–60 phút) để tiết kiệm chi phí.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={draft.explicitGeminiCacheEnabled}
                    onChange={(e) =>
                      setDraft({ ...draft, explicitGeminiCacheEnabled: e.target.checked })
                    }
                    aria-label="Bật bộ nhớ đệm ngữ cảnh Gemini"
                    className="w-5 h-5 accent-[#C89B54] cursor-pointer"
                  />
                </div>

                {draft.explicitGeminiCacheEnabled && (
                  <div className="flex items-center justify-between">
                    <span className="text-neutral-500 dark:text-[#8E95A2]">Thời hạn giữ đệm</span>
                    <div className="flex items-center gap-1.5">
                      {[30, 45, 60].map((mins) => (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => setDraft({ ...draft, explicitCacheTtlMinutes: mins })}
                          className={`min-h-[32px] px-2.5 rounded-lg font-mono text-[11px] border cursor-pointer ${
                            draft.explicitCacheTtlMinutes === mins
                              ? 'border-[#C89B54] bg-[#C89B54]/15 text-[#9A6B26] dark:text-[#E2B467]'
                              : 'border-neutral-200 dark:border-[#262B38] text-neutral-500'
                          }`}
                        >
                          {mins} phút
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <label className="pt-2 border-t border-neutral-100 dark:border-[#1E222E] flex items-center justify-between gap-3">
                  <span className="text-neutral-600 dark:text-[#A6ADB9]">Chế độ thực thi</span>
                  <select
                    value={draft.executionMode}
                    onChange={(e) =>
                      setDraft({ ...draft, executionMode: e.target.value as 'client' | 'worker' })
                    }
                    className="min-h-[36px] rounded-xl border border-neutral-200 dark:border-[#262B38] bg-neutral-50 dark:bg-[#0F1218] px-3"
                  >
                    <option value="client">Chạy từng bước trên thiết bị</option>
                    <option value="worker">Chạy nền trên máy chủ</option>
                  </select>
                </label>
              </div>
            </div>
          )}

          {/* TAB 2: DUAL STORAGE & SUPABASE SYNC */}
          {tab === 'storage' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'local', label: 'Trên máy (IndexedDB)', icon: Database },
                    { id: 'cloud', label: 'Đám mây (Supabase)', icon: Cloud },
                  ] as const
                ).map((mode) => {
                  const Icon = mode.icon;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setDraft({ ...draft, storageMode: mode.id })}
                      className={`min-h-[52px] rounded-2xl border p-3 flex items-center gap-2 text-xs font-medium cursor-pointer ${
                        draft.storageMode === mode.id
                          ? 'border-[#C89B54] bg-[#C89B54]/12 text-[#9A6B26] dark:text-[#E2B467]'
                          : 'border-neutral-200 dark:border-[#232836] bg-white dark:bg-[#151822] text-neutral-600 dark:text-[#A6ADB9]'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="text-left">{mode.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="rounded-2xl border border-neutral-200 dark:border-[#232836] bg-white dark:bg-[#151822] p-4 space-y-3 text-xs">
                <div className="font-medium text-neutral-900 dark:text-[#F3F0E8]">
                  Cấu hình Supabase (URL &amp; Khóa Anon)
                </div>
                <p className="text-[11px] text-neutral-500 dark:text-[#8E95A2]">
                  Khi nhập đủ URL và khóa Anon rồi lưu, ứng dụng tự động chuyển sang lưu đám mây (có thể chuyển lại trên máy bất cứ lúc nào).
                </p>
                <input
                  value={draft.supabase.url}
                  onChange={(e) => {
                    const nextUrl = e.target.value;
                    const shouldAutoCloud =
                      Boolean(nextUrl.trim()) &&
                      Boolean(draft.supabase.anonKey.trim()) &&
                      !settings.supabase.url;
                    setDraft({
                      ...draft,
                      storageMode: shouldAutoCloud ? 'cloud' : draft.storageMode,
                      supabase: { ...draft.supabase, url: nextUrl },
                    });
                  }}
                  placeholder="https://your-project.supabase.co"
                  className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-[#262B38] bg-neutral-50 dark:bg-[#0F1218] px-3 font-mono text-[11px]"
                />
                <input
                  value={draft.supabase.anonKey}
                  onChange={(e) => {
                    const nextKey = e.target.value;
                    const shouldAutoCloud =
                      Boolean(draft.supabase.url.trim()) &&
                      Boolean(nextKey.trim()) &&
                      !settings.supabase.anonKey;
                    setDraft({
                      ...draft,
                      storageMode: shouldAutoCloud ? 'cloud' : draft.storageMode,
                      supabase: { ...draft.supabase, anonKey: nextKey },
                    });
                  }}
                  placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6..."
                  className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-[#262B38] bg-neutral-50 dark:bg-[#0F1218] px-3 font-mono text-[11px]"
                />

                <button
                  type="button"
                  disabled={!draft.supabase.url || !draft.supabase.anonKey}
                  onClick={() => onSyncLocalToCloud(draft.supabase.url, draft.supabase.anonKey)}
                  className="w-full min-h-[44px] rounded-xl bg-[#C89B54]/15 text-[#9A6B26] dark:text-[#D4A359] font-semibold flex items-center justify-center gap-2 hover:bg-[#C89B54]/25 disabled:opacity-40 cursor-pointer"
                >
                  <CloudUpload className="w-4 h-4" />
                  <span>Đồng bộ dữ liệu từ máy lên đám mây</span>
                </button>

                {syncProgress && (
                  <div className="rounded-xl bg-neutral-50 dark:bg-[#0F1218] p-3 text-[11px] font-mono">
                    <div>
                      [{syncProgress.stage}] {syncProgress.message} ({syncProgress.syncedCount}/
                      {syncProgress.totalCount})
                    </div>
                    {syncProgress.error && (
                      <div className="text-red-500 mt-1">{syncProgress.error}</div>
                    )}
                  </div>
                )}
              </div>

              {/* Đồng bộ Google Drive */}
              {(() => {
                const driveMode = resolveDriveSyncMode(draft.driveBridge);
                const effectiveClientId = getEffectiveOAuthClientId(draft.driveBridge);
                const driveReady = isDriveBridgeConfigured(draft.driveBridge);
                const currentOrigin =
                  typeof window !== 'undefined' ? window.location.origin : '';

                return (
                  <div className="rounded-2xl border border-neutral-200 dark:border-[#232836] bg-white dark:bg-[#151822] p-4 space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-medium text-neutral-900 dark:text-[#F3F0E8]">
                        <HardDrive className="w-4 h-4 text-[#C89B54]" />
                        <span>Đồng bộ Google Drive</span>
                      </div>
                      <div className="flex items-center p-0.5 rounded-xl bg-neutral-100 dark:bg-[#0F1218] border border-neutral-200 dark:border-[#262B38]">
                        {(
                          [
                            { id: 'oauth', label: 'Đăng nhập Google' },
                            { id: 'apps_script', label: 'Apps Script' },
                          ] as const
                        ).map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() =>
                              setDraft({
                                ...draft,
                                driveBridge: { ...draft.driveBridge, mode: m.id },
                              })
                            }
                            className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                              driveMode === m.id
                                ? 'bg-white dark:bg-[#232836] text-neutral-950 dark:text-[#F7F4EC] shadow-xs'
                                : 'text-neutral-500 dark:text-[#8E95A2]'
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {driveMode === 'oauth' ? (
                      <>
                        <p className="text-[11px] text-neutral-500 dark:text-[#8E95A2] leading-relaxed">
                          Kết nối trực tiếp Google Drive API bằng <strong>OAuth 2.0</strong> ngay
                          trên điện thoại — không cần Google Apps Script. Đọc trực tiếp Google Docs
                          (xuất Markdown) &amp; đẩy Backup lên Drive.
                        </p>

                        <input
                          value={draft.driveBridge.oauthClientId ?? ''}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              driveBridge: {
                                ...draft.driveBridge,
                                mode: 'oauth',
                                oauthClientId: e.target.value,
                              },
                            })
                          }
                          placeholder={
                            effectiveClientId && !draft.driveBridge.oauthClientId
                              ? 'Đang dùng VITE_GOOGLE_DRIVE_CLIENT_ID từ máy chủ'
                              : 'Google OAuth Client ID (xxx.apps.googleusercontent.com)'
                          }
                          className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-[#262B38] bg-neutral-50 dark:bg-[#0F1218] px-3 font-mono text-[11px]"
                        />

                        <input
                          value={draft.driveBridge.folderId}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              driveBridge: { ...draft.driveBridge, folderId: e.target.value },
                            })
                          }
                          placeholder="Dán link hoặc ID thư mục Drive (tùy chọn — bỏ trống để tìm toàn Drive)"
                          className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-[#262B38] bg-neutral-50 dark:bg-[#0F1218] px-3 font-mono text-[11px]"
                        />

                        <div className="flex flex-wrap items-center gap-2">
                          {driveAuth.connected ? (
                            <>
                              <div className="flex-1 min-w-[180px] min-h-[40px] px-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 flex items-center gap-2 text-[11px] font-medium truncate">
                                <CheckCircle2 className="w-4 h-4 shrink-0" />
                                <span className="truncate">
                                  Đã kết nối: {driveAuth.email || 'Google Drive'}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  signOutGoogleDrive();
                                  setDriveAuth(getGoogleDriveAuthState());
                                  setDriveTestState({
                                    busy: false,
                                    ok: true,
                                    message: 'Đã đăng xuất Google Drive.',
                                  });
                                }}
                                className="min-h-[40px] px-3 rounded-xl border border-neutral-200 dark:border-[#272D3B] text-neutral-600 dark:text-[#A6ADB9] hover:text-red-500 flex items-center gap-1.5 text-xs font-medium cursor-pointer"
                              >
                                <LogOut className="w-3.5 h-3.5" />
                                <span>Đăng xuất</span>
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              disabled={!effectiveClientId || driveAuthBusy}
                              onClick={async () => {
                                setDriveAuthBusy(true);
                                setDriveTestState({ busy: false });
                                try {
                                  const nextAuth = await signInGoogleDrive(effectiveClientId);
                                  setDriveAuth(nextAuth);
                                  await onSaveSettings({
                                    ...draft,
                                    driveBridge: { ...draft.driveBridge, mode: 'oauth' },
                                  });
                                  setDriveTestState({
                                    busy: false,
                                    ok: true,
                                    message: `Đăng nhập thành công (${nextAuth.email || 'Google Drive'}). Đã sẵn sàng tải & đồng bộ tệp!`,
                                  });
                                } catch (err) {
                                  setDriveTestState({
                                    busy: false,
                                    ok: false,
                                    message:
                                      err instanceof Error
                                        ? err.message
                                        : 'Đăng nhập Google Drive thất bại.',
                                  });
                                } finally {
                                  setDriveAuthBusy(false);
                                }
                              }}
                              className="w-full min-h-[42px] px-4 rounded-xl bg-[#C89B54] text-[#0E1014] font-semibold flex items-center justify-center gap-2 hover:bg-[#d5a962] disabled:opacity-40 cursor-pointer"
                            >
                              {driveAuthBusy ? (
                                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                              ) : (
                                <LogIn className="w-4 h-4 shrink-0" />
                              )}
                              <span>Đăng nhập Google Drive</span>
                            </button>
                          )}
                        </div>

                        <details className="rounded-xl border border-neutral-200 dark:border-[#242936] bg-neutral-50 dark:bg-[#0F1218] px-3 py-2 text-[11px] text-neutral-600 dark:text-[#9DA3AE]">
                          <summary className="cursor-pointer font-medium text-neutral-800 dark:text-[#E5E0D5]">
                            Hướng dẫn tạo OAuth Client ID (chỉ làm 1 lần)
                          </summary>
                          <ol className="list-decimal pl-4 mt-2 space-y-1.5 leading-relaxed">
                            <li>
                              Mở <span className="font-mono">console.cloud.google.com</span> → tạo
                              Project mới → bật <strong>Google Drive API</strong>.
                            </li>
                            <li>
                              Vào <strong>OAuth consent screen</strong> → chọn{' '}
                              <strong>External</strong> → thêm Gmail của bạn vào mục{' '}
                              <strong>Test users</strong>.
                            </li>
                            <li>
                              Vào <strong>Credentials</strong> → <strong>Create OAuth client ID</strong>{' '}
                              → chọn <strong>Web application</strong>.
                            </li>
                            <li>
                              Ở mục <strong>Authorized JavaScript origins</strong>, thêm đúng địa chỉ
                              này:
                              {currentOrigin && (
                                <div className="mt-1 flex items-center gap-1.5">
                                  <code className="flex-1 truncate rounded-lg bg-white dark:bg-[#151822] border border-neutral-200 dark:border-[#262B38] px-2 py-1 font-mono text-[10px]">
                                    {currentOrigin}
                                  </code>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      try {
                                        await navigator.clipboard.writeText(currentOrigin);
                                        setCopiedOrigin(true);
                                        setTimeout(() => setCopiedOrigin(false), 1600);
                                      } catch {
                                        // ignore clipboard error
                                      }
                                    }}
                                    className="min-h-[28px] px-2 rounded-lg border border-neutral-200 dark:border-[#262B38] bg-white dark:bg-[#151822] text-[10px] font-medium flex items-center gap-1 cursor-pointer shrink-0"
                                  >
                                    <Copy className="w-3 h-3" />
                                    <span>{copiedOrigin ? 'Đã chép' : 'Chép'}</span>
                                  </button>
                                </div>
                              )}
                            </li>
                            <li>
                              Copy <strong>Client ID</strong> dán vào ô phía trên và nhấn{' '}
                              <strong>Đăng nhập Google Drive</strong>.
                            </li>
                          </ol>
                        </details>
                      </>
                    ) : (
                      <>
                        <p className="text-[11px] text-neutral-500 dark:text-[#8E95A2] leading-relaxed">
                          Dán URL Web App (<span className="font-mono">/exec</span>) và{' '}
                          <span className="font-mono">BRIDGE_SECRET</span> triển khai từ{' '}
                          <span className="font-mono">scripts/google_apps_script_bridge.gs</span>.
                          Gọi qua proxy <span className="font-mono">/api/drive-sync</span>.
                        </p>
                        <input
                          value={draft.driveBridge.bridgeUrl}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              driveBridge: { ...draft.driveBridge, bridgeUrl: e.target.value },
                            })
                          }
                          placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                          className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-[#262B38] bg-neutral-50 dark:bg-[#0F1218] px-3 font-mono text-[11px]"
                        />
                        <div className="relative flex items-center">
                          <input
                            type={showDriveSecret ? 'text' : 'password'}
                            value={draft.driveBridge.bridgeSecret}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                driveBridge: {
                                  ...draft.driveBridge,
                                  bridgeSecret: e.target.value,
                                },
                              })
                            }
                            placeholder="BRIDGE_SECRET (Script Properties)"
                            className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-[#262B38] bg-neutral-50 dark:bg-[#0F1218] pl-3 pr-10 font-mono text-[11px]"
                          />
                          <button
                            type="button"
                            onClick={() => setShowDriveSecret((v) => !v)}
                            aria-label={showDriveSecret ? 'Ẩn BRIDGE_SECRET' : 'Hiện BRIDGE_SECRET'}
                            className="absolute right-1 min-h-[34px] min-w-[34px] rounded-lg flex items-center justify-center text-neutral-500 hover:text-neutral-900 dark:hover:text-[#F3F0E8] cursor-pointer"
                          >
                            {showDriveSecret ? (
                              <EyeOff className="w-3.5 h-3.5" />
                            ) : (
                              <Eye className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                        <input
                          value={draft.driveBridge.folderId}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              driveBridge: { ...draft.driveBridge, folderId: e.target.value },
                            })
                          }
                          placeholder="ID thư mục gốc trên Drive (tùy chọn — bỏ trống để tìm toàn Drive)"
                          className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-[#262B38] bg-neutral-50 dark:bg-[#0F1218] px-3 font-mono text-[11px]"
                        />
                      </>
                    )}

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={!driveReady || driveTestState.busy}
                        onClick={async () => {
                          setDriveTestState({ busy: true });
                          try {
                            const res = await pingDriveBridge(draft.driveBridge);
                            setDriveTestState({
                              busy: false,
                              ok: true,
                              message: `Kết nối thành công (${res.service || 'Google Drive'}) · Thư mục gốc: ${
                                res.hasRootFolder ? 'OK' : 'Tìm toàn Drive'
                              }. Nhấn Lưu cấu hình để ghi nhớ.`,
                            });
                          } catch (err) {
                            setDriveTestState({
                              busy: false,
                              ok: false,
                              message: err instanceof Error ? err.message : 'Kiểm tra kết nối thất bại.',
                            });
                          }
                        }}
                        className="flex-1 min-h-[40px] px-3 rounded-xl border border-[#C89B54]/40 bg-[#C89B54]/10 text-[#8C5E1A] dark:text-[#E2B467] font-semibold flex items-center justify-center gap-1.5 hover:bg-[#C89B54]/20 disabled:opacity-40 whitespace-nowrap cursor-pointer"
                      >
                        {driveTestState.busy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>Test kết nối</span>
                      </button>
                      {onOpenDriveBatchDrawer && (
                        <button
                          type="button"
                          disabled={!driveReady}
                          onClick={() => onOpenDriveBatchDrawer(draft.driveBridge)}
                          className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#C89B54] text-[#0E1014] font-semibold flex items-center justify-center gap-1.5 hover:bg-[#d5a962] disabled:opacity-40 whitespace-nowrap cursor-pointer"
                        >
                          <CloudDownload className="w-3.5 h-3.5 shrink-0" />
                          <span>Đồng bộ nhiều tệp</span>
                        </button>
                      )}
                      {onPushBackupToDrive && (
                        <button
                          type="button"
                          disabled={!driveReady || driveBackupBusy}
                          onClick={async () => {
                            setDriveBackupBusy(true);
                            setDriveTestState({ busy: false });
                            try {
                              const saved = await onPushBackupToDrive(draft.driveBridge);
                              setDriveTestState({
                                busy: false,
                                ok: true,
                                message: `Đã lưu backup "${saved.name}" lên Google Drive.`,
                              });
                            } catch (err) {
                              setDriveTestState({
                                busy: false,
                                ok: false,
                                message:
                                  err instanceof Error
                                    ? err.message
                                    : 'Lưu backup lên Drive thất bại.',
                              });
                            } finally {
                              setDriveBackupBusy(false);
                            }
                          }}
                          className="flex-1 min-h-[40px] px-3 rounded-xl border border-neutral-200 dark:border-[#272D3B] bg-neutral-50 dark:bg-[#0F1218] text-neutral-800 dark:text-[#E5E0D5] font-medium flex items-center justify-center gap-1.5 hover:border-[#C89B54] disabled:opacity-40 whitespace-nowrap cursor-pointer"
                        >
                          {driveBackupBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                          ) : (
                            <CloudUpload className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>Đẩy Backup lên Drive</span>
                        </button>
                      )}
                    </div>

                    {driveTestState.message && (
                      <div
                        className={`rounded-xl px-3 py-2 text-[11px] border ${
                          driveTestState.ok
                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                            : 'border-red-500/35 bg-red-500/10 text-red-700 dark:text-red-300'
                        }`}
                      >
                        {driveTestState.message}
                      </div>
                    )}
                  </div>
                );
              })()}

              <div className="flex items-center justify-between rounded-2xl border border-neutral-200 dark:border-[#232836] bg-white dark:bg-[#151822] p-4">
                <div className="text-xs">
                  <div className="font-medium text-neutral-900 dark:text-[#F3F0E8]">
                    Cài đặt ứng dụng PWA
                  </div>
                  <div className="text-neutral-500 dark:text-[#8E95A2]">
                    Chạy toàn màn hình trên điện thoại & hỗ trợ offline IndexedDB.
                  </div>
                </div>
                <PWAInstallButton />
              </div>
            </div>
          )}

          {/* TAB 3: RULE DOCS MANAGER + LIVE DEADLOCK UNIT TEST */}
          {tab === 'rules' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {ALL_RULE_DOC_OPTIONS.map((opt) => {
                    const hasDoc = ruleDocs.some((d) => d.doc_key === opt.key);
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setSelectedDocKey(opt.key)}
                        className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-medium border cursor-pointer ${
                          selectedDocKey === opt.key
                            ? 'border-[#C89B54] bg-[#C89B54]/15 text-[#9A6B26] dark:text-[#E2B467]'
                            : hasDoc
                              ? 'border-emerald-500/40 bg-emerald-500/5 text-neutral-700 dark:text-[#D5D0C5]'
                              : 'border-neutral-200 dark:border-[#232836] text-neutral-400 dark:text-[#6E7685]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-1.5">
                  {onSeedDefaultSkills && (
                    <button
                      type="button"
                      onClick={async () => {
                        const count = await onSeedDefaultSkills(false);
                        setSavedNotice(
                          count > 0
                            ? `Đã nạp ${count} Skill bản App vào Tài liệu luật (bạn có thể sửa tự do ngay tại đây).`
                            : 'Cả 10 Skill đều đã có dữ liệu — bạn có thể chỉnh sửa trực tiếp từng mục.',
                        );
                        setTimeout(() => setSavedNotice(null), 3000);
                      }}
                      className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-xl border border-[#C89B54]/45 bg-[#C89B54]/10 text-[#8C5E1A] dark:text-[#E2B467] text-xs font-medium hover:bg-[#C89B54]/20 cursor-pointer"
                      title="Nạp 10 Skill mẫu vào các ô đang trống (không ghi đè skill bạn đã tự sửa)"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Nạp 10 Skill mẫu</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowRuleDrivePicker((v) => !v)}
                    className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                      showRuleDrivePicker
                        ? 'border-[#C89B54] bg-[#C89B54]/15 text-[#9A6B26] dark:text-[#E2B467]'
                        : 'border-neutral-200 dark:border-[#272D3B] text-neutral-700 dark:text-[#D5D0C5] hover:border-[#C89B54]'
                    }`}
                    title="Tự lưu bản dự phòng trước khi ghi đè tài liệu luật"
                  >
                    <CloudDownload className="w-3.5 h-3.5" />
                    <span>Kéo từ Drive</span>
                  </button>
                </div>
              </div>

              <DriveFilePickerPanel
                open={showRuleDrivePicker}
                driveBridge={draft.driveBridge}
                title={`Kéo tài liệu ${selectedDocKey.toUpperCase()} từ Google Drive`}
                confirmHint={`Tự động tạo bản sao lưu trước khi ghi đè nội dung ${selectedDocKey.toUpperCase()}.`}
                onClose={() => setShowRuleDrivePicker(false)}
                onSelectMarkdown={async (file) => {
                  const updatedDoc = buildRuleDocPayload(selectedDocKey, file.markdown, file.name);
                  setDocContentDraft(file.markdown);
                  if (onImportRuleDocFromDrive) {
                    await onImportRuleDocFromDrive(updatedDoc, file.name);
                  } else {
                    await onSaveRuleDoc(updatedDoc);
                  }
                  setSavedNotice(
                    `Đã sao lưu & kéo "${file.name}" ghi đè ${selectedDocKey.toUpperCase()}.`,
                  );
                  setTimeout(() => setSavedNotice(null), 2800);
                }}
              />

              <textarea
                rows={10}
                value={docContentDraft}
                onChange={(e) => setDocContentDraft(e.target.value)}
                className="w-full rounded-2xl border border-neutral-200 dark:border-[#262B38] bg-white dark:bg-[#0F1218] p-3.5 text-xs font-mono leading-relaxed text-neutral-800 dark:text-[#EAE6DD]"
              />

              {/* Kiểm tra xung đột luật trực tiếp */}
              {(selectedDocKey === '00d' ||
                selectedDocKey === '00c' ||
                selectedDocKey.startsWith('tone_')) && (
                <div
                  className={`rounded-2xl border p-3 text-xs space-y-1.5 ${
                    liveDeadlockReport.issues.length === 0
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                      : 'border-red-500/50 bg-red-500/12 text-red-700 dark:text-red-300'
                  }`}
                >
                  <div className="flex items-center gap-2 font-medium">
                    {liveDeadlockReport.issues.length === 0 ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                    )}
                    <span>
                      Kiểm tra xung đột luật (00d ↔ 00c ↔ Tông 1–4):{' '}
                      {liveDeadlockReport.issues.length === 0
                        ? `An toàn (${liveDeadlockReport.checkedRules} luật, 0 xung đột)`
                        : `Phát hiện ${liveDeadlockReport.issues.length} xung đột!`}
                    </span>
                  </div>
                  {liveDeadlockReport.issues.map((issue) => (
                    <div
                      key={issue.id}
                      className="pl-6 text-[11px] text-red-700 dark:text-red-200"
                    >
                      • [{issue.sourceRule} ↔ {issue.targetRule}] {issue.summary}
                    </div>
                  ))}
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleSaveDoc}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl bg-[#C89B54] text-[#0E1014] text-xs font-semibold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Lưu {selectedDocKey}</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-neutral-200 dark:border-[#1E222E] flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-4 rounded-xl text-xs text-neutral-500 cursor-pointer"
          >
            Đóng
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 min-h-[42px] px-5 rounded-xl bg-[#C89B54] text-[#0E1014] text-xs font-semibold cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Lưu Cài đặt</span>
          </button>
        </div>
      </div>
    </div>
  );
};
