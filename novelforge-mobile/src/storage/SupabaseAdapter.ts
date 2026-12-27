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

  async saveChapter(chapter: ChapterRecord): Promise<void> {
    const user_id = await this.uid();
    const { error } = await this.client.from('chapters').upsert(
      { ...chapter, id: ensureUuid(chapter.id), project_id: ensureUuid(chapter.project_id), user_id },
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

  async saveBackupSnapshot(snapshot: BackupSnapshotRecord): Promise<void> {
    const user_id = await this.uid();
    const { error } = await this.client.from('backup_snapshots').upsert({
      ...snapshot,
      id: ensureUuid(snapshot.id),
      project_id: ensureUuid(snapshot.project_id),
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
    const pid = projects[0]?.id;
    if (!pid) {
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
    const [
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
      this.getRuleDocs(pid),
      this.getCodexEntries(pid),
      this.getKnowledgeMatrix(pid),
      this.getRpgStates(pid),
      this.getArcOutlines(pid),
      this.getChapters(pid),
      this.getCodexHistory(pid),
      this.getHumanEditDiffs(pid),
      this.getBackupSnapshots(pid),
      this.getPipelineRuns(pid),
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
    for (const x of dump.projects) await this.saveProject(x);
    for (const x of dump.rule_docs) await this.saveRuleDoc(x);
    for (const x of dump.codex_entries) await this.saveCodexEntry(x);
    for (const x of dump.knowledge_matrix) await this.saveKnowledgeEntry(x);
    for (const x of dump.rpg_state) await this.saveRpgState(x);
    for (const x of dump.arc_outlines) await this.saveArcOutline(x);
    for (const x of dump.chapters) await this.saveChapter(x);
    for (const x of dump.codex_history) await this.saveCodexHistory(x);
    for (const x of dump.human_edit_diffs) await this.saveHumanEditDiff(x);
    for (const x of dump.backup_snapshots) await this.saveBackupSnapshot(x);
    for (const x of dump.pipeline_runs) await this.savePipelineRun(x);
  }

  async syncFromLocal(
    local: IndexedDBAdapter,
    onProgress: (p: SyncProgress) => void
  ): Promise<void> {
    onProgress({ stage: 'preparing', message: 'Reading local IndexedDB...', syncedCount: 0, totalCount: 0 });
    const dump = await local.exportAll();
    const buckets: Array<{ name: string; run: () => Promise<void>; count: number }> = [
      { name: 'projects', count: dump.projects.length, run: async () => { for (const x of dump.projects) await this.saveProject(x); } },
      { name: 'rule_docs', count: dump.rule_docs.length, run: async () => { for (const x of dump.rule_docs) await this.saveRuleDoc(x); } },
      { name: 'codex_entries', count: dump.codex_entries.length, run: async () => { for (const x of dump.codex_entries) await this.saveCodexEntry(x); } },
      { name: 'knowledge_matrix', count: dump.knowledge_matrix.length, run: async () => { for (const x of dump.knowledge_matrix) await this.saveKnowledgeEntry(x); } },
      { name: 'rpg_state', count: dump.rpg_state.length, run: async () => { for (const x of dump.rpg_state) await this.saveRpgState(x); } },
      { name: 'arc_outlines', count: dump.arc_outlines.length, run: async () => { for (const x of dump.arc_outlines) await this.saveArcOutline(x); } },
      { name: 'chapters', count: dump.chapters.length, run: async () => { for (const x of dump.chapters) await this.saveChapter(x); } },
      { name: 'codex_history', count: dump.codex_history.length, run: async () => { for (const x of dump.codex_history) await this.saveCodexHistory(x); } },
      { name: 'human_edit_diffs', count: dump.human_edit_diffs.length, run: async () => { for (const x of dump.human_edit_diffs) await this.saveHumanEditDiff(x); } },
      { name: 'backup_snapshots', count: dump.backup_snapshots.length, run: async () => { for (const x of dump.backup_snapshots) await this.saveBackupSnapshot(x); } },
      { name: 'pipeline_runs', count: dump.pipeline_runs.length, run: async () => { for (const x of dump.pipeline_runs) await this.savePipelineRun(x); } },
    ];

    const totalCount = buckets.reduce((acc, b) => acc + b.count, 0);
    let syncedCount = 0;

    try {
      for (const b of buckets) {
        onProgress({ stage: b.name, message: `Syncing ${b.name} (${b.count})...`, syncedCount, totalCount });
        await b.run();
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
