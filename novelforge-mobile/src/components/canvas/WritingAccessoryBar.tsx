import React from 'react';
import { Mic, MicOff, Redo2, Undo2 } from 'lucide-react';

export interface QuickCharacterChip {
  code: string;
  name: string;
}

export interface WritingAccessoryBarProps {
  visible: boolean;
  canUndo: boolean;
  canRedo: boolean;
  sttSupported: boolean;
  isListening: boolean;
  interimTranscript: string;
  sttError: string | null;
  quickCharacters: QuickCharacterChip[];
  onUndo: () => void;
  onRedo: () => void;
  onToggleMic: () => void;
  onQuickInsert: (before: string, after?: string) => void;
  onInsertCharacter: (name: string) => void;
}

/**
 * Horizontally scrollable keyboard accessory bar (zero backdrop-blur) for one-handed
 * mobile writing at 360px+. Uses `onMouseDown={(e) => e.preventDefault()}` on both the
 * scroll container and every button so tapping or scrolling never drops textarea focus.
 */
export const WritingAccessoryBar: React.FC<WritingAccessoryBarProps> = ({
  visible,
  canUndo,
  canRedo,
  sttSupported,
  isListening,
  interimTranscript,
  sttError,
  quickCharacters,
  onUndo,
  onRedo,
  onToggleMic,
  onQuickInsert,
  onInsertCharacter,
}) => {
  if (!visible) return null;

  const statusText = sttError || (isListening && interimTranscript ? interimTranscript : '');

  return (
    <div
      aria-label="Thanh công cụ viết nhanh trên bàn phím"
      onMouseDown={(e) => e.preventDefault()}
      className="fixed bottom-2 left-2 right-2 z-40 mx-auto max-w-lg space-y-1 pointer-events-auto"
    >
      {statusText && (
        <div
          role="status"
          className={`px-3 py-1 rounded-xl border text-[11px] truncate shadow-md ${
            sttError
              ? 'border-red-500/45 bg-red-950/96 text-red-100 sepia:bg-[#FAF5E8]/98 sepia:text-red-700 sepia:border-red-500/50'
              : 'sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8]/98 sepia:text-[#2A2117] dark:border-[#303030] dark:bg-[#1E1E1E]/98 dark:text-[#E5E7EB] oled:border-[#2A2A2A] oled:bg-[#111111]/98 oled:text-[#F0EEE9]'
          }`}
        >
          {statusText}
        </div>
      )}

      <div
        onMouseDown={(e) => e.preventDefault()}
        className="flex items-center gap-1 overflow-x-auto no-scrollbar touch-pan-x p-1 rounded-2xl border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8]/98 dark:border-[#2A3142] dark:bg-[#212121]/98 oled:border-[#1F232D] oled:bg-[#0A0C12]/98 shadow-2xl"
      >
        {/* Undo / Redo */}
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          disabled={!canUndo}
          onClick={onUndo}
          aria-label="Hoàn tác"
          title="Hoàn tác"
          className="min-h-[40px] min-w-[40px] shrink-0 rounded-xl flex items-center justify-center text-[#5D4E3B] dark:text-[#C5C8CE] sepia:hover:bg-[#C89B54]/14 dark:hover:bg-[#3B82F6]/16 disabled:opacity-30 nf-tap cursor-pointer"
        >
          <Undo2 className="w-4 h-4" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          disabled={!canRedo}
          onClick={onRedo}
          aria-label="Làm lại"
          title="Làm lại"
          className="min-h-[40px] min-w-[40px] shrink-0 rounded-xl flex items-center justify-center text-[#5D4E3B] dark:text-[#C5C8CE] sepia:hover:bg-[#C89B54]/14 dark:hover:bg-[#3B82F6]/16 disabled:opacity-30 nf-tap cursor-pointer"
        >
          <Redo2 className="w-4 h-4" />
        </button>

        {/* Mic (STT vi-VN) */}
        {sttSupported && (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={onToggleMic}
            aria-pressed={isListening}
            aria-label={isListening ? 'Dừng đọc chính tả' : 'Đọc chính tả tiếng Việt'}
            title={isListening ? 'Dừng đọc chính tả' : 'Đọc chính tả tiếng Việt'}
            className={`relative min-h-[40px] min-w-[40px] shrink-0 rounded-xl flex items-center justify-center border nf-tap cursor-pointer transition-colors ${
              isListening
                ? 'border-red-500/80 bg-red-500/16 text-red-600 dark:text-red-400'
                : 'border-transparent text-[#5D4E3B] dark:text-[#C5C8CE] sepia:hover:bg-[#C89B54]/14 dark:hover:bg-[#3B82F6]/16'
            }`}
          >
            {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            {isListening && (
              <span
                aria-hidden="true"
                className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-red-500 animate-pulse"
              />
            )}
          </button>
        )}

        <span
          aria-hidden="true"
          className="w-px h-5 shrink-0 mx-0.5 sepia:bg-[#D5C6A5] dark:bg-[#333333] oled:bg-[#2A2A2A]"
        />

        {/* Vietnamese Novel Punctuation */}
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onQuickInsert('"', '"')}
          className="min-h-[40px] px-2.5 shrink-0 rounded-xl font-mono text-xs font-medium text-[#5D4E3B] dark:text-[#C5C8CE] sepia:hover:bg-[#C89B54]/14 dark:hover:bg-[#3B82F6]/16 whitespace-nowrap nf-tap cursor-pointer"
          title='Chèn cặp ngoặc thoại "..."'
        >
          &quot;...&quot;
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onQuickInsert('— ')}
          className="min-h-[40px] min-w-[38px] px-2 shrink-0 rounded-xl font-mono text-sm font-medium text-[#5D4E3B] dark:text-[#C5C8CE] sepia:hover:bg-[#C89B54]/14 dark:hover:bg-[#3B82F6]/16 whitespace-nowrap nf-tap cursor-pointer"
          title="Chèn gạch ngang thoại —"
        >
          —
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onQuickInsert('…')}
          className="min-h-[40px] min-w-[38px] px-2 shrink-0 rounded-xl font-mono text-sm font-medium text-[#5D4E3B] dark:text-[#C5C8CE] sepia:hover:bg-[#C89B54]/14 dark:hover:bg-[#3B82F6]/16 whitespace-nowrap nf-tap cursor-pointer"
          title="Chèn dấu ba chấm chuẩn …"
        >
          …
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onQuickInsert('[', ']')}
          className="min-h-[40px] px-2.5 shrink-0 rounded-xl font-mono text-xs font-medium text-[#5D4E3B] dark:text-[#C5C8CE] sepia:hover:bg-[#C89B54]/14 dark:hover:bg-[#3B82F6]/16 whitespace-nowrap nf-tap cursor-pointer"
          title="Chèn cặp ngoặc vuông [...]"
        >
          [...]
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onQuickInsert('\n\n***\n\n')}
          className="min-h-[40px] px-2.5 shrink-0 rounded-xl font-mono text-xs font-semibold sepia:text-[#8C5E1A] dark:text-[#60A5FA] sepia:hover:bg-[#C89B54]/14 dark:hover:bg-[#3B82F6]/16 whitespace-nowrap nf-tap cursor-pointer"
          title="Chèn dấu ngắt cảnh ***"
        >
          ***
        </button>

        {/* Quick Character Name Chips */}
        {quickCharacters.length > 0 && (
          <>
            <span
              aria-hidden="true"
              className="w-px h-5 shrink-0 mx-0.5 sepia:bg-[#D5C6A5] dark:bg-[#333333] oled:bg-[#2A2A2A]"
            />
            {quickCharacters.map((ch) => (
              <button
                key={ch.code}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onInsertCharacter(ch.name)}
                title={`Chèn tên nhân vật ${ch.name}`}
                className="min-h-[38px] px-2.5 shrink-0 rounded-xl border sepia:border-[#D5C6A5] sepia:bg-[#F4ECD8] sepia:text-[#2A2117] dark:border-[#333333] dark:bg-[#1A1A1A] dark:text-[#E5E7EB] oled:border-[#2E2E2E] oled:bg-[#141414] oled:text-[#F0EEE9] text-xs font-medium whitespace-nowrap nf-tap cursor-pointer"
              >
                {ch.name}
              </button>
            ))}
          </>
        )}
      </div>
    </div>
  );
};
