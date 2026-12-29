import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';

interface BottomSheetProps {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  headerAction?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

export const BottomSheet: React.FC<BottomSheetProps> = ({
  open,
  title,
  subtitle,
  onClose,
  headerAction,
  footer,
  children,
}) => {
  const [dragY, setDragY] = useState(0);
  const startYRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) {
      setDragY(0);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    startYRef.current = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (startYRef.current === null) return;
    const delta = Math.max(0, e.clientY - startYRef.current);
    setDragY(delta);
  };

  const handlePointerUp = () => {
    if (dragY > 100) {
      onClose();
    }
    startYRef.current = null;
    setDragY(0);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center sm:justify-center bg-black/60 backdrop-blur-[2px] pt-[max(0.75rem,env(safe-area-inset-top))] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          transform: dragY > 0 ? `translateY(${dragY}px)` : undefined,
          transition: startYRef.current === null ? 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)' : 'none',
        }}
        className="w-full sm:max-w-3xl max-h-[min(90dvh,100%)] sm:max-h-[86dvh] rounded-t-3xl sm:rounded-2xl sepia:bg-[#F7F0DE] sepia:border-[#D5C6A5] dark:bg-[#1A1A1A] dark:border-[#262C38] oled:bg-[#111111] oled:border-[#2A2A2A] border-t sm:border shadow-2xl flex flex-col overflow-hidden pb-safe animate-nf-sheet-up"
      >
        {/* Swipe-to-Close Grab Handle */}
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="pt-3 pb-2.5 flex justify-center cursor-grab active:cursor-grabbing touch-none sm:hidden shrink-0"
        >
          <div className="w-11 h-1.5 rounded-full sepia:bg-[#C9B794] dark:bg-[#3E3E3E]" />
        </div>

        {/* Sheet Header */}
        <div className="px-4 sm:px-5 py-3 border-b sepia:border-[#DFD2B6] dark:border-[#222733] oled:border-[#1B1E26] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-semibold text-[#231B12] dark:text-[#FFFFFF] truncate">
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs text-[#6F5F4B] dark:text-[#A1A1AA] truncate mt-0.5">
                {subtitle}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {headerAction}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] -mr-1.5 flex items-center justify-center rounded-xl text-[#6F5F4B] hover:text-[#231B12] dark:text-[#A1A1AA] dark:hover:text-[#F3F0E8] hover:bg-black/5 dark:hover:bg-[#1D222E] nf-tap cursor-pointer"
              aria-label={`Đóng ${title}`}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Sheet Content */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 sm:p-5">{children}</div>

        {/* Optional Thumb-Zone Footer */}
        {footer && (
          <div className="px-4 sm:px-5 py-3 border-t sepia:border-[#DFD2B6] sepia:bg-[#F7F0DE] dark:border-[#222733] dark:bg-[#1A1A1A] oled:border-[#1B1E26] oled:bg-[#111111] shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};
