import React, { useMemo } from 'react';
import type { LintMatch } from '../../types/linter';
import type { InteractiveSoftFixCard } from '../../types/pipeline';

export interface LintMarkerRailProps {
  text: string;
  lintMatches: LintMatch[];
  pendingSoftFixCards?: InteractiveSoftFixCard[];
  hasBottomNav: boolean;
  onJumpToLintMatch: (matchId: string) => void;
  onOpenReviewSheet: () => void;
}

interface RawMarker {
  pct: number;
  kind: 'error' | 'warning' | 'soft';
  priority: number;
  matchId?: string;
  label: string;
}

interface ClusteredMarker {
  pct: number;
  kind: 'error' | 'warning' | 'soft';
  priority: number;
  count: number;
  matchId?: string;
  label: string;
}

const CLUSTER_THRESHOLD_PCT = 2.5;
const MAX_CLUSTERS = 35;

/**
 * Ultra-slim right-edge marker timeline for `lint` mode (zero backdrop-blur).
 * Clusters closely spaced issues (< 2.5%) to stay <= ~35 DOM nodes for 90Hz scroll.
 */
export const LintMarkerRail: React.FC<LintMarkerRailProps> = ({
  text,
  lintMatches,
  pendingSoftFixCards = [],
  hasBottomNav,
  onJumpToLintMatch,
  onOpenReviewSheet,
}) => {
  const clusters = useMemo<ClusteredMarker[]>(() => {
    const textLen = Math.max(1, text.length);
    const raw: RawMarker[] = [];

    for (const m of lintMatches) {
      const pct = Math.max(2, Math.min(98, (m.start / textLen) * 100));
      const isError = m.severity === 'error';
      raw.push({
        pct,
        kind: isError ? 'error' : 'warning',
        priority: isError ? 3 : 2,
        matchId: m.id,
        label: isError ? `Lỗi đỏ: ${m.matchedText}` : `Cảnh báo: ${m.matchedText}`,
      });
    }

    for (const card of pendingSoftFixCards) {
      if (card.status !== 'pending' || !card.quote?.trim()) continue;
      const idx = text.indexOf(card.quote.trim());
      if (idx < 0) continue;
      const pct = Math.max(2, Math.min(98, (idx / textLen) * 100));
      raw.push({
        pct,
        kind: 'soft',
        priority: 1,
        label: `Gợi ý mềm: ${card.badge}`,
      });
    }

    if (raw.length === 0) return [];
    raw.sort((a, b) => a.pct - b.pct);

    const out: ClusteredMarker[] = [];
    for (const item of raw) {
      const prev = out[out.length - 1];
      if (prev && item.pct - prev.pct < CLUSTER_THRESHOLD_PCT) {
        prev.count += 1;
        if (item.priority > prev.priority) {
          prev.kind = item.kind;
          prev.priority = item.priority;
          prev.matchId = item.matchId;
          prev.label = item.label;
        }
      } else {
        out.push({
          pct: item.pct,
          kind: item.kind,
          priority: item.priority,
          count: 1,
          matchId: item.matchId,
          label: item.label,
        });
      }
    }

    if (out.length <= MAX_CLUSTERS) return out;
    // Downsample evenly while preserving highest-priority markers
    const step = out.length / MAX_CLUSTERS;
    const sampled: ClusteredMarker[] = [];
    for (let i = 0; i < MAX_CLUSTERS; i += 1) {
      const idx = Math.min(out.length - 1, Math.floor(i * step));
      sampled.push(out[idx]);
    }
    return sampled;
  }, [text, lintMatches, pendingSoftFixCards]);

  if (clusters.length === 0) return null;

  return (
    <nav
      aria-label="Thanh dò lỗi dọc trong chương"
      className={`fixed right-1 top-20 z-20 w-3.5 flex flex-col items-center pointer-events-none ${
        hasBottomNav
          ? 'bottom-[calc(env(safe-area-inset-bottom,0px)+4.75rem)] lg:bottom-6'
          : 'bottom-6'
      }`}
    >
      <div className="relative w-[6px] h-full rounded-full sepia:bg-[#DDD0B3]/55 dark:bg-[#2E2E2E]/60 oled:bg-[#242424]/70">
        {clusters.map((marker, idx) => {
          const colorClass =
            marker.kind === 'error'
              ? 'bg-red-500'
              : marker.kind === 'warning'
                ? 'bg-amber-500'
                : 'sepia:bg-[#8C5E1A] dark:bg-[#60A5FA] oled:bg-[#60A5FA]';

          return (
            <button
              key={`${marker.kind}-${idx}-${Math.round(marker.pct)}`}
              type="button"
              onClick={() => {
                if (marker.matchId) {
                  onJumpToLintMatch(marker.matchId);
                } else {
                  onOpenReviewSheet();
                }
              }}
              aria-label={
                marker.count > 1
                  ? `${marker.label} (${marker.count} mục gần nhau)`
                  : marker.label
              }
              title={
                marker.count > 1
                  ? `${marker.label} (${marker.count} mục)`
                  : marker.label
              }
              style={{ top: `${marker.pct}%` }}
              className="pointer-events-auto absolute left-1/2 -translate-x-1/2 -translate-y-1/2 w-5 h-4 flex items-center justify-center cursor-pointer nf-tap"
            >
              <span
                className={`block w-[6px] rounded-full shadow-xs ${colorClass} ${
                  marker.count > 1 ? 'h-2.5' : 'h-1.5'
                }`}
              />
            </button>
          );
        })}
      </div>
    </nav>
  );
};
