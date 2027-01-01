import React, { useEffect, useState } from 'react';
import { Plus, Save, Sparkles } from 'lucide-react';
import type { RpgStateRecord } from '../../../types/database';
import { createUuid } from '../../../utils/uuid';

const STAT_LABELS: Record<'str' | 'con' | 'agi' | 'spi', string> = {
  str: 'Lực Lượng',
  con: 'Thể Chất',
  agi: 'Nhanh Nhẹn',
  spi: 'Tinh Thần',
};

export interface CodexRpgTabProps {
  projectId: string;
  currentChapterNum: number;
  rpgState: RpgStateRecord | null;
  defaultEntityCode?: string;
  onSaveRpgState: (state: RpgStateRecord) => Promise<void>;
}

export const CodexRpgTab: React.FC<CodexRpgTabProps> = ({
  projectId,
  currentChapterNum,
  rpgState,
  defaultEntityCode = 'CHAR_MC',
  onSaveRpgState,
}) => {
  const [rpgDraft, setRpgDraft] = useState<RpgStateRecord | null>(rpgState);
  const [rpgSavedToast, setRpgSavedToast] = useState(false);

  useEffect(() => {
    setRpgDraft(rpgState);
  }, [rpgState]);

  const handleCreateDefaultRpg = async () => {
    const fresh: RpgStateRecord = {
      id: createUuid(),
      project_id: projectId,
      entity_code: defaultEntityCode,
      chapter_num: currentChapterNum,
      is_current: true,
      age: 24,
      realm: 'Chưa thiết lập cảnh giới',
      stats: { str: 10, con: 10, agi: 10, spi: 10, hidden_decimals: {} },
      stat_caps: { cap_bonus_pct: 0, current_cap: 40 },
      lilith_tier: 0,
      skills: [],
      techniques: [],
      traits: [],
      currency: { gold: 0, silver: 0, copper: 0, contribution: 0 },
      inventory: [],
      created_at: new Date().toISOString(),
    };
    setRpgDraft(fresh);
    await onSaveRpgState(fresh);
  };

  const handleUpdateRpgCapBonus = (bonusPct: number) => {
    if (!rpgDraft) return;
    const clamped = Math.max(0, Math.min(200, bonusPct));
    const currentCap = Math.round(40 * (1 + clamped / 100));
    setRpgDraft({
      ...rpgDraft,
      stat_caps: { cap_bonus_pct: clamped, current_cap: currentCap },
    });
  };

  const handleSaveRpg = async () => {
    if (!rpgDraft) return;
    await onSaveRpgState({
      ...rpgDraft,
      chapter_num: currentChapterNum,
    });
    setRpgSavedToast(true);
    window.setTimeout(() => setRpgSavedToast(false), 1800);
  };

  if (!rpgDraft) {
    return (
      <div className="rounded-2xl border border-dashed sepia:border-[#D5C6A5] dark:border-[#2E2E2E] sepia:bg-[#FAF5E8]/70 dark:bg-[#1A1A1A] p-6 text-center space-y-3">
        <p className="text-xs text-neutral-500 dark:text-[#A1A1AA]">
          Chưa có bảng chỉ số RPG. Bạn có thể nhập tệp <strong>01. Hồ Sơ Nóng</strong> ở tab{' '}
          <strong>01. Dùng</strong> hoặc tạo bảng mới.
        </p>
        <button
          type="button"
          onClick={handleCreateDefaultRpg}
          className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-xl sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] dark:text-white text-xs font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Tạo bảng chỉ số</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border sepia:border-[#DFD2B6] dark:border-[#2E2E2E] sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#1A1A1A] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-mono text-[#9A6B26] dark:text-[#60A5FA]">
              {rpgDraft.entity_code} · Mốc Chương {rpgDraft.chapter_num}
            </div>
            <h3 className="font-display text-base font-semibold text-neutral-900 dark:text-[#F5F5F5]">
              {rpgDraft.realm}
            </h3>
          </div>
          <button
            type="button"
            onClick={handleSaveRpg}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] dark:text-white text-xs font-semibold cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{rpgSavedToast ? 'Đã lưu' : 'Lưu chỉ số'}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1 text-xs">
            <span className="text-neutral-500 dark:text-[#A1A1AA]">Chức nghiệp &amp; Cảnh giới</span>
            <input
              value={rpgDraft.realm}
              onChange={(e) => setRpgDraft({ ...rpgDraft, realm: e.target.value })}
              className="w-full min-h-[38px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-3 text-xs"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="text-neutral-500 dark:text-[#A1A1AA]">Tuổi</span>
            <input
              type="number"
              value={rpgDraft.age}
              onChange={(e) => setRpgDraft({ ...rpgDraft, age: Number(e.target.value) || 0 })}
              className="w-full min-h-[38px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-3 text-xs font-mono tabular-nums"
            />
          </label>
        </div>

        {/* 4 Core Stats + Code-Calculated Cap */}
        <div className="space-y-2 pt-2 border-t border-neutral-100 dark:border-[#242424]">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-neutral-700 dark:text-[#D4D4D8]">
              4 Thuộc tính chính (Trần hiện tại: {rpgDraft.stat_caps.current_cap})
            </span>
            <div className="flex items-center gap-2 font-mono tabular-nums text-[11px] text-neutral-500">
              <span>Vượt trần %</span>
              <input
                type="number"
                value={rpgDraft.stat_caps.cap_bonus_pct}
                onChange={(e) => handleUpdateRpgCapBonus(Number(e.target.value) || 0)}
                className="w-16 min-h-[32px] rounded-lg border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-2 text-right"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {(['str', 'con', 'agi', 'spi'] as const).map((statKey) => {
              const val = rpgDraft.stats[statKey];
              const dec = rpgDraft.stats.hidden_decimals?.[statKey] ?? 0;
              return (
                <label
                  key={statKey}
                  className="rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] p-2 text-center space-y-1"
                >
                  <span className="block text-[10px] font-medium text-neutral-500">
                    {STAT_LABELS[statKey]}
                  </span>
                  <input
                    type="number"
                    value={val}
                    onChange={(e) =>
                      setRpgDraft({
                        ...rpgDraft,
                        stats: {
                          ...rpgDraft.stats,
                          [statKey]: Number(e.target.value) || 0,
                        },
                      })
                    }
                    className="w-full text-center bg-transparent font-mono tabular-nums text-sm font-semibold text-neutral-900 dark:text-[#F5F5F5] focus:outline-none"
                  />
                  <span className="block font-mono text-[10px] text-neutral-400">
                    lẻ +{Math.round(dec * 100)}%
                  </span>
                </label>
              );
            })}
          </div>
        </div>

        {/* Lilith Mốc 0..6 Stepper */}
        <div className="pt-2 border-t border-neutral-100 dark:border-[#242424] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 sepia:text-[#8C5E1A] dark:text-[#60A5FA] shrink-0" />
            <span className="text-xs font-medium text-neutral-800 dark:text-[#F3F3F3]">
              Mốc tiến hóa hệ thống (0–6)
            </span>
          </div>
          <div className="flex items-center gap-1">
            {[0, 1, 2, 3, 4, 5, 6].map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => setRpgDraft({ ...rpgDraft, lilith_tier: tier })}
                className={`w-8 h-8 rounded-lg font-mono text-xs font-semibold transition-colors cursor-pointer ${
                  rpgDraft.lilith_tier === tier
                    ? 'sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] dark:text-white'
                    : 'sepia:bg-[#EAE0C8] oled:bg-[#212121] dark:bg-[#262626] text-neutral-500 dark:text-[#A1A1AA]'
                }`}
              >
                {tier}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Skills */}
      <div className="rounded-2xl border sepia:border-[#DFD2B6] dark:border-[#2E2E2E] sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#1A1A1A] p-4 space-y-2.5">
        <h4 className="font-display text-sm font-semibold text-neutral-900 dark:text-[#F5F5F5]">
          Kỹ năng, Công pháp &amp; Sở trường
        </h4>
        <div className="space-y-2">
          {rpgDraft.skills.map((sk, idx) => (
            <div key={idx} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-neutral-800 dark:text-[#F3F3F3]">
                  • {sk.name}
                </span>
                <span className="font-mono tabular-nums text-[11px] text-[#9A6B26] dark:text-[#60A5FA]">
                  {sk.max ? `cấp ${sk.level} [max]` : `cấp ${sk.level} (${sk.progress}/100)`}
                </span>
              </div>
              <div className="h-1.5 rounded-full sepia:bg-[#EAE0C8] oled:bg-[#212121] dark:bg-[#262626] overflow-hidden">
                <div
                  className="h-full sepia:bg-[#C89B54] dark:bg-[#3B82F6]"
                  style={{ width: `${Math.min(100, Math.max(0, sk.progress))}%` }}
                />
              </div>
            </div>
          ))}
        </div>
        {(rpgDraft.techniques.length > 0 || rpgDraft.traits.length > 0) && (
          <div className="pt-2 border-t border-neutral-100 dark:border-[#242424] text-xs text-neutral-600 dark:text-[#A6ADB9] space-y-1">
            <div>Công pháp: {rpgDraft.techniques.join(', ') || '—'}</div>
            <div>Đặc tính &amp; Sở trường: {rpgDraft.traits.join(' · ') || '—'}</div>
          </div>
        )}
      </div>

      {/* Currency & Inventory */}
      <div className="rounded-2xl border sepia:border-[#DFD2B6] dark:border-[#2E2E2E] sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#1A1A1A] p-4 space-y-3">
        <h4 className="font-display text-sm font-semibold text-neutral-900 dark:text-[#F5F5F5]">
          Tiền tệ &amp; Kho đồ hiện có
        </h4>
        <div className="grid grid-cols-4 gap-2 text-center">
          {(
            [
              { k: 'gold', label: 'Kim tệ' },
              { k: 'silver', label: 'Ngân tệ' },
              { k: 'copper', label: 'Đồng tệ' },
              { k: 'contribution', label: 'Cống hiến' },
            ] as const
          ).map((c) => (
            <label
              key={c.k}
              className="rounded-xl sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] border sepia:border-[#DFD2B6] dark:border-[#303030] p-2 space-y-1"
            >
              <span className="block text-[10px] text-neutral-500">{c.label}</span>
              <input
                type="number"
                value={rpgDraft.currency[c.k]}
                onChange={(e) =>
                  setRpgDraft({
                    ...rpgDraft,
                    currency: {
                      ...rpgDraft.currency,
                      [c.k]: Number(e.target.value) || 0,
                    },
                  })
                }
                className="w-full text-center bg-transparent font-mono tabular-nums text-xs font-semibold text-neutral-900 dark:text-[#F5F5F5] focus:outline-none"
              />
            </label>
          ))}
        </div>
        <div className="space-y-1.5 pt-1">
          {rpgDraft.inventory.map((item, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between text-xs py-1.5 border-b last:border-b-0 border-neutral-100 dark:border-[#242424]"
            >
              <span className="text-neutral-800 dark:text-[#F3F3F3]">{item.name}</span>
              <span className="text-[11px] text-neutral-500 dark:text-[#A1A1AA] shrink-0 ml-2">
                {item.qty} ·{' '}
                {item.location === 'dorm'
                  ? 'Tại tiểu viện'
                  : item.location === 'spatial_ring'
                    ? 'Vòng Không Gian'
                    : 'Mang theo'}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
