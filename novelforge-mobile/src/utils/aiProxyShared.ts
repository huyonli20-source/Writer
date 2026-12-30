export type ProxyThinkingLevel = 'off' | 'minimal' | 'low' | 'medium' | 'high' | 'max' | 'on';

export const ALLOWED_GEMINI_MODELS = new Set<string>([
  'gemini-helium',
  'gemini-3.5-flash-lite',
]);

export const ALLOWED_DEEPSEEK_MODELS = new Set<string>([
  'deepseek-flash',
  'deepseek-v4-pro',
]);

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
  provider: 'gemini' | 'deepseek',
  model: string,
  inputTokens: number,
  outputTokens: number,
  cachedTokens: number,
): number {
  const uncached = Math.max(0, inputTokens - cachedTokens);
  const peak = isDeepSeekPeakUtc();
  const rates =
    provider === 'deepseek'
      ? model === 'deepseek-v4-pro'
        ? peak
          ? { input: 1.32, cached: 0.044, output: 3.96 }
          : { input: 0.66, cached: 0.022, output: 1.98 }
        : peak
          ? { input: 0.3, cached: 0.006, output: 1.2 }
          : { input: 0.15, cached: 0.003, output: 0.6 }
      : model === 'gemini-3.5-flash-lite'
        ? { input: 0.075, cached: 0.018, output: 0.3 }
        : { input: 0.15, cached: 0.0375, output: 0.6 };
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
