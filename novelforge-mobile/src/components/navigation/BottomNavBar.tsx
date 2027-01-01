import React from 'react';
import { BookOpen, Bot, CheckSquare, Menu, PenLine } from 'lucide-react';
import type { AppViewId } from './AppSidebar';

interface BottomNavBarProps {
  activeView: AppViewId;
  sidebarOpen: boolean;
  isPipelineRunning: boolean;
  lintCount: number;
  visible: boolean;
  onSelectView: (view: 'write' | 'agent' | 'vault' | 'review') => void;
  onOpenMore: () => void;
}

export const BottomNavBar: React.FC<BottomNavBarProps> = React.memo(({
  activeView,
  sidebarOpen,
  isPipelineRunning,
  lintCount,
  visible,
  onSelectView,
  onOpenMore,
}) => {
  if (!visible) return null;

  const isMoreActive = sidebarOpen || activeView === 'projects' || activeView === 'skills';

  const items: Array<{
    id: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    active: boolean;
    badge?: React.ReactNode;
    onClick: () => void;
    ariaLabel: string;
  }> = [
    {
      id: 'write',
      label: 'Viết',
      icon: PenLine,
      active: !sidebarOpen && activeView === 'write',
      onClick: () => onSelectView('write'),
      ariaLabel: 'Mở phòng viết bản thảo',
    },
    {
      id: 'agent',
      label: 'Trợ lý',
      icon: Bot,
      active: !sidebarOpen && activeView === 'agent',
      badge: isPipelineRunning ? (
        <span
          aria-hidden="true"
          className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full sepia:bg-[#C89B54] dark:bg-[#3B82F6] animate-pulse ring-2 sepia:ring-[#F4ECD8] dark:ring-[#141414] oled:ring-black"
        />
      ) : undefined,
      onClick: () => onSelectView('agent'),
      ariaLabel: 'Mở Trợ lý AI',
    },
    {
      id: 'vault',
      label: 'Hồ sơ',
      icon: BookOpen,
      active: !sidebarOpen && activeView === 'vault',
      onClick: () => onSelectView('vault'),
      ariaLabel: 'Mở hồ sơ dự án',
    },
    {
      id: 'review',
      label: 'Duyệt',
      icon: CheckSquare,
      active: !sidebarOpen && activeView === 'review',
      badge:
        lintCount > 0 ? (
          <span
            aria-label={`${lintCount} lỗi từ cấm`}
            className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-red-600 text-white text-[9.5px] font-mono tabular-nums font-bold flex items-center justify-center leading-none ring-2 sepia:ring-[#F4ECD8] dark:ring-[#141414] oled:ring-black"
          >
            {lintCount > 99 ? '99+' : lintCount}
          </span>
        ) : undefined,
      onClick: () => onSelectView('review'),
      ariaLabel: lintCount > 0 ? `Kiểm duyệt (${lintCount} lỗi)` : 'Mở kiểm duyệt và khóa sổ',
    },
    {
      id: 'more',
      label: 'Thêm',
      icon: Menu,
      active: isMoreActive,
      onClick: onOpenMore,
      ariaLabel: 'Mở menu thêm',
    },
  ];

  return (
    <nav
      aria-label="Điều hướng đáy"
      className="lg:hidden fixed left-0 right-0 z-30 nf-bottom-bar-safe pb-[var(--safe-area-max-inset-bottom)] border-t sepia:bg-[#F4ECD8]/96 sepia:border-[#D5C5A3] dark:bg-[#141414]/96 dark:border-[#353535] oled:bg-black/96 oled:border-[#242424]"
    >
      <div className="grid grid-cols-5 h-14 px-1 max-w-lg mx-auto">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              aria-label={item.ariaLabel}
              aria-current={item.active ? 'page' : undefined}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-1 rounded-xl nf-tap cursor-pointer transition-colors ${
                item.active
                  ? 'sepia:text-[#8C5E1A] dark:text-[#60A5FA] oled:text-[#60A5FA] font-semibold'
                  : 'sepia:text-[#6F5F4B] dark:text-[#A1A1AA] oled:text-[#A1A1AA] font-medium'
              }`}
            >
              <span className="relative inline-flex items-center justify-center">
                <Icon className="w-5 h-5 shrink-0" />
                {item.badge}
              </span>
              <span className="text-[10.5px] leading-none whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
});
