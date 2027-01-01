import React from 'react';

interface State {
  hasError: boolean;
  errorMessage: string;
}

const CHUNK_RELOAD_KEY = 'novelforge_chunk_reload_at';

function isChunkLoadError(error: unknown): boolean {
  const msg = error instanceof Error ? `${error.name}: ${error.message}` : String(error ?? '');
  return /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk|ChunkLoadError|Unable to preload CSS/i.test(
    msg,
  );
}

export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  state: State = { hasError: false, errorMessage: '' };

  static getDerivedStateFromError(error: unknown): State {
    return {
      hasError: true,
      errorMessage: error instanceof Error ? error.message : String(error ?? 'Lỗi không xác định'),
    };
  }

  componentDidCatch(error: unknown) {
    // Auto-recover once when a new deploy invalidates a lazy-loaded JS chunk hash (prevents black screen!)
    if (isChunkLoadError(error)) {
      try {
        const lastReload = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) || '0');
        if (Date.now() - lastReload > 15_000) {
          sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
          window.location.reload();
          return;
        }
      } catch {
        // Fall through to manual recovery card
      }
    }
    console.error('NovelForge ErrorBoundary caught:', error);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-[100dvh] flex items-center justify-center p-6 nf-canvas-bg text-[#2A2117] dark:text-[#F3F3F3] oled:text-white">
        <div className="max-w-sm w-full rounded-3xl border nf-surface-bg sepia:border-[#DDD0B3] dark:border-[#2E2E2E] oled:border-[#2F2F2F] p-6 space-y-4 text-center shadow-2xl">
          <h2 className="font-display text-lg font-semibold text-[#2A2117] dark:text-[#F3F3F3] oled:text-white">
            Phiên bản ứng dụng vừa được cập nhật
          </h2>
          <p className="text-xs leading-relaxed text-[#6F5F4B] dark:text-[#9E9E9E] oled:text-[#A1A1AA]">
            Bản thảo của bạn đã được lưu an toàn trên thiết bị. Bấm nút bên dưới để tải lại giao diện mới nhất.
          </p>
          {this.state.errorMessage && (
            <p className="text-[11px] font-mono break-words rounded-xl p-2.5 border sepia:border-[#E7DCC3] sepia:bg-[#EDE3CB] sepia:text-[#8C5E1A] dark:border-[#242424] dark:bg-[#212121] dark:text-[#60A5FA] oled:border-[#242424] oled:bg-[#212121] oled:text-[#60A5FA]">
              {this.state.errorMessage.slice(0, 180)}
            </p>
          )}
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="w-full min-h-[44px] rounded-2xl sepia:bg-[#C89B54] sepia:text-[#141414] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] dark:text-white oled:bg-[#2563EB] oled:text-white font-semibold text-sm nf-tap transition cursor-pointer"
          >
            Tải lại NovelForge
          </button>
        </div>
      </div>
    );
  }
}
