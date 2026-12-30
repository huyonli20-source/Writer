/**
 * Cloudflare Pages Function — /functions/api/health.ts
 * Lightweight health endpoint mirroring local Express /api/health
 * and Cloudflare Pages /api/ai-proxy GET checks.
 */

import { isPinConfigured, verifyAppPin } from './ai-proxy';

interface HealthEnv {
  GEMINI_API_KEY?: string;
  DEEPSEEK_API_KEY?: string;
  OPENAI_API_KEY?: string;
  ANTHROPIC_API_KEY?: string;
  APP_ACCESS_PIN?: string;
}

interface HealthContext {
  request: Request;
  env: HealthEnv;
}

export async function onRequestGet(context: HealthContext): Promise<Response> {
  const geminiReady = Boolean(
    context.env.GEMINI_API_KEY && context.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY',
  );
  const deepseekReady = Boolean(context.env.DEEPSEEK_API_KEY);
  const openaiReady = Boolean(context.env.OPENAI_API_KEY);
  const anthropicReady = Boolean(context.env.ANTHROPIC_API_KEY);

  return new Response(
    JSON.stringify({
      ok: true,
      runtime: 'cloudflare-pages-functions',
      pinRequired: isPinConfigured(context.env),
      pinValid: verifyAppPin(context.request, context.env),
      providers: {
        gemini: geminiReady,
        deepseek: deepseekReady,
        openai: openaiReady,
        anthropic: anthropicReady,
      },
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
      },
    },
  );
}
