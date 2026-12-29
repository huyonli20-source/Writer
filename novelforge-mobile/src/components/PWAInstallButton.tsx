import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          compact
            ? 'px-3 py-2 text-xs sepia:bg-[#C89B54] sepia:text-[#0E1014] dark:bg-[#3B82F6] dark:text-white hover:bg-[#D7AC66]'
            : 'w-full px-4 py-2.5 text-sm sepia:bg-[#C89B54] sepia:text-[#0E1014] dark:bg-[#3B82F6] dark:text-white hover:bg-[#D7AC66]'
        }`}
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>Cài ứng dụng</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8] dark:border-[#2B303B] dark:bg-[#212121] oled:border-[#1F232D] oled:bg-[#141414] font-medium text-[#231B12] dark:text-[#E5E1D8] sepia:hover:border-[#C89B54] dark:hover:border-[#4A4A4A] nf-tap whitespace-nowrap shrink-0 cursor-pointer ${
            compact ? 'px-3.5 py-2 text-xs' : 'w-full px-4 py-2.5 text-sm'
          }`}
        >
          <Smartphone className="w-4 h-4 shrink-0" />
          <span>Cài trên iPhone/iPad</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-[2px] p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Hướng dẫn cài đặt ứng dụng trên iOS"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-3xl sepia:bg-[#FAF5E8] sepia:border-[#D5C6A5] dark:bg-[#161920] dark:border-[#303030] oled:bg-[#111111] oled:border-[#2A2A2A] border p-6 shadow-2xl animate-nf-sheet-up"
            >
              <div className="flex items-center justify-between gap-4">
                <h3 className="font-display text-lg font-semibold text-[#231B12] dark:text-[#F5F5F5]">
                  Cài lên màn hình chính iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#6F5F4B] hover:text-[#231B12] dark:text-[#A1A1AA] dark:hover:text-[#F3F0E8] nf-tap cursor-pointer"
                  aria-label="Đóng hướng dẫn cài đặt"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <ol className="mt-4 space-y-2.5 text-sm text-[#5D4E3B] dark:text-[#B4B4B4] list-decimal list-inside leading-relaxed">
                <li>Bấm biểu tượng Chia sẻ trên thanh công cụ trình duyệt Safari.</li>
                <li>Cuộn xuống và chọn Thêm vào Màn hình chính.</li>
                <li>Bấm Thêm để mở Phòng Viết toàn màn hình như ứng dụng riêng.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full min-h-[48px] rounded-xl sepia:bg-[#C89B54] sepia:text-[#0E1014] dark:bg-[#3B82F6] dark:text-white text-sm font-semibold nf-tap cursor-pointer"
              >
                Đã hiểu
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 lg:bottom-5 left-4 right-4 sm:right-auto z-50 flex items-center gap-2.5 rounded-xl bg-amber-600 px-4 py-2.5 text-xs font-medium text-white shadow-lg"
    >
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>Chế độ ngoại tuyến — Vẫn đọc và tự lưu an toàn trên thiết bị.</span>
    </div>
  );
};
