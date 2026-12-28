/**
 * Cloudflare Pages Function — /functions/api/ai-proxy.ts
 * Dual-provider proxy enforcing Section 4.1 strict 3-layer prefix ordering:
 * - Gemini: Implicit caching + optional Explicit Cache (cachedContents, TTL 30-60m for >= 2,048 tok prefixes)
 * - DeepSeek: Automatic 64-token disk prefix caching (measures prompt_cache_hit_tokens)
 */

export interface CloudflareEnv {
  GEMINI_API_KEY?: string;
  DEEPSEEK_API_KEY?: string;
  APP_ACCESS_PIN?: string;
}

/**
 * Returns true when APP_ACCESS_PIN is configured to a non-empty secret.
 */
export function isPinConfigured(env: { APP_ACCESS_PIN?: string }): boolean {
  return Boolean(env.APP_ACCESS_PIN && env.APP_ACCESS_PIN.trim().length > 0);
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

/**
 * Constant-time comparison of the X-App-Pin header against APP_ACCESS_PIN.
 * Returns true when no PIN is configured.
 */
export function verifyAppPin(request: Request, env: { APP_ACCESS_PIN?: string }): boolean {
  const expected = env.APP_ACCESS_PIN?.trim() ?? '';
  if (!expected) return true;
  const provided = request.headers.get('X-App-Pin')?.trim() ?? '';
  return timingSafeEqualStrings(provided, expected);
}

interface PagesContext {
  request: Request;
  env: CloudflareEnv;
}

export interface ProxyPayload {
  provider?: 'gemini' | 'deepseek';
  model?: string;
  thinkingLevel?: 'off' | 'minimal' | 'low' | 'medium' | 'high' | 'on';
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
    (
      (uncached * rates.input + cachedTokens * rates.cached + outputTokens * rates.output) /
      1_000_000
    ).toFixed(6),
  );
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
  model: string;
  requestedThinking: 'off' | 'minimal' | 'low' | 'medium' | 'high' | 'on';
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

        const inputTokens = usage?.prompt_tokens ?? estimateTokens(params.promptLengthText);
        const outputTokens =
          usage?.completion_tokens ?? estimateTokens(fullText + fullThinking);
        const cachedTokens =
          usage?.prompt_cache_hit_tokens ?? usage?.prompt_tokens_details?.cached_tokens ?? 0;

        controller.enqueue(
          encodeSSEEvent({
            type: 'done',
            text: fullText.trim(),
            ...(fullThinking ? { thinking: fullThinking.trim() } : {}),
            telemetry: {
              provider: 'deepseek',
              model: params.model,
              thinkingLevel: params.requestedThinking,
              inputTokens,
              outputTokens,
              cachedTokens,
              cacheMode: cachedTokens > 0 ? 'deepseek_disk' : 'none',
              totalTokens: usage?.total_tokens ?? inputTokens + outputTokens,
              latencyMs: Date.now() - params.startedAt,
              cacheHit: cachedTokens > 0,
              estimatedCostUsd: estimateCostUsd(
                'deepseek',
                params.model,
                inputTokens,
                outputTokens,
                cachedTokens,
              ),
            },
          }),
        );
      } catch (err) {
        controller.enqueue(
          encodeSSEEvent({
            type: 'error',
            error: err instanceof Error ? err.message : 'DeepSeek streaming error.',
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

        const inputTokens =
          usageMetadata?.promptTokenCount ?? estimateTokens(params.promptLengthText);
        const outputTokens =
          usageMetadata?.candidatesTokenCount ?? estimateTokens(fullText + fullThinking);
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

function mapThinkingBudget(level?: ProxyPayload['thinkingLevel']): number | undefined {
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
      return 8192;
    default:
      return undefined;
  }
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
    },
    explicitCacheEntries: explicitCacheRegistry.size,
  });
}

export async function executeAIProxy(body: ProxyPayload, env: CloudflareEnv): Promise<Response> {
  const startedAt = Date.now();
  const provider = body.provider === 'deepseek' ? 'deepseek' : 'gemini';
  const requestedThinking: 'off' | 'minimal' | 'low' | 'medium' | 'high' | 'on' =
    body.thinkingLevel &&
    ['off', 'minimal', 'low', 'medium', 'high', 'on'].includes(body.thinkingLevel)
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
  if (orderedUserPrompt.length > 120_000 || layer1.length > 80_000) {
    return jsonResponse({ error: 'Prompt exceeds maximum allowed length.' }, 400);
  }

  if (provider === 'deepseek') {
    const apiKey = env.DEEPSEEK_API_KEY;
    if (!apiKey) {
      return jsonResponse({ error: 'DEEPSEEK_API_KEY is not configured in Cloudflare Pages.' }, 503);
    }

    const isDeepSeekThinkingOn = requestedThinking === 'on' || requestedThinking === 'high';
    const model =
      isDeepSeekThinkingOn || body.model === 'deepseek-reasoner'
        ? 'deepseek-reasoner'
        : 'deepseek-chat';

    const wantStream = body.stream === true;
    const upstream = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        max_tokens: model === 'deepseek-reasoner' ? 16384 : 8192,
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

    return jsonResponse({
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
    });
  }

  if (!isGeminiConfigured(env)) {
    return jsonResponse({ error: 'GEMINI_API_KEY is not configured in Cloudflare Pages.' }, 503);
  }
  const geminiKey = env.GEMINI_API_KEY as string;

  const allowedModels = new Set(['gemini-helium', 'gemini-3.5-flash-lite']);
  const model = body.model && allowedModels.has(body.model) ? body.model : 'gemini-helium';
  const safeThinking: 'minimal' | 'low' | 'medium' | 'high' =
    model === 'gemini-3.5-flash-lite' || requestedThinking === 'off'
      ? 'minimal'
      : requestedThinking === 'on'
        ? 'high'
        : requestedThinking;

  // Optional Gemini Explicit Cache when Layer 1 >= 2,048 tokens
  const layer1EstTokens = estimateTokens(layer1);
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
          if (text) {
            const inputTokens =
              genJson.usageMetadata?.promptTokenCount ?? estimateTokens(layer1 + orderedUserPrompt);
            const outputTokens =
              genJson.usageMetadata?.candidatesTokenCount ?? estimateTokens(text);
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
              },
            });
          }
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

  const endpoint = 'https://generativelanguage.googleapis.com/v1beta/interactions';
  const upstream = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': geminiKey,
    },
    body: JSON.stringify({
      model,
      input: orderedUserPrompt,
      system_instruction: layer1 || undefined,
      generation_config: { thinking_level: safeThinking },
      store: false,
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
    output_text?: string;
    outputs?: Array<{ text?: string }>;
    usage?: {
      total_input_tokens?: number;
      total_output_tokens?: number;
      total_cached_tokens?: number;
      cachedContentTokenCount?: number;
      total_tokens?: number;
    };
  };

  const text = (json.output_text ?? json.outputs?.map((o) => o.text ?? '').join('') ?? '').trim();
  const inputTokens = json.usage?.total_input_tokens ?? estimateTokens(layer1 + orderedUserPrompt);
  const outputTokens = json.usage?.total_output_tokens ?? estimateTokens(text);
  const cachedTokens =
    json.usage?.total_cached_tokens ?? json.usage?.cachedContentTokenCount ?? 0;

  return jsonResponse({
    text,
    telemetry: {
      provider: 'gemini',
      model,
      thinkingLevel: safeThinking,
      inputTokens,
      outputTokens,
      cachedTokens,
      cacheMode: cachedTokens > 0 ? 'implicit' : 'none',
      totalTokens: json.usage?.total_tokens ?? inputTokens + outputTokens,
      latencyMs: Date.now() - startedAt,
      cacheHit: cachedTokens > 0,
      estimatedCostUsd: estimateCostUsd('gemini', model, inputTokens, outputTokens, cachedTokens),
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
