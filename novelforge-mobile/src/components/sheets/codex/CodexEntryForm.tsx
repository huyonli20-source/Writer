import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Plus, Save, SlidersHorizontal, X } from 'lucide-react';
import { getCodexRelations } from '../../../engines/codexGraph';
import { getCodexScanConfig } from '../../../engines/codexScanner';
import type {
  CodexCategory,
  CodexEntry,
  CodexRelationLink,
  CodexTrackingMode,
} from '../../../types/database';

const CATEGORIES: Array<{ value: CodexCategory; label: string }> = [
  { value: 'character', label: 'Nhân vật' },
  { value: 'location', label: 'Địa điểm' },
  { value: 'item', label: 'Vật phẩm' },
  { value: 'mechanic_law', label: 'Quy luật' },
  { value: 'foreshadowing', label: 'Phục bút' },
  { value: 'faction', label: 'Thế lực' },
  { value: 'relationship', label: 'Quan hệ' },
];

export interface CodexEntryFormProps {
  initialEntry: CodexEntry;
  codexEntries: CodexEntry[];
  onSave: (entry: CodexEntry) => Promise<void>;
  onCancel: () => void;
}

export const CodexEntryForm: React.FC<CodexEntryFormProps> = ({
  initialEntry,
  codexEntries,
  onSave,
  onCancel,
}) => {
  const formRef = useRef<HTMLFormElement>(null);

  const initialScanCfg = getCodexScanConfig(initialEntry);
  const initialRels = getCodexRelations(initialEntry);
  const initialMergedCodes = Array.from(
    new Set([...initialScanCfg.linked_codes, ...initialRels.map((r) => r.target_code)]),
  );
  const initialLabelMap: Record<string, string> = {};
  for (const r of initialRels) {
    if (r.label) initialLabelMap[r.target_code] = r.label;
  }

  const initialMeta = (initialEntry.metadata ?? {}) as Record<string, unknown>;
  const isSmartCaseAutoDefault =
    typeof initialMeta.case_sensitive !== 'boolean' && initialScanCfg.case_sensitive;
  const [draft, setDraft] = useState<CodexEntry>(initialEntry);
  const [aliasesText, setAliasesText] = useState((initialEntry.aliases ?? []).join(', '));
  const [privateNotes, setPrivateNotes] = useState(
    typeof initialMeta.private_notes === 'string' ? initialMeta.private_notes : '',
  );
  const [showScanSettings, setShowScanSettings] = useState(false);
  const [trackingMode, setTrackingMode] = useState<CodexTrackingMode>(initialScanCfg.tracking_mode);
  const [caseSensitive, setCaseSensitive] = useState(initialScanCfg.case_sensitive);
  const [excludeTermsText, setExcludeTermsText] = useState(
    initialScanCfg.exclude_terms.join(', '),
  );
  const [linkedCodes, setLinkedCodes] = useState<string[]>(initialMergedCodes);
  const [relationLabels, setRelationLabels] = useState<Record<string, string>>(initialLabelMap);
  const [priority, setPriority] = useState(String(initialScanCfg.priority));
  const [linkedSearchQuery, setLinkedSearchQuery] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (formRef.current && typeof formRef.current.scrollIntoView === 'function') {
      formRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.name.trim()) {
      setFormError('Vui lòng nhập tên thực thể.');
      return;
    }
    const cleanCode = draft.code.trim();
    if (!cleanCode) {
      setFormError('Mã Codex không được để trống.');
      return;
    }
    const duplicate = codexEntries.find(
      (c) => c.id !== draft.id && c.code.trim().toUpperCase() === cleanCode.toUpperCase(),
    );
    if (duplicate) {
      setFormError(`Mã "${cleanCode}" đã tồn tại ở hồ sơ "${duplicate.name}".`);
      return;
    }

    const parsedAliases = Array.from(
      new Set(
        aliasesText
          .split(',')
          .map((a) => a.trim())
          .filter(Boolean),
      ),
    );
    const parsedExcludeTerms = Array.from(
      new Set(
        excludeTermsText
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
      ),
    );
    const selfUpper = cleanCode.toUpperCase();
    const parsedLinkedCodes = Array.from(
      new Set(
        linkedCodes
          .map((c) => c.trim().toUpperCase())
          .filter((c) => c.length > 0 && c !== selfUpper),
      ),
    );
    const numericPriority = Number(priority);
    const clampedPriority = Number.isFinite(numericPriority)
      ? Math.max(1, Math.min(100, Math.round(numericPriority)))
      : 50;

    const parsedRelations: CodexRelationLink[] = parsedLinkedCodes.map((targetCode) => {
      const lbl = (relationLabels[targetCode] ?? '').trim();
      return lbl ? { target_code: targetCode, label: lbl } : { target_code: targetCode };
    });

    const trimmedPrivateNotes = privateNotes.trim();
    let nextMetadata: Record<string, unknown> = {
      ...(draft.metadata ?? {}),
      tracking_mode: trackingMode,
      case_sensitive: caseSensitive,
      exclude_terms: parsedExcludeTerms,
      linked_codes: parsedLinkedCodes,
      relations: parsedRelations,
      priority: clampedPriority,
    };
    if (trimmedPrivateNotes) {
      nextMetadata.private_notes = trimmedPrivateNotes;
    } else {
      delete nextMetadata.private_notes;
    }

    if (draft.category === 'relationship' || cleanCode.toUpperCase() === 'REL_MATRIX') {
      const parsedRows = draft.public_layer
        .split(/\r?\n/)
        .map((l) => l.replace(/^[-*•]\s*/, '').trim())
        .filter(Boolean)
        .map((line) => {
          const m = line.match(/^([^[:]+?)(?:\s*\[([^\]]+)\])?\s*(?::\s*(.*))?$/);
          return {
            pair: m?.[1]?.trim() || line,
            level: m?.[2]?.trim() || '',
            boundary: m?.[3]?.trim() || '',
          };
        });
      nextMetadata = {
        ...nextMetadata,
        type: 'relationship_matrix',
        relationships: parsedRows,
      };
    }

    await onSave({
      ...draft,
      code: cleanCode,
      aliases: parsedAliases,
      metadata: nextMetadata,
      updated_at: new Date().toISOString(),
    });
    setFormError(null);
  };

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      className="rounded-2xl border sepia:border-[#C89B54]/60 dark:border-[#3B82F6]/60 sepia:bg-[#FAF5E8] oled:bg-[#141414] dark:bg-[#212121] p-4 space-y-3"
    >
      {formError && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300">
          {formError}
        </div>
      )}
      <div className="space-y-2 sm:space-y-0 sm:grid sm:grid-cols-3 sm:gap-2">
        <input
          value={draft.code}
          onChange={(e) => setDraft({ ...draft, code: e.target.value })}
          placeholder="Mã (vd: CHAR_MC)"
          className="w-full min-h-[40px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-3 text-xs font-mono"
        />
        <div className="grid grid-cols-2 gap-2 sm:contents">
          <select
            value={draft.category}
            onChange={(e) => setDraft({ ...draft, category: e.target.value as CodexCategory })}
            className="w-full min-h-[40px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-2.5 text-xs"
          >
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
          <select
            value={draft.status}
            onChange={(e) =>
              setDraft({
                ...draft,
                status: e.target.value as CodexEntry['status'],
              })
            }
            className="w-full min-h-[40px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-2.5 text-xs"
          >
            <option value="active">Đang dùng (01.)</option>
            <option value="dormant">Tạm khuất</option>
            <option value="archived">Lưu trữ (02.)</option>
          </select>
        </div>
      </div>
      <input
        value={draft.name}
        onChange={(e) => setDraft({ ...draft, name: e.target.value })}
        placeholder="Tên nhân vật / địa điểm / phục bút"
        className="w-full min-h-[40px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-3 text-xs"
      />
      <input
        value={aliasesText}
        onChange={(e) => setAliasesText(e.target.value)}
        placeholder="Biệt danh / Aliases (cách nhau dấu phẩy để quét tự động ở Bước 2)"
        className="w-full min-h-[40px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-3 text-xs"
      />
      <input
        value={draft.one_line_index}
        onChange={(e) => setDraft({ ...draft, one_line_index: e.target.value })}
        placeholder="Tóm tắt 1 dòng (<15 từ gửi cho Bước 1 Lập dàn ý)"
        className="w-full min-h-[40px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-3 text-xs"
      />
      <textarea
        rows={2}
        value={draft.current_state}
        onChange={(e) => setDraft({ ...draft, current_state: e.target.value })}
        placeholder="Trạng thái hiện tại (1–2 câu ở mốc chương đang viết)"
        className="w-full rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] p-2.5 text-xs"
      />
      <textarea
        rows={2}
        value={draft.public_layer}
        onChange={(e) => setDraft({ ...draft, public_layer: e.target.value })}
        placeholder="Vỏ bọc bên ngoài (thông tin công khai người khác nhìn thấy)"
        className="w-full rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] p-2.5 text-xs"
      />
      <textarea
        rows={2}
        value={draft.secret_layer}
        onChange={(e) => setDraft({ ...draft, secret_layer: e.target.value })}
        placeholder="Bí mật ẩn (chỉ mở cho góc nhìn đã biết theo Ma trận nhận thức)"
        className="w-full rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] p-2.5 text-xs"
      />
      <input
        value={draft.voice_speech}
        onChange={(e) => setDraft({ ...draft, voice_speech: e.target.value })}
        placeholder="Khẩu khí / xưng hô / phản ứng đặc trưng"
        className="w-full min-h-[40px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] px-3 text-xs"
      />
      <label className="block space-y-1">
        <span className="text-[11px] font-medium text-[#6F5F4B] dark:text-[#A1A1AA]">
          Ghi chú riêng của tác giả (Không gửi lên AI)
        </span>
        <textarea
          rows={2}
          value={privateNotes}
          onChange={(e) => setPrivateNotes(e.target.value)}
          placeholder="Ý tưởng phát triển, cảm hứng hoặc nhắc việc nội bộ — AI sẽ không bao giờ đọc mục này..."
          className="w-full rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#F1E8D2] oled:bg-[#171717] dark:bg-[#171717] p-2.5 text-xs"
        />
      </label>

      {/* Cài đặt quét & Liên kết (thu gọn mặc định) */}
      <div className="rounded-xl border sepia:border-[#DFD2B6] dark:border-[#2E2E2E] oled:border-[#2F2F2F] sepia:bg-[#F4ECD8]/60 dark:bg-[#141414] oled:bg-[#0B0B0B] overflow-hidden">
        <button
          type="button"
          onClick={() => setShowScanSettings((v) => !v)}
          className="w-full min-h-[42px] px-3 flex items-center justify-between gap-2 text-left text-xs font-medium text-[#2A2117] dark:text-[#F3F3F3] nf-tap cursor-pointer"
          aria-expanded={showScanSettings}
        >
          <span className="inline-flex items-center gap-2 min-w-0 truncate">
            <SlidersHorizontal className="w-3.5 h-3.5 sepia:text-[#8C5E1A] dark:text-[#60A5FA] shrink-0" />
            <span className="truncate">Cài đặt quét &amp; Liên kết</span>
            {(trackingMode !== 'tracked' ||
              caseSensitive ||
              linkedCodes.length > 0 ||
              excludeTermsText.trim()) && (
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-full sepia:bg-[#C89B54]/15 sepia:text-[#8C5E1A] dark:bg-[#3B82F6]/20 dark:text-[#60A5FA] shrink-0">
                Đã chỉnh
              </span>
            )}
          </span>
          <ChevronDown
            className={`w-4 h-4 text-[#6F5F4B] dark:text-[#A1A1AA] shrink-0 transition-transform ${
              showScanSettings ? 'rotate-180' : ''
            }`}
          />
        </button>

        {showScanSettings && (
          <div className="px-3 pb-3 pt-2 border-t sepia:border-[#E2D6BC]/80 dark:border-[#262626] oled:border-[#242424] space-y-3 text-xs">
            {/* 1. Chế độ tự nạp */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-medium text-[#5D4E3B] dark:text-[#B4B4B4]">
                Chế độ tự nạp
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {([
                  { value: 'tracked', label: 'Tự quét' },
                  { value: 'always', label: 'Luôn nạp' },
                  { value: 'manual', label: 'Thủ công' },
                ] as Array<{ value: CodexTrackingMode; label: string }>).map((opt) => {
                  const active = trackingMode === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setTrackingMode(opt.value)}
                      className={`min-h-[40px] px-2 rounded-xl text-[11.5px] font-medium whitespace-nowrap transition-colors nf-tap cursor-pointer border ${
                        active
                          ? 'sepia:bg-[#C89B54] sepia:text-[#141414] sepia:border-[#C89B54] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] dark:text-white dark:border-[#3B82F6]'
                          : 'sepia:bg-[#FAF5E8] sepia:text-[#5D4E3B] sepia:border-[#DFD2B6] dark:bg-[#1E1E1E] dark:text-[#D4D4D8] dark:border-[#2E2E2E] oled:bg-[#141414] oled:border-[#2F2F2F]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Phân biệt chữ Hoa / thường */}
            <button
              type="button"
              role="switch"
              aria-checked={caseSensitive}
              onClick={() => setCaseSensitive((v) => !v)}
              className="w-full min-h-[42px] px-2.5 py-2 rounded-xl border sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] oled:border-[#2F2F2F] oled:bg-[#121212] flex items-center justify-between gap-3 text-left nf-tap cursor-pointer"
            >
              <div className="min-w-0">
                <div className="text-[11.5px] font-medium text-[#2A2117] dark:text-[#F3F3F3]">
                  Phân biệt chữ Hoa / thường
                </div>
                <div className="text-[10.5px] text-[#6F5F4B] dark:text-[#A1A1AA] leading-snug">
                  Hữu ích cho tên trùng từ thông thường như &ldquo;Mây&rdquo;, &ldquo;Bắc&rdquo;
                </div>
                {isSmartCaseAutoDefault && (
                  <div className="text-[10px] font-medium sepia:text-[#8C5E1A] dark:text-[#60A5FA] mt-0.5">
                    Smart Case tự bật mặc định cho tên 1 từ ngắn.
                  </div>
                )}
              </div>
              <span
                className={`w-10 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                  caseSensitive
                    ? 'sepia:bg-[#C89B54] dark:bg-[#3B82F6] justify-end'
                    : 'sepia:bg-[#D5C6A5] dark:bg-[#3F3F46] justify-start'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-white shadow-sm block" />
              </span>
            </button>

            {/* 3. Từ loại trừ */}
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-[#5D4E3B] dark:text-[#B4B4B4]">
                Từ loại trừ (cách nhau dấu phẩy)
              </label>
              <input
                value={excludeTermsText}
                onChange={(e) => setExcludeTermsText(e.target.value)}
                placeholder="VD: phương Bắc, gió bắc"
                className="w-full min-h-[40px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#FAF5E8] oled:bg-[#171717] dark:bg-[#171717] px-3 text-xs"
              />
            </div>

            {/* 4. Liên kết kéo theo (1 tầng) */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-medium text-[#5D4E3B] dark:text-[#B4B4B4]">
                Liên kết kéo theo (1 tầng)
              </div>
              {linkedCodes.length > 0 && (
                <div className="space-y-1.5">
                  {linkedCodes.map((code) => (
                    <div
                      key={code}
                      className="flex items-center gap-1.5 rounded-xl border sepia:border-[#C89B54]/30 sepia:bg-[#C89B54]/10 dark:border-[#3B82F6]/30 dark:bg-[#3B82F6]/12 px-2 py-1"
                    >
                      <span className="font-mono text-[10.5px] font-semibold sepia:text-[#8C5E1A] dark:text-[#60A5FA] shrink-0 max-w-[120px] truncate">
                        {code}
                      </span>
                      <input
                        value={relationLabels[code] ?? ''}
                        onChange={(e) =>
                          setRelationLabels((prev) => ({
                            ...prev,
                            [code]: e.target.value,
                          }))
                        }
                        placeholder="Nhãn (vd: Thành viên, Chứa luật)"
                        className="flex-1 min-w-0 min-h-[30px] rounded-lg border sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#171717] oled:bg-black px-2 text-[11px]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setLinkedCodes((prev) => prev.filter((c) => c !== code));
                          setRelationLabels((prev) => {
                            const next = { ...prev };
                            delete next[code];
                            return next;
                          });
                        }}
                        className="w-6 h-6 rounded-full inline-flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer shrink-0"
                        aria-label={`Gỡ liên kết ${code}`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <input
                value={linkedSearchQuery}
                onChange={(e) => setLinkedSearchQuery(e.target.value)}
                placeholder="Tìm mã hoặc tên thẻ để liên kết 1 chạm..."
                className="w-full min-h-[40px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#FAF5E8] oled:bg-[#171717] dark:bg-[#171717] px-3 text-xs"
              />
              {(() => {
                const q = linkedSearchQuery.trim().toLowerCase();
                const selfUpper = draft.code.trim().toUpperCase();
                const candidates = codexEntries
                  .filter(
                    (c) =>
                      c.id !== draft.id &&
                      c.status !== 'archived' &&
                      c.category !== 'relationship' &&
                      c.code.trim().toUpperCase() !== 'REL_MATRIX' &&
                      c.code.trim().toUpperCase() !== selfUpper &&
                      !linkedCodes.includes(c.code.trim().toUpperCase()) &&
                      (!q ||
                        c.name.toLowerCase().includes(q) ||
                        c.code.toLowerCase().includes(q)),
                  )
                  .slice(0, 6);
                if (candidates.length === 0) return null;
                return (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {candidates.map((c) => {
                      const upper = c.code.trim().toUpperCase();
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            setLinkedCodes((prev) =>
                              prev.includes(upper) ? prev : [...prev, upper],
                            );
                            setLinkedSearchQuery('');
                          }}
                          className="inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-xl border sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#1E1E1E] oled:border-[#2F2F2F] oled:bg-[#141414] text-[11px] text-[#2A2117] dark:text-[#E5E5E5] nf-tap cursor-pointer"
                        >
                          <Plus className="w-3 h-3 sepia:text-[#8C5E1A] dark:text-[#60A5FA] shrink-0" />
                          <span className="truncate max-w-[140px]">{c.name}</span>
                        </button>
                      );
                    })}
                  </div>
                );
              })()}
            </div>

            {/* 5. Độ ưu tiên (1-100) */}
            <div className="flex items-center justify-between gap-3">
              <label className="text-[11px] font-medium text-[#5D4E3B] dark:text-[#B4B4B4]">
                Độ ưu tiên (1–100)
              </label>
              <input
                type="number"
                min={1}
                max={100}
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="w-20 min-h-[40px] rounded-xl border sepia:border-[#DFD2B6] dark:border-[#303030] sepia:bg-[#FAF5E8] oled:bg-[#171717] dark:bg-[#171717] px-2.5 text-xs font-mono tabular-nums text-center"
              />
            </div>
          </div>
        )}
      </div>

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[40px] px-3.5 rounded-xl text-xs text-neutral-500 cursor-pointer"
        >
          Hủy
        </button>
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] dark:text-white text-xs font-semibold cursor-pointer"
        >
          <Save className="w-3.5 h-3.5" />
          <span>Lưu hồ sơ</span>
        </button>
      </div>
    </form>
  );
};
