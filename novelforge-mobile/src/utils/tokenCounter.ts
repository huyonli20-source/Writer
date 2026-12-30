export type TokenCountProvider = 'deepseek' | 'gemini';

/**
 * Pure TypeScript, zero-dependency token estimator calibrated for Vietnamese BPE tokenizers.
 * Works identically in Browser, Node Express, and Cloudflare Workers.
 */
export function estimateTokensAccurate(
  text: string,
  provider: TokenCountProvider = 'deepseek',
): number {
  if (!text) return 0;

  const vietnameseWeight = provider === 'gemini' ? 0.46 : 0.58;
  let totalWeight = 0;

  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);

    if ((code >= 0x00c0 && code <= 0x024f) || (code >= 0x1e00 && code <= 0x1eff)) {
      // Vietnamese diacritics / Latin Extended
      totalWeight += vietnameseWeight;
    } else if ((code >= 0x3000 && code <= 0x9fff) || (code >= 0xac00 && code <= 0xd7af)) {
      // CJK / Hangul
      totalWeight += 0.68;
    } else if (
      (code >= 0x41 && code <= 0x5a) || // A-Z
      (code >= 0x61 && code <= 0x7a) || // a-z
      (code >= 0x30 && code <= 0x39) // 0-9
    ) {
      totalWeight += 0.27;
    } else if (code === 0x20 || code === 0x09 || code === 0x0a || code === 0x0d) {
      // Whitespace / newline
      totalWeight += 0.18;
    } else {
      // Punctuation & JSON/Markdown structural tokens
      totalWeight += 0.48;
    }
  }

  return Math.max(1, Math.ceil(totalWeight));
}
