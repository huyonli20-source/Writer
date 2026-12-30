import { useCallback, useEffect, useRef, useState } from 'react';
import { invokeAIProxy } from '../engines/aiClient';
import type {
  AIProvider,
  ArcOutlineRecord,
  ChapterRecord,
  CodexEntry,
  ProjectRecord,
  RuleDocRecord,
  StudioSettings,
} from '../types/database';
import { createUuid } from '../utils/uuid';

export const FREE_CHAT_STORAGE_KEY = 'novelforge_free_chat_v1';
export const MAX_MESSAGES_PER_PROJECT = 40;

export interface FreeChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  thinking?: string;
  model?: string;
  error?: string;
  isStreaming?: boolean;
  createdAt: string;
}

interface StoredProjectFreeChat {
  includeStoryContext: boolean;
  messages: FreeChatMessage[];
  updatedAt: number;
}

interface StoredFreeChatPayloadV1 {
  version: 1;
  byProject: Record<string, StoredProjectFreeChat>;
}

function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = 'name' in err ? String((err as { name?: unknown }).name) : '';
  const code = 'code' in err ? Number((err as { code?: unknown }).code) : -1;
  return (
    name === 'QuotaExceededError' ||
    name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    code === 22 ||
    code === 1014
  );
}

export function sanitizeMessagesForStorage(messages: FreeChatMessage[]): FreeChatMessage[] {
  return messages
    .filter((m) => !(m.role === 'assistant' && m.isStreaming && !m.text.trim() && !m.error))
    .slice(-MAX_MESSAGES_PER_PROJECT)
    .map((m) => (m.isStreaming ? { ...m, isStreaming: false } : m));
}

export function readFreeChatStore(): StoredFreeChatPayloadV1 {
  try {
    const raw = localStorage.getItem(FREE_CHAT_STORAGE_KEY);
    if (!raw) return { version: 1, byProject: {} };
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return { version: 1, byProject: {} };
    const obj = parsed as Record<string, unknown>;
    if (obj.version === 1 && obj.byProject && typeof obj.byProject === 'object' && !Array.isArray(obj.byProject)) {
      const byProject: Record<string, StoredProjectFreeChat> = {};
      for (const [pid, entry] of Object.entries(obj.byProject as Record<string, unknown>)) {
        if (!pid || !entry || typeof entry !== 'object') continue;
        const e = entry as Record<string, unknown>;
        const rawMessages = Array.isArray(e.messages) ? (e.messages as FreeChatMessage[]) : [];
        byProject[pid] = {
          includeStoryContext: Boolean(e.includeStoryContext),
          messages: sanitizeMessagesForStorage(
            rawMessages.filter(
              (m) =>
                m &&
                typeof m === 'object' &&
                typeof m.id === 'string' &&
                (m.role === 'user' || m.role === 'assistant') &&
                typeof m.text === 'string',
            ),
          ),
          updatedAt: typeof e.updatedAt === 'number' && Number.isFinite(e.updatedAt) ? e.updatedAt : Date.now(),
        };
      }
      return { version: 1, byProject };
    }
    return { version: 1, byProject: {} };
  } catch {
    return { version: 1, byProject: {} };
  }
}

export function writeProjectFreeChat(
  projectId: string,
  includeStoryContext: boolean,
  messages: FreeChatMessage[],
): void {
  if (!projectId) return;
  try {
    const store = readFreeChatStore();
    const cleaned = sanitizeMessagesForStorage(messages);
    store.byProject[projectId] = {
      includeStoryContext,
      messages: cleaned,
      updatedAt: Date.now(),
    };

    try {
      localStorage.setItem(FREE_CHAT_STORAGE_KEY, JSON.stringify(store));
      return;
    } catch (err) {
      if (!isQuotaExceededError(err)) return;
    }

    // Quota recovery: prune oldest other projects first, then oldest messages in active project
    const otherProjectIds = Object.keys(store.byProject)
      .filter((id) => id !== projectId)
      .sort((a, b) => store.byProject[a].updatedAt - store.byProject[b].updatedAt);

    while (otherProjectIds.length > 0) {
      const oldestId = otherProjectIds.shift();
      if (oldestId) delete store.byProject[oldestId];
      try {
        localStorage.setItem(FREE_CHAT_STORAGE_KEY, JSON.stringify(store));
        return;
      } catch (err) {
        if (!isQuotaExceededError(err)) return;
      }
    }

    const currentEntry = store.byProject[projectId];
    if (currentEntry && currentEntry.messages.length > 10) {
      currentEntry.messages = currentEntry.messages.slice(-10);
      try {
        localStorage.setItem(FREE_CHAT_STORAGE_KEY, JSON.stringify(store));
      } catch {
        // Ignore unrecoverable quota errors
      }
    }
  } catch {
    // Ignore storage access errors
  }
}

export function loadProjectFreeChat(projectId: string): StoredProjectFreeChat {
  const store = readFreeChatStore();
  return (
    store.byProject[projectId] ?? {
      includeStoryContext: false,
      messages: [],
      updatedAt: Date.now(),
    }
  );
}

export interface UseFreeChatParams {
  project: ProjectRecord;
  chapter: ChapterRecord;
  activeArc: ArcOutlineRecord | null;
  ruleDocs: RuleDocRecord[];
  codexEntries: CodexEntry[];
  settings: StudioSettings;
  onStreamTick?: () => void;
}

export function useFreeChat({
  project,
  chapter,
  activeArc,
  ruleDocs,
  codexEntries,
  settings,
  onStreamTick,
}: UseFreeChatParams) {
  const initialRef = useRef<StoredProjectFreeChat | null>(null);
  if (initialRef.current === null) {
    initialRef.current = loadProjectFreeChat(project.id);
  }

  const [freeChatMessages, setFreeChatMessages] = useState<FreeChatMessage[]>(
    () => initialRef.current?.messages ?? [],
  );
  const [includeStoryContext, setIncludeStoryContext] = useState<boolean>(
    () => initialRef.current?.includeStoryContext ?? false,
  );
  const [freeChatInput, setFreeChatInput] = useState('');
  const [isFreeChatStreaming, setIsFreeChatStreaming] = useState(false);
  const [expandedFreeThinking, setExpandedFreeThinking] = useState<Record<string, boolean>>({});
  const freeChatAbortRef = useRef<AbortController | null>(null);
  const activeProjectIdRef = useRef<string>(project.id);
  const hydratedProjectIdRef = useRef<string>(project.id);
  const onStreamTickRef = useRef(onStreamTick);
  onStreamTickRef.current = onStreamTick;

  // Switch project: abort active SSE stream and hydrate the target project's chat history
  useEffect(() => {
    if (activeProjectIdRef.current === project.id) return;
    freeChatAbortRef.current?.abort();
    freeChatAbortRef.current = null;
    setIsFreeChatStreaming(false);
    activeProjectIdRef.current = project.id;
    hydratedProjectIdRef.current = project.id;
    const loaded = loadProjectFreeChat(project.id);
    setFreeChatMessages(loaded.messages);
    setIncludeStoryContext(loaded.includeStoryContext);
    setFreeChatInput('');
    setExpandedFreeThinking({});
  }, [project.id]);

  // Persist history & context toggle whenever settled state changes for the active project
  useEffect(() => {
    if (hydratedProjectIdRef.current !== project.id) return;
    writeProjectFreeChat(project.id, includeStoryContext, freeChatMessages);
  }, [project.id, includeStoryContext, freeChatMessages]);

  // Abort any in-flight SSE stream on unmount to prevent leaking requests
  useEffect(() => {
    return () => {
      freeChatAbortRef.current?.abort();
      freeChatAbortRef.current = null;
    };
  }, []);

  const freeChatProvider: AIProvider = settings.aiProvider;
  const freeChatModel =
    freeChatProvider === 'deepseek'
      ? settings.deepseekModel === 'deepseek-v4-pro'
        ? 'deepseek-v4-pro'
        : 'deepseek-flash'
      : settings.geminiModel || 'gemini-helium';

  const handleStopFreeChat = useCallback(() => {
    freeChatAbortRef.current?.abort();
    freeChatAbortRef.current = null;
    setIsFreeChatStreaming(false);
    setFreeChatMessages((prev) =>
      prev.map((m) => (m.isStreaming ? { ...m, isStreaming: false } : m)),
    );
  }, []);

  const handleClearFreeChat = useCallback(() => {
    if (isFreeChatStreaming) {
      handleStopFreeChat();
    }
    setFreeChatMessages([]);
    setExpandedFreeThinking({});
  }, [isFreeChatStreaming, handleStopFreeChat]);

  const handleSendFreeChat = useCallback(async () => {
    if (isFreeChatStreaming) {
      handleStopFreeChat();
      return;
    }
    const prompt = freeChatInput.trim();
    if (!prompt) return;

    const userMsgId = `fc_u_${createUuid().slice(0, 8)}`;
    const assistantMsgId = `fc_a_${createUuid().slice(0, 8)}`;
    const nowIso = new Date().toISOString();

    const priorHistory = freeChatMessages.slice(-10);
    const userMsg: FreeChatMessage = {
      id: userMsgId,
      role: 'user',
      text: prompt,
      createdAt: nowIso,
    };
    const placeholderAssistant: FreeChatMessage = {
      id: assistantMsgId,
      role: 'assistant',
      text: '',
      thinking: '',
      model: freeChatModel,
      isStreaming: true,
      createdAt: nowIso,
    };

    setFreeChatInput('');
    setFreeChatMessages((prev) => [...prev, userMsg, placeholderAssistant]);
    setIsFreeChatStreaming(true);

    const controller = new AbortController();
    freeChatAbortRef.current = controller;

    window.setTimeout(() => {
      onStreamTickRef.current?.();
    }, 30);

    try {
      const doc00a = ruleDocs.find((d) => d.doc_key === '00a');
      const layer1FrozenPrefix =
        includeStoryContext && doc00a
          ? `[00A · ${doc00a.title}]\n${doc00a.content_md}`
          : '';

      let layer2RoleTone =
        'Bạn là trợ lý sáng tác tiểu thuyết thông minh, súc tích, trả lời bằng tiếng Việt tự nhiên. Không tự ý viết lại bản thảo chương trừ khi tác giả yêu cầu rõ.';

      if (includeStoryContext) {
        const arcSummary = activeArc
          ? `${activeArc.arc_code ? `${activeArc.arc_code} ` : ''}${activeArc.title}` +
            (activeArc.parsed_sections.map_summary
              ? `\nTóm tắt: ${activeArc.parsed_sections.map_summary.slice(0, 260)}`
              : '')
          : 'Chưa chọn chặng.';
        const activeChars = codexEntries
          .filter((e) => e.category === 'character' && e.status === 'active')
          .slice(0, 30)
          .map(
            (e) =>
              `- ${e.code} (${e.name}): ${(e.one_line_index || e.public_layer || '').slice(0, 90)}`,
          )
          .join('\n');
        layer2RoleTone += `\n\n[NGỮ CẢNH NGẮN · CHẶNG ĐANG CHẠY]\n${arcSummary}\nChương đang mở: Ch.${chapter.chapter_num} · ${chapter.title}`;
        if (activeChars) {
          layer2RoleTone += `\n\n[CHỈ MỤC 1 DÒNG NHÂN VẬT]\n${activeChars}`;
        }
      }

      const historyBlock =
        priorHistory.length > 0
          ? `[LỊCH SỬ HỘI THOẠI GẦN NHẤT (${priorHistory.length} tin)]\n` +
            priorHistory
              .map((m) => `${m.role === 'user' ? 'Tác giả' : 'Trợ lý'}: ${m.text}`)
              .join('\n\n') +
            '\n\n'
          : '';

      const layer3DynamicPayload = `${historyBlock}[CÂU HỎI MỚI CỦA TÁC GIẢ]\n${prompt}`;

      const res = await invokeAIProxy({
        provider: freeChatProvider,
        model: freeChatModel,
        thinkingLevel: settings.thinkingLevel ?? 'low',
        executionMode: settings.executionMode,
        layer1FrozenPrefix,
        layer2RoleTone,
        layer3DynamicPayload,
        prefixCacheKey:
          includeStoryContext && doc00a
            ? `freechat_00a_${project.id}_${doc00a.updated_at}`
            : undefined,
        explicitCacheEnabled: false,
        stepKey: 'free_chat',
        signal: controller.signal,
        onChunk: (chunk) => {
          setFreeChatMessages((prev) =>
            prev.map((m) => {
              if (m.id !== assistantMsgId) return m;
              if (chunk.type === 'thinking') {
                return { ...m, thinking: (m.thinking || '') + chunk.delta };
              }
              return { ...m, text: m.text + chunk.delta };
            }),
          );
          onStreamTickRef.current?.();
        },
      });

      setFreeChatMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsgId
            ? {
                ...m,
                text: res.text || m.text,
                thinking: m.thinking || res.thinking || undefined,
                isStreaming: false,
              }
            : m,
        ),
      );
    } catch (err) {
      const aborted = controller.signal.aborted;
      const errMsg = aborted
        ? undefined
        : err instanceof Error
          ? err.message
          : 'Không thể nhận phản hồi từ AI.';
      setFreeChatMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsgId
            ? {
                ...m,
                isStreaming: false,
                error: errMsg,
                text: m.text || (aborted ? 'Đã dừng phản hồi.' : ''),
              }
            : m,
        ),
      );
    } finally {
      setIsFreeChatStreaming(false);
      freeChatAbortRef.current = null;
    }
  }, [
    isFreeChatStreaming,
    handleStopFreeChat,
    freeChatInput,
    freeChatMessages,
    freeChatModel,
    freeChatProvider,
    ruleDocs,
    includeStoryContext,
    activeArc,
    codexEntries,
    chapter.chapter_num,
    chapter.title,
    settings.thinkingLevel,
    settings.executionMode,
    project.id,
  ]);

  return {
    freeChatMessages,
    includeStoryContext,
    setIncludeStoryContext,
    freeChatInput,
    setFreeChatInput,
    isFreeChatStreaming,
    expandedFreeThinking,
    setExpandedFreeThinking,
    freeChatProvider,
    freeChatModel,
    handleStopFreeChat,
    handleClearFreeChat,
    handleSendFreeChat,
  };
}
