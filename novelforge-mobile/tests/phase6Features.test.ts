import assert from 'node:assert/strict';
import test from 'node:test';
import {
  aggregateAiTelemetry,
  formatCompactTokens,
  type ExtraAiTelemetryEntry,
} from '../src/utils/aiTelemetryStats';
import {
  buildDocxBytes,
  buildEpubBytes,
  buildMarkdownExport,
  buildTxtExport,
  crc32,
  createZipBytes,
  utf8Bytes,
} from '../src/utils/exportStudio';
import {
  computeWritingStreakSummary,
  createEmptyWritingStreakStore,
  getLocalDateKey,
  recordWordsDelta,
  setDailyWordGoal,
} from '../src/utils/writingStreak';
import type { PipelineRunRecord, PipelineStepLog } from '../src/types/pipeline';

function makeLog(overrides: Partial<PipelineStepLog>): PipelineStepLog {
  return {
    step: overrides.step ?? 'step3_draft',
    provider: overrides.provider ?? 'deepseek',
    model: overrides.model ?? 'deepseek-flash',
    thinking: overrides.thinking ?? 'off',
    input_tokens: overrides.input_tokens ?? 1000,
    cached_tokens: overrides.cached_tokens ?? 800,
    cache_hit_pct: overrides.cache_hit_pct ?? 80,
    cache_mode: overrides.cache_mode ?? 'deepseek_disk',
    output_tokens: overrides.output_tokens ?? 500,
    est_cost_usd: overrides.est_cost_usd ?? 0.002,
    duration_ms: overrides.duration_ms ?? 1200,
    completed_at: overrides.completed_at ?? new Date().toISOString(),
  };
}

function makeRun(
  projectId: string,
  chapterNum: number,
  stepLogs: PipelineStepLog[],
): PipelineRunRecord {
  return {
    id: `run-${chapterNum}`,
    project_id: projectId,
    chapter_num: chapterNum,
    mode: 'scene_by_scene',
    status: 'completed',
    current_step: 'step7_lockin',
    checkpoint_data: {
      step_statuses: {
        step1_outline: 'pending',
        step2_outline_audit: 'pending',
        step3_draft: 'pending',
        step4_logic_audit: 'pending',
        step5_style_audit: 'pending',
        step6_patch: 'pending',
        step7_lockin: 'pending',
      },
      step_outputs: {},
      logic_cards: [],
      style_cards: [],
      applied_hard_patches: [],
      soft_fix_cards: [],
      awaiting_checkpoint: null,
    },
    step_logs: stepLogs,
    updated_at: new Date().toISOString(),
  };
}

test('writingStreak uses local YYYY-MM-DD, clamps goals, and computes current/longest/7-day summary', () => {
  const localNow = new Date(2027, 0, 15, 0, 30, 0); // 00:30 local time (would be prev day in UTC+7 if using toISOString)
  assert.equal(getLocalDateKey(localNow), '2027-01-15');

  let store = createEmptyWritingStreakStore();
  store = setDailyWordGoal(50, store);
  assert.equal(store.dailyGoal, 200);
  store = setDailyWordGoal(50000, store);
  assert.equal(store.dailyGoal, 20000);
  store = setDailyWordGoal(1000, store);
  assert.equal(store.dailyGoal, 1000);

  // Record ignores non-positive deltas
  store = recordWordsDelta(-100, localNow, store);
  store = recordWordsDelta(0, localNow, store);
  assert.deepEqual(store.days, {});

  // Build historical streak: 3-day streak ending Jan 10, then 2-day streak ending yesterday (Jan 14)
  store = recordWordsDelta(400, new Date(2027, 0, 8), store);
  store = recordWordsDelta(1200, new Date(2027, 0, 9), store);
  store = recordWordsDelta(500, new Date(2027, 0, 10), store);
  store = recordWordsDelta(600, new Date(2027, 0, 13), store);
  store = recordWordsDelta(1100, new Date(2027, 0, 14), store);

  // Before writing today, currentStreak stays alive from yesterday (2 days)
  const beforeToday = computeWritingStreakSummary(store, localNow);
  assert.equal(beforeToday.currentStreak, 2);
  assert.equal(beforeToday.longestStreak, 3);
  assert.equal(beforeToday.todayWords, 0);
  assert.equal(beforeToday.last7Days.length, 7);
  assert.equal(beforeToday.last7Days[6].dateKey, '2027-01-15');
  assert.equal(beforeToday.last7Days[5].metGoal, true); // Jan 14 has 1100 >= 1000

  // Write today -> currentStreak becomes 3
  store = recordWordsDelta(1000, localNow, store);
  const afterToday = computeWritingStreakSummary(store, localNow);
  assert.equal(afterToday.currentStreak, 3);
  assert.equal(afterToday.longestStreak, 3);
  assert.equal(afterToday.todayWords, 1000);
  assert.equal(afterToday.todayPct, 100);
  assert.equal(afterToday.last7Days[6].metGoal, true);
});

test('aiTelemetryStats aggregates chapter/month buckets and excludes pure_code and manual_paste', () => {
  const now = new Date(2027, 4, 20, 12, 0, 0); // May 2027
  const mayIso = new Date(2027, 4, 10, 9, 0, 0).toISOString();
  const aprilIso = new Date(2027, 3, 25, 9, 0, 0).toISOString();

  const runs: PipelineRunRecord[] = [
    makeRun('proj-a', 5, [
      makeLog({
        step: 'step3_draft',
        input_tokens: 2000,
        cached_tokens: 1600,
        output_tokens: 800,
        est_cost_usd: 0.01,
        completed_at: mayIso,
      }),
      makeLog({
        step: 'step6_patch',
        provider: 'pure_code',
        cache_mode: 'pure_code',
        input_tokens: 0,
        cached_tokens: 0,
        output_tokens: 0,
        est_cost_usd: 0,
        completed_at: mayIso,
      }),
      makeLog({
        step: 'step1_outline',
        cache_mode: 'manual',
        input_tokens: 9999,
        cached_tokens: 0,
        output_tokens: 999,
        est_cost_usd: 0,
        completed_at: mayIso,
      }),
    ]),
    makeRun('proj-a', 4, [
      makeLog({
        step: 'step3_draft',
        input_tokens: 1000,
        cached_tokens: 200,
        output_tokens: 400,
        est_cost_usd: 0.005,
        completed_at: aprilIso,
      }),
    ]),
    makeRun('proj-other', 5, [
      makeLog({
        input_tokens: 5000,
        cached_tokens: 5000,
        output_tokens: 1000,
        est_cost_usd: 0.5,
        completed_at: mayIso,
      }),
    ]),
  ];

  const extraLogs: ExtraAiTelemetryEntry[] = [
    {
      projectId: 'proj-a',
      chapterNum: 5,
      log: makeLog({
        step: 'inline_quick_edit' as PipelineStepLog['step'],
        input_tokens: 1000,
        cached_tokens: 800,
        output_tokens: 200,
        est_cost_usd: 0.002,
        completed_at: mayIso,
      }),
    },
  ];

  const summary = aggregateAiTelemetry({
    pipelineRuns: runs,
    extraLogs,
    projectId: 'proj-a',
    currentChapterNum: 5,
    now,
  });

  assert.equal(summary.monthLabel, '05/2027');
  assert.equal(summary.chapter.callCount, 2); // step3_draft + inline_quick_edit (pure_code & manual_paste excluded)
  assert.equal(summary.chapter.inputTokens, 3000);
  assert.equal(summary.chapter.cachedTokens, 2400);
  assert.equal(summary.chapter.outputTokens, 1000);
  assert.equal(summary.chapter.cacheHitPct, 80);
  assert.equal(summary.chapter.costUsd, 0.012);

  // Month includes only May (excludes April Ch.4 & other project)
  assert.equal(summary.month.callCount, 2);
  assert.equal(summary.month.inputTokens, 3000);

  assert.equal(formatCompactTokens(850), '850');
  assert.equal(formatCompactTokens(1500), '1,5k');
  assert.equal(formatCompactTokens(25000), '25k');
  assert.equal(formatCompactTokens(1_500_000), '1,5M');
});

test('crc32 and createZipBytes produce valid PKWARE Store ZIP structure with UTF-8 flag', () => {
  assert.equal(crc32(utf8Bytes('123456789')), 0xcbf43926);

  const zip = createZipBytes([
    { name: 'hello.txt', data: utf8Bytes('Xin chào NovelForge') },
    { name: 'dir/ch-001.xhtml', data: utf8Bytes('<p>Nội dung</p>') },
  ]);

  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  // Local file header signature
  assert.equal(view.getUint32(0, true), 0x04034b50);
  // UTF-8 general purpose bit flag
  assert.equal(view.getUint16(6, true), 0x0800);
  // Store compression method = 0
  assert.equal(view.getUint16(8, true), 0);

  // End of central directory at end - 22
  const eocdOffset = zip.length - 22;
  assert.equal(view.getUint32(eocdOffset, true), 0x06054b50);
  assert.equal(view.getUint16(eocdOffset + 10, true), 2); // total entries = 2
});

test('exportStudio builds valid TXT, MD, EPUB 3 (uncompressed mimetype first), and DOCX with XML escaping', () => {
  const input = {
    bookTitle: 'Truyện & Thử <Nghiệm>',
    authorLabel: 'Tác giả A',
    chapters: [
      {
        chapter_num: 1,
        title: 'Khởi "đầu"',
        content: 'Dòng đầu <an toàn> & bình yên.\n\n***\n\nDòng sau \'ngắt cảnh\'.',
      },
      {
        chapter_num: 2,
        title: 'Chương hai',
        content: 'Nội dung chương hai.',
      },
    ],
  };

  const txt = buildTxtExport(input);
  assert.match(txt, /Truyện & Thử <Nghiệm>/);
  assert.match(txt, /Chương 1: Khởi "đầu"/);
  assert.match(txt, /Chương 2: Chương hai/);

  const md = buildMarkdownExport(input);
  assert.match(md, /^# Truyện & Thử <Nghiệm>/);
  assert.match(md, /## Chương 1: Khởi "đầu"/);

  // EPUB 3 verification
  const epubBytes = buildEpubBytes(input);
  const epubText = new TextDecoder().decode(epubBytes);
  const epubView = new DataView(epubBytes.buffer, epubBytes.byteOffset, epubBytes.byteLength);
  // First entry must be uncompressed `mimetype` = `application/epub+zip`
  assert.equal(epubView.getUint32(0, true), 0x04034b50);
  assert.equal(epubView.getUint16(8, true), 0);
  const firstNameLen = epubView.getUint16(26, true);
  const firstName = new TextDecoder().decode(epubBytes.slice(30, 30 + firstNameLen));
  const firstDataLen = epubView.getUint32(18, true);
  const firstData = new TextDecoder().decode(
    epubBytes.slice(30 + firstNameLen, 30 + firstNameLen + firstDataLen),
  );
  assert.equal(firstName, 'mimetype');
  assert.equal(firstData, 'application/epub+zip');

  assert.ok(epubText.includes('META-INF/container.xml'));
  assert.ok(epubText.includes('OEBPS/content.opf'));
  assert.ok(epubText.includes('OEBPS/nav.xhtml'));
  assert.ok(epubText.includes('OEBPS/toc.ncx'));
  assert.ok(epubText.includes('<dc:language>vi</dc:language>'));
  assert.ok(epubText.includes('&lt;an toàn&gt; &amp; bình yên.'));
  assert.ok(epubText.includes('&apos;ngắt cảnh&apos;'));
  assert.ok(epubText.includes('<hr class="scene-break"/>'));

  // DOCX verification
  const docxBytes = buildDocxBytes(input);
  const docxText = new TextDecoder().decode(docxBytes);
  assert.ok(docxText.includes('[Content_Types].xml'));
  assert.ok(docxText.includes('_rels/.rels'));
  assert.ok(docxText.includes('word/_rels/document.xml.rels'));
  assert.ok(docxText.includes('word/styles.xml'));
  assert.ok(docxText.includes('word/document.xml'));
  assert.ok(docxText.includes('<w:t xml:space="preserve">Dòng đầu &lt;an toàn&gt; &amp; bình yên.</w:t>'));
  assert.ok(docxText.includes('<w:br w:type="page"/>'));
});

test('exportStudio strips invalid XML 1.0 control chars in escapeXml, EPUB, and DOCX', async () => {
  const { escapeXml } = await import('../src/utils/exportStudio');
  assert.equal(escapeXml('A\u0000B\u000BC\u000CD & <E>'), 'ABCD &amp; &lt;E&gt;');

  const input = {
    bookTitle: 'Sách\u0000 Sạch',
    authorLabel: 'Tác\u000B giả',
    chapters: [
      {
        chapter_num: 1,
        title: 'Khởi\u000C đầu',
        content: 'Dòng\u0000 một\u000B hai\u000C ba.',
      },
      {
        chapter_num: 2,
        title: 'Tiếp nối',
        content: 'Nội dung chương hai.',
      },
    ],
  };

  const epubText = new TextDecoder().decode(buildEpubBytes(input));
  const docxText = new TextDecoder().decode(buildDocxBytes(input));
  assert.ok(epubText.includes('Sách Sạch'));
  assert.ok(epubText.includes('Tác giả'));
  assert.ok(epubText.includes('Khởi đầu'));
  assert.ok(epubText.includes('Dòng một hai ba.'));
  assert.ok(docxText.includes('Sách Sạch'));
  assert.ok(docxText.includes('Tác giả'));
  assert.ok(docxText.includes('Khởi đầu'));
  assert.ok(docxText.includes('Dòng một hai ba.'));
  assert.ok(!epubText.includes('Dòng\u0000') && !epubText.includes('một\u000B') && !epubText.includes('hai\u000C'));
  assert.ok(!docxText.includes('Dòng\u0000') && !docxText.includes('một\u000B') && !docxText.includes('hai\u000C'));
});
