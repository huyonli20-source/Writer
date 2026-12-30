import type { RuleDocKey, ToneKey } from './database';

export type LintSeverity = 'error' | 'warning' | 'style';

export interface LintMatch {
  id: string;
  ruleId: string;
  ruleCode: string;
  label: string;
  matchedText: string;
  start: number;
  end: number;
  severity: LintSeverity;
  note: string;
  suggestions: string[];
  replacementCode?: string;
  manualOnly?: boolean;
}

export interface ClicheCount {
  label: string;
  ruleCode: string;
  count: number;
  limit: number;
  exceeded: boolean;
}

export interface SceneClicheAlert {
  sceneNo: number;
  term: string;
  count: number;
  limit: number;
}

export interface AdjacentRepeatAlert {
  sceneNo: number;
  term: string;
  sentenceSnippet: string;
}

export interface Tier1LintReport {
  matches: LintMatch[];
  clicheCounts: ClicheCount[];
  sceneClicheAlerts: SceneClicheAlert[];
  adjacentRepeatAlerts?: AdjacentRepeatAlert[];
  errorCount: number;
  warningCount: number;
  styleCount: number;
  wordCount: number;
  scannedAt: string;
}

export interface DeadlockIssue {
  id: string;
  severity: 'critical' | 'warning';
  type: '00c_triggers_00d' | 'tone_collision' | 'duplicate_pattern';
  sourceRule: string;
  targetRule: string;
  sourceDocKey?: RuleDocKey;
  matchedText?: string;
  toneScope?: ToneKey;
  sourceLine?: number;
  sourceExcerpt?: string;
  targetLine?: number;
  targetExcerpt?: string;
  summary: string;
  recommendation: string;
}

export interface DeadlockReport {
  passed: boolean;
  checkedRules: number;
  issues: DeadlockIssue[];
  checkedAt: string;
}

export interface PatchOperation {
  matchId: string;
  ruleCode: string;
  start: number;
  end: number;
  before: string;
  after: string;
}

export interface PatchResult {
  patchedText: string;
  appliedCount: number;
  operations: PatchOperation[];
}
