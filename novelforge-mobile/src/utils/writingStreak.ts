export const WRITING_STREAK_STORAGE_KEY = 'novelforge_writing_streak_v1';
export const DEFAULT_DAILY_WORD_GOAL = 1500;
const MIN_DAILY_WORD_GOAL = 200;
const MAX_DAILY_WORD_GOAL = 20000;
const MAX_STORED_DAYS = 365;
const MAX_SINGLE_RECORD_DELTA = 10000;

export interface WritingStreakStore {
  version: 1;
  dailyGoal: number;
  days: Record<string, number>;
}

export interface StreakDayEntry {
  dateKey: string;
  dayLabel: string;
  words: number;
  metGoal: boolean;
}

export interface WritingStreakSummary {
  currentStreak: number;
  longestStreak: number;
  todayWords: number;
  dailyGoal: number;
  todayPct: number;
  last7Days: StreakDayEntry[];
}

const DAY_LABELS_VI = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'] as const;

/**
 * Formats a Date into local YYYY-MM-DD (UTC+7 safe; never uses toISOString()).
 */
export function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseLocalDateKey(dateKey: string): Date | null {
  const m = dateKey.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const d = Number(m[3]);
  const dt = new Date(y, mo, d);
  if (Number.isNaN(dt.getTime())) return null;
  return dt;
}

function addDaysLocal(date: Date, deltaDays: number): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  copy.setDate(copy.getDate() + deltaDays);
  return copy;
}

function clampDailyGoal(goal: number): number {
  if (!Number.isFinite(goal)) return DEFAULT_DAILY_WORD_GOAL;
  return Math.max(MIN_DAILY_WORD_GOAL, Math.min(MAX_DAILY_WORD_GOAL, Math.round(goal)));
}

function pruneDays(days: Record<string, number>): Record<string, number> {
  const entries = Object.entries(days)
    .filter(([k, v]) => /^\d{4}-\d{2}-\d{2}$/.test(k) && typeof v === 'number' && Number.isFinite(v) && v > 0)
    .sort(([a], [b]) => a.localeCompare(b));
  const kept = entries.length > MAX_STORED_DAYS ? entries.slice(-MAX_STORED_DAYS) : entries;
  const out: Record<string, number> = {};
  for (const [k, v] of kept) {
    out[k] = Math.round(v);
  }
  return out;
}

export function createEmptyWritingStreakStore(): WritingStreakStore {
  return {
    version: 1,
    dailyGoal: DEFAULT_DAILY_WORD_GOAL,
    days: {},
  };
}

export function readWritingStreakStore(): WritingStreakStore {
  try {
    const raw = globalThis.localStorage?.getItem(WRITING_STREAK_STORAGE_KEY);
    if (!raw) return createEmptyWritingStreakStore();
    const parsed = JSON.parse(raw) as Partial<WritingStreakStore>;
    if (!parsed || typeof parsed !== 'object') return createEmptyWritingStreakStore();
    return {
      version: 1,
      dailyGoal: clampDailyGoal(
        typeof parsed.dailyGoal === 'number' ? parsed.dailyGoal : DEFAULT_DAILY_WORD_GOAL,
      ),
      days: parsed.days && typeof parsed.days === 'object' ? pruneDays(parsed.days) : {},
    };
  } catch {
    return createEmptyWritingStreakStore();
  }
}

export function writeWritingStreakStore(store: WritingStreakStore): void {
  try {
    globalThis.localStorage?.setItem(
      WRITING_STREAK_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        dailyGoal: clampDailyGoal(store.dailyGoal),
        days: pruneDays(store.days),
      }),
    );
  } catch {
    // Ignore storage quota/availability errors
  }
}

export function recordWordsDelta(
  deltaWords: number,
  now: Date = new Date(),
  baseStore?: WritingStreakStore,
): WritingStreakStore {
  const store = baseStore ? { ...baseStore, days: { ...baseStore.days } } : readWritingStreakStore();
  if (!Number.isFinite(deltaWords) || deltaWords <= 0) {
    return store;
  }
  const safeDelta = Math.min(MAX_SINGLE_RECORD_DELTA, Math.round(deltaWords));
  if (safeDelta <= 0) return store;

  const key = getLocalDateKey(now);
  store.days[key] = (store.days[key] ?? 0) + safeDelta;
  const pruned: WritingStreakStore = {
    version: 1,
    dailyGoal: clampDailyGoal(store.dailyGoal),
    days: pruneDays(store.days),
  };
  if (!baseStore) {
    writeWritingStreakStore(pruned);
  }
  return pruned;
}

export function setDailyWordGoal(
  goal: number,
  baseStore?: WritingStreakStore,
): WritingStreakStore {
  const store = baseStore ? { ...baseStore, days: { ...baseStore.days } } : readWritingStreakStore();
  const next: WritingStreakStore = {
    version: 1,
    dailyGoal: clampDailyGoal(goal),
    days: pruneDays(store.days),
  };
  if (!baseStore) {
    writeWritingStreakStore(next);
  }
  return next;
}

export function computeWritingStreakSummary(
  store: WritingStreakStore,
  now: Date = new Date(),
): WritingStreakSummary {
  const dailyGoal = clampDailyGoal(store.dailyGoal);
  const todayKey = getLocalDateKey(now);
  const todayWords = Math.max(0, Math.round(store.days[todayKey] ?? 0));
  const todayPct = Math.min(100, Math.round((todayWords / Math.max(1, dailyGoal)) * 100));

  // Current streak: consecutive days backwards from today; if today has 0 words, allow streak from yesterday
  let currentStreak = 0;
  let cursor = todayWords > 0 ? new Date(now.getFullYear(), now.getMonth(), now.getDate()) : addDaysLocal(now, -1);
  while (true) {
    const key = getLocalDateKey(cursor);
    if ((store.days[key] ?? 0) > 0) {
      currentStreak += 1;
      cursor = addDaysLocal(cursor, -1);
    } else {
      break;
    }
  }

  // Longest streak across all recorded positive days
  const activeDates = Object.entries(store.days)
    .filter(([, w]) => w > 0)
    .map(([k]) => k)
    .sort((a, b) => a.localeCompare(b));

  let longestStreak = 0;
  let run = 0;
  let prevDate: Date | null = null;
  for (const key of activeDates) {
    const dt = parseLocalDateKey(key);
    if (!dt) continue;
    if (prevDate) {
      const diffMs =
        new Date(dt.getFullYear(), dt.getMonth(), dt.getDate()).getTime() -
        new Date(prevDate.getFullYear(), prevDate.getMonth(), prevDate.getDate()).getTime();
      const diffDays = Math.round(diffMs / 86_400_000);
      run = diffDays === 1 ? run + 1 : 1;
    } else {
      run = 1;
    }
    if (run > longestStreak) longestStreak = run;
    prevDate = dt;
  }

  const last7Days: StreakDayEntry[] = [];
  for (let offset = -6; offset <= 0; offset += 1) {
    const dt = addDaysLocal(now, offset);
    const dateKey = getLocalDateKey(dt);
    const words = Math.max(0, Math.round(store.days[dateKey] ?? 0));
    last7Days.push({
      dateKey,
      dayLabel: DAY_LABELS_VI[dt.getDay()],
      words,
      metGoal: words >= dailyGoal,
    });
  }

  return {
    currentStreak,
    longestStreak,
    todayWords,
    dailyGoal,
    todayPct,
    last7Days,
  };
}
