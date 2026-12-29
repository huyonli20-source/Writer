import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';

interface CollapsibleSectionProps {
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
  icon?: React.ReactNode;
  defaultOpen?: boolean;
  open?: boolean;
  onToggle?: (nextOpen: boolean) => void;
  children: React.ReactNode;
  className?: string;
}

/**
 * Mobile-friendly progressive disclosure card.
 * Keeps 44px touch target on the header and consistent styling across Dark / OLED / Sepia themes.
 */
export const CollapsibleSection: React.FC<CollapsibleSectionProps> = ({
  title,
  subtitle,
  badge,
  icon,
  defaultOpen = false,
  open: controlledOpen,
  onToggle,
  children,
  className = '',
}) => {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const isOpen = controlledOpen ?? internalOpen;

  const handleToggle = () => {
    const next = !isOpen;
    if (controlledOpen === undefined) {
      setInternalOpen(next);
    }
    onToggle?.(next);
  };

  return (
    <section
      className={`rounded-2xl border sepia:border-[#DFD2B6] sepia:bg-[#FAF5E8] dark:border-[#2F2F2F] dark:bg-[#212121] oled:border-[#2A2A2A] oled:bg-[#141414] overflow-hidden ${className}`}
    >
      <button
        type="button"
        onClick={handleToggle}
        aria-expanded={isOpen}
        className="w-full min-h-[48px] px-4 py-3 flex items-center justify-between gap-3 text-left nf-tap hover:bg-black/[0.025] dark:hover:bg-white/[0.025] cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {icon && (
            <span className="shrink-0 text-[#8E5E1E] dark:text-[#60A5FA]">{icon}</span>
          )}
          <div className="min-w-0">
            <div className="text-sm font-semibold text-[#231B12] dark:text-[#F5F5F5] truncate">
              {title}
            </div>
            {subtitle && (
              <div className="text-xs text-[#6F5F4B] dark:text-[#A1A1AA] truncate mt-0.5">
                {subtitle}
              </div>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {badge}
          <ChevronDown
            className={`w-4 h-4 text-[#6F5F4B] dark:text-[#A1A1AA] transition-transform duration-200 ${
              isOpen ? 'rotate-180' : ''
            }`}
          />
        </div>
      </button>

      {isOpen && (
        <div className="px-4 pb-4 pt-2 border-t sepia:border-[#EAE0C8] dark:border-[#1F2430] oled:border-[#212121]">
          {children}
        </div>
      )}
    </section>
  );
};

interface HorizontalChipBarProps {
  children: React.ReactNode;
  ariaLabel?: string;
  className?: string;
}

/**
 * Horizontally scrollable touch rail for filter chips and quick actions.
 */
export const HorizontalChipBar: React.FC<HorizontalChipBarProps> = ({
  children,
  ariaLabel,
  className = '',
}) => (
  <div
    role={ariaLabel ? 'region' : undefined}
    aria-label={ariaLabel}
    className={`flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 -mx-1 px-1 ${className}`}
  >
    {children}
  </div>
);

interface SheetActionFooterProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Sticky bottom thumb-zone action bar inside BottomSheet or modals.
 */
export const SheetActionFooter: React.FC<SheetActionFooterProps> = ({
  children,
  className = '',
}) => (
  <div
    className={`sticky bottom-[82px] mt-5 p-2.5 rounded-2xl border sepia:border-[#DFD2B6] sepia:bg-[#F4ECD8]/95 dark:border-[#2E2E2E] dark:bg-[#1A1A1A]/95 oled:border-[#2A2A2A] oled:bg-[#111111]/95 backdrop-blur-md shadow-lg shadow-black/10 dark:shadow-black/40 z-10 ${className}`}
  >
    {children}
  </div>
);
