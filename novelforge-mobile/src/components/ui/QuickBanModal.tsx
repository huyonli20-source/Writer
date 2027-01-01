import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Ban, Loader2, Trash2, ArrowRightLeft, X } from 'lucide-react';

export interface QuickBanEntry {
  phrase: string;
  mode: 'replace' | 'delete';
  replacement: string;
  note?: string;
}

interface QuickBanModalProps {
  isOpen: boolean;
  initialPhrase: string;
  onClose: () => void;
  onSave: (entry: QuickBanEntry) => Promise<void>;
}

export const QuickBanModal: React.FC<QuickBanModalProps> = ({
  isOpen,
  initialPhrase,
  onClose,
  onSave,
}) => {
  const [phrase, setPhrase] = useState(initialPhrase);
  const [mode, setMode] = useState<'replace' | 'delete'>('replace');
  const [replacement, setReplacement] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setPhrase(initialPhrase.trim());
      setMode('replace');
      setReplacement('');
      setNote('');
      setError(null);
      setSaving(false);
    }
  }, [isOpen, initialPhrase]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, saving, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedPhrase = phrase.trim();
    const cleanedReplacement = replacement.trim();
    if (!cleanedPhrase) {
      setError('Vui lòng nhập cụm từ cần cấm.');
      return;
    }
    if (mode === 'replace' && !cleanedReplacement) {
      setError('Vui lòng nhập cụm từ thay thế hoặc chọn Tự động xóa bỏ.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onSave({
        phrase: cleanedPhrase,
        mode,
        replacement: mode === 'delete' ? '' : cleanedReplacement,
        note: note.trim() || undefined,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu từ cấm vào 00d.');
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60"
      onClick={() => {
        if (!saving) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Thêm nhanh từ cấm vào 00d."
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8] dark:border-[#2A3140] dark:bg-[#212121] oled:border-[#2E2E2E] oled:bg-[#141414] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b sepia:border-[#E5D9BF] dark:border-[#2E2E2E] oled:border-[#1B1E28]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-7 h-7 rounded-xl bg-red-500/12 border border-red-500/30 flex items-center justify-center text-red-600 dark:text-red-400 shrink-0">
              <Ban className="w-3.5 h-3.5" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-[#231B12] dark:text-[#F5F5F5] truncate">
                Thêm nhanh vào 00d.
              </h3>
              <p className="text-[11px] text-[#6F5F4B] dark:text-[#A1A1AA]">
                Cập nhật ngay structured_json để quét &amp; tự vá
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="w-8 h-8 rounded-xl flex items-center justify-center text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
            aria-label="Đóng"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-4 space-y-3.5">
          <div className="space-y-1.5">
            <label className="block text-[11.5px] font-semibold text-[#4A3E2F] dark:text-[#C5CAD4]">
              Cụm từ cấm
            </label>
            <input
              type="text"
              autoFocus
              value={phrase}
              onChange={(e) => setPhrase(e.target.value)}
              placeholder="Ví dụ: trong nháy mắt, khẽ cười..."
              className="w-full h-10 px-3 rounded-xl border sepia:border-[#D5C6A5] sepia:bg-[#F4ECD8]/60 dark:border-[#2B3345] dark:bg-[#141414] oled:border-[#2E2E2E] oled:bg-black text-sm text-[#231B12] dark:text-[#F5F5F5] placeholder:text-[#8E7D67] dark:placeholder:text-[#667085] focus:outline-none sepia:focus:border-[#C89B54] dark:focus:border-[#3B82F6]"
            />
          </div>

          <div className="space-y-1.5">
            <span className="block text-[11.5px] font-semibold text-[#4A3E2F] dark:text-[#C5CAD4]">
              Cách xử lý tự động
            </span>
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl border sepia:border-[#DDD0B3] sepia:bg-[#EFE4CC]/70 dark:border-[#262C3B] dark:bg-[#141414] oled:border-[#2A2A2A] oled:bg-black">
              <button
                type="button"
                onClick={() => setMode('replace')}
                className={`h-9 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  mode === 'replace'
                    ? 'sepia:bg-[#C89B54] sepia:text-[#0E1014] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] dark:text-white font-semibold shadow-xs'
                    : 'text-[#5D4E3B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/5'
                }`}
              >
                <ArrowRightLeft className="w-3.5 h-3.5" />
                <span>Thay bằng...</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('delete')}
                className={`h-9 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  mode === 'delete'
                    ? 'bg-red-600 text-white font-semibold shadow-xs'
                    : 'text-[#5D4E3B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/5'
                }`}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Tự động xóa bỏ</span>
              </button>
            </div>
          </div>

          {mode === 'replace' ? (
            <div className="space-y-1.5">
              <label className="block text-[11.5px] font-semibold text-[#4A3E2F] dark:text-[#C5CAD4]">
                Thay bằng (ngăn cách nhiều gợi ý bằng dấu <code>/</code>)
              </label>
              <input
                type="text"
                value={replacement}
                onChange={(e) => setReplacement(e.target.value)}
                placeholder="Ví dụ: thoắt cái / chớp mắt"
                className="w-full h-10 px-3 rounded-xl border sepia:border-[#D5C6A5] sepia:bg-[#F4ECD8]/60 dark:border-[#2B3345] dark:bg-[#141414] oled:border-[#2E2E2E] oled:bg-black text-sm text-[#231B12] dark:text-[#F5F5F5] placeholder:text-[#8E7D67] dark:placeholder:text-[#667085] focus:outline-none sepia:focus:border-[#C89B54] dark:focus:border-[#3B82F6]"
              />
            </div>
          ) : (
            <div className="px-3 py-2.5 rounded-xl border border-red-500/25 bg-red-500/8 text-xs text-red-700 dark:text-red-300 leading-relaxed">
              Khi quét hoặc tự vá ở Bước 6, cụm từ này sẽ được <strong>tự động cắt bỏ</strong> (thay bằng chuỗi rỗng).
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-[11.5px] font-medium text-[#6F5F4B] dark:text-[#A1A1AA]">
              Ghi chú ngắn (tùy chọn)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ví dụ: Lặp quá nhiều trong chương này"
              className="w-full h-9 px-3 rounded-xl border sepia:border-[#DDD0B3] sepia:bg-[#F4ECD8]/40 dark:border-[#252C3B] dark:bg-[#141414] oled:border-[#2A2A2A] oled:bg-black text-xs text-[#231B12] dark:text-[#F5F5F5] placeholder:text-[#8E7D67] dark:placeholder:text-[#667085] focus:outline-none sepia:focus:border-[#C89B54] dark:focus:border-[#3B82F6]"
            />
          </div>

          {error && (
            <div className="text-xs text-red-600 dark:text-red-400 bg-red-500/10 border border-red-500/25 rounded-xl px-3 py-2">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="h-9 px-3.5 rounded-xl border sepia:border-[#D5C6A5] dark:border-[#2A3140] text-xs font-medium text-[#4A3E2F] dark:text-[#C5CAD4] cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-9 px-4 rounded-xl sepia:bg-[#C89B54] sepia:text-[#0E1014] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] dark:text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Ban className="w-3.5 h-3.5" />}
              <span>Lưu vào 00d.</span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
};
