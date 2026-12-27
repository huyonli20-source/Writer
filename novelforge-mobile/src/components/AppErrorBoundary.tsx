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
      <div className="min-h-[100dvh] flex items-center justify-center p-6 bg-[#0B0D12] text-[#F3F0E8]">
        <div className="max-w-sm w-full rounded-3xl border border-[#262C3A] bg-[#141720] p-6 space-y-4 text-center shadow-2xl">
          <h2 className="font-display text-lg font-semibold text-[#F7F4EC]">
            Phiên bản ứng dụng vừa được cập nhật
          </h2>
          <p className="text-xs leading-relaxed text-[#9DA3AE]">
            Bản thảo của bạn đã được lưu an toàn trên thiết bị. Bấm nút bên dưới để tải lại giao diện mới nhất.
          </p>
          {this.state.errorMessage && (
            <p className="text-[11px] font-mono text-[#D4A359] break-words bg-[#0E1118] rounded-xl p-2.5">
              {this.state.errorMessage.slice(0, 180)}
            </p>
          )}
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="w-full min-h-[44px] rounded-2xl bg-[#D4A359] text-[#141720] font-semibold text-sm active:scale-[0.98] transition cursor-pointer"
          >
            Tải lại NovelForge
          </button>
        </div>
      </div>
    );
  }
}
