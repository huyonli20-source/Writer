/**
 * Cloudflare Workers entrypoint for NovelForge Mobile (Workers + Static Assets).
 * Routes /api/* to the existing Cloudflare Functions handlers while serving
 * the Vite SPA bundle from ./dist via the ASSETS binding.
 *
 * Having a Worker entrypoint unlocks "Runtime variables and secrets" in
 * Cloudflare Workers Settings (DEEPSEEK_API_KEY, GEMINI_API_KEY, APP_ACCESS_PIN, etc.).
 */

import {
  onRequestGet as aiProxyGet,
  onRequestPost as aiProxyPost,
  type CloudflareEnv,
} from './functions/api/ai-proxy';
import { onRequestGet as healthGet } from './functions/api/health';
import {
  onRequestGet as pipelineWorkerGet,
  onRequestPost as pipelineWorkerPost,
} from './functions/api/pipeline-worker';
import {
  onRequestGet as driveSyncGet,
  onRequestPost as driveSyncPost,
  type DriveSyncEnv,
} from './functions/api/drive-sync';

interface AssetsFetcher {
  fetch(request: Request): Promise<Response>;
}

export interface NovelForgeWorkerEnv extends CloudflareEnv, DriveSyncEnv {
  ASSETS?: AssetsFetcher;
  PIPELINE_WEBHOOK_SECRET?: string;
  QSTASH_TOKEN?: string;
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
}

function methodNotAllowed(): Response {
  return new Response(JSON.stringify({ error: 'Method Not Allowed' }), {
    status: 405,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

export default {
  async fetch(request: Request, env: NovelForgeWorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/+$/, '') || '/';
    const method = request.method.toUpperCase();

    if (pathname === '/api/health') {
      if (method === 'GET') return healthGet({ request, env });
      return methodNotAllowed();
    }

    if (pathname === '/api/ai-proxy') {
      if (method === 'GET') return aiProxyGet({ request, env });
      if (method === 'POST') return aiProxyPost({ request, env });
      return methodNotAllowed();
    }

    if (pathname === '/api/pipeline-worker') {
      if (method === 'GET') return pipelineWorkerGet({ request, env });
      if (method === 'POST') return pipelineWorkerPost({ request, env });
      return methodNotAllowed();
    }

    if (pathname === '/api/drive-sync') {
      if (method === 'GET') return driveSyncGet({ request, env });
      if (method === 'POST') return driveSyncPost({ request, env });
      return methodNotAllowed();
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response('Not Found', { status: 404 });
  },
};
