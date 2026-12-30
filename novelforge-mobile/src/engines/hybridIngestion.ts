import type {
  AIProvider,
  CodexCategory,
  CodexEntry,
  CodexStatus,
  StudioSettings,
  ThinkingLevel,
} from '../types/database';
import type { PipelineStepLog } from '../types/pipeline';
import { invokeAIProxy } from './aiClient';
import type {
  ParsedCodex01Item,
  ParsedGuardrail01Item,
  ParsedHotProfile01,
} from './codex01Parser';
import { resolveCodexMatch } from './extractionVerifier';
import { extractJsonFromOutput } from './pipelineEngine';

export type CodexImportDiffStatus = 'create' | 'update' | 'unchanged';

export interface CodexImportDiffItem {
  item: ParsedCodex01Item;
  status: CodexImportDiffStatus;
  existingEntry?: CodexEntry;
  matchedBy?: 'code' | 'name_alias';
  resolvedFromCode?: string;
  changedFields: string[];
}

export interface CodexImportDiffReport {
  items: CodexImportDiffItem[];
  createCount: number;
  updateCount: number;
  unchangedCount: number;
}

export interface CheapIngestionSlot {
  provider: AIProvider;
  model: string;
  thinkingLevel: ThinkingLevel;
}

export interface ExtractCodexWithAIParams {
  rawText: string;
  sourceKind: 'free_notes' | 'past_chapters';
  existingCodex: CodexEntry[];
  settings: StudioSettings;
  signal?: AbortSignal;
}

export interface ExtractCodexWithAIResult {
  parsedProfile: ParsedHotProfile01;
  diff: CodexImportDiffReport;
  log: PipelineStepLog;
  truncated: boolean;
}

const MAX_AI_INGEST_CHARS = 35_000;
const MIN_AI_INGEST_CHARS = 20;
const MAX_CLOSED_SET_ENTRIES = 80;

const VALID_AI_CATEGORIES = new Set<CodexCategory>([
  'character',
  'location',
  'item',
  'mechanic_law',
  'foreshadowing',
  'faction',
]);

function normalizeTextForCompare(val?: string): string {
  return (val ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
}

function normalizeStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const el of raw) {
    if (typeof el !== 'string') continue;
    const cleaned = el.trim();
    if (!cleaned) continue;
    const key = cleaned.normalize('NFC').toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
  }
  return out;
}

function extractLinkedCodes(meta?: Record<string, unknown>): string[] {
  if (!meta) return [];
  const raw = meta.linked_codes;
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const el of raw) {
    if (typeof el !== 'string') continue;
    const cleaned = el.trim().toUpperCase();
    if (!cleaned || seen.has(cleaned)) continue;
    seen.add(cleaned);
    out.push(cleaned);
  }
  return out;
}

function normalizeIngestedCode(rawCode: string, fallbackName: string, category: CodexCategory): string {
  const cleaned = rawCode
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');

  if (cleaned) return cleaned;

  const prefix =
    category === 'location'
      ? 'LOC'
      : category === 'item'
        ? 'ITEM'
        : category === 'mechanic_law'
          ? 'LAW'
          : category === 'faction'
            ? 'FAC'
            : category === 'foreshadowing'
              ? 'F'
              : 'CHAR';

  const slug = fallbackName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toUpperCase()
    .slice(0, 24);

  return `${prefix}_${slug || 'ENTITY'}`;
}

function mergeParsedCodexItems(
  prev: ParsedCodex01Item,
  next: ParsedCodex01Item,
): ParsedCodex01Item {
  const mergedAliases = normalizeStringArray([...(prev.aliases ?? []), ...(next.aliases ?? [])]);
  const mergedLinks = Array.from(
    new Set([
      ...extractLinkedCodes(prev.metadata),
      ...extractLinkedCodes(next.metadata),
    ]),
  );
  const mergedMeta: Record<string, unknown> | undefined =
    prev.metadata || next.metadata || mergedLinks.length > 0
      ? {
          ...(prev.metadata ?? {}),
          ...(next.metadata ?? {}),
          ...(mergedLinks.length > 0 ? { linked_codes: mergedLinks } : {}),
        }
      : undefined;

  return {
    ...prev,
    ...next,
    code: prev.code,
    name: next.name || prev.name,
    category: next.category || prev.category,
    status: next.status || prev.status,
    one_line_index: next.one_line_index || prev.one_line_index,
    public_layer: next.public_layer || prev.public_layer,
    secret_layer: next.secret_layer || prev.secret_layer,
    voice_speech: next.voice_speech || prev.voice_speech,
    current_state: next.current_state || prev.current_state,
    ...(mergedAliases.length > 0 ? { aliases: mergedAliases } : {}),
    ...(mergedMeta ? { metadata: mergedMeta } : {}),
  };
}

/**
 * 0-token diff engine comparing incoming Codex items against existing Codex entries.
 * Uses `resolveCodexMatch` to prevent duplicates by code, name, or alias and
 * merges incoming items that collapse to the same canonical code.
 */
export function diffCodexImportItems(
  incomingItems: ParsedCodex01Item[],
  existingCodex: CodexEntry[],
): CodexImportDiffReport {
  const dedupedOrder: string[] = [];
  const dedupedMap = new Map<
    string,
    {
      item: ParsedCodex01Item;
      existingEntry?: CodexEntry;
      matchedBy?: 'code' | 'name_alias';
      resolvedFromCode?: string;
    }
  >();

  for (const rawItem of incomingItems) {
    if (!rawItem || typeof rawItem.code !== 'string' || !rawItem.code.trim()) continue;
    const rawCodeTrimmed = rawItem.code.trim();
    const matched = resolveCodexMatch(rawCodeTrimmed, rawItem.name, existingCodex);
    const canonicalCode = matched ? matched.code : rawCodeTrimmed;
    const matchedBy: 'code' | 'name_alias' | undefined = matched
      ? matched.code.trim().toUpperCase() === rawCodeTrimmed.toUpperCase()
        ? 'code'
        : 'name_alias'
      : undefined;
    const resolvedFromCode =
      matched && matched.code.trim().toUpperCase() !== rawCodeTrimmed.toUpperCase()
        ? rawCodeTrimmed
        : undefined;

    const normalizedItem: ParsedCodex01Item = {
      ...rawItem,
      code: canonicalCode,
    };

    const key = canonicalCode.trim().toUpperCase();
    const existingBucket = dedupedMap.get(key);
    if (!existingBucket) {
      dedupedOrder.push(key);
      dedupedMap.set(key, {
        item: normalizedItem,
        existingEntry: matched ?? undefined,
        matchedBy,
        resolvedFromCode,
      });
    } else {
      existingBucket.item = mergeParsedCodexItems(existingBucket.item, normalizedItem);
      if (!existingBucket.resolvedFromCode && resolvedFromCode) {
        existingBucket.resolvedFromCode = resolvedFromCode;
      }
      if (!existingBucket.matchedBy && matchedBy) {
        existingBucket.matchedBy = matchedBy;
      }
    }
  }

  let createCount = 0;
  let updateCount = 0;
  let unchangedCount = 0;

  const items: CodexImportDiffItem[] = dedupedOrder.map((key) => {
    const bucket = dedupedMap.get(key)!;
    const { item, existingEntry, matchedBy, resolvedFromCode } = bucket;

    if (!existingEntry) {
      createCount += 1;
      return {
        item,
        status: 'create',
        changedFields: ['Tạo mới'],
      };
    }

    const changedFields: string[] = [];
    const addField = (label: string) => {
      if (!changedFields.includes(label)) changedFields.push(label);
    };

    const incomingName = normalizeTextForCompare(item.name);
    if (incomingName && incomingName !== normalizeTextForCompare(existingEntry.name)) {
      addField('Tên');
    }

    const incomingState = normalizeTextForCompare(item.current_state);
    if (incomingState && incomingState !== normalizeTextForCompare(existingEntry.current_state)) {
      addField('Trạng thái');
    }

    if (item.status && item.status !== existingEntry.status) {
      addField('Trạng thái');
    }

    const incomingOneLine = normalizeTextForCompare(item.one_line_index);
    if (
      incomingOneLine &&
      incomingOneLine !== normalizeTextForCompare(existingEntry.one_line_index)
    ) {
      addField('Tóm tắt 1 dòng');
    }

    const incomingPublic = normalizeTextForCompare(item.public_layer);
    if (incomingPublic && incomingPublic !== normalizeTextForCompare(existingEntry.public_layer)) {
      addField('Hồ sơ công khai');
    }

    const incomingSecret = normalizeTextForCompare(item.secret_layer);
    if (incomingSecret && incomingSecret !== normalizeTextForCompare(existingEntry.secret_layer)) {
      addField('Bí mật');
    }

    const incomingVoice = normalizeTextForCompare(item.voice_speech);
    if (incomingVoice && incomingVoice !== normalizeTextForCompare(existingEntry.voice_speech)) {
      addField('Khẩu khí');
    }

    const existingAliasKeys = new Set(
      (existingEntry.aliases ?? []).map((a) => normalizeTextForCompare(a).toLowerCase()),
    );
    const hasNewAlias = normalizeStringArray(item.aliases).some(
      (a) => !existingAliasKeys.has(normalizeTextForCompare(a).toLowerCase()),
    );
    if (hasNewAlias) {
      addField('Biệt danh');
    }

    const existingLinkKeys = new Set(extractLinkedCodes(existingEntry.metadata));
    const hasNewLink = extractLinkedCodes(item.metadata).some((c) => !existingLinkKeys.has(c));
    if (hasNewLink) {
      addField('Liên kết');
    }

    if (changedFields.length > 0) {
      updateCount += 1;
      return {
        item,
        status: 'update',
        existingEntry,
        matchedBy,
        ...(resolvedFromCode ? { resolvedFromCode } : {}),
        changedFields,
      };
    }

    unchangedCount += 1;
    return {
      item,
      status: 'unchanged',
      existingEntry,
      matchedBy,
      ...(resolvedFromCode ? { resolvedFromCode } : {}),
      changedFields: [],
    };
  });

  return {
    items,
    createCount,
    updateCount,
    unchangedCount,
  };
}

/**
 * Selects the cheapest fast model for hybrid Codex ingestion according to user settings.
 */
export function resolveCheapIngestionSlot(settings: StudioSettings): CheapIngestionSlot {
  const preferredProvider: AIProvider =
    settings.routingMode === 'per_stage'
      ? settings.stepModelMatrix?.step7_lockin?.provider ?? settings.aiProvider
      : settings.aiProvider;

  if (preferredProvider === 'deepseek') {
    return {
      provider: 'deepseek',
      model: 'deepseek-flash',
      thinkingLevel: 'off',
    };
  }

  if (preferredProvider === 'openai') {
    return {
      provider: 'openai',
      model: 'gpt-5-mini',
      thinkingLevel: 'low',
    };
  }

  if (preferredProvider === 'anthropic') {
    return {
      provider: 'anthropic',
      model: 'claude-haiku-4-5',
      thinkingLevel: 'off',
    };
  }

  return {
    provider: 'gemini',
    model: 'gemini-3.5-flash-lite',
    thinkingLevel: 'minimal',
  };
}

interface RawAiIngestItem {
  code?: unknown;
  name?: unknown;
  category?: unknown;
  status?: unknown;
  aliases?: unknown;
  one_line_index?: unknown;
  public_layer?: unknown;
  secret_layer?: unknown;
  voice_speech?: unknown;
  current_state?: unknown;
  linked_codes?: unknown;
}

interface RawAiIngestGuardrail {
  secret_code?: unknown;
  fact_summary?: unknown;
  hard_guardrail?: unknown;
  known_by?: unknown;
  unknown_to?: unknown;
}

interface RawAiIngestOutput {
  items?: RawAiIngestItem[];
  guardrails?: RawAiIngestGuardrail[];
}

function asNonEmptyString(val: unknown): string {
  return typeof val === 'string' ? val.trim() : '';
}

function inferCategoryFromCode(code: string): CodexCategory {
  const upper = code.toUpperCase();
  if (upper.startsWith('F-')) return 'foreshadowing';
  if (upper.startsWith('LOC_')) return 'location';
  if (upper.startsWith('ITEM_')) return 'item';
  if (upper.startsWith('LAW_') || /^W\d/.test(upper)) return 'mechanic_law';
  if (upper.startsWith('FAC_')) return 'faction';
  return 'character';
}

/**
 * Uses a low-cost AI model to normalize free-form notes or past chapters into
 * structured Codex cards (with aliases & linked_codes) plus Fog-of-War guardrails,
 * then runs the 0-token diff report against `existingCodex`.
 */
export async function extractCodexWithAI(
  params: ExtractCodexWithAIParams,
): Promise<ExtractCodexWithAIResult> {
  const trimmedSource = (params.rawText ?? '').trim();
  if (trimmedSource.length < MIN_AI_INGEST_CHARS) {
    throw new Error(
      `Văn bản nguồn quá ngắn (tối thiểu ${MIN_AI_INGEST_CHARS} ký tự). Hãy dán ghi chú hồ sơ hoặc đoạn chương truyện để AI phân tích.`,
    );
  }

  const truncated = trimmedSource.length > MAX_AI_INGEST_CHARS;
  const safeText = truncated ? trimmedSource.slice(0, MAX_AI_INGEST_CHARS) : trimmedSource;

  const closedSetLines = params.existingCodex
    .filter((entry) => entry.status === 'active' || entry.status === 'dormant')
    .slice(0, MAX_CLOSED_SET_ENTRIES)
    .map((entry) => `- ${entry.code}: ${entry.name}`);

  const closedSetBlock =
    closedSetLines.length > 0
      ? closedSetLines.join('\n')
      : '(Chưa có thẻ Codex nào trong dự án)';

  const slot = resolveCheapIngestionSlot(params.settings);

  const layer1FrozenPrefix = [
    'Bạn là chuyên gia chuẩn hóa Story Bible (Codex) cho tiểu thuyết mạng tiếng Việt.',
    'Nguyên tắc bắt buộc:',
    '1. Chỉ trả về DUY NHẤT 1 khối JSON hợp lệ, không kèm lời giải thích, không viết markdown ngoài khối JSON.',
    '2. Tuyệt đối không bịa đặt chi tiết ngoài văn bản nguồn.',
    '3. Mọi trường mô tả phải viết bằng tiếng Việt tự nhiên, súc tích.',
    '4. Ưu tiên tái sử dụng đúng mã (code) trong danh sách mã đóng đã có nếu cùng thực thể để tránh trùng lặp.',
  ].join('\n');

  const layer2RoleTone =
    params.sourceKind === 'free_notes'
      ? [
          'Chế độ: Tách từ GHI CHÚ / HỒ SƠ TỰ DO.',
          'Hãy tách đầy đủ nhân vật (CHAR_*), địa điểm (LOC_*), vật phẩm (ITEM_*), thế lực (FAC_*), luật hệ thống/quy tắc thế giới (LAW_*), phục bút (F-xxx) và các rào chắn bí mật (guardrails) xuất hiện trong ghi chú.',
          'Trích xuất biệt danh (aliases) và mã liên kết (linked_codes) nếu văn bản có nhắc tới.',
        ].join('\n')
      : [
          'Chế độ: Hút ngược từ CHƯƠNG TRUYỆN CŨ.',
          'Hãy trích xuất các thực thể quan trọng thực sự xuất hiện trong đoạn truyện (nhân vật có tên, địa điểm, vật phẩm đáng chú ý, thế lực, phục bút hoặc bí mật chưa lộ).',
          'Với mỗi thực thể, ghi rõ current_state (1-2 câu phản ánh tình trạng ở cuối đoạn trích) và linked_codes giữa các thực thể liên quan trực tiếp.',
        ].join('\n');

  const layer3DynamicPayload = [
    '### DANH SÁCH MÃ ĐÓNG HIỆN CÓ (tối đa 80 mục active/dormant)',
    closedSetBlock,
    '',
    '### HỢP ĐỒNG JSON BẮT BUỘC',
    '{"items":[{"code":"CHAR_TEN","name":"Tên","category":"character|location|item|mechanic_law|foreshadowing|faction","status":"active|dormant","aliases":["..."],"one_line_index":"<=15 từ","public_layer":"...","secret_layer":"...","voice_speech":"...","current_state":"1-2 câu hiện tại","linked_codes":["..."]}],"guardrails":[{"secret_code":"SEC_...","fact_summary":"...","hard_guardrail":true,"known_by":["CHAR_..."],"unknown_to":["CHAR_..."]}]}',
    '',
    '### VĂN BẢN NGUỒN CẦN CHUẨN HÓA',
    safeText,
  ].join('\n');

  const aiResult = await invokeAIProxy({
    provider: slot.provider,
    model: slot.model,
    thinkingLevel: slot.thinkingLevel,
    executionMode: 'client',
    explicitCacheEnabled: false,
    stepKey: 'hybrid_codex_ingest',
    layer1FrozenPrefix,
    layer2RoleTone,
    layer3DynamicPayload,
    signal: params.signal,
  });

  const parsedJson = extractJsonFromOutput<RawAiIngestOutput | RawAiIngestItem[]>(aiResult.text);
  if (!parsedJson || typeof parsedJson !== 'object') {
    throw new Error('AI không trả về dữ liệu JSON hợp lệ. Hãy thử lại hoặc thu gọn đoạn văn bản nguồn.');
  }

  const rawItems: RawAiIngestItem[] = Array.isArray(parsedJson)
    ? parsedJson
    : Array.isArray(parsedJson.items)
      ? parsedJson.items
      : [];

  const rawGuardrails: RawAiIngestGuardrail[] =
    !Array.isArray(parsedJson) && Array.isArray(parsedJson.guardrails)
      ? parsedJson.guardrails
      : [];

  const items: ParsedCodex01Item[] = [];
  for (const raw of rawItems) {
    if (!raw || typeof raw !== 'object') continue;
    const rawName = asNonEmptyString(raw.name);
    const rawCode = asNonEmptyString(raw.code);
    if (!rawName && !rawCode) continue;

    const rawCat = asNonEmptyString(raw.category).toLowerCase() as CodexCategory;
    const category: CodexCategory = VALID_AI_CATEGORIES.has(rawCat)
      ? rawCat
      : inferCategoryFromCode(rawCode);

    const code = normalizeIngestedCode(rawCode, rawName || rawCode, category);
    const name = rawName || code;
    const rawStatus = asNonEmptyString(raw.status).toLowerCase();
    const status: CodexStatus = rawStatus === 'dormant' ? 'dormant' : 'active';

    const aliases = normalizeStringArray(raw.aliases);
    const linkedCodes = normalizeStringArray(raw.linked_codes)
      .map((c) => c.toUpperCase())
      .filter((c) => c !== code);

    const currentState = asNonEmptyString(raw.current_state);
    const oneLine = asNonEmptyString(raw.one_line_index);
    const publicLayer = asNonEmptyString(raw.public_layer);
    const secretLayer = asNonEmptyString(raw.secret_layer);
    const voiceSpeech = asNonEmptyString(raw.voice_speech);

    const metadata: Record<string, unknown> = { source: 'ai_ingest' };
    if (linkedCodes.length > 0) {
      metadata.linked_codes = linkedCodes;
    }

    items.push({
      code,
      name,
      category,
      status,
      ...(aliases.length > 0 ? { aliases } : {}),
      ...(oneLine ? { one_line_index: oneLine } : {}),
      ...(publicLayer ? { public_layer: publicLayer } : {}),
      ...(secretLayer ? { secret_layer: secretLayer } : {}),
      ...(voiceSpeech ? { voice_speech: voiceSpeech } : {}),
      current_state: currentState || oneLine || publicLayer || name,
      metadata,
    });
  }

  const guardrails: ParsedGuardrail01Item[] = [];
  for (const rawG of rawGuardrails) {
    if (!rawG || typeof rawG !== 'object') continue;
    const factSummary = asNonEmptyString(rawG.fact_summary);
    const rawSecretCode = asNonEmptyString(rawG.secret_code);
    if (!factSummary) continue;

    const secretCode = normalizeIngestedCode(
      rawSecretCode || 'SEC_AUTO',
      factSummary.slice(0, 24),
      'mechanic_law',
    );
    const normalizedSecretCode = secretCode.startsWith('SEC_') ? secretCode : `SEC_${secretCode}`;
    const knownBy = normalizeStringArray(rawG.known_by).map((c) => c.toUpperCase());
    const unknownTo = normalizeStringArray(rawG.unknown_to).map((c) => c.toUpperCase());

    guardrails.push({
      secret_code: normalizedSecretCode,
      fact_summary: factSummary,
      hard_guardrail: rawG.hard_guardrail !== false,
      ...(knownBy.length > 0 ? { known_by: knownBy } : {}),
      ...(unknownTo.length > 0 ? { unknown_to: unknownTo } : {}),
    });
  }

  const diff = diffCodexImportItems(items, params.existingCodex);
  const parsedProfile: ParsedHotProfile01 = {
    items: diff.items.map((d) => d.item),
    guardrails,
    relationships: [],
    rpgProfile: null,
    noRepeatChecklist: '',
    bridgeExcerpt: '',
    latestChapterSummary: '',
    chapterSummaries: [],
  };

  return {
    parsedProfile,
    diff,
    log: aiResult.log,
    truncated,
  };
}
