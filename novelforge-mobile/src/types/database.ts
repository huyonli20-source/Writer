export type StorageMode = 'local' | 'cloud';
export type AIProvider = 'gemini' | 'deepseek' | 'openai' | 'anthropic';
export type ExecutionMode = 'client' | 'worker';
export type ThinkingLevel = 'off' | 'minimal' | 'low' | 'medium' | 'high' | 'max' | 'on';
export type RoutingMode = 'global' | 'per_stage';

export type RuleDocKey =
  | '00a'
  | '00b'
  | '00c'
  | '00d'
  | 'tone_1'
  | 'tone_2'
  | 'tone_3'
  | 'tone_4'
  | 'skill_outline'
  | 'skill_outline_audit'
  | 'skill_draft'
  | 'skill_logic'
  | 'skill_style'
  | 'skill_lockin'
  | 'skill_evolve'
  | 'skill_workflow_audit'
  | 'skill_canon_maint'
  | 'skill_story_bible';

export type ToneKey = 'tone_1' | 'tone_2' | 'tone_3' | 'tone_4';

export type CodexCategory =
  | 'character'
  | 'location'
  | 'item'
  | 'mechanic_law'
  | 'foreshadowing'
  | 'faction'
  | 'relationship';

export type CodexStatus = 'active' | 'dormant' | 'archived';

export type CodexTrackingMode = 'tracked' | 'always' | 'manual';

export interface CodexScanConfig {
  tracking_mode?: CodexTrackingMode;
  case_sensitive?: boolean;
  exclude_terms?: string[];
  linked_codes?: string[];
  priority?: number;
}

export interface CodexProgressionItem {
  id: string;
  chapter_num: number;
  note: string;
  field?: 'current_state' | 'public_layer' | 'secret_layer';
  created_at: string;
}

export interface CodexRelationLink {
  target_code: string;
  label?: string;
}

export type ArcEra = 'Kỷ Nguyên I' | 'Kỷ Nguyên II' | 'Kỷ Nguyên III' | (string & {});
export type ArcMapMode = 'SAME_MAP' | 'CHANGE_MAP';
export type ArcStatus = 'active' | 'upcoming' | 'completed' | 'draft';

export type ChapterStatus = 'outlining' | 'drafting' | 'reviewing' | 'locked';

export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

export type DriveSyncMode = 'oauth' | 'apps_script';

export interface DriveBridgeConfig {
  mode?: DriveSyncMode;
  oauthClientId?: string;
  bridgeUrl: string;
  bridgeSecret: string;
  folderId: string;
}

export interface StepModelSlot {
  provider: AIProvider;
  model: string;
  thinking: ThinkingLevel;
}

export type ReaderTheme = 'dark' | 'oled' | 'sepia';
export type ReaderFont = 'serif' | 'sans';
export type ReaderFontSize = 16 | 17 | 18 | 19;

export interface StudioSettings {
  storageMode: StorageMode;
  routingMode: RoutingMode;
  aiProvider: AIProvider;
  enabledProviders?: AIProvider[];
  geminiModel: string;
  deepseekModel: string;
  openaiModel?: string;
  anthropicModel?: string;
  thinkingLevel: ThinkingLevel;
  executionMode: ExecutionMode;
  pipelineWebhookSecret?: string;
  pipelineMode: 'scene_by_scene' | 'full_chapter';
  fastOutlineMode?: boolean;
  mergedAuditMode?: boolean;
  checkpoint1PauseEnabled: boolean;
  fogOfWarEnabled: boolean;
  explicitGeminiCacheEnabled: boolean;
  explicitCacheTtlMinutes: number; // 30 to 60 min
  stepModelMatrix: Record<string, StepModelSlot>;
  supabase: SupabaseConfig;
  driveBridge: DriveBridgeConfig;
  theme: ReaderTheme;
  readerFont: ReaderFont;
  readerFontSize: ReaderFontSize;
}

export interface ProjectEditorialSettings {
  wordCountMin?: number;
  wordCountMax?: number;
  wordCountPromptMode?: 'skill_only' | 'custom_range';
  autoSkipStep2OnTone1?: boolean;
  enableRpgTracking?: boolean;
  enableSystemBracketLint?: boolean;
  driveFolderId?: string;
  disabledLintTerms?: string[];
}

// 1. projects
export interface ProjectRecord {
  id: string; // UUID
  title: string;
  current_chapter: number;
  current_inworld_date: string; // e.g. "Đầu Tháng 9/10026"
  settings: Partial<StudioSettings> & ProjectEditorialSettings;
  created_at: string;
}

// 1b. rule_docs
export interface StructuredRuleItem {
  id: string;
  code: string;
  label: string;
  pattern: string;
  flags?: string;
  severity?: 'error' | 'warning' | 'style';
  replacements?: string[];
  tone_scope?: ToneKey[];
  kind?: 'standard' | 'frequency_cliche' | 'positive_vocab';
  manualOnly?: boolean;
  note: string;
}

export interface RuleDocRecord {
  id: string;
  project_id: string;
  doc_key: RuleDocKey;
  title: string;
  content_md: string;
  structured_json: StructuredRuleItem[] | null;
  updated_at: string;
}

// 2. codex_entries
export interface CodexEntry {
  id: string;
  project_id: string;
  code: string; // e.g. 'CHAR_RYAN', 'CHAR_MIA', 'W3', 'F-005', 'LOC_TANG40', 'LAW_LINHHOAN'
  category: CodexCategory;
  name: string;
  aliases: string[];
  status: CodexStatus; // 'active' (Hot 01.) | 'dormant' | 'archived' (02.)
  one_line_index: string; // <15 words for Step 1 surgical selection
  public_layer: string;
  secret_layer: string;
  voice_speech: string;
  current_state: string; // 1-2 present-tense sentences ONLY
  metadata: Record<string, unknown>;
  updated_at: string;
}

// 3. knowledge_matrix
export interface KnownByRecord {
  entity_code: string;
  since_chapter: number;
  note: string;
}

export interface KnowledgeMatrixEntry {
  id: string;
  project_id: string;
  secret_code: string;
  fact_summary: string;
  known_by: KnownByRecord[];
  unknown_to: string[]; // [MC CHƯA BIẾT] / CẤM LỘ
  hard_guardrail: boolean;
  updated_at: string;
}

// 4. rpg_state
export interface RpgStatsBlock {
  str: number;
  con: number;
  agi: number;
  spi: number;
  hidden_decimals: Record<string, number>;
}

export interface RpgStatCaps {
  cap_bonus_pct: number;
  current_cap: number;
}

export interface RpgSkillItem {
  name: string;
  level: number;
  progress: number;
  max: boolean;
}

export interface RpgCurrency {
  gold: number;
  silver: number;
  copper: number;
  contribution: number;
}

export interface RpgInventoryItem {
  name: string;
  qty: string;
  location: string; // e.g. 'person' | 'dorm' | 'spatial_ring'
}

export interface RpgStateRecord {
  id: string;
  project_id: string;
  entity_code: string; // default 'CHAR_RYAN'
  chapter_num: number;
  is_current: boolean;
  age: number;
  realm: string;
  stats: RpgStatsBlock;
  stat_caps: RpgStatCaps;
  lilith_tier: number; // 0 to 6
  skills: RpgSkillItem[];
  techniques: string[];
  traits: string[];
  currency: RpgCurrency;
  inventory: RpgInventoryItem[];
  created_at: string;
}

// 5. arc_outlines
export interface V2ForeshadowingRow {
  code: string; // e.g. 'F-005'
  summary: string;
  status: string;
  target?: string;
}

export interface V2KnowledgeMatrixRow {
  secret_code: string;
  fact_summary: string;
  known_by_raw: string; // e.g. 'ĐÃ BIẾT: CHAR_RYAN (Ch.122)'
  unknown_to_raw: string; // e.g. 'CHƯA BIẾT: CHAR_JULIA'
  known_entities: Array<{ entity_code: string; since_chapter: number }>;
  unknown_entities: string[];
  hard_guardrail: boolean;
}

export interface V2CharDeltaItem {
  entity_code: string;
  delta: string;
}

export interface V2BeatClusterRow {
  cluster_id: string; // e.g. 'Ch.137' or 'Cụm 2'
  pacing_markers: string[]; // '[»]', '[◎]', '||'
  summary: string;
  tone_tags: string[]; // 'T1', 'T2', 'T3', 'T4'
  hook: string;
  pov_blindspot: string; // '[MC CHƯA BIẾT: ...]'
  status: string;
}

export interface V2ExclusiveLaw {
  code: string; // e.g. 'W1', 'W2', 'W3'
  title: string;
  rule: string;
}

export interface ParsedArcSections {
  sec1_foreshadowing: string;
  sec2_char_delta: string;
  sec3_beat_clusters: string[];
  sec4_map_and_laws: string[];
  // Section 6 V2 structured tables & fallback guarantee metadata
  foreshadowing_table?: V2ForeshadowingRow[];
  knowledge_matrix_table?: V2KnowledgeMatrixRow[];
  char_delta_list?: V2CharDeltaItem[];
  beat_cluster_table?: V2BeatClusterRow[];
  map_summary?: string;
  exclusive_laws?: V2ExclusiveLaw[];
  parser_fallback_used?: boolean;
  parse_warnings?: string[];
}

export interface ArcOutlineRecord {
  id: string;
  project_id: string;
  era: ArcEra;
  arc_code: string; // '03.', '05.1a', '05.1b', '100.'
  title: string;
  map_mode: ArcMapMode;
  status: ArcStatus;
  raw_md: string;
  parsed_sections: ParsedArcSections;
  updated_at: string;
}

// 6. chapters, codex_history, human_edit_diffs
export interface ChapterSceneItem {
  scene_no: number;
  title?: string;
  tone: ToneKey;
  codex_ids: string[];
  text: string;
}

export interface ChapterDeltaItem {
  id: string;
  entity_code: string;
  change_type: 'updated' | 'archived' | 'created' | 'foreshadow_closed';
  summary: string;
  after_state: string;
  applied: boolean;
}

export interface ChapterRecord {
  id: string;
  project_id: string;
  arc_code: string;
  chapter_num: number;
  title: string;
  status: ChapterStatus;
  outline_json: {
    pov_code: string;
    tone: ToneKey;
    premise: string;
    cliffhanger_goal: string;
    scene_cards: Array<{ scene_no: number; title: string; beat: string; codex_codes: string[] }>;
    ignored_lint_terms?: string[];
  };
  scenes_json: ChapterSceneItem[];
  ai_clean_draft: string; // Post-Step-6 AI output BEFORE human manual edit
  human_final_draft: string; // Active edited manuscript text
  summary_short: string; // <=120 words
  no_repeat_checklist: string;
  bridge_excerpt: string; // Exact last 200-250 words (code-calculated)
  delta_log: ChapterDeltaItem[];
  word_count: number;
  locked_at: string | null;
  /** Runtime-only flag: true when heavy body fields are deferred to save RAM. Never persisted. */
  body_deferred?: boolean;
}

export interface CodexHistoryRecord {
  id: string;
  project_id: string;
  chapter_num: number;
  entity_code: string;
  change_type: 'updated' | 'archived' | 'created' | 'foreshadow_closed';
  before_snapshot: Record<string, unknown> | null;
  after_snapshot: Record<string, unknown> | null;
  created_at: string;
}

export interface HumanEditDiffRecord {
  id: string;
  project_id: string;
  chapter_num: number;
  ai_text: string;
  human_text: string;
  retention_rate: number; // 0..100
  analyzed_in_batch_id: string | null;
  created_at: string;
}

// 7. backup_snapshots
export interface BackupSnapshotPayload {
  codex_entries: CodexEntry[];
  knowledge_matrix: KnowledgeMatrixEntry[];
  rpg_state: RpgStateRecord[];
  active_arc_outline: ArcOutlineRecord | null;
  chapter?: ChapterRecord | null;
  chapters?: ChapterRecord[];
  arc_outlines?: ArcOutlineRecord[];
  rule_docs?: RuleDocRecord[];
}

export interface BackupSnapshotCounts {
  codex: number;
  knowledge: number;
  rpg: number;
}

export interface BackupSnapshotRecord {
  id: string;
  project_id: string;
  trigger_reason: string; // e.g. 'pre_lockin_ch137', 'pre_upload_03', 'manual_backup'
  chapter_num: number | null;
  payload: BackupSnapshotPayload;
  created_at: string;
  /** Runtime-only flag: true when snapshot payload is deferred to save RAM. Never persisted. */
  payload_deferred?: boolean;
  /** Runtime-only counts extracted while scanning metadata via cursor. Never persisted. */
  payload_counts?: BackupSnapshotCounts;
}

export interface SyncProgress {
  stage: string;
  message: string;
  syncedCount: number;
  totalCount: number;
  error?: string;
}

export interface StudioDatabaseDump {
  projects: ProjectRecord[];
  rule_docs: RuleDocRecord[];
  codex_entries: CodexEntry[];
  knowledge_matrix: KnowledgeMatrixEntry[];
  rpg_state: RpgStateRecord[];
  arc_outlines: ArcOutlineRecord[];
  chapters: ChapterRecord[];
  codex_history: CodexHistoryRecord[];
  human_edit_diffs: HumanEditDiffRecord[];
  backup_snapshots: BackupSnapshotRecord[];
  pipeline_runs: import('./pipeline').PipelineRunRecord[];
  exported_at: string;
}
