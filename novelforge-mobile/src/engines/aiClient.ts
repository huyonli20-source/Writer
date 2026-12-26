import type { AIProvider, ExecutionMode, ThinkingLevel } from '../types/database';
import type { CacheHitMode, PipelineStepKey, PipelineStepLog } from '../types/pipeline';

export interface AICallParams {
  provider: AIProvider;
  model: string;
  thinkingLevel: ThinkingLevel;
  executionMode: ExecutionMode;
  // Strict Section 4 3-layer ordering:
  layer1FrozenPrefix: string;
  layer2RoleTone: string;
  layer3DynamicPayload: string;
  prefixCacheKey?: string;
  explicitCacheEnabled?: boolean;
  cacheTtlMinutes?: number;
  runId?: string;
  stepNumber?: number;
  stepKey: PipelineStepKey;
  signal?: AbortSignal;
}

export interface AICallResult {
  text: string;
  log: PipelineStepLog;
}

export function estimateStepCostUsd(params: {
  provider: AIProvider;
  model: string;
  inputTokens: number;
  outputTokens: number;
  cachedTokens: number;
}): number {
  const uncachedInput = Math.max(0, params.inputTokens - params.cachedTokens);
  const rates =
    params.provider === 'deepseek'
      ? { input: 0.27, cached: 0.07, output: 1.1 }
      : params.model === 'gemini-3.5-flash-lite'
        ? { input: 0.075, cached: 0.018, output: 0.3 }
        : { input: 0.15, cached: 0.0375, output: 0.6 };

  const usd =
    (uncachedInput * rates.input +
      params.cachedTokens * rates.cached +
      params.outputTokens * rates.output) /
    1_000_000;
  return Number(usd.toFixed(6));
}

export const USD_TO_VND_RATE = 25_400;

export function formatVnd(usd: number): string {
  const vnd = Math.round(Math.max(0, usd) * USD_TO_VND_RATE);
  return `~${vnd.toLocaleString('vi-VN')}đ`;
}

const APP_PIN_STORAGE_KEY = 'novelforge_app_pin_v1';
export const PIN_REQUIRED_EVENT = 'novelforge:pin-required';

export interface ProxyHealthStatus {
  gemini: boolean;
  deepseek: boolean;
  pinRequired: boolean;
  pinValid: boolean;
}

export function getStoredAppPin(): string {
  try {
    return (
      globalThis.sessionStorage?.getItem(APP_PIN_STORAGE_KEY) ||
      globalThis.localStorage?.getItem(APP_PIN_STORAGE_KEY) ||
      ''
    );
  } catch {
    return '';
  }
}

export function setStoredAppPin(pin: string, persist = true): void {
  const cleaned = pin.trim();
  try {
    if (!cleaned) {
      clearStoredAppPin();
      return;
    }
    if (persist) {
      globalThis.localStorage?.setItem(APP_PIN_STORAGE_KEY, cleaned);
      globalThis.sessionStorage?.removeItem(APP_PIN_STORAGE_KEY);
    } else {
      globalThis.sessionStorage?.setItem(APP_PIN_STORAGE_KEY, cleaned);
      globalThis.localStorage?.removeItem(APP_PIN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

export function clearStoredAppPin(): void {
  try {
    globalThis.sessionStorage?.removeItem(APP_PIN_STORAGE_KEY);
    globalThis.localStorage?.removeItem(APP_PIN_STORAGE_KEY);
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

export async function invokeAIProxy(params: AICallParams): Promise<AICallResult> {
  const startedAt = performance.now();
  const endpoint =
    params.executionMode === 'worker' && params.runId && params.stepNumber
      ? '/api/pipeline-worker'
      : '/api/ai-proxy';

  // Strict ordering: Layer 1 frozen at top (systemInstruction), Layer 2 + Layer 3 ordered in user prompt
  const orderedUserPrompt = [params.layer2RoleTone, params.layer3DynamicPayload]
    .filter(Boolean)
    .join('\n\n');

  const payload = {
    ...(endpoint === '/api/pipeline-worker'
      ? { runId: params.runId, stepNumber: params.stepNumber }
      : {}),
    provider: params.provider,
    model: params.model,
    thinkingLevel: params.thinkingLevel,
    stepKey: params.stepKey,
    layer1FrozenPrefix: params.layer1FrozenPrefix,
    layer2RoleTone: params.layer2RoleTone,
    layer3DynamicPayload: params.layer3DynamicPayload,
    prefixCacheKey: params.prefixCacheKey,
    explicitCacheEnabled: params.explicitCacheEnabled,
    cacheTtlMinutes: params.cacheTtlMinutes,
    // Backwards-compatible fields
    systemInstruction: params.layer1FrozenPrefix,
    prompt: orderedUserPrompt,
  };

  const storedPin = getStoredAppPin();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (storedPin) {
    headers['X-App-Pin'] = storedPin;
  }

  const response = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
    signal: params.signal,
  });

  let data: {
    text?: string;
    code?: string;
    telemetry?: {
      provider?: AIProvider;
      model?: string;
      thinkingLevel?: ThinkingLevel;
      inputTokens?: number;
      outputTokens?: number;
      cachedTokens?: number;
      cacheMode?: CacheHitMode;
      latencyMs?: number;
      estimatedCostUsd?: number;
    };
    error?: string;
  } = {};

  try {
    data = (await response.json()) as typeof data;
  } catch {
    data = {};
  }

  if (response.status === 401 && data.code === 'PIN_REQUIRED') {
    clearStoredAppPin();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(PIN_REQUIRED_EVENT));
    }
    throw new Error('Phiên truy cập yêu cầu mở khóa bằng mã PIN (APP_ACCESS_PIN).');
  }

  if (!response.ok || !data.text) {
    throw new Error(data.error || `AI proxy request failed with HTTP ${response.status}.`);
  }

  const durationMs =
    data.telemetry?.latencyMs && data.telemetry.latencyMs > 0
      ? Math.round(data.telemetry.latencyMs)
      : Math.round(performance.now() - startedAt);

  const inputTokens =
    data.telemetry?.inputTokens ??
    Math.ceil((params.layer1FrozenPrefix.length + orderedUserPrompt.length) / 3.8);
  const outputTokens = data.telemetry?.outputTokens ?? Math.ceil(data.text.length / 3.8);
  const cachedTokens = data.telemetry?.cachedTokens ?? 0;
  const cacheHitPct =
    inputTokens > 0 ? Math.min(100, Math.round((cachedTokens / inputTokens) * 100)) : 0;

  const log: PipelineStepLog = {
    step: params.stepKey,
    provider: data.telemetry?.provider ?? params.provider,
    model: data.telemetry?.model ?? params.model,
    thinking: data.telemetry?.thinkingLevel ?? params.thinkingLevel,
    input_tokens: inputTokens,
    cached_tokens: cachedTokens,
    cache_hit_pct: cacheHitPct,
    cache_mode:
      data.telemetry?.cacheMode ??
      (cachedTokens > 0
        ? params.provider === 'deepseek'
          ? 'deepseek_disk'
          : 'implicit'
        : 'none'),
    output_tokens: outputTokens,
    est_cost_usd:
      data.telemetry?.estimatedCostUsd ??
      estimateStepCostUsd({
        provider: params.provider,
        model: params.model,
        inputTokens,
        outputTokens,
        cachedTokens,
      }),
    duration_ms: durationMs,
    completed_at: new Date().toISOString(),
  };

  return { text: data.text, log };
}

export async function fetchProxyHealth(
  pinOverride?: string,
  timeoutMs = 3500,
): Promise<ProxyHealthStatus> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer =
    controller && timeoutMs > 0 ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const pin = (pinOverride ?? getStoredAppPin()).trim();
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (pin) {
      headers['X-App-Pin'] = pin;
    }

    const res = await fetch('/api/ai-proxy', {
      headers,
      signal: controller?.signal,
    });
    if (!res.ok) {
      return { gemini: false, deepseek: false, pinRequired: false, pinValid: true };
    }
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return { gemini: false, deepseek: false, pinRequired: false, pinValid: true };
    }
    const data = (await res.json()) as {
      pinRequired?: boolean;
      pinValid?: boolean;
      providers?: { gemini?: boolean; deepseek?: boolean };
    };
    const pinRequired = Boolean(data.pinRequired);
    return {
      gemini: Boolean(data.providers?.gemini),
      deepseek: Boolean(data.providers?.deepseek),
      pinRequired,
      pinValid: pinRequired ? Boolean(data.pinValid) : true,
    };
  } catch {
    return { gemini: false, deepseek: false, pinRequired: false, pinValid: true };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function verifyAppPinOnline(
  pin: string,
): Promise<{ ok: boolean; error?: string }> {
  const cleaned = pin.trim();
  if (!cleaned) {
    return { ok: false, error: 'Vui lòng nhập mã PIN.' };
  }
  const health = await fetchProxyHealth(cleaned, 6000);
  if (!health.pinRequired || health.pinValid) {
    return { ok: true };
  }
  return { ok: false, error: 'Mã PIN không chính xác.' };
}
