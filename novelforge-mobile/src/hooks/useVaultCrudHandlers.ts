import { useCallback } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { AppViewId } from '../components/navigation/AppSidebar';
import { toDeferredBackupSnapshot, type StorageAdapter } from '../storage/StorageAdapter';
import type {
  ArcEra,
  ArcMapMode,
  ArcOutlineRecord,
  BackupSnapshotRecord,
  ChapterRecord,
  CodexEntry,
  KnowledgeMatrixEntry,
  ProjectRecord,
  RpgStateRecord,
  RuleDocRecord,
} from '../types/database';
import { createUuid } from '../utils/uuid';
import { removeDraftRescue } from './useChapterAutoSave';

export interface UseVaultCrudHandlersParams {
  adapterRef: MutableRefObject<StorageAdapter | null>;
  project: ProjectRecord | null;
  activeChapter: ChapterRecord | null;
  activeChapterId: string;
  chapters: ChapterRecord[];
  arcs: ArcOutlineRecord[];
  activeArc: ArcOutlineRecord | null;
  codexEntries: CodexEntry[];
  knowledgeMatrix: KnowledgeMatrixEntry[];
  rpgStates: RpgStateRecord[];
  ruleDocs: RuleDocRecord[];
  backupSnapshots: BackupSnapshotRecord[];
  setChapters: Dispatch<SetStateAction<ChapterRecord[]>>;
  setActiveChapterId: Dispatch<SetStateAction<string>>;
  setActiveSheet: Dispatch<SetStateAction<AppViewId>>;
  setArcs: Dispatch<SetStateAction<ArcOutlineRecord[]>>;
  setCodexEntries: Dispatch<SetStateAction<CodexEntry[]>>;
  setKnowledgeMatrix: Dispatch<SetStateAction<KnowledgeMatrixEntry[]>>;
  setRpgStates: Dispatch<SetStateAction<RpgStateRecord[]>>;
  setRuleDocs: Dispatch<SetStateAction<RuleDocRecord[]>>;
  setBackupSnapshots: Dispatch<SetStateAction<BackupSnapshotRecord[]>>;
  showToast: (msg: string) => void;
}

export function useVaultCrudHandlers({
  adapterRef,
  project,
  activeChapter,
  activeChapterId,
  chapters,
  arcs,
  activeArc,
  codexEntries,
  knowledgeMatrix,
  rpgStates,
  ruleDocs,
  backupSnapshots,
  setChapters,
  setActiveChapterId,
  setActiveSheet,
  setArcs,
  setCodexEntries,
  setKnowledgeMatrix,
  setRpgStates,
  setRuleDocs,
  setBackupSnapshots,
  showToast,
}: UseVaultCrudHandlersParams) {
  // ArcSheet / Chapter handlers
  const handleCreateChapter = useCallback(
    async (arcCode: string, customTitle?: string) => {
      if (!project || !adapterRef.current) return;
      const maxNum = chapters.reduce((acc, c) => Math.max(acc, c.chapter_num), 0);
      const nextNum = maxNum + 1;
      const cleanedTitle = (customTitle ?? '').trim().replace(/^chương\s*\d+\s*[:.\-—]?\s*/i, '').trim();
      const created: ChapterRecord = {
        id: createUuid(),
        project_id: project.id,
        arc_code: arcCode,
        chapter_num: nextNum,
        title: cleanedTitle || 'Chưa đặt tên',
        status: 'outlining',
        outline_json: {
          pov_code: '',
          tone: 'tone_1',
          premise: 'Khởi tạo nhịp mới từ đề cương.',
          cliffhanger_goal: 'Mở móc xích sang chương kế tiếp.',
          scene_cards: [],
        },
        scenes_json: [],
        ai_clean_draft: '',
        human_final_draft: '',
        summary_short: '',
        no_repeat_checklist: '',
        bridge_excerpt: '',
        delta_log: [],
        word_count: 0,
        locked_at: null,
      };
      await adapterRef.current.saveChapter(created);
      setChapters((prev) => [...prev, created]);
      setActiveChapterId(created.id);
      setActiveSheet('write');
      showToast(`Đã tạo Chương ${nextNum}.`);
    },
    [adapterRef, project, chapters, setChapters, setActiveChapterId, setActiveSheet, showToast],
  );

  const handleRenameChapter = useCallback(
    async (chapterId: string, newTitle: string) => {
      const target = chapters.find((c) => c.id === chapterId);
      if (!target || !adapterRef.current) return;
      const cleaned = newTitle.trim().replace(/^chương\s*\d+\s*[:.\-—]?\s*/i, '').trim() || 'Chưa đặt tên';
      if (cleaned === target.title) return;
      const base =
        target.body_deferred && adapterRef.current.getChapterById
          ? ((await adapterRef.current.getChapterById(chapterId)) ?? target)
          : target;
      const updated: ChapterRecord = { ...base, title: cleaned };
      await adapterRef.current.saveChapter(updated);
      setChapters((prev) =>
        prev.map((c) => (c.id === chapterId ? (target.body_deferred ? { ...c, title: cleaned } : updated) : c)),
      );
      showToast(`Đã đổi tên Chương ${target.chapter_num}: ${cleaned}`);
    },
    [adapterRef, chapters, setChapters, showToast],
  );

  const handleDeleteChapter = useCallback(
    async (chapterId: string) => {
      if (chapters.length <= 1) {
        showToast('Không thể xóa chương duy nhất còn lại.');
        return;
      }
      const target = chapters.find((c) => c.id === chapterId);
      if (!target || !adapterRef.current) return;
      await adapterRef.current.deleteChapter(chapterId);
      removeDraftRescue(chapterId);
      const remaining = chapters.filter((c) => c.id !== chapterId);
      setChapters(remaining);
      if (activeChapterId === chapterId) {
        const idx = chapters.findIndex((c) => c.id === chapterId);
        const fallback = remaining[Math.max(0, Math.min(idx, remaining.length - 1))];
        if (fallback) setActiveChapterId(fallback.id);
      }
      showToast(`Đã xóa Chương ${target.chapter_num}.`);
    },
    [adapterRef, chapters, activeChapterId, setChapters, setActiveChapterId, showToast],
  );

  const handleAssignChapterArc = useCallback(
    async (chapterId: string, arcCode: string) => {
      const target = chapters.find((c) => c.id === chapterId);
      if (!target || !adapterRef.current) return;
      const base =
        target.body_deferred && adapterRef.current.getChapterById
          ? ((await adapterRef.current.getChapterById(chapterId)) ?? target)
          : target;
      const updated: ChapterRecord = { ...base, arc_code: arcCode };
      await adapterRef.current.saveChapter(updated);
      setChapters((prev) =>
        prev.map((c) => (c.id === chapterId ? (target.body_deferred ? { ...c, arc_code: arcCode } : updated) : c)),
      );
      showToast(`Đã gắn Chương ${target.chapter_num} vào chặng ${arcCode}.`);
    },
    [adapterRef, chapters, setChapters, showToast],
  );

  const handleUploadArcMarkdown = useCallback(
    async (updatedArc: ArcOutlineRecord, _parsedWarnings: string[]) => {
      if (!project || !adapterRef.current) return;
      const prevArc = arcs.find((a) => a.id === updatedArc.id) ?? activeArc;
      const { createAtomicBackupSnapshot } = await import('../engines/backupVault');
      const snap = await createAtomicBackupSnapshot(adapterRef.current, {
        projectId: project.id,
        triggerReason: `pre_upload_${updatedArc.arc_code}`,
        chapterNum: activeChapter?.chapter_num ?? null,
        codexEntries,
        knowledgeMatrix,
        rpgStates,
        activeArcOutline: prevArc,
        chapter: activeChapter,
      });
      setBackupSnapshots((prev) => [toDeferredBackupSnapshot(snap), ...prev].slice(0, 20));
      await adapterRef.current.saveArcOutline(updatedArc);
      setArcs((prev) => prev.map((a) => (a.id === updatedArc.id ? updatedArc : a)));
      showToast(`Đã sao lưu pre_upload_${updatedArc.arc_code} & cập nhật raw_md.`);
    },
    [
      adapterRef,
      project,
      arcs,
      activeArc,
      activeChapter,
      codexEntries,
      knowledgeMatrix,
      rpgStates,
      setBackupSnapshots,
      setArcs,
      showToast,
    ],
  );

  const handleSyncSection1ToCodex = useCallback(
    async (arc: ArcOutlineRecord) => {
      if (!project || !adapterRef.current) {
        return { codexCount: 0, knowledgeCount: 0 };
      }
      const { buildSection1SyncPayload } = await import('../engines/markdownArcParser');
      const { codexToUpsert, knowledgeToUpsert } = buildSection1SyncPayload({
        arc,
        projectId: project.id,
        existingCodex: codexEntries,
        existingKnowledge: knowledgeMatrix,
      });

      for (const entry of codexToUpsert) {
        await adapterRef.current.saveCodexEntry(entry);
      }
      for (const km of knowledgeToUpsert) {
        await adapterRef.current.saveKnowledgeEntry(km);
      }

      if (codexToUpsert.length > 0) {
        setCodexEntries((prev) => {
          const next = [...prev];
          for (const entry of codexToUpsert) {
            const idx = next.findIndex((c) => c.id === entry.id || c.code === entry.code);
            if (idx >= 0) next[idx] = entry;
            else next.unshift(entry);
          }
          return next;
        });
      }

      if (knowledgeToUpsert.length > 0) {
        setKnowledgeMatrix((prev) => {
          const next = [...prev];
          for (const km of knowledgeToUpsert) {
            const idx = next.findIndex(
              (k) => k.id === km.id || k.secret_code === km.secret_code,
            );
            if (idx >= 0) next[idx] = km;
            else next.unshift(km);
          }
          return next;
        });
      }

      showToast(
        `Đồng bộ Section I (${arc.arc_code}): +${codexToUpsert.length} Codex · +${knowledgeToUpsert.length} Knowledge Matrix.`,
      );
      return {
        codexCount: codexToUpsert.length,
        knowledgeCount: knowledgeToUpsert.length,
      };
    },
    [adapterRef, project, codexEntries, knowledgeMatrix, setCodexEntries, setKnowledgeMatrix, showToast],
  );

  const handleCreateArc = useCallback(
    async (input: {
      arc_code: string;
      title: string;
      era: ArcEra;
      map_mode: ArcMapMode;
    }): Promise<ArcOutlineRecord | null> => {
      if (!project || !adapterRef.current) return null;
      const templateMd = `# ${input.arc_code} ${input.title}
Era: ${input.era}
MapMode: ${input.map_mode}

## I. Phục bút & Ma trận Tri thức (Foreshadowing & Knowledge Matrix)
### Bảng Phục Bút (F-xxx)
| Mã | Nội dung Phục bút | Trạng thái | Điểm nổ dự kiến |
| :--- | :--- | :--- | :--- |
| F-101 | Phục bút mở đầu cho ${input.title}. | open | Ch.TBD |

### Ma Trận Tri Thức (ĐÃ BIẾT / CHƯA BIẾT)
| Mã bí mật | Sự thật cốt lõi | ĐÃ BIẾT | CHƯA BIẾT (CẤM LỘ) |
| :--- | :--- | :--- | :--- |
| SEC_NEW | Ghi chú sự thật cốt lõi của chặng. | CHAR_SUPPORT (Ch.1) | CHAR_POV |

## II. Biến động nhân vật (Character Delta)
- CHAR_POV: Trạng thái mục tiêu mới tại ${input.title}.

## III. Cụm diễn biến (Beat Clusters)
| Cụm | Nhịp & Diễn biến cốt lõi | Tông | Hook & Điểm mù POV |
| :--- | :--- | :--- | :--- |
| Cụm 1 | [»] Mở màn chặng ${input.arc_code}. | T2 | Hook: Mồi câu cuối cụm 1. |

## IV. Bản đồ & Quy luật đặc thù (Map Summary & Exclusive Laws)
Mô tả không gian tổng quát (4–6 dòng) của ${input.title}.
- [W1] Quy Luật Đặc Thù 1 — Ràng buộc cứng của bản đồ mới.`;

      const { parseV2ArcMarkdown } = await import('../engines/markdownArcParser');
      const parsed = parseV2ArcMarkdown(templateMd, input);
      const created: ArcOutlineRecord = {
        id: createUuid(),
        project_id: project.id,
        era: input.era,
        arc_code: input.arc_code,
        title: input.title,
        map_mode: input.map_mode,
        status: 'upcoming',
        raw_md: templateMd,
        parsed_sections: parsed.parsed_sections,
        updated_at: new Date().toISOString(),
      };
      await adapterRef.current.saveArcOutline(created);
      setArcs((prev) => [...prev, created]);
      showToast(`Đã tạo Sub-Arc độc lập ${created.arc_code}.`);
      return created;
    },
    [adapterRef, project, setArcs, showToast],
  );

  // Codex / Knowledge / RPG / Vault handlers
  const handleSaveCodexEntry = useCallback(
    async (entry: CodexEntry) => {
      if (!adapterRef.current) return;
      await adapterRef.current.saveCodexEntry(entry);
      setCodexEntries((prev) => {
        const exists = prev.some((c) => c.id === entry.id);
        return exists ? prev.map((c) => (c.id === entry.id ? entry : c)) : [entry, ...prev];
      });
      showToast(`Đã lưu Codex ${entry.code}.`);
    },
    [adapterRef, setCodexEntries, showToast],
  );

  const handleDeleteCodexEntry = useCallback(
    async (entryId: string) => {
      if (!adapterRef.current) return;
      await adapterRef.current.deleteCodexEntry(entryId);
      setCodexEntries((prev) => prev.filter((c) => c.id !== entryId));
      showToast('Đã xóa hồ sơ Codex.');
    },
    [adapterRef, setCodexEntries, showToast],
  );

  const handleSaveKnowledgeEntry = useCallback(
    async (entry: KnowledgeMatrixEntry) => {
      if (!adapterRef.current) return;
      await adapterRef.current.saveKnowledgeEntry(entry);
      setKnowledgeMatrix((prev) => {
        const exists = prev.some((k) => k.id === entry.id);
        return exists ? prev.map((k) => (k.id === entry.id ? entry : k)) : [entry, ...prev];
      });
      showToast(`Đã cập nhật Knowledge Matrix ${entry.secret_code}.`);
    },
    [adapterRef, setKnowledgeMatrix, showToast],
  );

  const handleDeleteKnowledgeEntry = useCallback(
    async (entryId: string) => {
      if (!adapterRef.current) return;
      await adapterRef.current.deleteKnowledgeEntry(entryId);
      setKnowledgeMatrix((prev) => prev.filter((k) => k.id !== entryId));
      showToast('Đã xóa mục Ma trận nhận thức.');
    },
    [adapterRef, setKnowledgeMatrix, showToast],
  );

  const handleSaveRpgState = useCallback(
    async (state: RpgStateRecord) => {
      if (!adapterRef.current) return;
      await adapterRef.current.saveRpgState(state);
      setRpgStates((prev) => {
        const exists = prev.some(
          (r) => r.id === state.id || (r.entity_code === state.entity_code && r.chapter_num === state.chapter_num),
        );
        return exists
          ? prev.map((r) =>
              r.id === state.id || (r.entity_code === state.entity_code && r.chapter_num === state.chapter_num)
                ? state
                : r,
            )
          : [...prev, state];
      });
      showToast(`Đã lưu chỉ số ${state.entity_code}.`);
    },
    [adapterRef, setRpgStates, showToast],
  );

  const handleCreateManualBackup = useCallback(async () => {
    if (!project || !adapterRef.current) return;
    const { createAtomicBackupSnapshot } = await import('../engines/backupVault');
    const snap = await createAtomicBackupSnapshot(adapterRef.current, {
      projectId: project.id,
      triggerReason: `manual_backup_ch${activeChapter?.chapter_num ?? project.current_chapter}`,
      chapterNum: activeChapter?.chapter_num ?? project.current_chapter,
      codexEntries,
      knowledgeMatrix,
      rpgStates,
      activeArcOutline: activeArc,
      chapter: activeChapter,
      ruleDocs,
    });
    setBackupSnapshots((prev) => [toDeferredBackupSnapshot(snap), ...prev].slice(0, 20));
    showToast('Đã chụp Backup Vault thành công.');
  }, [
    adapterRef,
    project,
    activeChapter,
    codexEntries,
    knowledgeMatrix,
    rpgStates,
    activeArc,
    ruleDocs,
    setBackupSnapshots,
    showToast,
  ]);

  const handleRestoreBackup = useCallback(
    async (snapshot: BackupSnapshotRecord) => {
      if (!adapterRef.current) return;
      const needsHydrate =
        snapshot.payload_deferred === true ||
        (snapshot.payload.codex_entries.length === 0 && (snapshot.payload_counts?.codex ?? 0) > 0);
      let fullSnapshot = snapshot;
      if (needsHydrate && adapterRef.current.getBackupSnapshotById) {
        const fetched = await adapterRef.current.getBackupSnapshotById(snapshot.id);
        if (!fetched) {
          showToast('Không tìm thấy dữ liệu gốc của bản sao lưu.');
          return;
        }
        fullSnapshot = fetched;
      }
      const { restoreBackupSnapshot } = await import('../engines/backupVault');
      const restored = await restoreBackupSnapshot(adapterRef.current, fullSnapshot);
      setCodexEntries(restored.codexEntries);
      setKnowledgeMatrix(restored.knowledgeMatrix);
      setRpgStates(restored.rpgStates);
      if (restored.arcOutlines && restored.arcOutlines.length > 0) {
        const byId = new Map(restored.arcOutlines.map((a) => [a.id, a]));
        setArcs((prev) => {
          const seen = new Set<string>();
          const merged = prev.map((a) => {
            const replacement = byId.get(a.id);
            if (replacement) {
              seen.add(a.id);
              return replacement;
            }
            return a;
          });
          for (const arc of restored.arcOutlines!) {
            if (!seen.has(arc.id)) merged.push(arc);
          }
          return merged;
        });
      } else if (restored.activeArcOutline) {
        const arc = restored.activeArcOutline;
        setArcs((prev) => {
          const exists = prev.some((a) => a.id === arc.id);
          return exists ? prev.map((a) => (a.id === arc.id ? arc : a)) : [...prev, arc];
        });
      }
      if (restored.chapters && restored.chapters.length > 0) {
        const byId = new Map(restored.chapters.map((c) => [c.id, c]));
        setChapters((prev) => {
          const seen = new Set<string>();
          const merged = prev.map((c) => {
            const replacement = byId.get(c.id);
            if (replacement) {
              seen.add(c.id);
              return replacement;
            }
            return c;
          });
          for (const ch of restored.chapters!) {
            if (!seen.has(ch.id)) merged.push(ch);
          }
          return merged.sort((a, b) => a.chapter_num - b.chapter_num);
        });
      } else if (restored.chapter) {
        const ch = restored.chapter;
        setChapters((prev) => {
          const exists = prev.some((c) => c.id === ch.id);
          return exists
            ? prev.map((c) => (c.id === ch.id ? ch : c))
            : [...prev, ch].sort((a, b) => a.chapter_num - b.chapter_num);
        });
      }
      if (restored.ruleDocs && restored.ruleDocs.length > 0) {
        setRuleDocs(restored.ruleDocs);
      }
      showToast(`Đã khôi phục toàn bộ trạng thái từ ${snapshot.trigger_reason}.`);
    },
    [
      adapterRef,
      setCodexEntries,
      setKnowledgeMatrix,
      setRpgStates,
      setArcs,
      setChapters,
      setRuleDocs,
      showToast,
    ],
  );

  const handleDeleteBackup = useCallback(
    async (snapshotId: string) => {
      if (!adapterRef.current) return;
      await adapterRef.current.deleteBackupSnapshot(snapshotId);
      setBackupSnapshots((prev) => prev.filter((s) => s.id !== snapshotId));
      showToast('Đã xóa bản sao lưu.');
    },
    [adapterRef, setBackupSnapshots, showToast],
  );

  const handleClearOldBackups = useCallback(async () => {
    if (!adapterRef.current) return;
    const sorted = [...backupSnapshots].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    );
    const keepIds = new Set(sorted.slice(0, 3).map((s) => s.id));
    const toDelete = sorted.slice(3);
    if (toDelete.length === 0) return;
    await Promise.all(toDelete.map((s) => adapterRef.current!.deleteBackupSnapshot(s.id)));
    setBackupSnapshots((prev) => prev.filter((s) => keepIds.has(s.id)));
    showToast(`Đã dọn ${toDelete.length} bản sao lưu cũ (giữ 3 bản mới nhất).`);
  }, [adapterRef, backupSnapshots, setBackupSnapshots, showToast]);

  return {
    handleCreateChapter,
    handleRenameChapter,
    handleDeleteChapter,
    handleAssignChapterArc,
    handleUploadArcMarkdown,
    handleSyncSection1ToCodex,
    handleCreateArc,
    handleSaveCodexEntry,
    handleDeleteCodexEntry,
    handleSaveKnowledgeEntry,
    handleDeleteKnowledgeEntry,
    handleSaveRpgState,
    handleCreateManualBackup,
    handleRestoreBackup,
    handleDeleteBackup,
    handleClearOldBackups,
  };
}
