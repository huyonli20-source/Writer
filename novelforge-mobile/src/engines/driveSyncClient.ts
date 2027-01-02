import type { DriveBridgeConfig, DriveSyncMode } from '../types/database';
import { clearStoredAppPin, getStoredAppPin, PIN_REQUIRED_EVENT } from './aiClient';

export type DriveDocType = 'rule_doc' | 'arc_outline' | 'codex_01' | 'chapter' | 'other';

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

export interface GoogleDriveAuthState {
  connected: boolean;
  email: string | null;
  expiresAt: number | null;
}

interface StoredOAuthSession {
  accessToken: string;
  expiresAt: number;
  email: string | null;
}

const DRIVE_OAUTH_STORAGE_KEY = 'novelforge_gdrive_oauth_v1';
const DRIVE_OAUTH_SCOPE = 'https://www.googleapis.com/auth/drive';
const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client';
const GOOGLE_DOC_MIME = 'application/vnd.google-apps.document';
const GOOGLE_FOLDER_MIME = 'application/vnd.google-apps.folder';

let memoryOAuthSession: StoredOAuthSession | null = null;
let gisLoadPromise: Promise<void> | null = null;

interface GoogleTokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

interface GoogleAccountsOAuth2 {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    callback: (resp: GoogleTokenResponse) => void;
    error_callback?: (err: { type?: string; message?: string }) => void;
  }) => {
    requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
  };
  revoke?: (token: string, done?: () => void) => void;
}

function getGoogleOAuth2Api(): GoogleAccountsOAuth2 | null {
  const g = (globalThis as unknown as { google?: { accounts?: { oauth2?: GoogleAccountsOAuth2 } } })
    .google;
  return g?.accounts?.oauth2 ?? null;
}

export const DRIVE_OAUTH_EXPIRED_EVENT = 'novelforge:drive-oauth-expired';
const DRIVE_OAUTH_EXPIRY_BUFFER_MS = 60_000;

function notifyOAuthExpired(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(DRIVE_OAUTH_EXPIRED_EVENT));
  }
}

function readOAuthSession(): StoredOAuthSession | null {
  if (memoryOAuthSession && memoryOAuthSession.expiresAt > Date.now() + DRIVE_OAUTH_EXPIRY_BUFFER_MS) {
    return memoryOAuthSession;
  }
  const hadMemorySession = Boolean(memoryOAuthSession);
  try {
    const raw = globalThis.sessionStorage?.getItem(DRIVE_OAUTH_STORAGE_KEY);
    if (!raw) {
      memoryOAuthSession = null;
      if (hadMemorySession) notifyOAuthExpired();
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<StoredOAuthSession>;
    if (
      typeof parsed.accessToken === 'string' &&
      parsed.accessToken &&
      typeof parsed.expiresAt === 'number' &&
      parsed.expiresAt > Date.now() + DRIVE_OAUTH_EXPIRY_BUFFER_MS
    ) {
      memoryOAuthSession = {
        accessToken: parsed.accessToken,
        expiresAt: parsed.expiresAt,
        email: typeof parsed.email === 'string' ? parsed.email : null,
      };
      return memoryOAuthSession;
    }
    globalThis.sessionStorage?.removeItem(DRIVE_OAUTH_STORAGE_KEY);
    memoryOAuthSession = null;
    notifyOAuthExpired();
    return null;
  } catch {
    // Ignore restricted storage errors
  }
  memoryOAuthSession = null;
  return null;
}

export function setGoogleDriveSession(
  accessToken: string,
  expiresInSeconds: number,
  email: string | null = null,
): GoogleDriveAuthState {
  const expiresAt = Date.now() + Math.max(60, expiresInSeconds) * 1000;
  memoryOAuthSession = { accessToken, expiresAt, email };
  try {
    globalThis.sessionStorage?.setItem(
      DRIVE_OAUTH_STORAGE_KEY,
      JSON.stringify(memoryOAuthSession),
    );
  } catch {
    // Ignore storage errors
  }
  return { connected: true, email, expiresAt };
}

export function getGoogleDriveAuthState(): GoogleDriveAuthState {
  const session = readOAuthSession();
  if (!session) {
    return { connected: false, email: null, expiresAt: null };
  }
  return {
    connected: true,
    email: session.email,
    expiresAt: session.expiresAt,
  };
}

export function hasValidDriveOAuthToken(): boolean {
  return readOAuthSession() !== null;
}

export function signOutGoogleDrive(): void {
  const token = memoryOAuthSession?.accessToken;
  memoryOAuthSession = null;
  try {
    globalThis.sessionStorage?.removeItem(DRIVE_OAUTH_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
  if (token) {
    try {
      getGoogleOAuth2Api()?.revoke?.(token);
    } catch {
      // Ignore revoke errors
    }
  }
}

function loadGoogleIdentityScript(): Promise<void> {
  if (getGoogleOAuth2Api()) return Promise.resolve();
  if (typeof document === 'undefined') {
    return Promise.reject(new Error('Google OAuth chỉ khả dụng trên trình duyệt.'));
  }
  if (gisLoadPromise) return gisLoadPromise;

  gisLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${GIS_SCRIPT_URL}"]`,
    );
    if (existing) {
      if (getGoogleOAuth2Api()) {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => {
          gisLoadPromise = null;
          reject(new Error('Không thể tải Google Identity Services (gsi/client).'));
        },
        { once: true },
      );
      return;
    }

    const script = document.createElement('script');
    script.src = GIS_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisLoadPromise = null;
      reject(new Error('Không thể tải Google Identity Services. Kiểm tra kết nối mạng.'));
    };
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

export function extractDriveFolderId(raw?: string): string {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return '';
  const folderMatch = trimmed.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  if (folderMatch) return folderMatch[1];
  const idMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idMatch) return idMatch[1];
  return trimmed;
}

export function getEffectiveOAuthClientId(config?: DriveBridgeConfig): string {
  const fromConfig = config?.oauthClientId?.trim();
  if (fromConfig) return fromConfig;
  const fromEnv = (
    import.meta as unknown as { env?: Record<string, string | undefined> }
  ).env?.VITE_GOOGLE_DRIVE_CLIENT_ID?.trim();
  return fromEnv || '';
}

export function resolveDriveSyncMode(config?: DriveBridgeConfig): DriveSyncMode {
  if (config?.mode === 'oauth' || config?.mode === 'apps_script') {
    return config.mode;
  }
  if (config?.bridgeUrl?.trim()) {
    return 'apps_script';
  }
  return 'oauth';
}

export async function signInGoogleDrive(clientIdInput: string): Promise<GoogleDriveAuthState> {
  const clientId = clientIdInput.trim();
  if (!clientId) {
    throw new Error('Vui lòng nhập Google OAuth Client ID trước khi đăng nhập.');
  }

  await loadGoogleIdentityScript();
  const oauth2 = getGoogleOAuth2Api();
  if (!oauth2) {
    throw new Error('Google Identity Services chưa sẵn sàng trên trình duyệt.');
  }

  const tokenResp = await new Promise<GoogleTokenResponse>((resolve, reject) => {
    let settled = false;
    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: DRIVE_OAUTH_SCOPE,
      callback: (resp) => {
        if (settled) return;
        settled = true;
        if (resp.error || !resp.access_token) {
          reject(
            new Error(
              resp.error_description ||
                resp.error ||
                'Đăng nhập Google Drive bị hủy hoặc không cấp đủ quyền.',
            ),
          );
          return;
        }
        resolve(resp);
      },
      error_callback: (err) => {
        if (settled) return;
        settled = true;
        reject(
          new Error(
            err?.message ||
              (err?.type === 'popup_closed'
                ? 'Bạn đã đóng cửa sổ đăng nhập Google.'
                : 'Không thể mở cửa sổ đăng nhập Google (kiểm tra chặn pop-up trên trình duyệt).'),
          ),
        );
      },
    });

    client.requestAccessToken({ prompt: hasValidDriveOAuthToken() ? '' : 'consent' });
  });

  const accessToken = tokenResp.access_token as string;
  const expiresIn = Number(tokenResp.expires_in) || 3500;

  let email: string | null = null;
  try {
    const aboutRes = await fetch(
      'https://www.googleapis.com/drive/v3/about?fields=user(emailAddress,displayName)',
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      },
    );
    if (aboutRes.ok) {
      const aboutData = (await aboutRes.json()) as {
        user?: { emailAddress?: string; displayName?: string };
      };
      email = aboutData.user?.emailAddress || aboutData.user?.displayName || null;
    }
  } catch {
    // Non-fatal: email badge is optional
  }

  return setGoogleDriveSession(accessToken, expiresIn, email);
}

/**
 * Frontend mirror of classifyDriveDoc_ in google_apps_script_bridge.gs
 * so both OAuth mode and older Apps Script deployments show accurate badges.
 */
function slugifyArcKey(rawName: string): string {
  const withoutExt = rawName.replace(/\.(md|markdown|txt)$/i, '').trim();
  const numMatch = withoutExt.match(
    /^(?:arc|chặng|chang|tiểu\s*chặng|tieu\s*chang|đại\s*cương|dai\s*cuong|đề\s*cương|de\s*cuong|quyển|quyen|tập|tap)[\s._-]*(\d+(?:\.\d+[a-z]?)?)/i,
  );
  if (numMatch) {
    return `ARC_${numMatch[1].toUpperCase()}`;
  }
  const slug = withoutExt
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toUpperCase()
    .slice(0, 32);
  return slug ? `ARC_${slug}` : 'ARC_OUTLINE';
}

export function classifyDriveFileName(name: string): {
  docType: DriveDocType;
  suggestedKey: string | null;
} {
  const raw = String(name || '').trim();
  const lower = raw.toLowerCase();

  // Chapter detection FIRST so chapter names containing "Bước 3" or "step 2" are never misclassified as skills
  const chapterMatch = raw.match(/^(?:Ch(?:ương|uong|\.)|Chapter)[\s._-]*(\d+)\b/i);
  if (chapterMatch) {
    return { docType: 'chapter', suggestedKey: `ch_${Number(chapterMatch[1])}` };
  }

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
  if (/skill[\s._-]*outline[\s._-]*audit|soi[\s._-]*d[aà]n[\s._-]*[yý]|^(?:b[uư][oớ]c|step)[\s._-]*2\b/i.test(raw)) {
    return { docType: 'rule_doc', suggestedKey: 'skill_outline_audit' };
  }
  if (/skill[\s._-]*outline|l[aậ]p[\s._-]*d[aà]n[\s._-]*[yý]|^(?:b[uư][oớ]c|step)[\s._-]*1\b/i.test(raw)) {
    return { docType: 'rule_doc', suggestedKey: 'skill_outline' };
  }
  if (/skill[\s._-]*draft|vi[eế]t[\s._-]*nh[aá]p|vi[eế]t[\s._-]*b[aả]n[\s._-]*th[aả]o|^(?:b[uư][oớ]c|step)[\s._-]*3\b/i.test(raw)) {
    return { docType: 'rule_doc', suggestedKey: 'skill_draft' };
  }
  if (/skill[\s._-]*logic|soi[\s._-]*logic|^(?:b[uư][oớ]c|step)[\s._-]*4\b/i.test(raw)) {
    return { docType: 'rule_doc', suggestedKey: 'skill_logic' };
  }
  if (/skill[\s._-]*style|soi[\s._-]*v[aă]n|^(?:b[uư][oớ]c|step)[\s._-]*5\b/i.test(raw)) {
    return { docType: 'rule_doc', suggestedKey: 'skill_style' };
  }
  if (/skill[\s._-]*lockin|kh[oó]a[\s._-]*s[oổ]|^(?:b[uư][oớ]c|step)[\s._-]*7\b/i.test(raw)) {
    return { docType: 'rule_doc', suggestedKey: 'skill_lockin' };
  }
  if (/skill[\s._-]*evolve|ti[eế]n[\s._-]*h[oó]a/i.test(raw)) {
    return { docType: 'rule_doc', suggestedKey: 'skill_evolve' };
  }
  if (/skill[\s._-]*workflow|b[aả]o[\s._-]*tr[iì][\s._-]*workflow|ki[eể]m[\s._-]*to[aá]n[\s._-]*workflow/i.test(raw)) {
    return { docType: 'rule_doc', suggestedKey: 'skill_workflow_audit' };
  }
  if (/skill[\s._-]*canon|b[aả]o[\s._-]*tr[iì][\s._-]*canon|th[uự]c[\s._-]*thi[\s._-]*va[\s._-]*b[aả]o[\s._-]*tr[iì]/i.test(raw)) {
    return { docType: 'rule_doc', suggestedKey: 'skill_canon_maint' };
  }
  if (/skill[\s._-]*story[\s._-]*bible|ki[eế]n[\s._-]*tr[uú]c[\s._-]*s[uư]|story[\s._-]*bible/i.test(raw)) {
    return { docType: 'rule_doc', suggestedKey: 'skill_story_bible' };
  }
  if (/^01[\s._-]/i.test(raw)) {
    return { docType: 'codex_01', suggestedKey: '01.' };
  }

  // Numbered arc outlines: 03., 04., 05.1a, 12.2b, ..., 99., 100. (exclude 00*, 01.*, 02.*)
  const arcMatch = raw.match(/^(\d{2,3}(?:\.\d+[a-z]?)?\.?)[\s._-]/i);
  if (arcMatch) {
    let code = arcMatch[1];
    const baseNum = Number(code.split('.')[0]);
    if (baseNum >= 3 && baseNum <= 999) {
      if (!code.includes('.') && !code.endsWith('.')) {
        code = `${code}.`;
      }
      return { docType: 'arc_outline', suggestedKey: code };
    }
  }

  // Prefixed arc outlines: Arc ..., Chặng ..., Tiểu chặng ..., Đại cương ..., Đề cương ..., Quyển ..., Tập ...
  if (/^(?:arc|chặng|chang|tiểu\s*chặng|tieu\s*chang|đại\s*cương|dai\s*cuong|đề\s*cương|de\s*cuong|quyển|quyen|tập|tap)[\s._-]/i.test(raw)) {
    return { docType: 'arc_outline', suggestedKey: slugifyArcKey(raw) };
  }

  return { docType: 'other', suggestedKey: null };
}

export interface DriveSyncHealthStatus {
  ok: boolean;
  configured: boolean;
  hasServerSecret: boolean;
}

export async function fetchDriveSyncHealth(): Promise<DriveSyncHealthStatus> {
  try {
    const res = await fetch('/api/drive-sync', { method: 'GET' });
    if (!res.ok) return { ok: false, configured: false, hasServerSecret: false };
    const data = (await res.json()) as Partial<DriveSyncHealthStatus>;
    return {
      ok: Boolean(data.ok),
      configured: Boolean(data.configured),
      hasServerSecret: Boolean(data.hasServerSecret),
    };
  } catch {
    return { ok: false, configured: false, hasServerSecret: false };
  }
}

export function isDriveBridgeConfigured(
  config?: DriveBridgeConfig,
  serverReady?: boolean,
): boolean {
  const mode = resolveDriveSyncMode(config);
  if (mode === 'oauth') {
    return hasValidDriveOAuthToken();
  }
  return Boolean(
    serverReady || (config?.bridgeUrl?.trim() && config?.bridgeSecret?.trim()),
  );
}

function requireOAuthToken(): string {
  const session = readOAuthSession();
  if (!session) {
    throw new Error(
      'Chưa đăng nhập hoặc phiên Google Drive đã hết hạn. Vào Cài đặt → Google Drive để đăng nhập lại.',
    );
  }
  return session.accessToken;
}

async function driveApiFetch(url: string, init?: RequestInit): Promise<Response> {
  const token = requireOAuthToken();
  const headers = new Headers(init?.headers ?? {});
  headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401) {
    signOutGoogleDrive();
    throw new Error(
      'Phiên đăng nhập Google Drive đã hết hạn (HTTP 401). Vào Cài đặt → Google Drive và đăng nhập lại.',
    );
  }
  return res;
}

function escapeDriveQueryValue(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

async function pingDriveOAuth(config?: DriveBridgeConfig): Promise<DrivePingResult> {
  const aboutRes = await driveApiFetch(
    'https://www.googleapis.com/drive/v3/about?fields=user(emailAddress,displayName)',
  );
  if (!aboutRes.ok) {
    throw new Error(`Google Drive API lỗi (HTTP ${aboutRes.status}).`);
  }
  const about = (await aboutRes.json()) as {
    user?: { emailAddress?: string; displayName?: string };
  };
  const folderId = extractDriveFolderId(config?.folderId);
  let hasRootFolder = false;
  if (folderId) {
    const folderRes = await driveApiFetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(folderId)}?fields=id,name,mimeType,trashed`,
    );
    if (!folderRes.ok) {
      throw new Error(`Không tìm thấy hoặc không có quyền truy cập thư mục Drive ID: ${folderId}`);
    }
    const folderMeta = (await folderRes.json()) as { mimeType?: string; trashed?: boolean };
    if (folderMeta.trashed || folderMeta.mimeType !== GOOGLE_FOLDER_MIME) {
      throw new Error(`ID "${folderId}" không phải là một thư mục Google Drive hợp lệ.`);
    }
    hasRootFolder = true;
  }

  const label = about.user?.emailAddress || about.user?.displayName || 'OAuth 2.0';
  return {
    ok: true,
    action: 'ping',
    service: `Google Drive (${label})`,
    hasRootFolder,
    hasBackupFolder: hasRootFolder,
    timestamp: new Date().toISOString(),
  };
}

async function listDriveFilesOAuth(
  config: DriveBridgeConfig | undefined,
  query?: string,
): Promise<{ files: DriveFileItem[]; count: number; folderId: string | null }> {
  const folderId = extractDriveFolderId(config?.folderId) || null;
  const clauses: string[] = [
    'trashed = false',
    `(mimeType = '${GOOGLE_DOC_MIME}' or mimeType = 'text/markdown' or mimeType = 'text/plain' or mimeType = 'application/json')`,
  ];
  if (folderId) {
    clauses.push(`'${escapeDriveQueryValue(folderId)}' in parents`);
  }
  if (query?.trim()) {
    clauses.push(`name contains '${escapeDriveQueryValue(query.trim())}'`);
  }

  const rawFiles: Array<{
    id: string;
    name: string;
    mimeType: string;
    modifiedTime?: string;
    size?: string;
    webViewLink?: string;
  }> = [];

  let pageToken: string | undefined;
  const maxPages = 5;
  for (let page = 0; page < maxPages; page += 1) {
    const params = new URLSearchParams({
      q: clauses.join(' and '),
      fields: 'nextPageToken,files(id,name,mimeType,modifiedTime,size,webViewLink)',
      orderBy: 'modifiedTime desc',
      pageSize: '100',
      supportsAllDrives: 'true',
      includeItemsFromAllDrives: 'true',
    });
    if (pageToken) {
      params.set('pageToken', pageToken);
    }

    const res = await driveApiFetch(
      `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
    );
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Không thể tải danh sách Drive (${res.status}): ${errText.slice(0, 180)}`);
    }

    const data = (await res.json()) as {
      nextPageToken?: string;
      files?: Array<{
        id: string;
        name: string;
        mimeType: string;
        modifiedTime?: string;
        size?: string;
        webViewLink?: string;
      }>;
    };

    if (Array.isArray(data.files) && data.files.length > 0) {
      rawFiles.push(...data.files);
    }
    pageToken = data.nextPageToken || undefined;
    if (!pageToken) break;
  }

  const files: DriveFileItem[] = rawFiles.map((f) => {
    const cls = classifyDriveFileName(f.name);
    return {
      id: f.id,
      name: f.name,
      mimeType: f.mimeType,
      isGoogleDoc: f.mimeType === GOOGLE_DOC_MIME,
      docType: cls.docType,
      suggestedKey: cls.suggestedKey,
      updatedAt: f.modifiedTime || new Date().toISOString(),
      size: Number(f.size) || 0,
      url: f.webViewLink || `https://drive.google.com/file/d/${f.id}/view`,
    };
  });

  return { files, count: files.length, folderId };
}

async function readDriveDocMarkdownOAuth(fileId: string): Promise<DriveDocMarkdownResult> {
  const metaRes = await driveApiFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=id,name,mimeType,modifiedTime&supportsAllDrives=true`,
  );
  if (!metaRes.ok) {
    throw new Error(`Không thể đọc metadata tệp Drive (HTTP ${metaRes.status}).`);
  }
  const meta = (await metaRes.json()) as {
    id: string;
    name: string;
    mimeType: string;
    modifiedTime?: string;
  };

  const isGoogleDoc = meta.mimeType === GOOGLE_DOC_MIME;
  let markdown = '';

  if (isGoogleDoc) {
    let expRes = await driveApiFetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/export?mimeType=text%2Fmarkdown`,
    );
    if (!expRes.ok && (expRes.status === 400 || expRes.status === 415)) {
      expRes = await driveApiFetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/export?mimeType=text%2Fplain`,
      );
    }
    if (!expRes.ok) {
      const errText = await expRes.text();
      throw new Error(`Không thể xuất Google Doc (${expRes.status}): ${errText.slice(0, 180)}`);
    }
    markdown = await expRes.text();
  } else {
    const mediaRes = await driveApiFetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`,
    );
    if (!mediaRes.ok) {
      const errText = await mediaRes.text();
      throw new Error(`Không thể tải nội dung tệp (${mediaRes.status}): ${errText.slice(0, 180)}`);
    }
    markdown = await mediaRes.text();
  }

  const cls = classifyDriveFileName(meta.name);
  return {
    fileId: meta.id,
    name: meta.name,
    mimeType: meta.mimeType,
    isGoogleDoc,
    docType: cls.docType,
    suggestedKey: cls.suggestedKey,
    updatedAt: meta.modifiedTime || new Date().toISOString(),
    markdown,
  };
}

async function readBatchDriveDocsOAuth(
  fileIds: string[],
  onProgress?: (completed: number, total: number) => void,
): Promise<DriveBatchReadResult> {
  const docs: DriveDocMarkdownResult[] = [];
  const errors: Array<{ fileId: string; error: string }> = [];

  const concurrency = 4;
  let completed = 0;
  for (let i = 0; i < fileIds.length; i += concurrency) {
    const chunk = fileIds.slice(i, i + concurrency);
    const results = await Promise.allSettled(
      chunk.map((id) => readDriveDocMarkdownOAuth(id)),
    );
    results.forEach((res, idx) => {
      if (res.status === 'fulfilled') {
        docs.push(res.value);
      } else {
        errors.push({
          fileId: chunk[idx],
          error: res.reason instanceof Error ? res.reason.message : 'Đọc tệp thất bại.',
        });
      }
    });
    completed += chunk.length;
    onProgress?.(Math.min(completed, fileIds.length), fileIds.length);
  }

  return { count: docs.length, docs, errors };
}

async function saveDriveBackupOAuth(
  config: DriveBridgeConfig | undefined,
  params: {
    filename: string;
    content: string;
    mimeType?: string;
    overwrite?: boolean;
    folderId?: string;
  },
): Promise<DriveSaveBackupResult> {
  const folderId = extractDriveFolderId(params.folderId || config?.folderId);
  const mimeType = params.mimeType ?? 'application/json';

  let existingFileId: string | null = null;
  if (params.overwrite) {
    const qParts = [
      'trashed = false',
      `name = '${escapeDriveQueryValue(params.filename)}'`,
    ];
    if (folderId) {
      qParts.push(`'${escapeDriveQueryValue(folderId)}' in parents`);
    }
    const searchRes = await driveApiFetch(
      `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(qParts.join(' and '))}&fields=files(id)&pageSize=1`,
    );
    if (searchRes.ok) {
      const found = (await searchRes.json()) as { files?: Array<{ id: string }> };
      existingFileId = found.files?.[0]?.id ?? null;
    }
  }

  const metadata: Record<string, unknown> = {
    name: params.filename,
    mimeType,
    ...(!existingFileId && folderId ? { parents: [folderId] } : {}),
  };

  const boundary = `novelforge_boundary_${Date.now()}`;
  const multipartBody = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    `Content-Type: ${mimeType}; charset=UTF-8`,
    '',
    params.content,
    `--${boundary}--`,
  ].join('\r\n');

  const uploadUrl = existingFileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existingFileId)}?uploadType=multipart&fields=id,name,webViewLink,parents`
    : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink,parents';

  const uploadRes = await driveApiFetch(uploadUrl, {
    method: existingFileId ? 'PATCH' : 'POST',
    headers: {
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body: multipartBody,
  });

  if (!uploadRes.ok) {
    const errText = await uploadRes.text();
    throw new Error(`Lưu backup lên Drive thất bại (${uploadRes.status}): ${errText.slice(0, 180)}`);
  }

  const saved = (await uploadRes.json()) as {
    id: string;
    name: string;
    webViewLink?: string;
    parents?: string[];
  };

  return {
    fileId: saved.id,
    name: saved.name || params.filename,
    url: saved.webViewLink || `https://drive.google.com/file/d/${saved.id}/view`,
    folderId: saved.parents?.[0] || folderId || 'root',
    savedAt: new Date().toISOString(),
  };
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

  const folderId = extractDriveFolderId(config?.folderId);

  const response = await fetch('/api/drive-sync', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      ...payload,
      ...(config?.bridgeUrl?.trim() ? { bridgeUrl: config.bridgeUrl.trim() } : {}),
      ...(config?.bridgeSecret?.trim() ? { bridgeSecret: config.bridgeSecret.trim() } : {}),
      ...(folderId ? { folderId } : {}),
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
  if (resolveDriveSyncMode(config) === 'oauth') {
    return pingDriveOAuth(config);
  }
  return callDriveSyncProxy<DrivePingResult>({ action: 'ping' }, config);
}

export async function listDriveFiles(
  config: DriveBridgeConfig | undefined,
  query?: string,
): Promise<{ files: DriveFileItem[]; count: number; folderId: string | null }> {
  if (resolveDriveSyncMode(config) === 'oauth') {
    return listDriveFilesOAuth(config, query);
  }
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
      const cls =
        f.docType && f.docType !== 'other'
          ? { docType: f.docType, suggestedKey: f.suggestedKey ?? null }
          : classifyDriveFileName(f.name);
      return { ...f, docType: cls.docType, suggestedKey: cls.suggestedKey };
    }),
  };
}

export async function readDriveDocMarkdown(
  config: DriveBridgeConfig | undefined,
  fileId: string,
): Promise<DriveDocMarkdownResult> {
  if (resolveDriveSyncMode(config) === 'oauth') {
    return readDriveDocMarkdownOAuth(fileId);
  }
  const res = await callDriveSyncProxy<DriveDocMarkdownResult>(
    {
      action: 'read_doc_markdown',
      fileId,
    },
    config,
  );
  const cls =
    res.docType && res.docType !== 'other'
      ? { docType: res.docType, suggestedKey: res.suggestedKey ?? null }
      : classifyDriveFileName(res.name);
  return { ...res, docType: cls.docType, suggestedKey: cls.suggestedKey };
}

const APPS_SCRIPT_BATCH_SIZE = 18;

export async function readBatchDriveDocs(
  config: DriveBridgeConfig | undefined,
  fileIds: string[],
  onProgress?: (completed: number, total: number) => void,
): Promise<DriveBatchReadResult> {
  if (resolveDriveSyncMode(config) === 'oauth') {
    return readBatchDriveDocsOAuth(fileIds, onProgress);
  }

  const allDocs: DriveDocMarkdownResult[] = [];
  const allErrors: Array<{ fileId: string; error: string }> = [];
  let completed = 0;

  for (let i = 0; i < fileIds.length; i += APPS_SCRIPT_BATCH_SIZE) {
    const chunk = fileIds.slice(i, i + APPS_SCRIPT_BATCH_SIZE);
    const res = await callDriveSyncProxy<DriveBatchReadResult>(
      {
        action: 'read_batch_markdown',
        fileIds: chunk,
      },
      config,
    );
    const normalizedDocs = (res.docs ?? []).map((doc) => {
      const cls =
        doc.docType && doc.docType !== 'other'
          ? { docType: doc.docType, suggestedKey: doc.suggestedKey ?? null }
          : classifyDriveFileName(doc.name);
      return { ...doc, docType: cls.docType, suggestedKey: cls.suggestedKey };
    });
    allDocs.push(...normalizedDocs);
    if (Array.isArray(res.errors) && res.errors.length > 0) {
      allErrors.push(...res.errors);
    }
    completed += chunk.length;
    onProgress?.(Math.min(completed, fileIds.length), fileIds.length);
  }

  return {
    count: allDocs.length,
    errors: allErrors,
    docs: allDocs,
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
  if (resolveDriveSyncMode(config) === 'oauth') {
    return saveDriveBackupOAuth(config, params);
  }
  return callDriveSyncProxy<DriveSaveBackupResult>(
    {
      action: 'save_backup',
      filename: params.filename,
      content: params.content,
      mimeType: params.mimeType ?? 'application/json',
      overwrite: params.overwrite ?? false,
      ...(params.folderId?.trim() ? { folderId: extractDriveFolderId(params.folderId) } : {}),
    },
    config,
  );
}
