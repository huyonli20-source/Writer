import React from 'react';
import { Bot, CheckSquare, Dna, PenLine } from 'lucide-react';

export type SheetTabId = 'write' | 'agent' | 'vault' | 'review';

interface BottomPillProps {
  activeSheet: SheetTabId;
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
    { id: 'write', label: 'Viết', icon: PenLine },
    { id: 'agent', label: 'Trợ lý', icon: Bot, meta: isPipelineRunning ? '•' : undefined },
    { id: 'vault', label: 'Hồ sơ', icon: Dna },
    {
      id: 'review',
      label: 'Kiểm duyệt',
      icon: CheckSquare,
      meta: lintCount > 0 ? String(lintCount) : undefined,
    },
  ];

  return (
    <div
      aria-hidden={hidden}
      className={`fixed bottom-0 left-0 right-0 z-30 lg:bottom-4 lg:left-1/2 lg:right-auto lg:-translate-x-1/2 lg:w-full lg:max-w-md pointer-events-none transition-all duration-200 ease-out ${
        hidden ? 'translate-y-full lg:translate-y-24 opacity-0' : 'translate-y-0 opacity-100'
      }`}
    >
      <nav
        aria-label="Thanh điều hướng phòng viết"
        className={`w-full border-t lg:border lg:rounded-2xl pb-safe lg:pb-0 sepia:border-[#DDD0B3]/90 sepia:bg-[#FAF5E8]/92 dark:border-[#2A2A2A] dark:bg-[#11141C]/92 oled:border-[#181B24] oled:bg-[#050608]/94 backdrop-blur-xl lg:shadow-xl lg:shadow-black/15 lg:dark:shadow-black/60 grid grid-cols-4 ${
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
              aria-current={isActive ? 'page' : undefined}
              className={`relative min-h-[54px] lg:min-h-[52px] pt-1.5 pb-1.5 px-1 flex flex-col items-center justify-center gap-0.5 nf-tap cursor-pointer ${
                isActive
                  ? 'text-[#8C5E1A] dark:text-[#60A5FA]'
                  : 'text-[#6F5F4B]/85 dark:text-[#A1A1AA] hover:text-[#231B12] dark:hover:text-[#F3F0E8]'
              }`}
            >
              {/* Thin active top indicator */}
              <span
                aria-hidden="true"
                className={`absolute top-0 left-1/2 -translate-x-1/2 h-[2.5px] rounded-full sepia:bg-[#C89B54] dark:bg-[#3B82F6] transition-all duration-200 ${
                  isActive ? 'w-6 opacity-100' : 'w-0 opacity-0'
                }`}
              />
              <span
                className={`relative inline-flex items-center justify-center px-3.5 py-1 rounded-full transition-colors duration-150 ${
                  isActive
                    ? 'sepia:bg-[#C89B54]/14 dark:bg-[#3B82F6]/18 dark:bg-[#C89B54]/16'
                    : 'bg-transparent'
                }`}
              >
                <Icon className="w-[19px] h-[19px]" />
                {item.meta &&
                  (item.meta === '•' ? (
                    <span className="absolute top-0.5 right-2 w-2 h-2 rounded-full sepia:bg-[#C89B54] dark:bg-[#3B82F6] animate-pulse ring-2 sepia:ring-[#FAF5E8] dark:ring-[#11141C] oled:ring-[#050608]" />
                  ) : (
                    <span className="absolute -top-0.5 right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[10px] font-mono tabular-nums font-bold flex items-center justify-center leading-none">
                      {item.meta}
                    </span>
                  ))}
              </span>
              <span
                className={`text-[10.5px] tracking-tight whitespace-nowrap leading-none ${
                  isActive ? 'font-semibold' : 'font-medium'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
