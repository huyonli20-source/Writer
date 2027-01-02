import { useCallback, useEffect, useRef, useState } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import { computeBridgeExcerpt, countWords } from '../engines/tier1Linter';
import type { StorageAdapter } from '../storage/StorageAdapter';
import type { ChapterRecord, StudioSettings } from '../types/database';

export const DRAFT_RESCUE_STORAGE_KEY = 'novelforge_draft_rescue_v1';

export type ChapterSaveState = 'saved' | 'saving' | 'unsaved';

export interface DraftRescueEntry {
  content: string;
  savedAt: number;
}

export type DraftRescueMap = Record<string, DraftRescueEntry>;

export interface DraftRescuePayloadV2 {
  version: 2;
  drafts: DraftRescueMap;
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

function writeDraftRescueMapRaw(map: DraftRescueMap): void {
  const keys = Object.keys(map);
  if (keys.length === 0) {
    localStorage.removeItem(DRAFT_RESCUE_STORAGE_KEY);
    return;
  }
  const payload: DraftRescuePayloadV2 = {
    version: 2,
    drafts: map,
  };
  localStorage.setItem(DRAFT_RESCUE_STORAGE_KEY, JSON.stringify(payload));
}

/**
 * Reads the draft rescue map from localStorage.
 * Supports both legacy single-chapter format `{ chapterId, content, savedAt? }`
 * and v2 multi-chapter format `{ version: 2, drafts: Record<chapterId, { content, savedAt }> }`.
 */
export function readDraftRescueMap(): DraftRescueMap {
  try {
    const raw = localStorage.getItem(DRAFT_RESCUE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};

    const obj = parsed as Record<string, unknown>;

    // v2 multi-chapter format
    if (obj.version === 2 && obj.drafts && typeof obj.drafts === 'object' && !Array.isArray(obj.drafts)) {
      const out: DraftRescueMap = {};
      for (const [chapterId, entry] of Object.entries(obj.drafts as Record<string, unknown>)) {
        if (!chapterId || !entry || typeof entry !== 'object') continue;
        const e = entry as Record<string, unknown>;
        if (typeof e.content === 'string') {
          out[chapterId] = {
            content: e.content,
            savedAt: typeof e.savedAt === 'number' && Number.isFinite(e.savedAt) ? e.savedAt : Date.now(),
          };
        }
      }
      return out;
    }

    // Legacy single-chapter format
    if (typeof obj.chapterId === 'string' && obj.chapterId && typeof obj.content === 'string') {
      return {
        [obj.chapterId]: {
          content: obj.content,
          savedAt: typeof obj.savedAt === 'number' && Number.isFinite(obj.savedAt) ? obj.savedAt : Date.now(),
        },
      };
    }

    return {};
  } catch {
    return {};
  }
}

/**
 * Upserts a rescue snapshot for a single chapter without overwriting other chapters.
 * On QuotaExceededError, trims the oldest entries (excluding the active chapterId) and retries once.
 */
export function upsertDraftRescue(chapterId: string, content: string): void {
  if (!chapterId) return;
  try {
    const map = readDraftRescueMap();
    map[chapterId] = { content, savedAt: Date.now() };
    try {
      writeDraftRescueMapRaw(map);
    } catch (err) {
      if (!isQuotaExceededError(err)) return;
      const otherIds = Object.keys(map)
        .filter((id) => id !== chapterId)
        .sort((a, b) => map[a].savedAt - map[b].savedAt);

      while (otherIds.length > 0) {
        const oldestId = otherIds.shift();
        if (oldestId) delete map[oldestId];
        try {
          writeDraftRescueMapRaw(map);
          return;
        } catch (retryErr) {
          if (!isQuotaExceededError(retryErr)) return;
        }
      }
    }
  } catch {
    // Ignore storage access errors
  }
}

/**
 * Removes only the specified chapterId from the rescue map.
 * Removes the localStorage key entirely only when no rescue entries remain.
 */
export function removeDraftRescue(chapterId: string): void {
  if (!chapterId) return;
  try {
    const map = readDraftRescueMap();
    if (!(chapterId in map)) return;
    delete map[chapterId];
    writeDraftRescueMapRaw(map);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Applies any matching emergency draft rescue entries onto loaded chapters.
 * Leaves rescue entries for chapters belonging to other projects untouched.
 */
export function recoverChaptersFromRescue(
  loadedChapters: ChapterRecord[],
  adapter: StorageAdapter,
  queuePending: (ch: ChapterRecord) => void,
): ChapterRecord[] {
  const rescueMap = readDraftRescueMap();
  if (Object.keys(rescueMap).length === 0) return loadedChapters;

  return loadedChapters.map((target) => {
    const rescue = rescueMap[target.id];
    if (!rescue) return target;

    if (rescue.content !== target.human_final_draft) {
      const recovered: ChapterRecord = {
        ...target,
        human_final_draft: rescue.content,
        word_count: countWords(rescue.content),
        bridge_excerpt: computeBridgeExcerpt(rescue.content),
      };
      void adapter
        .saveChapter(recovered)
        .then(() => {
          removeDraftRescue(recovered.id);
        })
        .catch(() => {
          queuePending(recovered);
        });
      return recovered;
    }

    // Already matches persisted draft — safe to drop this chapter's rescue entry
    removeDraftRescue(target.id);
    return target;
  });
}

export interface UseChapterAutoSaveParams {
  adapterRef: MutableRefObject<StorageAdapter | null>;
  activeChapter: ChapterRecord | null;
  chapters: ChapterRecord[];
  storageMode: StudioSettings['storageMode'];
  setChapters: Dispatch<SetStateAction<ChapterRecord[]>>;
}

export interface UseChapterAutoSaveResult {
  saveState: ChapterSaveState;
  queuePendingChapterSave: (chapter: ChapterRecord) => void;
  flushPendingChapterSaves: () => Promise<void>;
  persistChapter: (updated: ChapterRecord) => Promise<void>;
  handleChangeContent: (nextContent: string, targetChapterId?: string) => void;
  recoverChapters: (loadedChapters: ChapterRecord[], activeAdapter: StorageAdapter) => ChapterRecord[];
}

export function useChapterAutoSave({
  adapterRef,
  activeChapter,
  chapters,
  storageMode,
  setChapters,
}: UseChapterAutoSaveParams): UseChapterAutoSaveResult {
  const [saveState, setSaveState] = useState<ChapterSaveState>('saved');
  const saveTimerRef = useRef<number | null>(null);
  const pendingChapterSavesRef = useRef<Map<string, ChapterRecord>>(new Map());
  const chaptersRef = useRef<ChapterRecord[]>(chapters);
  chaptersRef.current = chapters;

  const clearScheduledSave = useCallback(() => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
  }, []);

  const queuePendingChapterSave = useCallback((chapter: ChapterRecord) => {
    pendingChapterSavesRef.current.set(chapter.id, chapter);
  }, []);

  const flushPendingChapterSaves = useCallback(async () => {
    clearScheduledSave();
    const adapter = adapterRef.current;
    if (!adapter || pendingChapterSavesRef.current.size === 0) return;

    const entries = Array.from(pendingChapterSavesRef.current.values());
    setSaveState('saving');
    let failed = false;

    for (const ch of entries) {
      const chapterToSave: ChapterRecord =
        ch.bridge_excerpt || !ch.human_final_draft
          ? ch
          : {
              ...ch,
              bridge_excerpt: computeBridgeExcerpt(ch.human_final_draft),
            };
      try {
        await adapter.saveChapter(chapterToSave);
        pendingChapterSavesRef.current.delete(chapterToSave.id);
        removeDraftRescue(chapterToSave.id);
      } catch {
        pendingChapterSavesRef.current.set(chapterToSave.id, chapterToSave);
        failed = true;
      }
    }

    setSaveState(failed ? 'unsaved' : 'saved');
  }, [adapterRef, clearScheduledSave]);

  useEffect(() => {
    const flushRescueAndSaves = () => {
      if (pendingChapterSavesRef.current.size > 0) {
        for (const ch of pendingChapterSavesRef.current.values()) {
          upsertDraftRescue(ch.id, ch.human_final_draft);
        }
      }
      void flushPendingChapterSaves();
    };
    const onOnline = () => {
      void flushPendingChapterSaves();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        flushRescueAndSaves();
      }
    };
    const onFreeze = () => {
      flushRescueAndSaves();
    };
    const onPageHide = () => {
      flushRescueAndSaves();
    };
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisibility);
    document.addEventListener('freeze', onFreeze);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisibility);
      document.removeEventListener('freeze', onFreeze);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [flushPendingChapterSaves]);

  useEffect(() => {
    return () => {
      clearScheduledSave();
    };
  }, [clearScheduledSave]);

  const persistChapter = useCallback(
    async (updated: ChapterRecord) => {
      setChapters((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      const adapter = adapterRef.current;
      if (adapter) {
        try {
          await adapter.saveChapter(updated);
          pendingChapterSavesRef.current.delete(updated.id);
          removeDraftRescue(updated.id);
        } catch {
          pendingChapterSavesRef.current.set(updated.id, updated);
          setSaveState('unsaved');
        }
      }
    },
    [adapterRef, setChapters],
  );

  const handleChangeContent = useCallback(
    (nextContent: string, targetChapterId?: string) => {
      const targetId = targetChapterId ?? activeChapter?.id;
      if (!targetId) return;
      const targetChapter =
        chaptersRef.current.find((c) => c.id === targetId) ??
        (activeChapter?.id === targetId ? activeChapter : null);
      if (!targetChapter || targetChapter.body_deferred) return;
      const updatedBase: ChapterRecord = {
        ...targetChapter,
        human_final_draft: nextContent,
        word_count: countWords(nextContent),
      };
      setChapters((prev) => prev.map((c) => (c.id === updatedBase.id ? updatedBase : c)));
      pendingChapterSavesRef.current.set(updatedBase.id, updatedBase);
      setSaveState('unsaved');

      // Synchronous emergency mirror so instant page reload / crash / cloud lag never loses typing
      upsertDraftRescue(updatedBase.id, nextContent);

      clearScheduledSave();
      saveTimerRef.current = window.setTimeout(async () => {
        saveTimerRef.current = null;
        setSaveState('saving');
        const updatedWithBridge: ChapterRecord = {
          ...updatedBase,
          bridge_excerpt: computeBridgeExcerpt(nextContent),
        };
        try {
          if (
            typeof navigator !== 'undefined' &&
            navigator.onLine === false &&
            storageMode === 'cloud'
          ) {
            pendingChapterSavesRef.current.set(updatedWithBridge.id, updatedWithBridge);
            setSaveState('unsaved');
            return;
          }
          const adapter = adapterRef.current;
          if (adapter) {
            await adapter.saveChapter(updatedWithBridge);
            pendingChapterSavesRef.current.delete(updatedWithBridge.id);
          }
          removeDraftRescue(updatedWithBridge.id);
          setChapters((prev) =>
            prev.map((c) =>
              c.id === updatedWithBridge.id && c.human_final_draft === nextContent
                ? { ...c, bridge_excerpt: updatedWithBridge.bridge_excerpt }
                : c,
            ),
          );
          setSaveState('saved');
        } catch {
          pendingChapterSavesRef.current.set(updatedWithBridge.id, updatedWithBridge);
          setSaveState('unsaved');
        }
      }, 500);
    },
    [activeChapter, adapterRef, clearScheduledSave, setChapters, storageMode],
  );

  const recoverChapters = useCallback(
    (loadedChapters: ChapterRecord[], activeAdapter: StorageAdapter): ChapterRecord[] =>
      recoverChaptersFromRescue(loadedChapters, activeAdapter, queuePendingChapterSave),
    [queuePendingChapterSave],
  );

  return {
    saveState,
    queuePendingChapterSave,
    flushPendingChapterSaves,
    persistChapter,
    handleChangeContent,
    recoverChapters,
  };
}
