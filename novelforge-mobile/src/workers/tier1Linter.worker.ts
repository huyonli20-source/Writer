/// <reference lib="webworker" />
import { runTier1Lint } from '../engines/tier1Linter';
import type { RuleDocRecord, ToneKey } from '../types/database';
import type { Tier1LintReport } from '../types/linter';

export interface Tier1LintWorkerRequest {
  requestId: number;
  text: string;
  ruleDocs: RuleDocRecord[];
  toneKey?: ToneKey;
  options?: Parameters<typeof runTier1Lint>[3];
}

export type Tier1LintWorkerResponse =
  | { requestId: number; report: Tier1LintReport }
  | { requestId: number; error: string };

const ctx: DedicatedWorkerGlobalScope = self as unknown as DedicatedWorkerGlobalScope;

ctx.onmessage = (event: MessageEvent<Tier1LintWorkerRequest>) => {
  const { requestId, text, ruleDocs, toneKey, options } = event.data;
  try {
    const report = runTier1Lint(text, ruleDocs, toneKey, options);
    const response: Tier1LintWorkerResponse = { requestId, report };
    ctx.postMessage(response);
  } catch (err) {
    const response: Tier1LintWorkerResponse = {
      requestId,
      error: err instanceof Error ? err.message : 'Tier1 lint worker failed.',
    };
    ctx.postMessage(response);
  }
};
