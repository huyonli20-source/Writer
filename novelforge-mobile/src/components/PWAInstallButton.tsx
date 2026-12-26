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
            ? 'px-3 py-2 text-xs bg-[#C89B54] text-[#0E1014] hover:bg-[#D7AC66]'
            : 'w-full px-4 py-2.5 text-sm bg-[#C89B54] text-[#0E1014] hover:bg-[#D7AC66]'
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
          className={`inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl border border-[#2B303B] dark:border-[#2B303B] border-neutral-300 font-medium text-neutral-800 dark:text-[#E5E1D8] hover:bg-neutral-100 dark:hover:bg-[#1E222B] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            compact ? 'px-3 py-2 text-xs' : 'w-full px-4 py-2.5 text-sm'
          }`}
        >
          <Smartphone className="w-4 h-4 shrink-0" />
          <span>Cài trên iPhone/iPad</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Hướng dẫn cài đặt ứng dụng trên iOS"
          >
            <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#161920] border border-neutral-200 dark:border-[#262B36] p-6 shadow-xl">
              <div className="flex items-center justify-between gap-4">
                <h3 className="font-display text-lg font-semibold text-neutral-900 dark:text-[#F3F0E8]">
                  Cài lên màn hình chính iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-neutral-500 hover:text-neutral-900 dark:text-[#9DA3AE] dark:hover:text-[#F3F0E8] cursor-pointer"
                  aria-label="Đóng hướng dẫn cài đặt"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <ol className="mt-4 space-y-2.5 text-sm text-neutral-600 dark:text-[#B4BAC5] list-decimal list-inside">
                <li>Bấm biểu tượng Chia sẻ trên thanh công cụ trình duyệt Safari.</li>
                <li>Cuộn xuống và chọn Thêm vào Màn hình chính.</li>
                <li>Bấm Thêm để mở Phòng Viết toàn màn hình như ứng dụng riêng.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full min-h-[44px] rounded-xl bg-neutral-900 dark:bg-[#C89B54] text-white dark:text-[#0E1014] text-sm font-medium cursor-pointer"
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
