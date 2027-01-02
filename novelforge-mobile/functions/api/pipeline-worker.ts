/**
 * Cloudflare Pages Function — /functions/api/pipeline-worker.ts
 * Background pipeline step executor compatible with serverless queue webhooks
 * (Upstash QStash / Inngest / Cloudflare Queues) so locking a phone screen
 * never aborts an active 7-step generation run.
 */

import {
  executeAIProxy,
  isPinConfigured,
  timingSafeEqualStrings,
  verifyAppPin,
} from './ai-proxy';

interface WorkerEnv {
  GEMINI_API_KEY?: string;
  DEEPSEEK_API_KEY?: string;
  OPENAI_API_KEY?: string;
  ANTHROPIC_API_KEY?: string;
  APP_ACCESS_PIN?: string;
  PIPELINE_WEBHOOK_SECRET?: string;
  QSTASH_TOKEN?: string;
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
}

interface WorkerContext {
  request: Request;
  env: WorkerEnv;
}

interface WorkerPayload {
  runId: string;
  stepNumber: number;
  provider?: 'gemini' | 'deepseek' | 'openai' | 'anthropic';
  model?: string;
  thinkingLevel?: 'off' | 'minimal' | 'low' | 'medium' | 'high' | 'max' | 'on';
  layer1FrozenPrefix?: string;
  sharedContextPrefix?: string;
  layer2RoleTone?: string;
  layer3DynamicPayload?: string;
  prefixCacheKey?: string;
  explicitCacheEnabled?: boolean;
  cacheTtlMinutes?: number;
  systemInstruction?: string;
  prompt?: string;
  stepKey?: string;
  callbackUrl?: string;
}

export const STEP_KEYS = [
  'step1_outline',
  'step2_outline_audit',
  'step3_draft',
  'step4_logic_audit',
  'step5_style_audit',
  'step6_patch',
  'step7_lockin',
] as const;

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}

export async function onRequestGet(context: WorkerContext): Promise<Response> {
  return jsonResponse({
    ok: true,
    runtime: 'cloudflare-pages-functions',
    worker: 'pipeline-worker',
    pinRequired: isPinConfigured(context.env),
    pinValid: verifyAppPin(context.request, context.env),
    supabaseConfigured: Boolean(context.env.SUPABASE_URL && context.env.SUPABASE_SERVICE_ROLE_KEY),
    webhookProtected: Boolean(context.env.PIPELINE_WEBHOOK_SECRET),
  });
}

export async function onRequestPost(context: WorkerContext): Promise<Response> {
  const expectedSecret = context.env.PIPELINE_WEBHOOK_SECRET?.trim() ?? '';
  if (expectedSecret) {
    const provided = context.request.headers.get('X-Pipeline-Secret')?.trim() ?? '';
    if (!timingSafeEqualStrings(provided, expectedSecret)) {
      return jsonResponse({ error: 'Unauthorized pipeline webhook call.' }, 401);
    }
  }

  if (!verifyAppPin(context.request, context.env)) {
    return jsonResponse(
      { error: 'Invalid or missing X-App-Pin header.', code: 'PIN_REQUIRED' },
      401,
    );
  }

  let payload: WorkerPayload;
  try {
    payload = (await context.request.json()) as WorkerPayload;
  } catch {
    return jsonResponse({ error: 'Invalid JSON payload.' }, 400);
  }

  const hasPrompt = Boolean(
    payload.prompt?.trim() ||
      payload.sharedContextPrefix?.trim() ||
      payload.layer3DynamicPayload?.trim() ||
      payload.layer2RoleTone?.trim(),
  );
  if (
    !payload.runId ||
    typeof payload.runId !== 'string' ||
    !payload.runId.trim() ||
    typeof payload.stepNumber !== 'number' ||
    !Number.isInteger(payload.stepNumber) ||
    payload.stepNumber < 1 ||
    payload.stepNumber > 7 ||
    !hasPrompt
  ) {
    return jsonResponse(
      { error: 'Missing required runId, integer stepNumber (1-7), or prompt payload.' },
      400,
    );
  }

  // Call executeAIProxy directly in-process to avoid Cloudflare self-subrequest failures/loops
  const proxyRes = await executeAIProxy(
    {
      provider: payload.provider ?? 'gemini',
      model: payload.model,
      thinkingLevel: payload.thinkingLevel,
      layer1FrozenPrefix: payload.layer1FrozenPrefix ?? payload.systemInstruction ?? '',
      sharedContextPrefix: payload.sharedContextPrefix ?? '',
      layer2RoleTone: payload.layer2RoleTone ?? '',
      layer3DynamicPayload: payload.layer3DynamicPayload ?? payload.prompt ?? '',
      prefixCacheKey: payload.prefixCacheKey,
      explicitCacheEnabled: payload.explicitCacheEnabled,
      cacheTtlMinutes: payload.cacheTtlMinutes,
      cachedContentName: (payload as { cachedContentName?: string }).cachedContentName,
    },
    {
      GEMINI_API_KEY: context.env.GEMINI_API_KEY,
      DEEPSEEK_API_KEY: context.env.DEEPSEEK_API_KEY,
      OPENAI_API_KEY: context.env.OPENAI_API_KEY,
      ANTHROPIC_API_KEY: context.env.ANTHROPIC_API_KEY,
    },
  );

  if (!proxyRes.ok) {
    const errText = await proxyRes.text();
    return jsonResponse({ error: `Worker AI proxy failed: ${errText}` }, proxyRes.status);
  }

  const aiResult = (await proxyRes.json()) as {
    text: string;
    thinking?: string;
    telemetry: {
      provider: 'gemini' | 'deepseek' | 'openai' | 'anthropic';
      model: string;
      thinkingLevel?: 'off' | 'minimal' | 'low' | 'medium' | 'high' | 'max' | 'on';
      inputTokens: number;
      outputTokens: number;
      cachedTokens: number;
      cacheMode?:
        | 'explicit'
        | 'implicit'
        | 'deepseek_disk'
        | 'openai_auto'
        | 'anthropic_ephemeral'
        | 'none';
      cacheName?: string;
      totalTokens: number;
      latencyMs: number;
      cacheHit: boolean;
      estimatedCostUsd?: number;
    };
  };

  const completedAt = new Date().toISOString();
  const currentStepKey = payload.stepKey ?? STEP_KEYS[payload.stepNumber - 1];
  const nextStepKey = payload.stepNumber < 7 ? STEP_KEYS[payload.stepNumber] : 'step7_lockin';
  let checkpointWarning: string | undefined;

  // Persist checkpoint progression (including checkpoint_data & step_logs) to Supabase if configured
  if (context.env.SUPABASE_URL && context.env.SUPABASE_SERVICE_ROLE_KEY) {
    const baseUrl = context.env.SUPABASE_URL.replace(/\/+$/, '');
    const authHeaders = {
      'Content-Type': 'application/json',
      apikey: context.env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${context.env.SUPABASE_SERVICE_ROLE_KEY}`,
    };
    try {
      let existingCheckpoint: Record<string, unknown> = {};
      let existingLogs: Array<Record<string, unknown>> = [];
      const getRes = await fetch(
        `${baseUrl}/rest/v1/pipeline_runs?id=eq.${encodeURIComponent(payload.runId)}&select=checkpoint_data,step_logs`,
        { headers: authHeaders },
      );
      if (getRes.ok) {
        const rows = (await getRes.json()) as Array<{
          checkpoint_data?: Record<string, unknown>;
          step_logs?: Array<Record<string, unknown>>;
        }>;
        if (rows[0]?.checkpoint_data && typeof rows[0].checkpoint_data === 'object') {
          existingCheckpoint = rows[0].checkpoint_data;
        }
        if (Array.isArray(rows[0]?.step_logs)) {
          existingLogs = rows[0].step_logs;
        }
      }

      const prevOutputs =
        existingCheckpoint.step_outputs && typeof existingCheckpoint.step_outputs === 'object'
          ? (existingCheckpoint.step_outputs as Record<string, string>)
          : {};
      const prevStatuses =
        existingCheckpoint.step_statuses && typeof existingCheckpoint.step_statuses === 'object'
          ? (existingCheckpoint.step_statuses as Record<string, string>)
          : {};

      const nextLogEntry = {
        step: currentStepKey,
        provider: aiResult.telemetry.provider,
        model: aiResult.telemetry.model,
        thinking: aiResult.telemetry.thinkingLevel ?? payload.thinkingLevel ?? 'low',
        input_tokens: aiResult.telemetry.inputTokens,
        cached_tokens: aiResult.telemetry.cachedTokens,
        cache_hit_pct:
          aiResult.telemetry.inputTokens > 0
            ? Math.min(
                100,
                Math.round((aiResult.telemetry.cachedTokens / aiResult.telemetry.inputTokens) * 100),
              )
            : 0,
        cache_mode: aiResult.telemetry.cacheMode ?? 'none',
        output_tokens: aiResult.telemetry.outputTokens,
        est_cost_usd: aiResult.telemetry.estimatedCostUsd ?? 0,
        duration_ms: aiResult.telemetry.latencyMs,
        completed_at: completedAt,
      };

      const patchRes = await fetch(
        `${baseUrl}/rest/v1/pipeline_runs?id=eq.${encodeURIComponent(payload.runId)}`,
        {
          method: 'PATCH',
          headers: authHeaders,
          body: JSON.stringify({
            current_step: nextStepKey,
            status: payload.stepNumber === 7 ? 'completed' : 'paused_checkpoint',
            checkpoint_data: {
              ...existingCheckpoint,
              step_outputs: { ...prevOutputs, [currentStepKey]: aiResult.text },
              step_statuses: { ...prevStatuses, [currentStepKey]: 'completed' },
            },
            step_logs: [
              ...existingLogs.filter((l) => l.step !== currentStepKey),
              nextLogEntry,
            ],
            updated_at: completedAt,
          }),
        },
      );
      if (!patchRes.ok) {
        const errBody = await patchRes.text();
        checkpointWarning = `Supabase checkpoint PATCH failed (${patchRes.status}): ${errBody.slice(0, 180)}`;
      }
    } catch (err) {
      checkpointWarning = `Supabase checkpoint PATCH error: ${err instanceof Error ? err.message : String(err)}`;
    }
  }

  return jsonResponse({
    ok: true,
    runId: payload.runId,
    stepNumber: payload.stepNumber,
    stepKey: payload.stepKey ?? STEP_KEYS[payload.stepNumber - 1],
    nextStep: payload.stepNumber < 7 ? payload.stepNumber + 1 : null,
    nextStepKey: payload.stepNumber < 7 ? nextStepKey : null,
    text: aiResult.text,
    ...(aiResult.thinking ? { thinking: aiResult.thinking } : {}),
    telemetry: aiResult.telemetry,
    processedBy: 'cloudflare-pipeline-worker',
    completedAt,
    ...(checkpointWarning ? { checkpointWarning } : {}),
  });
}
