import React, { useEffect, useMemo, useState } from 'react';
import { Pencil, Plus, RotateCcw, Search, Trash2, X } from 'lucide-react';
import { compileStructuredRulesForDoc, extractRawLiteralFromPattern } from '../../../engines/ruleDocParser';
import type { RuleDocRecord, StructuredRuleItem } from '../../../types/database';

export type BannedWordsFilter =
  | 'all'
  | 'has_rep'
  | 'no_rep'
  | 'delete'
  | 'disabled'
  | 'ignored';

export interface SaveBannedRulePayload {
  existingRuleId?: string;
  phrase: string;
  mode: 'replace' | 'delete' | 'warn_only';
  replacements: string[];
  note?: string;
}

interface BannedWordsTabProps {
  ruleDocs: RuleDocRecord[];
  chapterNum: number;
  disabledTerms: string[];
  ignoredTerms: string[];
  initialFilter?: BannedWordsFilter;
  prefillRequest?: {
    nonce: number;
    phrase: string;
    ruleId?: string;
    note?: string;
  } | null;
  onSaveBannedRule: (input: SaveBannedRulePayload) => Promise<void>;
  onDeleteBannedRule: (rule: StructuredRuleItem) => Promise<void>;
  onToggleDisabledTerm: (term: string, disabled: boolean) => Promise<void>;
  onRestoreIgnoredTerm: (term?: string) => Promise<void>;
}

const PAGE_SIZE = 40;

function getRuleTerm(rule: StructuredRuleItem): string {
  const lit = rule.pattern ? extractRawLiteralFromPattern(rule.pattern) : '';
  return (lit || rule.label || '').trim();
}

function getRuleMode(rule: StructuredRuleItem): 'replace' | 'delete' | 'warn_only' {
  const reps = rule.replacements ?? [];
  if (reps.length === 1 && reps[0] === '') return 'delete';
  if (reps.some((r) => r.trim().length > 0)) return 'replace';
  return 'warn_only';
}

function getCompactSource(rule: StructuredRuleItem): string {
  if (rule.code.startsWith('00d.U') || rule.id.startsWith('manual_ban_')) {
    return 'Tự thêm';
  }
  const m = rule.code.match(/^(00d\.M\d+)/);
  if (m) return m[1];
  return rule.code || '00d';
}

export const BannedWordsTab: React.FC<BannedWordsTabProps> = ({
  ruleDocs,
  chapterNum,
  disabledTerms,
  ignoredTerms,
  initialFilter = 'all',
  prefillRequest,
  onSaveBannedRule,
  onDeleteBannedRule,
  onToggleDisabledTerm,
  onRestoreIgnoredTerm,
}) => {
  const [filter, setFilter] = useState<BannedWordsFilter>(initialFilter);
  const [query, setQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  // Add / Edit form state
  const [formOpen, setFormOpen] = useState(false);
  const [editingRuleId, setEditingRuleId] = useState<string | undefined>(undefined);
  const [phraseDraft, setPhraseDraft] = useState('');
  const [modeDraft, setModeDraft] = useState<'replace' | 'delete' | 'warn_only'>('replace');
  const [repDraft, setRepDraft] = useState('');
  const [noteDraft, setNoteDraft] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setFilter(initialFilter);
  }, [initialFilter]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [filter, query]);

  const doc00d = useMemo(() => ruleDocs.find((d) => d.doc_key === '00d'), [ruleDocs]);

  const allRules = useMemo<StructuredRuleItem[]>(() => {
    if (!doc00d) return [];
    if (Array.isArray(doc00d.structured_json)) return doc00d.structured_json;
    return compileStructuredRulesForDoc('00d', doc00d.content_md) ?? [];
  }, [doc00d]);

  const disabledSet = useMemo(
    () => new Set(disabledTerms.map((t) => t.trim().toLowerCase()).filter(Boolean)),
    [disabledTerms],
  );
  const ignoredSet = useMemo(
    () => new Set(ignoredTerms.map((t) => t.trim().toLowerCase()).filter(Boolean)),
    [ignoredTerms],
  );

  // Handle jump-to-edit prefill from ReviewLockSheet tab "Lỗi"
  useEffect(() => {
    if (!prefillRequest) return;
    const matchRule = prefillRequest.ruleId
      ? allRules.find((r) => r.id === prefillRequest.ruleId)
      : allRules.find(
          (r) => getRuleTerm(r).toLowerCase() === prefillRequest.phrase.trim().toLowerCase(),
        );
    setEditingRuleId(matchRule?.id);
    setPhraseDraft(prefillRequest.phrase.trim());
    if (matchRule) {
      const m = getRuleMode(matchRule);
      setModeDraft(m === 'warn_only' ? 'replace' : m);
      setRepDraft((matchRule.replacements ?? []).filter(Boolean).join(' / '));
      setNoteDraft(matchRule.note || '');
    } else {
      setModeDraft('replace');
      setRepDraft('');
      setNoteDraft(prefillRequest.note || '');
    }
    setFilter('all');
    setFormOpen(true);
  }, [prefillRequest, allRules]);

  const activeRules = useMemo(() => {
    return allRules.filter((r) => {
      const termLower = getRuleTerm(r).toLowerCase();
      return !disabledSet.has(termLower);
    });
  }, [allRules, disabledSet]);

  const counts = useMemo(() => {
    let hasRep = 0;
    let noRep = 0;
    let del = 0;
    for (const r of activeRules) {
      const mode = getRuleMode(r);
      if (mode === 'delete') del += 1;
      else if (mode === 'replace') hasRep += 1;
      else noRep += 1;
    }
    return {
      all: activeRules.length,
      has_rep: hasRep,
      no_rep: noRep,
      delete: del,
      disabled: disabledTerms.length,
      ignored: ignoredTerms.length,
    };
  }, [activeRules, disabledTerms.length, ignoredTerms.length]);

  const q = query.trim().toLowerCase();

  const filteredRules = useMemo(() => {
    if (filter === 'disabled' || filter === 'ignored') return [];
    return activeRules.filter((r) => {
      const mode = getRuleMode(r);
      if (filter === 'has_rep' && mode !== 'replace') return false;
      if (filter === 'no_rep' && mode !== 'warn_only') return false;
      if (filter === 'delete' && mode !== 'delete') return false;
      if (!q) return true;
      const term = getRuleTerm(r).toLowerCase();
      const reps = (r.replacements ?? []).join(' ').toLowerCase();
      const label = (r.label || '').toLowerCase();
      const code = (r.code || '').toLowerCase();
      return term.includes(q) || reps.includes(q) || label.includes(q) || code.includes(q);
    });
  }, [activeRules, filter, q]);

  const filteredDisabledTerms = useMemo(() => {
    const clean = disabledTerms.map((t) => t.trim()).filter(Boolean);
    if (!q) return clean;
    return clean.filter((t) => t.toLowerCase().includes(q));
  }, [disabledTerms, q]);

  const filteredIgnoredTerms = useMemo(() => {
    const clean = ignoredTerms.map((t) => t.trim()).filter(Boolean);
    if (!q) return clean;
    return clean.filter((t) => t.toLowerCase().includes(q));
  }, [ignoredTerms, q]);

  const openAddForm = () => {
    setEditingRuleId(undefined);
    setPhraseDraft('');
    setModeDraft('replace');
    setRepDraft('');
    setNoteDraft('');
    setFormOpen(true);
  };

  const openEditForm = (rule: StructuredRuleItem) => {
    setEditingRuleId(rule.id);
    setPhraseDraft(getRuleTerm(rule));
    setModeDraft(getRuleMode(rule));
    setRepDraft((rule.replacements ?? []).filter(Boolean).join(' / '));
    setNoteDraft(rule.note || '');
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditingRuleId(undefined);
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const phrase = phraseDraft.trim();
    if (!phrase) return;
    const reps =
      modeDraft === 'replace'
        ? repDraft
            .split('/')
            .map((s) => s.trim())
            .filter(Boolean)
        : modeDraft === 'delete'
          ? ['']
          : [];
    const effectiveMode =
      modeDraft === 'replace' && reps.length === 0 ? 'warn_only' : modeDraft;

    setSaving(true);
    try {
      await onSaveBannedRule({
        existingRuleId: editingRuleId,
        phrase,
        mode: effectiveMode,
        replacements: reps,
        note: noteDraft.trim() || undefined,
      });
      closeForm();
    } finally {
      setSaving(false);
    }
  };

  const shownRules = filteredRules.slice(0, visibleCount);
  const remainingCount = filteredRules.length - shownRules.length;

  return (
    <div className="space-y-3.5">
      {/* Compact Search + Add Header */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#6F5F4B] dark:text-[#9E9E9E] pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm từ cấm hoặc từ thay thế..."
            aria-label="Tìm từ cấm hoặc từ thay thế"
            className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border sepia:border-[#DDD0B3] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] oled:border-[#2F2F2F] oled:bg-[#141414] text-xs text-[#2A2117] dark:text-[#F3F3F3] placeholder:text-[#8E7D68] dark:placeholder:text-[#737373] focus:outline-none sepia:focus:border-[#C89B54] dark:focus:border-[#3B82F6]"
          />
        </div>
        <button
          type="button"
          onClick={openAddForm}
          className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-xl sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] dark:text-white text-xs font-semibold whitespace-nowrap shrink-0 nf-tap cursor-pointer"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>Thêm</span>
        </button>
      </div>

      {/* Horizontal Filter Chips */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {(
          [
            { id: 'all', label: `Tất cả (${counts.all})` },
            { id: 'has_rep', label: `Có từ thay (${counts.has_rep})` },
            { id: 'no_rep', label: `Chưa có từ thay (${counts.no_rep})` },
            { id: 'delete', label: `Tự xóa (${counts.delete})` },
            { id: 'disabled', label: `Đã tắt (${counts.disabled})` },
            { id: 'ignored', label: `Bỏ qua ở Ch.${chapterNum} (${counts.ignored})` },
          ] as const
        ).map((pill) => (
          <button
            key={pill.id}
            type="button"
            onClick={() => setFilter(pill.id)}
            className={`min-h-[36px] px-3 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 border nf-tap cursor-pointer transition-colors ${
              filter === pill.id
                ? 'sepia:border-[#C89B54] sepia:bg-[#C89B54]/18 sepia:text-[#8C5E1A] dark:border-[#3B82F6] dark:bg-[#3B82F6]/20 dark:text-[#93C5FD]'
                : 'sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] sepia:text-[#6F5F4B] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] dark:text-[#A1A1AA] oled:bg-[#141414]'
            }`}
          >
            {pill.label}
          </button>
        ))}
      </div>

      {/* Inline Add / Edit Form */}
      {formOpen && (
        <form
          onSubmit={handleSubmitForm}
          className="rounded-2xl border sepia:border-[#C89B54]/60 sepia:bg-[#FAF5E8] dark:border-[#3B82F6]/50 dark:bg-[#1A1A1A] oled:border-[#3B82F6]/50 oled:bg-[#141414] p-4 space-y-3 animate-nf-fade-in"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-[#2A2117] dark:text-[#F3F3F3]">
              {editingRuleId ? 'Sửa quy tắc từ cấm' : 'Thêm từ cấm mới'}
            </h3>
            <button
              type="button"
              onClick={closeForm}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/10 nf-tap cursor-pointer"
              aria-label="Đóng form"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <label className="block space-y-1 text-xs">
            <span className="font-medium text-[#5D4E3B] dark:text-[#A1A1AA]">
              Từ / cụm cấm
            </span>
            <input
              type="text"
              required
              value={phraseDraft}
              onChange={(e) => setPhraseDraft(e.target.value)}
              placeholder='Ví dụ: hít một hơi thật sâu'
              className="w-full min-h-[44px] px-3.5 rounded-xl border sepia:border-[#DDD0B3] sepia:bg-[#F4ECD8] dark:border-[#333333] dark:bg-[#141414] oled:border-[#2F2F2F] oled:bg-black text-xs text-[#2A2117] dark:text-[#F3F3F3] focus:outline-none sepia:focus:border-[#C89B54] dark:focus:border-[#3B82F6]"
            />
          </label>

          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'replace', label: 'Thay bằng' },
                { id: 'delete', label: 'Tự xóa bỏ' },
                { id: 'warn_only', label: 'Chỉ cảnh báo' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setModeDraft(m.id)}
                className={`min-h-[40px] px-2 rounded-xl border text-[11px] font-semibold whitespace-nowrap nf-tap cursor-pointer transition-colors ${
                  modeDraft === m.id
                    ? 'sepia:border-[#C89B54] sepia:bg-[#C89B54]/20 sepia:text-[#8C5E1A] dark:border-[#3B82F6] dark:bg-[#3B82F6]/22 dark:text-[#93C5FD]'
                    : 'sepia:border-[#DDD0B3] sepia:bg-transparent sepia:text-[#6F5F4B] dark:border-[#2E2E2E] dark:text-[#A1A1AA]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {modeDraft === 'replace' && (
            <label className="block space-y-1 text-xs">
              <span className="font-medium text-[#5D4E3B] dark:text-[#A1A1AA]">
                Từ thay thế (ngăn cách nhiều gợi ý bằng dấu /)
              </span>
              <input
                type="text"
                value={repDraft}
                onChange={(e) => setRepDraft(e.target.value)}
                placeholder="Ví dụ: hãm nhịp thở / khựng lại"
                className="w-full min-h-[44px] px-3.5 rounded-xl border sepia:border-[#DDD0B3] sepia:bg-[#F4ECD8] dark:border-[#333333] dark:bg-[#141414] oled:border-[#2F2F2F] oled:bg-black text-xs text-[#2A2117] dark:text-[#F3F3F3] focus:outline-none sepia:focus:border-[#C89B54] dark:focus:border-[#3B82F6]"
              />
            </label>
          )}

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={closeForm}
              className="min-h-[44px] rounded-xl border sepia:border-[#DDD0B3] dark:border-[#333333] text-xs font-medium text-[#5D4E3B] dark:text-[#A1A1AA] nf-tap cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving || !phraseDraft.trim()}
              className="min-h-[44px] rounded-xl sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] dark:text-white text-xs font-semibold disabled:opacity-50 nf-tap cursor-pointer"
            >
              {saving ? 'Đang lưu...' : 'Lưu'}
            </button>
          </div>
        </form>
      )}

      {/* VIEW: DISABLED TERMS */}
      {filter === 'disabled' && (
        <div className="space-y-2">
          {filteredDisabledTerms.length === 0 ? (
            <div className="rounded-2xl border sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] oled:border-[#2A2A2A] oled:bg-[#141414] p-6 text-center text-xs text-[#6F5F4B] dark:text-[#A1A1AA]">
              Chưa có từ cấm nào bị tắt trên toàn truyện.
            </div>
          ) : (
            filteredDisabledTerms.map((term) => (
              <div
                key={term}
                className="rounded-2xl border sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] oled:border-[#2A2A2A] oled:bg-[#141414] px-3.5 py-2.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#2A2117] dark:text-[#F3F3F3] truncate">
                    “{term}”
                  </div>
                  <div className="text-[11px] text-[#6F5F4B] dark:text-[#A1A1AA]">
                    Đã tắt toàn truyện
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void onToggleDisabledTerm(term, false)}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border sepia:border-[#C89B54]/50 sepia:bg-[#C89B54]/14 sepia:text-[#8C5E1A] dark:border-[#3B82F6]/50 dark:bg-[#3B82F6]/16 dark:text-[#93C5FD] text-xs font-semibold whitespace-nowrap shrink-0 nf-tap cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Bật lại</span>
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {/* VIEW: IGNORED TERMS FOR CURRENT CHAPTER */}
      {filter === 'ignored' && (
        <div className="space-y-2">
          {filteredIgnoredTerms.length > 1 && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => void onRestoreIgnoredTerm()}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-xl border sepia:border-[#C89B54]/45 sepia:text-[#8C5E1A] dark:border-[#3B82F6]/45 dark:text-[#93C5FD] text-[11px] font-semibold nf-tap cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Khôi phục tất cả</span>
              </button>
            </div>
          )}
          {filteredIgnoredTerms.length === 0 ? (
            <div className="rounded-2xl border sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] oled:border-[#2A2A2A] oled:bg-[#141414] p-6 text-center text-xs text-[#6F5F4B] dark:text-[#A1A1AA]">
              Không có từ nào đang bị bỏ qua ở Ch.{chapterNum}.
            </div>
          ) : (
            filteredIgnoredTerms.map((term) => (
              <div
                key={term}
                className="rounded-2xl border sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] oled:border-[#2A2A2A] oled:bg-[#141414] px-3.5 py-2.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#2A2117] dark:text-[#F3F3F3] truncate">
                    “{term}”
                  </div>
                  <div className="text-[11px] text-[#6F5F4B] dark:text-[#A1A1AA]">
                    Đang bỏ qua ở Ch.{chapterNum}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void onRestoreIgnoredTerm(term)}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border sepia:border-[#C89B54]/50 sepia:bg-[#C89B54]/14 sepia:text-[#8C5E1A] dark:border-[#3B82F6]/50 dark:bg-[#3B82F6]/16 dark:text-[#93C5FD] text-xs font-semibold whitespace-nowrap shrink-0 nf-tap cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Bật lại</span>
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {/* VIEW: ACTIVE RULES CARDS (paginated 40/batch) */}
      {filter !== 'disabled' && filter !== 'ignored' && (
        <div className="space-y-2">
          {shownRules.length === 0 ? (
            <div className="rounded-2xl border sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] oled:border-[#2A2A2A] oled:bg-[#141414] p-6 text-center space-y-2.5">
              <p className="text-xs text-[#6F5F4B] dark:text-[#A1A1AA]">
                {q
                  ? `Không tìm thấy từ cấm nào khớp “${query.trim()}”.`
                  : 'Chưa có từ cấm nào trong nhóm này.'}
              </p>
              {!q && (
                <button
                  type="button"
                  onClick={openAddForm}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl sepia:bg-[#C89B54]/18 sepia:text-[#8C5E1A] dark:bg-[#3B82F6]/20 dark:text-[#93C5FD] text-xs font-semibold nf-tap cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Thêm từ cấm đầu tiên</span>
                </button>
              )}
            </div>
          ) : (
            <>
              {shownRules.map((rule) => {
                const term = getRuleTerm(rule);
                const mode = getRuleMode(rule);
                const reps = (rule.replacements ?? []).filter(Boolean);
                const isIgnoredHere = ignoredSet.has(term.toLowerCase());
                return (
                  <div
                    key={rule.id}
                    className="rounded-2xl border sepia:border-[#E2D6BC] sepia:bg-[#FAF5E8] dark:border-[#2A2A2A] dark:bg-[#1A1A1A] oled:border-[#262626] oled:bg-[#141414] px-3.5 py-2.5 space-y-1.5"
                  >
                    {/* Line 1: Term -> replacement / mode badge */}
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="font-semibold text-[#2A2117] dark:text-[#F3F3F3] break-words">
                        “{term}”
                      </span>
                      <span aria-hidden="true" className="text-[#8E7D68] dark:text-[#737373]">
                        →
                      </span>
                      {mode === 'delete' ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-red-500/12 text-red-700 dark:bg-red-500/18 dark:text-red-200 whitespace-nowrap">
                          Tự xóa bỏ
                        </span>
                      ) : mode === 'replace' ? (
                        reps.map((rep, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium sepia:bg-[#C89B54]/18 sepia:text-[#8C5E1A] dark:bg-[#3B82F6]/20 dark:text-[#93C5FD]"
                          >
                            {rep}
                          </span>
                        ))
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium sepia:bg-[#EDE3CB] sepia:text-[#6F5F4B] dark:bg-[#262626] dark:text-[#A1A1AA] whitespace-nowrap">
                          Chưa có từ thay
                        </span>
                      )}
                      {isIgnoredHere && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-amber-500/12 text-amber-800 dark:text-amber-300 whitespace-nowrap">
                          Bỏ qua Ch.{chapterNum}
                        </span>
                      )}
                    </div>

                    {/* Line 2: Compact source + Edit & Delete/Disable actions */}
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10.5px] text-[#6F5F4B] dark:text-[#9E9E9E] truncate">
                        {getCompactSource(rule)}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditForm(rule)}
                          className="inline-flex items-center gap-1 min-h-[36px] px-2.5 rounded-lg border sepia:border-[#DDD0B3] dark:border-[#2E2E2E] text-[11px] font-semibold text-[#2A2117] dark:text-[#E5E5E5] hover:bg-black/5 dark:hover:bg-white/10 whitespace-nowrap nf-tap cursor-pointer"
                        >
                          <Pencil className="w-3 h-3 shrink-0" />
                          <span>Sửa</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteBannedRule(rule)}
                          className="inline-flex items-center gap-1 min-h-[36px] px-2.5 rounded-lg border border-red-500/30 text-[11px] font-semibold text-red-700 dark:text-red-300 hover:bg-red-500/10 whitespace-nowrap nf-tap cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3 shrink-0" />
                          <span>Xóa / Tắt</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}

              {remainingCount > 0 && (
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                  className="w-full min-h-[44px] rounded-xl border sepia:border-[#DDD0B3] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] oled:border-[#2A2A2A] oled:bg-[#141414] text-xs font-semibold sepia:text-[#8C5E1A] dark:text-[#60A5FA] nf-tap cursor-pointer"
                >
                  Xem thêm ({remainingCount} từ nữa)
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
