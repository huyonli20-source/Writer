export type ProxyThinkingLevel = 'off' | 'minimal' | 'low' | 'medium' | 'high' | 'max' | 'on';

export const ALLOWED_GEMINI_MODELS = new Set<string>([
  'gemini-helium',
  'gemini-3.5-flash-lite',
]);

export const ALLOWED_DEEPSEEK_MODELS = new Set<string>([
  'deepseek-flash',
  'deepseek-v4-pro',
]);

export const OPENAI_PRESET_MODELS = ['gpt-5.4', 'gpt-5-mini', 'gpt-4.1'] as const;
export const ANTHROPIC_PRESET_MODELS = [
  'claude-sonnet-4-6',
  'claude-opus-4-6',
  'claude-haiku-4-5',
] as const;

export const DEFAULT_OPENAI_MODEL = 'gpt-5.4';
export const DEFAULT_ANTHROPIC_MODEL = 'claude-sonnet-4-6';

const CUSTOM_MODEL_ID_RE = /^[a-zA-Z0-9._:-]{3,64}$/;

export function sanitizeCustomModelId(raw: string | undefined, fallback: string): string {
  const cleaned = (raw ?? '').trim();
  if (CUSTOM_MODEL_ID_RE.test(cleaned)) {
    return cleaned;
  }
  return fallback;
}

export interface ResolvedDeepSeekParams {
  model: 'deepseek-flash' | 'deepseek-v4-pro';
  thinking: { type: 'enabled' | 'disabled' };
  reasoning_effort?: 'low' | 'high' | 'max';
  normalizedThinking: 'off' | 'low' | 'high' | 'max';
  max_tokens: 8192 | 16384 | 32768;
}

export function isDeepSeekPeakUtc(now = new Date()): boolean {
  const day = now.getUTCDay();
  if (day === 0 || day === 6) return false;
  const h = now.getUTCHours();
  return (h >= 1 && h < 4) || (h >= 6 && h < 10);
}

export function estimateProxyCostUsd(
  provider: 'gemini' | 'deepseek' | 'openai' | 'anthropic',
  model: string,
  inputTokens: number,
  outputTokens: number,
  cachedTokens: number,
): number {
  const uncached = Math.max(0, inputTokens - cachedTokens);
  const peak = isDeepSeekPeakUtc();
  let rates: { input: number; cached: number; output: number };

  if (provider === 'deepseek') {
    rates =
      model === 'deepseek-v4-pro'
        ? peak
          ? { input: 1.32, cached: 0.044, output: 3.96 }
          : { input: 0.66, cached: 0.022, output: 1.98 }
        : peak
          ? { input: 0.3, cached: 0.006, output: 1.2 }
          : { input: 0.15, cached: 0.003, output: 0.6 };
  } else if (provider === 'openai') {
    rates = model.includes('mini')
      ? { input: 0.25, cached: 0.025, output: 2.0 }
      : model.includes('4.1')
        ? { input: 2.0, cached: 0.5, output: 8.0 }
        : { input: 2.5, cached: 0.25, output: 10.0 };
  } else if (provider === 'anthropic') {
    rates = model.includes('opus')
      ? { input: 15.0, cached: 1.5, output: 75.0 }
      : model.includes('haiku')
        ? { input: 0.8, cached: 0.08, output: 4.0 }
        : { input: 3.0, cached: 0.3, output: 15.0 };
  } else {
    rates =
      model === 'gemini-3.5-flash-lite'
        ? { input: 0.075, cached: 0.018, output: 0.3 }
        : { input: 0.15, cached: 0.0375, output: 0.6 };
  }

  return Number(
    ((uncached * rates.input + cachedTokens * rates.cached + outputTokens * rates.output) / 1_000_000).toFixed(6),
  );
}

export function resolveDeepSeekParams(
  rawModel?: string,
  rawThinking?: string,
): ResolvedDeepSeekParams {
  const model: 'deepseek-flash' | 'deepseek-v4-pro' =
    rawModel === 'deepseek-v4-pro' ? 'deepseek-v4-pro' : 'deepseek-flash';

  if (rawThinking === 'off') {
    return {
      model,
      thinking: { type: 'disabled' },
      normalizedThinking: 'off',
      max_tokens: 8192,
    };
  }
  if (rawThinking === 'minimal' || rawThinking === 'low') {
    return {
      model,
      thinking: { type: 'enabled' },
      reasoning_effort: 'low',
      normalizedThinking: 'low',
      max_tokens: 16384,
    };
  }
  if (rawThinking === 'max') {
    return {
      model,
      thinking: { type: 'enabled' },
      reasoning_effort: 'max',
      normalizedThinking: 'max',
      max_tokens: 32768,
    };
  }
  if (
    rawThinking === 'medium' ||
    rawThinking === 'high' ||
    rawThinking === 'on' ||
    (rawModel === 'deepseek-reasoner' && !rawThinking)
  ) {
    return {
      model,
      thinking: { type: 'enabled' },
      reasoning_effort: 'high',
      normalizedThinking: 'high',
      max_tokens: 16384,
    };
  }
  return {
    model,
    thinking: { type: 'disabled' },
    normalizedThinking: 'off',
    max_tokens: 8192,
  };
}

export function mapGeminiThinkingBudget(level?: ProxyThinkingLevel): number {
  switch (level) {
    case 'off':
      return 0;
    case 'minimal':
      return 256;
    case 'low':
      return 1024;
    case 'medium':
      return 4096;
    case 'high':
    case 'on':
    case 'max':
      return 8192;
    default:
      return 256;
  }
}

/**
 * Constant-time string comparison helper for PINs and webhook secrets.
 */
export function timingSafeEqualStrings(a: string, b: string): boolean {
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i += 1) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}
