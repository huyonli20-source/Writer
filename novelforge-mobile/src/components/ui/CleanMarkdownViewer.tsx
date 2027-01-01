import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  Copy,
  Edit3,
  FileCode2,
  ListTree,
  Search,
  X,
} from 'lucide-react';
import {
  parseMarkdownToSections,
  replaceSectionLines,
  stripMarkdownToPlainText,
  type CleanBlock,
  type CleanSection,
  type InlineRun,
} from '../../utils/cleanMarkdown';

export interface CleanMarkdownViewerProps {
  markdown: string;
  editable?: boolean;
  defaultMode?: 'read' | 'edit';
  onChange?: (nextMd: string) => void;
  placeholder?: string;
  emptyMessage?: string;
  maxHeightClass?: string;
  editRows?: number;
  ariaLabel?: string;
}

function countOccurrences(haystack: string, needle: string): number {
  const q = needle.trim().toLowerCase();
  if (!q || !haystack) return 0;
  const lower = haystack.toLowerCase();
  let count = 0;
  let pos = 0;
  while (pos <= lower.length - q.length) {
    const idx = lower.indexOf(q, pos);
    if (idx === -1) break;
    count += 1;
    pos = idx + q.length;
  }
  return count;
}

function highlightText(text: string, query: string): React.ReactNode {
  const q = query.trim();
  if (!q || !text) return text;
  const lowerText = text.toLowerCase();
  const lowerQ = q.toLowerCase();
  const nodes: React.ReactNode[] = [];
  let cursor = 0;
  let keyIdx = 0;

  while (cursor < text.length) {
    const idx = lowerText.indexOf(lowerQ, cursor);
    if (idx === -1) {
      nodes.push(text.slice(cursor));
      break;
    }
    if (idx > cursor) {
      nodes.push(text.slice(cursor, idx));
    }
    nodes.push(
      <mark
        key={`m-${keyIdx++}`}
        className="rounded px-0.5 sepia:bg-[#C89B54]/35 sepia:text-[#231B12] dark:bg-[#3B82F6]/35 dark:text-white oled:bg-[#3B82F6]/45 oled:text-white font-medium"
      >
        {text.slice(idx, idx + q.length)}
      </mark>,
    );
    cursor = idx + q.length;
  }

  return nodes.length === 1 ? nodes[0] : nodes;
}

function renderInlineRuns(runs: InlineRun[], query: string): React.ReactNode {
  return runs.map((run, idx) => {
    const content = highlightText(run.value, query);
    if (run.type === 'bold') {
      return (
        <strong
          key={idx}
          className="font-semibold text-[#231B12] dark:text-white oled:text-white"
        >
          {content}
        </strong>
      );
    }
    if (run.type === 'italic') {
      return (
        <em key={idx} className="italic">
          {content}
        </em>
      );
    }
    if (run.type === 'code') {
      return (
        <code
          key={idx}
          className={`px-1.5 py-0.5 rounded-md font-mono text-[11.5px] sepia:bg-[#EDE3CB] sepia:text-[#6B4A14] dark:bg-[#262626] dark:text-[#93C5FD] oled:bg-[#1E1E1E] oled:text-[#93C5FD] ${
            run.bold ? 'font-semibold' : ''
          }`}
        >
          {content}
        </code>
      );
    }
    return <React.Fragment key={idx}>{content}</React.Fragment>;
  });
}

function getSectionSearchText(section: CleanSection): string {
  const parts: string[] = [];
  if (section.heading) parts.push(section.heading);
  for (const block of section.blocks) {
    if (block.type === 'paragraph') {
      parts.push(block.runs.map((r) => r.value).join(''));
    } else if (block.type === 'list') {
      for (const item of block.items) {
        parts.push(item.runs.map((r) => r.value).join(''));
      }
    } else if (block.type === 'table') {
      for (const h of block.headers) parts.push(h.map((r) => r.value).join(''));
      for (const row of block.rows) {
        for (const cell of row) parts.push(cell.map((r) => r.value).join(''));
      }
    } else if (block.type === 'blockquote') {
      for (const line of block.lines) {
        parts.push(line.map((r) => r.value).join(''));
      }
    }
  }
  return parts.join('\n');
}

function getHeadingClass(level: number): string {
  if (level <= 1) {
    return 'font-display text-lg font-bold leading-snug text-[#231B12] dark:text-white oled:text-white';
  }
  if (level === 2) {
    return 'font-display text-[15.5px] font-semibold leading-snug text-[#231B12] dark:text-[#F5F5F5] oled:text-white';
  }
  if (level === 3) {
    return 'font-display text-[14px] font-semibold leading-snug text-[#3A2E20] dark:text-[#E5E5E5] oled:text-[#F4F4F5]';
  }
  return 'font-sans text-[13px] font-semibold leading-snug text-[#4E3F2E] dark:text-[#D4D4D8] oled:text-[#E4E4E7]';
}

export const CleanMarkdownViewer: React.FC<CleanMarkdownViewerProps> = ({
  markdown,
  editable = true,
  defaultMode = 'read',
  onChange,
  placeholder = 'Nhập nội dung...',
  emptyMessage = 'Chưa có nội dung để hiển thị.',
  maxHeightClass = 'max-h-[58vh]',
  editRows = 12,
  ariaLabel = 'Nội dung tài liệu',
}) => {
  const [mode, setMode] = useState<'read' | 'edit'>(editable ? defaultMode : 'read');
  const [tocOpen, setTocOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyMatchedSections, setOnlyMatchedSections] = useState(true);
  const [copied, setCopied] = useState(false);

  const [editingSectionId, setEditingSectionId] = useState<string | null>(null);
  const [sectionDraft, setSectionDraft] = useState('');
  const [expandedTableRows, setExpandedTableRows] = useState<Set<string>>(() => new Set());

  const toggleTableRow = (rowKey: string) => {
    setExpandedTableRows((prev) => {
      const next = new Set(prev);
      if (next.has(rowKey)) next.delete(rowKey);
      else next.add(rowKey);
      return next;
    });
  };

  const readerScrollRef = useRef<HTMLDivElement | null>(null);
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});
  const copiedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!editable && mode === 'edit') {
      setMode('read');
      setEditingSectionId(null);
    }
  }, [editable, mode]);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current) window.clearTimeout(copiedTimerRef.current);
    };
  }, []);

  const parsed = useMemo(() => parseMarkdownToSections(markdown), [markdown]);

  const searchStats = useMemo(() => {
    const q = searchQuery.trim();
    if (!q) {
      return { matchedIds: new Set<string>(), matchedSections: 0, totalHits: 0 };
    }
    const matchedIds = new Set<string>();
    let totalHits = 0;
    for (const sec of parsed.sections) {
      const hits = countOccurrences(getSectionSearchText(sec), q);
      if (hits > 0) {
        matchedIds.add(sec.id);
        totalHits += hits;
      }
    }
    return {
      matchedIds,
      matchedSections: matchedIds.size,
      totalHits,
    };
  }, [parsed.sections, searchQuery]);

  const activeQuery = searchQuery.trim();
  const visibleSections = useMemo(() => {
    if (!activeQuery || !onlyMatchedSections) return parsed.sections;
    return parsed.sections.filter((sec) => searchStats.matchedIds.has(sec.id));
  }, [parsed.sections, activeQuery, onlyMatchedSections, searchStats.matchedIds]);

  const handleJumpToSection = (sectionId: string) => {
    setTocOpen(false);
    if (activeQuery && onlyMatchedSections && !searchStats.matchedIds.has(sectionId)) {
      setOnlyMatchedSections(false);
    }
    window.setTimeout(() => {
      const target = sectionRefs.current[sectionId];
      const container = readerScrollRef.current;
      if (target && container) {
        const containerRect = container.getBoundingClientRect();
        const targetRect = target.getBoundingClientRect();
        const nextTop = container.scrollTop + (targetRect.top - containerRect.top) - 8;
        container.scrollTo({ top: Math.max(0, nextTop), behavior: 'smooth' });
      } else if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 20);
  };

  const handleCopyPlainText = async () => {
    const plain = stripMarkdownToPlainText(markdown);
    if (!plain) return;
    try {
      await navigator.clipboard.writeText(plain);
      setCopied(true);
      if (copiedTimerRef.current) window.clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleStartSectionEdit = (sec: CleanSection) => {
    if (!editable || !onChange) return;
    setEditingSectionId(sec.id);
    setSectionDraft(sec.rawLines.join('\n'));
    setTocOpen(false);
  };

  const handleCommitSectionEdit = (sec: CleanSection) => {
    if (onChange) {
      const nextMd = replaceSectionLines(markdown, sec.startLine, sec.endLine, sectionDraft);
      onChange(nextMd);
    }
    setEditingSectionId(null);
    setSectionDraft('');
  };

  const handleCancelSectionEdit = () => {
    setEditingSectionId(null);
    setSectionDraft('');
  };

  const renderBlock = (block: CleanBlock, key: string) => {
    if (block.type === 'divider') {
      return (
        <hr
          key={key}
          className="my-2 border-t sepia:border-[#DFD2B6] dark:border-[#2E2E2E] oled:border-[#262626]"
        />
      );
    }

    if (block.type === 'paragraph') {
      return (
        <p
          key={key}
          className="text-[13.5px] leading-[1.7] text-[#2A2117] dark:text-[#E8E8E8] oled:text-[#F4F4F5] break-words"
        >
          {renderInlineRuns(block.runs, activeQuery)}
        </p>
      );
    }

    if (block.type === 'blockquote') {
      return (
        <blockquote
          key={key}
          className="rounded-r-xl border-l-[3px] sepia:border-[#C89B54] sepia:bg-[#EDE3CB]/55 dark:border-[#3B82F6] dark:bg-[#1E293B]/30 oled:border-[#3B82F6] oled:bg-[#171717] pl-3.5 pr-3 py-2 space-y-1"
        >
          {block.lines.map((lineRuns, lIdx) => (
            <p
              key={lIdx}
              className="text-[13px] leading-[1.65] text-[#4A3C2C] dark:text-[#D4D4D8] oled:text-[#E4E4E7] break-words"
            >
              {renderInlineRuns(lineRuns, activeQuery)}
            </p>
          ))}
        </blockquote>
      );
    }

    if (block.type === 'list') {
      const ListTag = block.ordered ? 'ol' : 'ul';
      return (
        <ListTag
          key={key}
          className={`space-y-1.5 text-[13.5px] leading-[1.65] text-[#2A2117] dark:text-[#E8E8E8] oled:text-[#F4F4F5] ${
            block.ordered ? 'list-decimal pl-5' : 'list-none pl-0'
          }`}
        >
          {block.items.map((item, idx) => (
            <li
              key={idx}
              style={{ paddingLeft: block.ordered ? `${item.indent * 12}px` : `${item.indent * 14}px` }}
              className={block.ordered ? 'break-words' : 'flex items-start gap-2 break-words'}
            >
              {!block.ordered && (
                <span
                  aria-hidden="true"
                  className="mt-[0.58em] w-1.5 h-1.5 rounded-full shrink-0 sepia:bg-[#C89B54] dark:bg-[#60A5FA] oled:bg-[#60A5FA]"
                />
              )}
              <span className="min-w-0 flex-1">{renderInlineRuns(item.runs, activeQuery)}</span>
            </li>
          ))}
        </ListTag>
      );
    }

    // Table (mobile: collapsible cards; desktop: wide scrolling table)
    return (
      <div key={key} className="w-full min-w-0">
        {/* Mobile Expandable Cards */}
        <div className="md:hidden space-y-2">
          {block.rows.map((row, rIdx) => {
            const rowKey = `${key}-r-${rIdx}`;
            const rowPlainText = row
              .map((cell) => cell.map((r) => r.value).join(''))
              .join('\n');
            const matchesSearch = Boolean(
              activeQuery && rowPlainText.toLowerCase().includes(activeQuery.toLowerCase()),
            );
            const isExpanded = matchesSearch || expandedTableRows.has(rowKey);
            const col0 = row[0] ?? [];
            const col1 = row[1] ?? [];

            return (
              <div
                key={rowKey}
                className="rounded-xl border sepia:border-[#DDD0B3] sepia:bg-[#FFFCF4] dark:border-[#2E2E2E] dark:bg-[#171717] oled:border-[#2A2A2A] oled:bg-[#121212] overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => toggleTableRow(rowKey)}
                  aria-expanded={isExpanded}
                  className="w-full min-h-[44px] px-3 py-2.5 flex items-start justify-between gap-2 text-left nf-tap cursor-pointer"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="text-[12.5px] font-semibold text-[#231B12] dark:text-white oled:text-white break-words leading-snug">
                      {renderInlineRuns(col0, activeQuery)}
                    </div>
                    {!isExpanded && col1.length > 0 && (
                      <div className="text-[12px] leading-snug text-[#6F5F4B] dark:text-[#A1A1AA] line-clamp-2 break-words">
                        {renderInlineRuns(col1, activeQuery)}
                      </div>
                    )}
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 mt-0.5 text-[#6F5F4B] dark:text-[#A1A1AA] shrink-0 transition-transform duration-150 ${
                      isExpanded ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {isExpanded && (
                  <div className="px-3 pb-3 pt-2 border-t sepia:border-[#E7DCC3] dark:border-[#242424] oled:border-[#222222] space-y-2 text-[12.5px] leading-relaxed">
                    {row.map((cellRuns, cIdx) => {
                      const headerLabel = block.headers[cIdx]?.map((r) => r.value).join('').trim();
                      return (
                        <div key={cIdx} className="space-y-0.5 min-w-0">
                          {headerLabel && (
                            <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#6F5F4B] dark:text-[#9E9E9E]">
                              {headerLabel}
                            </div>
                          )}
                          <div className="text-[#2A2117] dark:text-[#E5E5E5] oled:text-[#F4F4F5] break-words">
                            {renderInlineRuns(cellRuns, activeQuery)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Desktop / Tablet Wide Scrolling Table */}
        <div className="hidden md:block w-full overflow-x-auto rounded-xl border sepia:border-[#DDD0B3] sepia:bg-[#FFFCF4] dark:border-[#2E2E2E] dark:bg-[#171717] oled:border-[#2A2A2A] oled:bg-[#121212]">
          <table className="w-full min-w-[560px] border-collapse text-left text-[12.5px] leading-relaxed">
            {block.headers.length > 0 && (
              <thead>
                <tr className="border-b sepia:border-[#DDD0B3] sepia:bg-[#EDE3CB]/75 dark:border-[#2E2E2E] dark:bg-[#212121] oled:border-[#2A2A2A] oled:bg-[#1A1A1A]">
                  {block.headers.map((headerRuns, hIdx) => (
                    <th
                      key={hIdx}
                      className="px-3 py-2 font-semibold text-[#231B12] dark:text-white oled:text-white whitespace-nowrap border-r last:border-r-0 sepia:border-[#E7DCC3] dark:border-[#2A2A2A] oled:border-[#242424]"
                    >
                      {renderInlineRuns(headerRuns, activeQuery)}
                    </th>
                  ))}
                </tr>
              </thead>
            )}
            <tbody>
              {block.rows.map((row, rIdx) => (
                <tr
                  key={rIdx}
                  className="border-b last:border-b-0 sepia:border-[#E7DCC3] dark:border-[#242424] oled:border-[#222222] align-top"
                >
                  {row.map((cellRuns, cIdx) => (
                    <td
                      key={cIdx}
                      className="px-3 py-2 min-w-[120px] text-[#2A2117] dark:text-[#E5E5E5] oled:text-[#F4F4F5] border-r last:border-r-0 sepia:border-[#E7DCC3] dark:border-[#242424] oled:border-[#222222] break-words"
                    >
                      {renderInlineRuns(cellRuns, activeQuery)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  return (
    <div className="w-full min-w-0 flex flex-col gap-2">
      {/* Compact Top Toolbar (never overflows at 375px) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {editable ? (
          <div className="inline-flex items-center rounded-xl border sepia:border-[#D5C6A5] sepia:bg-[#EAE0C8] dark:border-[#2E2E2E] dark:bg-[#141414] oled:border-[#2A2A2A] oled:bg-black p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setMode('read')}
              className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap nf-tap cursor-pointer transition-colors ${
                mode === 'read'
                  ? 'sepia:bg-[#FAF5E8] sepia:text-[#231B12] dark:bg-[#2A2A2A] dark:text-white oled:bg-[#2A2A2A] oled:text-white shadow-xs'
                  : 'text-[#6F5F4B] dark:text-[#A1A1AA]'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span>Đọc sạch</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('edit');
                setTocOpen(false);
                setEditingSectionId(null);
              }}
              className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap nf-tap cursor-pointer transition-colors ${
                mode === 'edit'
                  ? 'sepia:bg-[#FAF5E8] sepia:text-[#231B12] dark:bg-[#2A2A2A] dark:text-white oled:bg-[#2A2A2A] oled:text-white shadow-xs'
                  : 'text-[#6F5F4B] dark:text-[#A1A1AA]'
              }`}
            >
              <FileCode2 className="w-3.5 h-3.5 shrink-0" />
              <span>Sửa toàn văn</span>
            </button>
          </div>
        ) : (
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6F5F4B] dark:text-[#A1A1AA]">
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span>Chế độ đọc sạch</span>
          </div>
        )}

        {mode === 'read' && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {parsed.toc.length >= 2 && (
              <button
                type="button"
                onClick={() => setTocOpen((v) => !v)}
                aria-expanded={tocOpen}
                className={`inline-flex items-center gap-1 min-h-[36px] px-2.5 rounded-xl border text-[11.5px] font-semibold whitespace-nowrap shrink-0 nf-tap cursor-pointer transition-colors ${
                  tocOpen
                    ? 'sepia:border-[#C89B54] sepia:bg-[#C89B54]/18 sepia:text-[#8C5E1A] dark:border-[#3B82F6] dark:bg-[#3B82F6]/20 dark:text-[#93C5FD]'
                    : 'sepia:border-[#DDD0B3] sepia:bg-[#FAF5E8] sepia:text-[#5D4E3B] dark:border-[#2E2E2E] dark:bg-[#212121] dark:text-[#D4D4D8] oled:border-[#2A2A2A] oled:bg-[#171717]'
                }`}
              >
                <ListTree className="w-3.5 h-3.5 shrink-0" />
                <span className="font-mono tabular-nums">Mục lục ({parsed.toc.length})</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setSearchOpen((prev) => {
                  const next = !prev;
                  if (!next) setSearchQuery('');
                  return next;
                });
              }}
              aria-expanded={searchOpen}
              className={`inline-flex items-center gap-1 min-h-[36px] px-2.5 rounded-xl border text-[11.5px] font-semibold whitespace-nowrap shrink-0 nf-tap cursor-pointer transition-colors ${
                searchOpen
                  ? 'sepia:border-[#C89B54] sepia:bg-[#C89B54]/18 sepia:text-[#8C5E1A] dark:border-[#3B82F6] dark:bg-[#3B82F6]/20 dark:text-[#93C5FD]'
                  : 'sepia:border-[#DDD0B3] sepia:bg-[#FAF5E8] sepia:text-[#5D4E3B] dark:border-[#2E2E2E] dark:bg-[#212121] dark:text-[#D4D4D8] oled:border-[#2A2A2A] oled:bg-[#171717]'
              }`}
            >
              <Search className="w-3.5 h-3.5 shrink-0" />
              <span>Tìm</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopyPlainText()}
              disabled={!markdown.trim()}
              className="inline-flex items-center gap-1 min-h-[36px] px-2.5 rounded-xl border sepia:border-[#DDD0B3] sepia:bg-[#FAF5E8] sepia:text-[#5D4E3B] dark:border-[#2E2E2E] dark:bg-[#212121] dark:text-[#D4D4D8] oled:border-[#2A2A2A] oled:bg-[#171717] text-[11.5px] font-semibold whitespace-nowrap shrink-0 disabled:opacity-45 nf-tap cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span className="text-emerald-700 dark:text-emerald-400">Đã chép</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 shrink-0" />
                  <span>Chép chữ</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>

      {/* Collapsible TOC Menu */}
      {mode === 'read' && tocOpen && parsed.toc.length >= 2 && (
        <nav
          aria-label="Mục lục tài liệu"
          className="max-h-56 overflow-y-auto rounded-2xl border sepia:border-[#DDD0B3] sepia:bg-[#FFFCF4] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] oled:border-[#2A2A2A] oled:bg-[#141414] p-1.5 space-y-0.5 animate-nf-fade-in"
        >
          {parsed.toc.map((item) => {
            const isMatched = activeQuery ? searchStats.matchedIds.has(item.id) : false;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleJumpToSection(item.id)}
                style={{ paddingLeft: `${Math.max(0, item.level - 1) * 12 + 10}px` }}
                className="w-full min-h-[38px] pr-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 text-left text-xs sepia:text-[#2A2117] dark:text-[#E5E5E5] oled:text-[#F4F4F5] hover:bg-black/5 dark:hover:bg-white/10 nf-tap cursor-pointer"
              >
                <span className="truncate font-medium">{item.title}</span>
                {isMatched && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap shrink-0 sepia:bg-[#C89B54]/20 sepia:text-[#8C5E1A] dark:bg-[#3B82F6]/25 dark:text-[#93C5FD]">
                    Khớp
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      )}

      {/* Collapsible Local Search Bar */}
      {mode === 'read' && searchOpen && (
        <div className="rounded-2xl border sepia:border-[#DDD0B3] sepia:bg-[#FAF5E8] dark:border-[#2E2E2E] dark:bg-[#1A1A1A] oled:border-[#2A2A2A] oled:bg-[#121212] p-2.5 space-y-2 animate-nf-fade-in">
          <div className="flex items-center gap-2 min-h-[40px] px-3 rounded-xl border sepia:border-[#DDD0B3] sepia:bg-[#FFFCF4] dark:border-[#333333] dark:bg-[#141414] oled:border-[#2E2E2E] oled:bg-black focus-within:border-[#C89B54] dark:focus-within:border-[#3B82F6]">
            <Search className="w-4 h-4 text-[#6F5F4B] dark:text-[#A1A1AA] shrink-0" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm trong tài liệu..."
              aria-label="Tìm trong tài liệu"
              className="flex-1 min-w-0 bg-transparent text-xs text-[#231B12] dark:text-white placeholder:text-[#8E7D67] dark:placeholder:text-[#8E8E93] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Xóa từ khóa tìm kiếm"
                className="w-7 h-7 rounded-full flex items-center justify-center text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-mono tabular-nums text-[#6F5F4B] dark:text-[#A1A1AA]">
              {activeQuery
                ? `${searchStats.matchedSections} mục · ${searchStats.totalHits} lượt`
                : `${parsed.sections.length} mục · ${parsed.totalLines} dòng`}
            </span>

            <button
              type="button"
              onClick={() => setOnlyMatchedSections((v) => !v)}
              className={`min-h-[30px] px-2.5 rounded-full border text-[11px] font-semibold whitespace-nowrap nf-tap cursor-pointer transition-colors ${
                onlyMatchedSections
                  ? 'sepia:border-[#C89B54] sepia:bg-[#C89B54]/20 sepia:text-[#8C5E1A] dark:border-[#3B82F6] dark:bg-[#3B82F6]/20 dark:text-[#93C5FD]'
                  : 'sepia:border-[#DDD0B3] sepia:bg-[#F4ECD8] sepia:text-[#6F5F4B] dark:border-[#2E2E2E] dark:bg-[#212121] dark:text-[#A1A1AA]'
              }`}
            >
              Chỉ mục khớp
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area: Read Mode or Full Edit Mode */}
      {mode === 'edit' ? (
        <textarea
          rows={editRows}
          value={markdown}
          onChange={(e) => onChange?.(e.target.value)}
          placeholder={placeholder}
          aria-label={ariaLabel}
          spellCheck={false}
          className={`w-full rounded-2xl border sepia:border-[#D5C6A5] sepia:bg-[#F4ECD8] dark:border-[#333333] dark:bg-[#141414] oled:border-[#2A2A2A] oled:bg-black p-3.5 font-mono text-xs leading-relaxed text-[#231B12] dark:text-[#ECECEC] oled:text-[#F4F4F5] placeholder:text-[#8E7D67] dark:placeholder:text-[#737373] focus:outline-none sepia:focus:border-[#C89B54] dark:focus:border-[#3B82F6] ${maxHeightClass}`}
        />
      ) : (
        <div
          ref={readerScrollRef}
          aria-label={ariaLabel}
          className={`w-full min-w-0 overflow-y-auto rounded-2xl border sepia:border-[#DDD0B3] sepia:bg-[#FFFCF4] dark:border-[#2E2E2E] dark:bg-[#141414] oled:border-[#2A2A2A] oled:bg-black p-4 space-y-5 ${maxHeightClass}`}
        >
          {!markdown.trim() ? (
            <div className="py-8 text-center text-xs text-[#6F5F4B] dark:text-[#A1A1AA] space-y-2">
              <p>{emptyMessage}</p>
              {editable && onChange && (
                <button
                  type="button"
                  onClick={() => setMode('edit')}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-full border sepia:border-[#C89B54]/50 sepia:bg-[#C89B54]/14 sepia:text-[#8C5E1A] dark:border-[#3B82F6]/50 dark:bg-[#3B82F6]/16 dark:text-[#93C5FD] text-xs font-semibold nf-tap cursor-pointer"
                >
                  <FileCode2 className="w-3.5 h-3.5" />
                  <span>Bắt đầu nhập</span>
                </button>
              )}
            </div>
          ) : visibleSections.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#6F5F4B] dark:text-[#A1A1AA] space-y-2">
              <p>Không tìm thấy mục nào khớp với “{activeQuery}”.</p>
              <button
                type="button"
                onClick={() => setOnlyMatchedSections(false)}
                className="min-h-[36px] px-3 rounded-full border sepia:border-[#DDD0B3] dark:border-[#333333] text-xs font-medium nf-tap cursor-pointer"
              >
                Hiện toàn bộ tài liệu
              </button>
            </div>
          ) : (
            visibleSections.map((section, sIdx) => {
              const isEditingThis = editingSectionId === section.id;
              return (
                <article
                  key={section.id}
                  ref={(el) => {
                    sectionRefs.current[section.id] = el;
                  }}
                  className={`min-w-0 space-y-2.5 ${
                    sIdx > 0
                      ? 'pt-4 border-t sepia:border-[#E7DCC3] dark:border-[#242424] oled:border-[#222222]'
                      : ''
                  }`}
                >
                  {isEditingThis ? (
                    <div className="space-y-2">
                      <textarea
                        rows={Math.max(5, Math.min(18, section.rawLines.length + 2))}
                        value={sectionDraft}
                        onChange={(e) => setSectionDraft(e.target.value)}
                        spellCheck={false}
                        aria-label={`Chỉnh sửa mục ${section.heading || sIdx + 1}`}
                        className="w-full rounded-xl border sepia:border-[#C89B54] sepia:bg-[#F4ECD8] dark:border-[#3B82F6] dark:bg-[#1A1A1A] oled:bg-[#0D0D0D] p-3 font-mono text-xs leading-relaxed text-[#231B12] dark:text-[#F3F3F3] focus:outline-none"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={handleCancelSectionEdit}
                          className="min-h-[38px] px-3.5 rounded-xl border sepia:border-[#DDD0B3] dark:border-[#333333] text-xs font-medium text-[#6F5F4B] dark:text-[#A1A1AA] nf-tap cursor-pointer"
                        >
                          Hủy
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCommitSectionEdit(section)}
                          className="inline-flex items-center gap-1 min-h-[38px] px-3.5 rounded-xl sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] dark:text-white text-xs font-semibold nf-tap cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5 shrink-0" />
                          <span>Xong mục</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      {(section.heading || (editable && onChange)) && (
                        <div className="flex items-start justify-between gap-2">
                          {section.heading ? (
                            <h3 className={`min-w-0 flex-1 ${getHeadingClass(section.level)}`}>
                              {highlightText(section.heading, activeQuery)}
                            </h3>
                          ) : (
                            <span className="text-[11px] font-medium text-[#6F5F4B] dark:text-[#A1A1AA]">
                              Mở đầu
                            </span>
                          )}

                          {editable && onChange && (
                            <button
                              type="button"
                              onClick={() => handleStartSectionEdit(section)}
                              className="inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-lg border sepia:border-[#DDD0B3] sepia:bg-[#F4ECD8]/80 sepia:text-[#8C5E1A] dark:border-[#2E2E2E] dark:bg-[#212121] dark:text-[#93C5FD] oled:border-[#2A2A2A] oled:bg-[#171717] text-[11px] font-semibold whitespace-nowrap shrink-0 nf-tap cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3 shrink-0" />
                              <span>Sửa mục</span>
                            </button>
                          )}
                        </div>
                      )}

                      <div className="space-y-2.5 min-w-0">
                        {section.blocks.map((block, bIdx) =>
                          renderBlock(block, `${section.id}-b-${bIdx}`),
                        )}
                      </div>
                    </>
                  )}
                </article>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
