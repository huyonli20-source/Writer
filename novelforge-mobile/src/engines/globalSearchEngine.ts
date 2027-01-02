import type { StorageAdapter } from '../storage/StorageAdapter';
import type {
  ArcOutlineRecord,
  BackupSnapshotRecord,
  ChapterRecord,
  CodexEntry,
  KnowledgeMatrixEntry,
  ProjectRecord,
  RpgStateRecord,
  RuleDocRecord,
} from '../types/database';
import { findTextOccurrences, replaceAllOccurrences } from '../utils/editorHelpers';
import { createAtomicBackupSnapshot } from './backupVault';
import { parseV2ArcMarkdown } from './markdownArcParser';
import { computeBridgeExcerpt, countWords } from './tier1Linter';

export type GlobalSearchTarget = 'chapters' | 'arcs' | 'codex';

export interface GlobalSearchSnippet {
  before: string;
  match: string;
  after: string;
  fieldLabel: string;
}

export interface GlobalSearchHitGroup {
  key: string; // `${projectId}:${targetType}:${recordId}`
  projectId: string;
  projectTitle: string;
  targetType: 'chapter' | 'arc' | 'codex';
  recordId: string;
  chapterNum?: number;
  title: string;
  subtitle?: string;
  matchCount: number;
  snippets: GlobalSearchSnippet[];
}

export interface ProjectSearchParams {
  projectId: string;
  projectTitle: string;
  query: string;
  caseSensitive?: boolean;
  accentInsensitive?: boolean;
  targets: GlobalSearchTarget[];
  chapters: ChapterRecord[];
  arcs: ArcOutlineRecord[];
  codexEntries: CodexEntry[];
}

export interface CrossProjectSearchParams {
  adapter: StorageAdapter;
  projects: ProjectRecord[];
  activeProjectId: string;
  activeData: {
    chapters: ChapterRecord[];
    arcs: ArcOutlineRecord[];
    codexEntries: CodexEntry[];
  };
  query: string;
  caseSensitive?: boolean;
  accentInsensitive?: boolean;
  targets: GlobalSearchTarget[];
}

export interface CrossProjectSearchGroup {
  projectId: string;
  projectTitle: string;
  totalMatches: number;
  groups: GlobalSearchHitGroup[];
}

export interface ApplyReplaceParams {
  adapter: StorageAdapter;
  project: ProjectRecord;
  query: string;
  replacement: string;
  caseSensitive?: boolean;
  accentInsensitive?: boolean;
  selectedKeys: Set<string>;
  chapters: ChapterRecord[];
  arcs: ArcOutlineRecord[];
  codexEntries: CodexEntry[];
  knowledgeMatrix: KnowledgeMatrixEntry[];
  rpgStates: RpgStateRecord[];
  activeArc: ArcOutlineRecord | null;
  activeChapter: ChapterRecord | null;
  ruleDocs?: RuleDocRecord[];
}

export interface ApplyReplaceResult {
  snapshot: BackupSnapshotRecord | null;
  updatedChapters: ChapterRecord[];
  updatedArcs: ArcOutlineRecord[];
  updatedCodex: CodexEntry[];
  updatedCount: number;
  totalReplacements: number;
}

const MAX_SNIPPETS_PER_GROUP = 3;
const SNIPPET_RADIUS = 42;
const CHAPTER_SAVE_BATCH_SIZE = 10;

function makeHitKey(
  projectId: string,
  targetType: 'chapter' | 'arc' | 'codex',
  recordId: string,
): string {
  return `${projectId}:${targetType}:${recordId}`;
}

function buildSnippet(
  text: string,
  start: number,
  end: number,
  fieldLabel: string,
): GlobalSearchSnippet {
  const safeStart = Math.max(0, Math.min(text.length, start));
  const safeEnd = Math.max(safeStart, Math.min(text.length, end));
  const winStart = Math.max(0, safeStart - SNIPPET_RADIUS);
  const winEnd = Math.min(text.length, safeEnd + SNIPPET_RADIUS);
  const before = `${winStart > 0 ? '…' : ''}${text.slice(winStart, safeStart).replace(/\r?\n/g, ' ')}`;
  const match = text.slice(safeStart, safeEnd);
  const after = `${text.slice(safeEnd, winEnd).replace(/\r?\n/g, ' ')}${winEnd < text.length ? '…' : ''}`;
  return { before, match, after, fieldLabel };
}

function collectFieldHits(
  fields: Array<{ label: string; value: string }>,
  query: string,
  caseSensitive: boolean,
  accentInsensitive: boolean,
): { matchCount: number; snippets: GlobalSearchSnippet[] } {
  let matchCount = 0;
  const snippets: GlobalSearchSnippet[] = [];

  for (const field of fields) {
    if (!field.value) continue;
    const ranges = findTextOccurrences(field.value, query, { caseSensitive, accentInsensitive });
    if (ranges.length === 0) continue;
    matchCount += ranges.length;
    for (const r of ranges) {
      if (snippets.length >= MAX_SNIPPETS_PER_GROUP) break;
      snippets.push(buildSnippet(field.value, r.start, r.end, field.label));
    }
  }

  return { matchCount, snippets };
}

/**
 * Searches chapters, arcs, and codex entries inside a single project.
 * Zero-token deterministic literal match powered by `findTextOccurrences`.
 */
export function searchInProjectData(params: ProjectSearchParams): GlobalSearchHitGroup[] {
  const query = params.query;
  if (!query || query.length === 0) return [];
  const caseSensitive = Boolean(params.caseSensitive);
  const accentInsensitive = Boolean(params.accentInsensitive);
  const targetSet = new Set(params.targets);
  const results: GlobalSearchHitGroup[] = [];

  if (targetSet.has('chapters')) {
    const sortedChapters = [...params.chapters].sort((a, b) => a.chapter_num - b.chapter_num);
    for (const ch of sortedChapters) {
      const { matchCount, snippets } = collectFieldHits(
        [
          { label: 'Tiêu đề', value: ch.title ?? '' },
          { label: 'Bản thảo', value: ch.human_final_draft ?? '' },
        ],
        query,
        caseSensitive,
        accentInsensitive,
      );
      if (matchCount === 0) continue;
      results.push({
        key: makeHitKey(params.projectId, 'chapter', ch.id),
        projectId: params.projectId,
        projectTitle: params.projectTitle,
        targetType: 'chapter',
        recordId: ch.id,
        chapterNum: ch.chapter_num,
        title: `Ch.${ch.chapter_num}${ch.title ? ` · ${ch.title}` : ''}`,
        subtitle: ch.arc_code || undefined,
        matchCount,
        snippets,
      });
    }
  }

  if (targetSet.has('arcs')) {
    const sortedArcs = [...params.arcs].sort((a, b) => a.arc_code.localeCompare(b.arc_code, 'vi'));
    for (const arc of sortedArcs) {
      const { matchCount, snippets } = collectFieldHits(
        [
          { label: 'Tiêu đề', value: arc.title ?? '' },
          { label: 'Đại cương', value: arc.raw_md ?? '' },
        ],
        query,
        caseSensitive,
        accentInsensitive,
      );
      if (matchCount === 0) continue;
      results.push({
        key: makeHitKey(params.projectId, 'arc', arc.id),
        projectId: params.projectId,
        projectTitle: params.projectTitle,
        targetType: 'arc',
        recordId: arc.id,
        title: `${arc.arc_code} ${arc.title}`.trim(),
        subtitle: arc.era || undefined,
        matchCount,
        snippets,
      });
    }
  }

  if (targetSet.has('codex')) {
    const sortedCodex = [...params.codexEntries].sort((a, b) =>
      a.code.localeCompare(b.code, 'vi'),
    );
    for (const entry of sortedCodex) {
      const { matchCount, snippets } = collectFieldHits(
        [
          { label: 'Tên', value: entry.name ?? '' },
          { label: 'Chỉ mục', value: entry.one_line_index ?? '' },
          { label: 'Công khai', value: entry.public_layer ?? '' },
          { label: 'Bí mật', value: entry.secret_layer ?? '' },
          { label: 'Khẩu khí', value: entry.voice_speech ?? '' },
          { label: 'Hiện trạng', value: entry.current_state ?? '' },
        ],
        query,
        caseSensitive,
        accentInsensitive,
      );
      if (matchCount === 0) continue;
      results.push({
        key: makeHitKey(params.projectId, 'codex', entry.id),
        projectId: params.projectId,
        projectTitle: params.projectTitle,
        targetType: 'codex',
        recordId: entry.id,
        title: `[${entry.code}] ${entry.name}`,
        subtitle: entry.status === 'archived' ? '02. Kho lưu' : '01. Đang dùng',
        matchCount,
        snippets,
      });
    }
  }

  return results;
}

/**
 * Searches across all projects while reusing already-loaded `activeData`
 * for the currently open project and loading only enabled `targets` for others.
 */
export async function searchAcrossProjects(
  params: CrossProjectSearchParams,
): Promise<CrossProjectSearchGroup[]> {
  if (!params.query || params.targets.length === 0) return [];
  const targetSet = new Set(params.targets);
  const projectGroups: CrossProjectSearchGroup[] = [];

  for (const proj of params.projects) {
    let chapters: ChapterRecord[] = [];
    let arcs: ArcOutlineRecord[] = [];
    let codexEntries: CodexEntry[] = [];

    if (proj.id === params.activeProjectId) {
      chapters = params.activeData.chapters;
      arcs = params.activeData.arcs;
      codexEntries = params.activeData.codexEntries;
    } else {
      const [loadedChapters, loadedArcs, loadedCodex] = await Promise.all([
        targetSet.has('chapters') ? params.adapter.getChapters(proj.id) : Promise.resolve([]),
        targetSet.has('arcs') ? params.adapter.getArcOutlines(proj.id) : Promise.resolve([]),
        targetSet.has('codex') ? params.adapter.getCodexEntries(proj.id) : Promise.resolve([]),
      ]);
      chapters = loadedChapters;
      arcs = loadedArcs;
      codexEntries = loadedCodex;
    }

    const groups = searchInProjectData({
      projectId: proj.id,
      projectTitle: proj.title,
      query: params.query,
      caseSensitive: params.caseSensitive,
      accentInsensitive: params.accentInsensitive,
      targets: params.targets,
      chapters,
      arcs,
      codexEntries,
    });

    if (groups.length > 0) {
      const totalMatches = groups.reduce((sum, g) => sum + g.matchCount, 0);
      projectGroups.push({
        projectId: proj.id,
        projectTitle: proj.title,
        totalMatches,
        groups,
      });
    }
  }

  return projectGroups;
}

/**
 * Applies literal find-and-replace ONLY to items included in `selectedKeys`,
 * always capturing an atomic Backup Vault snapshot (`pre_global_replace`)
 * before mutating any record.
 */
export async function applyReplaceOnProjectData(
  params: ApplyReplaceParams,
): Promise<ApplyReplaceResult> {
  const {
    adapter,
    project,
    query,
    replacement,
    caseSensitive = false,
    accentInsensitive = false,
    selectedKeys,
    chapters,
    arcs,
    codexEntries,
  } = params;

  if (!query || selectedKeys.size === 0) {
    return {
      snapshot: null,
      updatedChapters: chapters,
      updatedArcs: arcs,
      updatedCodex: codexEntries,
      updatedCount: 0,
      totalReplacements: 0,
    };
  }

  const now = new Date().toISOString();
  const changedChapters: ChapterRecord[] = [];
  const originalChapters: ChapterRecord[] = [];
  const changedArcs: ArcOutlineRecord[] = [];
  const originalArcs: ArcOutlineRecord[] = [];
  const changedCodex: CodexEntry[] = [];
  let totalReplacements = 0;

  const updatedChapters = chapters.map((ch) => {
    const key = makeHitKey(project.id, 'chapter', ch.id);
    if (!selectedKeys.has(key)) return ch;

    const titleRes = replaceAllOccurrences(ch.title ?? '', query, replacement, {
      caseSensitive,
      accentInsensitive,
    });
    const draftRes = replaceAllOccurrences(ch.human_final_draft ?? '', query, replacement, {
      caseSensitive,
      accentInsensitive,
    });
    const count = titleRes.count + draftRes.count;
    if (count === 0) return ch;

    totalReplacements += count;
    const nextDraft = draftRes.text;
    const nextChapter: ChapterRecord = {
      ...ch,
      title: titleRes.text,
      human_final_draft: nextDraft,
      word_count: countWords(nextDraft),
      bridge_excerpt: computeBridgeExcerpt(nextDraft),
    };
    originalChapters.push(ch);
    changedChapters.push(nextChapter);
    return nextChapter;
  });

  const updatedArcs = arcs.map((arc) => {
    const key = makeHitKey(project.id, 'arc', arc.id);
    if (!selectedKeys.has(key)) return arc;

    const titleRes = replaceAllOccurrences(arc.title ?? '', query, replacement, {
      caseSensitive,
      accentInsensitive,
    });
    const rawRes = replaceAllOccurrences(arc.raw_md ?? '', query, replacement, {
      caseSensitive,
      accentInsensitive,
    });
    const count = titleRes.count + rawRes.count;
    if (count === 0) return arc;

    totalReplacements += count;
    const parsed = parseV2ArcMarkdown(rawRes.text, {
      title: titleRes.text,
      arc_code: arc.arc_code,
      era: arc.era,
      map_mode: arc.map_mode,
    });
    const nextArc: ArcOutlineRecord = {
      ...arc,
      title: titleRes.text,
      arc_code: arc.arc_code,
      era: arc.era,
      map_mode: arc.map_mode,
      status: arc.status,
      raw_md: rawRes.text,
      parsed_sections: parsed.parsed_sections,
      updated_at: now,
    };
    originalArcs.push(arc);
    changedArcs.push(nextArc);
    return nextArc;
  });

  const updatedCodex = codexEntries.map((entry) => {
    const key = makeHitKey(project.id, 'codex', entry.id);
    if (!selectedKeys.has(key)) return entry;

    const rName = replaceAllOccurrences(entry.name ?? '', query, replacement, {
      caseSensitive,
      accentInsensitive,
    });
    const rOneLine = replaceAllOccurrences(entry.one_line_index ?? '', query, replacement, {
      caseSensitive,
      accentInsensitive,
    });
    const rPublic = replaceAllOccurrences(entry.public_layer ?? '', query, replacement, {
      caseSensitive,
      accentInsensitive,
    });
    const rSecret = replaceAllOccurrences(entry.secret_layer ?? '', query, replacement, {
      caseSensitive,
      accentInsensitive,
    });
    const rVoice = replaceAllOccurrences(entry.voice_speech ?? '', query, replacement, {
      caseSensitive,
      accentInsensitive,
    });
    const rState = replaceAllOccurrences(entry.current_state ?? '', query, replacement, {
      caseSensitive,
      accentInsensitive,
    });
    const count =
      rName.count + rOneLine.count + rPublic.count + rSecret.count + rVoice.count + rState.count;
    if (count === 0) return entry;

    totalReplacements += count;
    const nextEntry: CodexEntry = {
      ...entry,
      name: rName.text,
      one_line_index: rOneLine.text,
      public_layer: rPublic.text,
      secret_layer: rSecret.text,
      voice_speech: rVoice.text,
      current_state: rState.text,
      updated_at: now,
    };
    changedCodex.push(nextEntry);
    return nextEntry;
  });

  const updatedCount = changedChapters.length + changedArcs.length + changedCodex.length;
  if (updatedCount === 0) {
    return {
      snapshot: null,
      updatedChapters: chapters,
      updatedArcs: arcs,
      updatedCodex: codexEntries,
      updatedCount: 0,
      totalReplacements: 0,
    };
  }

  // Mandatory atomic Backup Vault snapshot before writing any mutated record
  const snapshot = await createAtomicBackupSnapshot(adapter, {
    projectId: project.id,
    triggerReason: 'pre_global_replace',
    chapterNum: params.activeChapter?.chapter_num ?? null,
    codexEntries: params.codexEntries,
    knowledgeMatrix: params.knowledgeMatrix,
    rpgStates: params.rpgStates,
    activeArcOutline: params.activeArc,
    chapter: params.activeChapter,
    chapters: originalChapters.length > 0 ? originalChapters : undefined,
    arcOutlines: originalArcs.length > 0 ? originalArcs : undefined,
    ruleDocs: params.ruleDocs,
  });

  // Save chapters in batches of 10
  for (let i = 0; i < changedChapters.length; i += CHAPTER_SAVE_BATCH_SIZE) {
    const batch = changedChapters.slice(i, i + CHAPTER_SAVE_BATCH_SIZE);
    await Promise.all(batch.map((ch) => adapter.saveChapter(ch)));
  }

  if (changedArcs.length > 0) {
    await Promise.all(changedArcs.map((arc) => adapter.saveArcOutline(arc)));
  }

  if (changedCodex.length > 0) {
    await Promise.all(changedCodex.map((entry) => adapter.saveCodexEntry(entry)));
  }

  return {
    snapshot,
    updatedChapters,
    updatedArcs,
    updatedCodex,
    updatedCount,
    totalReplacements,
  };
}
