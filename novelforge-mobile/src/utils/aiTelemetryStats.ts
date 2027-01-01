import type { PipelineRunRecord, PipelineStepLog } from '../types/pipeline';

export const AI_USAGE_EXTRA_STORAGE_KEY = 'novelforge_ai_usage_extra_v1';
const MAX_EXTRA_LOGS = 100;

export interface ExtraAiTelemetryEntry {
  projectId: string;
  chapterNum: number;
  log: PipelineStepLog;
}

export interface AiTelemetryBucket {
  callCount: number;
  inputTokens: number;
  cachedTokens: number;
  outputTokens: number;
  cacheHitPct: number;
  costUsd: number;
}

export interface AiTelemetrySummary {
  monthLabel: string;
  chapter: AiTelemetryBucket;
  month: AiTelemetryBucket;
}

export function getLocalMonthKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getLocalMonthLabel(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${m}/${y}`;
}

export function readExtraAiTelemetryLogs(): ExtraAiTelemetryEntry[] {
  try {
    const raw = globalThis.localStorage?.getItem(AI_USAGE_EXTRA_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is ExtraAiTelemetryEntry =>
        Boolean(item) &&
        typeof item.projectId === 'string' &&
        typeof item.chapterNum === 'number' &&
        Boolean(item.log) &&
        typeof item.log === 'object',
    );
  } catch {
    return [];
  }
}

export function appendExtraAiTelemetryLog(
  entry: ExtraAiTelemetryEntry,
): ExtraAiTelemetryEntry[] {
  const prev = readExtraAiTelemetryLogs();
  const next = [...prev, entry].slice(-MAX_EXTRA_LOGS);
  try {
    globalThis.localStorage?.setItem(AI_USAGE_EXTRA_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

function isCountedApiLog(log: PipelineStepLog): boolean {
  if (!log) return false;
  if (log.provider === 'pure_code') return false;
  const mode = String(log.cache_mode ?? '');
  if (mode === 'pure_code' || mode === 'manual' || mode === 'manual_paste') return false;
  return true;
}

function createEmptyBucket(): AiTelemetryBucket {
  return {
    callCount: 0,
    inputTokens: 0,
    cachedTokens: 0,
    outputTokens: 0,
    cacheHitPct: 0,
    costUsd: 0,
  };
}

function addLogToBucket(bucket: AiTelemetryBucket, log: PipelineStepLog): void {
  const input = Math.max(0, Number(log.input_tokens) || 0);
  const cached = Math.max(0, Number(log.cached_tokens) || 0);
  const output = Math.max(0, Number(log.output_tokens) || 0);
  const cost = Math.max(0, Number(log.est_cost_usd) || 0);

  bucket.callCount += 1;
  bucket.inputTokens += input;
  bucket.cachedTokens += cached;
  bucket.outputTokens += output;
  bucket.costUsd += cost;
}

function finalizeBucket(bucket: AiTelemetryBucket): AiTelemetryBucket {
  return {
    ...bucket,
    cacheHitPct:
      bucket.inputTokens > 0
        ? Math.min(100, Math.round((bucket.cachedTokens / bucket.inputTokens) * 100))
        : 0,
    costUsd: Math.round(bucket.costUsd * 1_000_000) / 1_000_000,
  };
}

function logMatchesMonth(log: PipelineStepLog, targetMonthKey: string): boolean {
  if (!log.completed_at) return false;
  const parsed = new Date(log.completed_at);
  if (Number.isNaN(parsed.getTime())) return false;
  return getLocalMonthKey(parsed) === targetMonthKey;
}

export function aggregateAiTelemetry(params: {
  pipelineRuns: PipelineRunRecord[];
  extraLogs?: ExtraAiTelemetryEntry[];
  projectId: string;
  currentChapterNum: number;
  now?: Date;
}): AiTelemetrySummary {
  const {
    pipelineRuns,
    extraLogs = [],
    projectId,
    currentChapterNum,
    now = new Date(),
  } = params;

  const targetMonthKey = getLocalMonthKey(now);
  const chapterBucket = createEmptyBucket();
  const monthBucket = createEmptyBucket();

  for (const run of pipelineRuns) {
    if (run.project_id !== projectId) continue;
    for (const log of run.step_logs ?? []) {
      if (!isCountedApiLog(log)) continue;
      if (run.chapter_num === currentChapterNum) {
        addLogToBucket(chapterBucket, log);
      }
      if (logMatchesMonth(log, targetMonthKey)) {
        addLogToBucket(monthBucket, log);
      }
    }
  }

  for (const entry of extraLogs) {
    if (entry.projectId !== projectId) continue;
    const log = entry.log;
    if (!isCountedApiLog(log)) continue;
    if (entry.chapterNum === currentChapterNum) {
      addLogToBucket(chapterBucket, log);
    }
    if (logMatchesMonth(log, targetMonthKey)) {
      addLogToBucket(monthBucket, log);
    }
  }

  return {
    monthLabel: getLocalMonthLabel(now),
    chapter: finalizeBucket(chapterBucket),
    month: finalizeBucket(monthBucket),
  };
}

export function formatCompactTokens(tokens: number): string {
  const safe = Math.max(0, Math.round(tokens));
  if (safe >= 1_000_000) {
    return `${(safe / 1_000_000).toFixed(1).replace('.', ',')}M`;
  }
  if (safe >= 1000) {
    return `${(safe / 1000).toFixed(safe >= 10_000 ? 0 : 1).replace('.', ',')}k`;
  }
  return safe.toLocaleString('vi-VN');
}
