import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, Check, ClipboardCopy, Download, FileText, Loader2, X } from 'lucide-react';
import { countWords } from '../../../engines/tier1Linter';
import type { ArcOutlineRecord, ChapterRecord } from '../../../types/database';
import {
  buildDocxBytes,
  buildEpubBytes,
  buildMarkdownExport,
  buildTxtExport,
  downloadBlobFile,
  sanitizeExportFilename,
  type ExportChapterInput,
} from '../../../utils/exportStudio';

export interface ExportStudioModalProps {
  open: boolean;
  bookTitle: string;
  activeChapter: ChapterRecord;
  chapters: ChapterRecord[];
  arcs: ArcOutlineRecord[];
  onEnsureFullChapters: () => Promise<ChapterRecord[]>;
  onClose: () => void;
}

type ExportScope = 'chapter' | 'arc' | 'all';
type ExportFormat = 'txt' | 'md' | 'epub' | 'docx';

export const ExportStudioModal: React.FC<ExportStudioModalProps> = ({
  open,
  bookTitle,
  activeChapter,
  chapters,
  arcs,
  onEnsureFullChapters,
  onClose,
}) => {
  const [scope, setScope] = useState<ExportScope>('chapter');
  const [selectedArcCode, setSelectedArcCode] = useState<string>(activeChapter.arc_code);
  const [skipEmpty, setSkipEmpty] = useState<boolean>(true);
  const [busyFormat, setBusyFormat] = useState<ExportFormat | 'copy' | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setSelectedArcCode(activeChapter.arc_code);
    setStatusMsg(null);
    setErrorMsg(null);
  }, [open, activeChapter.arc_code]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const filterChapters = (source: ChapterRecord[]): ChapterRecord[] => {
    const sorted = [...source].sort((a, b) => a.chapter_num - b.chapter_num);
    let picked: ChapterRecord[];
    if (scope === 'chapter') {
      picked = sorted.filter((c) => c.id === activeChapter.id);
    } else if (scope === 'arc') {
      picked = sorted.filter((c) => c.arc_code === selectedArcCode);
    } else {
      picked = sorted;
    }
    if (scope !== 'chapter' && skipEmpty) {
      picked = picked.filter(
        (c) =>
          (c.word_count ?? 0) > 0 ||
          (c.human_final_draft || c.ai_clean_draft || '').trim().length > 0,
      );
    }
    return picked;
  };

  const previewChapters = useMemo(
    () => filterChapters(chapters),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [chapters, scope, selectedArcCode, skipEmpty, activeChapter.id],
  );

  const previewWords = useMemo(
    () =>
      previewChapters.reduce((sum, c) => {
        const text = c.human_final_draft || c.ai_clean_draft || '';
        return sum + (c.word_count > 0 ? c.word_count : countWords(text));
      }, 0),
    [previewChapters],
  );

  if (!open || typeof document === 'undefined') return null;

  const prepareExportInputs = async (): Promise<{
    inputs: ExportChapterInput[];
    slug: string;
  }> => {
    const source = scope === 'chapter' ? chapters : await onEnsureFullChapters();
    const picked = filterChapters(source);
    const inputs: ExportChapterInput[] = picked.map((ch) => ({
      chapter_num: ch.chapter_num,
      title: ch.title,
      content: ch.human_final_draft || ch.ai_clean_draft || '',
    }));
    const suffix =
      scope === 'chapter'
        ? `ch-${activeChapter.chapter_num}`
        : scope === 'arc'
          ? `chang-${sanitizeExportFilename(selectedArcCode)}`
          : 'toan-truyen';
    const slug = `${sanitizeExportFilename(bookTitle)}-${suffix}`;
    return { inputs, slug };
  };

  const handleCopyClean = async () => {
    setBusyFormat('copy');
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const { inputs } = await prepareExportInputs();
      if (inputs.length === 0) {
        setErrorMsg('Không có chương nào có nội dung để chép.');
        return;
      }
      const txt = buildTxtExport({ bookTitle, chapters: inputs });
      await navigator.clipboard.writeText(txt);
      setStatusMsg(`Đã chép sạch ${inputs.length} chương vào bộ nhớ tạm.`);
    } catch {
      setErrorMsg('Không thể chép vào bộ nhớ tạm trên trình duyệt này.');
    } finally {
      setBusyFormat(null);
    }
  };

  const handleExport = async (format: ExportFormat) => {
    setBusyFormat(format);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const { inputs, slug } = await prepareExportInputs();
      if (inputs.length === 0) {
        setErrorMsg('Không có chương nào có nội dung để xuất tệp.');
        return;
      }
      const payload = { bookTitle, chapters: inputs };
      if (format === 'txt') {
        const text = buildTxtExport(payload);
        downloadBlobFile(new Blob([text], { type: 'text/plain;charset=utf-8' }), `${slug}.txt`);
      } else if (format === 'md') {
        const md = buildMarkdownExport(payload);
        downloadBlobFile(new Blob([md], { type: 'text/markdown;charset=utf-8' }), `${slug}.md`);
      } else if (format === 'epub') {
        const bytes = buildEpubBytes(payload);
        downloadBlobFile(
          new Blob([bytes.slice().buffer as ArrayBuffer], { type: 'application/epub+zip' }),
          `${slug}.epub`,
        );
      } else {
        const bytes = buildDocxBytes(payload);
        downloadBlobFile(
          new Blob([bytes.slice().buffer as ArrayBuffer], {
            type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          }),
          `${slug}.docx`,
        );
      }
      setStatusMsg(`Đã xuất ${slug}.${format} (${inputs.length} chương).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Có lỗi xảy ra khi đóng gói tệp xuất.');
    } finally {
      setBusyFormat(null);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Xưởng xuất bản cục bộ"
      className="fixed inset-0 z-[65] flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="fixed inset-0 bg-black/60" onClick={onClose} />

      <div className="relative z-10 w-full sm:max-w-lg max-h-[84dvh] flex flex-col rounded-t-3xl sm:rounded-3xl border sepia:border-[#D5C6A5] sepia:bg-[#F4ECD8] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] oled:border-[#2F2F2F] oled:bg-[#111111] shadow-2xl overflow-hidden pb-safe animate-nf-sheet-up">
        <div className="pt-2.5 pb-1 flex justify-center shrink-0 sm:hidden">
          <span className="w-9 h-1 rounded-full sepia:bg-[#CBBBA0] dark:bg-[#3A3A3A] oled:bg-[#2F2F2F]" />
        </div>

        {/* Header */}
        <div className="px-4 py-2.5 border-b sepia:border-[#E2D6BC] dark:border-[#2A2A2A] oled:border-[#242424] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <BookOpen className="w-4 h-4 shrink-0 sepia:text-[#8C5E1A] dark:text-[#60A5FA]" />
            <h2 className="font-display text-base font-semibold sepia:text-[#2A2117] dark:text-[#F3F3F3] oled:text-[#F0EEE9] truncate">
              Xưởng xuất bản cục bộ
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng xưởng xuất bản"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl sepia:text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/10 nf-tap cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
          {/* 1. Scope selector */}
          <div className="space-y-2">
            <div className="font-semibold sepia:text-[#2A2117] dark:text-[#F3F3F3] oled:text-[#F0EEE9]">
              Phạm vi xuất bản
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'chapter', label: `Ch.${activeChapter.chapter_num}` },
                  { id: 'arc', label: 'Theo Chặng' },
                  { id: 'all', label: 'Toàn truyện' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setScope(opt.id)}
                  className={`min-h-[40px] px-2 rounded-xl border text-xs font-semibold whitespace-nowrap nf-tap cursor-pointer transition-colors ${
                    scope === opt.id
                      ? 'sepia:bg-[#C89B54] sepia:border-[#8C5E1A]/40 sepia:text-[#141414] dark:bg-[#2563EB] dark:border-[#2563EB] dark:text-white'
                      : 'sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8] sepia:text-[#2A2117] dark:border-[#333333] dark:bg-[#212121] dark:text-[#D4D4D8] oled:border-[#2F2F2F] oled:bg-[#171717] oled:text-[#D4D4D8]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {scope === 'arc' && arcs.length > 0 && (
              <select
                value={selectedArcCode}
                onChange={(e) => setSelectedArcCode(e.target.value)}
                aria-label="Chọn chặng để xuất"
                className="w-full min-h-[42px] px-3 rounded-xl border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8] sepia:text-[#2A2117] dark:border-[#333333] dark:bg-[#212121] dark:text-[#F3F3F3] oled:border-[#2F2F2F] oled:bg-[#171717] oled:text-[#F0EEE9] text-xs"
              >
                {arcs.map((arc) => (
                  <option key={arc.id} value={arc.arc_code}>
                    {arc.arc_code} {arc.title}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* 2. Preview stats & skip empty */}
          <div className="rounded-2xl border sepia:border-[#DDD0B3] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#212121] oled:border-[#242424] oled:bg-[#171717] p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="sepia:text-[#6F5F4B] dark:text-[#A1A1AA]">
                Dự kiến xuất
              </span>
              <span className="font-mono tabular-nums font-semibold sepia:text-[#2A2117] dark:text-[#F3F3F3] oled:text-[#F0EEE9]">
                {previewChapters.length} chương · {previewWords.toLocaleString('vi-VN')} chữ
              </span>
            </div>

            {scope !== 'chapter' && (
              <label className="flex items-center gap-2 text-[11.5px] sepia:text-[#2A2117] dark:text-[#D4D4D8] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={skipEmpty}
                  onChange={(e) => setSkipEmpty(e.target.checked)}
                  className="w-4 h-4 rounded accent-[#8C5E1A] dark:accent-[#2563EB] shrink-0"
                />
                <span>Bỏ qua chương trống (0 chữ)</span>
              </label>
            )}
          </div>

          {statusMsg && (
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 flex items-center gap-2 text-emerald-800 dark:text-emerald-200">
              <Check className="w-4 h-4 shrink-0" />
              <span>{statusMsg}</span>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-red-800 dark:text-red-200">
              {errorMsg}
            </div>
          )}

          {/* 3. Export Actions */}
          <div className="space-y-2.5">
            <button
              type="button"
              disabled={busyFormat !== null}
              onClick={() => void handleCopyClean()}
              className="w-full min-h-[44px] px-4 rounded-xl sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] dark:text-white text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50 nf-tap cursor-pointer"
            >
              {busyFormat === 'copy' ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <ClipboardCopy className="w-4 h-4 shrink-0" />
              )}
              <span>
                {busyFormat === 'copy' ? 'Đang nạp chương...' : 'Chép sạch đăng truyện'}
              </span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'txt', title: 'Tải .txt', sub: 'Văn bản thuần', icon: FileText },
                  { id: 'md', title: 'Tải .md', sub: 'Markdown chuẩn', icon: FileText },
                  { id: 'epub', title: 'Tải .epub', sub: 'Sách EPUB 3', icon: BookOpen },
                  { id: 'docx', title: 'Tải .docx', sub: 'Word / Docs', icon: Download },
                ] as const
              ).map(({ id, title, sub, icon: Icon }) => {
                const isLoading = busyFormat === id;
                return (
                  <button
                    key={id}
                    type="button"
                    disabled={busyFormat !== null}
                    onClick={() => void handleExport(id)}
                    className="min-h-[52px] px-3 py-2 rounded-xl border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8] sepia:text-[#2A2117] dark:border-[#333333] dark:bg-[#212121] dark:text-[#F3F3F3] oled:border-[#2F2F2F] oled:bg-[#171717] oled:text-[#F0EEE9] text-left flex items-center gap-2.5 disabled:opacity-50 nf-tap cursor-pointer transition-colors hover:sepia:border-[#8C5E1A]/50 hover:dark:border-[#60A5FA]/50"
                  >
                    {isLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin shrink-0 sepia:text-[#8C5E1A] dark:text-[#60A5FA]" />
                    ) : (
                      <Icon className="w-4 h-4 shrink-0 sepia:text-[#8C5E1A] dark:text-[#60A5FA]" />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">
                        {isLoading ? 'Đang nạp...' : title}
                      </div>
                      <div className="text-[10.5px] sepia:text-[#6F5F4B] dark:text-[#A1A1AA] truncate">
                        {sub}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <p className="text-[11px] sepia:text-[#6F5F4B] dark:text-[#A1A1AA] leading-relaxed">
            Đóng gói trực tiếp trên thiết bị (100% offline, không gửi bản thảo ra ngoài).
          </p>
        </div>
      </div>
    </div>,
    document.body,
  );
};
