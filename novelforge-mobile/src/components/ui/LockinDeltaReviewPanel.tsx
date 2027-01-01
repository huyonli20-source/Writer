import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Lock,
  ShieldAlert,
} from 'lucide-react';
import type { CodexEntry } from '../../types/database';
import type { LockinDelta } from '../../types/pipeline';
import {
  createDefaultLockinSelection,
  filterLockinDeltaBySelection,
  hasRpgDeltaChanges,
  hasWorldTimeChanges,
  type LockinSelectionState,
} from '../../engines/extractionVerifier';

export interface LockinDeltaReviewPanelProps {
  chapterNum: number;
  delta: LockinDelta;
  codexEntries: CodexEntry[];
  committing?: boolean;
  submitLabel?: string;
  onCommit: (filteredDelta: LockinDelta) => Promise<void>;
}

const ACTION_LABELS: Record<LockinDelta['codex_updates'][number]['action'], string> = {
  update: 'Cập nhật',
  create: 'Tạo mới',
  dormant: 'Tạm khuất',
  archive: 'Lưu trữ',
};

const ACTION_BADGE_CLASSES: Record<LockinDelta['codex_updates'][number]['action'], string> = {
  update:
    'sepia:bg-[#C89B54]/16 sepia:text-[#7A5114] sepia:border-[#C89B54]/35 dark:bg-[#3B82F6]/18 dark:text-[#93C5FD] dark:border-[#3B82F6]/35',
  create:
    'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/35',
  dormant:
    'sepia:bg-[#EAE0C8] sepia:text-[#6F5F4B] sepia:border-[#D5C6A5] dark:bg-[#2A2A2A] dark:text-[#C4C4C4] dark:border-[#3A3A3A]',
  archive:
    'bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/30',
};

const FORESHADOW_LABELS: Record<LockinDelta['foreshadowing_updates'][number]['status'], string> = {
  open: 'Mở mới',
  progressed: 'Tiến triển',
  closed: 'Đã khép',
};

const STAT_LABELS: Record<string, string> = {
  str: 'Sức mạnh',
  con: 'Thể chất',
  agi: 'Nhanh nhẹn',
  spi: 'Tinh thần',
};

const CURRENCY_LABELS: Record<string, string> = {
  gold: 'Kim tệ',
  silver: 'Ngân tệ',
  copper: 'Đồng tệ',
  contribution: 'Cống hiến',
};

function EvidenceBadge({ verified }: { verified?: boolean }) {
  if (verified === true) {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium border border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
        <CheckCircle2 className="w-3 h-3 shrink-0" />
        <span>Khớp nguyên văn</span>
      </span>
    );
  }
  if (verified === false) {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium border border-amber-500/40 bg-amber-500/12 text-amber-800 dark:text-amber-300 whitespace-nowrap">
        <ShieldAlert className="w-3 h-3 shrink-0" />
        <span>Chưa khớp nguyên văn</span>
      </span>
    );
  }
  return null;
}

function CheckboxBox({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
        checked
          ? 'sepia:bg-[#C89B54] sepia:border-[#C89B54] sepia:text-[#141414] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] dark:border-[#3B82F6] dark:text-white'
          : 'sepia:border-[#CBBBA0] sepia:bg-[#FAF5E8] dark:border-[#404040] dark:bg-[#141414] oled:border-[#3A3A3A] oled:bg-black'
      }`}
    >
      {checked && <Check className="w-3.5 h-3.5 stroke-[2.75]" />}
    </span>
  );
}

export const LockinDeltaReviewPanel: React.FC<LockinDeltaReviewPanelProps> = ({
  chapterNum,
  delta,
  codexEntries,
  committing = false,
  submitLabel,
  onCommit,
}) => {
  const [selection, setSelection] = useState<LockinSelectionState>(() =>
    createDefaultLockinSelection(delta),
  );

  useEffect(() => {
    setSelection(createDefaultLockinSelection(delta));
  }, [delta]);

  const codexByUpper = useMemo(() => {
    const map = new Map<string, CodexEntry>();
    for (const c of codexEntries) {
      map.set(c.code.trim().toUpperCase(), c);
    }
    return map;
  }, [codexEntries]);

  const hasMeta = Boolean(delta.summary_short?.trim() || delta.no_repeat_checklist?.trim());
  const hasWorldTime = hasWorldTimeChanges(delta);
  const hasRpg = hasRpgDeltaChanges(delta.rpg_delta);
  const codexUpdates = delta.codex_updates ?? [];
  const knowledgeUpdates = delta.knowledge_updates ?? [];
  const foreshadowingUpdates = delta.foreshadowing_updates ?? [];
  const arcMarks = delta.arc_03_marks ?? [];
  const milestoneAlerts = delta.milestone_alerts ?? [];

  const totalCount =
    (hasMeta ? 1 : 0) +
    (hasWorldTime ? 1 : 0) +
    (hasRpg ? 1 : 0) +
    codexUpdates.length +
    knowledgeUpdates.length +
    foreshadowingUpdates.length +
    arcMarks.length;

  const selectedCount =
    (hasMeta && selection.includeMeta ? 1 : 0) +
    (hasWorldTime && selection.includeWorldTime !== false ? 1 : 0) +
    (hasRpg && selection.includeRpg ? 1 : 0) +
    selection.codexIndices.length +
    selection.knowledgeIndices.length +
    selection.foreshadowingIndices.length +
    selection.arcMarkIndices.length;

  const toggleIndex = (
    key: 'codexIndices' | 'knowledgeIndices' | 'foreshadowingIndices' | 'arcMarkIndices',
    idx: number,
  ) => {
    setSelection((prev) => {
      const exists = prev[key].includes(idx);
      const nextArr = exists ? prev[key].filter((i) => i !== idx) : [...prev[key], idx];
      return { ...prev, [key]: nextArr };
    });
  };

  const handleSelectAll = () => {
    setSelection({
      includeMeta: hasMeta,
      includeRpg: hasRpg,
      includeWorldTime: hasWorldTime,
      codexIndices: codexUpdates.map((_, i) => i),
      knowledgeIndices: knowledgeUpdates.map((_, i) => i),
      foreshadowingIndices: foreshadowingUpdates.map((_, i) => i),
      arcMarkIndices: arcMarks.map((_, i) => i),
    });
  };

  const handleSelectVerifiedOnly = () => {
    setSelection(createDefaultLockinSelection(delta));
  };

  const rpgBadges = useMemo(() => {
    const badges: string[] = [];
    const rpg = delta.rpg_delta;
    if (!rpg) return badges;
    if (rpg.realm?.trim()) {
      badges.push(`Cảnh giới: ${rpg.realm.trim()}`);
    }
    if (typeof rpg.lilith_tier === 'number') {
      badges.push(`AI Giai đoạn ${rpg.lilith_tier}`);
    }
    if (typeof rpg.age === 'number') {
      badges.push(`Tuổi: ${rpg.age}`);
    } else if (typeof rpg.age_delta === 'number' && rpg.age_delta !== 0) {
      badges.push(`Tuổi: ${rpg.age_delta > 0 ? `+${rpg.age_delta}` : rpg.age_delta}`);
    }
    for (const [k, v] of Object.entries(rpg.stat_changes ?? {})) {
      if (typeof v === 'number' && v !== 0) {
        const label = STAT_LABELS[k.toLowerCase()] ?? k.toUpperCase();
        badges.push(`${label} ${v > 0 ? `+${v}` : v}`);
      }
    }
    for (const [k, v] of Object.entries(rpg.currency_delta ?? {})) {
      if (typeof v === 'number' && v !== 0) {
        const label = CURRENCY_LABELS[k.toLowerCase()] ?? k;
        badges.push(`${label} ${v > 0 ? `+${v}` : v}`);
      }
    }
    for (const sk of rpg.skill_updates ?? []) {
      const parts = [sk.name];
      if (typeof sk.level === 'number') parts.push(`C${sk.level}`);
      if (sk.max) parts.push('MAX');
      else if (typeof sk.progress === 'number') parts.push(`${sk.progress}%`);
      badges.push(`Kỹ năng: ${parts.join(' ')}`);
    }
    for (const tech of rpg.techniques_add ?? []) {
      if (tech?.trim()) badges.push(`+ Công pháp: ${tech.trim()}`);
    }
    for (const tr of rpg.traits_add ?? []) {
      if (tr?.trim()) badges.push(`+ Đặc tính: ${tr.trim()}`);
    }
    for (const item of rpg.inventory_add ?? []) {
      badges.push(`+ ${item.name}${item.qty && item.qty !== '1' ? ` (${item.qty})` : ''}`);
    }
    for (const name of rpg.inventory_remove ?? []) {
      badges.push(`- ${name}`);
    }
    return badges;
  }, [delta.rpg_delta]);

  const handleCommit = async () => {
    const filtered = filterLockinDeltaBySelection(delta, selection);
    await onCommit(filtered);
  };

  return (
    <div className="rounded-2xl border sepia:border-[#C89B54]/45 dark:border-[#3B82F6]/40 sepia:bg-[#FAF5E8] dark:bg-[#171717] oled:bg-[#101010] oled:border-[#2F2F2F] p-3.5 space-y-3 text-xs">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h4 className="font-display text-sm font-semibold text-[#231B12] dark:text-[#F5F5F5] flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 sepia:text-[#8C5E1A] dark:text-[#60A5FA] shrink-0" />
            <span>Duyệt biến động trước khi Khóa sổ</span>
          </h4>
          <p className="text-[11px] font-mono tabular-nums text-[#6F5F4B] dark:text-[#A1A1AA] mt-0.5">
            Đã chọn {selectedCount}/{totalCount} mục
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleSelectAll}
            className="min-h-[30px] px-2.5 rounded-lg border sepia:border-[#DFD2B6] sepia:bg-[#F4ECD8] dark:border-[#303030] dark:bg-[#222222] oled:border-[#2F2F2F] oled:bg-[#181818] text-[11px] font-medium text-[#5D4E3B] dark:text-[#D4D4D8] whitespace-nowrap nf-tap cursor-pointer"
          >
            Chọn hết
          </button>
          <button
            type="button"
            onClick={handleSelectVerifiedOnly}
            className="min-h-[30px] px-2.5 rounded-lg border sepia:border-[#C89B54]/40 sepia:bg-[#C89B54]/10 dark:border-[#3B82F6]/40 dark:bg-[#3B82F6]/15 text-[11px] font-medium sepia:text-[#8C5E1A] dark:text-[#93C5FD] whitespace-nowrap nf-tap cursor-pointer"
          >
            Chỉ chọn đã khớp
          </button>
        </div>
      </div>

      {/* Milestone alerts */}
      {milestoneAlerts.length > 0 && (
        <div className="rounded-xl border border-amber-500/45 bg-amber-500/12 px-3 py-2 space-y-1 text-amber-900 dark:text-amber-200">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>Cảnh báo cột mốc (cần kiểm tra 00a.)</span>
          </div>
          <ul className="text-[11px] leading-snug list-disc pl-4 space-y-0.5">
            {milestoneAlerts.map((alert, i) => (
              <li key={i}>{alert}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Tóm tắt & Cấm lặp */}
      {hasMeta && (
        <button
          type="button"
          onClick={() => setSelection((p) => ({ ...p, includeMeta: !p.includeMeta }))}
          className="w-full text-left rounded-xl border sepia:border-[#E2D6BC] sepia:bg-[#F4ECD8]/70 dark:border-[#2A2A2A] dark:bg-[#1E1E1E] oled:border-[#262626] oled:bg-[#151515] p-2.5 flex items-start gap-2.5 nf-tap cursor-pointer"
          aria-pressed={selection.includeMeta}
        >
          <CheckboxBox checked={selection.includeMeta} />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="text-[11.5px] font-semibold text-[#231B12] dark:text-[#F3F3F3]">
              Tóm tắt chương &amp; Chốt cấm lặp
            </div>
            {delta.summary_short && (
              <p className="text-[11px] text-[#5D4E3B] dark:text-[#D4D4D8] leading-snug">
                <span className="font-medium text-[#8C5E1A] dark:text-[#60A5FA]">Tóm tắt: </span>
                {delta.summary_short}
              </p>
            )}
            {delta.no_repeat_checklist && (
              <p className="text-[11px] text-[#6F5F4B] dark:text-[#A1A1AA] leading-snug">
                <span className="font-medium">Cấm lặp: </span>
                {delta.no_repeat_checklist}
              </p>
            )}
          </div>
        </button>
      )}

      {/* Mốc thời gian & Đồng bộ tuổi */}
      {hasWorldTime && (
        <button
          type="button"
          onClick={() =>
            setSelection((p) => ({ ...p, includeWorldTime: p.includeWorldTime === false }))
          }
          className="w-full min-h-[44px] text-left rounded-xl border sepia:border-[#E2D6BC] sepia:bg-[#F4ECD8]/70 dark:border-[#2A2A2A] dark:bg-[#1E1E1E] oled:border-[#262626] oled:bg-[#151515] p-2.5 flex items-start gap-2.5 nf-tap cursor-pointer"
          aria-pressed={selection.includeWorldTime !== false}
        >
          <CheckboxBox checked={selection.includeWorldTime !== false} />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="text-[11.5px] font-semibold text-[#231B12] dark:text-[#F3F3F3]">
              Mốc thời gian &amp; Đồng bộ tuổi
            </div>
            {delta.inworld_date?.trim() && (
              <p className="text-[11px] text-[#5D4E3B] dark:text-[#D4D4D8] leading-snug">
                <span className="font-medium text-[#8C5E1A] dark:text-[#60A5FA]">Mốc lịch mới: </span>
                {delta.inworld_date.trim()}
              </p>
            )}
            {delta.new_year_age_bump === true && (
              <p className="text-[11px] text-[#6F5F4B] dark:text-[#A1A1AA] leading-snug">
                Đồng bộ +1 tuổi cho MC &amp; toàn bộ nhân vật active/dormant
              </p>
            )}
          </div>
        </button>
      )}

      {/* Biến động RPG */}
      {hasRpg && (
        <button
          type="button"
          onClick={() => setSelection((p) => ({ ...p, includeRpg: !p.includeRpg }))}
          className="w-full text-left rounded-xl border sepia:border-[#E2D6BC] sepia:bg-[#F4ECD8]/70 dark:border-[#2A2A2A] dark:bg-[#1E1E1E] oled:border-[#262626] oled:bg-[#151515] p-2.5 flex items-start gap-2.5 nf-tap cursor-pointer"
          aria-pressed={selection.includeRpg}
        >
          <CheckboxBox checked={selection.includeRpg} />
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11.5px] font-semibold text-[#231B12] dark:text-[#F3F3F3]">
                Biến động Chỉ số &amp; Kho đồ RPG
              </span>
              <EvidenceBadge verified={delta.rpg_delta.verified_in_draft} />
            </div>
            <div className="flex flex-wrap gap-1">
              {rpgBadges.map((b, i) => (
                <span
                  key={i}
                  className="px-2 py-0.5 rounded-lg text-[10.5px] font-mono sepia:bg-[#FAF5E8] sepia:border sepia:border-[#DFD2B6] sepia:text-[#5D4E3B] dark:bg-[#141414] dark:border dark:border-[#303030] dark:text-[#E5E5E5]"
                >
                  {b}
                </span>
              ))}
            </div>
            {(delta.rpg_delta.evidence_quotes ?? []).map((q, i) => (
              <p
                key={i}
                className="text-[10.5px] italic text-[#6F5F4B] dark:text-[#A1A1AA] border-l-2 sepia:border-[#C89B54]/60 dark:border-[#3B82F6]/60 pl-2 leading-snug"
              >
                &ldquo;{q}&rdquo;
              </p>
            ))}
          </div>
        </button>
      )}

      {/* Biến động Hồ sơ Codex */}
      {codexUpdates.length > 0 && (
        <div className="space-y-2">
          <div className="text-[11px] font-semibold text-[#5D4E3B] dark:text-[#B4B4B4] px-0.5">
            Hồ sơ Codex ({codexUpdates.length})
          </div>
          {codexUpdates.map((item, idx) => {
            const checked = selection.codexIndices.includes(idx);
            const existing = codexByUpper.get(item.code.trim().toUpperCase());
            return (
              <button
                key={`${item.code}-${idx}`}
                type="button"
                onClick={() => toggleIndex('codexIndices', idx)}
                className="w-full text-left rounded-xl border sepia:border-[#E2D6BC] sepia:bg-[#F4ECD8]/70 dark:border-[#2A2A2A] dark:bg-[#1E1E1E] oled:border-[#262626] oled:bg-[#151515] p-2.5 flex items-start gap-2.5 nf-tap cursor-pointer"
                aria-pressed={checked}
              >
                <CheckboxBox checked={checked} />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`px-1.5 py-0.5 rounded-md border text-[10px] font-semibold whitespace-nowrap ${
                        ACTION_BADGE_CLASSES[item.action] ?? ACTION_BADGE_CLASSES.update
                      }`}
                    >
                      {ACTION_LABELS[item.action] ?? item.action}
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-[#231B12] dark:text-[#F5F5F5] break-all">
                      {item.code}
                    </span>
                    {item.resolved_from_code && (
                      <span className="text-[10px] font-mono text-[#6F5F4B] dark:text-[#A1A1AA]">
                        (gộp từ {item.resolved_from_code})
                      </span>
                    )}
                    <EvidenceBadge verified={item.verified_in_draft} />
                  </div>

                  {item.action === 'update' && existing?.current_state ? (
                    <div className="text-[11px] leading-snug space-y-0.5">
                      <div className="text-[#6F5F4B] dark:text-[#A1A1AA]">
                        <span className="font-medium">Trước:</span> {existing.current_state}
                      </div>
                      <div className="text-[#231B12] dark:text-[#F3F3F3] flex items-start gap-1">
                        <ArrowRight className="w-3 h-3 mt-0.5 shrink-0 sepia:text-[#8C5E1A] dark:text-[#60A5FA]" />
                        <span>
                          <span className="font-medium">Sau:</span>{' '}
                          {item.current_state || item.name || '—'}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="text-[11px] text-[#231B12] dark:text-[#F3F3F3] leading-snug">
                      {item.name && <strong className="mr-1">{item.name}:</strong>}
                      <span>{item.current_state || item.one_line_index || '—'}</span>
                    </div>
                  )}

                  {item.evidence_quote && (
                    <p className="text-[10.5px] italic text-[#6F5F4B] dark:text-[#A1A1AA] border-l-2 sepia:border-[#C89B54]/60 dark:border-[#3B82F6]/60 pl-2 leading-snug">
                      &ldquo;{item.evidence_quote}&rdquo;
                    </p>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Ma trận nhận thức */}
      {knowledgeUpdates.length > 0 && (
        <div className="space-y-2">
          <div className="text-[11px] font-semibold text-[#5D4E3B] dark:text-[#B4B4B4] px-0.5">
            Ma trận nhận thức ({knowledgeUpdates.length})
          </div>
          {knowledgeUpdates.map((item, idx) => {
            const checked = selection.knowledgeIndices.includes(idx);
            return (
              <button
                key={`${item.secret_code}-${item.learned_by_entity}-${idx}`}
                type="button"
                onClick={() => toggleIndex('knowledgeIndices', idx)}
                className="w-full text-left rounded-xl border sepia:border-[#E2D6BC] sepia:bg-[#F4ECD8]/70 dark:border-[#2A2A2A] dark:bg-[#1E1E1E] oled:border-[#262626] oled:bg-[#151515] p-2.5 flex items-start gap-2.5 nf-tap cursor-pointer"
                aria-pressed={checked}
              >
                <CheckboxBox checked={checked} />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[10.5px] font-semibold sepia:text-[#8C5E1A] dark:text-[#60A5FA]">
                      [{item.secret_code}]
                    </span>
                    <span className="text-[11px] text-[#231B12] dark:text-[#F3F3F3]">
                      {item.learned_by_entity} (từ Ch.{item.since_chapter})
                    </span>
                    <EvidenceBadge verified={item.verified_in_draft} />
                  </div>
                  {(item.fact_summary || item.note) && (
                    <p className="text-[11px] text-[#5D4E3B] dark:text-[#D4D4D8] leading-snug">
                      {item.fact_summary || item.note}
                    </p>
                  )}
                  {item.evidence_quote && (
                    <p className="text-[10.5px] italic text-[#6F5F4B] dark:text-[#A1A1AA] border-l-2 sepia:border-[#C89B54]/60 dark:border-[#3B82F6]/60 pl-2 leading-snug">
                      &ldquo;{item.evidence_quote}&rdquo;
                    </p>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Phục bút & Tiến độ Chặng 03 */}
      {(foreshadowingUpdates.length > 0 || arcMarks.length > 0) && (
        <div className="space-y-2">
          <div className="text-[11px] font-semibold text-[#5D4E3B] dark:text-[#B4B4B4] px-0.5">
            Phục bút &amp; Tiến độ Chặng 03
          </div>
          {foreshadowingUpdates.map((item, idx) => {
            const checked = selection.foreshadowingIndices.includes(idx);
            return (
              <button
                key={`fs-${item.code}-${idx}`}
                type="button"
                onClick={() => toggleIndex('foreshadowingIndices', idx)}
                className="w-full text-left rounded-xl border sepia:border-[#E2D6BC] sepia:bg-[#F4ECD8]/70 dark:border-[#2A2A2A] dark:bg-[#1E1E1E] oled:border-[#262626] oled:bg-[#151515] p-2.5 flex items-start gap-2.5 nf-tap cursor-pointer"
                aria-pressed={checked}
              >
                <CheckboxBox checked={checked} />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[10.5px] font-semibold sepia:text-[#8C5E1A] dark:text-[#60A5FA]">
                      {item.code}
                    </span>
                    <span className="px-1.5 py-0.5 rounded-md border sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] dark:border-[#333333] dark:bg-[#242424] text-[10px] font-medium text-[#5D4E3B] dark:text-[#D4D4D8]">
                      {FORESHADOW_LABELS[item.status] ?? item.status}
                    </span>
                    <EvidenceBadge verified={item.verified_in_draft} />
                  </div>
                  {item.note && (
                    <p className="text-[11px] text-[#5D4E3B] dark:text-[#D4D4D8] leading-snug">
                      {item.note}
                    </p>
                  )}
                  {item.evidence_quote && (
                    <p className="text-[10.5px] italic text-[#6F5F4B] dark:text-[#A1A1AA] border-l-2 sepia:border-[#C89B54]/60 dark:border-[#3B82F6]/60 pl-2 leading-snug">
                      &ldquo;{item.evidence_quote}&rdquo;
                    </p>
                  )}
                </div>
              </button>
            );
          })}

          {arcMarks.map((mark, idx) => {
            const checked = selection.arcMarkIndices.includes(idx);
            return (
              <button
                key={`arc-${mark.cluster_id}-${idx}`}
                type="button"
                onClick={() => toggleIndex('arcMarkIndices', idx)}
                className="w-full text-left rounded-xl border sepia:border-[#E2D6BC] sepia:bg-[#F4ECD8]/70 dark:border-[#2A2A2A] dark:bg-[#1E1E1E] oled:border-[#262626] oled:bg-[#151515] p-2.5 flex items-start gap-2.5 nf-tap cursor-pointer"
                aria-pressed={checked}
              >
                <CheckboxBox checked={checked} />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-[#231B12] dark:text-[#F3F3F3]">
                    <span className="font-mono sepia:text-[#8C5E1A] dark:text-[#60A5FA]">
                      {mark.cluster_id}
                    </span>
                    <span>→ {mark.new_status}</span>
                    <EvidenceBadge verified={mark.verified_in_draft} />
                  </div>
                  {mark.evidence_quote && (
                    <p className="text-[10.5px] italic text-[#6F5F4B] dark:text-[#A1A1AA] border-l-2 sepia:border-[#C89B54]/60 dark:border-[#3B82F6]/60 pl-2 leading-snug">
                      &ldquo;{mark.evidence_quote}&rdquo;
                    </p>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Primary Action Footer */}
      <button
        type="button"
        disabled={committing}
        onClick={() => void handleCommit()}
        className="w-full min-h-[48px] px-4 rounded-xl sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#2563EB] dark:text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 sepia:hover:bg-[#d5a962] dark:hover:bg-[#1D4ED8] disabled:opacity-50 nf-tap cursor-pointer"
      >
        <Lock className="w-4 h-4 shrink-0" />
        <span>
          {committing
            ? 'Đang lưu & khóa sổ...'
            : submitLabel ?? `Lưu ${selectedCount} mục & Khóa sổ Ch.${chapterNum}`}
        </span>
      </button>
    </div>
  );
};
