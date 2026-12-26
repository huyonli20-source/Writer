-- ============================================================================
-- NOVELFORGE MOBILE — SECTION 3 DATABASE SCHEMA (POSTGRESQL / SUPABASE + RLS)
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. PROJECTS & STATIC SYSTEM RULES (00a, 00b, 00c, 00d, Tông 1-4, Skills)
CREATE TABLE IF NOT EXISTS projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  title TEXT NOT NULL,
  current_chapter INT DEFAULT 137,
  current_inworld_date TEXT, -- e.g. "Đầu Tháng 9/10026"
  settings JSONB DEFAULT '{}'::jsonb, -- Model routing, thinking levels, checkpoint toggles
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS rule_docs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  doc_key TEXT NOT NULL,
  -- Allowed keys: '00a', '00b', '00c', '00d', 'tone_1', 'tone_2', 'tone_3', 'tone_4',
  -- 'skill_outline', 'skill_outline_audit', 'skill_draft', 'skill_logic', 'skill_style', 'skill_lockin'
  title TEXT NOT NULL,
  content_md TEXT NOT NULL,
  structured_json JSONB, -- Parsed rules for 00c/00d linter & 00b searchable chunks
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(project_id, doc_key)
);

-- 2. CODEX (UNIFIED 01. HOT STATE + 04. WORLD BIBLE + KNOWLEDGE MATRIX)
CREATE TABLE IF NOT EXISTS codex_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  code TEXT, -- e.g. 'CHAR_RYAN', 'CHAR_MIA', 'W3', 'F-005', 'LOC_TANG40', 'LAW_LINHHOAN'
  category TEXT NOT NULL, -- 'character' | 'location' | 'item' | 'mechanic_law' | 'foreshadowing' | 'faction'
  name TEXT NOT NULL,
  aliases TEXT[] DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'active', -- 'active' (Hot 01.) | 'dormant' (Tạm khuất) | 'archived' (Dead/Retired 02.)
  one_line_index TEXT NOT NULL, -- Ultra-short index (<15 words) sent to Step 1 for surgical selection
  public_layer TEXT, -- Surface appearance/cover identity visible to outsiders
  secret_layer TEXT, -- True nature/secrets restricted by Knowledge Matrix
  voice_speech TEXT, -- Khẩu khí / phản ứng đặc thù (characters only)
  current_state TEXT, -- 1-2 present-tense sentences ONLY (replaces 01. hot status)
  metadata JSONB DEFAULT '{}'::jsonb, -- Foreshadowing status, location constraints [Tên — Vị trí — Ràng buộc cứng], etc.
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- 3. KNOWLEDGE MATRIX (FOG-OF-WAR: WHO KNOWS WHAT & SINCE WHICH CHAPTER)
CREATE TABLE IF NOT EXISTS knowledge_matrix (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  secret_code TEXT NOT NULL, -- Links to codex_entries.code or standalone secret
  fact_summary TEXT NOT NULL,
  known_by JSONB NOT NULL DEFAULT '[]'::jsonb,
  -- Format: [{"entity_code": "CHAR_RYAN", "since_chapter": 122, "note": "Đã kiểm chứng xói mòn Tam Vị Linh Hoàn"}]
  unknown_to TEXT[] DEFAULT '{}', -- Entity codes explicitly blocked ([MC CHƯA BIẾT] / CẤM LỘ)
  hard_guardrail BOOLEAN DEFAULT false, -- Always inject if true
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- 4. RPG STATE ENGINE (CODE-CALCULATED STATS, SKILLS, INVENTORY, CURRENCY)
CREATE TABLE IF NOT EXISTS rpg_state (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  entity_code TEXT NOT NULL DEFAULT 'CHAR_RYAN',
  chapter_num INT NOT NULL,
  is_current BOOLEAN DEFAULT true,
  age INT,
  realm TEXT, -- e.g. "Ảnh Kiếm Sĩ (Sơ cấp — Nhị Giai)"
  stats JSONB NOT NULL, -- {"str": 21, "con": 21, "agi": 23, "spi": 11, "hidden_decimals": {"str": 0.5}}
  stat_caps JSONB NOT NULL, -- {"cap_bonus_pct": 20, "current_cap": 48}
  lilith_tier INT DEFAULT 0, -- 0 to 6
  skills JSONB NOT NULL, -- [{"name": "Cơ Sở Cung Thuật", "level": 4, "progress": 35, "max": false}]
  techniques TEXT[], -- Công pháp
  traits TEXT[], -- Đặc tính & Sở trường
  currency JSONB NOT NULL, -- {"gold": 5, "silver": 97, "copper": 0, "contribution": 9}
  inventory JSONB NOT NULL, -- [{"name": "Thần Hi dây chuyền", "qty": "2/3", "location": "person"}]
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 5. SUB-ARC OUTLINES (SEPARATED FILES 03., 05.1a, 05.1b... + 100. BACKBONE)
CREATE TABLE IF NOT EXISTS arc_outlines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  era TEXT NOT NULL, -- 'Kỷ Nguyên I' | 'Kỷ Nguyên II' | 'Kỷ Nguyên III'
  arc_code TEXT NOT NULL, -- '03.', '05.1a', '05.1b', '100.'
  title TEXT NOT NULL,
  map_mode TEXT DEFAULT 'SAME_MAP', -- 'SAME_MAP' | 'CHANGE_MAP'
  status TEXT DEFAULT 'upcoming', -- 'active' | 'upcoming' | 'completed'
  raw_md TEXT NOT NULL, -- Exact V2 Markdown for 1-click Download/Upload overwrite
  parsed_sections JSONB, -- {sec1_foreshadowing, sec2_char_delta, sec3_beat_clusters[], sec4_map_and_laws[]}
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(project_id, arc_code)
);

-- 6. CHAPTERS, ARCHIVE (02.), HUMAN-EDIT DIFFS (EVOLUTION)
CREATE TABLE IF NOT EXISTS chapters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  arc_code TEXT,
  chapter_num INT NOT NULL,
  title TEXT,
  status TEXT DEFAULT 'drafting', -- 'outlining' | 'drafting' | 'reviewing' | 'locked'
  outline_json JSONB, -- Structured Scene Cards + selected codex_ids per scene
  scenes_json JSONB, -- [{"scene_no": 1, "tone": "tone_3", "codex_ids": [...], "text": "..."}]
  ai_clean_draft TEXT, -- Post-Step-6 AI output BEFORE user manual editing
  human_final_draft TEXT, -- User manually edited final text
  summary_short TEXT, -- <=120 words (for 01./02.)
  no_repeat_checklist TEXT, -- "Đã hoàn tất ở cảnh cuối Ch.X (CẤM LẶP)"
  bridge_excerpt TEXT, -- Exact last 200-250 words of final chapter (code-calculated)
  delta_log JSONB, -- Structured Delta committed to 01./02./03.
  word_count INT DEFAULT 0,
  locked_at TIMESTAMPTZ,
  UNIQUE(project_id, chapter_num)
);

CREATE TABLE IF NOT EXISTS codex_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  chapter_num INT NOT NULL,
  entity_code TEXT NOT NULL,
  change_type TEXT NOT NULL, -- 'updated' | 'archived' | 'created' | 'foreshadow_closed'
  before_snapshot JSONB,
  after_snapshot JSONB,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS human_edit_diffs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  chapter_num INT NOT NULL,
  ai_text TEXT NOT NULL,
  human_text TEXT NOT NULL,
  retention_rate NUMERIC(5,2),
  analyzed_in_batch_id UUID,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 7. AUTOMATIC BACKUP VAULT (TIME-MACHINE BEFORE EVERY OVERWRITE)
CREATE TABLE IF NOT EXISTS backup_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  trigger_reason TEXT NOT NULL, -- 'pre_lockin_ch138', 'pre_upload_03', 'manual_backup'
  chapter_num INT,
  payload JSONB NOT NULL, -- Full JSON dump of codex_entries, knowledge_matrix, rpg_state, active arc_outline
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 8. AGENT PIPELINE RUNS & CACHE HIT TELEMETRY
CREATE TABLE IF NOT EXISTS pipeline_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  chapter_num INT NOT NULL,
  mode TEXT DEFAULT 'scene_by_scene', -- 'scene_by_scene' | 'full_chapter'
  status TEXT NOT NULL, -- 'running' | 'paused_checkpoint' | 'completed' | 'failed'
  current_step TEXT NOT NULL, -- 'step1_outline' | 'step2_outline_audit' | 'step3_draft' | 'step4_logic_audit' | 'step5_style_audit' | 'step6_patch' | 'step7_lockin'
  checkpoint_data JSONB DEFAULT '{}'::jsonb,
  step_logs JSONB DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- ROW LEVEL SECURITY (RLS)
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE rule_docs ENABLE ROW LEVEL SECURITY;
ALTER TABLE codex_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_matrix ENABLE ROW LEVEL SECURITY;
ALTER TABLE rpg_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE arc_outlines ENABLE ROW LEVEL SECURITY;
ALTER TABLE chapters ENABLE ROW LEVEL SECURITY;
ALTER TABLE codex_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE human_edit_diffs ENABLE ROW LEVEL SECURITY;
ALTER TABLE backup_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE pipeline_runs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "projects_owner" ON projects FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "rule_docs_owner" ON rule_docs FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "codex_entries_owner" ON codex_entries FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "knowledge_matrix_owner" ON knowledge_matrix FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "rpg_state_owner" ON rpg_state FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "arc_outlines_owner" ON arc_outlines FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "chapters_owner" ON chapters FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "codex_history_owner" ON codex_history FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "human_edit_diffs_owner" ON human_edit_diffs FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "backup_snapshots_owner" ON backup_snapshots FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "pipeline_runs_owner" ON pipeline_runs FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
