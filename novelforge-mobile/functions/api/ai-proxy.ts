/**
 * Cloudflare Pages Function — /functions/api/ai-proxy.ts
 * Dual-provider proxy enforcing Section 4.1 strict 3-layer prefix ordering:
 * - Gemini: Implicit caching + optional Explicit Cache (cachedContents, TTL 30-60m for >= 2,048 tok prefixes)
 * - DeepSeek: Automatic 64-token disk prefix caching (measures prompt_cache_hit_tokens)
 */

export interface CloudflareEnv {
  GEMINI_API_KEY?: string;
  DEEPSEEK_API_KEY?: string;
  OPENAI_API_KEY?: string;
  ANTHROPIC_API_KEY?: string;
  APP_ACCESS_PIN?: string;
}

import { estimateTokensAccurate } from '../../src/utils/tokenCounter';
import {
  ALLOWED_GEMINI_MODELS,
  DEFAULT_ANTHROPIC_MODEL,
  DEFAULT_OPENAI_MODEL,
  estimateProxyCostUsd as estimateCostUsd,
  mapGeminiThinkingBudget as mapThinkingBudget,
  resolveDeepSeekParams,
  sanitizeCustomModelId,
  timingSafeEqualStrings,
  type ProxyThinkingLevel,
} from '../../src/utils/aiProxyShared';

export { resolveDeepSeekParams, timingSafeEqualStrings };

/**
 * Returns true when APP_ACCESS_PIN is configured to a non-empty secret.
 */
export function isPinConfigured(env: { APP_ACCESS_PIN?: string }): boolean {
  return Boolean(env.APP_ACCESS_PIN && env.APP_ACCESS_PIN.trim().length > 0);
}

/**
 * Constant-time comparison of a provided PIN string against APP_ACCESS_PIN.
 * Returns true when no PIN is configured.
 */
export function verifyPinValue(
  provided: string | undefined,
  env: { APP_ACCESS_PIN?: string },
): boolean {
  const expected = env.APP_ACCESS_PIN?.trim() ?? '';
  if (!expected) return true;
  return timingSafeEqualStrings((provided ?? '').trim(), expected);
}

/**
 * Constant-time comparison of the X-App-Pin header against APP_ACCESS_PIN.
 * Returns true when no PIN is configured.
 */
export function verifyAppPin(request: Request, env: { APP_ACCESS_PIN?: string }): boolean {
  return verifyPinValue(request.headers.get('X-App-Pin') ?? undefined, env);
}

interface PagesContext {
  request: Request;
  env: CloudflareEnv;
}

export interface ProxyPayload {
  provider?: 'gemini' | 'deepseek' | 'openai' | 'anthropic';
  model?: string;
  thinkingLevel?: ProxyThinkingLevel;
  layer1FrozenPrefix?: string;
  sharedContextPrefix?: string;
  layer2RoleTone?: string;
  layer3DynamicPayload?: string;
  prefixCacheKey?: string;
  explicitCacheEnabled?: boolean;
  cacheTtlMinutes?: number;
  cachedContentName?: string;
  systemInstruction?: string;
  prompt?: string;
  stream?: boolean;
}

// Isolate-scoped Explicit Cache registry (prefixCacheKey + model -> Gemini cachedContents name)
const explicitCacheRegistry = new Map<string, { name: string; expiresAt: number }>();

/**
 * Returns the number of cached Gemini explicit context entries currently tracked in memory.
 */
export function getExplicitCacheSize(): number {
  return explicitCacheRegistry.size;
}

function isGeminiConfigured(env: CloudflareEnv): boolean {
  return Boolean(env.GEMINI_API_KEY && env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY');
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}

function createSSEResponse(stream: ReadableStream<Uint8Array>): Response {
  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}

function encodeSSEEvent(event: Record<string, unknown>): Uint8Array {
  return new TextEncoder().encode(`data: ${JSON.stringify(event)}\n\n`);
}

function createDeepSeekSSEStream(params: {
  upstream: Response;
  provider?: 'deepseek' | 'openai';
  model: string;
  requestedThinking: ProxyThinkingLevel;
  startedAt: number;
  promptLengthText: string;
}): ReadableStream<Uint8Array> {
  const streamProvider = params.provider ?? 'deepseek';
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const reader = params.upstream.body?.getReader();
      if (!reader) {
        controller.enqueue(encodeSSEEvent({ type: 'error', error: 'Upstream stream body is empty.' }));
        controller.close();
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
                controller.enqueue(
                  encodeSSEEvent({ type: 'thinking', delta: delta.reasoning_content }),
                );
              }
              if (delta?.content) {
                fullText += delta.content;
                controller.enqueue(encodeSSEEvent({ type: 'text', delta: delta.content }));
              }
              if (parsed.usage) {
                usage = parsed.usage;
              }
            } catch {
              // Ignore malformed partial SSE frames
            }
          }
        }

        const hasApiUsage = typeof usage?.prompt_tokens === 'number';
        const inputTokens =
          usage?.prompt_tokens ?? estimateTokensAccurate(params.promptLengthText, 'deepseek');
        const outputTokens =
          usage?.completion_tokens ??
          estimateTokensAccurate(fullText + fullThinking, 'deepseek');
        const cachedTokens =
          usage?.prompt_cache_hit_tokens ?? usage?.prompt_tokens_details?.cached_tokens ?? 0;

        controller.enqueue(
          encodeSSEEvent({
            type: 'done',
            text: fullText.trim(),
            ...(fullThinking ? { thinking: fullThinking.trim() } : {}),
            telemetry: {
              provider: streamProvider,
              model: params.model,
              thinkingLevel: params.requestedThinking,
              inputTokens,
              outputTokens,
              cachedTokens,
              cacheMode:
                cachedTokens > 0
                  ? streamProvider === 'openai'
                    ? 'openai_auto'
                    : 'deepseek_disk'
                  : 'none',
              totalTokens: usage?.total_tokens ?? inputTokens + outputTokens,
              latencyMs: Date.now() - params.startedAt,
              cacheHit: cachedTokens > 0,
              estimatedCostUsd: estimateCostUsd(
                streamProvider,
                params.model,
                inputTokens,
                outputTokens,
                cachedTokens,
              ),
              tokenSource: hasApiUsage ? 'api' : 'estimated',
            },
          }),
        );
      } catch (err) {
        controller.enqueue(
          encodeSSEEvent({
            type: 'error',
            error:
              err instanceof Error
                ? err.message
                : `${streamProvider === 'openai' ? 'OpenAI' : 'DeepSeek'} streaming error.`,
          }),
        );
      } finally {
        reader.releaseLock();
        controller.close();
      }
    },
  });
}

function createAnthropicSSEStream(params: {
  upstream: Response;
  model: string;
  requestedThinking: ProxyThinkingLevel;
  startedAt: number;
  promptLengthText: string;
}): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const reader = params.upstream.body?.getReader();
      if (!reader) {
        controller.enqueue(encodeSSEEvent({ type: 'error', error: 'Upstream stream body is empty.' }));
        controller.close();
        return;
      }
      const decoder = new TextDecoder();
      let buffer = '';
      let fullText = '';
      let fullThinking = '';
      let apiInputTokens: number | undefined;
      let apiOutputTokens: number | undefined;
      let apiCachedTokens = 0;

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
                type?: string;
                message?: {
                  usage?: {
                    input_tokens?: number;
                    cache_read_input_tokens?: number;
                    output_tokens?: number;
                  };
                };
                delta?: {
                  type?: string;
                  text?: string;
                  thinking?: string;
                };
                usage?: {
                  output_tokens?: number;
                };
              };

              if (parsed.type === 'message_start' && parsed.message?.usage) {
                if (typeof parsed.message.usage.input_tokens === 'number') {
                  apiInputTokens = parsed.message.usage.input_tokens;
                }
                if (typeof parsed.message.usage.cache_read_input_tokens === 'number') {
                  apiCachedTokens = parsed.message.usage.cache_read_input_tokens;
                }
                if (typeof parsed.message.usage.output_tokens === 'number') {
                  apiOutputTokens = parsed.message.usage.output_tokens;
                }
              } else if (parsed.type === 'content_block_delta' && parsed.delta) {
                if (parsed.delta.type === 'thinking_delta' && parsed.delta.thinking) {
                  fullThinking += parsed.delta.thinking;
                  controller.enqueue(
                    encodeSSEEvent({ type: 'thinking', delta: parsed.delta.thinking }),
                  );
                } else if (parsed.delta.type === 'text_delta' && parsed.delta.text) {
                  fullText += parsed.delta.text;
                  controller.enqueue(
                    encodeSSEEvent({ type: 'text', delta: parsed.delta.text }),
                  );
                }
              } else if (parsed.type === 'message_delta' && typeof parsed.usage?.output_tokens === 'number') {
                apiOutputTokens = parsed.usage.output_tokens;
              }
            } catch {
              // Ignore malformed partial SSE frames
            }
          }
        }

        const hasApiUsage = typeof apiInputTokens === 'number';
        const inputTokens =
          (apiInputTokens ?? estimateTokensAccurate(params.promptLengthText, 'deepseek')) +
          (hasApiUsage ? apiCachedTokens : 0);
        const outputTokens =
          apiOutputTokens ?? estimateTokensAccurate(fullText + fullThinking, 'deepseek');

        controller.enqueue(
          encodeSSEEvent({
            type: 'done',
            text: fullText.trim(),
            ...(fullThinking ? { thinking: fullThinking.trim() } : {}),
            telemetry: {
              provider: 'anthropic',
              model: params.model,
              thinkingLevel: params.requestedThinking,
              inputTokens,
              outputTokens,
              cachedTokens: apiCachedTokens,
              cacheMode: apiCachedTokens > 0 ? 'anthropic_ephemeral' : 'none',
              totalTokens: inputTokens + outputTokens,
              latencyMs: Date.now() - params.startedAt,
              cacheHit: apiCachedTokens > 0,
              estimatedCostUsd: estimateCostUsd(
                'anthropic',
                params.model,
                inputTokens,
                outputTokens,
                apiCachedTokens,
              ),
              tokenSource: hasApiUsage ? 'api' : 'estimated',
            },
          }),
        );
      } catch (err) {
        controller.enqueue(
          encodeSSEEvent({
            type: 'error',
            error: err instanceof Error ? err.message : 'Anthropic streaming error.',
          }),
        );
      } finally {
        reader.releaseLock();
        controller.close();
      }
    },
  });
}

function createGeminiSSEStream(params: {
  upstream: Response;
  model: string;
  safeThinking: 'minimal' | 'low' | 'medium' | 'high';
  cacheMode: 'explicit' | 'implicit';
  cacheName?: string;
  fallbackCachedTokens?: number;
  startedAt: number;
  promptLengthText: string;
}): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const reader = params.upstream.body?.getReader();
      if (!reader) {
        controller.enqueue(encodeSSEEvent({ type: 'error', error: 'Upstream stream body is empty.' }));
        controller.close();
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
                  controller.enqueue(encodeSSEEvent({ type: 'thinking', delta: part.text }));
                } else {
                  fullText += part.text;
                  controller.enqueue(encodeSSEEvent({ type: 'text', delta: part.text }));
                }
              }
              if (parsed.usageMetadata) {
                usageMetadata = parsed.usageMetadata;
              }
            } catch {
              // Ignore malformed partial SSE frames
            }
          }
        }

        const hasApiUsage = typeof usageMetadata?.promptTokenCount === 'number';
        const inputTokens =
          usageMetadata?.promptTokenCount ??
          estimateTokensAccurate(params.promptLengthText, 'gemini');
        const outputTokens =
          usageMetadata?.candidatesTokenCount ??
          estimateTokensAccurate(fullText + fullThinking, 'gemini');
        const cachedTokens =
          usageMetadata?.cachedContentTokenCount ?? params.fallbackCachedTokens ?? 0;

        controller.enqueue(
          encodeSSEEvent({
            type: 'done',
            text: fullText.trim(),
            ...(fullThinking ? { thinking: fullThinking.trim() } : {}),
            telemetry: {
              provider: 'gemini',
              model: params.model,
              thinkingLevel: params.safeThinking,
              inputTokens,
              outputTokens,
              cachedTokens,
              cacheMode:
                params.cacheMode === 'explicit'
                  ? 'explicit'
                  : cachedTokens > 0
                    ? 'implicit'
                    : 'none',
              ...(params.cacheName ? { cacheName: params.cacheName } : {}),
              totalTokens: usageMetadata?.totalTokenCount ?? inputTokens + outputTokens,
              latencyMs: Date.now() - params.startedAt,
              cacheHit: cachedTokens > 0,
              estimatedCostUsd: estimateCostUsd(
                'gemini',
                params.model,
                inputTokens,
                outputTokens,
                cachedTokens,
              ),
              tokenSource: hasApiUsage ? 'api' : 'estimated',
            },
          }),
        );
      } catch (err) {
        controller.enqueue(
          encodeSSEEvent({
            type: 'error',
            error: err instanceof Error ? err.message : 'Gemini streaming error.',
          }),
        );
      } finally {
        reader.releaseLock();
        controller.close();
      }
    },
  });
}

async function tryGetOrCreateExplicitGeminiCache(params: {
  apiKey: string;
  model: string;
  prefixCacheKey?: string;
  layer1FrozenPrefix: string;
  ttlMinutes: number;
}): Promise<string | null> {
  const registryKey = params.prefixCacheKey ? `${params.model}::${params.prefixCacheKey}` : null;
  if (registryKey) {
    const existing = explicitCacheRegistry.get(registryKey);
    if (existing && existing.expiresAt > Date.now() + 30_000) {
      return existing.name;
    }
  }

  const clampedMinutes = Math.max(30, Math.min(60, Math.round(params.ttlMinutes || 45)));
  const ttlSeconds = clampedMinutes * 60;

  try {
    const createCacheRes = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/cachedContents',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': params.apiKey },
        body: JSON.stringify({
          model: `models/${params.model}`,
          systemInstruction: { parts: [{ text: params.layer1FrozenPrefix }] },
          ttl: `${ttlSeconds}s`,
        }),
      },
    );
    if (!createCacheRes.ok) return null;
    const created = (await createCacheRes.json()) as { name?: string };
    if (!created.name) return null;

    if (registryKey) {
      explicitCacheRegistry.set(registryKey, {
        name: created.name,
        expiresAt: Date.now() + ttlSeconds * 1000,
      });
    }
    return created.name;
  } catch {
    return null;
  }
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  return jsonResponse({
    ok: true,
    runtime: 'cloudflare-pages-functions',
    pinRequired: isPinConfigured(context.env),
    pinValid: verifyAppPin(context.request, context.env),
    providers: {
      gemini: isGeminiConfigured(context.env),
      deepseek: Boolean(context.env.DEEPSEEK_API_KEY),
      openai: Boolean(context.env.OPENAI_API_KEY),
      anthropic: Boolean(context.env.ANTHROPIC_API_KEY),
    },
    explicitCacheEntries: explicitCacheRegistry.size,
  });
}

export async function executeAIProxy(body: ProxyPayload, env: CloudflareEnv): Promise<Response> {
  const startedAt = Date.now();
  const provider: 'gemini' | 'deepseek' | 'openai' | 'anthropic' =
    body.provider === 'deepseek' || body.provider === 'openai' || body.provider === 'anthropic'
      ? body.provider
      : 'gemini';
  const requestedThinking: ProxyThinkingLevel =
    body.thinkingLevel &&
    ['off', 'minimal', 'low', 'medium', 'high', 'max', 'on'].includes(body.thinkingLevel)
      ? body.thinkingLevel
      : 'low';

  const layer1 =
    typeof body.layer1FrozenPrefix === 'string' && body.layer1FrozenPrefix.trim()
      ? body.layer1FrozenPrefix.trim()
      : typeof body.systemInstruction === 'string'
        ? body.systemInstruction.trim()
        : '';
  const sharedContext =
    typeof body.sharedContextPrefix === 'string' ? body.sharedContextPrefix.trim() : '';
  const layer2 = typeof body.layer2RoleTone === 'string' ? body.layer2RoleTone.trim() : '';
  const layer3 =
    typeof body.layer3DynamicPayload === 'string' && body.layer3DynamicPayload.trim()
      ? body.layer3DynamicPayload.trim()
      : typeof body.prompt === 'string'
        ? body.prompt.trim()
        : '';

  const orderedUserPrompt = [sharedContext, layer2, layer3].filter(Boolean).join('\n\n');

  if (!orderedUserPrompt) {
    return jsonResponse({ error: 'Prompt payload is required.' }, 400);
  }
  if (orderedUserPrompt.length > 200_000 || layer1.length > 80_000) {
    return jsonResponse({ error: 'Prompt exceeds maximum allowed length.' }, 400);
  }

  if (provider === 'openai') {
    const apiKey = env.OPENAI_API_KEY;
    if (!apiKey) {
      return jsonResponse({ error: 'OPENAI_API_KEY is not configured in Cloudflare Pages.' }, 503);
    }

    const model = sanitizeCustomModelId(body.model, DEFAULT_OPENAI_MODEL);
    const wantStream = body.stream === true;
    const isReasoningModel = /^gpt-5/i.test(model);
    const openAiReasoningEffort =
      isReasoningModel && requestedThinking !== 'off'
        ? requestedThinking === 'minimal' || requestedThinking === 'low'
          ? 'low'
          : requestedThinking === 'high' || requestedThinking === 'max' || requestedThinking === 'on'
            ? 'high'
            : 'medium'
        : undefined;
    const upstream = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        ...(openAiReasoningEffort ? { reasoning_effort: openAiReasoningEffort } : {}),
        ...(body.prefixCacheKey ? { prompt_cache_key: body.prefixCacheKey } : {}),
        ...(wantStream
          ? { stream: true, stream_options: { include_usage: true } }
          : {}),
        messages: [
          ...(layer1 ? [{ role: 'system', content: layer1 }] : []),
          { role: 'user', content: orderedUserPrompt },
        ],
      }),
    });

    if (!upstream.ok) {
      const errText = await upstream.text();
      return jsonResponse(
        { error: `OpenAI error (${upstream.status}): ${errText.slice(0, 240)}` },
        upstream.status,
      );
    }

    if (wantStream) {
      return createSSEResponse(
        createDeepSeekSSEStream({
          upstream,
          provider: 'openai',
          model,
          requestedThinking,
          startedAt,
          promptLengthText: layer1 + orderedUserPrompt,
        }),
      );
    }

    const json = (await upstream.json()) as {
      choices?: Array<{ message?: { content?: string }; finish_reason?: string }>;
      usage?: {
        prompt_tokens?: number;
        completion_tokens?: number;
        total_tokens?: number;
        prompt_tokens_details?: { cached_tokens?: number };
      };
    };

    const text = json.choices?.[0]?.message?.content?.trim() ?? '';
    const hasApiUsage = typeof json.usage?.prompt_tokens === 'number';
    const inputTokens =
      json.usage?.prompt_tokens ?? estimateTokensAccurate(layer1 + orderedUserPrompt, 'deepseek');
    const outputTokens =
      json.usage?.completion_tokens ?? estimateTokensAccurate(text, 'deepseek');
    const cachedTokens = json.usage?.prompt_tokens_details?.cached_tokens ?? 0;

    return jsonResponse({
      text,
      telemetry: {
        provider: 'openai',
        model,
        thinkingLevel: requestedThinking,
        inputTokens,
        outputTokens,
        cachedTokens,
        cacheMode: cachedTokens > 0 ? 'openai_auto' : 'none',
        totalTokens: json.usage?.total_tokens ?? inputTokens + outputTokens,
        latencyMs: Date.now() - startedAt,
        cacheHit: cachedTokens > 0,
        estimatedCostUsd: estimateCostUsd('openai', model, inputTokens, outputTokens, cachedTokens),
        tokenSource: hasApiUsage ? 'api' : 'estimated',
      },
    });
  }

  if (provider === 'anthropic') {
    const apiKey = env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      return jsonResponse(
        { error: 'ANTHROPIC_API_KEY is not configured in Cloudflare Pages.' },
        503,
      );
    }

    const model = sanitizeCustomModelId(body.model, DEFAULT_ANTHROPIC_MODEL);
    const wantStream = body.stream === true;
    const supportsAnthropicThinking =
      requestedThinking !== 'off' && !/haiku/i.test(model);
    const anthropicBudgetTokens = supportsAnthropicThinking
      ? requestedThinking === 'minimal' || requestedThinking === 'low'
        ? 1024
        : requestedThinking === 'high' || requestedThinking === 'max' || requestedThinking === 'on'
          ? 8192
          : 4096
      : undefined;
    const upstream = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        max_tokens: anthropicBudgetTokens ? 16384 : 8192,
        ...(anthropicBudgetTokens
          ? { thinking: { type: 'enabled', budget_tokens: anthropicBudgetTokens } }
          : {}),
        ...(layer1
          ? {
              system: [
                {
                  type: 'text',
                  text: layer1,
                  cache_control: { type: 'ephemeral' },
                },
              ],
            }
          : {}),
        messages: [{ role: 'user', content: orderedUserPrompt }],
        ...(wantStream ? { stream: true } : {}),
      }),
    });

    if (!upstream.ok) {
      const errText = await upstream.text();
      return jsonResponse(
        { error: `Anthropic error (${upstream.status}): ${errText.slice(0, 240)}` },
        upstream.status,
      );
    }

    if (wantStream) {
      return createSSEResponse(
        createAnthropicSSEStream({
          upstream,
          model,
          requestedThinking,
          startedAt,
          promptLengthText: layer1 + orderedUserPrompt,
        }),
      );
    }

    const json = (await upstream.json()) as {
      content?: Array<{ type?: string; text?: string; thinking?: string }>;
      usage?: {
        input_tokens?: number;
        output_tokens?: number;
        cache_read_input_tokens?: number;
      };
    };

    const blocks = json.content ?? [];
    let textAcc = '';
    let thinkingAcc = '';
    for (const block of blocks) {
      if (block.type === 'thinking' && block.thinking) {
        thinkingAcc += block.thinking;
      } else if (block.type === 'text' && block.text) {
        textAcc += block.text;
      }
    }
    const text = textAcc.trim();
    const thinking = thinkingAcc.trim();
    const hasApiUsage = typeof json.usage?.input_tokens === 'number';
    const cachedTokens = json.usage?.cache_read_input_tokens ?? 0;
    const inputTokens =
      (json.usage?.input_tokens ?? estimateTokensAccurate(layer1 + orderedUserPrompt, 'deepseek')) +
      (hasApiUsage ? cachedTokens : 0);
    const outputTokens =
      json.usage?.output_tokens ?? estimateTokensAccurate(text + thinking, 'deepseek');

    return jsonResponse({
      text,
      ...(thinking ? { thinking } : {}),
      telemetry: {
        provider: 'anthropic',
        model,
        thinkingLevel: requestedThinking,
        inputTokens,
        outputTokens,
        cachedTokens,
        cacheMode: cachedTokens > 0 ? 'anthropic_ephemeral' : 'none',
        totalTokens: inputTokens + outputTokens,
        latencyMs: Date.now() - startedAt,
        cacheHit: cachedTokens > 0,
        estimatedCostUsd: estimateCostUsd(
          'anthropic',
          model,
          inputTokens,
          outputTokens,
          cachedTokens,
        ),
        tokenSource: hasApiUsage ? 'api' : 'estimated',
      },
    });
  }

  if (provider === 'deepseek') {
    const apiKey = env.DEEPSEEK_API_KEY;
    if (!apiKey) {
      return jsonResponse({ error: 'DEEPSEEK_API_KEY is not configured in Cloudflare Pages.' }, 503);
    }

    const dsParams = resolveDeepSeekParams(body.model, body.thinkingLevel);

    const wantStream = body.stream === true;
    const upstream = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: dsParams.model,
        max_tokens: dsParams.max_tokens,
        thinking: dsParams.thinking,
        ...(dsParams.reasoning_effort ? { reasoning_effort: dsParams.reasoning_effort } : {}),
        ...(wantStream
          ? { stream: true, stream_options: { include_usage: true } }
          : {}),
        messages: [
          ...(layer1 ? [{ role: 'system', content: layer1 }] : []),
          { role: 'user', content: orderedUserPrompt },
        ],
      }),
    });

    if (!upstream.ok) {
      const errText = await upstream.text();
      return jsonResponse(
        { error: `DeepSeek error (${upstream.status}): ${errText.slice(0, 240)}` },
        upstream.status,
      );
    }

    if (wantStream) {
      return createSSEResponse(
        createDeepSeekSSEStream({
          upstream,
          model: dsParams.model,
          requestedThinking: dsParams.normalizedThinking,
          startedAt,
          promptLengthText: layer1 + orderedUserPrompt,
        }),
      );
    }

    const json = (await upstream.json()) as {
      choices?: Array<{
        message?: { content?: string; reasoning_content?: string };
        finish_reason?: string;
      }>;
      usage?: {
        prompt_tokens?: number;
        completion_tokens?: number;
        total_tokens?: number;
        prompt_cache_hit_tokens?: number;
        prompt_tokens_details?: { cached_tokens?: number };
      };
    };

    const text = json.choices?.[0]?.message?.content?.trim() ?? '';
    const thinking = json.choices?.[0]?.message?.reasoning_content?.trim() ?? '';
    const hasApiUsage = typeof json.usage?.prompt_tokens === 'number';
    const inputTokens =
      json.usage?.prompt_tokens ?? estimateTokensAccurate(layer1 + orderedUserPrompt, 'deepseek');
    const outputTokens =
      json.usage?.completion_tokens ?? estimateTokensAccurate(text + thinking, 'deepseek');
    const cachedTokens =
      json.usage?.prompt_cache_hit_tokens ??
      json.usage?.prompt_tokens_details?.cached_tokens ??
      0;

    return jsonResponse({
      text,
      ...(thinking ? { thinking } : {}),
      telemetry: {
        provider: 'deepseek',
        model: dsParams.model,
        thinkingLevel: dsParams.normalizedThinking,
        inputTokens,
        outputTokens,
        cachedTokens,
        cacheMode: cachedTokens > 0 ? 'deepseek_disk' : 'none',
        totalTokens: json.usage?.total_tokens ?? inputTokens + outputTokens,
        latencyMs: Date.now() - startedAt,
        cacheHit: cachedTokens > 0,
        estimatedCostUsd: estimateCostUsd(
          'deepseek',
          dsParams.model,
          inputTokens,
          outputTokens,
          cachedTokens,
        ),
        tokenSource: hasApiUsage ? 'api' : 'estimated',
      },
    });
  }

  if (!isGeminiConfigured(env)) {
    return jsonResponse({ error: 'GEMINI_API_KEY is not configured in Cloudflare Pages.' }, 503);
  }
  const geminiKey = env.GEMINI_API_KEY as string;

  const model = body.model && ALLOWED_GEMINI_MODELS.has(body.model) ? body.model : 'gemini-helium';
  const safeThinking: 'minimal' | 'low' | 'medium' | 'high' =
    model === 'gemini-3.5-flash-lite' || requestedThinking === 'off'
      ? 'minimal'
      : requestedThinking === 'on' || requestedThinking === 'max'
        ? 'high'
        : requestedThinking;

  // Optional Gemini Explicit Cache when Layer 1 >= 2,048 tokens
  const layer1EstTokens = estimateTokensAccurate(layer1, 'gemini');
  if (body.explicitCacheEnabled && layer1 && layer1EstTokens >= 2048) {
    try {
      const providedHandle =
        typeof body.cachedContentName === 'string' && body.cachedContentName.startsWith('cachedContents/')
          ? body.cachedContentName
          : null;
      const cachedName =
        providedHandle ??
        (await tryGetOrCreateExplicitGeminiCache({
          apiKey: geminiKey,
          model,
          prefixCacheKey: body.prefixCacheKey,
          layer1FrozenPrefix: layer1,
          ttlMinutes: body.cacheTtlMinutes ?? 45,
        }));
      if (cachedName) {
        const thinkingBudget = mapThinkingBudget(safeThinking);
        const wantStream = body.stream === true;
        const geminiAction = wantStream ? 'streamGenerateContent?alt=sse' : 'generateContent';
        const genRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:${geminiAction}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey },
            body: JSON.stringify({
              cachedContent: cachedName,
              contents: [{ role: 'user', parts: [{ text: orderedUserPrompt }] }],
              ...(thinkingBudget !== undefined
                ? {
                    generationConfig: {
                      thinkingConfig: {
                        thinkingBudget,
                        ...(wantStream && thinkingBudget > 0 ? { includeThoughts: true } : {}),
                      },
                    },
                  }
                : {}),
            }),
          },
        );
        if (genRes.ok) {
          if (wantStream) {
            return createSSEResponse(
              createGeminiSSEStream({
                upstream: genRes,
                model,
                safeThinking,
                cacheMode: 'explicit',
                cacheName: cachedName,
                fallbackCachedTokens: layer1EstTokens,
                startedAt,
                promptLengthText: layer1 + orderedUserPrompt,
              }),
            );
          }
          const genJson = (await genRes.json()) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
            usageMetadata?: {
              promptTokenCount?: number;
              candidatesTokenCount?: number;
              cachedContentTokenCount?: number;
              totalTokenCount?: number;
            };
          };
          const text =
            genJson.candidates?.[0]?.content?.parts
              ?.map((p) => p.text ?? '')
              .join('')
              .trim() ?? '';
          const hasApiUsage = typeof genJson.usageMetadata?.promptTokenCount === 'number';
          const inputTokens =
            genJson.usageMetadata?.promptTokenCount ??
            estimateTokensAccurate(layer1 + orderedUserPrompt, 'gemini');
          const outputTokens =
            genJson.usageMetadata?.candidatesTokenCount ??
            estimateTokensAccurate(text, 'gemini');
          const cachedTokens =
            genJson.usageMetadata?.cachedContentTokenCount ?? layer1EstTokens;
          return jsonResponse({
            text,
            telemetry: {
              provider: 'gemini',
              model,
              thinkingLevel: safeThinking,
              inputTokens,
              outputTokens,
              cachedTokens,
              cacheMode: 'explicit',
              cacheName: cachedName,
              totalTokens: genJson.usageMetadata?.totalTokenCount ?? inputTokens + outputTokens,
              latencyMs: Date.now() - startedAt,
              cacheHit: cachedTokens > 0,
              estimatedCostUsd: estimateCostUsd('gemini', model, inputTokens, outputTokens, cachedTokens),
              tokenSource: hasApiUsage ? 'api' : 'estimated',
            },
          });
        } else if (body.prefixCacheKey) {
          // Drop stale handle if upstream expired/evicted the cached content
          explicitCacheRegistry.delete(`${model}::${body.prefixCacheKey}`);
        }
      }
    } catch {
      // Fall through cleanly to Implicit Prefix Caching
    }
  }

  if (body.stream === true) {
    const thinkingBudget = mapThinkingBudget(safeThinking);
    const streamEndpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`;
    const upstream = await fetch(streamEndpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': geminiKey,
      },
      body: JSON.stringify({
        ...(layer1 ? { systemInstruction: { parts: [{ text: layer1 }] } } : {}),
        contents: [{ role: 'user', parts: [{ text: orderedUserPrompt }] }],
        ...(thinkingBudget !== undefined
          ? {
              generationConfig: {
                thinkingConfig: {
                  thinkingBudget,
                  ...(thinkingBudget > 0 ? { includeThoughts: true } : {}),
                },
              },
            }
          : {}),
      }),
    });

    if (!upstream.ok) {
      const errText = await upstream.text();
      return jsonResponse(
        { error: `Gemini error (${upstream.status}): ${errText.slice(0, 240)}` },
        upstream.status,
      );
    }

    return createSSEResponse(
      createGeminiSSEStream({
        upstream,
        model,
        safeThinking,
        cacheMode: 'implicit',
        startedAt,
        promptLengthText: layer1 + orderedUserPrompt,
      }),
    );
  }

  const thinkingBudget = mapThinkingBudget(safeThinking);
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const upstream = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': geminiKey,
    },
    body: JSON.stringify({
      ...(layer1 ? { systemInstruction: { parts: [{ text: layer1 }] } } : {}),
      contents: [{ role: 'user', parts: [{ text: orderedUserPrompt }] }],
      ...(thinkingBudget !== undefined
        ? {
            generationConfig: {
              thinkingConfig: {
                thinkingBudget,
                ...(thinkingBudget > 0 ? { includeThoughts: true } : {}),
              },
            },
          }
        : {}),
    }),
  });

  if (!upstream.ok) {
    const errText = await upstream.text();
    return jsonResponse(
      { error: `Gemini error (${upstream.status}): ${errText.slice(0, 240)}` },
      upstream.status,
    );
  }

  const json = (await upstream.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string; thought?: boolean }> };
    }>;
    usageMetadata?: {
      promptTokenCount?: number;
      candidatesTokenCount?: number;
      cachedContentTokenCount?: number;
      totalTokenCount?: number;
    };
  };

  const parts = json.candidates?.[0]?.content?.parts ?? [];
  let textAcc = '';
  let thinkingAcc = '';
  for (const part of parts) {
    if (!part.text) continue;
    if (part.thought) {
      thinkingAcc += part.text;
    } else {
      textAcc += part.text;
    }
  }
  const text = textAcc.trim();
  const thinking = thinkingAcc.trim();
  const hasApiUsage = typeof json.usageMetadata?.promptTokenCount === 'number';
  const inputTokens =
    json.usageMetadata?.promptTokenCount ??
    estimateTokensAccurate(layer1 + orderedUserPrompt, 'gemini');
  const outputTokens =
    json.usageMetadata?.candidatesTokenCount ??
    estimateTokensAccurate(text + thinking, 'gemini');
  const cachedTokens = json.usageMetadata?.cachedContentTokenCount ?? 0;

  return jsonResponse({
    text,
    ...(thinking ? { thinking } : {}),
    telemetry: {
      provider: 'gemini',
      model,
      thinkingLevel: safeThinking,
      inputTokens,
      outputTokens,
      cachedTokens,
      cacheMode: cachedTokens > 0 ? 'implicit' : 'none',
      totalTokens: json.usageMetadata?.totalTokenCount ?? inputTokens + outputTokens,
      latencyMs: Date.now() - startedAt,
      cacheHit: cachedTokens > 0,
      estimatedCostUsd: estimateCostUsd('gemini', model, inputTokens, outputTokens, cachedTokens),
      tokenSource: hasApiUsage ? 'api' : 'estimated',
    },
  });
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  if (!verifyAppPin(context.request, context.env)) {
    return jsonResponse(
      { error: 'Invalid or missing X-App-Pin header.', code: 'PIN_REQUIRED' },
      401,
    );
  }

  let body: ProxyPayload;
  try {
    body = (await context.request.json()) as ProxyPayload;
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body.' }, 400);
  }

  return executeAIProxy(body, context.env);
}
