import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import type { IndexedDBAdapter } from './IndexedDBAdapter';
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
  SupabaseConfig,
  SyncProgress,
} from '../types/database';
import type { PipelineRunRecord } from '../types/pipeline';
import { ensureUuid } from '../utils/uuid';

export class SupabaseAdapter implements StorageAdapter {
  readonly mode = 'cloud' as const;
  private client: SupabaseClient;
  private cachedUserId: string | null | undefined = undefined;

  constructor(config: SupabaseConfig) {
    if (!config.url || !config.anonKey) {
      throw new Error('Supabase URL and Anon Key are required for Cloud Mode.');
    }
    this.client = createClient(config.url, config.anonKey, {
      auth: { persistSession: true, autoRefreshToken: true },
    });
  }

  async getCurrentUser(): Promise<User | null> {
    const { data, error } = await this.client.auth.getUser();
    if (error) {
      this.cachedUserId = null;
      return null;
    }
    this.cachedUserId = data.user?.id ?? null;
    return data.user;
  }

  async signInWithPassword(email: string, password: string): Promise<User> {
    const { data, error } = await this.client.auth.signInWithPassword({ email, password });
    if (error || !data.user) throw new Error(error?.message || 'Supabase sign-in failed.');
    this.cachedUserId = data.user.id;
    return data.user;
  }

  async signUpWithPassword(email: string, password: string): Promise<User | null> {
    const { data, error } = await this.client.auth.signUp({ email, password });
    if (error) throw new Error(error.message);
    this.cachedUserId = data.user?.id ?? null;
    return data.user;
  }

  async signOut(): Promise<void> {
    this.cachedUserId = null;
    await this.client.auth.signOut();
  }

  private async uid(): Promise<string | null> {
    if (this.cachedUserId !== undefined) {
      return this.cachedUserId;
    }
    const { data } = await this.client.auth.getSession();
    if (data.session?.user?.id) {
      this.cachedUserId = data.session.user.id;
      return this.cachedUserId;
    }
    const u = await this.getCurrentUser();
    return u?.id ?? null;
  }

  async init(): Promise<void> {
    const { error } = await this.client.from('projects').select('id').limit(1);
    if (error) {
      throw new Error(
        `Supabase schema check failed: ${error.message}. Run supabase/supabase_schema.sql in Supabase SQL Editor first.`
      );
    }
  }

  async getProjects(): Promise<ProjectRecord[]> {
    const { data, error } = await this.client.from('projects').select('*').order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data || []) as ProjectRecord[];
  }

  async saveProject(project: ProjectRecord): Promise<void> {
    const user_id = await this.uid();
    const { error } = await this.client.from('projects').upsert({
      ...project,
      id: ensureUuid(project.id),
      user_id,
    });
    if (error) throw new Error(error.message);
  }

  async deleteProject(projectId: string): Promise<void> {
    const { error } = await this.client.from('projects').delete().eq('id', ensureUuid(projectId));
    if (error) throw new Error(error.message);
  }

  async getRuleDocs(projectId: string): Promise<RuleDocRecord[]> {
    const { data, error } = await this.client.from('rule_docs').select('*').eq('project_id', ensureUuid(projectId)).order('doc_key');
    if (error) throw new Error(error.message);
    return (data || []) as RuleDocRecord[];
  }

  async saveRuleDoc(doc: RuleDocRecord): Promise<void> {
    const user_id = await this.uid();
    const { error } = await this.client.from('rule_docs').upsert(
      { ...doc, id: ensureUuid(doc.id), project_id: ensureUuid(doc.project_id), user_id },
      { onConflict: 'project_id,doc_key' },
    );
    if (error) throw new Error(error.message);
  }

  async getCodexEntries(projectId: string): Promise<CodexEntry[]> {
    const { data, error } = await this.client.from('codex_entries').select('*').eq('project_id', ensureUuid(projectId)).order('code');
    if (error) throw new Error(error.message);
    return (data || []) as CodexEntry[];
  }

  async saveCodexEntry(entry: CodexEntry): Promise<void> {
    const user_id = await this.uid();
    const { error } = await this.client.from('codex_entries').upsert({
      ...entry,
      id: ensureUuid(entry.id),
      project_id: ensureUuid(entry.project_id),
      user_id,
    });
    if (error) throw new Error(error.message);
  }

  async deleteCodexEntry(entryId: string): Promise<void> {
    const { error } = await this.client.from('codex_entries').delete().eq('id', ensureUuid(entryId));
    if (error) throw new Error(error.message);
  }

  async getKnowledgeMatrix(projectId: string): Promise<KnowledgeMatrixEntry[]> {
    const { data, error } = await this.client.from('knowledge_matrix').select('*').eq('project_id', ensureUuid(projectId)).order('secret_code');
    if (error) throw new Error(error.message);
    return (data || []) as KnowledgeMatrixEntry[];
  }

  async saveKnowledgeEntry(entry: KnowledgeMatrixEntry): Promise<void> {
    const user_id = await this.uid();
    const { error } = await this.client.from('knowledge_matrix').upsert({
      ...entry,
      id: ensureUuid(entry.id),
      project_id: ensureUuid(entry.project_id),
      user_id,
    });
    if (error) throw new Error(error.message);
  }

  async deleteKnowledgeEntry(entryId: string): Promise<void> {
    const { error } = await this.client.from('knowledge_matrix').delete().eq('id', ensureUuid(entryId));
    if (error) throw new Error(error.message);
  }

  async getRpgStates(projectId: string): Promise<RpgStateRecord[]> {
    const { data, error } = await this.client.from('rpg_state').select('*').eq('project_id', ensureUuid(projectId)).order('chapter_num', { ascending: false });
    if (error) throw new Error(error.message);
    return (data || []) as RpgStateRecord[];
  }

  async saveRpgState(state: RpgStateRecord): Promise<void> {
    const user_id = await this.uid();
    const { error } = await this.client.from('rpg_state').upsert({
      ...state,
      id: ensureUuid(state.id),
      project_id: ensureUuid(state.project_id),
      user_id,
    });
    if (error) throw new Error(error.message);
  }

  async getArcOutlines(projectId: string): Promise<ArcOutlineRecord[]> {
    const { data, error } = await this.client.from('arc_outlines').select('*').eq('project_id', ensureUuid(projectId)).order('arc_code');
    if (error) throw new Error(error.message);
    return (data || []) as ArcOutlineRecord[];
  }

  async saveArcOutline(arc: ArcOutlineRecord): Promise<void> {
    const user_id = await this.uid();
    const { error } = await this.client.from('arc_outlines').upsert(
      { ...arc, id: ensureUuid(arc.id), project_id: ensureUuid(arc.project_id), user_id },
      { onConflict: 'project_id,arc_code' },
    );
    if (error) throw new Error(error.message);
  }

  async getChapters(projectId: string): Promise<ChapterRecord[]> {
    const { data, error } = await this.client.from('chapters').select('*').eq('project_id', ensureUuid(projectId)).order('chapter_num', { ascending: false });
    if (error) throw new Error(error.message);
    return (data || []) as ChapterRecord[];
  }

  async getChapterMetas(projectId: string): Promise<ChapterRecord[]> {
    const { data, error } = await this.client
      .from('chapters')
      .select('id,project_id,arc_code,chapter_num,title,status,outline_json,summary_short,no_repeat_checklist,bridge_excerpt,delta_log,word_count,locked_at')
      .eq('project_id', ensureUuid(projectId))
      .order('chapter_num', { ascending: false });
    if (error) throw new Error(error.message);
    return ((data || []) as Array<Partial<ChapterRecord>>).map((row) => ({
      ...(row as ChapterRecord),
      scenes_json: [],
      ai_clean_draft: '',
      human_final_draft: '',
      body_deferred: true,
    }));
  }

  async getChapterById(chapterId: string): Promise<ChapterRecord | null> {
    const { data, error } = await this.client
      .from('chapters')
      .select('*')
      .eq('id', ensureUuid(chapterId))
      .maybeSingle();
    if (error) throw new Error(error.message);
    return (data as ChapterRecord | null) ?? null;
  }

  async saveChapter(chapter: ChapterRecord): Promise<void> {
    const user_id = await this.uid();
    const { body_deferred, ...cleanChapter } = chapter;
    if (body_deferred) {
      const existing = await this.getChapterById(cleanChapter.id);
      if (!existing) return;
      const { error } = await this.client.from('chapters').upsert(
        {
          ...cleanChapter,
          human_final_draft: existing.human_final_draft,
          ai_clean_draft: existing.ai_clean_draft,
          scenes_json: existing.scenes_json,
          id: ensureUuid(cleanChapter.id),
          project_id: ensureUuid(cleanChapter.project_id),
          user_id,
        },
        { onConflict: 'project_id,chapter_num' },
      );
      if (error) throw new Error(error.message);
      return;
    }
    const { error } = await this.client.from('chapters').upsert(
      { ...cleanChapter, id: ensureUuid(cleanChapter.id), project_id: ensureUuid(cleanChapter.project_id), user_id },
      { onConflict: 'project_id,chapter_num' },
    );
    if (error) throw new Error(error.message);
  }

  async deleteChapter(chapterId: string): Promise<void> {
    const { error } = await this.client.from('chapters').delete().eq('id', ensureUuid(chapterId));
    if (error) throw new Error(error.message);
  }

  async getCodexHistory(projectId: string): Promise<CodexHistoryRecord[]> {
    const { data, error } = await this.client.from('codex_history').select('*').eq('project_id', ensureUuid(projectId)).order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data || []) as CodexHistoryRecord[];
  }

  async saveCodexHistory(record: CodexHistoryRecord): Promise<void> {
    const user_id = await this.uid();
    const { error } = await this.client.from('codex_history').upsert({
      ...record,
      id: ensureUuid(record.id),
      project_id: ensureUuid(record.project_id),
      user_id,
    });
    if (error) throw new Error(error.message);
  }

  async getHumanEditDiffs(projectId: string): Promise<HumanEditDiffRecord[]> {
    const { data, error } = await this.client.from('human_edit_diffs').select('*').eq('project_id', ensureUuid(projectId)).order('chapter_num');
    if (error) throw new Error(error.message);
    return (data || []).map((r) => ({ ...r, retention_rate: Number(r.retention_rate ?? 0) })) as HumanEditDiffRecord[];
  }

  async saveHumanEditDiff(diff: HumanEditDiffRecord): Promise<void> {
    const user_id = await this.uid();
    const { error } = await this.client.from('human_edit_diffs').upsert({
      ...diff,
      id: ensureUuid(diff.id),
      project_id: ensureUuid(diff.project_id),
      analyzed_in_batch_id: diff.analyzed_in_batch_id ? ensureUuid(diff.analyzed_in_batch_id) : null,
      user_id,
    });
    if (error) throw new Error(error.message);
  }

  async getBackupSnapshots(projectId: string): Promise<BackupSnapshotRecord[]> {
    const { data, error } = await this.client.from('backup_snapshots').select('*').eq('project_id', ensureUuid(projectId)).order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data || []) as BackupSnapshotRecord[];
  }

  async getBackupSnapshotMetas(projectId: string): Promise<BackupSnapshotRecord[]> {
    const { data, error } = await this.client
      .from('backup_snapshots')
      .select('id,project_id,trigger_reason,chapter_num,created_at,payload')
      .eq('project_id', ensureUuid(projectId))
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return ((data || []) as BackupSnapshotRecord[]).map((val) => ({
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
    }));
  }

  async getBackupSnapshotById(snapshotId: string): Promise<BackupSnapshotRecord | null> {
    const { data, error } = await this.client
      .from('backup_snapshots')
      .select('*')
      .eq('id', ensureUuid(snapshotId))
      .maybeSingle();
    if (error) throw new Error(error.message);
    return (data as BackupSnapshotRecord | null) ?? null;
  }

  async saveBackupSnapshot(snapshot: BackupSnapshotRecord): Promise<void> {
    const { payload_deferred, payload_counts: _counts, ...cleanSnapshot } = snapshot;
    if (payload_deferred) {
      return;
    }
    const user_id = await this.uid();
    const { error } = await this.client.from('backup_snapshots').upsert({
      ...cleanSnapshot,
      id: ensureUuid(cleanSnapshot.id),
      project_id: ensureUuid(cleanSnapshot.project_id),
      user_id,
    });
    if (error) throw new Error(error.message);
  }

  async deleteBackupSnapshot(snapshotId: string): Promise<void> {
    const { error } = await this.client.from('backup_snapshots').delete().eq('id', ensureUuid(snapshotId));
    if (error) throw new Error(error.message);
  }

  async getPipelineRuns(projectId: string, chapterNum?: number): Promise<PipelineRunRecord[]> {
    let q = this.client.from('pipeline_runs').select('*').eq('project_id', ensureUuid(projectId)).order('updated_at', { ascending: false });
    if (chapterNum !== undefined) q = q.eq('chapter_num', chapterNum);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return (data || []) as PipelineRunRecord[];
  }

  async savePipelineRun(run: PipelineRunRecord): Promise<void> {
    const user_id = await this.uid();
    const { error } = await this.client.from('pipeline_runs').upsert({
      ...run,
      id: ensureUuid(run.id),
      project_id: ensureUuid(run.project_id),
      user_id,
    });
    if (error) throw new Error(error.message);
  }

  async deletePipelineRun(runId: string): Promise<void> {
    const { error } = await this.client.from('pipeline_runs').delete().eq('id', ensureUuid(runId));
    if (error) throw new Error(error.message);
  }

  async exportAll(): Promise<StudioDatabaseDump> {
    const projects = await this.getProjects();
    if (projects.length === 0) {
      return {
        projects: [],
        rule_docs: [],
        codex_entries: [],
        knowledge_matrix: [],
        rpg_state: [],
        arc_outlines: [],
        chapters: [],
        codex_history: [],
        human_edit_diffs: [],
        backup_snapshots: [],
        pipeline_runs: [],
        exported_at: new Date().toISOString(),
      };
    }
    const perProject = await Promise.all(
      projects.map((p) =>
        Promise.all([
          this.getRuleDocs(p.id),
          this.getCodexEntries(p.id),
          this.getKnowledgeMatrix(p.id),
          this.getRpgStates(p.id),
          this.getArcOutlines(p.id),
          this.getChapters(p.id),
          this.getCodexHistory(p.id),
          this.getHumanEditDiffs(p.id),
          this.getBackupSnapshots(p.id),
          this.getPipelineRuns(p.id),
        ]),
      ),
    );
    return {
      projects,
      rule_docs: perProject.flatMap((x) => x[0]),
      codex_entries: perProject.flatMap((x) => x[1]),
      knowledge_matrix: perProject.flatMap((x) => x[2]),
      rpg_state: perProject.flatMap((x) => x[3]),
      arc_outlines: perProject.flatMap((x) => x[4]),
      chapters: perProject.flatMap((x) => x[5]),
      codex_history: perProject.flatMap((x) => x[6]),
      human_edit_diffs: perProject.flatMap((x) => x[7]),
      backup_snapshots: perProject.flatMap((x) => x[8]),
      pipeline_runs: perProject.flatMap((x) => x[9]),
      exported_at: new Date().toISOString(),
    };
  }

  private async batchUpsert(
    table: string,
    rows: Array<Record<string, unknown>>,
    onConflict?: string,
    chunkSize = 100,
  ): Promise<void> {
    if (rows.length === 0) return;
    for (let i = 0; i < rows.length; i += chunkSize) {
      const chunk = rows.slice(i, i + chunkSize);
      const { error } = onConflict
        ? await this.client.from(table).upsert(chunk, { onConflict })
        : await this.client.from(table).upsert(chunk);
      if (error) throw new Error(error.message);
    }
  }

  private async buildTableBuckets(dump: StudioDatabaseDump): Promise<
    Array<{ name: string; count: number; rows: Array<Record<string, unknown>>; onConflict?: string }>
  > {
    const user_id = await this.uid();
    return [
      {
        name: 'projects',
        count: dump.projects.length,
        rows: dump.projects.map((x) => ({ ...x, id: ensureUuid(x.id), user_id })),
      },
      {
        name: 'rule_docs',
        count: dump.rule_docs.length,
        onConflict: 'project_id,doc_key',
        rows: dump.rule_docs.map((x) => ({
          ...x,
          id: ensureUuid(x.id),
          project_id: ensureUuid(x.project_id),
          user_id,
        })),
      },
      {
        name: 'codex_entries',
        count: dump.codex_entries.length,
        rows: dump.codex_entries.map((x) => ({
          ...x,
          id: ensureUuid(x.id),
          project_id: ensureUuid(x.project_id),
          user_id,
        })),
      },
      {
        name: 'knowledge_matrix',
        count: dump.knowledge_matrix.length,
        rows: dump.knowledge_matrix.map((x) => ({
          ...x,
          id: ensureUuid(x.id),
          project_id: ensureUuid(x.project_id),
          user_id,
        })),
      },
      {
        name: 'rpg_state',
        count: dump.rpg_state.length,
        rows: dump.rpg_state.map((x) => ({
          ...x,
          id: ensureUuid(x.id),
          project_id: ensureUuid(x.project_id),
          user_id,
        })),
      },
      {
        name: 'arc_outlines',
        count: dump.arc_outlines.length,
        onConflict: 'project_id,arc_code',
        rows: dump.arc_outlines.map((x) => ({
          ...x,
          id: ensureUuid(x.id),
          project_id: ensureUuid(x.project_id),
          user_id,
        })),
      },
      {
        name: 'chapters',
        count: dump.chapters.length,
        onConflict: 'project_id,chapter_num',
        rows: dump.chapters.map((x) => ({
          ...x,
          id: ensureUuid(x.id),
          project_id: ensureUuid(x.project_id),
          user_id,
        })),
      },
      {
        name: 'codex_history',
        count: dump.codex_history.length,
        rows: dump.codex_history.map((x) => ({
          ...x,
          id: ensureUuid(x.id),
          project_id: ensureUuid(x.project_id),
          user_id,
        })),
      },
      {
        name: 'human_edit_diffs',
        count: dump.human_edit_diffs.length,
        rows: dump.human_edit_diffs.map((x) => ({
          ...x,
          id: ensureUuid(x.id),
          project_id: ensureUuid(x.project_id),
          user_id,
        })),
      },
      {
        name: 'backup_snapshots',
        count: dump.backup_snapshots.length,
        rows: dump.backup_snapshots.map((x) => ({
          ...x,
          id: ensureUuid(x.id),
          project_id: ensureUuid(x.project_id),
          user_id,
        })),
      },
      {
        name: 'pipeline_runs',
        count: dump.pipeline_runs.length,
        rows: dump.pipeline_runs.map((x) => ({
          ...x,
          id: ensureUuid(x.id),
          project_id: ensureUuid(x.project_id),
          user_id,
        })),
      },
    ];
  }

  async importAll(dump: StudioDatabaseDump): Promise<void> {
    const buckets = await this.buildTableBuckets(dump);
    for (const b of buckets) {
      await this.batchUpsert(b.name, b.rows, b.onConflict);
    }
  }

  async syncFromLocal(
    local: IndexedDBAdapter,
    onProgress: (p: SyncProgress) => void
  ): Promise<void> {
    onProgress({ stage: 'preparing', message: 'Reading local IndexedDB...', syncedCount: 0, totalCount: 0 });
    const dump = await local.exportAll();
    const buckets = await this.buildTableBuckets(dump);

    const totalCount = buckets.reduce((acc, b) => acc + b.count, 0);
    let syncedCount = 0;

    try {
      for (const b of buckets) {
        onProgress({ stage: b.name, message: `Syncing ${b.name} (${b.count})...`, syncedCount, totalCount });
        await this.batchUpsert(b.name, b.rows, b.onConflict);
        syncedCount += b.count;
      }
      onProgress({ stage: 'done', message: `Synced all ${syncedCount} records across 11 tables to Supabase.`, syncedCount, totalCount });
    } catch (err) {
      const error = err instanceof Error ? err.message : 'Sync failed.';
      onProgress({ stage: 'error', message: 'Sync halted.', syncedCount, totalCount, error });
      throw err;
    }
  }
}
