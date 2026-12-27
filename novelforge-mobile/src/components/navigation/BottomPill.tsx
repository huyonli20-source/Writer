import React from 'react';
import { Bot, CheckSquare, Dna, FolderTree } from 'lucide-react';

export type SheetTabId = 'arc' | 'codex' | 'agent' | 'review';

interface BottomPillProps {
  activeSheet: SheetTabId | null;
  lintCount: number;
  isPipelineRunning: boolean;
  hidden?: boolean;
  onSelectSheet: (sheet: SheetTabId) => void;
}

export const BottomPill: React.FC<BottomPillProps> = ({
  activeSheet,
  lintCount,
  isPipelineRunning,
  hidden = false,
  onSelectSheet,
}) => {
  const items: Array<{
    id: SheetTabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    meta?: string;
  }> = [
    { id: 'arc', label: 'Chặng', icon: FolderTree },
    { id: 'codex', label: 'Hồ sơ', icon: Dna },
    { id: 'agent', label: 'Trợ lý', icon: Bot, meta: isPipelineRunning ? '•' : undefined },
    {
      id: 'review',
      label: 'Khóa sổ',
      icon: CheckSquare,
      meta: lintCount > 0 ? String(lintCount) : undefined,
    },
  ];

  return (
    <div
      aria-hidden={hidden}
      className={`fixed bottom-3 left-0 right-0 z-30 px-3 pb-safe pointer-events-none flex justify-center transition-all duration-200 ease-out ${
        hidden ? 'translate-y-24 opacity-0' : 'translate-y-0 opacity-100'
      }`}
    >
      <nav
        aria-label="Thanh điều hướng phòng viết"
        className={`w-full max-w-md rounded-2xl border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8]/98 dark:border-[#292E3B] dark:bg-[#141720]/98 oled:border-[#1F232D] oled:bg-[#0A0B0F]/98 sm:backdrop-blur-md shadow-xl shadow-black/15 dark:shadow-black/60 p-1 grid grid-cols-4 gap-1 ${
          hidden ? 'pointer-events-none' : 'pointer-events-auto'
        }`}
      >
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = activeSheet === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSheet(item.id)}
              className={`relative min-h-[46px] rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                isActive
                  ? 'bg-[#C89B54]/18 text-[#8C5E1A] dark:text-[#E2B467]'
                  : 'text-[#5D4E3B] dark:text-[#969DA9] hover:text-[#231B12] dark:hover:text-[#F3F0E8] hover:bg-black/5 dark:hover:bg-[#1D212D]'
              }`}
            >
              <div className="relative">
                <Icon className="w-[19px] h-[19px]" />
                {item.meta && (
                  <span className="absolute -top-1.5 -right-3 text-[10px] font-mono tabular-nums font-semibold text-[#9A6B26] dark:text-[#D4A359]">
                    {item.meta}
                  </span>
                )}
              </div>
              <span className="text-[10px] font-medium tracking-tight whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
