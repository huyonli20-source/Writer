import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  CloudDownload,
  CloudUpload,
  Copy,
  Cpu,
  Database,
  Download,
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
  DRIVE_OAUTH_EXPIRED_EVENT,
  fetchDriveSyncHealth,
  getEffectiveOAuthClientId,
  getGoogleDriveAuthState,
  isDriveBridgeConfigured,
  pingDriveBridge,
  resolveDriveSyncMode,
  signInGoogleDrive,
  signOutGoogleDrive,
  type GoogleDriveAuthState,
} from '../../engines/driveSyncClient';
import { analyzeMatrixCacheContinuity } from '../../engines/pipelineEngine';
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
import {
  ANTHROPIC_PRESET_MODELS,
  DEFAULT_ANTHROPIC_MODEL,
  DEFAULT_OPENAI_MODEL,
  OPENAI_PRESET_MODELS,
  sanitizeCustomModelId,
} from '../../utils/aiProxyShared';
import { PWAInstallButton } from '../PWAInstallButton';
import { AiCostCacheCard } from '../ui/AiCostCacheCard';
import { CollapsibleSection } from '../ui/MobilePrimitives';
import type { PipelineRunRecord } from '../../types/pipeline';
import type { ExtraAiTelemetryEntry } from '../../utils/aiTelemetryStats';

function formatBytesMb(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  if (!Number.isFinite(mb) || mb < 0) return '0,0 MB';
  return `${mb.toLocaleString('vi-VN', { minimumFractionDigits: mb < 10 ? 1 : 0, maximumFractionDigits: mb < 10 ? 1 : 0 })} MB`;
}

interface SettingsModalProps {
  open: boolean;
  settings: StudioSettings;
  ruleDocs: RuleDocRecord[];
  syncProgress: SyncProgress | null;
  pipelineRuns?: PipelineRunRecord[];
  extraTelemetryLogs?: ExtraAiTelemetryEntry[];
  projectId?: string;
  currentChapterNum?: number;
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
  onCloudAuthChange?: () => Promise<void> | void;
  onExportLocalJson?: () => Promise<void>;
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

const PROVIDER_META: Array<{
  id: AIProvider;
  label: string;
  sublabel: string;
  defaultModel: string;
  defaultThinking: ThinkingLevel;
}> = [
  {
    id: 'deepseek',
    label: 'DeepSeek',
    sublabel: 'V4.1 Flash / Pro',
    defaultModel: 'deepseek-flash',
    defaultThinking: 'off',
  },
  {
    id: 'gemini',
    label: 'Gemini',
    sublabel: 'Helium / 3.5 Lite',
    defaultModel: 'gemini-helium',
    defaultThinking: 'medium',
  },
  {
    id: 'openai',
    label: 'ChatGPT',
    sublabel: 'OpenAI · GPT-5.4',
    defaultModel: DEFAULT_OPENAI_MODEL,
    defaultThinking: 'medium',
  },
  {
    id: 'anthropic',
    label: 'Claude',
    sublabel: 'Anthropic · Sonnet 4.6',
    defaultModel: DEFAULT_ANTHROPIC_MODEL,
    defaultThinking: 'medium',
  },
];

function getProviderLabel(provider: AIProvider): string {
  return PROVIDER_META.find((p) => p.id === provider)?.label ?? provider;
}

function getDefaultModelForProvider(provider: AIProvider, draft: StudioSettings): string {
  if (provider === 'deepseek') return normalizeDeepSeekModel(draft.deepseekModel);
  if (provider === 'openai') return draft.openaiModel || DEFAULT_OPENAI_MODEL;
  if (provider === 'anthropic') return draft.anthropicModel || DEFAULT_ANTHROPIC_MODEL;
  return draft.geminiModel || GEMINI_MODELS[0];
}

function getDefaultThinkingForProvider(provider: AIProvider): ThinkingLevel {
  return provider === 'deepseek' ? 'off' : 'medium';
}

function normalizeDeepSeekModel(raw?: string): 'deepseek-flash' | 'deepseek-v4-pro' {
  return raw === 'deepseek-v4-pro' ? 'deepseek-v4-pro' : 'deepseek-flash';
}

function normalizeDeepSeekThinking(raw?: ThinkingLevel): 'off' | 'low' | 'high' | 'max' {
  if (raw === 'off') return 'off';
  if (raw === 'minimal' || raw === 'low') return 'low';
  if (raw === 'max') return 'max';
  return 'high';
}

function getEnabledProviders(settings: StudioSettings): AIProvider[] {
  const valid = new Set<AIProvider>(['deepseek', 'gemini', 'openai', 'anthropic']);
  if (Array.isArray(settings.enabledProviders)) {
    const filtered = Array.from(new Set(settings.enabledProviders.filter((p) => valid.has(p))));
    if (filtered.length > 0) return filtered;
  }
  return ['deepseek', 'gemini'];
}

function isProviderHealthy(health: ProxyHealthStatus, id: AIProvider): boolean {
  if (id === 'deepseek') return Boolean(health.deepseek);
  if (id === 'gemini') return Boolean(health.gemini);
  if (id === 'openai') return Boolean(health.openai);
  return Boolean(health.anthropic);
}

const CUSTOM_OPTION_VALUE = '__custom__';

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  settings,
  ruleDocs,
  syncProgress,
  pipelineRuns = [],
  extraTelemetryLogs = [],
  projectId,
  currentChapterNum,
  pinRequired = false,
  onLockApp,
  onClose,
  onOpenRuleLibrary,
  onSaveSettings,
  onOpenDriveBatchDrawer,
  onPushBackupToDrive,
  onSyncLocalToCloud,
  onCloudAuthChange,
  onExportLocalJson,
}) => {
  const [tab, setTab] = useState<'models' | 'storage'>('models');
  const [draft, setDraft] = useState<StudioSettings>(settings);
  const [health, setHealth] = useState<ProxyHealthStatus>({
    gemini: false,
    deepseek: false,
    openai: false,
    anthropic: false,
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
  const [driveServerReady, setDriveServerReady] = useState(false);
  const [copiedOrigin, setCopiedOrigin] = useState(false);

  useEffect(() => {
    const onDriveExpired = () => {
      setDriveAuth(getGoogleDriveAuthState());
      setDriveTestState({
        busy: false,
        ok: false,
        message: 'Phiên Google Drive đã hết hạn. Vui lòng đăng nhập lại.',
      });
    };
    window.addEventListener(DRIVE_OAUTH_EXPIRED_EVENT, onDriveExpired);
    return () => window.removeEventListener(DRIVE_OAUTH_EXPIRED_EVENT, onDriveExpired);
  }, []);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void fetchDriveSyncHealth().then((status) => {
      if (!active) return;
      setDriveServerReady(Boolean(status.ok && status.configured && status.hasServerSecret));
    });
    return () => {
      active = false;
    };
  }, [open]);

  // Supabase Auth state (RLS unlock)
  const [sbAuthUser, setSbAuthUser] = useState<{ id: string; email?: string | null } | null>(null);
  const [sbAuthLoading, setSbAuthLoading] = useState(false);
  const [sbAuthBusy, setSbAuthBusy] = useState(false);
  const [sbEmail, setSbEmail] = useState('');
  const [sbPassword, setSbPassword] = useState('');
  const [sbShowPassword, setSbShowPassword] = useState(false);
  const [sbAuthMsg, setSbAuthMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  // Progressive disclosure states
  const [matrixOpen, setMatrixOpen] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [localOpen, setLocalOpen] = useState(settings.storageMode === 'local');
  const [supabaseOpen, setSupabaseOpen] = useState(settings.storageMode === 'cloud');
  const [driveOpen, setDriveOpen] = useState(false);
  const [storageEstimate, setStorageEstimate] = useState<{
    usage?: number;
    quota?: number;
    supported: boolean;
  }>({ supported: false });
  const [storagePersisted, setStoragePersisted] = useState<boolean | null>(null);
  const [persistBusy, setPersistBusy] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const [customModelMode, setCustomModelMode] = useState<Partial<Record<'openai' | 'anthropic', boolean>>>({});

  useEffect(() => {
    const url = draft.supabase.url.trim();
    const anonKey = draft.supabase.anonKey.trim();
    if (!open || !supabaseOpen || !url || !anonKey) {
      return;
    }
    let cancelled = false;
    setSbAuthLoading(true);
    void (async () => {
      try {
        const { SupabaseAdapter } = await import('../../storage/SupabaseAdapter');
        const adapter = new SupabaseAdapter({ url, anonKey });
        const user = await adapter.getCurrentUser();
        if (!cancelled) {
          setSbAuthUser(user ? { id: user.id, email: user.email } : null);
        }
      } catch {
        if (!cancelled) setSbAuthUser(null);
      } finally {
        if (!cancelled) setSbAuthLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, supabaseOpen, draft.supabase.url, draft.supabase.anonKey]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const handleSupabaseSignIn = async () => {
    const url = draft.supabase.url.trim();
    const anonKey = draft.supabase.anonKey.trim();
    const email = sbEmail.trim();
    if (!url || !anonKey) return;
    if (!email || !sbPassword) {
      setSbAuthMsg({ kind: 'error', text: 'Vui lòng nhập đầy đủ Email và Mật khẩu.' });
      return;
    }
    setSbAuthBusy(true);
    setSbAuthMsg(null);
    try {
      const { SupabaseAdapter } = await import('../../storage/SupabaseAdapter');
      const adapter = new SupabaseAdapter({ url, anonKey });
      const user = await adapter.signInWithPassword(email, sbPassword);
      setSbAuthUser({ id: user.id, email: user.email });
      setSbPassword('');
      setSbAuthMsg({ kind: 'ok', text: `Đã đăng nhập: ${user.email || email}.` });
      await onCloudAuthChange?.();
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Đăng nhập thất bại.';
      setSbAuthMsg({
        kind: 'error',
        text: /invalid login/i.test(raw)
          ? 'Email hoặc mật khẩu chưa đúng.'
          : /email not confirmed/i.test(raw)
            ? 'Tài khoản chưa xác nhận email. Vui lòng kiểm tra hộp thư trước khi đăng nhập.'
            : `Đăng nhập thất bại: ${raw}`,
      });
    } finally {
      setSbAuthBusy(false);
    }
  };

  const handleSupabaseSignUp = async () => {
    const url = draft.supabase.url.trim();
    const anonKey = draft.supabase.anonKey.trim();
    const email = sbEmail.trim();
    if (!url || !anonKey) return;
    if (!email || sbPassword.length < 6) {
      setSbAuthMsg({ kind: 'error', text: 'Nhập email hợp lệ và mật khẩu tối thiểu 6 ký tự.' });
      return;
    }
    setSbAuthBusy(true);
    setSbAuthMsg(null);
    try {
      const { SupabaseAdapter } = await import('../../storage/SupabaseAdapter');
      const adapter = new SupabaseAdapter({ url, anonKey });
      const user = await adapter.signUpWithPassword(email, sbPassword);
      const current = await adapter.getCurrentUser();
      if (current) {
        setSbAuthUser({ id: current.id, email: current.email });
        setSbPassword('');
        setSbAuthMsg({ kind: 'ok', text: `Đã đăng ký & đăng nhập: ${current.email || email}.` });
        await onCloudAuthChange?.();
      } else if (user) {
        setSbAuthMsg({
          kind: 'ok',
          text: 'Đã gửi email xác nhận. Vui lòng mở hộp thư xác nhận rồi quay lại đăng nhập.',
        });
      } else {
        setSbAuthMsg({
          kind: 'ok',
          text: 'Đăng ký hoàn tất. Nếu Supabase bật xác nhận email, hãy kiểm tra hộp thư.',
        });
      }
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Đăng ký thất bại.';
      setSbAuthMsg({ kind: 'error', text: `Đăng ký thất bại: ${raw}` });
    } finally {
      setSbAuthBusy(false);
    }
  };

  const handleSupabaseSignOut = async () => {
    const url = draft.supabase.url.trim();
    const anonKey = draft.supabase.anonKey.trim();
    if (!url || !anonKey) return;
    setSbAuthBusy(true);
    setSbAuthMsg(null);
    try {
      const { SupabaseAdapter } = await import('../../storage/SupabaseAdapter');
      const adapter = new SupabaseAdapter({ url, anonKey });
      await adapter.signOut();
      setSbAuthUser(null);
      setSbAuthMsg({ kind: 'ok', text: 'Đã đăng xuất khỏi Supabase.' });
      await onCloudAuthChange?.();
    } catch (err) {
      setSbAuthMsg({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Không thể đăng xuất.',
      });
    } finally {
      setSbAuthBusy(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    setDraft(settings);
    setDriveAuth(getGoogleDriveAuthState());
    setMatrixOpen(false);
    setAdvancedOpen(false);
    setLocalOpen(settings.storageMode === 'local');
    setSupabaseOpen(settings.storageMode === 'cloud');
    setDriveOpen(false);
    setCustomModelMode({
      openai:
        Boolean(settings.openaiModel) &&
        !OPENAI_PRESET_MODELS.includes(settings.openaiModel as (typeof OPENAI_PRESET_MODELS)[number]),
      anthropic:
        Boolean(settings.anthropicModel) &&
        !ANTHROPIC_PRESET_MODELS.includes(
          settings.anthropicModel as (typeof ANTHROPIC_PRESET_MODELS)[number],
        ),
    });
    fetchProxyHealth().then(setHealth);
  }, [open, settings]);

  useEffect(() => {
    if (!open || tab !== 'storage') return;
    let active = true;
    const loadStorageInfo = async () => {
      if (typeof navigator === 'undefined' || !navigator.storage) {
        if (active) {
          setStorageEstimate({ supported: false });
          setStoragePersisted(null);
        }
        return;
      }
      try {
        if (navigator.storage.estimate) {
          const est = await navigator.storage.estimate();
          if (active) {
            setStorageEstimate({
              usage: est.usage,
              quota: est.quota,
              supported: typeof est.usage === 'number',
            });
          }
        } else if (active) {
          setStorageEstimate({ supported: false });
        }
      } catch {
        if (active) setStorageEstimate({ supported: false });
      }
      try {
        if (navigator.storage.persisted) {
          const p = await navigator.storage.persisted();
          if (active) setStoragePersisted(p);
        } else if (active) {
          setStoragePersisted(null);
        }
      } catch {
        if (active) setStoragePersisted(null);
      }
    };
    void loadStorageInfo();
    return () => {
      active = false;
    };
  }, [open, tab]);

  if (!open) return null;

  const enabledProviders = getEnabledProviders(draft);
  const isSingleProvider = enabledProviders.length === 1;
  const isDeepSeekEnabled = enabledProviders.includes('deepseek');
  const isGeminiEnabled = enabledProviders.includes('gemini');
  const cacheContinuity = analyzeMatrixCacheContinuity(draft);

  const handleToggleProvider = async (providerId: AIProvider) => {
    const currentlyOn = enabledProviders.includes(providerId);
    let nextSettings: StudioSettings;
    if (currentlyOn) {
      if (enabledProviders.length <= 1) return;
      const nextEnabled = enabledProviders.filter((p) => p !== providerId);
      const fallbackProvider = nextEnabled[0];
      const fallbackModel = getDefaultModelForProvider(fallbackProvider, draft);
      const fallbackThinking = getDefaultThinkingForProvider(fallbackProvider);

      const nextMatrix: StudioSettings['stepModelMatrix'] = { ...draft.stepModelMatrix };
      for (const [stepKey, slot] of Object.entries(nextMatrix)) {
        if (slot?.provider === providerId) {
          nextMatrix[stepKey] = {
            provider: fallbackProvider,
            model: fallbackModel,
            thinking: fallbackThinking,
          };
        }
      }

      nextSettings = {
        ...draft,
        enabledProviders: nextEnabled,
        aiProvider: draft.aiProvider === providerId ? fallbackProvider : draft.aiProvider,
        thinkingLevel:
          draft.aiProvider === providerId ? fallbackThinking : draft.thinkingLevel,
        stepModelMatrix: nextMatrix,
      };
    } else {
      nextSettings = {
        ...draft,
        enabledProviders: [...enabledProviders, providerId],
      };
    }

    setDraft(nextSettings);
    await onSaveSettings(nextSettings);
    setSavedNotice(
      currentlyOn
        ? `Đã tắt ${getProviderLabel(providerId)}.`
        : `Đã bật ${getProviderLabel(providerId)}.`,
    );
    setTimeout(() => setSavedNotice(null), 1800);
  };

  const handleSave = async () => {
    const normalized: StudioSettings = {
      ...draft,
      enabledProviders,
      openaiModel: sanitizeCustomModelId(draft.openaiModel, DEFAULT_OPENAI_MODEL),
      anthropicModel: sanitizeCustomModelId(draft.anthropicModel, DEFAULT_ANTHROPIC_MODEL),
    };
    await onSaveSettings(normalized);
    setSavedNotice('Đã lưu cấu hình Studio.');
    setTimeout(() => setSavedNotice(null), 1800);
  };

  const readyProviderCount = enabledProviders.filter((p) => isProviderHealthy(health, p)).length;
  const matrixSummary = cacheContinuity.unified
    ? `${getProviderLabel(draft.routingMode === 'per_stage' ? (draft.stepModelMatrix.step1_outline?.provider ?? draft.aiProvider) : draft.aiProvider)} · Đồng bộ Cache ✓`
    : `Trộn ${cacheContinuity.distinctSlots.length} model · Đứt cache`;

  const advancedSummary = `Trạm dừng 1: ${draft.checkpoint1PauseEnabled ? 'Bật' : 'Tắt'} · Proxy: ${
    readyProviderCount > 0 ? `${readyProviderCount} sẵn sàng` : 'Kiểm tra env'
  }`;

  const supabaseConfigured = Boolean(draft.supabase.url.trim() && draft.supabase.anonKey.trim());
  const supabaseSummary =
    draft.storageMode === 'cloud'
      ? supabaseConfigured
        ? 'Đang bật · Đã cấu hình URL & Khóa'
        : 'Đang chọn đám mây · Cần nhập URL & Khóa'
      : supabaseConfigured
        ? 'Đang tắt · Đã lưu sẵn cấu hình'
        : 'Đang tắt · Dữ liệu lưu trên máy';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 pt-[max(0.75rem,env(safe-area-inset-top))] sm:p-4"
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
        <div className="flex-1 overflow-y-auto px-4 py-3 sm:p-5 space-y-3.5">
          {savedNotice && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-700 dark:text-emerald-300">
              {savedNotice}
            </div>
          )}

          {/* TAB 1: MODELS & ROUTING */}
          {tab === 'models' && (
            <div className="space-y-3.5">
              {/* Block 1: Quick 3-Theme Switcher */}
              <div className="rounded-2xl border sepia:border-[#DDD0B3] dark:border-[#2E2E2E] sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#1A1A1A] p-3.5 space-y-2.5 text-xs">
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
                        className={`min-h-[40px] px-3 rounded-full text-xs font-semibold nf-tap whitespace-nowrap cursor-pointer transition-colors ${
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

              {/* Block 2: 4 AI Provider Visibility Toggles */}
              <div className="rounded-2xl border sepia:border-[#DFD2B6] dark:border-[#2E2E2E] sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#1A1A1A] p-3.5 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#231B12] dark:text-[#F5F5F5]">
                    Nhà cung cấp AI đang bật
                  </span>
                  <span className="text-[11px] text-[#6F5F4B] dark:text-[#A1A1AA]">
                    {enabledProviders.length}/4 hãng
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {PROVIDER_META.map((prov) => {
                    const isOn = enabledProviders.includes(prov.id);
                    const isLastOn = isOn && enabledProviders.length <= 1;
                    const ready = isProviderHealthy(health, prov.id);
                    return (
                      <button
                        key={prov.id}
                        type="button"
                        role="switch"
                        aria-checked={isOn}
                        disabled={isLastOn}
                        onClick={() => handleToggleProvider(prov.id)}
                        title={
                          isLastOn
                            ? 'Phải giữ ít nhất 1 nhà cung cấp AI đang bật'
                            : `Bật hoặc ẩn ${prov.label}`
                        }
                        className={`min-h-[54px] px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 nf-tap transition-colors ${
                          isOn
                            ? 'sepia:border-[#C89B54]/60 sepia:bg-[#C89B54]/12 dark:border-[#3B82F6]/60 dark:bg-[#3B82F6]/14 oled:border-[#3B82F6]/60 oled:bg-[#3B82F6]/14'
                            : 'sepia:border-[#DFD2B6] sepia:bg-[#F4ECD8]/60 dark:border-[#2A2A2A] dark:bg-[#161616] oled:border-[#242424] oled:bg-black opacity-75'
                        } ${isLastOn ? 'cursor-not-allowed' : 'cursor-pointer'}`}
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-[#231B12] dark:text-[#F5F5F5] truncate">
                            {prov.label}
                          </div>
                          <div
                            className={`text-[10px] truncate mt-0.5 ${
                              ready
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-[#6F5F4B] dark:text-[#8E8E93]'
                            }`}
                          >
                            {ready ? 'Sẵn sàng' : 'Chưa có key'}
                          </div>
                        </div>
                        <span
                          className={`w-9 h-5 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                            isOn
                              ? 'sepia:bg-[#C89B54] dark:bg-[#3B82F6] justify-end'
                              : 'bg-black/20 dark:bg-white/15 justify-start'
                          }`}
                        >
                          <span className="w-4 h-4 rounded-full bg-white shadow-xs" />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Block 3: Model Configuration & Routing */}
              <div className="rounded-2xl border sepia:border-[#DFD2B6] dark:border-[#2E2E2E] sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#1A1A1A] p-3.5 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[#231B12] dark:text-[#F5F5F5]">
                    Chế độ chọn mô hình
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

                {/* 1-Tap DeepSeek V4 Optimal Preset — ONLY shown when DeepSeek is enabled */}
                {isDeepSeekEnabled && (
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/8 p-3 flex flex-wrap items-center justify-between gap-2.5">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5 font-semibold text-emerald-800 dark:text-emerald-300">
                        <Sparkles className="w-3.5 h-3.5 shrink-0" />
                        <span>Preset: Tối ưu DeepSeek V4</span>
                      </div>
                      <p className="text-[11px] text-neutral-600 dark:text-[#A6ADB9]">
                        <span className="font-mono">deepseek-flash</span>: Cao B1/B4 · Nhẹ B2/B5/B7 · Tắt B3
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
                      className="min-h-[38px] px-3 rounded-xl bg-emerald-600 text-white text-[11px] font-semibold hover:bg-emerald-500 transition-colors cursor-pointer shrink-0"
                    >
                      Áp dụng 1 chạm
                    </button>
                  </div>
                )}

                {/* Global Default Controls */}
                <div
                  className={`grid grid-cols-1 gap-2.5 pt-0.5 ${
                    isSingleProvider ? 'sm:grid-cols-2' : 'sm:grid-cols-3'
                  }`}
                >
                  {!isSingleProvider && (
                    <label className="space-y-1">
                      <span className="text-[#6F5F4B] dark:text-[#A1A1AA]">Nhà cung cấp</span>
                      <select
                        value={draft.aiProvider}
                        onChange={(e) => {
                          const nextProv = e.target.value as AIProvider;
                          setDraft({
                            ...draft,
                            aiProvider: nextProv,
                            deepseekModel: normalizeDeepSeekModel(draft.deepseekModel),
                            thinkingLevel: getDefaultThinkingForProvider(nextProv),
                          });
                        }}
                        className="w-full min-h-[40px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-2.5"
                      >
                        {PROVIDER_META.filter((p) => enabledProviders.includes(p.id)).map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  <label className="space-y-1">
                    <span className="text-[#6F5F4B] dark:text-[#A1A1AA]">
                      Model{isSingleProvider ? ` (${getProviderLabel(draft.aiProvider)})` : ''}
                    </span>
                    {draft.aiProvider === 'gemini' ? (
                      <select
                        value={draft.geminiModel}
                        onChange={(e) => setDraft({ ...draft, geminiModel: e.target.value })}
                        className="w-full min-h-[40px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-2.5 font-mono text-[11px]"
                      >
                        {GEMINI_MODELS.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    ) : draft.aiProvider === 'deepseek' ? (
                      <select
                        value={normalizeDeepSeekModel(draft.deepseekModel)}
                        onChange={(e) =>
                          setDraft({ ...draft, deepseekModel: e.target.value })
                        }
                        className="w-full min-h-[40px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-2.5 text-[11px]"
                      >
                        {DEEPSEEK_MODELS.map((m) => (
                          <option key={m.value} value={m.value}>
                            {m.label}
                          </option>
                        ))}
                      </select>
                    ) : draft.aiProvider === 'openai' ? (
                      <div className="space-y-1.5">
                        <select
                          value={
                            customModelMode.openai
                              ? CUSTOM_OPTION_VALUE
                              : OPENAI_PRESET_MODELS.includes(
                                    (draft.openaiModel || DEFAULT_OPENAI_MODEL) as (typeof OPENAI_PRESET_MODELS)[number],
                                  )
                                ? draft.openaiModel || DEFAULT_OPENAI_MODEL
                                : CUSTOM_OPTION_VALUE
                          }
                          onChange={(e) => {
                            if (e.target.value === CUSTOM_OPTION_VALUE) {
                              setCustomModelMode((prev) => ({ ...prev, openai: true }));
                              return;
                            }
                            setCustomModelMode((prev) => ({ ...prev, openai: false }));
                            setDraft({ ...draft, openaiModel: e.target.value });
                          }}
                          className="w-full min-h-[40px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-2.5 font-mono text-[11px]"
                        >
                          {OPENAI_PRESET_MODELS.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                          <option value={CUSTOM_OPTION_VALUE}>Tùy chỉnh...</option>
                        </select>
                        {customModelMode.openai && (
                          <input
                            value={draft.openaiModel ?? ''}
                            onChange={(e) => setDraft({ ...draft, openaiModel: e.target.value })}
                            placeholder="Nhập model ID OpenAI (VD: gpt-5.4)"
                            className="w-full min-h-[38px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-2.5 font-mono text-[11px]"
                          />
                        )}
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <select
                          value={
                            customModelMode.anthropic
                              ? CUSTOM_OPTION_VALUE
                              : ANTHROPIC_PRESET_MODELS.includes(
                                    (draft.anthropicModel || DEFAULT_ANTHROPIC_MODEL) as (typeof ANTHROPIC_PRESET_MODELS)[number],
                                  )
                                ? draft.anthropicModel || DEFAULT_ANTHROPIC_MODEL
                                : CUSTOM_OPTION_VALUE
                          }
                          onChange={(e) => {
                            if (e.target.value === CUSTOM_OPTION_VALUE) {
                              setCustomModelMode((prev) => ({ ...prev, anthropic: true }));
                              return;
                            }
                            setCustomModelMode((prev) => ({ ...prev, anthropic: false }));
                            setDraft({ ...draft, anthropicModel: e.target.value });
                          }}
                          className="w-full min-h-[40px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-2.5 font-mono text-[11px]"
                        >
                          {ANTHROPIC_PRESET_MODELS.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                          <option value={CUSTOM_OPTION_VALUE}>Tùy chỉnh...</option>
                        </select>
                        {customModelMode.anthropic && (
                          <input
                            value={draft.anthropicModel ?? ''}
                            onChange={(e) => setDraft({ ...draft, anthropicModel: e.target.value })}
                            placeholder="Nhập model ID Claude (VD: claude-sonnet-4-6)"
                            className="w-full min-h-[38px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-2.5 font-mono text-[11px]"
                          />
                        )}
                      </div>
                    )}
                  </label>

                  <label className="space-y-1">
                    <span className="text-[#6F5F4B] dark:text-[#A1A1AA]">Mức tư duy</span>
                    {draft.aiProvider === 'deepseek' ? (
                      <select
                        value={normalizeDeepSeekThinking(draft.thinkingLevel)}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            thinkingLevel: e.target.value as ThinkingLevel,
                          })
                        }
                        className="w-full min-h-[40px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-2.5 text-[11px]"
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
                        className="w-full min-h-[40px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-2.5"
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
              </div>

              {/* Thẻ Chi phí & Hiệu suất Cache AI (theo Chương & Tháng) */}
              {projectId && currentChapterNum !== undefined && (
                <AiCostCacheCard
                  settings={draft}
                  pipelineRuns={pipelineRuns}
                  extraLogs={extraTelemetryLogs}
                  projectId={projectId}
                  currentChapterNum={currentChapterNum}
                />
              )}

              {/* Per-Stage Matrix inside CollapsibleSection (default closed) */}
              {draft.routingMode === 'per_stage' && (
                <CollapsibleSection
                  title="Ma trận mô hình theo từng bước (B1–B7)"
                  subtitle={matrixSummary}
                  open={matrixOpen}
                  onToggle={setMatrixOpen}
                  badge={
                    !cacheContinuity.unified ? (
                      <AlertTriangle className="w-4 h-4 text-amber-500" />
                    ) : undefined
                  }
                >
                  <div className="space-y-2 text-xs pt-1">
                    {!cacheContinuity.unified && cacheContinuity.warning && (
                      <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 flex items-start gap-2 text-[11px] leading-snug text-amber-800 dark:text-amber-300">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>{cacheContinuity.warning}</span>
                      </div>
                    )}

                    {PIPELINE_STEPS_META.filter((s) => !s.isPureCode).map((step) => {
                      const slot = draft.stepModelMatrix[step.key] ?? {
                        provider: draft.aiProvider,
                        model: getDefaultModelForProvider(draft.aiProvider, draft),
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
                            {!isSingleProvider && (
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
                                        model: getDefaultModelForProvider(nextProv, draft),
                                        thinking: getDefaultThinkingForProvider(nextProv),
                                      },
                                    },
                                  });
                                }}
                                className="min-h-[34px] shrink-0 rounded-lg border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#1A1A1A] px-2.5 text-xs font-medium"
                              >
                                {PROVIDER_META.filter((p) => enabledProviders.includes(p.id)).map(
                                  (p) => (
                                    <option key={p.id} value={p.id}>
                                      {p.label}
                                    </option>
                                  ),
                                )}
                              </select>
                            )}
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
                            ) : slot.provider === 'openai' ? (
                              <select
                                value={slot.model || DEFAULT_OPENAI_MODEL}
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
                                {Array.from(
                                  new Set([...OPENAI_PRESET_MODELS, ...(draft.openaiModel ? [draft.openaiModel] : [])]),
                                ).map((m) => (
                                  <option key={m} value={m}>
                                    {m}
                                  </option>
                                ))}
                              </select>
                            ) : slot.provider === 'anthropic' ? (
                              <select
                                value={slot.model || DEFAULT_ANTHROPIC_MODEL}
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
                                {Array.from(
                                  new Set([
                                    ...ANTHROPIC_PRESET_MODELS,
                                    ...(draft.anthropicModel ? [draft.anthropicModel] : []),
                                  ]),
                                ).map((m) => (
                                  <option key={m} value={m}>
                                    {m}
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
                </CollapsibleSection>
              )}

              {/* Block 4: Advanced & Security inside CollapsibleSection (default closed) */}
              <CollapsibleSection
                title="Tùy chọn nâng cao & Bảo mật"
                subtitle={advancedSummary}
                icon={<ShieldCheck className="w-4 h-4" />}
                open={advancedOpen}
                onToggle={setAdvancedOpen}
              >
                <div className="space-y-3 text-xs pt-1">
                  {/* Server-Side Proxy Status */}
                  <div className="rounded-xl border sepia:border-[#DFD2B6] dark:border-[#2A2A2A] sepia:bg-[#F4ECD8]/60 dark:bg-[#171717] oled:bg-black p-3 space-y-2">
                    <p className="text-[11px] text-[#6F5F4B] dark:text-[#A1A1AA]">
                      API key được bảo vệ ở biến môi trường máy chủ (Secrets), không lưu trên trình duyệt.
                    </p>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px]">
                      {PROVIDER_META.filter((p) => enabledProviders.includes(p.id)).map((p) => {
                        const ready = isProviderHealthy(health, p.id);
                        return (
                          <span
                            key={p.id}
                            className={
                              ready
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-neutral-400'
                            }
                          >
                            {p.label}: {ready ? 'Ready' : 'Chưa có key'}
                          </span>
                        );
                      })}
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
                        className="mt-1 inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-xl border sepia:border-[#C89B54]/40 dark:border-[#3B82F6]/40 sepia:bg-[#C89B54]/10 dark:bg-[#3B82F6]/15 text-[#8C5E1A] dark:text-[#60A5FA] font-medium cursor-pointer"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        <span>Khóa ngay</span>
                      </button>
                    )}
                  </div>

                  {/* Checkpoint 1 */}
                  <div className="flex items-center justify-between gap-3 pt-1">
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
                      className="w-5 h-5 sepia:accent-[#C89B54] dark:accent-[#3B82F6] cursor-pointer shrink-0"
                    />
                  </div>

                  {/* Explicit Gemini Cache — ONLY shown when Gemini is enabled */}
                  {isGeminiEnabled && (
                    <>
                      <div className="pt-2 border-t sepia:border-[#EAE0C8] dark:border-[#242424] flex items-center justify-between gap-3">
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
                          className="w-5 h-5 sepia:accent-[#C89B54] dark:accent-[#3B82F6] cursor-pointer shrink-0"
                        />
                      </div>

                      {draft.explicitGeminiCacheEnabled && (
                        <div className="flex items-center justify-between">
                          <span className="text-neutral-500 dark:text-[#A1A1AA]">
                            Thời hạn giữ đệm
                          </span>
                          <div className="flex items-center gap-1.5">
                            {[30, 45, 60].map((mins) => (
                              <button
                                key={mins}
                                type="button"
                                onClick={() => setDraft({ ...draft, explicitCacheTtlMinutes: mins })}
                                className={`min-h-[34px] px-2.5 rounded-lg font-mono text-[11px] border cursor-pointer ${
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
                    </>
                  )}

                  {/* Execution Mode */}
                  <label className="pt-2 border-t sepia:border-[#EAE0C8] dark:border-[#242424] flex flex-wrap items-center justify-between gap-2">
                    <span className="text-neutral-600 dark:text-[#A6ADB9]">Chế độ thực thi</span>
                    <select
                      value={draft.executionMode}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          executionMode: e.target.value as 'client' | 'worker',
                        })
                      }
                      className="min-h-[44px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-3"
                    >
                      <option value="client">Chạy từng bước trên thiết bị</option>
                      <option value="worker">Chạy nền trên máy chủ</option>
                    </select>
                  </label>
                  {draft.executionMode === 'worker' && (
                    <label className="block pt-2 space-y-1.5">
                      <span className="block text-[11.5px] text-neutral-600 dark:text-[#A6ADB9] oled:text-[#A1A1AA]">
                        Khóa bảo mật Worker (X-Pipeline-Secret · tùy chọn)
                      </span>
                      <input
                        type="password"
                        value={draft.pipelineWebhookSecret ?? ''}
                        onChange={(e) =>
                          setDraft({ ...draft, pipelineWebhookSecret: e.target.value })
                        }
                        placeholder="Chỉ cần nếu máy chủ bật PIPELINE_WEBHOOK_SECRET"
                        autoComplete="off"
                        className="w-full min-h-[44px] rounded-xl border px-3 text-xs sepia:border-[#DFD2B6] sepia:bg-[#FFFCF4] sepia:text-[#2A2117] dark:border-[#303030] dark:bg-[#141414] dark:text-[#F3F3F3] oled:border-[#2F2F2F] oled:bg-black oled:text-[#F0EEE9] placeholder:text-[#8E7D67] dark:placeholder:text-[#6B7280] focus:outline-none focus:border-[#C89B54] dark:focus:border-[#3B82F6]"
                      />
                    </label>
                  )}
                </div>
              </CollapsibleSection>
            </div>
          )}

          {/* TAB 2: DUAL STORAGE & SUPABASE SYNC */}
          {tab === 'storage' && (
            <div className="space-y-3.5">
              {/* Storage Mode Switcher */}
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
                      onClick={() => {
                        setDraft({ ...draft, storageMode: mode.id });
                        if (mode.id === 'local') {
                          setLocalOpen(true);
                        } else {
                          setSupabaseOpen(true);
                        }
                      }}
                      className={`min-h-[52px] rounded-2xl border p-3 flex items-center gap-2 text-xs font-medium cursor-pointer ${
                        draft.storageMode === mode.id
                          ? 'sepia:border-[#C89B54] dark:border-[#3B82F6] sepia:bg-[#C89B54]/12 dark:bg-[#3B82F6]/16 sepia:text-[#8C5E1A] dark:text-[#60A5FA]'
                          : 'sepia:border-[#DFD2B6] dark:border-[#2E2E2E] sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#1A1A1A] text-neutral-600 dark:text-[#A6ADB9]'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="text-left">{mode.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Accordion 1: Bộ nhớ cục bộ (IndexedDB) */}
              <CollapsibleSection
                title="Bộ nhớ cục bộ (IndexedDB)"
                subtitle={
                  storageEstimate.supported && typeof storageEstimate.usage === 'number'
                    ? `Đã dùng ${formatBytesMb(storageEstimate.usage)}${storagePersisted ? ' · Lưu bền vững' : ''}`
                    : 'Chế độ ưu tiên ngoại tuyến'
                }
                icon={<Database className="w-4 h-4" />}
                open={localOpen}
                onToggle={setLocalOpen}
              >
                <div className="space-y-3 text-xs pt-1">
                  <div className="rounded-xl border sepia:border-[#DFD2B6] dark:border-[#2E2E2E] oled:border-[#262626] sepia:bg-[#F1E8D2] dark:bg-[#171717] oled:bg-[#0D0D0D] p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-[#6F5F4B] dark:text-[#A1A1AA]">
                        Dung lượng thực tế
                      </span>
                      <span className="font-mono tabular-nums text-[11px] font-semibold text-[#231B12] dark:text-[#F3F3F3] oled:text-[#F0EEE9]">
                        {storageEstimate.supported && typeof storageEstimate.usage === 'number'
                          ? `${formatBytesMb(storageEstimate.usage)}${
                              typeof storageEstimate.quota === 'number'
                                ? ` / ${formatBytesMb(storageEstimate.quota)}`
                                : ''
                            }`
                          : 'Không đo được trên trình duyệt này'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t sepia:border-[#E2D6BC]/80 dark:border-[#262626] oled:border-[#212121]">
                      <span className="text-[11px] text-[#6F5F4B] dark:text-[#A1A1AA]">
                        Persistent Storage
                      </span>
                      <div className="flex items-center gap-2">
                        {storagePersisted === true ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                            <ShieldCheck className="w-3 h-3 shrink-0" />
                            <span>Đã khóa bền vững</span>
                          </span>
                        ) : storagePersisted === false ? (
                          <>
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-medium sepia:bg-[#EAE0C8] sepia:text-[#6F5F4B] dark:bg-[#262626] dark:text-[#A1A1AA]">
                              Chưa khóa bền vững
                            </span>
                            <button
                              type="button"
                              disabled={persistBusy}
                              onClick={async () => {
                                if (typeof navigator === 'undefined' || !navigator.storage?.persist) return;
                                setPersistBusy(true);
                                try {
                                  const ok = await navigator.storage.persist();
                                  setStoragePersisted(ok);
                                } catch {
                                  // ignore denied/unsupported
                                } finally {
                                  setPersistBusy(false);
                                }
                              }}
                              className="min-h-[32px] px-2.5 rounded-lg border sepia:border-[#D5C5A3] dark:border-[#353535] sepia:bg-[#FAF5E8] dark:bg-[#212121] text-[10.5px] font-semibold sepia:text-[#8C5E1A] dark:text-[#60A5FA] nf-tap cursor-pointer disabled:opacity-45"
                            >
                              {persistBusy ? 'Đang hỏi...' : 'Yêu cầu lại'}
                            </button>
                          </>
                        ) : (
                          <span className="text-[10.5px] text-[#6F5F4B] dark:text-[#A1A1AA]">
                            Không hỗ trợ
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {onExportLocalJson && (
                    <button
                      type="button"
                      disabled={exportBusy}
                      onClick={async () => {
                        setExportBusy(true);
                        try {
                          await onExportLocalJson();
                        } finally {
                          setExportBusy(false);
                        }
                      }}
                      className="w-full min-h-[44px] px-4 rounded-xl sepia:bg-[#C89B54] sepia:text-[#141414] sepia:hover:bg-[#d5a962] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] dark:text-white text-xs font-semibold flex items-center justify-center gap-2 nf-tap cursor-pointer disabled:opacity-45"
                    >
                      {exportBusy ? (
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                      ) : (
                        <Download className="w-4 h-4 shrink-0" />
                      )}
                      <span>Xuất bản sao lưu JSON</span>
                    </button>
                  )}
                </div>
              </CollapsibleSection>

              {/* Accordion 2: Đồng bộ Google Drive — preserves OAuth & Apps Script */}
              {(() => {
                const driveMode = resolveDriveSyncMode(draft.driveBridge);
                const effectiveClientId = getEffectiveOAuthClientId(draft.driveBridge);
                const driveReady = isDriveBridgeConfigured(draft.driveBridge, driveServerReady);
                const currentOrigin =
                  typeof window !== 'undefined' ? window.location.origin : '';
                const driveSummary =
                  driveMode === 'oauth'
                    ? driveAuth.connected
                      ? `Đã kết nối: ${driveAuth.email || 'Google Drive'}`
                      : 'Chưa kết nối · Chạm để thiết lập'
                    : driveReady
                      ? 'Apps Script đã cấu hình'
                      : 'Chưa kết nối · Chạm để thiết lập';

                return (
                  <CollapsibleSection
                    title="Đồng bộ Google Drive"
                    subtitle={driveSummary}
                    icon={<HardDrive className="w-4 h-4" />}
                    open={driveOpen}
                    onToggle={setDriveOpen}
                  >
                    <div className="space-y-3 text-xs pt-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] text-[#6F5F4B] dark:text-[#A1A1AA]">
                          Phương thức kết nối
                        </span>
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
                              className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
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
                            trên điện thoại — không cần Google Apps Script.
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
                            className="w-full min-h-[42px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-3 font-mono text-[11px]"
                          />

                          <input
                            value={draft.driveBridge.folderId}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                driveBridge: { ...draft.driveBridge, folderId: e.target.value },
                              })
                            }
                            placeholder="Dán link hoặc ID thư mục Drive (tùy chọn)"
                            className="w-full min-h-[42px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-3 font-mono text-[11px]"
                          />

                          <div className="flex flex-wrap items-center gap-2">
                            {driveAuth.connected ? (
                              <>
                                <div className="flex-1 min-w-[180px] min-h-[42px] px-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 flex items-center gap-2 text-[11px] font-medium truncate">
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
                                  className="min-h-[42px] px-3 rounded-xl border sepia:border-[#DFD2B6] dark:border-[#333333] text-neutral-600 dark:text-[#A6ADB9] hover:text-red-500 flex items-center gap-1.5 text-xs font-medium cursor-pointer"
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
                                className="w-full min-h-[44px] px-4 rounded-xl sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#2563EB] dark:text-white font-semibold flex items-center justify-center gap-2 sepia:hover:bg-[#d5a962] dark:hover:bg-[#1D4ED8] disabled:opacity-40 cursor-pointer"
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
                                Vào <strong>Credentials</strong> →{' '}
                                <strong>Create OAuth client ID</strong> → chọn{' '}
                                <strong>Web application</strong>.
                              </li>
                              <li>
                                Ở mục <strong>Authorized JavaScript origins</strong>, thêm đúng địa chỉ:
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
                            className="w-full min-h-[42px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-3 font-mono text-[11px]"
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
                              className="w-full min-h-[42px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] pl-3 pr-10 font-mono text-[11px]"
                            />
                            <button
                              type="button"
                              onClick={() => setShowDriveSecret((v) => !v)}
                              aria-label={
                                showDriveSecret ? 'Ẩn BRIDGE_SECRET' : 'Hiện BRIDGE_SECRET'
                              }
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
                            placeholder="ID thư mục gốc trên Drive (tùy chọn)"
                            className="w-full min-h-[42px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-3 font-mono text-[11px]"
                          />
                        </>
                      )}

                      {/* Only show the 3 Drive action buttons when Drive is actually connected/configured */}
                      {driveReady && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          <button
                            type="button"
                            disabled={driveTestState.busy}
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
                                  message:
                                    err instanceof Error
                                      ? err.message
                                      : 'Kiểm tra kết nối thất bại.',
                                });
                              }
                            }}
                            className="flex-1 min-h-[42px] px-3 rounded-xl border sepia:border-[#C89B54]/40 dark:border-[#3B82F6]/40 sepia:bg-[#C89B54]/10 dark:bg-[#3B82F6]/15 text-[#8C5E1A] dark:text-[#60A5FA] font-semibold flex items-center justify-center gap-1.5 sepia:hover:bg-[#C89B54]/20 dark:hover:bg-[#3B82F6]/24 disabled:opacity-40 whitespace-nowrap cursor-pointer"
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
                              onClick={() => onOpenDriveBatchDrawer(draft.driveBridge)}
                              className="flex-1 min-h-[42px] px-3 rounded-xl sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#2563EB] dark:text-white font-semibold flex items-center justify-center gap-1.5 sepia:hover:bg-[#d5a962] dark:hover:bg-[#1D4ED8] whitespace-nowrap cursor-pointer"
                            >
                              <CloudDownload className="w-3.5 h-3.5 shrink-0" />
                              <span>Đồng bộ nhiều tệp</span>
                            </button>
                          )}
                          {onPushBackupToDrive && (
                            <button
                              type="button"
                              disabled={driveBackupBusy}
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
                              className="flex-1 min-h-[42px] px-3 rounded-xl border sepia:border-[#DFD2B6] dark:border-[#333333] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] text-neutral-800 dark:text-[#E5E0D5] font-medium flex items-center justify-center gap-1.5 sepia:hover:border-[#C89B54] dark:hover:border-[#4A4A4A] disabled:opacity-40 whitespace-nowrap cursor-pointer"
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
                      )}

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
                  </CollapsibleSection>
                );
              })()}

              {/* Accordion 3: Đám mây Supabase */}
              <CollapsibleSection
                title="Đám mây Supabase"
                subtitle={supabaseSummary}
                icon={<Cloud className="w-4 h-4" />}
                open={supabaseOpen}
                onToggle={setSupabaseOpen}
              >
                <div className="space-y-3 text-xs pt-1">
                  <p className="text-[11px] text-[#6F5F4B] dark:text-[#A1A1AA]">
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
                    className="w-full min-h-[44px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] oled:border-[#2F2F2F] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-3 font-mono text-[11px] text-[#2A2117] dark:text-[#F3F3F3] oled:text-[#F0EEE9]"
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
                    className="w-full min-h-[44px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] oled:border-[#2F2F2F] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-3 font-mono text-[11px] text-[#2A2117] dark:text-[#F3F3F3] oled:text-[#F0EEE9]"
                  />

                  {supabaseConfigured && (
                    <div className="rounded-xl border sepia:border-[#DDD0B3] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#141414] oled:border-[#262626] oled:bg-[#0D0D0D] p-3 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#2A2117] dark:text-[#F3F3F3] oled:text-[#F0EEE9]">
                          Tài khoản Supabase (mở khóa RLS)
                        </span>
                        {sbAuthLoading && (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#6F5F4B] dark:text-[#A1A1AA]" />
                        )}
                      </div>

                      {sbAuthUser ? (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0 flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                            <span className="truncate font-mono text-[11px]">
                              {sbAuthUser.email || sbAuthUser.id}
                            </span>
                          </div>
                          <button
                            type="button"
                            disabled={sbAuthBusy}
                            onClick={() => void handleSupabaseSignOut()}
                            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 rounded-xl border sepia:border-[#D5C6A5] dark:border-[#333333] oled:border-[#2F2F2F] sepia:text-[#2A2117] dark:text-[#F3F3F3] oled:text-[#F0EEE9] text-xs font-semibold nf-tap cursor-pointer disabled:opacity-50"
                          >
                            {sbAuthBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <LogOut className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span>Đăng xuất</span>
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <input
                            type="email"
                            value={sbEmail}
                            onChange={(e) => setSbEmail(e.target.value)}
                            placeholder="Email tài khoản Supabase"
                            autoComplete="email"
                            className="w-full min-h-[44px] rounded-xl border px-3 text-xs sepia:border-[#DFD2B6] sepia:bg-[#FFFCF4] sepia:text-[#2A2117] dark:border-[#303030] dark:bg-[#1A1A1A] dark:text-[#F3F3F3] oled:border-[#2F2F2F] oled:bg-black oled:text-[#F0EEE9] placeholder:text-[#6F5F4B] dark:placeholder:text-[#8E8E93] focus:outline-none focus:border-[#C89B54] dark:focus:border-[#3B82F6]"
                          />
                          <div className="relative flex items-center">
                            <input
                              type={sbShowPassword ? 'text' : 'password'}
                              value={sbPassword}
                              onChange={(e) => setSbPassword(e.target.value)}
                              placeholder="Mật khẩu (tối thiểu 6 ký tự)"
                              autoComplete="current-password"
                              className="w-full min-h-[44px] rounded-xl border pl-3 pr-12 text-xs sepia:border-[#DFD2B6] sepia:bg-[#FFFCF4] sepia:text-[#2A2117] dark:border-[#303030] dark:bg-[#1A1A1A] dark:text-[#F3F3F3] oled:border-[#2F2F2F] oled:bg-black oled:text-[#F0EEE9] placeholder:text-[#6F5F4B] dark:placeholder:text-[#8E8E93] focus:outline-none focus:border-[#C89B54] dark:focus:border-[#3B82F6]"
                            />
                            <button
                              type="button"
                              onClick={() => setSbShowPassword((v) => !v)}
                              aria-label={sbShowPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                              className="absolute right-0 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#6F5F4B] dark:text-[#A1A1AA] nf-tap cursor-pointer"
                            >
                              {sbShowPassword ? (
                                <EyeOff className="w-4 h-4" />
                              ) : (
                                <Eye className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              disabled={sbAuthBusy}
                              onClick={() => void handleSupabaseSignIn()}
                              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 rounded-xl text-xs font-semibold sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] dark:text-white oled:bg-[#2563EB] oled:hover:bg-[#1D4ED8] oled:text-white nf-tap cursor-pointer disabled:opacity-50"
                            >
                              {sbAuthBusy ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <LogIn className="w-3.5 h-3.5 shrink-0" />
                              )}
                              <span>Đăng nhập</span>
                            </button>
                            <button
                              type="button"
                              disabled={sbAuthBusy}
                              onClick={() => void handleSupabaseSignUp()}
                              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 rounded-xl border text-xs font-semibold sepia:border-[#C89B54]/60 sepia:text-[#8C5E1A] sepia:bg-[#FAF5E8] dark:border-[#3B82F6]/45 dark:text-[#60A5FA] dark:bg-[#1A1A1A] oled:border-[#3B82F6]/45 oled:text-[#60A5FA] oled:bg-[#111111] nf-tap cursor-pointer disabled:opacity-50"
                            >
                              <span>Đăng ký</span>
                            </button>
                          </div>
                        </div>
                      )}

                      {sbAuthMsg && (
                        <div
                          role="status"
                          className={`rounded-lg px-2.5 py-2 text-[11px] leading-snug flex items-start gap-1.5 ${
                            sbAuthMsg.kind === 'error'
                              ? 'bg-red-500/12 text-red-700 dark:text-red-300 border border-red-500/30'
                              : 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 border border-emerald-500/30'
                          }`}
                        >
                          {sbAuthMsg.kind === 'error' ? (
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          )}
                          <span>{sbAuthMsg.text}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {supabaseConfigured && (
                    <div className="space-y-1.5">
                      <button
                        type="button"
                        disabled={!sbAuthUser}
                        onClick={() => onSyncLocalToCloud(draft.supabase.url, draft.supabase.anonKey)}
                        className="w-full min-h-[44px] px-3 rounded-xl sepia:bg-[#C89B54]/15 dark:bg-[#3B82F6]/18 sepia:text-[#8C5E1A] dark:text-[#60A5FA] font-semibold flex items-center justify-center gap-2 sepia:hover:bg-[#C89B54]/25 dark:hover:bg-[#3B82F6]/30 nf-tap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <CloudUpload className="w-4 h-4 shrink-0" />
                        <span>Đồng bộ 11 bảng từ máy lên đám mây</span>
                      </button>
                      {!sbAuthUser && (
                        <p className="text-[11px] text-[#6F5F4B] dark:text-[#A1A1AA] oled:text-[#A1A1AA] leading-snug">
                          Hãy đăng nhập tài khoản Supabase ở trên trước khi đồng bộ để không bị chặn bởi quyền RLS.
                        </p>
                      )}
                    </div>
                  )}

                  {syncProgress && (
                    <div className="rounded-xl sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] p-3 text-[11px] font-mono space-y-2">
                      <div>
                        [{syncProgress.stage}] {syncProgress.message} ({syncProgress.syncedCount}/
                        {syncProgress.totalCount})
                      </div>
                      {syncProgress.totalCount > 0 && (
                        <div className="h-1.5 w-full rounded-full overflow-hidden sepia:bg-[#DDD0B3] dark:bg-[#2A2A2A] oled:bg-[#242424]">
                          <div
                            className="h-full rounded-full transition-all duration-300 sepia:bg-[#8C5E1A] dark:bg-[#2563EB]"
                            style={{
                              width: `${Math.min(100, Math.round((syncProgress.syncedCount / syncProgress.totalCount) * 100))}%`,
                            }}
                          />
                        </div>
                      )}
                      {syncProgress.error && (
                        <div className="text-red-600 dark:text-red-400">{syncProgress.error}</div>
                      )}
                    </div>
                  )}
                </div>
              </CollapsibleSection>

              {/* Compact PWA Install Card */}
              <div className="flex items-center justify-between gap-3 rounded-2xl border sepia:border-[#DFD2B6] dark:border-[#2E2E2E] sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#1A1A1A] p-3.5">
                <div className="text-xs min-w-0">
                  <div className="font-medium text-neutral-900 dark:text-[#F5F5F5]">
                    Cài đặt ứng dụng PWA
                  </div>
                  <div className="text-[11px] text-neutral-500 dark:text-[#A1A1AA]">
                    Chạy toàn màn hình &amp; hỗ trợ offline IndexedDB.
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
            className="min-h-[44px] px-4 rounded-full text-xs font-medium text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            Đóng
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-5 rounded-full sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-white dark:text-black dark:hover:bg-neutral-200 text-xs font-semibold nf-tap cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Lưu Cài đặt</span>
          </button>
        </div>
      </div>
    </div>
  );
};
