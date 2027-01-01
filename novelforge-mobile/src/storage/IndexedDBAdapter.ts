import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { StorageAdapter } from './StorageAdapter';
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
  StudioDatabaseDump,
} from '../types/database';
import type { PipelineRunRecord } from '../types/pipeline';

interface NovelForgeSchemaV3 extends DBSchema {
  projects: { key: string; value: ProjectRecord };
  rule_docs: { key: string; value: RuleDocRecord; indexes: { 'by-project': string } };
  codex_entries: { key: string; value: CodexEntry; indexes: { 'by-project': string } };
  knowledge_matrix: { key: string; value: KnowledgeMatrixEntry; indexes: { 'by-project': string } };
  rpg_state: { key: string; value: RpgStateRecord; indexes: { 'by-project': string } };
  arc_outlines: { key: string; value: ArcOutlineRecord; indexes: { 'by-project': string } };
  chapters: { key: string; value: ChapterRecord; indexes: { 'by-project': string } };
  codex_history: { key: string; value: CodexHistoryRecord; indexes: { 'by-project': string } };
  human_edit_diffs: { key: string; value: HumanEditDiffRecord; indexes: { 'by-project': string } };
  backup_snapshots: { key: string; value: BackupSnapshotRecord; indexes: { 'by-project': string } };
  pipeline_runs: { key: string; value: PipelineRunRecord; indexes: { 'by-project': string } };
}

const DB_NAME = 'novelforge-mobile-v4-canon';
const DB_VERSION = 1;

const ALL_STORES = [
  'projects',
  'rule_docs',
  'codex_entries',
  'knowledge_matrix',
  'rpg_state',
  'arc_outlines',
  'chapters',
  'codex_history',
  'human_edit_diffs',
  'backup_snapshots',
  'pipeline_runs',
] as const;

export class IndexedDBAdapter implements StorageAdapter {
  readonly mode = 'local' as const;
  private dbPromise: Promise<IDBPDatabase<NovelForgeSchemaV3>> | null = null;

  private getDb(): Promise<IDBPDatabase<NovelForgeSchemaV3>> {
    if (!this.dbPromise) {
      this.dbPromise = openDB<NovelForgeSchemaV3>(DB_NAME, DB_VERSION, {
        upgrade(db) {
          if (!db.objectStoreNames.contains('projects')) {
            db.createObjectStore('projects', { keyPath: 'id' });
          }
          const indexedStores = ALL_STORES.filter((s) => s !== 'projects');
          for (const storeName of indexedStores) {
            if (!db.objectStoreNames.contains(storeName)) {
              const store = db.createObjectStore(storeName, { keyPath: 'id' });
              store.createIndex('by-project', 'project_id');
            }
          }
        },
      });
    }
    return this.dbPromise;
  }

  async init(): Promise<void> {
    const db = await this.getDb();
    const count = await db.count('projects');
    if (count === 0) {
      const { createEmptyWorkspaceDump } = await import('./emptyWorkspace');
      await this.importAll(createEmptyWorkspaceDump());
    }
  }

  async resetToSeed(): Promise<void> {
    const db = await this.getDb();
    const tx = db.transaction([...ALL_STORES], 'readwrite');
    await Promise.all(ALL_STORES.map((s) => tx.objectStore(s).clear()));
    await tx.done;
    const { createEmptyWorkspaceDump } = await import('./emptyWorkspace');
    await this.importAll(createEmptyWorkspaceDump());
  }

  async getProjects(): Promise<ProjectRecord[]> {
    const db = await this.getDb();
    return db.getAll('projects');
  }

  async saveProject(project: ProjectRecord): Promise<void> {
    const db = await this.getDb();
    await db.put('projects', project);
  }

  async deleteProject(projectId: string): Promise<void> {
    const db = await this.getDb();
    const tx = db.transaction([...ALL_STORES], 'readwrite');
    await tx.objectStore('projects').delete(projectId);
    const childStores = ALL_STORES.filter((s) => s !== 'projects');
    for (const storeName of childStores) {
      const store = tx.objectStore(storeName);
      const keys = await store.index('by-project').getAllKeys(projectId);
      for (const key of keys) {
        await store.delete(key);
      }
    }
    await tx.done;
  }

  async getRuleDocs(projectId: string): Promise<RuleDocRecord[]> {
    const db = await this.getDb();
    const rows = await db.getAllFromIndex('rule_docs', 'by-project', projectId);
    return rows.sort((a, b) => a.doc_key.localeCompare(b.doc_key));
  }

  async saveRuleDoc(doc: RuleDocRecord): Promise<void> {
    const db = await this.getDb();
    await db.put('rule_docs', doc);
  }

  async getCodexEntries(projectId: string): Promise<CodexEntry[]> {
    const db = await this.getDb();
    const rows = await db.getAllFromIndex('codex_entries', 'by-project', projectId);
    return rows.sort((a, b) => a.code.localeCompare(b.code));
  }

  async saveCodexEntry(entry: CodexEntry): Promise<void> {
    const db = await this.getDb();
    await db.put('codex_entries', entry);
  }

  async deleteCodexEntry(entryId: string): Promise<void> {
    const db = await this.getDb();
    await db.delete('codex_entries', entryId);
  }

  async getKnowledgeMatrix(projectId: string): Promise<KnowledgeMatrixEntry[]> {
    const db = await this.getDb();
    const rows = await db.getAllFromIndex('knowledge_matrix', 'by-project', projectId);
    return rows.sort((a, b) => a.secret_code.localeCompare(b.secret_code));
  }

  async saveKnowledgeEntry(entry: KnowledgeMatrixEntry): Promise<void> {
    const db = await this.getDb();
    await db.put('knowledge_matrix', entry);
  }

  async deleteKnowledgeEntry(entryId: string): Promise<void> {
    const db = await this.getDb();
    await db.delete('knowledge_matrix', entryId);
  }

  async getRpgStates(projectId: string): Promise<RpgStateRecord[]> {
    const db = await this.getDb();
    const rows = await db.getAllFromIndex('rpg_state', 'by-project', projectId);
    return rows.sort((a, b) => b.chapter_num - a.chapter_num);
  }

  async saveRpgState(state: RpgStateRecord): Promise<void> {
    const db = await this.getDb();
    await db.put('rpg_state', state);
  }

  async getArcOutlines(projectId: string): Promise<ArcOutlineRecord[]> {
    const db = await this.getDb();
    const rows = await db.getAllFromIndex('arc_outlines', 'by-project', projectId);
    return rows.sort((a, b) => a.arc_code.localeCompare(b.arc_code));
  }

  async saveArcOutline(arc: ArcOutlineRecord): Promise<void> {
    const db = await this.getDb();
    await db.put('arc_outlines', arc);
  }

  async getChapters(projectId: string): Promise<ChapterRecord[]> {
    const db = await this.getDb();
    const rows = await db.getAllFromIndex('chapters', 'by-project', projectId);
    return rows.sort((a, b) => b.chapter_num - a.chapter_num);
  }

  async getChapterMetas(projectId: string): Promise<ChapterRecord[]> {
    const db = await this.getDb();
    const tx = db.transaction('chapters', 'readonly');
    const index = tx.objectStore('chapters').index('by-project');
    const metas: ChapterRecord[] = [];
    let cursor = await index.openCursor(projectId);
    while (cursor) {
      const val = cursor.value;
      metas.push({
        id: val.id,
        project_id: val.project_id,
        arc_code: val.arc_code,
        chapter_num: val.chapter_num,
        title: val.title,
        status: val.status,
        outline_json: val.outline_json,
        scenes_json: [],
        ai_clean_draft: '',
        human_final_draft: '',
        summary_short: val.summary_short,
        no_repeat_checklist: val.no_repeat_checklist,
        bridge_excerpt: val.bridge_excerpt,
        delta_log: val.delta_log,
        word_count: val.word_count,
        locked_at: val.locked_at,
        body_deferred: true,
      });
      cursor = await cursor.continue();
    }
    await tx.done;
    return metas.sort((a, b) => b.chapter_num - a.chapter_num);
  }

  async getChapterById(chapterId: string): Promise<ChapterRecord | null> {
    const db = await this.getDb();
    const row = await db.get('chapters', chapterId);
    return row ?? null;
  }

  async saveChapter(chapter: ChapterRecord): Promise<void> {
    const db = await this.getDb();
    const { body_deferred, ...cleanChapter } = chapter;
    if (body_deferred) {
      // Anti-data-loss guard: never overwrite chapter body fields with deferred empty placeholders
      const existing = await db.get('chapters', cleanChapter.id);
      if (!existing) {
        return;
      }
      await db.put('chapters', {
        ...cleanChapter,
        human_final_draft: existing.human_final_draft,
        ai_clean_draft: existing.ai_clean_draft,
        scenes_json: existing.scenes_json,
      });
      return;
    }
    await db.put('chapters', cleanChapter);
  }

  async deleteChapter(chapterId: string): Promise<void> {
    const db = await this.getDb();
    await db.delete('chapters', chapterId);
  }

  async getCodexHistory(projectId: string): Promise<CodexHistoryRecord[]> {
    const db = await this.getDb();
    const rows = await db.getAllFromIndex('codex_history', 'by-project', projectId);
    return rows.sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  async saveCodexHistory(record: CodexHistoryRecord): Promise<void> {
    const db = await this.getDb();
    await db.put('codex_history', record);
  }

  async getHumanEditDiffs(projectId: string): Promise<HumanEditDiffRecord[]> {
    const db = await this.getDb();
    const rows = await db.getAllFromIndex('human_edit_diffs', 'by-project', projectId);
    return rows.sort((a, b) => a.chapter_num - b.chapter_num);
  }

  async saveHumanEditDiff(diff: HumanEditDiffRecord): Promise<void> {
    const db = await this.getDb();
    await db.put('human_edit_diffs', diff);
  }

  async getBackupSnapshots(projectId: string): Promise<BackupSnapshotRecord[]> {
    const db = await this.getDb();
    const rows = await db.getAllFromIndex('backup_snapshots', 'by-project', projectId);
    return rows.sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  async getBackupSnapshotMetas(projectId: string): Promise<BackupSnapshotRecord[]> {
    const db = await this.getDb();
    const tx = db.transaction('backup_snapshots', 'readonly');
    const index = tx.objectStore('backup_snapshots').index('by-project');
    const metas: BackupSnapshotRecord[] = [];
    let cursor = await index.openCursor(projectId);
    while (cursor) {
      const val = cursor.value;
      metas.push({
        id: val.id,
        project_id: val.project_id,
        trigger_reason: val.trigger_reason,
        chapter_num: val.chapter_num,
        created_at: val.created_at,
        payload: {
          codex_entries: [],
          knowledge_matrix: [],
          rpg_state: [],
          active_arc_outline: null,
        },
        payload_deferred: true,
        payload_counts: {
          codex: val.payload?.codex_entries?.length ?? 0,
          knowledge: val.payload?.knowledge_matrix?.length ?? 0,
          rpg: val.payload?.rpg_state?.length ?? 0,
        },
      });
      cursor = await cursor.continue();
    }
    await tx.done;
    return metas.sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  async getBackupSnapshotById(snapshotId: string): Promise<BackupSnapshotRecord | null> {
    const db = await this.getDb();
    const row = await db.get('backup_snapshots', snapshotId);
    return row ?? null;
  }

  async saveBackupSnapshot(snapshot: BackupSnapshotRecord): Promise<void> {
    const { payload_deferred, payload_counts: _counts, ...cleanSnapshot } = snapshot;
    if (payload_deferred) {
      // Anti-data-loss guard: refuse to persist a deferred empty backup placeholder
      return;
    }
    const db = await this.getDb();
    await db.put('backup_snapshots', cleanSnapshot);
  }

  async deleteBackupSnapshot(snapshotId: string): Promise<void> {
    const db = await this.getDb();
    await db.delete('backup_snapshots', snapshotId);
  }

  async getPipelineRuns(projectId: string, chapterNum?: number): Promise<PipelineRunRecord[]> {
    const db = await this.getDb();
    const rows = await db.getAllFromIndex('pipeline_runs', 'by-project', projectId);
    const filtered = chapterNum === undefined ? rows : rows.filter((r) => r.chapter_num === chapterNum);
    return filtered.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  }

  async savePipelineRun(run: PipelineRunRecord): Promise<void> {
    const db = await this.getDb();
    await db.put('pipeline_runs', run);
  }

  async deletePipelineRun(runId: string): Promise<void> {
    const db = await this.getDb();
    await db.delete('pipeline_runs', runId);
  }

  async exportAll(): Promise<StudioDatabaseDump> {
    const db = await this.getDb();
    const [
      projects,
      rule_docs,
      codex_entries,
      knowledge_matrix,
      rpg_state,
      arc_outlines,
      chapters,
      codex_history,
      human_edit_diffs,
      backup_snapshots,
      pipeline_runs,
    ] = await Promise.all([
      db.getAll('projects'),
      db.getAll('rule_docs'),
      db.getAll('codex_entries'),
      db.getAll('knowledge_matrix'),
      db.getAll('rpg_state'),
      db.getAll('arc_outlines'),
      db.getAll('chapters'),
      db.getAll('codex_history'),
      db.getAll('human_edit_diffs'),
      db.getAll('backup_snapshots'),
      db.getAll('pipeline_runs'),
    ]);

    return {
      projects,
      rule_docs,
      codex_entries,
      knowledge_matrix,
      rpg_state,
      arc_outlines,
      chapters,
      codex_history,
      human_edit_diffs,
      backup_snapshots,
      pipeline_runs,
      exported_at: new Date().toISOString(),
    };
  }

  async importAll(dump: StudioDatabaseDump): Promise<void> {
    const db = await this.getDb();
    const tx = db.transaction([...ALL_STORES], 'readwrite');
    for (const x of dump.projects) await tx.objectStore('projects').put(x);
    for (const x of dump.rule_docs) await tx.objectStore('rule_docs').put(x);
    for (const x of dump.codex_entries) await tx.objectStore('codex_entries').put(x);
    for (const x of dump.knowledge_matrix) await tx.objectStore('knowledge_matrix').put(x);
    for (const x of dump.rpg_state) await tx.objectStore('rpg_state').put(x);
    for (const x of dump.arc_outlines) await tx.objectStore('arc_outlines').put(x);
    for (const x of dump.chapters) await tx.objectStore('chapters').put(x);
    for (const x of dump.codex_history) await tx.objectStore('codex_history').put(x);
    for (const x of dump.human_edit_diffs) await tx.objectStore('human_edit_diffs').put(x);
    for (const x of dump.backup_snapshots) await tx.objectStore('backup_snapshots').put(x);
    for (const x of dump.pipeline_runs) await tx.objectStore('pipeline_runs').put(x);
    await tx.done;
  }
}
