import type { StorageAdapter } from '../storage/StorageAdapter';
import type {
  ArcOutlineRecord,
  BackupSnapshotRecord,
  ChapterRecord,
  CodexEntry,
  KnowledgeMatrixEntry,
  RpgStateRecord,
  RuleDocRecord,
} from '../types/database';
import { createUuid } from '../utils/uuid';

export interface CreateSnapshotParams {
  projectId: string;
  triggerReason: string; // e.g. 'pre_lockin_ch137', 'pre_upload_03', 'pre_drive_rule_00d', 'manual_backup'
  chapterNum: number | null;
  codexEntries: CodexEntry[];
  knowledgeMatrix: KnowledgeMatrixEntry[];
  rpgStates: RpgStateRecord[];
  activeArcOutline: ArcOutlineRecord | null;
  chapter?: ChapterRecord | null;
  chapters?: ChapterRecord[];
  arcOutlines?: ArcOutlineRecord[];
  ruleDocs?: RuleDocRecord[];
}

export const MAX_BACKUP_SNAPSHOTS = 20;

export async function createAtomicBackupSnapshot(
  adapter: StorageAdapter,
  params: CreateSnapshotParams,
): Promise<BackupSnapshotRecord> {
  const snapshot: BackupSnapshotRecord = {
    id: createUuid(),
    project_id: params.projectId,
    trigger_reason: params.triggerReason,
    chapter_num: params.chapterNum,
    payload: {
      codex_entries: structuredClone(params.codexEntries),
      knowledge_matrix: structuredClone(params.knowledgeMatrix),
      rpg_state: structuredClone(params.rpgStates),
      active_arc_outline: params.activeArcOutline
        ? structuredClone(params.activeArcOutline)
        : null,
      chapter: params.chapter ? structuredClone(params.chapter) : null,
      ...(params.chapters && params.chapters.length > 0
        ? { chapters: structuredClone(params.chapters) }
        : {}),
      ...(params.arcOutlines && params.arcOutlines.length > 0
        ? { arc_outlines: structuredClone(params.arcOutlines) }
        : {}),
      ...(params.ruleDocs ? { rule_docs: structuredClone(params.ruleDocs) } : {}),
    },
    created_at: new Date().toISOString(),
  };

  await adapter.saveBackupSnapshot(snapshot);

  // Prune old snapshots beyond MAX_BACKUP_SNAPSHOTS so mobile storage & RAM stay lean
  try {
    if (
      typeof adapter.getBackupSnapshots === 'function' &&
      typeof adapter.deleteBackupSnapshot === 'function'
    ) {
      const existing = await adapter.getBackupSnapshots(params.projectId);
      if (existing.length > MAX_BACKUP_SNAPSHOTS) {
        const toDelete = existing.slice(MAX_BACKUP_SNAPSHOTS);
        await Promise.all(toDelete.map((old) => adapter.deleteBackupSnapshot(old.id)));
      }
    }
  } catch {
    // Non-fatal: keep newly created snapshot even if pruning fails
  }

  return snapshot;
}

export interface RestoreSnapshotResult {
  codexEntries: CodexEntry[];
  knowledgeMatrix: KnowledgeMatrixEntry[];
  rpgStates: RpgStateRecord[];
  activeArcOutline: ArcOutlineRecord | null;
  chapter: ChapterRecord | null;
  chapters: ChapterRecord[] | null;
  arcOutlines: ArcOutlineRecord[] | null;
  ruleDocs: RuleDocRecord[] | null;
}

export async function restoreBackupSnapshot(
  adapter: StorageAdapter,
  snapshot: BackupSnapshotRecord,
): Promise<RestoreSnapshotResult> {
  const {
    codex_entries,
    knowledge_matrix,
    rpg_state,
    active_arc_outline,
    chapter,
    chapters,
    arc_outlines,
    rule_docs,
  } = snapshot.payload;

  // Delete post-snapshot records in codex_entries & knowledge_matrix for true rollback semantics
  const [existingCodex, existingKnowledge] = await Promise.all([
    adapter.getCodexEntries(snapshot.project_id),
    adapter.getKnowledgeMatrix(snapshot.project_id),
  ]);
  const keepCodexIds = new Set(codex_entries.map((c) => c.id));
  const keepKnowledgeIds = new Set(knowledge_matrix.map((k) => k.id));

  await Promise.all([
    ...existingCodex
      .filter((c) => !keepCodexIds.has(c.id))
      .map((c) => adapter.deleteCodexEntry(c.id)),
    ...existingKnowledge
      .filter((k) => !keepKnowledgeIds.has(k.id))
      .map((k) => adapter.deleteKnowledgeEntry(k.id)),
  ]);

  await Promise.all([
    ...codex_entries.map((entry) => adapter.saveCodexEntry(entry)),
    ...knowledge_matrix.map((km) => adapter.saveKnowledgeEntry(km)),
    ...rpg_state.map((rpg) => adapter.saveRpgState(rpg)),
    ...(active_arc_outline ? [adapter.saveArcOutline(active_arc_outline)] : []),
    ...(arc_outlines && arc_outlines.length > 0
      ? arc_outlines.map((arc) => adapter.saveArcOutline(arc))
      : []),
    ...(chapter ? [adapter.saveChapter(chapter)] : []),
    ...(chapters && chapters.length > 0
      ? chapters.map((ch) => adapter.saveChapter(ch))
      : []),
    ...(rule_docs && rule_docs.length > 0
      ? rule_docs.map((doc) => adapter.saveRuleDoc(doc))
      : []),
  ]);

  return {
    codexEntries: codex_entries,
    knowledgeMatrix: knowledge_matrix,
    rpgStates: rpg_state,
    activeArcOutline: active_arc_outline,
    chapter: chapter ?? null,
    chapters: chapters && chapters.length > 0 ? chapters : null,
    arcOutlines: arc_outlines && arc_outlines.length > 0 ? arc_outlines : null,
    ruleDocs: rule_docs ?? null,
  };
}
