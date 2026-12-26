import type { DriveBridgeConfig } from '../types/database';
import { clearStoredAppPin, getStoredAppPin, PIN_REQUIRED_EVENT } from './aiClient';

export type DriveDocType = 'rule_doc' | 'arc_outline' | 'codex_01' | 'other';

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  isGoogleDoc: boolean;
  docType?: DriveDocType;
  suggestedKey?: string | null;
  updatedAt: string;
  size: number;
  url: string;
}

export interface DriveDocMarkdownResult {
  fileId: string;
  name: string;
  mimeType: string;
  isGoogleDoc: boolean;
  docType?: DriveDocType;
  suggestedKey?: string | null;
  updatedAt: string;
  markdown: string;
}

export interface DrivePingResult {
  ok: boolean;
  action: 'ping';
  service?: string;
  hasRootFolder?: boolean;
  hasBackupFolder?: boolean;
  timestamp?: string;
}

export interface DriveBatchReadResult {
  count: number;
  docs: DriveDocMarkdownResult[];
  errors: Array<{ fileId: string; error: string }>;
}

export interface DriveSaveBackupResult {
  fileId: string;
  name: string;
  url: string;
  folderId: string;
  savedAt: string;
}

/**
 * Frontend mirror of classifyDriveDoc_ in google_apps_script_bridge.gs
 * so even older Apps Script deployments show accurate badges.
 */
export function classifyDriveFileName(name: string): {
  docType: DriveDocType;
  suggestedKey: string | null;
} {
  const raw = String(name || '').trim();
  const lower = raw.toLowerCase();

  if (/^00a[\s._-]/i.test(raw) || lower.startsWith('00a')) {
    return { docType: 'rule_doc', suggestedKey: '00a' };
  }
  if (/^00b[\s._-]/i.test(raw) || lower.startsWith('00b')) {
    return { docType: 'rule_doc', suggestedKey: '00b' };
  }
  if (/^00c[\s._-]/i.test(raw) || lower.startsWith('00c')) {
    return { docType: 'rule_doc', suggestedKey: '00c' };
  }
  if (/^00d[\s._-]/i.test(raw) || lower.startsWith('00d')) {
    return { docType: 'rule_doc', suggestedKey: '00d' };
  }
  const toneMatch = raw.match(/(?:t[oô]ng|tone)[\s._-]*([1-4])/i);
  if (toneMatch) {
    return { docType: 'rule_doc', suggestedKey: `tone_${toneMatch[1]}` };
  }
  if (/^01[\s._-]/i.test(raw)) {
    return { docType: 'codex_01', suggestedKey: '01.' };
  }
  const arcMatch = raw.match(/^(\d{2,3}(?:\.\d+[a-z]?)?\.?)[\s._-]/i);
  if (arcMatch) {
    let code = arcMatch[1];
    if (code === '03' || code === '100') code = `${code}.`;
    if (code.startsWith('03') || code.startsWith('05') || code.startsWith('100')) {
      return { docType: 'arc_outline', suggestedKey: code };
    }
  }
  return { docType: 'other', suggestedKey: null };
}

export function isDriveBridgeConfigured(config?: DriveBridgeConfig): boolean {
  return Boolean(config?.bridgeUrl?.trim() && config?.bridgeSecret?.trim());
}

async function callDriveSyncProxy<T>(
  payload: Record<string, unknown>,
  config?: DriveBridgeConfig,
): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const pin = getStoredAppPin();
  if (pin) {
    headers['X-App-Pin'] = pin;
  }

  const response = await fetch('/api/drive-sync', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      ...payload,
      ...(config?.bridgeUrl?.trim() ? { bridgeUrl: config.bridgeUrl.trim() } : {}),
      ...(config?.bridgeSecret?.trim() ? { bridgeSecret: config.bridgeSecret.trim() } : {}),
      ...(config?.folderId?.trim() ? { folderId: config.folderId.trim() } : {}),
    }),
  });

  let data: { ok?: boolean; code?: string; error?: string } & T = {} as {
    ok?: boolean;
    code?: string;
    error?: string;
  } & T;

  try {
    data = (await response.json()) as typeof data;
  } catch {
    throw new Error(`Drive sync proxy returned non-JSON response (HTTP ${response.status}).`);
  }

  if (response.status === 401 && data.code === 'PIN_REQUIRED') {
    clearStoredAppPin();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(PIN_REQUIRED_EVENT));
    }
    throw new Error('Phiên truy cập yêu cầu mở khóa bằng mã PIN (APP_ACCESS_PIN).');
  }

  if (!response.ok || data.ok === false) {
    throw new Error(data.error || `Drive sync failed (HTTP ${response.status}).`);
  }

  return data;
}

export async function pingDriveBridge(
  config?: DriveBridgeConfig,
): Promise<DrivePingResult> {
  return callDriveSyncProxy<DrivePingResult>({ action: 'ping' }, config);
}

export async function listDriveFiles(
  config: DriveBridgeConfig | undefined,
  query?: string,
): Promise<{ files: DriveFileItem[]; count: number; folderId: string | null }> {
  const res = await callDriveSyncProxy<{
    files: DriveFileItem[];
    count: number;
    folderId: string | null;
  }>(
    {
      action: 'list_files',
      ...(query?.trim() ? { query: query.trim() } : {}),
    },
    config,
  );
  return {
    ...res,
    files: (res.files ?? []).map((f) => {
      const cls = f.docType ? { docType: f.docType, suggestedKey: f.suggestedKey ?? null } : classifyDriveFileName(f.name);
      return { ...f, docType: cls.docType, suggestedKey: cls.suggestedKey };
    }),
  };
}

export async function readDriveDocMarkdown(
  config: DriveBridgeConfig | undefined,
  fileId: string,
): Promise<DriveDocMarkdownResult> {
  const res = await callDriveSyncProxy<DriveDocMarkdownResult>(
    {
      action: 'read_doc_markdown',
      fileId,
    },
    config,
  );
  const cls = res.docType
    ? { docType: res.docType, suggestedKey: res.suggestedKey ?? null }
    : classifyDriveFileName(res.name);
  return { ...res, docType: cls.docType, suggestedKey: cls.suggestedKey };
}

export async function readBatchDriveDocs(
  config: DriveBridgeConfig | undefined,
  fileIds: string[],
): Promise<DriveBatchReadResult> {
  const res = await callDriveSyncProxy<DriveBatchReadResult>(
    {
      action: 'read_batch_markdown',
      fileIds,
    },
    config,
  );
  return {
    count: res.count ?? 0,
    errors: res.errors ?? [],
    docs: (res.docs ?? []).map((doc) => {
      const cls = doc.docType
        ? { docType: doc.docType, suggestedKey: doc.suggestedKey ?? null }
        : classifyDriveFileName(doc.name);
      return { ...doc, docType: cls.docType, suggestedKey: cls.suggestedKey };
    }),
  };
}

export async function saveDriveBackup(
  config: DriveBridgeConfig | undefined,
  params: {
    filename: string;
    content: string;
    mimeType?: string;
    overwrite?: boolean;
    folderId?: string;
  },
): Promise<DriveSaveBackupResult> {
  return callDriveSyncProxy<DriveSaveBackupResult>(
    {
      action: 'save_backup',
      filename: params.filename,
      content: params.content,
      mimeType: params.mimeType ?? 'application/json',
      overwrite: params.overwrite ?? false,
      ...(params.folderId?.trim() ? { folderId: params.folderId.trim() } : {}),
    },
    config,
  );
}
