import { useEffect, useMemo, useRef, useState } from 'react';
import { countWords, runTier1Lint } from '../engines/tier1Linter';
import type { RuleDocRecord, ToneKey } from '../types/database';
import type { Tier1LintReport } from '../types/linter';
import type { Tier1LintWorkerRequest, Tier1LintWorkerResponse } from '../workers/tier1Linter.worker';

export type Tier1LintOptions = Parameters<typeof runTier1Lint>[3];

function createEmptyReport(wordCount: number): Tier1LintReport {
  return {
    matches: [],
    clicheCounts: [],
    sceneClicheAlerts: [],
    errorCount: 0,
    warningCount: 0,
    styleCount: 0,
    wordCount,
    scannedAt: new Date().toISOString(),
  };
}

/**
 * Offloads `runTier1Lint` to a dedicated ES module Web Worker with:
 * - requestId race-condition guard (stale results ignored)
 * - safe synchronous fallback when Worker is unavailable or errors
 * - immediate `wordCount` sync via `countWords(text)` to prevent flashing 0 words
 */
export function useTier1LintWorker(
  text: string,
  ruleDocs: RuleDocRecord[],
  toneKey?: ToneKey,
  options?: Tier1LintOptions,
  chapterId?: string,
): Tier1LintReport {
  const enableSystemBracketLint = options?.enableSystemBracketLint;
  const ignoredTerms = options?.ignoredTerms;
  const disabledTerms = options?.disabledTerms;

  const stableOptions = useMemo<Tier1LintOptions>(
    () => ({
      enableSystemBracketLint,
      ignoredTerms,
      disabledTerms,
    }),
    [enableSystemBracketLint, ignoredTerms, disabledTerms],
  );

  const liveWordCount = useMemo(() => countWords(text), [text]);
  const [fallbackSync, setFallbackSync] = useState<boolean>(
    () => typeof Worker === 'undefined',
  );
  const [workerResult, setWorkerResult] = useState<{
    chapterId?: string;
    report: Tier1LintReport;
  } | null>(null);

  const workerRef = useRef<Worker | null>(null);
  const latestRequestIdRef = useRef(0);
  const latestInputRef = useRef({
    text,
    ruleDocs,
    toneKey,
    options: stableOptions,
    chapterId,
  });
  latestInputRef.current = {
    text,
    ruleDocs,
    toneKey,
    options: stableOptions,
    chapterId,
  };

  useEffect(() => {
    if (typeof Worker === 'undefined') {
      setFallbackSync(true);
      return;
    }

    let worker: Worker | null = null;
    try {
      worker = new Worker(new URL('../workers/tier1Linter.worker.ts', import.meta.url), {
        type: 'module',
      });
    } catch {
      setFallbackSync(true);
      return;
    }

    workerRef.current = worker;

    worker.onmessage = (event: MessageEvent<Tier1LintWorkerResponse>) => {
      const data = event.data;
      if (!data || data.requestId !== latestRequestIdRef.current) {
        return;
      }
      if ('error' in data) {
        const cur = latestInputRef.current;
        try {
          const syncReport = runTier1Lint(cur.text, cur.ruleDocs, cur.toneKey, cur.options);
          setWorkerResult({ chapterId: cur.chapterId, report: syncReport });
        } catch {
          // Keep previous report on unexpected error
        }
        return;
      }
      setWorkerResult({ chapterId: latestInputRef.current.chapterId, report: data.report });
    };

    worker.onerror = () => {
      setFallbackSync(true);
      worker?.terminate();
      if (workerRef.current === worker) {
        workerRef.current = null;
      }
    };

    return () => {
      worker?.terminate();
      if (workerRef.current === worker) {
        workerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (fallbackSync) return;
    const worker = workerRef.current;
    if (!worker) return;
    const requestId = ++latestRequestIdRef.current;
    const payload: Tier1LintWorkerRequest = {
      requestId,
      text,
      ruleDocs,
      toneKey,
      options: stableOptions,
    };
    try {
      worker.postMessage(payload);
    } catch {
      setFallbackSync(true);
    }
  }, [fallbackSync, text, ruleDocs, toneKey, stableOptions, chapterId]);

  const syncFallbackReport = useMemo(() => {
    if (!fallbackSync) return null;
    return runTier1Lint(text, ruleDocs, toneKey, stableOptions);
  }, [fallbackSync, text, ruleDocs, toneKey, stableOptions]);

  return useMemo(() => {
    if (fallbackSync && syncFallbackReport) {
      return {
        ...syncFallbackReport,
        wordCount: liveWordCount,
      };
    }
    if (workerResult && workerResult.chapterId === chapterId) {
      return {
        ...workerResult.report,
        wordCount: liveWordCount,
      };
    }
    return createEmptyReport(liveWordCount);
  }, [fallbackSync, syncFallbackReport, workerResult, chapterId, liveWordCount]);
}
