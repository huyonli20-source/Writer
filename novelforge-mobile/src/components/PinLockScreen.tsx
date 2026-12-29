import React, { useState } from 'react';
import { Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { setStoredAppPin, verifyAppPinOnline } from '../engines/aiClient';

interface PinLockScreenProps {
  onUnlocked: () => void;
}

export const PinLockScreen: React.FC<PinLockScreenProps> = ({ onUnlocked }) => {
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [remember, setRemember] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pin.trim();
    if (!cleaned || submitting) return;

    setSubmitting(true);
    setError(null);
    const result = await verifyAppPinOnline(cleaned);
    setSubmitting(false);

    if (result.ok) {
      setStoredAppPin(cleaned, remember);
      onUnlocked();
    } else {
      setError(result.error || 'Mã PIN không chính xác.');
    }
  };

  return (
    <div className="min-h-screen nf-canvas-bg flex items-center justify-center p-5">
      <div className="w-full max-w-sm rounded-3xl border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8] dark:border-[#242A38] dark:bg-[#131620] oled:border-[#1F232D] oled:bg-[#090B10] shadow-2xl p-6 sm:p-7 space-y-6">
        <div className="text-center space-y-2.5">
          <div className="w-12 h-12 mx-auto rounded-2xl sepia:bg-[#C89B54]/15 dark:bg-[#3B82F6]/18 border border-[#C89B54]/30 flex items-center justify-center text-[#9A6B26] dark:text-[#60A5FA]">
            <Lock className="w-5 h-5" />
          </div>
          <h1 className="font-display text-xl font-semibold tracking-tight text-[#231B12] dark:text-[#FFFFFF]">
            Phòng Viết Truyện Cá Nhân
          </h1>
          <p className="text-xs leading-relaxed text-[#6F5F4B] dark:text-[#A1A1AA]">
            Phòng viết đang được khóa bảo vệ bằng mã PIN cá nhân.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="app-access-pin"
              className="block text-[11px] font-medium uppercase tracking-wider text-[#6F5F4B] dark:text-[#A1A1AA]"
            >
              Mã PIN mở khóa
            </label>
            <div className="relative flex items-center">
              <input
                id="app-access-pin"
                type={showPin ? 'text' : 'password'}
                inputMode="text"
                autoComplete="current-password"
                autoFocus
                value={pin}
                onChange={(e) => {
                  setPin(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Nhập mã PIN cá nhân..."
                className="w-full min-h-[46px] rounded-xl border sepia:border-[#D5C6A5] sepia:bg-[#F4ECD8] sepia:text-[#231B12] dark:border-[#2A3040] dark:bg-[#0D1017] dark:text-[#F5F5F5] oled:border-[#222633] oled:bg-black pl-3.5 pr-11 text-sm tracking-wide focus:outline-none focus:ring-2 focus:ring-[#C89B54]/60"
              />
              <button
                type="button"
                onClick={() => setShowPin((prev) => !prev)}
                aria-label={showPin ? 'Ẩn mã PIN' : 'Hiện mã PIN'}
                className="absolute right-0.5 min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[#6F5F4B] dark:text-[#A1A1AA] hover:text-[#231B12] dark:hover:text-[#F3F0E8] nf-tap cursor-pointer"
              >
                {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <label className="flex items-center gap-2.5 min-h-[44px] text-xs text-[#5D4E3B] dark:text-[#A6ADB9] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="w-4 h-4 rounded sepia:accent-[#C89B54] dark:accent-[#3B82F6]"
            />
            <span>Ghi nhớ trên thiết bị này</span>
          </label>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={!pin.trim() || submitting}
            className="w-full min-h-[48px] rounded-xl sepia:bg-[#C89B54] dark:bg-[#3B82F6] hover:bg-[#B88943] disabled:opacity-50 disabled:cursor-not-allowed text-[#14110B] font-semibold text-sm flex items-center justify-center gap-2 nf-tap cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>{submitting ? 'Đang xác thực...' : 'Mở khóa phòng viết'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
