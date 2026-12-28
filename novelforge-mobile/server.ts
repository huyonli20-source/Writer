import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_GEMINI_MODELS = new Set([
  'gemini-helium',
  'gemini-3.5-flash-lite',
]);

interface AIProxyRequestBody {
  provider?: 'gemini' | 'deepseek';
  model?: string;
  thinkingLevel?: 'off' | 'minimal' | 'low' | 'medium' | 'high' | 'on';
  // Strict Section 4 3-layer fields
  layer1FrozenPrefix?: string;
  sharedContextPrefix?: string;
  layer2RoleTone?: string;
  layer3DynamicPayload?: string;
  prefixCacheKey?: string;
  explicitCacheEnabled?: boolean;
  cacheTtlMinutes?: number;
  cachedContentName?: string;
  // Backwards-compatible fields
  systemInstruction?: string;
  prompt?: string;
  stepKey?: string;
  stream?: boolean;
}

interface NormalizedTelemetry {
  provider: 'gemini' | 'deepseek';
  model: string;
  thinkingLevel: 'off' | 'minimal' | 'low' | 'medium' | 'high' | 'on';
  inputTokens: number;
  outputTokens: number;
  cachedTokens: number;
  cacheMode: 'explicit' | 'implicit' | 'deepseek_disk' | 'none';
  cacheName?: string;
  totalTokens: number;
  latencyMs: number;
  cacheHit: boolean;
  estimatedCostUsd: number;
}

// In-memory Explicit Cache registry (prefixCacheKey + model -> Gemini cachedContents resource name)
const explicitCacheRegistry = new Map<string, { name: string; expiresAt: number }>();

function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.max(1, Math.ceil(text.length / 3.8));
}

function isDeepSeekPeakUtc(now = new Date()): boolean {
  const day = now.getUTCDay();
  if (day === 0 || day === 6) return false;
  const h = now.getUTCHours();
  return (h >= 1 && h < 4) || (h >= 6 && h < 10);
}

function estimateCostUsd(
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

function getGeminiApiKey(): string {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured in server Secrets.');
  }
  return apiKey;
}

function getGeminiClient(): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: getGeminiApiKey(),
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

/**
 * Optional Gemini Explicit Context Cache (cachedContents API, TTL 30-60 min)
 * Triggered only when Layer 1 frozen prefix >= 2,048 tokens and explicit cache is enabled.
 * Falls back transparently to Implicit Prefix Caching if unsupported on the active model tier.
 */
async function tryGetOrCreateExplicitGeminiCache(params: {
  apiKey: string;
  model: string;
  prefixCacheKey: string;
  layer1FrozenPrefix: string;
  ttlMinutes: number;
}): Promise<string | null> {
  const registryKey = `${params.model}::${params.prefixCacheKey}`;
  const existing = explicitCacheRegistry.get(registryKey);
  if (existing && existing.expiresAt > Date.now() + 30_000) {
    return existing.name;
  }

  const clampedMinutes = Math.max(30, Math.min(60, Math.round(params.ttlMinutes || 45)));
  const ttlSeconds = clampedMinutes * 60;

  try {
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/cachedContents', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': params.apiKey,
      },
      body: JSON.stringify({
        model: `models/${params.model}`,
        systemInstruction: {
          parts: [{ text: params.layer1FrozenPrefix }],
        },
        ttl: `${ttlSeconds}s`,
      }),
    });

    if (!res.ok) return null;
    const created = (await res.json()) as { name?: string };
    if (!created.name) return null;

    explicitCacheRegistry.set(registryKey, {
      name: created.name,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
    return created.name;
  } catch {
    return null;
  }
}

async function runAIRequest(body: AIProxyRequestBody): Promise<{
  text: string;
  telemetry: NormalizedTelemetry;
}> {
  const provider = body.provider === 'deepseek' ? 'deepseek' : 'gemini';

  // Enforce Section 4.1 strict ordering:
  // Layer 1 (Frozen static prefix) at top -> Layer 2 (Role/Tone) -> Layer 3 (Surgical dynamic payload) at bottom
  const layer1 =
    typeof body.layer1FrozenPrefix === 'string' && body.layer1FrozenPrefix.trim().length > 0
      ? body.layer1FrozenPrefix.trim()
      : typeof body.systemInstruction === 'string'
        ? body.systemInstruction.trim()
        : '';
  const sharedContext =
    typeof body.sharedContextPrefix === 'string' ? body.sharedContextPrefix.trim() : '';
  const layer2 = typeof body.layer2RoleTone === 'string' ? body.layer2RoleTone.trim() : '';
  const layer3 =
    typeof body.layer3DynamicPayload === 'string' && body.layer3DynamicPayload.trim().length > 0
      ? body.layer3DynamicPayload.trim()
      : typeof body.prompt === 'string'
        ? body.prompt.trim()
        : '';

  const orderedUserPrompt = [sharedContext, layer2, layer3].filter(Boolean).join('\n\n');

  const requestedThinking: 'off' | 'minimal' | 'low' | 'medium' | 'high' | 'on' =
    body.thinkingLevel &&
    ['off', 'minimal', 'low', 'medium', 'high', 'on'].includes(body.thinkingLevel)
      ? body.thinkingLevel
      : 'low';

  if (!orderedUserPrompt) {
    throw Object.assign(new Error('Dynamic prompt payload is required.'), { statusCode: 400 });
  }
  if (orderedUserPrompt.length > 120_000 || layer1.length > 80_000) {
    throw Object.assign(new Error('Prompt exceeds maximum allowed length.'), { statusCode: 400 });
  }

  const startedAt = Date.now();

  // =========================================================================
  // DEEPSEEK: Automatic 64-token disk prefix caching (measures prompt_cache_hit_tokens)
  // =========================================================================
  if (provider === 'deepseek') {
    const deepseekKey = process.env.DEEPSEEK_API_KEY;
    if (!deepseekKey) {
      throw Object.assign(
        new Error(
          'DEEPSEEK_API_KEY is not set on the server. Switch provider to Gemini in Settings or configure DEEPSEEK_API_KEY in your deployment environment.',
        ),
        { statusCode: 503 },
      );
    }

    const isDeepSeekThinkingOn = requestedThinking === 'on' || requestedThinking === 'high';
    const model =
      isDeepSeekThinkingOn || body.model === 'deepseek-reasoner'
        ? 'deepseek-reasoner'
        : 'deepseek-chat';

    const upstream = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${deepseekKey}`,
      },
      body: JSON.stringify({
        model,
        max_tokens: model === 'deepseek-reasoner' ? 16384 : 8192,
        messages: [
          ...(layer1 ? [{ role: 'system', content: layer1 }] : []),
          { role: 'user', content: orderedUserPrompt },
        ],
      }),
    });

    if (!upstream.ok) {
      const errText = await upstream.text();
      throw Object.assign(
        new Error(`DeepSeek upstream error (${upstream.status}): ${errText.slice(0, 240)}`),
        { statusCode: upstream.status },
      );
    }

    const json = (await upstream.json()) as {
      choices?: Array<{ message?: { content?: string }; finish_reason?: string }>;
      usage?: {
        prompt_tokens?: number;
        completion_tokens?: number;
        total_tokens?: number;
        prompt_cache_hit_tokens?: number;
        prompt_tokens_details?: { cached_tokens?: number };
      };
    };

    const text = json.choices?.[0]?.message?.content?.trim() ?? '';
    const inputTokens = json.usage?.prompt_tokens ?? estimateTokens(layer1 + orderedUserPrompt);
    const outputTokens = json.usage?.completion_tokens ?? estimateTokens(text);
    const cachedTokens =
      json.usage?.prompt_cache_hit_tokens ??
      json.usage?.prompt_tokens_details?.cached_tokens ??
      0;

    return {
      text,
      telemetry: {
        provider: 'deepseek',
        model,
        thinkingLevel: requestedThinking,
        inputTokens,
        outputTokens,
        cachedTokens,
        cacheMode: cachedTokens > 0 ? 'deepseek_disk' : 'none',
        totalTokens: json.usage?.total_tokens ?? inputTokens + outputTokens,
        latencyMs: Date.now() - startedAt,
        cacheHit: cachedTokens > 0,
        estimatedCostUsd: estimateCostUsd('deepseek', model, inputTokens, outputTokens, cachedTokens),
      },
    };
  }

  // =========================================================================
  // GEMINI: Optional Explicit Cache (>= 2,048 tok, 30-60m TTL) -> Implicit Cache fallback
  // =========================================================================
  const apiKey = getGeminiApiKey();
  const requestedModel = typeof body.model === 'string' ? body.model : 'gemini-helium';
  const model = ALLOWED_GEMINI_MODELS.has(requestedModel) ? requestedModel : 'gemini-helium';
  const safeThinking: 'minimal' | 'low' | 'medium' | 'high' =
    model === 'gemini-3.5-flash-lite' || requestedThinking === 'off'
      ? 'minimal'
      : requestedThinking === 'on'
        ? 'high'
        : requestedThinking;
  const thinkingBudgetMap: Record<'minimal' | 'low' | 'medium' | 'high', number> = {
    minimal: 256,
    low: 1024,
    medium: 4096,
    high: 8192,
  };

  const layer1EstTokens = estimateTokens(layer1);
  if (
    body.explicitCacheEnabled &&
    layer1 &&
    layer1EstTokens >= 2048
  ) {
    const providedHandle =
      typeof body.cachedContentName === 'string' && body.cachedContentName.startsWith('cachedContents/')
        ? body.cachedContentName
        : null;
    const cachedContentName =
      providedHandle ??
      (body.prefixCacheKey
        ? await tryGetOrCreateExplicitGeminiCache({
            apiKey,
            model,
            prefixCacheKey: body.prefixCacheKey,
            layer1FrozenPrefix: layer1,
            ttlMinutes: body.cacheTtlMinutes ?? 45,
          })
        : null);

    if (cachedContentName) {
      const explicitRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify({
            cachedContent: cachedContentName,
            contents: [{ role: 'user', parts: [{ text: orderedUserPrompt }] }],
            generationConfig: {
              thinkingConfig: { thinkingBudget: thinkingBudgetMap[safeThinking] },
            },
          }),
        },
      );

      if (explicitRes.ok) {
        const json = (await explicitRes.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          usageMetadata?: {
            promptTokenCount?: number;
            candidatesTokenCount?: number;
            cachedContentTokenCount?: number;
            totalTokenCount?: number;
          };
        };
        const text =
          json.candidates?.[0]?.content?.parts
            ?.map((p) => p.text ?? '')
            .join('')
            .trim() ?? '';
        if (text) {
          const inputTokens =
            json.usageMetadata?.promptTokenCount ?? estimateTokens(layer1 + orderedUserPrompt);
          const outputTokens = json.usageMetadata?.candidatesTokenCount ?? estimateTokens(text);
          const cachedTokens = json.usageMetadata?.cachedContentTokenCount ?? layer1EstTokens;

          return {
            text,
            telemetry: {
              provider: 'gemini',
              model,
              thinkingLevel: safeThinking,
              inputTokens,
              outputTokens,
              cachedTokens,
              cacheMode: 'explicit',
              cacheName: cachedContentName,
              totalTokens: json.usageMetadata?.totalTokenCount ?? inputTokens + outputTokens,
              latencyMs: Date.now() - startedAt,
              cacheHit: cachedTokens > 0,
              estimatedCostUsd: estimateCostUsd('gemini', model, inputTokens, outputTokens, cachedTokens),
            },
          };
        }
      } else {
        // Drop stale handle if upstream expired/evicted the cached content
        explicitCacheRegistry.delete(`${model}::${body.prefixCacheKey}`);
      }
    }
  }

  // Standard Gemini Interactions API (Implicit Prefix Caching with strict Layer 1 system_instruction)
  const ai = getGeminiClient();
  const interaction = await ai.interactions.create({
    model,
    input: orderedUserPrompt,
    system_instruction: layer1 || undefined,
    generation_config: {
      thinking_level: safeThinking,
    },
    store: false,
  });

  const text = interaction.output_text?.trim() ?? '';
  const usage = (
    interaction as unknown as {
      usage?: {
        total_input_tokens?: number;
        total_output_tokens?: number;
        total_cached_tokens?: number;
        cached_content_token_count?: number;
        cachedContentTokenCount?: number;
        total_tokens?: number;
      };
    }
  ).usage;

  const inputTokens = usage?.total_input_tokens ?? estimateTokens(layer1 + orderedUserPrompt);
  const outputTokens = usage?.total_output_tokens ?? estimateTokens(text);
  const cachedTokens =
    usage?.total_cached_tokens ??
    usage?.cached_content_token_count ??
    usage?.cachedContentTokenCount ??
    0;
  const totalTokens = usage?.total_tokens ?? inputTokens + outputTokens;

  return {
    text,
    telemetry: {
      provider: 'gemini',
      model,
      thinkingLevel: safeThinking,
      inputTokens,
      outputTokens,
      cachedTokens,
      cacheMode: cachedTokens > 0 ? 'implicit' : 'none',
      totalTokens,
      latencyMs: Date.now() - startedAt,
      cacheHit: cachedTokens > 0,
      estimatedCostUsd: estimateCostUsd('gemini', model, inputTokens, outputTokens, cachedTokens),
    },
  };
}

function writeSSEEvent(res: express.Response, event: Record<string, unknown>): void {
  res.write(`data: ${JSON.stringify(event)}\n\n`);
}

async function runAIStreamRequest(body: AIProxyRequestBody, res: express.Response): Promise<void> {
  const provider = body.provider === 'deepseek' ? 'deepseek' : 'gemini';

  const layer1 =
    typeof body.layer1FrozenPrefix === 'string' && body.layer1FrozenPrefix.trim().length > 0
      ? body.layer1FrozenPrefix.trim()
      : typeof body.systemInstruction === 'string'
        ? body.systemInstruction.trim()
        : '';
  const sharedContext =
    typeof body.sharedContextPrefix === 'string' ? body.sharedContextPrefix.trim() : '';
  const layer2 = typeof body.layer2RoleTone === 'string' ? body.layer2RoleTone.trim() : '';
  const layer3 =
    typeof body.layer3DynamicPayload === 'string' && body.layer3DynamicPayload.trim().length > 0
      ? body.layer3DynamicPayload.trim()
      : typeof body.prompt === 'string'
        ? body.prompt.trim()
        : '';

  const orderedUserPrompt = [sharedContext, layer2, layer3].filter(Boolean).join('\n\n');

  const requestedThinking: 'off' | 'minimal' | 'low' | 'medium' | 'high' | 'on' =
    body.thinkingLevel &&
    ['off', 'minimal', 'low', 'medium', 'high', 'on'].includes(body.thinkingLevel)
      ? body.thinkingLevel
      : 'low';

  if (!orderedUserPrompt) {
    throw Object.assign(new Error('Dynamic prompt payload is required.'), { statusCode: 400 });
  }
  if (orderedUserPrompt.length > 120_000 || layer1.length > 80_000) {
    throw Object.assign(new Error('Prompt exceeds maximum allowed length.'), { statusCode: 400 });
  }

  const startedAt = Date.now();
  const promptLengthText = layer1 + orderedUserPrompt;

  const initSSEHeaders = () => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
  };

  if (provider === 'deepseek') {
    const deepseekKey = process.env.DEEPSEEK_API_KEY;
    if (!deepseekKey) {
      throw Object.assign(
        new Error(
          'DEEPSEEK_API_KEY is not set on the server. Switch provider to Gemini in Settings or configure DEEPSEEK_API_KEY in your deployment environment.',
        ),
        { statusCode: 503 },
      );
    }

    const isDeepSeekThinkingOn = requestedThinking === 'on' || requestedThinking === 'high';
    const model =
      isDeepSeekThinkingOn || body.model === 'deepseek-reasoner'
        ? 'deepseek-reasoner'
        : 'deepseek-chat';

    const upstream = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${deepseekKey}`,
      },
      body: JSON.stringify({
        model,
        stream: true,
        stream_options: { include_usage: true },
        max_tokens: model === 'deepseek-reasoner' ? 16384 : 8192,
        messages: [
          ...(layer1 ? [{ role: 'system', content: layer1 }] : []),
          { role: 'user', content: orderedUserPrompt },
        ],
      }),
    });

    if (!upstream.ok) {
      const errText = await upstream.text();
      throw Object.assign(
        new Error(`DeepSeek upstream error (${upstream.status}): ${errText.slice(0, 240)}`),
        { statusCode: upstream.status },
      );
    }

    initSSEHeaders();
    const reader = upstream.body?.getReader();
    if (!reader) {
      writeSSEEvent(res, { type: 'error', error: 'Upstream stream body is empty.' });
      res.end();
      return;
    }

    const decoder = new TextDecoder();
    let buffer = '';
    let fullText = '';
    let fullThinking = '';
    let usage: {
      prompt_tokens?: number;
      completion_tokens?: number;
      total_tokens?: number;
      prompt_cache_hit_tokens?: number;
      prompt_tokens_details?: { cached_tokens?: number };
    } | undefined;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() ?? '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const payload = line.slice(5).trim();
          if (!payload || payload === '[DONE]') continue;
          try {
            const parsed = JSON.parse(payload) as {
              choices?: Array<{
                delta?: { content?: string; reasoning_content?: string };
                finish_reason?: string | null;
              }>;
              usage?: typeof usage;
            };
            const delta = parsed.choices?.[0]?.delta;
            if (delta?.reasoning_content) {
              fullThinking += delta.reasoning_content;
              writeSSEEvent(res, { type: 'thinking', delta: delta.reasoning_content });
            }
            if (delta?.content) {
              fullText += delta.content;
              writeSSEEvent(res, { type: 'text', delta: delta.content });
            }
            if (parsed.usage) {
              usage = parsed.usage;
            }
          } catch {
            // Ignore partial/malformed SSE lines
          }
        }
      }

      const inputTokens = usage?.prompt_tokens ?? estimateTokens(promptLengthText);
      const outputTokens = usage?.completion_tokens ?? estimateTokens(fullText + fullThinking);
      const cachedTokens =
        usage?.prompt_cache_hit_tokens ?? usage?.prompt_tokens_details?.cached_tokens ?? 0;

      writeSSEEvent(res, {
        type: 'done',
        text: fullText.trim(),
        ...(fullThinking ? { thinking: fullThinking.trim() } : {}),
        telemetry: {
          provider: 'deepseek',
          model,
          thinkingLevel: requestedThinking,
          inputTokens,
          outputTokens,
          cachedTokens,
          cacheMode: cachedTokens > 0 ? 'deepseek_disk' : 'none',
          totalTokens: usage?.total_tokens ?? inputTokens + outputTokens,
          latencyMs: Date.now() - startedAt,
          cacheHit: cachedTokens > 0,
          estimatedCostUsd: estimateCostUsd('deepseek', model, inputTokens, outputTokens, cachedTokens),
        },
      });
    } catch (err) {
      writeSSEEvent(res, {
        type: 'error',
        error: err instanceof Error ? err.message : 'DeepSeek streaming error.',
      });
    } finally {
      reader.releaseLock();
      res.end();
    }
    return;
  }

  // Gemini SSE Streaming via streamGenerateContent?alt=sse
  const apiKey = getGeminiApiKey();
  const requestedModel = typeof body.model === 'string' ? body.model : 'gemini-helium';
  const model = ALLOWED_GEMINI_MODELS.has(requestedModel) ? requestedModel : 'gemini-helium';
  const safeThinking: 'minimal' | 'low' | 'medium' | 'high' =
    model === 'gemini-3.5-flash-lite' || requestedThinking === 'off'
      ? 'minimal'
      : requestedThinking === 'on'
        ? 'high'
        : requestedThinking;
  const thinkingBudgetMap: Record<'minimal' | 'low' | 'medium' | 'high', number> = {
    minimal: 256,
    low: 1024,
    medium: 4096,
    high: 8192,
  };
  const thinkingBudget = thinkingBudgetMap[safeThinking];

  let upstream: Response | null = null;
  let cacheMode: 'explicit' | 'implicit' = 'implicit';
  let usedCacheName: string | undefined;
  const layer1EstTokens = estimateTokens(layer1);

  if (body.explicitCacheEnabled && layer1 && layer1EstTokens >= 2048) {
    const providedHandle =
      typeof body.cachedContentName === 'string' && body.cachedContentName.startsWith('cachedContents/')
        ? body.cachedContentName
        : null;
    const cachedContentName =
      providedHandle ??
      (body.prefixCacheKey
        ? await tryGetOrCreateExplicitGeminiCache({
            apiKey,
            model,
            prefixCacheKey: body.prefixCacheKey,
            layer1FrozenPrefix: layer1,
            ttlMinutes: body.cacheTtlMinutes ?? 45,
          })
        : null);

    if (cachedContentName) {
      const explicitRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify({
            cachedContent: cachedContentName,
            contents: [{ role: 'user', parts: [{ text: orderedUserPrompt }] }],
            generationConfig: {
              thinkingConfig: {
                thinkingBudget,
                ...(thinkingBudget > 0 ? { includeThoughts: true } : {}),
              },
            },
          }),
        },
      );
      if (explicitRes.ok) {
        upstream = explicitRes;
        cacheMode = 'explicit';
        usedCacheName = cachedContentName;
      } else if (body.prefixCacheKey) {
        explicitCacheRegistry.delete(`${model}::${body.prefixCacheKey}`);
      }
    }
  }

  if (!upstream) {
    upstream = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          ...(layer1 ? { systemInstruction: { parts: [{ text: layer1 }] } } : {}),
          contents: [{ role: 'user', parts: [{ text: orderedUserPrompt }] }],
          generationConfig: {
            thinkingConfig: {
              thinkingBudget,
              ...(thinkingBudget > 0 ? { includeThoughts: true } : {}),
            },
          },
        }),
      },
    );
  }

  if (!upstream.ok) {
    const errText = await upstream.text();
    throw Object.assign(
      new Error(`Gemini upstream error (${upstream.status}): ${errText.slice(0, 240)}`),
      { statusCode: upstream.status },
    );
  }

  initSSEHeaders();
  const reader = upstream.body?.getReader();
  if (!reader) {
    writeSSEEvent(res, { type: 'error', error: 'Upstream stream body is empty.' });
    res.end();
    return;
  }

  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';
  let fullThinking = '';
  let usageMetadata: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    cachedContentTokenCount?: number;
    totalTokenCount?: number;
  } | undefined;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        try {
          const parsed = JSON.parse(payload) as {
            candidates?: Array<{
              content?: { parts?: Array<{ text?: string; thought?: boolean }> };
            }>;
            usageMetadata?: typeof usageMetadata;
          };
          const parts = parsed.candidates?.[0]?.content?.parts ?? [];
          for (const part of parts) {
            if (!part.text) continue;
            if (part.thought) {
              fullThinking += part.text;
              writeSSEEvent(res, { type: 'thinking', delta: part.text });
            } else {
              fullText += part.text;
              writeSSEEvent(res, { type: 'text', delta: part.text });
            }
          }
          if (parsed.usageMetadata) {
            usageMetadata = parsed.usageMetadata;
          }
        } catch {
          // Ignore partial/malformed SSE lines
        }
      }
    }

    const inputTokens = usageMetadata?.promptTokenCount ?? estimateTokens(promptLengthText);
    const outputTokens =
      usageMetadata?.candidatesTokenCount ?? estimateTokens(fullText + fullThinking);
    const cachedTokens =
      usageMetadata?.cachedContentTokenCount ?? (cacheMode === 'explicit' ? layer1EstTokens : 0);

    writeSSEEvent(res, {
      type: 'done',
      text: fullText.trim(),
      ...(fullThinking ? { thinking: fullThinking.trim() } : {}),
      telemetry: {
        provider: 'gemini',
        model,
        thinkingLevel: safeThinking,
        inputTokens,
        outputTokens,
        cachedTokens,
        cacheMode:
          cacheMode === 'explicit' ? 'explicit' : cachedTokens > 0 ? 'implicit' : 'none',
        ...(usedCacheName ? { cacheName: usedCacheName } : {}),
        totalTokens: usageMetadata?.totalTokenCount ?? inputTokens + outputTokens,
        latencyMs: Date.now() - startedAt,
        cacheHit: cachedTokens > 0,
        estimatedCostUsd: estimateCostUsd('gemini', model, inputTokens, outputTokens, cachedTokens),
      },
    });
  } catch (err) {
    writeSSEEvent(res, {
      type: 'error',
      error: err instanceof Error ? err.message : 'Gemini streaming error.',
    });
  } finally {
    reader.releaseLock();
    res.end();
  }
}

const EXPRESS_STEP_KEYS = [
  'step1_outline',
  'step2_outline_audit',
  'step3_draft',
  'step4_logic_audit',
  'step5_style_audit',
  'step6_patch',
  'step7_lockin',
] as const;

function timingSafeEqualExpress(a: string, b: string): boolean {
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i += 1) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));
  // Return structured JSON 400 on malformed JSON bodies instead of Express default HTML stack traces
  app.use(
    (
      err: Error & { status?: number; type?: string },
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction,
    ) => {
      if (err && (err.type === 'entity.parse.failed' || err.status === 400)) {
        res.status(400).json({ error: 'Invalid JSON request body.' });
        return;
      }
      next(err);
    },
  );

  const isExpressPinConfigured = () =>
    Boolean(process.env.APP_ACCESS_PIN && process.env.APP_ACCESS_PIN.trim().length > 0);

  const verifyExpressPin = (req: express.Request): boolean => {
    const expected = process.env.APP_ACCESS_PIN?.trim() ?? '';
    if (!expected) return true;
    const provided = (req.header('X-App-Pin') ?? '').trim();
    return timingSafeEqualExpress(provided, expected);
  };

  const getHealthPayload = (req: express.Request) => ({
    ok: true,
    runtime: 'local-express',
    pinRequired: isExpressPinConfigured(),
    pinValid: verifyExpressPin(req),
    providers: {
      gemini: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
      deepseek: Boolean(process.env.DEEPSEEK_API_KEY),
    },
    explicitCacheEntries: explicitCacheRegistry.size,
  });

  app.get('/api/health', (req, res) => {
    res.json(getHealthPayload(req));
  });

  app.get('/api/ai-proxy', (req, res) => {
    res.json(getHealthPayload(req));
  });

  app.post('/api/ai-proxy', async (req, res) => {
    if (!verifyExpressPin(req)) {
      res.status(401).json({ error: 'Invalid or missing X-App-Pin header.', code: 'PIN_REQUIRED' });
      return;
    }
    try {
      const body = req.body as AIProxyRequestBody;
      if (body?.stream === true) {
        await runAIStreamRequest(body, res);
        return;
      }
      const result = await runAIRequest(body);
      res.json(result);
    } catch (err) {
      if (res.headersSent) {
        writeSSEEvent(res, {
          type: 'error',
          error: err instanceof Error ? err.message : 'AI proxy streaming failed.',
        });
        res.end();
        return;
      }
      const error = err as Error & { statusCode?: number; status?: number };
      const status = error.statusCode || error.status || 500;
      res.status(status).json({
        error: error.message || 'AI proxy request failed.',
      });
    }
  });

  app.post('/api/pipeline-worker', async (req, res) => {
    const expectedWebhookSecret = process.env.PIPELINE_WEBHOOK_SECRET?.trim() ?? '';
    if (expectedWebhookSecret) {
      const providedWebhookSecret = (req.header('X-Pipeline-Secret') ?? '').trim();
      if (!timingSafeEqualExpress(providedWebhookSecret, expectedWebhookSecret)) {
        res.status(401).json({ error: 'Unauthorized pipeline webhook call.' });
        return;
      }
    }
    if (!verifyExpressPin(req)) {
      res.status(401).json({ error: 'Invalid or missing X-App-Pin header.', code: 'PIN_REQUIRED' });
      return;
    }
    try {
      const {
        runId,
        stepNumber,
        ...proxyArgs
      } = req.body as AIProxyRequestBody & {
        runId?: string;
        stepNumber?: number;
      };

      if (
        !runId ||
        typeof runId !== 'string' ||
        !runId.trim() ||
        typeof stepNumber !== 'number' ||
        !Number.isInteger(stepNumber) ||
        stepNumber < 1 ||
        stepNumber > 7
      ) {
        res.status(400).json({ error: 'Valid runId and integer stepNumber (1-7) are required.' });
        return;
      }

      const result = await runAIRequest(proxyArgs);
      const nextStepKey = stepNumber < 7 ? EXPRESS_STEP_KEYS[stepNumber] : null;

      res.json({
        ok: true,
        runId,
        stepNumber,
        stepKey: proxyArgs.stepKey ?? EXPRESS_STEP_KEYS[stepNumber - 1],
        nextStep: stepNumber < 7 ? stepNumber + 1 : null,
        nextStepKey,
        text: result.text,
        telemetry: result.telemetry,
        processedBy: 'pipeline-worker',
        completedAt: new Date().toISOString(),
      });
    } catch (err) {
      const error = err as Error & { statusCode?: number; status?: number };
      const status = error.statusCode || error.status || 500;
      res.status(status).json({
        error: error.message || 'Pipeline worker execution failed.',
      });
    }
  });

  const ALLOWED_DRIVE_ACTIONS = new Set([
    'ping',
    'list_files',
    'read_doc_markdown',
    'read_batch_markdown',
    'save_backup',
  ]);
  const ALLOWED_DRIVE_HOSTS = new Set(['script.google.com', 'script.googleusercontent.com']);
  const isAllowedDriveUrl = (rawUrl: string): boolean => {
    try {
      const parsed = new URL(rawUrl.trim());
      return (
        parsed.protocol === 'https:' &&
        ALLOWED_DRIVE_HOSTS.has(parsed.hostname.toLowerCase()) &&
        parsed.pathname.startsWith('/macros/')
      );
    } catch {
      return false;
    }
  };

  app.get('/api/drive-sync', (req, res) => {
    res.json({
      ok: true,
      runtime: 'local-express',
      configured: Boolean(process.env.DRIVE_BRIDGE_URL?.trim()),
      hasServerSecret: Boolean(process.env.DRIVE_BRIDGE_SECRET?.trim()),
      pinRequired: isExpressPinConfigured(),
      pinValid: verifyExpressPin(req),
    });
  });

  app.post('/api/drive-sync', async (req, res) => {
    if (!verifyExpressPin(req)) {
      res.status(401).json({ error: 'Invalid or missing X-App-Pin header.', code: 'PIN_REQUIRED' });
      return;
    }

    const body = (req.body ?? {}) as {
      action?: string;
      bridgeUrl?: string;
      bridgeSecret?: string;
      folderId?: string;
      query?: string;
      fileId?: string;
      fileIds?: string[];
      filename?: string;
      content?: string;
      mimeType?: string;
      overwrite?: boolean;
    };

    if (!body.action || !ALLOWED_DRIVE_ACTIONS.has(body.action)) {
      res.status(400).json({
        ok: false,
        error:
          'Invalid action. Supported actions: ping, list_files, read_doc_markdown, read_batch_markdown, save_backup.',
      });
      return;
    }

    const targetUrl = body.bridgeUrl?.trim() || process.env.DRIVE_BRIDGE_URL?.trim() || '';
    const secret = body.bridgeSecret?.trim() || process.env.DRIVE_BRIDGE_SECRET?.trim() || '';
    if (!targetUrl || !isAllowedDriveUrl(targetUrl)) {
      res.status(400).json({
        ok: false,
        error:
          'Invalid or missing Drive Bridge URL. Must be an HTTPS Google Apps Script URL (https://script.google.com/macros/...).',
      });
      return;
    }
    if (!secret) {
      res.status(400).json({
        ok: false,
        error: 'Missing BRIDGE_SECRET (set in Settings or server env DRIVE_BRIDGE_SECRET).',
      });
      return;
    }
    if (body.action === 'read_doc_markdown' && !body.fileId?.trim()) {
      res.status(400).json({ ok: false, error: 'Missing required field: fileId.' });
      return;
    }
    if (
      body.action === 'read_batch_markdown' &&
      (!Array.isArray(body.fileIds) ||
        body.fileIds.filter((id) => typeof id === 'string' && id.trim()).length === 0)
    ) {
      res.status(400).json({ ok: false, error: 'Missing required field: fileIds (non-empty array).' });
      return;
    }
    if (
      body.action === 'save_backup' &&
      (!body.filename?.trim() || typeof body.content !== 'string' || !body.content)
    ) {
      res.status(400).json({ ok: false, error: 'Missing required fields: filename and content.' });
      return;
    }

    try {
      const cleanFileIds = Array.isArray(body.fileIds)
        ? body.fileIds.filter((id) => typeof id === 'string' && id.trim()).slice(0, 20)
        : undefined;
      const upstreamRes = await fetch(targetUrl, {
        method: 'POST',
        redirect: 'follow',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          action: body.action,
          secret,
          ...(body.folderId?.trim() ? { folderId: body.folderId.trim() } : {}),
          ...(body.query?.trim() ? { query: body.query.trim() } : {}),
          ...(body.fileId?.trim() ? { fileId: body.fileId.trim() } : {}),
          ...(cleanFileIds && cleanFileIds.length > 0 ? { fileIds: cleanFileIds } : {}),
          ...(body.filename?.trim() ? { filename: body.filename.trim() } : {}),
          ...(typeof body.content === 'string' ? { content: body.content } : {}),
          ...(body.mimeType?.trim() ? { mimeType: body.mimeType.trim() } : {}),
          ...(body.overwrite !== undefined ? { overwrite: Boolean(body.overwrite) } : {}),
        }),
      });
      const rawText = (await upstreamRes.text()).trim();
      if (!rawText || rawText.startsWith('<')) {
        res.status(502).json({
          ok: false,
          error:
            'Google Apps Script returned HTML instead of JSON. Check Web App deployment settings.',
        });
        return;
      }
      const parsed = JSON.parse(rawText) as { ok?: boolean; code?: string; error?: string };
      if (!upstreamRes.ok || parsed.ok === false) {
        const status = parsed.code === 'UNAUTHORIZED' ? 401 : upstreamRes.ok ? 502 : upstreamRes.status;
        res.status(status).json({
          ok: false,
          code: parsed.code,
          error: parsed.error || `Apps Script Bridge error (HTTP ${upstreamRes.status}).`,
        });
        return;
      }
      res.json(parsed);
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: `Failed to reach Google Apps Script Bridge: ${
          err instanceof Error ? err.message : String(err)
        }`,
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`NovelForge Mobile server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start NovelForge server:', err);
  process.exit(1);
});
