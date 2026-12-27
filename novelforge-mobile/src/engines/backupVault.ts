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
  ruleDocs: RuleDocRecord[] | null;
}

export async function restoreBackupSnapshot(
  adapter: StorageAdapter,
  snapshot: BackupSnapshotRecord,
): Promise<RestoreSnapshotResult> {
  const { codex_entries, knowledge_matrix, rpg_state, active_arc_outline, chapter, rule_docs } =
    snapshot.payload;

  for (const entry of codex_entries) {
    await adapter.saveCodexEntry(entry);
  }
  for (const km of knowledge_matrix) {
    await adapter.saveKnowledgeEntry(km);
  }
  for (const rpg of rpg_state) {
    await adapter.saveRpgState(rpg);
  }
  if (active_arc_outline) {
    await adapter.saveArcOutline(active_arc_outline);
  }
  if (chapter) {
    await adapter.saveChapter(chapter);
  }
  if (rule_docs && rule_docs.length > 0) {
    for (const doc of rule_docs) {
      await adapter.saveRuleDoc(doc);
    }
  }

  return {
    codexEntries: codex_entries,
    knowledgeMatrix: knowledge_matrix,
    rpgStates: rpg_state,
    activeArcOutline: active_arc_outline,
    chapter: chapter ?? null,
    ruleDocs: rule_docs ?? null,
  };
}
