import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';

interface BottomSheetProps {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  headerAction?: React.ReactNode;
  children: React.ReactNode;
}

export const BottomSheet: React.FC<BottomSheetProps> = ({
  open,
  title,
  subtitle,
  onClose,
  headerAction,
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
    if (dragY > 110) {
      onClose();
    }
    startYRef.current = null;
    setDragY(0);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center sm:justify-center bg-black/60 sm:backdrop-blur-xs pt-[max(0.75rem,env(safe-area-inset-top))] sm:p-4"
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
        className="w-full sm:max-w-3xl max-h-[min(88dvh,100%)] sm:max-h-[86dvh] rounded-t-3xl sm:rounded-2xl sepia:bg-[#F7F0DE] sepia:border-[#D5C6A5] dark:bg-[#13161E] dark:border-[#262C38] oled:bg-[#090A0D] oled:border-[#1E222C] border-t sm:border shadow-2xl flex flex-col overflow-hidden pb-safe"
      >
        {/* Swipe-to-Close Grab Handle */}
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="pt-3 pb-2 flex justify-center cursor-grab active:cursor-grabbing touch-none sm:hidden shrink-0"
        >
          <div className="w-10 h-1.5 rounded-full sepia:bg-[#C9B794] dark:bg-[#323846]" />
        </div>

        {/* Sheet Header */}
        <div className="px-5 py-3.5 border-b sepia:border-[#DFD2B6] dark:border-[#222733] oled:border-[#1B1E26] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-semibold text-[#231B12] dark:text-[#F7F4EC] truncate">
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs text-[#6F5F4B] dark:text-[#8E95A2] truncate mt-0.5">
                {subtitle}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {headerAction}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] -mr-1.5 flex items-center justify-center rounded-xl text-neutral-500 hover:text-neutral-950 dark:text-[#9DA3AE] dark:hover:text-[#F3F0E8] hover:bg-neutral-200/60 dark:hover:bg-[#1D222E] transition-colors cursor-pointer"
              aria-label={`Đóng ${title}`}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Sheet Content */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
};
