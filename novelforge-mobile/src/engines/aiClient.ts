import type { AIProvider, ExecutionMode, ThinkingLevel } from '../types/database';
import type { CacheHitMode, PipelineStepKey, PipelineStepLog } from '../types/pipeline';
import { estimateProxyCostUsd } from '../utils/aiProxyShared';
import { estimateTokensAccurate } from '../utils/tokenCounter';

export interface AICallParams {
  provider: AIProvider;
  model: string;
  thinkingLevel: ThinkingLevel;
  executionMode: ExecutionMode;
  // Strict Section 4 3-layer ordering:
  layer1FrozenPrefix: string;
  sharedContextPrefix?: string;
  layer2RoleTone: string;
  layer3DynamicPayload: string;
  prefixCacheKey?: string;
  explicitCacheEnabled?: boolean;
  cacheTtlMinutes?: number;
  runId?: string;
  stepNumber?: number;
  stepKey: PipelineStepKey | string;
  pipelineSecret?: string;
  signal?: AbortSignal;
  onChunk?: (chunk: { type: 'thinking' | 'text'; delta: string }) => void;
}

export interface AICallResult {
  text: string;
  thinking?: string;
  log: PipelineStepLog;
}

export function estimateStepCostUsd(params: {
  provider: AIProvider;
  model: string;
  inputTokens: number;
  outputTokens: number;
  cachedTokens: number;
}): number {
  return estimateProxyCostUsd(
    params.provider,
    params.model,
    params.inputTokens,
    params.outputTokens,
    params.cachedTokens,
  );
}

export const USD_TO_VND_RATE = 25_400;

export function formatVnd(usd: number): string {
  const vnd = Math.round(Math.max(0, usd) * USD_TO_VND_RATE);
  return `~${vnd.toLocaleString('vi-VN')}đ`;
}

const APP_PIN_STORAGE_KEY = 'novelforge_app_pin_v1';
const GEMINI_CACHE_HANDLES_KEY = 'novelforge_gemini_cache_handles_v1';
const RETRYABLE_HTTP_STATUS = new Set([429, 500, 502, 503, 504]);
const MAX_FETCH_RETRIES = 2;
export const PIN_REQUIRED_EVENT = 'novelforge:pin-required';

const memoryGeminiCacheHandles = new Map<string, string>();

function getStoredCacheHandle(key?: string): string | undefined {
  if (!key) return undefined;
  const mem = memoryGeminiCacheHandles.get(key);
  if (mem) return mem;
  try {
    const raw = globalThis.sessionStorage?.getItem(GEMINI_CACHE_HANDLES_KEY);
    if (!raw) return undefined;
    const map = JSON.parse(raw) as Record<string, string>;
    if (map && typeof map[key] === 'string') {
      memoryGeminiCacheHandles.set(key, map[key]);
      return map[key];
    }
  } catch {
    // Ignore storage errors
  }
  return undefined;
}

function setStoredCacheHandle(key: string, cacheName: string | null): void {
  if (!key) return;
  if (!cacheName) {
    memoryGeminiCacheHandles.delete(key);
  } else {
    memoryGeminiCacheHandles.set(key, cacheName);
  }
  try {
    const obj: Record<string, string> = {};
    for (const [k, v] of memoryGeminiCacheHandles.entries()) {
      obj[k] = v;
    }
    globalThis.sessionStorage?.setItem(GEMINI_CACHE_HANDLES_KEY, JSON.stringify(obj));
  } catch {
    // Ignore storage errors
  }
}

function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason ?? new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal?.reason ?? new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function fetchWithRetryAndTimeout(
  url: string,
  init: RequestInit,
  opts: { timeoutMs: number; userSignal?: AbortSignal },
): Promise<Response> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= MAX_FETCH_RETRIES; attempt += 1) {
    const controller = new AbortController();
    let timedOut = false;
    const onUserAbort = () => controller.abort(opts.userSignal?.reason);
    if (opts.userSignal?.aborted) {
      throw opts.userSignal.reason ?? new DOMException('Aborted', 'AbortError');
    }
    opts.userSignal?.addEventListener('abort', onUserAbort, { once: true });
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, opts.timeoutMs);

    try {
      const response = await fetch(url, { ...init, signal: controller.signal });
      clearTimeout(timer);
      opts.userSignal?.removeEventListener('abort', onUserAbort);

      if (RETRYABLE_HTTP_STATUS.has(response.status) && attempt < MAX_FETCH_RETRIES) {
        const baseDelay = attempt === 0 ? 1500 : 4000;
        const jitter = Math.floor(Math.random() * 400);
        await sleepWithAbort(baseDelay + jitter, opts.userSignal);
        continue;
      }
      return response;
    } catch (err) {
      clearTimeout(timer);
      opts.userSignal?.removeEventListener('abort', onUserAbort);
      if (opts.userSignal?.aborted) {
        throw err;
      }
      lastErr = timedOut
        ? new Error(`Yêu cầu AI quá thời gian chờ (${Math.round(opts.timeoutMs / 1000)}s).`)
        : err;
      const isRetryableNetwork = timedOut || err instanceof TypeError;
      if (isRetryableNetwork && attempt < MAX_FETCH_RETRIES) {
        const baseDelay = attempt === 0 ? 1500 : 4000;
        const jitter = Math.floor(Math.random() * 400);
        await sleepWithAbort(baseDelay + jitter, opts.userSignal);
        continue;
      }
      throw lastErr;
    }
  }
  throw lastErr ?? new Error('AI request failed after retries.');
}

export interface ProxyHealthStatus {
  gemini: boolean;
  deepseek: boolean;
  openai?: boolean;
  anthropic?: boolean;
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

  const orderedUserPrompt = [
    params.sharedContextPrefix,
    params.layer2RoleTone,
    params.layer3DynamicPayload,
  ]
    .filter(Boolean)
    .join('\n\n');

  const cacheKeyComposite =
    params.prefixCacheKey && params.provider === 'gemini'
      ? `${params.model}::${params.prefixCacheKey}`
      : undefined;
  const cachedContentName = params.explicitCacheEnabled
    ? getStoredCacheHandle(cacheKeyComposite)
    : undefined;

  const wantStream = Boolean(params.onChunk) && endpoint === '/api/ai-proxy';

  // Send strictly the layered fields (eliminating duplicate systemInstruction/prompt upload payload on mobile)
  const payload = {
    ...(endpoint === '/api/pipeline-worker'
      ? { runId: params.runId, stepNumber: params.stepNumber }
      : {}),
    provider: params.provider,
    model: params.model,
    thinkingLevel: params.thinkingLevel,
    stepKey: params.stepKey,
    layer1FrozenPrefix: params.layer1FrozenPrefix,
    ...(params.sharedContextPrefix ? { sharedContextPrefix: params.sharedContextPrefix } : {}),
    layer2RoleTone: params.layer2RoleTone,
    layer3DynamicPayload: params.layer3DynamicPayload,
    prefixCacheKey: params.prefixCacheKey,
    explicitCacheEnabled: params.explicitCacheEnabled,
    cacheTtlMinutes: params.cacheTtlMinutes,
    ...(cachedContentName ? { cachedContentName } : {}),
    ...(wantStream ? { stream: true } : {}),
  };

  const storedPin = getStoredAppPin();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (wantStream) {
    headers.Accept = 'text/event-stream';
  }
  if (storedPin) {
    headers['X-App-Pin'] = storedPin;
  }
  if (endpoint === '/api/pipeline-worker' && params.pipelineSecret?.trim()) {
    headers['X-Pipeline-Secret'] = params.pipelineSecret.trim();
  }

  const isHeavyReasoning =
    params.model === 'deepseek-v4-pro' ||
    params.thinkingLevel === 'high' ||
    params.thinkingLevel === 'max' ||
    params.thinkingLevel === 'on';
  const timeoutMs = isHeavyReasoning ? 240_000 : 120_000;

  const response = await fetchWithRetryAndTimeout(
    endpoint,
    {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    },
    { timeoutMs, userSignal: params.signal },
  );

  let data: {
    text?: string;
    thinking?: string;
    code?: string;
    telemetry?: {
      provider?: AIProvider;
      model?: string;
      thinkingLevel?: ThinkingLevel;
      inputTokens?: number;
      outputTokens?: number;
      cachedTokens?: number;
      cacheMode?: CacheHitMode;
      cacheName?: string;
      latencyMs?: number;
      estimatedCostUsd?: number;
      tokenSource?: 'api' | 'estimated';
    };
    error?: string;
  } = {};

  const contentType = response.headers.get('content-type') || '';

  if (wantStream && response.ok && contentType.includes('text/event-stream') && response.body) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let accumulatedText = '';
    let accumulatedThinking = '';
    let doneEvent: {
      text?: string;
      thinking?: string;
      telemetry?: typeof data.telemetry;
    } | null = null;

    try {
      while (true) {
        if (params.signal?.aborted) {
          throw params.signal.reason ?? new DOMException('Aborted', 'AbortError');
        }
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split(/\r?\n\r?\n/);
        buffer = events.pop() ?? '';

        for (const block of events) {
          const lines = block.split(/\r?\n/);
          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line.startsWith('data:')) continue;
            const jsonStr = line.slice(5).trim();
            if (!jsonStr || jsonStr === '[DONE]') continue;
            let evt: {
              type?: 'thinking' | 'text' | 'done' | 'error';
              delta?: string;
              text?: string;
              thinking?: string;
              telemetry?: typeof data.telemetry;
              error?: string;
            };
            try {
              evt = JSON.parse(jsonStr) as typeof evt;
            } catch {
              continue;
            }

            if (evt.type === 'thinking' && typeof evt.delta === 'string' && evt.delta.length > 0) {
              accumulatedThinking += evt.delta;
              params.onChunk?.({ type: 'thinking', delta: evt.delta });
            } else if (evt.type === 'text' && typeof evt.delta === 'string' && evt.delta.length > 0) {
              accumulatedText += evt.delta;
              params.onChunk?.({ type: 'text', delta: evt.delta });
            } else if (evt.type === 'done') {
              doneEvent = {
                text: evt.text,
                thinking: evt.thinking,
                telemetry: evt.telemetry,
              };
            } else if (evt.type === 'error') {
              throw new Error(evt.error || 'Lỗi khi stream dữ liệu từ AI.');
            }
          }
        }
      }

      // Flush trailing buffer if stream closed without trailing blank line
      if (buffer.trim()) {
        for (const rawLine of buffer.split(/\r?\n/)) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr || jsonStr === '[DONE]') continue;
          try {
            const evt = JSON.parse(jsonStr) as {
              type?: 'thinking' | 'text' | 'done' | 'error';
              delta?: string;
              text?: string;
              thinking?: string;
              telemetry?: typeof data.telemetry;
              error?: string;
            };
            if (evt.type === 'thinking' && evt.delta) {
              accumulatedThinking += evt.delta;
              params.onChunk?.({ type: 'thinking', delta: evt.delta });
            } else if (evt.type === 'text' && evt.delta) {
              accumulatedText += evt.delta;
              params.onChunk?.({ type: 'text', delta: evt.delta });
            } else if (evt.type === 'done') {
              doneEvent = { text: evt.text, thinking: evt.thinking, telemetry: evt.telemetry };
            } else if (evt.type === 'error') {
              throw new Error(evt.error || 'Lỗi khi stream dữ liệu từ AI.');
            }
          } catch (err) {
            if (err instanceof Error && !err.message.includes('JSON')) throw err;
          }
        }
      }
    } finally {
      reader.releaseLock();
    }

    if (!doneEvent) {
      throw new Error(
        'Kết nối AI bị ngắt giữa chừng trước khi hoàn tất phản hồi. Vui lòng thử chạy lại bước này.',
      );
    }

    data = {
      text: (doneEvent.text ?? accumulatedText).trim(),
      thinking: (doneEvent.thinking ?? accumulatedThinking).trim() || undefined,
      telemetry: doneEvent.telemetry,
    };
  } else {
    try {
      data = (await response.json()) as typeof data;
    } catch {
      data = {};
    }
    if (wantStream && response.ok && data.text) {
      params.onChunk?.({ type: 'text', delta: data.text });
    }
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

  if (cacheKeyComposite) {
    if (data.telemetry?.cacheName) {
      setStoredCacheHandle(cacheKeyComposite, data.telemetry.cacheName);
    } else if (cachedContentName && data.telemetry?.cacheMode !== 'explicit') {
      setStoredCacheHandle(cacheKeyComposite, null);
    }
  }

  const durationMs =
    data.telemetry?.latencyMs && data.telemetry.latencyMs > 0
      ? Math.round(data.telemetry.latencyMs)
      : Math.round(performance.now() - startedAt);

  const tokenEstimatorProvider = params.provider === 'gemini' ? 'gemini' : 'deepseek';
  const inputTokens =
    data.telemetry?.inputTokens ??
    estimateTokensAccurate(params.layer1FrozenPrefix + orderedUserPrompt, tokenEstimatorProvider);
  const outputTokens =
    data.telemetry?.outputTokens ?? estimateTokensAccurate(data.text, tokenEstimatorProvider);
  const cachedTokens = data.telemetry?.cachedTokens ?? 0;
  const cacheHitPct =
    inputTokens > 0 ? Math.min(100, Math.round((cachedTokens / inputTokens) * 100)) : 0;
  const tokenSource: 'api' | 'estimated' =
    data.telemetry?.tokenSource ??
    (typeof data.telemetry?.inputTokens === 'number' ? 'api' : 'estimated');

  const log: PipelineStepLog = {
    step: params.stepKey as PipelineStepKey,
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
          : params.provider === 'openai'
            ? 'openai_auto'
            : params.provider === 'anthropic'
              ? 'anthropic_ephemeral'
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
    token_source: tokenSource,
    duration_ms: durationMs,
    completed_at: new Date().toISOString(),
  };

  return { text: data.text, ...(data.thinking ? { thinking: data.thinking } : {}), log };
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
      return {
        gemini: false,
        deepseek: false,
        openai: false,
        anthropic: false,
        pinRequired: false,
        pinValid: true,
      };
    }
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        gemini: false,
        deepseek: false,
        openai: false,
        anthropic: false,
        pinRequired: false,
        pinValid: true,
      };
    }
    const data = (await res.json()) as {
      pinRequired?: boolean;
      pinValid?: boolean;
      providers?: {
        gemini?: boolean;
        deepseek?: boolean;
        openai?: boolean;
        anthropic?: boolean;
      };
    };
    const pinRequired = Boolean(data.pinRequired);
    return {
      gemini: Boolean(data.providers?.gemini),
      deepseek: Boolean(data.providers?.deepseek),
      openai: Boolean(data.providers?.openai),
      anthropic: Boolean(data.providers?.anthropic),
      pinRequired,
      pinValid: pinRequired ? Boolean(data.pinValid) : true,
    };
  } catch {
    return {
      gemini: false,
      deepseek: false,
      openai: false,
      anthropic: false,
      pinRequired: false,
      pinValid: true,
    };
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
