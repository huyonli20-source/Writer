import type { AIProvider, ThinkingLevel, ToneKey } from './database';

export type PipelineStepKey =
  | 'step1_outline'
  | 'step2_outline_audit'
  | 'step3_draft'
  | 'step4_logic_audit'
  | 'step5_style_audit'
  | 'step6_patch'
  | 'step7_lockin';

export type PipelineRunMode = 'scene_by_scene' | 'full_chapter';

export type PipelineRunStatus = 'running' | 'paused_checkpoint' | 'completed' | 'failed';

export type PipelineCacheGroup = 'A' | 'B' | 'C' | 'D' | 'PURE_CODE';

export type CacheHitMode =
  | 'explicit'
  | 'implicit'
  | 'deepseek_disk'
  | 'openai_auto'
  | 'anthropic_ephemeral'
  | 'pure_code'
  | 'manual'
  | 'none';

// =========================================================================
// SECTION 5.2 — STRUCTURED JSON CONTRACTS FOR PIPELINE I/O
// =========================================================================

// Output of Step 1 & Step 2
export interface OutlineSpec {
  chapter_goal: string;
  guardrails: string[];
  chapter_laws: string[]; // <= 100 words total
  scenes: Array<{
    scene_no: number;
    tone_key: ToneKey;
    pov_code: string;
    codex_codes: string[];
    law_codes: string[];
    beats: Array<{
      speed: 'Trọng tâm' | 'Vừa' | 'Lướt'; // Max 2 'Trọng tâm' across chapter
      text: string;
    }>;
    scene_end_hook: string;
    scene_break?: boolean;
  }>; // <= 320 words total across 2-3 scenes
  vocab_hints?: string[]; // Optional 5-10 curated 00c terms from Step 1
  audit_notes?: string[]; // Populated in Step 2
}

// Step 2 patch operations applied directly by code onto the live OutlineSpec
export type OutlinePatchOp =
  | {
      op: 'replace_beat';
      scene_no: number;
      beat_idx: number;
      speed?: 'Trọng tâm' | 'Vừa' | 'Lướt';
      text: string;
    }
  | {
      op: 'add_beat';
      scene_no: number;
      beat_idx?: number;
      speed?: 'Trọng tâm' | 'Vừa' | 'Lướt';
      text: string;
    }
  | {
      op: 'remove_beat';
      scene_no: number;
      beat_idx: number;
    }
  | {
      op: 'update_hook';
      scene_no: number;
      scene_end_hook: string;
    }
  | {
      op: 'add_codex';
      scene_no: number;
      code: string;
    }
  | {
      op: 'add_law';
      scene_no: number;
      code: string;
    }
  | {
      op: 'add_guardrail';
      text: string;
    }
  | {
      op: 'add_chapter_law';
      text: string;
    };

export interface OutlineAuditPatchResponse {
  audit_notes?: string[];
  patches?: OutlinePatchOp[];
}

// Output of Step 4 (Logic Audit)
export interface LogicErrorCard {
  id: string; // e.g. "#L1"
  severity: 'C1' | 'C2' | 'C3';
  quote: string; // Exact substring in chapter text
  reason: string;
  action: 'DELETE' | 'REPLACE';
  replacement: string;
}

// Output of Step 5 Tier-2 (Semantic Style Audit + Author GU Audit)
export interface StyleErrorCard {
  id: string; // e.g. "#1"
  type: 'T2' | 'GU' | 'GỌN';
  quote: string; // Exact substring in chapter text
  reason: string;
  action: 'DELETE' | 'REPLACE';
  replacement: string;
}

// Output of Step 7 (Lock-in Delta Extraction)
export interface LockinDelta {
  summary_short: string; // <= 120 words
  no_repeat_checklist: string;
  bridge_excerpt: string; // COMPUTED BY CODE: exact last 200-250 words snapped to paragraph boundary
  inworld_date?: string;
  new_year_age_bump?: boolean;
  rpg_delta: {
    age?: number;
    age_delta?: number;
    realm?: string;
    lilith_tier?: number;
    stat_changes?: Record<string, number>;
    skill_updates?: Array<{ name: string; level?: number; progress?: number; max?: boolean }>;
    techniques_add?: string[];
    traits_add?: string[];
    currency_delta?: Partial<{ gold: number; silver: number; copper: number; contribution: number }>;
    inventory_add?: Array<{ name: string; qty: string; location: string }>;
    inventory_remove?: string[];
    evidence_quotes?: string[];
    verified_in_draft?: boolean;
  };
  codex_updates: Array<{
    code: string;
    action: 'update' | 'create' | 'dormant' | 'archive';
    current_state?: string; // 1-2 present-tense sentences ONLY
    name?: string;
    category?: string;
    one_line_index?: string;
    public_layer?: string;
    secret_layer?: string;
    voice_speech?: string;
    evidence_quote?: string;
    verified_in_draft?: boolean;
    resolved_from_code?: string;
  }>;
  knowledge_updates: Array<{
    secret_code: string;
    fact_summary?: string;
    learned_by_entity: string;
    since_chapter: number;
    note?: string;
    evidence_quote?: string;
    verified_in_draft?: boolean;
  }>;
  foreshadowing_updates: Array<{
    code: string; // F-xxx
    status: 'open' | 'progressed' | 'closed';
    note: string;
    evidence_quote?: string;
    verified_in_draft?: boolean;
  }>;
  arc_03_marks: Array<{
    cluster_id: string;
    new_status: string; // e.g. "[ĐANG CHẠY - Xong Ch.138]" or "[ĐÃ XONG - Ch.137-138]"
    evidence_quote?: string;
    verified_in_draft?: boolean;
  }>;
  milestone_alerts: string[]; // Triggers if 00a. upgrade is needed
}

// Step 6 Hard Patch tracking (soft-green highlights + per-span Undo)
export interface AppliedHardPatchSpan {
  id: string;
  source: 'tier1_00d' | 'logic_c1';
  ruleCode: string;
  before: string;
  after: string;
  start: number;
  end: number;
  contextBefore?: string;
  contextAfter?: string;
  undone?: boolean;
}

// Step 6 Interactive Soft Fixes (GỌN, GU, and C2/C3 cards with Accept/Reject)
export interface InteractiveSoftFixCard {
  id: string;
  source: 'logic_c2_c3' | 'style_t2_gon';
  badge: 'C2' | 'C3' | 'T2' | 'GU' | 'GỌN';
  quote: string;
  reason: string;
  action: 'DELETE' | 'REPLACE';
  replacement: string;
  status: 'pending' | 'accepted' | 'rejected';
}

export interface PipelineStepLog {
  step: PipelineStepKey;
  provider: AIProvider | 'pure_code' | 'manual_paste';
  model: string;
  thinking: ThinkingLevel;
  input_tokens: number;
  cached_tokens: number;
  cache_hit_pct: number;
  cache_mode?: CacheHitMode;
  output_tokens: number;
  est_cost_usd: number;
  token_source?: 'api' | 'estimated';
  duration_ms: number;
  completed_at: string;
}

export interface PipelineCheckpointData {
  step_outputs: Partial<Record<PipelineStepKey, string>>;
  step_thinking?: Partial<Record<PipelineStepKey, string>>;
  step_statuses: Record<PipelineStepKey, 'pending' | 'running' | 'completed' | 'failed'>;
  step_errors?: Partial<Record<PipelineStepKey, string>>;
  selected_codex_codes?: string[];
  pinned_codex_codes?: string[];
  excluded_codex_codes?: string[];
  selected_cluster_id?: string;
  active_scene_no?: number;
  // Section 5 structured artifacts
  outline_spec?: OutlineSpec;
  alias_detected_codes?: string[];
  scene_drafts?: Record<number, string>;
  logic_cards?: LogicErrorCard[];
  style_cards?: StyleErrorCard[];
  applied_hard_patches?: AppliedHardPatchSpan[];
  pre_patch_draft?: string;
  pre_patch_spans?: AppliedHardPatchSpan[];
  soft_fix_cards?: InteractiveSoftFixCard[];
  lockin_delta?: LockinDelta;
  awaiting_checkpoint?: 'checkpoint1_outline' | 'checkpoint2_lockin' | null;
}

export interface PipelineRunRecord {
  id: string;
  project_id: string;
  chapter_num: number;
  mode: PipelineRunMode;
  status: PipelineRunStatus;
  current_step: PipelineStepKey;
  checkpoint_data: PipelineCheckpointData;
  step_logs: PipelineStepLog[];
  updated_at: string;
}

export type CodexScanMatchReason = 'pinned' | 'always' | 'direct' | 'linked' | 'outline';

export interface CodexScanMatchItem {
  code: string;
  name: string;
  category: string;
  reason: CodexScanMatchReason;
  matchedTerm?: string;
  linkedFrom?: string;
  estimatedTokens: number;
}

export interface CodexScanTrace {
  items: CodexScanMatchItem[];
  droppedByBudget: string[];
  excludedCodes: string[];
  totalEstimatedTokens: number;
  budgetTokens: number;
}

export interface FogOfWarEntityResult {
  entityCode: string;
  entityName: string;
  publicLayer: string;
  voiceSpeech: string;
  currentState: string;
  secretIncluded: boolean;
  secretLayerText: string | null;
  knownTag: string | null;
  strippedSecretCodes: string[];
}

export interface FogOfWarReport {
  povCode: string;
  presentEntities: string[];
  entityBlocks: FogOfWarEntityResult[];
  knownTagged: Array<{ entityCode: string; secretCode: string; sinceChapter: number }>;
  strippedSecrets: Array<{ entityCode: string; secretCode: string; factSummary: string }>;
  hardGuardrails: string[];
  raoChanLines: string[];
}

export interface CompiledPromptLayers {
  cacheGroup: PipelineCacheGroup;
  cacheGroupLabel: string;
  layer1FrozenCachePrefix: string;
  sharedContextPrefix: string;
  layer2RoleOrTone: string;
  layer3SurgicalDynamicPayload: string;
  hardFirewallBlocked: string[];
  fogOfWarReport: FogOfWarReport;
  scannerTrace?: CodexScanTrace;
  prefixCacheKey: string;
  prefixHash: string;
  estimatedLayer1Tokens: number;
  estimatedLayer2Tokens: number;
  estimatedLayer3Tokens: number;
  estimatedPrefixTokens: number;
  geminiExplicitCacheEligible: boolean;
  deepseekCacheBlocks: number;
  activeClusterId?: string;
  availableClusters?: Array<{ id: string; label: string; status?: string }>;
  fullPromptText: string;
}
