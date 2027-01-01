import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardCopy,
  Loader2,
  MessageSquare,
  RotateCcw,
  X,
} from 'lucide-react';
import type { FreeChatMessage } from '../../../hooks/useFreeChat';

export interface FreeChatThreadProps {
  projectId: string;
  chapterNum: number;
  messages: FreeChatMessage[];
  freeChatModel: string;
  includeStoryContext: boolean;
  expandedThinking: Record<string, boolean>;
  isStreaming?: boolean;
  onToggleThinking: (msgId: string) => void;
  onRetryMessage?: (assistantMsgId: string) => Promise<void>;
  onPushToChapterPremise?: (text: string, mode: 'append' | 'replace') => Promise<void>;
}

export const FreeChatThread: React.FC<FreeChatThreadProps> = ({
  projectId,
  chapterNum,
  messages,
  freeChatModel,
  includeStoryContext,
  expandedThinking,
  isStreaming = false,
  onToggleThinking,
  onRetryMessage,
  onPushToChapterPremise,
}) => {
  const [copiedFreeChatMsgId, setCopiedFreeChatMsgId] = useState<string | null>(null);
  const [premiseDraftState, setPremiseDraftState] = useState<{ msgId: string; text: string } | null>(
    null,
  );
  const [savingPremise, setSavingPremise] = useState(false);
  const [savedPremiseMsgId, setSavedPremiseMsgId] = useState<string | null>(null);

  // Close inline premise push box when switching project/chapter or clearing chat
  useEffect(() => {
    setPremiseDraftState(null);
  }, [projectId, chapterNum, messages.length === 0]);

  const handleCopyFreeChatMessage = async (msgId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedFreeChatMsgId(msgId);
      window.setTimeout(() => {
        setCopiedFreeChatMsgId((curr) => (curr === msgId ? null : curr));
      }, 1600);
    } catch {
      // Ignore clipboard write errors in restricted contexts
    }
  };

  const handleOpenPremisePush = (msgId: string, fullText: string) => {
    const selected =
      typeof window !== 'undefined' ? window.getSelection()?.toString().trim() || '' : '';
    const initialText = selected || fullText.trim();
    if (!initialText) return;
    setPremiseDraftState((curr) =>
      curr?.msgId === msgId ? null : { msgId, text: initialText },
    );
  };

  const handleConfirmPremisePush = async (msgId: string, mode: 'append' | 'replace') => {
    if (!onPushToChapterPremise || !premiseDraftState) return;
    const trimmed = premiseDraftState.text.trim();
    if (!trimmed) return;
    setSavingPremise(true);
    try {
      await onPushToChapterPremise(trimmed, mode);
      setPremiseDraftState(null);
      setSavedPremiseMsgId(msgId);
      window.setTimeout(() => {
        setSavedPremiseMsgId((curr) => (curr === msgId ? null : curr));
      }, 1800);
    } finally {
      setSavingPremise(false);
    }
  };

  if (messages.length === 0) {
    return (
      <div className="min-h-[52vh] flex items-center justify-center py-10">
        <div className="w-full max-w-sm px-4 text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-full sepia:bg-[#C89B54]/12 dark:bg-[#242424] flex items-center justify-center sepia:text-[#8C5E1A] dark:text-white">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div className="space-y-2">
            <h2 className="font-display text-xl font-semibold tracking-tight text-[#231B12] dark:text-[#F5F5F5]">
              Chat tự do
            </h2>
            <p className="text-xs text-[#6F5F4B] dark:text-[#A1A1AA] leading-relaxed">
              Hỏi đáp nhanh, bàn ý tưởng hoặc chỉnh câu văn độc lập với{' '}
              <span className="font-mono text-[#8C5E1A] dark:text-[#60A5FA]">
                {freeChatModel}
              </span>
              .
            </p>
            <p className="text-[11px] text-[#8E7D67] dark:text-[#8E8E8E]">
              {includeStoryContext
                ? 'Đang kèm 00a. (ăn Cache), tóm tắt chặng & chỉ mục nhân vật.'
                : 'Đang tắt kèm hồ sơ truyện để tiết kiệm tối đa token.'}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      {messages.map((msg) => {
        const isUser = msg.role === 'user';
        const thinkingOpen = Boolean(expandedThinking[msg.id]);
        return (
          <div
            key={msg.id}
            className={`nf-cv-bubble flex ${isUser ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[92%] sm:max-w-[85%] rounded-2xl px-4 py-3 text-[14px] leading-[1.7] space-y-2.5 ${
                isUser
                  ? 'sepia:bg-[#C89B54]/18 dark:bg-[#3B82F6]/22 border border-[#C89B54]/30 text-[#231B12] dark:text-[#F5F5F5]'
                  : 'sepia:bg-[#FAF5E8]/90 sepia:border sepia:border-[#E2D6BC]/80 dark:bg-[#131720] dark:border dark:border-[#2A2A2A] oled:bg-[#141414] oled:border oled:border-[#1A1E28] text-[#231B12] dark:text-[#F3F3F3]'
              }`}
            >
              {!isUser && (msg.model || msg.isStreaming) && (
                <div className="flex items-center justify-between gap-2 text-[10.5px] text-[#7D6C57] dark:text-[#858E9E]">
                  <span className="font-mono truncate">{msg.model || 'assistant'}</span>
                  {msg.isStreaming && (
                    <span className="inline-flex items-center gap-1 text-[#9A6B26] dark:text-[#60A5FA] shrink-0">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      Đang trả lời...
                    </span>
                  )}
                </div>
              )}

              {!isUser && msg.thinking && msg.thinking.trim().length > 0 && (
                <div className="rounded-xl border sepia:border-[#E5D9BF]/80 sepia:bg-[#F4ECD8]/60 dark:border-[#202634] dark:bg-[#0D1017]/80 oled:border-[#1A1E28] oled:bg-black/80 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => onToggleThinking(msg.id)}
                    className="w-full px-3 py-2 flex items-center justify-between gap-2 text-[11px] font-medium text-[#6F5F4B] dark:text-[#A1A1AA] cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      {thinkingOpen ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" />
                      )}
                      <span>Suy nghĩ của AI</span>
                    </span>
                    <span className="font-mono text-[10px] opacity-75">
                      {msg.thinking.length} ký tự
                    </span>
                  </button>
                  {thinkingOpen && (
                    <div className="px-3 pb-2.5 pt-1.5 text-[11.5px] leading-relaxed whitespace-pre-wrap break-words font-mono text-[#5D4E3B] dark:text-[#A1A1AA] border-t sepia:border-[#E5D9BF]/60 dark:border-[#1D2230]">
                      {msg.thinking}
                    </div>
                  )}
                </div>
              )}

              {msg.error ? (
                <div className="space-y-2">
                  <div className="text-xs text-red-600 dark:text-red-400 flex items-start gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span className="break-words min-w-0">{msg.error}</span>
                  </div>
                  {onRetryMessage && (
                    <button
                      type="button"
                      disabled={isStreaming}
                      onClick={() => void onRetryMessage(msg.id)}
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border text-xs font-semibold whitespace-nowrap nf-tap cursor-pointer disabled:opacity-45 transition-colors sepia:border-[#C89B54]/55 sepia:bg-[#C89B54]/12 sepia:text-[#8C5E1A] sepia:hover:bg-[#C89B54]/20 dark:border-[#3B82F6]/45 dark:bg-[#3B82F6]/12 dark:text-[#60A5FA] dark:hover:bg-[#3B82F6]/20 oled:border-[#3B82F6]/50 oled:bg-[#3B82F6]/15 oled:text-[#60A5FA]"
                    >
                      <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                      <span>Thử lại</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="whitespace-pre-wrap break-words text-[14px] leading-[1.7]">
                  {msg.text}
                  {msg.isStreaming && (
                    <span className="inline-block w-1.5 h-4 ml-0.5 align-middle sepia:bg-[#C89B54] dark:bg-[#3B82F6] animate-pulse rounded-[1px]" />
                  )}
                </div>
              )}

              {!isUser && !msg.isStreaming && !msg.error && msg.text.trim().length > 0 && (
                <>
                  <div className="flex flex-wrap items-center justify-end gap-1.5 pt-2 border-t sepia:border-[#E5D9BF]/70 dark:border-[#242A38] oled:border-[#222222]">
                    <button
                      type="button"
                      onClick={() => handleCopyFreeChatMessage(msg.id, msg.text)}
                      aria-label="Chép nội dung trả lời"
                      className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 rounded-lg text-[11.5px] font-medium whitespace-nowrap shrink-0 cursor-pointer nf-tap transition-colors sepia:text-[#6F5F4B] sepia:hover:bg-[#E7DAC0]/80 dark:text-[#A1A1AA] dark:hover:bg-[#1E2433] oled:text-[#A1A1AA] oled:hover:bg-[#1A1A1A]"
                    >
                      {copiedFreeChatMsgId === msg.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          <span className="text-emerald-700 dark:text-emerald-400">Đã chép</span>
                        </>
                      ) : (
                        <>
                          <ClipboardCopy className="w-3.5 h-3.5 shrink-0" />
                          <span>Chép</span>
                        </>
                      )}
                    </button>

                    {onPushToChapterPremise && (
                      <button
                        type="button"
                        onClick={() => handleOpenPremisePush(msg.id, msg.text)}
                        aria-label={`Đẩy vào Trọng tâm Chương ${chapterNum}`}
                        className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 rounded-lg text-[11.5px] font-medium whitespace-nowrap shrink-0 cursor-pointer nf-tap transition-colors sepia:text-[#8C5E1A] sepia:hover:bg-[#C89B54]/15 dark:text-[#60A5FA] dark:hover:bg-[#3B82F6]/15 oled:text-[#60A5FA] oled:hover:bg-[#3B82F6]/15"
                      >
                        {savedPremiseMsgId === msg.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            <span className="text-emerald-700 dark:text-emerald-400">Đã lưu</span>
                          </>
                        ) : (
                          <>
                            <BookmarkPlus className="w-3.5 h-3.5 shrink-0" />
                            <span>Trọng tâm</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  {premiseDraftState?.msgId === msg.id && onPushToChapterPremise && (
                    <div className="rounded-xl border p-3 space-y-2.5 sepia:bg-[#F4ECD8]/80 sepia:border-[#E2D6BC] dark:bg-[#0D1017] dark:border-[#242A38] oled:bg-black oled:border-[#262626] animate-nf-fade-in">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11.5px] font-semibold sepia:text-[#5D4E3B] dark:text-[#E5E7EB]">
                          Đẩy vào Trọng tâm Ch.{chapterNum}
                        </span>
                        <button
                          type="button"
                          onClick={() => setPremiseDraftState(null)}
                          aria-label="Đóng khung đẩy trọng tâm"
                          className="inline-flex items-center justify-center w-7 h-7 rounded-lg cursor-pointer nf-tap sepia:text-[#6F5F4B] sepia:hover:bg-[#E7DAC0]/80 dark:text-[#A1A1AA] dark:hover:bg-[#1E2433]"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <textarea
                        rows={3}
                        value={premiseDraftState.text}
                        onChange={(e) =>
                          setPremiseDraftState({ msgId: msg.id, text: e.target.value })
                        }
                        placeholder="Chỉnh nhanh ý tưởng trước khi lưu..."
                        className="w-full rounded-lg border px-2.5 py-2 text-[12.5px] leading-relaxed resize-y focus:outline-none sepia:bg-[#FAF5E8] sepia:border-[#D9CAAF] sepia:text-[#231B12] sepia:focus:border-[#C89B54] dark:bg-[#141414] dark:border-[#2E2E2E] dark:text-[#F3F3F3] dark:focus:border-[#3B82F6] oled:bg-[#0A0A0A] oled:border-[#2F2F2F] oled:text-white"
                      />
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <button
                          type="button"
                          disabled={savingPremise || !premiseDraftState.text.trim()}
                          onClick={() => void handleConfirmPremisePush(msg.id, 'replace')}
                          className="inline-flex items-center justify-center min-h-[40px] px-3.5 rounded-xl border text-xs font-semibold whitespace-nowrap nf-tap cursor-pointer disabled:opacity-50 sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8] sepia:text-[#5D4E3B] sepia:hover:border-[#C89B54] dark:border-[#303030] dark:bg-[#1A1A1A] dark:text-[#E5E7EB] oled:border-[#2F2F2F] oled:bg-[#141414]"
                        >
                          Thay thế
                        </button>
                        <button
                          type="button"
                          disabled={savingPremise || !premiseDraftState.text.trim()}
                          onClick={() => void handleConfirmPremisePush(msg.id, 'append')}
                          className="inline-flex items-center justify-center min-h-[40px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap nf-tap cursor-pointer disabled:opacity-50 sepia:bg-[#C89B54] sepia:text-[#0E1014] sepia:hover:bg-[#d5a962] dark:bg-[#2563EB] dark:text-white dark:hover:bg-[#1D4ED8]"
                        >
                          Nối thêm
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        );
      })}
    </>
  );
};
