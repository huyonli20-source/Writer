import React, { useEffect, useState } from 'react';
import {
  ArrowUp,
  Check,
  ClipboardCopy,
  ClipboardPaste,
  Download,
  Eye,
  Pin,
  Plus,
  RotateCcw,
  Square,
  X,
} from 'lucide-react';
import { PIPELINE_STEPS_META } from '../../../storage/pipelineMeta';
import type { PipelineRunMode, PipelineStepKey } from '../../../types/pipeline';

export interface AgentComposerProps {
  studioMode: 'pipeline' | 'free_chat';
  chapterId: string;
  isRunning: boolean;
  selectedStep: PipelineStepKey;
  selectedMeta: (typeof PIPELINE_STEPS_META)[number] | undefined;
  activeMode: PipelineRunMode;
  sceneCount: number;
  selectedSceneNo: number;
  sceneDrafts?: Record<number, string>;
  loadedCardCount: number;
  copiedPrompt: boolean;
  freeChatModel: string;
  includeStoryContext: boolean;
  freeChatInput: string;
  isFreeChatStreaming: boolean;
  onFreeChatInputChange: (next: string) => void;
  onSendFreeChat: () => Promise<void>;
  onSelectSceneNo: (sceneNo: number) => void;
  onRunOrResume: () => Promise<void>;
  onRunSingleStep: (stepKey: PipelineStepKey, sceneNo?: number, userNote?: string) => Promise<void>;
  onPauseRun: () => void;
  onResetRun: () => Promise<void>;
  onOpenPromptModal: (openEntities: boolean) => void;
  onCopyPrompt: () => Promise<void>;
  onDownloadPrompt: () => void;
  onPasteExternalOutput: (stepKey: PipelineStepKey, pastedText: string) => Promise<void>;
  onLockAutoScroll: () => void;
  userNote?: string;
  onUserNoteChange?: (next: string) => void;
  hasBottomNav?: boolean;
}

export const AgentComposer: React.FC<AgentComposerProps> = ({
  studioMode,
  chapterId,
  isRunning,
  selectedStep,
  selectedMeta,
  activeMode,
  sceneCount,
  selectedSceneNo,
  sceneDrafts,
  loadedCardCount,
  copiedPrompt,
  freeChatModel,
  includeStoryContext,
  freeChatInput,
  isFreeChatStreaming,
  onFreeChatInputChange,
  onSendFreeChat,
  onSelectSceneNo,
  onRunOrResume,
  onRunSingleStep,
  onPauseRun,
  onResetRun,
  onOpenPromptModal,
  onCopyPrompt,
  onDownloadPrompt,
  onPasteExternalOutput,
  onLockAutoScroll,
  userNote: controlledUserNote,
  onUserNoteChange,
  hasBottomNav = false,
}) => {
  const [internalUserNote, setInternalUserNote] = useState('');
  const userNote = controlledUserNote ?? internalUserNote;
  const setUserNote = onUserNoteChange ?? setInternalUserNote;
  const [showPlusMenu, setShowPlusMenu] = useState(false);
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteDraft, setPasteDraft] = useState('');

  // Close menus/paste box whenever switching mode or chapter
  useEffect(() => {
    setShowPlusMenu(false);
    setShowPasteBox(false);
  }, [studioMode, chapterId]);

  const handleApplyExternalPaste = async () => {
    if (!pasteDraft.trim()) return;
    await onPasteExternalOutput(selectedStep, pasteDraft);
    setPasteDraft('');
    setShowPasteBox(false);
    setShowPlusMenu(false);
  };

  const handleSendOrRun = async () => {
    if (isRunning) {
      onPauseRun();
      return;
    }
    const note = userNote.trim() || undefined;
    setUserNote('');
    onLockAutoScroll();
    if (note) {
      await onRunSingleStep(
        selectedStep,
        selectedStep === 'step3_draft' && activeMode === 'scene_by_scene'
          ? selectedSceneNo
          : undefined,
        note,
      );
    } else {
      await onRunOrResume();
    }
  };

  return (
    <>
      {/* Dán kết quả chạy ngoài (inline panel above composer when opened) */}
      {showPasteBox && (
        <div className="shrink-0 border-t sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8]/98 dark:border-[#252B39] dark:bg-[#1A1A1A]/98 oled:border-[#2A2A2A] oled:bg-[#121212]/98 px-3 sm:px-4 py-3 z-20 animate-nf-fade-in">
          <div className="max-w-3xl mx-auto space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[#231B12] dark:text-[#F5F5F5]">
                Dán kết quả chạy ngoài cho {selectedMeta?.shortLabel ?? selectedStep} (0đ)
              </span>
              <button
                type="button"
                onClick={() => setShowPasteBox(false)}
                className="min-h-[34px] min-w-[34px] -mr-1 flex items-center justify-center rounded-xl text-[#6F5F4B] dark:text-[#A1A1AA] hover:text-[#231B12] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                aria-label="Đóng khung dán"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <textarea
              rows={4}
              value={pasteDraft}
              onChange={(e) => setPasteDraft(e.target.value)}
              placeholder="Dán kết quả dàn ý / thẻ soi lỗi / văn xuôi / biến động khóa sổ..."
              className="w-full rounded-2xl border sepia:border-[#D5C6A5] sepia:bg-[#F4ECD8] dark:border-[#303030] dark:bg-[#171717] oled:bg-black p-3 text-xs font-mono text-[#231B12] dark:text-[#F5F5F5] focus:outline-none sepia:focus:border-[#C89B54] dark:focus:border-[#3B82F6]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPasteBox(false)}
                className="min-h-[36px] px-3.5 rounded-xl text-[#6F5F4B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={!pasteDraft.trim()}
                onClick={() => void handleApplyExternalPaste()}
                className="min-h-[36px] px-4 rounded-xl sepia:bg-[#C89B54] sepia:text-[#0E1014] dark:bg-[#2563EB] dark:text-white font-semibold sepia:hover:bg-[#d5a962] dark:hover:bg-[#1D4ED8] disabled:opacity-40 nf-tap cursor-pointer"
              >
                Lưu kết quả
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Thanh nhập dưới đáy: sát đáy màn hình kiểu ChatGPT Mobile */}
      <div
        className={`shrink-0 border-t sepia:border-[#E2D6BC]/80 sepia:bg-[#F4ECD8]/98 dark:border-[#242424] dark:bg-[#141414]/98 oled:border-[#212121] oled:bg-black/98 px-3 sm:px-4 pt-2 ${
          hasBottomNav
            ? 'pb-2 lg:pb-[calc(env(safe-area-inset-bottom)+0.75rem)]'
            : 'pb-[calc(env(safe-area-inset-bottom)+0.75rem)]'
        } z-20`}
      >
        {studioMode === 'free_chat' ? (
          <div className="max-w-3xl mx-auto">
            <div className="relative flex items-center gap-2 rounded-3xl border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8] dark:border-[#303030] dark:bg-[#212121] oled:border-[#2F2F2F] oled:bg-[#212121] p-1.5 pl-2 shadow-sm">
              <input
                type="text"
                value={freeChatInput}
                onChange={(e) => onFreeChatInputChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void onSendFreeChat();
                  }
                }}
                placeholder={`Nhắn với ${freeChatModel}${includeStoryContext ? ' (kèm 00a.)' : ''}...`}
                className="flex-1 min-w-0 h-10 bg-transparent px-2.5 text-sm text-[#231B12] dark:text-[#F5F5F5] placeholder:text-[#8E7D67] dark:placeholder:text-[#8E8E8E] focus:outline-none"
              />
              <button
                type="button"
                disabled={!isFreeChatStreaming && !freeChatInput.trim()}
                onClick={() => void onSendFreeChat()}
                className={`h-10 w-10 rounded-full inline-flex items-center justify-center shrink-0 nf-tap cursor-pointer disabled:opacity-40 ${
                  isFreeChatStreaming
                    ? 'bg-amber-600 text-white'
                    : 'sepia:bg-[#C89B54] sepia:text-[#0E1014] dark:bg-[#2563EB] dark:text-white sepia:hover:bg-[#d5a962] dark:hover:bg-[#1D4ED8]'
                }`}
                aria-label={isFreeChatStreaming ? 'Dừng trả lời' : 'Gửi tin nhắn'}
                title={isFreeChatStreaming ? 'Dừng trả lời' : 'Gửi tin nhắn'}
              >
                {isFreeChatStreaming ? (
                  <Square className="w-3.5 h-3.5 fill-current" />
                ) : (
                  <ArrowUp className="w-[18px] h-[18px]" />
                )}
              </button>
            </div>
          </div>
        ) : (
          <div className="max-w-3xl mx-auto space-y-2">
            {/* Scene selector pill row when drafting scene-by-scene */}
            {selectedStep === 'step3_draft' && activeMode === 'scene_by_scene' && sceneCount > 1 && (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {Array.from({ length: sceneCount }, (_, idx) => idx + 1).map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => onSelectSceneNo(num)}
                    className={`h-7 px-2.5 rounded-full border text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer nf-tap ${
                      selectedSceneNo === num
                        ? 'sepia:border-[#C89B54]/60 dark:border-[#3B82F6]/60 sepia:bg-[#C89B54]/16 dark:bg-[#3B82F6]/20 text-[#8C5E1A] dark:text-[#60A5FA]'
                        : 'sepia:border-[#D5C6A5] dark:border-[#303030] text-[#6F5F4B] dark:text-[#A1A1AA]'
                    }`}
                  >
                    Cảnh {num} {sceneDrafts?.[num] ? '✓' : ''}
                  </button>
                ))}
              </div>
            )}

            <div className="relative flex items-center gap-1.5 rounded-3xl border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8] dark:border-[#303030] dark:bg-[#212121] oled:border-[#2F2F2F] oled:bg-[#212121] p-1.5 shadow-sm">
              {/* Nút + mở menu */}
              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setShowPlusMenu((v) => !v)}
                  className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors nf-tap cursor-pointer ${
                    showPlusMenu
                      ? 'sepia:bg-[#C89B54]/18 dark:bg-[#3B82F6]/22 text-[#8C5E1A] dark:text-[#60A5FA]'
                      : 'text-[#5D4E3B] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                  aria-label="Mở công cụ thêm"
                  aria-expanded={showPlusMenu}
                >
                  <Plus className={`w-5 h-5 transition-transform ${showPlusMenu ? 'rotate-45' : ''}`} />
                </button>

                {showPlusMenu && (
                  <>
                    <div
                      className="fixed inset-0 z-40 bg-black/40"
                      onClick={() => setShowPlusMenu(false)}
                    />
                    <div className="absolute bottom-13 left-0 z-50 w-60 rounded-2xl border sepia:border-[#D5C6A5] sepia:bg-[#FAF5E8]/98 dark:border-[#2A3140] dark:bg-[#212121]/98 oled:border-[#2E2E2E] oled:bg-[#141414]/98 shadow-2xl p-1.5 space-y-0.5 text-xs animate-nf-fade-in">
                      <button
                        type="button"
                        onClick={() => {
                          onOpenPromptModal(false);
                          setShowPlusMenu(false);
                        }}
                        className="w-full px-3 py-2.5 rounded-xl flex items-center gap-2.5 text-left text-[#2A2117] dark:text-[#F3F3F3] hover:bg-black/5 dark:hover:bg-[#1D2230] cursor-pointer"
                      >
                        <Eye className="w-4 h-4 sepia:text-[#8C5E1A] dark:text-[#60A5FA]" />
                        <span>Xem lệnh AI</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onOpenPromptModal(true);
                          setShowPlusMenu(false);
                        }}
                        className="w-full px-3 py-2.5 rounded-xl flex items-center gap-2.5 text-left text-[#2A2117] dark:text-[#F3F3F3] hover:bg-black/5 dark:hover:bg-[#1D2230] cursor-pointer"
                      >
                        <Pin className="w-4 h-4 sepia:text-[#8C5E1A] dark:text-[#60A5FA] shrink-0" />
                        <span className="truncate">
                          Chọn thẻ nạp cho AI ({loadedCardCount} thẻ)
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void onCopyPrompt();
                          setShowPlusMenu(false);
                        }}
                        className="w-full px-3 py-2.5 rounded-xl flex items-center gap-2.5 text-left text-[#2A2117] dark:text-[#F3F3F3] hover:bg-black/5 dark:hover:bg-[#1D2230] cursor-pointer"
                      >
                        {copiedPrompt ? (
                          <Check className="w-4 h-4 text-emerald-500" />
                        ) : (
                          <ClipboardCopy className="w-4 h-4 sepia:text-[#8C5E1A] dark:text-[#60A5FA]" />
                        )}
                        <span>{copiedPrompt ? 'Đã chép lệnh' : 'Chép lệnh'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDownloadPrompt();
                          setShowPlusMenu(false);
                        }}
                        className="w-full px-3 py-2.5 rounded-xl flex items-center gap-2.5 text-left text-[#2A2117] dark:text-[#F3F3F3] hover:bg-black/5 dark:hover:bg-[#1D2230] cursor-pointer"
                      >
                        <Download className="w-4 h-4 sepia:text-[#8C5E1A] dark:text-[#60A5FA]" />
                        <span>Tải lệnh (.txt)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowPasteBox(true);
                          setShowPlusMenu(false);
                        }}
                        className="w-full px-3 py-2.5 rounded-xl flex items-center gap-2.5 text-left text-[#2A2117] dark:text-[#F3F3F3] hover:bg-black/5 dark:hover:bg-[#1D2230] cursor-pointer"
                      >
                        <ClipboardPaste className="w-4 h-4 sepia:text-[#8C5E1A] dark:text-[#60A5FA]" />
                        <span>Dán kết quả chạy ngoài</span>
                      </button>
                      <div className="my-1 border-t sepia:border-[#E5D9BF] dark:border-[#242B3A]" />
                      <button
                        type="button"
                        onClick={() => {
                          setShowPlusMenu(false);
                          void onResetRun();
                        }}
                        className="w-full px-3 py-2.5 rounded-xl flex items-center gap-2.5 text-left text-red-600 dark:text-red-400 hover:bg-red-500/10 cursor-pointer"
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>Reset phiên chạy</span>
                      </button>
                    </div>
                  </>
                )}
              </div>

              {/* Ô nhập ghi chú bổ sung nhanh */}
              <input
                type="text"
                value={userNote}
                onChange={(e) => setUserNote(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSendOrRun();
                  }
                }}
                placeholder={`Ghi chú nhanh cho B${selectedMeta?.index ?? ''} (${selectedMeta?.shortLabel ?? 'bước sắp chạy'})...`}
                className="flex-1 min-w-0 h-10 bg-transparent px-1 text-sm text-[#231B12] dark:text-[#F5F5F5] placeholder:text-[#8E7D67] dark:placeholder:text-[#8E8E8E] focus:outline-none"
              />

              {/* Nút Chạy / Dừng tròn */}
              <button
                type="button"
                onClick={() => void handleSendOrRun()}
                className={`h-10 w-10 rounded-full inline-flex items-center justify-center shrink-0 nf-tap cursor-pointer ${
                  isRunning
                    ? 'bg-amber-600 text-white'
                    : 'sepia:bg-[#C89B54] sepia:text-[#0E1014] dark:bg-[#2563EB] dark:text-white sepia:hover:bg-[#d5a962] dark:hover:bg-[#1D4ED8]'
                }`}
                aria-label={isRunning ? 'Dừng AI' : 'Chạy bước AI'}
                title={isRunning ? 'Dừng AI' : 'Chạy bước AI'}
              >
                {isRunning ? (
                  <Square className="w-3.5 h-3.5 fill-current" />
                ) : (
                  <ArrowUp className="w-[18px] h-[18px]" />
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
};
