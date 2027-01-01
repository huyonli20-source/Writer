import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Link2,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  computeCodexMentions,
  getBidirectionalLinks,
  resolveEntryStateAtChapter,
} from '../../engines/codexGraph';
import type {
  ChapterRecord,
  CodexCategory,
  CodexEntry,
  KnowledgeMatrixEntry,
  RpgStateRecord,
} from '../../types/database';

export interface CodexQuickPeekSheetProps {
  entry: CodexEntry | null;
  chapterNum: number;
  allChapters: ChapterRecord[];
  codexEntries: CodexEntry[];
  knowledgeMatrix: KnowledgeMatrixEntry[];
  rpgStates: RpgStateRecord[];
  isRpgEnabled: boolean;
  onSelectEntry: (entryId: string) => void;
  onJumpToChapter?: (chapterId: string) => void;
  onOpenCodexInVault?: () => void;
  onClose: () => void;
}

const CATEGORY_LABELS: Record<CodexCategory, string> = {
  character: 'Nhân vật',
  location: 'Địa điểm',
  item: 'Vật phẩm',
  faction: 'Thế lực',
  foreshadowing: 'Phục bút',
  mechanic_law: 'Quy luật',
  relationship: 'Quan hệ',
};

function normalizeCode(raw: string): string {
  return raw.trim().toUpperCase();
}

export const CodexQuickPeekSheet: React.FC<CodexQuickPeekSheetProps> = ({
  entry,
  chapterNum,
  allChapters,
  codexEntries,
  knowledgeMatrix,
  rpgStates,
  isRpgEnabled,
  onSelectEntry,
  onJumpToChapter,
  onOpenCodexInVault,
  onClose,
}) => {
  const [showSecret, setShowSecret] = useState(false);

  // Reset collapsed secret toggle whenever the inspected entry changes
  useEffect(() => {
    setShowSecret(false);
  }, [entry?.id]);

  // Close with Escape
  useEffect(() => {
    if (!entry) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [entry, onClose]);

  const resolved = useMemo(
    () => (entry ? resolveEntryStateAtChapter(entry, chapterNum) : null),
    [entry, chapterNum],
  );

  const matchedRpgState = useMemo(() => {
    if (!entry || !isRpgEnabled || entry.category !== 'character') return null;
    const targetCode = normalizeCode(entry.code);
    const matching = rpgStates.filter(
      (r) => normalizeCode(r.entity_code) === targetCode,
    );
    if (matching.length === 0) return null;
    return (
      matching.find((r) => r.is_current) ??
      [...matching].sort((a, b) => b.chapter_num - a.chapter_num)[0] ??
      null
    );
  }, [entry, isRpgEnabled, rpgStates]);

  const fogInfo = useMemo(() => {
    if (!entry) return { known: [], unknown: [] };
    const codeUpper = normalizeCode(entry.code);
    const known: Array<{
      id: string;
      secretCode: string;
      factSummary: string;
      sinceChapter: number;
    }> = [];
    const unknown: Array<{
      id: string;
      secretCode: string;
      factSummary: string;
      hardGuardrail: boolean;
    }> = [];

    for (const km of knowledgeMatrix) {
      const secretUpper = normalizeCode(km.secret_code);
      const isDirectSecret = secretUpper === codeUpper;
      const knownMatch = km.known_by.find(
        (k) =>
          normalizeCode(k.entity_code) === codeUpper &&
          k.since_chapter <= chapterNum,
      );
      const isUnknown = km.unknown_to.some(
        (u) => normalizeCode(u) === codeUpper,
      );

      if (knownMatch) {
        known.push({
          id: `${km.id}-known`,
          secretCode: km.secret_code,
          factSummary: km.fact_summary,
          sinceChapter: knownMatch.since_chapter,
        });
      }
      if (isUnknown || (isDirectSecret && !knownMatch)) {
        unknown.push({
          id: `${km.id}-unknown`,
          secretCode: km.secret_code,
          factSummary: km.fact_summary,
          hardGuardrail: km.hard_guardrail,
        });
      }
    }

    return { known, unknown };
  }, [entry, knowledgeMatrix, chapterNum]);

  const mentions = useMemo(
    () => (entry ? computeCodexMentions(entry, allChapters, chapterNum) : null),
    [entry, allChapters, chapterNum],
  );

  const links = useMemo(
    () => (entry ? getBidirectionalLinks(entry, codexEntries) : null),
    [entry, codexEntries],
  );

  const allLinkedEntries = useMemo(() => {
    if (!links) return [];
    const seen = new Set<string>();
    const out: Array<{ entry: CodexEntry; direction: 'out' | 'in'; label?: string }> = [];
    for (const item of links.outgoing) {
      if (seen.has(item.entry.id)) continue;
      seen.add(item.entry.id);
      out.push({ entry: item.entry, direction: 'out', label: item.label });
    }
    for (const item of links.incoming) {
      if (seen.has(item.entry.id)) continue;
      seen.add(item.entry.id);
      out.push({ entry: item.entry, direction: 'in', label: item.label });
    }
    return out;
  }, [links]);

  if (!entry || !resolved || typeof document === 'undefined') return null;

  const statusLabel =
    entry.status === 'dormant'
      ? 'Tạm khuất'
      : entry.status === 'archived'
        ? 'Lưu trữ'
        : 'Đang dùng';

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Tra nhanh Codex: ${entry.name}`}
      className="fixed inset-0 z-[65] flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="fixed inset-0 bg-black/60" onClick={onClose} />

      <div className="relative z-10 w-full sm:max-w-lg max-h-[65dvh] flex flex-col rounded-t-3xl sm:rounded-3xl border sepia:border-[#D5C6A5] sepia:bg-[#F4ECD8] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] oled:border-[#2F2F2F] oled:bg-[#111111] shadow-2xl overflow-hidden pb-safe animate-nf-sheet-up">
        {/* Mobile Drag Handle */}
        <div className="pt-2.5 pb-1 flex justify-center shrink-0 sm:hidden">
          <span className="w-9 h-1 rounded-full sepia:bg-[#CBBBA0] dark:bg-[#3A3A3A] oled:bg-[#2F2F2F]" />
        </div>

        {/* 1. Header */}
        <div className="px-4 py-2.5 border-b sepia:border-[#E2D6BC] dark:border-[#2A2A2A] oled:border-[#242424] flex items-start justify-between gap-2 shrink-0">
          <div className="min-w-0 space-y-1">
            <h2 className="font-display text-base font-semibold leading-tight sepia:text-[#2A2117] dark:text-[#F3F3F3] oled:text-[#F0EEE9] truncate">
              {entry.name}
            </h2>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="font-mono font-semibold px-1.5 py-0.5 rounded-md sepia:bg-[#EDE3CB] sepia:text-[#8C5E1A] dark:bg-[#262626] dark:text-[#60A5FA] oled:bg-[#1D1D1D] oled:text-[#60A5FA]">
                {entry.code}
              </span>
              <span className="px-1.5 py-0.5 rounded-md sepia:bg-[#E7DCC3] sepia:text-[#2A2117] dark:bg-[#242424] dark:text-[#D4D4D8] oled:bg-[#1A1A1A] oled:text-[#D4D4D8] font-medium">
                {CATEGORY_LABELS[entry.category] ?? entry.category}
              </span>
              <span
                className={`px-1.5 py-0.5 rounded-md font-medium ${
                  entry.status === 'active'
                    ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                    : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                }`}
              >
                {statusLabel}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng tra nhanh Codex"
            className="min-h-[44px] min-w-[44px] -mt-1 -mr-2 flex items-center justify-center rounded-xl sepia:text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/10 nf-tap cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3.5 text-xs">
          {/* 2. Profile at Chapter */}
          <section className="space-y-2 rounded-2xl border sepia:border-[#DDD0B3] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#212121] oled:border-[#242424] oled:bg-[#171717] p-3">
            <div className="text-[11px] font-semibold sepia:text-[#8C5E1A] dark:text-[#60A5FA]">
              Hồ sơ tại Ch.{chapterNum}
            </div>

            {resolved.current_state && (
              <div>
                <div className="text-[11px] font-medium sepia:text-[#6F5F4B] dark:text-[#A1A1AA]">
                  Trạng thái hiện tại
                </div>
                <p className="mt-0.5 leading-relaxed sepia:text-[#2A2117] dark:text-[#F3F3F3] oled:text-[#F0EEE9]">
                  {resolved.current_state}
                </p>
              </div>
            )}

            {resolved.public_layer && (
              <div>
                <div className="text-[11px] font-medium sepia:text-[#6F5F4B] dark:text-[#A1A1AA]">
                  Ngoại hình / Vỏ bọc
                </div>
                <p className="mt-0.5 leading-relaxed sepia:text-[#2A2117] dark:text-[#E5E7EB] oled:text-[#F0EEE9]">
                  {resolved.public_layer}
                </p>
              </div>
            )}

            {entry.voice_speech && (
              <div>
                <div className="text-[11px] font-medium sepia:text-[#6F5F4B] dark:text-[#A1A1AA]">
                  Khẩu khí &amp; xưng hô
                </div>
                <p className="mt-0.5 leading-relaxed sepia:text-[#2A2117] dark:text-[#E5E7EB] oled:text-[#F0EEE9]">
                  {entry.voice_speech}
                </p>
              </div>
            )}

            {entry.aliases && entry.aliases.length > 0 && (
              <div className="flex flex-wrap items-center gap-1 pt-0.5">
                <span className="text-[11px] sepia:text-[#6F5F4B] dark:text-[#A1A1AA] mr-0.5">
                  Biệt danh:
                </span>
                {entry.aliases.map((al) => (
                  <span
                    key={al}
                    className="px-1.5 py-0.5 rounded-md sepia:bg-[#EDE3CB] sepia:text-[#2A2117] dark:bg-[#1A1A1A] dark:text-[#D4D4D8] oled:bg-black oled:text-[#D4D4D8] text-[11px]"
                  >
                    {al}
                  </span>
                ))}
              </div>
            )}
          </section>

          {/* 3. RPG State (optional) */}
          {matchedRpgState && (
            <section className="space-y-2 rounded-2xl border sepia:border-[#DDD0B3] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#212121] oled:border-[#242424] oled:bg-[#171717] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold sepia:text-[#8C5E1A] dark:text-[#60A5FA]">
                  Chỉ số RPG hiện tại
                </span>
                <span className="text-[11px] font-mono tabular-nums sepia:text-[#6F5F4B] dark:text-[#A1A1AA]">
                  {matchedRpgState.realm} · {matchedRpgState.age} tuổi · Mốc {matchedRpgState.lilith_tier}
                </span>
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { label: 'Lực', value: matchedRpgState.stats.str },
                  { label: 'Thể', value: matchedRpgState.stats.con },
                  { label: 'Nhanh', value: matchedRpgState.stats.agi },
                  { label: 'Thần', value: matchedRpgState.stats.spi },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-xl border sepia:border-[#E7DCC3] sepia:bg-[#F4ECD8] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] oled:border-[#242424] oled:bg-black px-2 py-1.5 text-center"
                  >
                    <div className="text-[10.5px] sepia:text-[#6F5F4B] dark:text-[#A1A1AA]">
                      {stat.label}
                    </div>
                    <div className="font-mono tabular-nums text-sm font-semibold sepia:text-[#2A2117] dark:text-[#F3F3F3] oled:text-[#F0EEE9]">
                      {stat.value}
                    </div>
                  </div>
                ))}
              </div>

              <div className="text-[11px] font-mono tabular-nums sepia:text-[#6F5F4B] dark:text-[#A1A1AA]">
                Tiền tệ: {matchedRpgState.currency.gold}V · {matchedRpgState.currency.silver}B · {matchedRpgState.currency.copper}Đ
                {matchedRpgState.currency.contribution > 0
                  ? ` · ${matchedRpgState.currency.contribution} Cống hiến`
                  : ''}
              </div>
            </section>
          )}

          {/* 4. Fog-of-War Knowledge Matrix */}
          {(fogInfo.known.length > 0 || fogInfo.unknown.length > 0 || resolved.secret_layer) && (
            <section className="space-y-2 rounded-2xl border sepia:border-[#DDD0B3] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#212121] oled:border-[#242424] oled:bg-[#171717] p-3">
              <div className="text-[11px] font-semibold sepia:text-[#8C5E1A] dark:text-[#60A5FA]">
                Sương mù tri thức (Fog-of-War · Ch.{chapterNum})
              </div>

              {fogInfo.known.length > 0 && (
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    <span>ĐÃ BIẾT</span>
                  </div>
                  <div className="space-y-1">
                    {fogInfo.known.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11.5px] leading-snug text-emerald-900 dark:text-emerald-100"
                      >
                        <span className="font-mono font-semibold mr-1.5">
                          [{item.secretCode}]
                        </span>
                        <span>{item.factSummary}</span>
                        <span className="ml-1.5 font-mono text-[10.5px] opacity-80">
                          (từ Ch.{item.sinceChapter})
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {fogInfo.unknown.length > 0 && (
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                    <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                    <span>CHƯA BIẾT / CẤM LỘ</span>
                  </div>
                  <div className="space-y-1">
                    {fogInfo.unknown.map((item) => (
                      <div
                        key={item.id}
                        className={`rounded-xl border px-2.5 py-1.5 text-[11.5px] leading-snug ${
                          item.hardGuardrail
                            ? 'border-red-500/35 bg-red-500/10 text-red-900 dark:text-red-100'
                            : 'border-amber-500/35 bg-amber-500/10 text-amber-900 dark:text-amber-100'
                        }`}
                      >
                        <span className="font-mono font-semibold mr-1.5">
                          [{item.secretCode}]
                        </span>
                        <span>{item.factSummary}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {resolved.secret_layer && (
                <div className="pt-0.5">
                  <button
                    type="button"
                    onClick={() => setShowSecret((v) => !v)}
                    className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 rounded-xl border sepia:border-[#D5C6A5] sepia:bg-[#F4ECD8] sepia:text-[#8C5E1A] dark:border-[#333333] dark:bg-[#1A1A1A] dark:text-[#60A5FA] oled:border-[#2F2F2F] oled:bg-black text-[11px] font-semibold nf-tap cursor-pointer"
                  >
                    {showSecret ? (
                      <EyeOff className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <Eye className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>{showSecret ? 'Ẩn bí mật' : 'Xem bí mật ẩn'}</span>
                    {showSecret ? (
                      <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                    )}
                  </button>
                  {showSecret && (
                    <p className="mt-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11.5px] leading-relaxed text-amber-950 dark:text-amber-100">
                      {resolved.secret_layer}
                    </p>
                  )}
                </div>
              )}
            </section>
          )}

          {/* 5. Mentions & Bidirectional Links */}
          <section className="space-y-2.5 rounded-2xl border sepia:border-[#DDD0B3] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#212121] oled:border-[#242424] oled:bg-[#171717] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold sepia:text-[#8C5E1A] dark:text-[#60A5FA]">
                Tần suất xuất hiện (Mentions)
              </span>
              {mentions?.chaptersSinceLast !== null &&
                mentions !== null &&
                mentions.chaptersSinceLast >= 10 && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/35 text-amber-800 dark:text-amber-300 text-[10.5px] font-mono tabular-nums font-semibold">
                    Vắng {mentions.chaptersSinceLast} chương
                  </span>
                )}
            </div>

            {mentions && mentions.totalChapters > 0 ? (
              <>
                <div className="text-[11.5px] font-mono tabular-nums sepia:text-[#2A2117] dark:text-[#E5E7EB] oled:text-[#F0EEE9]">
                  Xuất hiện ở {mentions.totalChapters} chương
                  {mentions.lastChapterNum !== null
                    ? ` · Gần nhất: Ch.${mentions.lastChapterNum}`
                    : ''}
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  {mentions.chapterList.slice(0, 8).map((ch) => (
                    <button
                      key={ch.chapterId}
                      type="button"
                      onClick={() => {
                        onJumpToChapter?.(ch.chapterId);
                        onClose();
                      }}
                      title={ch.title || `Chương ${ch.chapterNum}`}
                      className="min-h-[34px] px-2.5 shrink-0 rounded-xl border sepia:border-[#D5C6A5] sepia:bg-[#F4ECD8] sepia:text-[#2A2117] dark:border-[#333333] dark:bg-[#1A1A1A] dark:text-[#F3F3F3] oled:border-[#2F2F2F] oled:bg-black oled:text-[#F0EEE9] font-mono tabular-nums text-[11px] font-semibold whitespace-nowrap nf-tap cursor-pointer"
                    >
                      Ch.{ch.chapterNum}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <div className="text-[11.5px] sepia:text-[#6F5F4B] dark:text-[#A1A1AA]">
                Chưa tìm thấy lần xuất hiện trong các chương đã tải.
              </div>
            )}

            {allLinkedEntries.length > 0 && (
              <div className="pt-1 border-t sepia:border-[#E7DCC3] dark:border-[#2E2E2E] oled:border-[#242424] space-y-1.5">
                <div className="inline-flex items-center gap-1 text-[11px] font-semibold sepia:text-[#6F5F4B] dark:text-[#A1A1AA]">
                  <Link2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Liên kết 2 chiều</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {allLinkedEntries.map(({ entry: linked, label }) => (
                    <button
                      key={linked.id}
                      type="button"
                      onClick={() => onSelectEntry(linked.id)}
                      className="min-h-[34px] px-2.5 rounded-xl border sepia:border-[#C89B54]/50 sepia:bg-[#C89B54]/12 sepia:text-[#8C5E1A] dark:border-[#3B82F6]/45 dark:bg-[#3B82F6]/15 dark:text-[#93C5FD] text-[11px] font-semibold nf-tap cursor-pointer"
                    >
                      {linked.name}
                      {label ? ` (${label})` : ''}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>

        {/* 6. Footer */}
        {onOpenCodexInVault && (
          <div className="px-4 py-3 border-t sepia:border-[#E2D6BC] dark:border-[#2A2A2A] oled:border-[#242424] shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCodexInVault();
              }}
              className="w-full min-h-[44px] px-4 rounded-xl sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] dark:text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 nf-tap cursor-pointer"
            >
              <span>Mở trong Hồ sơ</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
};
