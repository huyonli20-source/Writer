/**
 * Cloudflare Pages Function — /functions/api/drive-sync.ts
 * Secure server-side proxy calling a Google Apps Script Web App bridge
 * (scripts/google_apps_script_bridge.gs) for:
 *   - action=list_files
 *   - action=read_doc_markdown
 *   - action=save_backup
 *
 * Protected by APP_ACCESS_PIN (X-App-Pin) and strict SSRF URL allowlist.
 */

import { isPinConfigured, verifyAppPin } from './ai-proxy';

export type DriveSyncAction =
  | 'ping'
  | 'list_files'
  | 'read_doc_markdown'
  | 'read_batch_markdown'
  | 'save_backup';

export interface DriveSyncEnv {
  APP_ACCESS_PIN?: string;
  DRIVE_BRIDGE_URL?: string;
  DRIVE_BRIDGE_SECRET?: string;
}

interface DriveSyncContext {
  request: Request;
  env: DriveSyncEnv;
}

export interface DriveSyncPayload {
  action?: DriveSyncAction;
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
}

const ALLOWED_ACTIONS = new Set<DriveSyncAction>([
  'ping',
  'list_files',
  'read_doc_markdown',
  'read_batch_markdown',
  'save_backup',
]);

const ALLOWED_HOSTS = new Set(['script.google.com', 'script.googleusercontent.com']);

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}

/**
 * SSRF guard: only allow HTTPS Google Apps Script Web App URLs under /macros/.
 */
export function isAllowedAppsScriptUrl(rawUrl: string): boolean {
  if (!rawUrl || !rawUrl.trim()) return false;
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  if (!ALLOWED_HOSTS.has(parsed.hostname.toLowerCase())) return false;
  if (!parsed.pathname.startsWith('/macros/')) return false;
  return true;
}

export async function onRequestGet(context: DriveSyncContext): Promise<Response> {
  return jsonResponse({
    ok: true,
    runtime: 'cloudflare-pages-functions',
    configured: Boolean(context.env.DRIVE_BRIDGE_URL && context.env.DRIVE_BRIDGE_URL.trim()),
    hasServerSecret: Boolean(
      context.env.DRIVE_BRIDGE_SECRET && context.env.DRIVE_BRIDGE_SECRET.trim(),
    ),
    pinRequired: isPinConfigured(context.env),
    pinValid: verifyAppPin(context.request, context.env),
  });
}

export async function executeDriveSync(
  body: DriveSyncPayload,
  env: DriveSyncEnv,
): Promise<Response> {
  const action = body.action;
  if (!action || !ALLOWED_ACTIONS.has(action)) {
    return jsonResponse(
      {
        ok: false,
        error:
          'Invalid action. Supported actions: ping, list_files, read_doc_markdown, read_batch_markdown, save_backup.',
      },
      400,
    );
  }

  const targetUrl = body.bridgeUrl?.trim() || env.DRIVE_BRIDGE_URL?.trim() || '';
  const secret = body.bridgeSecret?.trim() || env.DRIVE_BRIDGE_SECRET?.trim() || '';

  if (!targetUrl || !isAllowedAppsScriptUrl(targetUrl)) {
    return jsonResponse(
      {
        ok: false,
        error:
          'Invalid or missing Drive Bridge URL. Must be an HTTPS Google Apps Script URL (https://script.google.com/macros/...).',
      },
      400,
    );
  }

  if (!secret) {
    return jsonResponse(
      {
        ok: false,
        error: 'Missing BRIDGE_SECRET (set in Settings or Cloudflare Pages env DRIVE_BRIDGE_SECRET).',
      },
      400,
    );
  }

  if (action === 'read_doc_markdown' && !body.fileId?.trim()) {
    return jsonResponse({ ok: false, error: 'Missing required field: fileId.' }, 400);
  }

  if (
    action === 'read_batch_markdown' &&
    (!Array.isArray(body.fileIds) ||
      body.fileIds.filter((id) => typeof id === 'string' && id.trim()).length === 0)
  ) {
    return jsonResponse(
      { ok: false, error: 'Missing required field: fileIds (non-empty array).' },
      400,
    );
  }

  if (action === 'save_backup' && (!body.filename?.trim() || typeof body.content !== 'string' || !body.content)) {
    return jsonResponse(
      { ok: false, error: 'Missing required fields: filename and content.' },
      400,
    );
  }

  let upstreamRes: Response;
  try {
    const cleanFileIds = Array.isArray(body.fileIds)
      ? body.fileIds.filter((id) => typeof id === 'string' && id.trim()).slice(0, 20)
      : undefined;

    upstreamRes = await fetch(targetUrl, {
      method: 'POST',
      redirect: 'follow',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        action,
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
  } catch (err) {
    return jsonResponse(
      {
        ok: false,
        error: `Failed to reach Google Apps Script Bridge: ${
          err instanceof Error ? err.message : String(err)
        }`,
      },
      502,
    );
  }

  const rawText = await upstreamRes.text();
  const trimmed = rawText.trim();
  if (!trimmed || trimmed.startsWith('<')) {
    return jsonResponse(
      {
        ok: false,
        error:
          'Google Apps Script returned HTML instead of JSON. Check Web App deployment: Execute as "Me", Who has access "Anyone", and use the /exec URL.',
      },
      502,
    );
  }

  let parsed: { ok?: boolean; code?: string; error?: string; [key: string]: unknown };
  try {
    parsed = JSON.parse(trimmed) as typeof parsed;
  } catch {
    return jsonResponse(
      {
        ok: false,
        error: `Invalid JSON response from Apps Script Bridge: ${trimmed.slice(0, 180)}`,
      },
      502,
    );
  }

  if (!upstreamRes.ok || parsed.ok === false) {
    const status = parsed.code === 'UNAUTHORIZED' ? 401 : upstreamRes.ok ? 502 : upstreamRes.status;
    return jsonResponse(
      {
        ok: false,
        code: parsed.code,
        error: parsed.error || `Apps Script Bridge error (HTTP ${upstreamRes.status}).`,
      },
      status,
    );
  }

  return jsonResponse(parsed, 200);
}

export async function onRequestPost(context: DriveSyncContext): Promise<Response> {
  if (!verifyAppPin(context.request, context.env)) {
    return jsonResponse(
      { error: 'Invalid or missing X-App-Pin header.', code: 'PIN_REQUIRED' },
      401,
    );
  }

  let body: DriveSyncPayload;
  try {
    body = (await context.request.json()) as DriveSyncPayload;
  } catch {
    return jsonResponse({ ok: false, error: 'Invalid JSON request body.' }, 400);
  }

  return executeDriveSync(body, context.env);
}
