import type { StudioDatabaseDump } from '../types/database';
import { DEFAULT_PROJECT_ID } from './pipelineMeta';

export function createEmptyWorkspaceDump(): StudioDatabaseDump {
  const now = new Date().toISOString();
  return {
    projects: [
      {
        id: DEFAULT_PROJECT_ID,
        title: 'Dự án mới',
        current_chapter: 1,
        current_inworld_date: 'Chưa thiết lập mốc thời gian',
        settings: {},
        created_at: now,
      },
    ],
    rule_docs: [],
    codex_entries: [],
    knowledge_matrix: [],
    rpg_state: [],
    arc_outlines: [],
    chapters: [
      {
        id: '00000000-0000-4000-8000-000000000001',
        project_id: DEFAULT_PROJECT_ID,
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
      },
    ],
    codex_history: [],
    human_edit_diffs: [],
    backup_snapshots: [],
    pipeline_runs: [],
    exported_at: now,
  };
}
