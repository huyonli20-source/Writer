export const WORD_COUNT_MIN_TARGET = 1500;
export const WORD_COUNT_MAX_TARGET = 2000;
export const DEFAULT_CHAPTER_PREMISE = 'Khởi tạo nhịp mới từ đề cương.';

export type WordGoalState = 'empty' | 'below' | 'optimal' | 'over';

export interface WordGoalStatus {
  state: WordGoalState;
  progressPct: number;
  minMarkerPct: number;
  remainingToMin: number;
  overMaxBy: number;
  label: string;
}

export function getWordGoalStatus(
  wordCount: number,
  minTarget = WORD_COUNT_MIN_TARGET,
  maxTarget = WORD_COUNT_MAX_TARGET,
): WordGoalStatus {
  const safeCount = Number.isFinite(wordCount) ? Math.max(0, Math.floor(wordCount)) : 0;
  const safeMax = Math.max(1, maxTarget);
  const safeMin = Math.min(Math.max(0, minTarget), safeMax);
  const progressPct = Math.min(100, Math.max(0, Math.round((safeCount / safeMax) * 100)));
  const minMarkerPct = Math.round((safeMin / safeMax) * 100);

  if (safeCount <= 0) {
    return {
      state: 'empty',
      progressPct,
      minMarkerPct,
      remainingToMin: safeMin,
      overMaxBy: 0,
      label: `Mục tiêu ${safeMin.toLocaleString('vi-VN')}–${safeMax.toLocaleString('vi-VN')} chữ`,
    };
  }

  if (safeCount < safeMin) {
    const remainingToMin = safeMin - safeCount;
    return {
      state: 'below',
      progressPct,
      minMarkerPct,
      remainingToMin,
      overMaxBy: 0,
      label: `Còn ${remainingToMin.toLocaleString('vi-VN')} chữ đạt mốc`,
    };
  }

  if (safeCount <= safeMax) {
    return {
      state: 'optimal',
      progressPct,
      minMarkerPct,
      remainingToMin: 0,
      overMaxBy: 0,
      label: 'Đạt chuẩn đăng',
    };
  }

  const overMaxBy = safeCount - safeMax;
  return {
    state: 'over',
    progressPct,
    minMarkerPct,
    remainingToMin: 0,
    overMaxBy,
    label: `Vượt +${overMaxBy.toLocaleString('vi-VN')} chữ`,
  };
}

export function mergeChapterPremise(
  currentPremise: string | undefined,
  incomingText: string,
  mode: 'append' | 'replace',
): string {
  const cleanIncoming = incomingText.trim();
  const cleanCurrent = (currentPremise ?? '').trim();

  if (!cleanIncoming) {
    return cleanCurrent;
  }

  if (mode === 'replace') {
    return cleanIncoming;
  }

  if (!cleanCurrent || cleanCurrent === DEFAULT_CHAPTER_PREMISE) {
    return cleanIncoming;
  }

  return `${cleanCurrent}\n\n${cleanIncoming}`;
}
