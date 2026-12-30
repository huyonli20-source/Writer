import React, { useEffect, useState } from 'react';
import {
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
  DEEPSEEK_OPTIMAL_MATRIX,
  PIPELINE_STEPS_META,
} from '../../storage/pipelineMeta';
import type {
  AIProvider,
  DriveBridgeConfig,
  RoutingMode,
  RuleDocRecord,
  StudioSettings,
  SyncProgress,
  ThinkingLevel,
} from '../../types/database';
import { PWAInstallButton } from '../PWAInstallButton';

interface SettingsModalProps {
  open: boolean;
  settings: StudioSettings;
  ruleDocs: RuleDocRecord[];
  syncProgress: SyncProgress | null;
  pinRequired?: boolean;
  onLockApp?: () => void;
  onClose: () => void;
  onOpenRuleLibrary?: () => void;
  onSaveSettings: (next: StudioSettings) => Promise<void>;
  onOpenDriveBatchDrawer?: (config: DriveBridgeConfig) => void;
  onPushBackupToDrive?: (
    config: DriveBridgeConfig,
  ) => Promise<{ name: string; url?: string }>;
  onSyncLocalToCloud: (url: string, anonKey: string) => Promise<void>;
}

const GEMINI_MODELS = ['gemini-helium', 'gemini-3.5-flash-lite'];
const GEMINI_THINKING: ThinkingLevel[] = ['off', 'low', 'medium', 'high'];
const DEEPSEEK_MODELS: Array<{ value: string; label: string; shortLabel: string }> = [
  { value: 'deepseek-flash', label: 'V4.1 Flash · Rẻ & Nhanh', shortLabel: 'V4.1 Flash' },
  { value: 'deepseek-v4-pro', label: 'V4 Pro · Lập luận mạnh', shortLabel: 'V4 Pro' },
];
const DEEPSEEK_THINKING_OPTIONS: Array<{ value: 'off' | 'low' | 'high' | 'max'; label: string }> = [
  { value: 'off', label: 'Tắt · Nhanh' },
  { value: 'low', label: 'Nhẹ · Low' },
  { value: 'high', label: 'Cao · High' },
  { value: 'max', label: 'Tối đa · Max' },
];

function normalizeDeepSeekModel(raw?: string): 'deepseek-flash' | 'deepseek-v4-pro' {
  return raw === 'deepseek-v4-pro' ? 'deepseek-v4-pro' : 'deepseek-flash';
}

function normalizeDeepSeekThinking(raw?: ThinkingLevel): 'off' | 'low' | 'high' | 'max' {
  if (raw === 'off') return 'off';
  if (raw === 'minimal' || raw === 'low') return 'low';
  if (raw === 'max') return 'max';
  return 'high';
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  settings,
  ruleDocs,
  syncProgress,
  pinRequired = false,
  onLockApp,
  onClose,
  onOpenRuleLibrary,
  onSaveSettings,
  onOpenDriveBatchDrawer,
  onPushBackupToDrive,
  onSyncLocalToCloud,
}) => {
  const [tab, setTab] = useState<'models' | 'storage'>('models');
  const [draft, setDraft] = useState<StudioSettings>(settings);
  const [health, setHealth] = useState<ProxyHealthStatus>({
    gemini: false,
    deepseek: false,
    pinRequired: false,
    pinValid: true,
  });
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [showDriveSecret, setShowDriveSecret] = useState(false);
  const [driveTestState, setDriveTestState] = useState<{
    busy: boolean;
    ok?: boolean;
    message?: string;
  }>({ busy: false });
  const [driveBackupBusy, setDriveBackupBusy] = useState(false);
  const [driveAuth, setDriveAuth] = useState<GoogleDriveAuthState>(() => getGoogleDriveAuthState());
  const [driveAuthBusy, setDriveAuthBusy] = useState(false);
  const [copiedOrigin, setCopiedOrigin] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDraft(settings);
    setDriveAuth(getGoogleDriveAuthState());
    fetchProxyHealth().then(setHealth);
  }, [open, settings]);

  if (!open) return null;

  const handleSave = async () => {
    await onSaveSettings(draft);
    setSavedNotice('Đã lưu cấu hình Studio.');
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
        className="w-full sm:max-w-2xl max-h-[min(92dvh,100%)] sm:max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-3xl border sepia:border-[#DDD0B3] sepia:bg-[#F4ECD8] dark:border-[#2E2E2E] dark:bg-[#141414] oled:border-[#262626] oled:bg-black shadow-2xl overflow-hidden pb-safe animate-nf-sheet-up"
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b sepia:border-[#E2D6BC] dark:border-[#242424] oled:border-[#262626] flex items-center justify-between shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-semibold text-[#231B12] dark:text-[#FFFFFF] truncate">
              Cài đặt NovelForge
            </h2>
            <p className="text-xs text-[#6F5F4B] dark:text-[#A1A1AA] truncate mt-0.5">
              Giao diện · Mô hình AI · Lưu trữ kép
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] -mr-1.5 flex items-center justify-center rounded-full text-[#6F5F4B] hover:text-[#231B12] dark:text-[#A1A1AA] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 nf-tap cursor-pointer shrink-0"
            aria-label="Đóng cài đặt"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sticky Sub-nav */}
        <div className="px-4 sm:px-5 pt-3 pb-2 shrink-0 space-y-2">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-full sepia:bg-[#EDE3CB] sepia:border-[#DDD0B3] dark:bg-[#212121] dark:border-[#2E2E2E] oled:bg-[#171717] oled:border-[#262626] border">
            {(
              [
                { id: 'models', label: 'Mô hình AI', icon: Cpu },
                { id: 'storage', label: 'Lưu trữ', icon: Database },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`min-h-[40px] px-3 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 nf-tap whitespace-nowrap cursor-pointer transition-colors ${
                    tab === t.id
                      ? 'sepia:bg-[#FAF5E8] sepia:text-[#8C5E1A] dark:bg-[#2A2A2A] dark:text-white oled:bg-[#2A2A2A] shadow-xs'
                      : 'text-[#6F5F4B] dark:text-[#A1A1AA] hover:dark:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
          {onOpenRuleLibrary && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenRuleLibrary();
              }}
              className="w-full min-h-[42px] px-4 rounded-full border sepia:border-[#C89B54]/45 dark:border-[#3B82F6]/45 sepia:bg-[#C89B54]/10 dark:bg-[#3B82F6]/15 sepia:text-[#8C5E1A] dark:text-[#60A5FA] text-xs font-semibold inline-flex items-center justify-between gap-2 sepia:hover:bg-[#C89B54]/20 dark:hover:bg-[#3B82F6]/24 nf-tap cursor-pointer"
              title="Mở màn hình Kho luật & kiểm tra xung đột"
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <FileCode2 className="w-4 h-4 shrink-0" />
                <span>Mở Kho luật &amp; Xung đột ({ruleDocs.length} tài liệu)</span>
              </span>
              <span className="shrink-0">→</span>
            </button>
          )}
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
              {/* Quick 3-Theme Switcher */}
              <div className="rounded-2xl border sepia:border-[#DDD0B3] dark:border-[#2E2E2E] sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#1A1A1A] p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#231B12] dark:text-[#F5F5F5]">
                    Giao diện đọc
                  </span>
                  <span className="text-[11px] text-[#6F5F4B] dark:text-[#A1A1AA]">
                    Áp dụng ngay
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'dark', label: 'Tối dịu' },
                      { id: 'oled', label: 'Đen sâu' },
                      { id: 'sepia', label: 'Giấy ấm' },
                    ] as const
                  ).map((item) => {
                    const active = draft.theme === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={async () => {
                          const next: StudioSettings = { ...draft, theme: item.id };
                          setDraft(next);
                          await onSaveSettings(next);
                        }}
                        className={`min-h-[38px] px-3 rounded-full text-xs font-semibold nf-tap whitespace-nowrap cursor-pointer transition-colors ${
                          active
                            ? 'sepia:bg-[#C89B54]/20 sepia:text-[#8C5E1A] dark:bg-[#2A2A2A] dark:text-white border sepia:border-[#C89B54]/45 dark:border-[#3B82F6]/60'
                            : 'sepia:bg-[#EDE3CB]/70 sepia:text-[#6F5F4B] dark:bg-[#212121] oled:bg-[#171717] dark:text-[#A1A1AA] border border-transparent hover:dark:text-white'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-2xl border sepia:border-[#DDD0B3] dark:border-[#2E2E2E] sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#1A1A1A] p-4 space-y-2 text-xs">
                <div className="flex items-center gap-2 font-medium text-neutral-900 dark:text-[#F5F5F5]">
                  <ShieldCheck className="w-4 h-4 sepia:text-[#C89B54] dark:text-[#60A5FA]" />
                  <span>Server-Side AI Proxy (/api/ai-proxy)</span>
                </div>
                <p className="text-neutral-500 dark:text-[#A1A1AA]">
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
                        ? 'text-amber-600 dark:text-[#60A5FA]'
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
                    className="mt-2 inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-xl border sepia:border-[#C89B54]/40 dark:border-[#3B82F6]/40 sepia:bg-[#C89B54]/10 dark:bg-[#3B82F6]/15 text-[#8C5E1A] dark:text-[#60A5FA] font-medium sepia:hover:bg-[#C89B54]/20 dark:hover:bg-[#3B82F6]/24 transition-colors cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Khóa ngay</span>
                  </button>
                )}
              </div>

              {/* Section 5.1 Global Default Mode vs Per-Stage Override Mode */}
              <div className="rounded-2xl border sepia:border-[#DFD2B6] dark:border-[#2E2E2E] sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#1A1A1A] p-4 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-neutral-900 dark:text-[#F5F5F5]">
                    Chế độ chọn mô hình AI
                  </span>
                  <div className="flex items-center p-0.5 rounded-xl sepia:bg-[#EAE0C8] oled:bg-[#212121] dark:bg-[#171717] border sepia:border-[#DFD2B6] dark:border-[#2E2E2E]">
                    {(
                      [
                        { id: 'global', label: 'Dùng chung' },
                        { id: 'per_stage', label: 'Theo từng bước' },
                      ] as Array<{ id: RoutingMode; label: string }>
                    ).map((rm) => (
                      <button
                        key={rm.id}
                        type="button"
                        onClick={() => setDraft({ ...draft, routingMode: rm.id })}
                        className={`min-h-[34px] px-3 rounded-lg text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                          draft.routingMode === rm.id
                            ? 'sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#2E2E2E] text-neutral-950 dark:text-[#FFFFFF] shadow-xs'
                            : 'text-neutral-500 dark:text-[#A1A1AA]'
                        }`}
                      >
                        {rm.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 1-Tap 100% DeepSeek V4 Optimal Preset */}
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/8 p-3 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5 font-semibold text-emerald-800 dark:text-emerald-300">
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      <span>Preset: Tối ưu DeepSeek V4</span>
                    </div>
                    <p className="text-[11px] text-neutral-600 dark:text-[#A6ADB9]">
                      <span className="font-mono">deepseek-flash</span>: Cao cho B1/B4 · Nhẹ cho B2/B5/B7 · Tắt cho B3 viết mượt
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const next: StudioSettings = {
                        ...draft,
                        routingMode: 'per_stage',
                        aiProvider: 'deepseek',
                        deepseekModel: 'deepseek-flash',
                        thinkingLevel: 'off',
                        stepModelMatrix: {
                          ...draft.stepModelMatrix,
                          ...DEEPSEEK_OPTIMAL_MATRIX,
                        },
                      };
                      setDraft(next);
                      await onSaveSettings(next);
                      setSavedNotice(
                        'Đã áp dụng Preset DeepSeek V4 (Cao: B1/B4 · Nhẹ: B2/B5/B7 · Tắt: B3).',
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
                    <span className="text-neutral-500">Nhà cung cấp</span>
                    <select
                      value={draft.aiProvider}
                      onChange={(e) => {
                        const nextProv = e.target.value as AIProvider;
                        setDraft({
                          ...draft,
                          aiProvider: nextProv,
                          deepseekModel: normalizeDeepSeekModel(draft.deepseekModel),
                          thinkingLevel: nextProv === 'deepseek' ? 'off' : 'medium',
                        });
                      }}
                      className="w-full min-h-[38px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-2.5"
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
                        className="w-full min-h-[38px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-2.5 font-mono text-[11px]"
                      >
                        {GEMINI_MODELS.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <select
                        value={normalizeDeepSeekModel(draft.deepseekModel)}
                        onChange={(e) =>
                          setDraft({ ...draft, deepseekModel: e.target.value })
                        }
                        className="w-full min-h-[38px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-2.5 text-[11px]"
                      >
                        {DEEPSEEK_MODELS.map((m) => (
                          <option key={m.value} value={m.value}>
                            {m.label}
                          </option>
                        ))}
                      </select>
                    )}
                  </label>

                  <label className="space-y-1">
                    <span className="text-neutral-500">Mức tư duy</span>
                    {draft.aiProvider === 'deepseek' ? (
                      <select
                        value={normalizeDeepSeekThinking(draft.thinkingLevel)}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            thinkingLevel: e.target.value as ThinkingLevel,
                          })
                        }
                        className="w-full min-h-[38px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-2.5 text-[11px]"
                      >
                        {DEEPSEEK_THINKING_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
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
                        className="w-full min-h-[38px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-2.5"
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
                  <div className="space-y-2 pt-2 border-t border-neutral-100 dark:border-[#242424]">
                    {PIPELINE_STEPS_META.filter((s) => !s.isPureCode).map((step) => {
                      const slot = draft.stepModelMatrix[step.key] ?? {
                        provider: draft.aiProvider,
                        model:
                          draft.aiProvider === 'deepseek'
                            ? normalizeDeepSeekModel(draft.deepseekModel)
                            : draft.geminiModel,
                        thinking: draft.thinkingLevel,
                      };
                      const isDeepSeek = slot.provider === 'deepseek';
                      return (
                        <div
                          key={step.key}
                          className="rounded-xl border sepia:border-[#DFD2B6] dark:border-[#2E2E2E] sepia:bg-[#F4ECD8]/70 dark:bg-[#171717] oled:bg-black p-2.5 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="font-medium text-neutral-900 dark:text-[#F5F5F5] min-w-0 truncate">
                              B{step.index} · {step.shortLabel}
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
                                      model:
                                        nextProv === 'deepseek' ? 'deepseek-flash' : GEMINI_MODELS[0],
                                      thinking: nextProv === 'deepseek' ? 'off' : 'medium',
                                    },
                                  },
                                });
                              }}
                              className="min-h-[34px] shrink-0 rounded-lg border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#1A1A1A] px-2.5 text-xs font-medium"
                            >
                              <option value="gemini">Gemini</option>
                              <option value="deepseek">DeepSeek</option>
                            </select>
                          </div>
                          <div className="grid grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] gap-2">
                            {isDeepSeek ? (
                              <select
                                value={normalizeDeepSeekModel(slot.model)}
                                onChange={(e) =>
                                  setDraft({
                                    ...draft,
                                    stepModelMatrix: {
                                      ...draft.stepModelMatrix,
                                      [step.key]: { ...slot, model: e.target.value },
                                    },
                                  })
                                }
                                className="min-h-[36px] min-w-0 rounded-lg border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#1A1A1A] px-2 text-[11px]"
                              >
                                {DEEPSEEK_MODELS.map((m) => (
                                  <option key={m.value} value={m.value}>
                                    {m.shortLabel}
                                  </option>
                                ))}
                              </select>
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
                                className="min-h-[36px] min-w-0 rounded-lg border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#1A1A1A] px-2 font-mono text-[11px]"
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
                                  ? normalizeDeepSeekThinking(slot.thinking)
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
                                    },
                                  },
                                });
                              }}
                              className="min-h-[36px] min-w-0 rounded-lg border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#1A1A1A] px-2 text-[11px]"
                            >
                              {isDeepSeek
                                ? DEEPSEEK_THINKING_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                      {opt.label}
                                    </option>
                                  ))
                                : GEMINI_THINKING.map((lv) => (
                                    <option key={lv} value={lv}>
                                      {lv}
                                    </option>
                                  ))}
                            </select>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Execution & Checkpoint 1 & Prompt Cache Controls */}
              <div className="rounded-2xl border sepia:border-[#DFD2B6] dark:border-[#2E2E2E] sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#1A1A1A] p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-medium text-neutral-900 dark:text-[#F5F5F5]">
                      Điểm dừng 1 (Tạm dừng sau Bước 2 Soi dàn ý)
                    </div>
                    <div className="text-[11px] text-neutral-500 dark:text-[#A1A1AA]">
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
                    className="w-5 h-5 sepia:accent-[#C89B54] dark:accent-[#3B82F6] cursor-pointer"
                  />
                </div>

                <div className="pt-2 border-t border-neutral-100 dark:border-[#242424] flex items-center justify-between gap-2">
                  <div>
                    <div className="font-medium text-neutral-900 dark:text-[#F5F5F5]">
                      Bộ nhớ đệm Gemini (tối thiểu 2.048 token)
                    </div>
                    <div className="text-[11px] text-neutral-500 dark:text-[#A1A1AA]">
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
                    className="w-5 h-5 sepia:accent-[#C89B54] dark:accent-[#3B82F6] cursor-pointer"
                  />
                </div>

                {draft.explicitGeminiCacheEnabled && (
                  <div className="flex items-center justify-between">
                    <span className="text-neutral-500 dark:text-[#A1A1AA]">Thời hạn giữ đệm</span>
                    <div className="flex items-center gap-1.5">
                      {[30, 45, 60].map((mins) => (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => setDraft({ ...draft, explicitCacheTtlMinutes: mins })}
                          className={`min-h-[32px] px-2.5 rounded-lg font-mono text-[11px] border cursor-pointer ${
                            draft.explicitCacheTtlMinutes === mins
                              ? 'sepia:border-[#C89B54] dark:border-[#3B82F6] sepia:bg-[#C89B54]/15 dark:bg-[#3B82F6]/18 text-[#9A6B26] dark:text-[#60A5FA]'
                              : 'sepia:border-[#DFD2B6] dark:border-[#303030] text-neutral-500'
                          }`}
                        >
                          {mins} phút
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <label className="pt-2 border-t border-neutral-100 dark:border-[#242424] flex items-center justify-between gap-3">
                  <span className="text-neutral-600 dark:text-[#A6ADB9]">Chế độ thực thi</span>
                  <select
                    value={draft.executionMode}
                    onChange={(e) =>
                      setDraft({ ...draft, executionMode: e.target.value as 'client' | 'worker' })
                    }
                    className="min-h-[36px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-3"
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
                          ? 'sepia:border-[#C89B54] dark:border-[#3B82F6] sepia:bg-[#C89B54]/12 dark:bg-[#3B82F6]/16 text-[#9A6B26] dark:text-[#60A5FA]'
                          : 'sepia:border-[#DFD2B6] dark:border-[#2E2E2E] sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#1A1A1A] text-neutral-600 dark:text-[#A6ADB9]'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="text-left">{mode.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="rounded-2xl border sepia:border-[#DFD2B6] dark:border-[#2E2E2E] sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#1A1A1A] p-4 space-y-3 text-xs">
                <div className="font-medium text-neutral-900 dark:text-[#F5F5F5]">
                  Cấu hình Supabase (URL &amp; Khóa Anon)
                </div>
                <p className="text-[11px] text-neutral-500 dark:text-[#A1A1AA]">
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
                  className="w-full min-h-[40px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-3 font-mono text-[11px]"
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
                  className="w-full min-h-[40px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-3 font-mono text-[11px]"
                />

                <button
                  type="button"
                  disabled={!draft.supabase.url || !draft.supabase.anonKey}
                  onClick={() => onSyncLocalToCloud(draft.supabase.url, draft.supabase.anonKey)}
                  className="w-full min-h-[44px] rounded-xl sepia:bg-[#C89B54]/15 dark:bg-[#3B82F6]/18 text-[#9A6B26] dark:text-[#60A5FA] font-semibold flex items-center justify-center gap-2 sepia:hover:bg-[#C89B54]/25 dark:hover:bg-[#3B82F6]/30 disabled:opacity-40 cursor-pointer"
                >
                  <CloudUpload className="w-4 h-4" />
                  <span>Đồng bộ dữ liệu từ máy lên đám mây</span>
                </button>

                {syncProgress && (
                  <div className="rounded-xl sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] p-3 text-[11px] font-mono">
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
                  <div className="rounded-2xl border sepia:border-[#DFD2B6] dark:border-[#2E2E2E] sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#1A1A1A] p-4 space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-medium text-neutral-900 dark:text-[#F5F5F5]">
                        <HardDrive className="w-4 h-4 sepia:text-[#C89B54] dark:text-[#60A5FA]" />
                        <span>Đồng bộ Google Drive</span>
                      </div>
                      <div className="flex items-center p-0.5 rounded-xl sepia:bg-[#EAE0C8] oled:bg-[#212121] dark:bg-[#171717] border sepia:border-[#DFD2B6] dark:border-[#303030]">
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
                                ? 'sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#2E2E2E] text-neutral-950 dark:text-[#FFFFFF] shadow-xs'
                                : 'text-neutral-500 dark:text-[#A1A1AA]'
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {driveMode === 'oauth' ? (
                      <>
                        <p className="text-[11px] text-neutral-500 dark:text-[#A1A1AA] leading-relaxed">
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
                          className="w-full min-h-[40px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-3 font-mono text-[11px]"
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
                          className="w-full min-h-[40px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-3 font-mono text-[11px]"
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
                                className="min-h-[40px] px-3 rounded-xl border sepia:border-[#DFD2B6] dark:border-[#333333] text-neutral-600 dark:text-[#A6ADB9] hover:text-red-500 flex items-center gap-1.5 text-xs font-medium cursor-pointer"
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
                              className="w-full min-h-[42px] px-4 rounded-xl sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#3B82F6] dark:text-white font-semibold flex items-center justify-center gap-2 sepia:hover:bg-[#d5a962] dark:hover:bg-[#2563EB] disabled:opacity-40 cursor-pointer"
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

                        <details className="rounded-xl border sepia:border-[#DFD2B6] dark:border-[#2F2F2F] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-3 py-2 text-[11px] text-neutral-600 dark:text-[#A1A1AA]">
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
                                  <code className="flex-1 truncate rounded-lg sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#1A1A1A] border sepia:border-[#DFD2B6] dark:border-[#303030] px-2 py-1 font-mono text-[10px]">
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
                                    className="min-h-[28px] px-2 rounded-lg border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#1A1A1A] text-[10px] font-medium flex items-center gap-1 cursor-pointer shrink-0"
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
                        <p className="text-[11px] text-neutral-500 dark:text-[#A1A1AA] leading-relaxed">
                          Dán URL Web App (<span className="font-mono">/exec</span>) và{' '}
                          <span className="font-mono">BRIDGE_SECRET</span> triển khai từ{' '}
                          <code className="font-mono break-all px-1 py-0.5 rounded sepia:bg-[#EAE0C8]/70 dark:bg-[#2A2A2A] oled:bg-[#212121]">
                            scripts/google_apps_script_bridge.gs
                          </code>
                          . Gọi qua proxy{' '}
                          <code className="font-mono break-all px-1 py-0.5 rounded sepia:bg-[#EAE0C8]/70 dark:bg-[#2A2A2A] oled:bg-[#212121]">
                            /api/drive-sync
                          </code>
                          .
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
                          className="w-full min-h-[40px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-3 font-mono text-[11px]"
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
                            className="w-full min-h-[40px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] pl-3 pr-10 font-mono text-[11px]"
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
                          className="w-full min-h-[40px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-3 font-mono text-[11px]"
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
                        className="flex-1 min-h-[40px] px-3 rounded-xl border sepia:border-[#C89B54]/40 dark:border-[#3B82F6]/40 sepia:bg-[#C89B54]/10 dark:bg-[#3B82F6]/15 text-[#8C5E1A] dark:text-[#60A5FA] font-semibold flex items-center justify-center gap-1.5 sepia:hover:bg-[#C89B54]/20 dark:hover:bg-[#3B82F6]/24 disabled:opacity-40 whitespace-nowrap cursor-pointer"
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
                          className="flex-1 min-h-[40px] px-3 rounded-xl sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#3B82F6] dark:text-white font-semibold flex items-center justify-center gap-1.5 sepia:hover:bg-[#d5a962] dark:hover:bg-[#2563EB] disabled:opacity-40 whitespace-nowrap cursor-pointer"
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
                          className="flex-1 min-h-[40px] px-3 rounded-xl border sepia:border-[#DFD2B6] dark:border-[#333333] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] text-neutral-800 dark:text-[#E5E0D5] font-medium flex items-center justify-center gap-1.5 sepia:hover:border-[#C89B54] dark:hover:border-[#4A4A4A] disabled:opacity-40 whitespace-nowrap cursor-pointer"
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

              <div className="flex items-center justify-between rounded-2xl border sepia:border-[#DFD2B6] dark:border-[#2E2E2E] sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#1A1A1A] p-4">
                <div className="text-xs">
                  <div className="font-medium text-neutral-900 dark:text-[#F5F5F5]">
                    Cài đặt ứng dụng PWA
                  </div>
                  <div className="text-neutral-500 dark:text-[#A1A1AA]">
                    Chạy toàn màn hình trên điện thoại & hỗ trợ offline IndexedDB.
                  </div>
                </div>
                <PWAInstallButton />
              </div>
            </div>
          )}

        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t sepia:border-[#E2D6BC] dark:border-[#242424] oled:border-[#262626] flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-4 rounded-full text-xs font-medium text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            Đóng
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 min-h-[42px] px-5 rounded-full sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-white dark:text-black dark:hover:bg-neutral-200 text-xs font-semibold nf-tap cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Lưu Cài đặt</span>
          </button>
        </div>
      </div>
    </div>
  );
};
