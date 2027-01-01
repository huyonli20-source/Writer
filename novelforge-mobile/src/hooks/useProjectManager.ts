import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { AppViewId } from '../components/navigation/AppSidebar';
import type { ProjectDashboardStats } from '../components/sheets/ProjectsView';
import type { StorageAdapter } from '../storage/StorageAdapter';
import type {
  ArcOutlineRecord,
  ChapterRecord,
  CodexEntry,
  ProjectEditorialSettings,
  ProjectRecord,
  RuleDocRecord,
} from '../types/database';
import { createUuid } from '../utils/uuid';
import { removeDraftRescue } from './useChapterAutoSave';
import { removeProjectFreeChat } from './useFreeChat';

const CORE_RULE_KEYS = new Set(['00a', '00b', '00c', '00d']);

function computeProjectStats(params: {
  chapters: ChapterRecord[];
  codexEntries: CodexEntry[];
  ruleDocs: RuleDocRecord[];
  arcs: ArcOutlineRecord[];
  activeArcTitle?: string;
  activeChapterNum: number;
}): ProjectDashboardStats {
  const { chapters, codexEntries, ruleDocs, arcs, activeArcTitle, activeChapterNum } = params;
  const coreRuleCount = ruleDocs.filter(
    (d) => CORE_RULE_KEYS.has(d.doc_key) && d.content_md.trim().length > 0,
  ).length;
  const skillCount = ruleDocs.filter(
    (d) => d.doc_key.startsWith('skill_') && d.content_md.trim().length > 0,
  ).length;
  const codexCount = codexEntries.filter(
    (e) =>
      e.status !== 'archived' &&
      e.category !== 'mechanic_law' &&
      !/^LAW_/i.test(e.code.trim()) &&
      e.category !== 'relationship' &&
      e.code.trim().toUpperCase() !== 'REL_MATRIX',
  ).length;
  const lawCount = codexEntries.filter(
    (e) =>
      e.status !== 'archived' &&
      (e.category === 'mechanic_law' || /^LAW_/i.test(e.code.trim())),
  ).length;
  const totalWords = chapters.reduce((sum, ch) => sum + (ch.word_count || 0), 0);

  return {
    chapterCount: chapters.length,
    totalWords,
    codexCount,
    lawCount,
    arcCount: arcs.length,
    activeArcTitle,
    activeChapterNum,
    coreRuleCount,
    skillCount,
  };
}

export interface UseProjectManagerParams {
  adapterRef: MutableRefObject<StorageAdapter | null>;
  activeSheet: AppViewId;
  projects: ProjectRecord[];
  project: ProjectRecord | null;
  ruleDocs: RuleDocRecord[];
  codexEntries: CodexEntry[];
  chapters: ChapterRecord[];
  arcs: ArcOutlineRecord[];
  activeArc: ArcOutlineRecord | null;
  activeChapter: ChapterRecord | null;
  setProjects: Dispatch<SetStateAction<ProjectRecord[]>>;
  setProject: Dispatch<SetStateAction<ProjectRecord | null>>;
  setActiveSheet: Dispatch<SetStateAction<AppViewId>>;
  flushPendingChapterSaves: () => Promise<void>;
  abortActivePipeline: () => void;
  stopFreeChat: () => void;
  loadProjectData: (adapter: StorageAdapter, target: ProjectRecord) => Promise<void>;
  showToast: (msg: string) => void;
}

export function useProjectManager({
  adapterRef,
  activeSheet,
  projects,
  project,
  ruleDocs,
  codexEntries,
  chapters,
  arcs,
  activeArc,
  activeChapter,
  setProjects,
  setProject,
  setActiveSheet,
  flushPendingChapterSaves,
  abortActivePipeline,
  stopFreeChat,
  loadProjectData,
  showToast,
}: UseProjectManagerParams) {
  const [otherProjectsStats, setOtherProjectsStats] = useState<
    Record<string, ProjectDashboardStats>
  >({});

  const activeProjectStats = useMemo<ProjectDashboardStats>(
    () =>
      computeProjectStats({
        chapters,
        codexEntries,
        ruleDocs,
        arcs,
        activeArcTitle: activeArc?.title || undefined,
        activeChapterNum: activeChapter?.chapter_num ?? project?.current_chapter ?? 1,
      }),
    [ruleDocs, codexEntries, chapters, arcs, activeArc, activeChapter, project?.current_chapter],
  );

  const projectStatsMap = useMemo<Record<string, ProjectDashboardStats>>(() => {
    if (!project) return otherProjectsStats;
    return {
      ...otherProjectsStats,
      [project.id]: activeProjectStats,
    };
  }, [otherProjectsStats, project, activeProjectStats]);

  useEffect(() => {
    if (activeSheet !== 'projects' || !project || !adapterRef.current) return;
    const others = projects.filter((p) => p.id !== project.id);
    if (others.length === 0) return;
    let cancelled = false;
    const adapter = adapterRef.current;

    void (async () => {
      const next: Record<string, ProjectDashboardStats> = {};
      for (const p of others) {
        try {
          const [pChapters, pCodex, pRules, pArcs] = await Promise.all([
            adapter.getChapterMetas ? adapter.getChapterMetas(p.id) : adapter.getChapters(p.id),
            adapter.getCodexEntries(p.id),
            adapter.getRuleDocs(p.id),
            adapter.getArcOutlines(p.id),
          ]);
          next[p.id] = computeProjectStats({
            chapters: pChapters,
            codexEntries: pCodex,
            ruleDocs: pRules,
            arcs: pArcs,
            activeArcTitle: pArcs[0]?.title || undefined,
            activeChapterNum: pChapters[0]?.chapter_num ?? p.current_chapter ?? 1,
          });
        } catch {
          // Skip unavailable project stats without blocking UI
        }
      }
      if (!cancelled) {
        setOtherProjectsStats(next);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeSheet, projects, project, adapterRef]);

  const handleSelectProject = useCallback(
    async (targetProjectId: string) => {
      const adapter = adapterRef.current;
      if (!adapter) return;
      if (project && project.id === targetProjectId) {
        setActiveSheet('write');
        return;
      }
      const target = projects.find((p) => p.id === targetProjectId);
      if (!target) return;
      await flushPendingChapterSaves();
      abortActivePipeline();
      stopFreeChat();
      await loadProjectData(adapter, target);
      setActiveSheet('write');
      window.scrollTo({ top: 0, behavior: 'auto' });
      showToast(`Đã chuyển sang dự án "${target.title}".`);
    },
    [
      adapterRef,
      project,
      projects,
      setActiveSheet,
      flushPendingChapterSaves,
      abortActivePipeline,
      stopFreeChat,
      loadProjectData,
      showToast,
    ],
  );

  const handleCreateProject = useCallback(
    async (payload: {
      title: string;
      inworldDate: string;
      inheritSkills: boolean;
      editorialSettings?: ProjectEditorialSettings;
    }) => {
      const adapter = adapterRef.current;
      if (!adapter) return;
      await flushPendingChapterSaves();
      abortActivePipeline();
      stopFreeChat();

      const now = new Date().toISOString();
      const newProject: ProjectRecord = {
        id: createUuid(),
        title: payload.title.trim(),
        current_chapter: 1,
        current_inworld_date: payload.inworldDate.trim() || 'Chưa thiết lập mốc thời gian',
        settings: {
          wordCountPromptMode: 'skill_only',
          autoSkipStep2OnTone1: false,
          enableSystemBracketLint: false,
          enableRpgTracking: true,
          ...(payload.editorialSettings ?? {}),
        },
        created_at: now,
      };
      await adapter.saveProject(newProject);

      const starterChapter: ChapterRecord = {
        id: createUuid(),
        project_id: newProject.id,
        arc_code: '01.',
        chapter_num: 1,
        title: 'Chương 1',
        status: 'drafting',
        outline_json: {
          pov_code: '',
          tone: 'tone_1',
          premise: '',
          cliffhanger_goal: '',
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
      await adapter.saveChapter(starterChapter);

      if (payload.inheritSkills) {
        const currentSkills = ruleDocs.filter(
          (d) => d.doc_key.startsWith('skill_') && d.content_md.trim().length > 0,
        );
        if (currentSkills.length > 0) {
          await Promise.all(
            currentSkills.map((sk) =>
              adapter.saveRuleDoc({
                ...sk,
                id: createUuid(),
                project_id: newProject.id,
                updated_at: now,
              }),
            ),
          );
        } else {
          const { buildDefaultSkillRuleDocs } = await import('../storage/defaultAppSkills');
          const defaultSkills = buildDefaultSkillRuleDocs(newProject.id, [], false);
          await Promise.all(defaultSkills.map((sk) => adapter.saveRuleDoc(sk)));
        }
      }

      setProjects((prev) => [newProject, ...prev]);
      await loadProjectData(adapter, newProject);
      setActiveSheet('write');
      window.scrollTo({ top: 0, behavior: 'auto' });
      showToast(`Đã tạo dự án "${newProject.title}".`);
    },
    [
      adapterRef,
      ruleDocs,
      flushPendingChapterSaves,
      abortActivePipeline,
      stopFreeChat,
      setProjects,
      loadProjectData,
      setActiveSheet,
      showToast,
    ],
  );

  const handleRenameProject = useCallback(
    async (
      projectId: string,
      nextTitle: string,
      nextInworldDate?: string,
      editorialSettings?: ProjectEditorialSettings,
    ) => {
      const adapter = adapterRef.current;
      const target = projects.find((p) => p.id === projectId);
      if (!adapter || !target) return;
      const updated: ProjectRecord = {
        ...target,
        title: nextTitle.trim(),
        current_inworld_date:
          nextInworldDate !== undefined
            ? nextInworldDate.trim() || 'Chưa thiết lập mốc thời gian'
            : target.current_inworld_date,
        settings: editorialSettings
          ? { ...(target.settings ?? {}), ...editorialSettings }
          : target.settings,
      };
      await adapter.saveProject(updated);
      setProjects((prev) => prev.map((p) => (p.id === projectId ? updated : p)));
      if (project && project.id === projectId) {
        setProject(updated);
      }
      showToast(`Đã cập nhật dự án "${updated.title}".`);
    },
    [adapterRef, projects, project, setProjects, setProject, showToast],
  );

  const handleDeleteProject = useCallback(
    async (projectId: string) => {
      const adapter = adapterRef.current;
      if (!adapter) return;
      if (projects.length <= 1) {
        showToast('Cần giữ lại ít nhất 1 dự án.');
        return;
      }
      const target = projects.find((p) => p.id === projectId);
      if (!target) return;

      const chaptersToClean =
        project && project.id === projectId
          ? chapters
          : await (adapter.getChapterMetas
              ? adapter.getChapterMetas(projectId)
              : adapter.getChapters(projectId));

      const remaining = projects.filter((p) => p.id !== projectId);
      if (project && project.id === projectId) {
        await flushPendingChapterSaves();
        abortActivePipeline();
        stopFreeChat();
        const fallback = remaining[0];
        await loadProjectData(adapter, fallback);
      }

      await adapter.deleteProject(projectId);
      for (const ch of chaptersToClean) {
        removeDraftRescue(ch.id);
      }
      removeProjectFreeChat(projectId);
      setProjects(remaining);
      setOtherProjectsStats((prev) => {
        const next = { ...prev };
        delete next[projectId];
        return next;
      });
      showToast(`Đã xóa dự án "${target.title}".`);
    },
    [
      adapterRef,
      projects,
      project,
      chapters,
      flushPendingChapterSaves,
      abortActivePipeline,
      stopFreeChat,
      loadProjectData,
      setProjects,
      showToast,
    ],
  );

  return {
    activeProjectStats,
    projectStatsMap,
    handleSelectProject,
    handleCreateProject,
    handleRenameProject,
    handleDeleteProject,
  };
}
