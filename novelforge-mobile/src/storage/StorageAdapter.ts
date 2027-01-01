import type {
  ArcOutlineRecord,
  BackupSnapshotRecord,
  ChapterRecord,
  CodexEntry,
  CodexHistoryRecord,
  HumanEditDiffRecord,
  KnowledgeMatrixEntry,
  ProjectRecord,
  RpgStateRecord,
  RuleDocRecord,
  StorageMode,
  StudioDatabaseDump,
} from '../types/database';
import type { PipelineRunRecord } from '../types/pipeline';

export interface StorageAdapter {
  readonly mode: StorageMode;
  init(): Promise<void>;

  // 1. Projects & Rule Docs
  getProjects(): Promise<ProjectRecord[]>;
  saveProject(project: ProjectRecord): Promise<void>;
  deleteProject(projectId: string): Promise<void>;
  getRuleDocs(projectId: string): Promise<RuleDocRecord[]>;
  saveRuleDoc(doc: RuleDocRecord): Promise<void>;

  // 2. Codex & 3. Knowledge Matrix
  getCodexEntries(projectId: string): Promise<CodexEntry[]>;
  saveCodexEntry(entry: CodexEntry): Promise<void>;
  deleteCodexEntry(entryId: string): Promise<void>;
  getKnowledgeMatrix(projectId: string): Promise<KnowledgeMatrixEntry[]>;
  saveKnowledgeEntry(entry: KnowledgeMatrixEntry): Promise<void>;
  deleteKnowledgeEntry(entryId: string): Promise<void>;

  // 4. RPG State
  getRpgStates(projectId: string): Promise<RpgStateRecord[]>;
  saveRpgState(state: RpgStateRecord): Promise<void>;

  // 5. Arc Outlines
  getArcOutlines(projectId: string): Promise<ArcOutlineRecord[]>;
  saveArcOutline(arc: ArcOutlineRecord): Promise<void>;

  // 6. Chapters, Codex History & Human Edit Diffs
  getChapters(projectId: string): Promise<ChapterRecord[]>;
  getChapterMetas?(projectId: string): Promise<ChapterRecord[]>;
  getChapterById?(chapterId: string): Promise<ChapterRecord | null>;
  saveChapter(chapter: ChapterRecord): Promise<void>;
  deleteChapter(chapterId: string): Promise<void>;
  getCodexHistory(projectId: string): Promise<CodexHistoryRecord[]>;
  saveCodexHistory(record: CodexHistoryRecord): Promise<void>;
  getHumanEditDiffs(projectId: string): Promise<HumanEditDiffRecord[]>;
  saveHumanEditDiff(diff: HumanEditDiffRecord): Promise<void>;

  // 7. Backup Vault & 8. Pipeline Runs
  getBackupSnapshots(projectId: string): Promise<BackupSnapshotRecord[]>;
  getBackupSnapshotMetas?(projectId: string): Promise<BackupSnapshotRecord[]>;
  getBackupSnapshotById?(snapshotId: string): Promise<BackupSnapshotRecord | null>;
  saveBackupSnapshot(snapshot: BackupSnapshotRecord): Promise<void>;
  deleteBackupSnapshot(snapshotId: string): Promise<void>;
  getPipelineRuns(projectId: string, chapterNum?: number): Promise<PipelineRunRecord[]>;
  savePipelineRun(run: PipelineRunRecord): Promise<void>;
  deletePipelineRun(runId: string): Promise<void>;

  // Full export / import for Local -> Cloud sync & backups
  exportAll(): Promise<StudioDatabaseDump>;
  importAll(dump: StudioDatabaseDump): Promise<void>;
}

/**
 * Strips heavy snapshot payload down to compact metadata + counts for React state.
 * Call only AFTER the full snapshot has already been persisted to storage.
 */
export function toDeferredBackupSnapshot(snapshot: BackupSnapshotRecord): BackupSnapshotRecord {
  if (snapshot.payload_deferred) return snapshot;
  return {
    id: snapshot.id,
    project_id: snapshot.project_id,
    trigger_reason: snapshot.trigger_reason,
    chapter_num: snapshot.chapter_num,
    created_at: snapshot.created_at,
    payload: {
      codex_entries: [],
      knowledge_matrix: [],
      rpg_state: [],
      active_arc_outline: null,
    },
    payload_deferred: true,
    payload_counts: {
      codex: snapshot.payload?.codex_entries?.length ?? 0,
      knowledge: snapshot.payload?.knowledge_matrix?.length ?? 0,
      rpg: snapshot.payload?.rpg_state?.length ?? 0,
    },
  };
}
