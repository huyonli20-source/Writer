import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { describe, it } from 'node:test';
import { estimateTokensAccurate } from '../src/utils/tokenCounter';
import {
  parseInlineRuns,
  parseMarkdownToSections,
  replaceSectionLines,
  stripMarkdownToPlainText,
  unescapeDriveMarkdown,
} from '../src/utils/cleanMarkdown';
import {
  applyReplaceOnProjectData,
  searchAcrossProjects,
  searchInProjectData,
} from '../src/engines/globalSearchEngine';
import {
  applyAllSoftFixCards,
  applyDeterministicPatches,
  applyHardFixesWithTracking,
  applyOutlinePatches,
  applySinglePatch,
  applySoftFixCard,
  buildSoftFixCards,
  scanAliasesInOutline,
  undoHardPatchSpan,
} from '../src/engines/codePatcher';
import {
  compileThreeLayerContext,
  runFogOfWarPreProcessor,
  sha256Hex8,
  splitArcStaticAndProgress,
} from '../src/engines/contextCompiler';
import {
  getCodexScanConfig,
  matchTermWithBoundaries,
  scanCodexContext,
} from '../src/engines/codexScanner';
import {
  createDefaultLockinSelection,
  filterLockinDeltaBySelection,
  hasRpgDeltaChanges,
  verifyAndNormalizeLockinDelta,
  verifyQuoteInDraft,
} from '../src/engines/extractionVerifier';
import {
  computeCodexMentions,
  getBidirectionalLinks,
  getCodexProgressions,
  resolveEntryStateAtChapter,
} from '../src/engines/codexGraph';
import {
  diffCodexImportItems,
  extractCodexWithAI,
  resolveCheapIngestionSlot,
} from '../src/engines/hybridIngestion';
import { estimateStepCostUsd, formatVnd, invokeAIProxy } from '../src/engines/aiClient';
import { estimateProxyCostUsd, sanitizeCustomModelId } from '../src/utils/aiProxyShared';
import {
  classifyDriveFileName,
  extractDriveFolderId,
  isDriveBridgeConfigured,
  listDriveFiles,
  readBatchDriveDocs,
  readDriveDocMarkdown,
  resolveDriveSyncMode,
  saveDriveBackup,
  setGoogleDriveSession,
  signOutGoogleDrive,
} from '../src/engines/driveSyncClient';
import {
  analyzeImportCoverage,
  diffChapterImport,
  parseChaptersFromFiles,
  parseChaptersFromSingleText,
} from '../src/engines/chapterImportParser';
import { formatForPublish } from '../src/utils/publishFormat';
import {
  computeBridgeExcerpt,
  computeRetentionRate,
  countWords,
  runTier1Lint,
} from '../src/engines/tier1Linter';
import {
  executeAIProxy,
  isPinConfigured,
  onRequestGet as aiProxyGet,
  onRequestPost as aiProxyPost,
  verifyAppPin,
} from '../functions/api/ai-proxy';
import { onRequestPost as workerPost } from '../functions/api/pipeline-worker';
import {
  isAllowedAppsScriptUrl,
  onRequestGet as driveSyncGet,
  onRequestPost as driveSyncPost,
} from '../functions/api/drive-sync';
import { MOCK_STUDIO_FIXTURE } from './mockFixture';
import type { ArcOutlineRecord, ChapterRecord, RuleDocRecord } from '../src/types/database';
import type { LintMatch } from '../src/types/linter';
import {
  MERGED_SCENE_SENTINEL,
  analyzeMatrixCacheContinuity,
  bumpVietnameseAgeInText,
  commitAtomicLockinDelta,
  commitExternalStepOutput,
  createPipelineRun,
  executePipelineStep,
  extractJsonFromOutput,
  getStepSlot,
  groupContiguousScenesByTone,
} from '../src/engines/pipelineEngine';
import { DEFAULT_APP_SKILL_TEMPLATES } from '../src/storage/defaultAppSkills';
import {
  compileStructuredRulesForDoc,
  extractRelevant00bBranches,
  extractSemantic00dMarkdown,
  parse00bMarkdownToLawItems,
  parse00cMarkdownToRules,
  parse00dMarkdownToRules,
  splitIntoGranularBranches,
  stripGemWorkflowMeta,
} from '../src/engines/ruleDocParser';
import { buildInlineQuickEditPrompt } from '../src/engines/inlineQuickEdit';
import {
  applyArc03StatusMarks,
  buildSection1SyncPayload,
  exportV2ArcMarkdown,
  parseV2ArcMarkdown,
} from '../src/engines/markdownArcParser';
import { parseHotProfile01Markdown } from '../src/engines/codex01Parser';
import { runDeadlockTest } from '../src/engines/deadlockTester';
import { compileMaintenancePrompt, resolveMaintenanceSlot } from '../src/engines/maintenanceEngine';
import { buildDefaultSkillRuleDocs } from '../src/storage/defaultAppSkills';
import { DEEPSEEK_OPTIMAL_MATRIX } from '../src/storage/pipelineMeta';
import type { StorageAdapter } from '../src/storage/StorageAdapter';
import type { LockinDelta, LogicErrorCard, OutlineSpec, StyleErrorCard } from '../src/types/pipeline';
import {
  DRAFT_RESCUE_STORAGE_KEY,
  readDraftRescueMap,
  recoverChaptersFromRescue,
  removeDraftRescue,
  upsertDraftRescue,
} from '../src/hooks/useChapterAutoSave';
import {
  FREE_CHAT_STORAGE_KEY,
  MAX_MESSAGES_PER_PROJECT,
  loadProjectFreeChat,
  readFreeChatStore,
  removeProjectFreeChat,
  resolveRetryTarget,
  sanitizeMessagesForStorage,
  writeProjectFreeChat,
  type FreeChatMessage,
} from '../src/hooks/useFreeChat';
import {
  DEFAULT_CHAPTER_PREMISE,
  findTextOccurrences,
  getWordGoalStatus,
  mergeChapterPremise,
  replaceAllOccurrences,
  replaceOccurrenceAt,
} from '../src/utils/editorHelpers';

function cloneSeed() {
  return structuredClone(MOCK_STUDIO_FIXTURE);
}

function makeSyntheticRules(): RuleDocRecord[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'rule-00d',
      project_id: MOCK_STUDIO_FIXTURE.projects[0].id,
      doc_key: '00d',
      title: 'Blacklist Rules',
      content_md: 'Quy tắc chặn từ sáo.',
      structured_json: [
        {
          id: 'd-err-overlap',
          code: '00d.01',
          label: 'Cụm cấm mạnh',
          pattern: 'hít một hơi thật sâu',
          flags: 'gi',
          severity: 'error',
          note: 'Cấm sáo ngữ mạnh.',
          replacements: [],
        },
        {
          id: 'd-warn-subset',
          code: '00d.02',
          label: 'Cụm con chồng lấn',
          pattern: 'hơi thật sâu',
          flags: 'gi',
          severity: 'warning',
          note: 'Cụm con bị overlap.',
          replacements: ['nhịp chậm'],
        },
        {
          id: 'd-style-dot',
          code: '00d.03',
          label: 'Từ đệm nhẹ',
          pattern: 'đột nhiên',
          flags: 'gi',
          severity: 'style',
          note: 'Hạn chế từ đệm.',
          replacements: ['bất ngờ'],
        },
      ],
      updated_at: now,
    },
    {
      id: 'rule-00c',
      project_id: MOCK_STUDIO_FIXTURE.projects[0].id,
      doc_key: '00c',
      title: 'Replacement Rules',
      content_md: 'Bảng thay thế.',
      structured_json: [
        {
          id: 'c-01',
          code: '00c.01',
          label: 'Cụm cấm mạnh',
          pattern: 'hít một hơi thật sâu',
          flags: 'gi',
          severity: 'error',
          note: 'Thay thế ngắn gọn.',
          replacements: ['hãm nhịp thở'],
        },
      ],
      updated_at: now,
    },
  ];
}

describe('tier1Linter', () => {
  it('matches 00d rules, merges 00c suggestions, and resolves overlaps by severity', () => {
    const rules = makeSyntheticRules();
    const text = 'Ryan hít một hơi thật sâu rồi đột nhiên lùi lại.';
    const report = runTier1Lint(text, rules);

    assert.equal(report.matches.length, 2);
    assert.equal(report.errorCount, 1);
    assert.equal(report.warningCount, 0);
    assert.equal(report.styleCount, 1);
    assert.equal(report.matches[0].ruleCode, '00d.01');
    assert.deepEqual(report.matches[0].suggestions, ['hãm nhịp thở']);
    assert.equal(report.matches[1].ruleCode, '00d.03');
    assert.equal(report.wordCount, countWords(text));
  });

  it('triggers sceneClicheAlerts only when a cliché exceeds 2 occurrences within a single scene', () => {
    const rules = makeSyntheticRules();

    const okText = [
      'Ryan khẽ gật đầu. Mia khẽ bước qua bàn.',
      '***',
      'Julia khẽ lật hồ sơ. Lilith khẽ nhếch môi.',
    ].join('\n');
    const okReport = runTier1Lint(okText, rules);
    assert.equal(okReport.sceneClicheAlerts.length, 0);

    const exceededText = [
      'Ryan lập tức quay đầu. Cửa lập tức đóng lại. Anh lập tức rút kiếm.',
      '***',
      'Mọi thứ vội vã trôi qua. Mia vội thu giấy.',
    ].join('\n');
    const exceededReport = runTier1Lint(exceededText, rules);
    assert.equal(exceededReport.sceneClicheAlerts.length, 1);
    assert.deepEqual(exceededReport.sceneClicheAlerts[0], {
      sceneNo: 1,
      term: 'lập tức',
      count: 3,
      limit: 2,
    });
  });

  it('computes bridge excerpt respecting paragraph boundaries and <=250w passthrough', () => {
    const shortParagraph = Array.from({ length: 40 }, (_, i) => `từ${i}`).join(' ');
    assert.equal(computeBridgeExcerpt(shortParagraph), shortParagraph);

    const p1 = Array.from({ length: 160 }, (_, i) => `mở${i}`).join(' ');
    const p2 = Array.from({ length: 110 }, (_, i) => `giữa${i}`).join(' ');
    const p3 = Array.from({ length: 110 }, (_, i) => `cuối${i}`).join(' ');
    const full = `${p1}\n\n${p2}\n\n${p3}`;
    const excerpt = computeBridgeExcerpt(full, 200, 250);
    const words = countWords(excerpt);
    assert.ok(words >= 180 && words <= 250, `Expected 180-250 words, got ${words}`);
    assert.equal(excerpt, `${p2}\n\n${p3}`);
  });

  it('computes retention rate accurately for identical, disjoint, and edited text', () => {
    assert.equal(computeRetentionRate('Ryan mở cửa sổ.', 'Ryan mở cửa sổ.'), 100);
    assert.equal(computeRetentionRate('alpha beta gamma', 'delta epsilon zeta'), 0);
    const partial = computeRetentionRate('Ryan bước vào căn phòng tối', 'Ryan bước vào căn phòng sáng');
    assert.ok(partial > 70 && partial < 95, `Expected intermediate retention rate, got ${partial}`);
  });
});

describe('codePatcher', () => {
  it('preserves initial capitalization on single and multi deterministic patches without index drift', () => {
    const text = 'Đột nhiên bóng tối dâng lên, rồi đột nhiên tan biến.';
    const m1: LintMatch = {
      id: 'm1',
      ruleId: 'r1',
      ruleCode: '00d.03',
      label: 'Từ đệm',
      matchedText: 'Đột nhiên',
      start: 0,
      end: 'Đột nhiên'.length,
      severity: 'style',
      note: '',
      suggestions: ['bất ngờ'],
    };
    const secondStart = text.indexOf('đột nhiên');
    const m2: LintMatch = {
      ...m1,
      id: 'm2',
      matchedText: 'đột nhiên',
      start: secondStart,
      end: secondStart + 'đột nhiên'.length,
    };

    const single = applySinglePatch(text, m1, 'bất ngờ');
    assert.equal(single.appliedCount, 1);
    assert.equal(single.patchedText, 'Bất ngờ bóng tối dâng lên, rồi đột nhiên tan biến.');

    const multi = applyDeterministicPatches(text, [m1, m2]);
    assert.equal(multi.appliedCount, 2);
    assert.equal(multi.patchedText, 'Bất ngờ bóng tối dâng lên, rồi bất ngờ tan biến.');
  });

  it('scans missed aliases in OutlineSpec while ignoring already selected and archived entities', () => {
    const seed = cloneSeed();
    const outline: OutlineSpec = {
      chapter_goal: 'Ryan gặp Người vẽ bản đồ bóng tối tại phòng kho.',
      guardrails: [],
      chapter_laws: [],
      scenes: [
        {
          scene_no: 1,
          tone_key: 'tone_2',
          pov_code: 'CHAR_RYAN',
          codex_codes: ['CHAR_RYAN'],
          law_codes: [],
          beats: [
            {
              speed: 'Trọng tâm',
              text: 'Con dấu thứ bảy xuất hiện bên cạnh Bản gốc Ch.134.',
            },
          ],
          scene_end_hook: 'Kiểm Toán Trưởng Hoàng Gia bước tới.',
        },
      ],
    };

    const missed = scanAliasesInOutline(outline, seed.codex_entries);
    // Mia (alias), Julia (alias), F-005 (alias) should be detected; Ryan is already selected; W3 is archived.
    assert.ok(missed.includes('CHAR_MIA'));
    assert.ok(missed.includes('CHAR_JULIA'));
    assert.ok(missed.includes('F-005'));
    assert.ok(!missed.includes('CHAR_RYAN'));
    assert.ok(!missed.includes('W3'));
  });

  it('applies hard fixes (00d + C1 REPLACE/DELETE), prefers C1 on overlap, tracks offsets, and supports undo', () => {
    const original = 'Ryan lập tức cầm chiếc chìa đồng cũ rồi bước nhanh qua ngưỡng cửa thừa.';
    const tier1Match: LintMatch = {
      id: 't1',
      ruleId: 'r00d',
      ruleCode: '00d.01',
      label: 'lập tức',
      matchedText: 'lập tức',
      start: original.indexOf('lập tức'),
      end: original.indexOf('lập tức') + 'lập tức'.length,
      severity: 'warning',
      note: '',
      suggestions: ['ngay'],
    };
    const logicCards: LogicErrorCard[] = [
      {
        id: '#L1',
        severity: 'C1',
        quote: 'lập tức cầm chiếc chìa đồng cũ',
        reason: 'Chìa đồng đã bị tịch thu',
        action: 'REPLACE',
        replacement: 'khẽ giữ sợi dây chuyền bạc',
      },
      {
        id: '#L2',
        severity: 'C1',
        quote: ' thừa',
        reason: 'Từ lặp lỗi logic',
        action: 'DELETE',
        replacement: '',
      },
      {
        id: '#L3',
        severity: 'C2',
        quote: 'bước nhanh',
        reason: 'Nên cân nhắc nhịp chậm hơn',
        action: 'REPLACE',
        replacement: 'tiến bước',
      },
    ];

    const { patchedText, appliedSpans } = applyHardFixesWithTracking(
      original,
      [tier1Match],
      logicCards,
    );
    assert.equal(patchedText, 'Ryan khẽ giữ sợi dây chuyền bạc rồi bước nhanh qua ngưỡng cửa.');
    assert.equal(appliedSpans.length, 2);
    assert.equal(appliedSpans[0].source, 'logic_c1');
    assert.equal(appliedSpans[0].ruleCode, '#L1 (C1)');
    assert.equal(patchedText.slice(appliedSpans[0].start, appliedSpans[0].end), appliedSpans[0].after);
    assert.equal(appliedSpans[1].ruleCode, '#L2 (C1)');

    // Undo the first replaced span restores the original substring cleanly
    const reverted = undoHardPatchSpan(patchedText, appliedSpans[0]);
    assert.equal(reverted, 'Ryan lập tức cầm chiếc chìa đồng cũ rồi bước nhanh qua ngưỡng cửa.');
  });

  it('builds soft fix cards excluding C1 and applies single or all pending cards', () => {
    const logicCards: LogicErrorCard[] = [
      {
        id: '#C1',
        severity: 'C1',
        quote: 'auto',
        reason: 'hard fix',
        action: 'REPLACE',
        replacement: 'fixed',
      },
      {
        id: '#C2',
        severity: 'C2',
        quote: 'mắt đỏ ngầu',
        reason: 'lệch tâm lý',
        action: 'REPLACE',
        replacement: 'ánh mắt lạnh',
      },
    ];
    const styleCards: StyleErrorCard[] = [
      {
        id: '#S1',
        type: 'GỌN',
        quote: ' vô cùng nặng nề',
        reason: 'cắt thừa',
        action: 'DELETE',
        replacement: '',
      },
    ];

    const cards = buildSoftFixCards(logicCards, styleCards);
    assert.equal(cards.length, 2);
    assert.equal(cards[0].badge, 'C2');
    assert.equal(cards[1].badge, 'GỌN');

    const text = 'Anh nhìn với mắt đỏ ngầu, không khí vô cùng nặng nề.';
    const single = applySoftFixCard(text, cards[0]);
    assert.equal(single.applied, true);
    assert.equal(single.patchedText, 'Anh nhìn với ánh mắt lạnh, không khí vô cùng nặng nề.');

    const all = applyAllSoftFixCards(text, cards);
    assert.equal(all.appliedCount, 2);
    assert.equal(all.patchedText, 'Anh nhìn với ánh mắt lạnh, không khí.');
    assert.ok(all.updatedCards.every((c) => c.status === 'accepted'));
  });
});

describe('contextCompiler Cache Hit prefix ordering & Fog-of-War', () => {
  it('keeps Group A (Steps 1, 2, 4) Layer 1 frozen prefix identical and strictly ordered L1 < L2 < L3', () => {
    const seed = cloneSeed();
    const project = seed.projects[0];
    const activeArc = seed.arc_outlines.find((a) => a.status === 'active') ?? null;
    const ch137 = seed.chapters.find((c) => c.chapter_num === 137)!;

    const baseInput = {
      project,
      ruleDocs: seed.rule_docs,
      codexEntries: seed.codex_entries,
      knowledgeMatrix: seed.knowledge_matrix,
      rpgState: seed.rpg_state[0] ?? null,
      activeArc,
      chapter: ch137,
      allChapters: seed.chapters,
      fogOfWarEnabled: true,
    };

    const s1 = compileThreeLayerContext({ ...baseInput, stepKey: 'step1_outline' });
    const s2 = compileThreeLayerContext({ ...baseInput, stepKey: 'step2_outline_audit' });
    const s4 = compileThreeLayerContext({ ...baseInput, stepKey: 'step4_logic_audit' });

    assert.equal(s1.cacheGroup, 'A');
    assert.equal(s2.cacheGroup, 'A');
    assert.equal(s4.cacheGroup, 'A');
    assert.equal(s1.layer1FrozenCachePrefix, s2.layer1FrozenCachePrefix);
    assert.equal(s2.layer1FrozenCachePrefix, s4.layer1FrozenCachePrefix);
    assert.equal(s1.prefixCacheKey, s2.prefixCacheKey);
    assert.equal(s2.prefixCacheKey, s4.prefixCacheKey);

    // Layer 1 is strictly 00a. only (universal cross-step cache prefix) and has no dynamic chapter title
    const idx00a = s1.layer1FrozenCachePrefix.indexOf('[00A');
    assert.ok(idx00a >= 0);
    assert.ok(!s1.layer1FrozenCachePrefix.includes(`CHƯƠNG ${ch137.chapter_num}`));
    assert.ok(!s1.layer1FrozenCachePrefix.includes('[ĐÃ XONG]'));
    assert.ok(s1.layer3SurgicalDynamicPayload.includes('03_PROGRESS'));

    // prefixHash matches standard SHA-256 first 8 hex chars and is identical across Steps 1, 2, 4
    const expectedHash = createHash('sha256')
      .update(s1.layer1FrozenCachePrefix)
      .digest('hex')
      .slice(0, 8);
    assert.equal(sha256Hex8(s1.layer1FrozenCachePrefix), expectedHash);
    assert.equal(s1.prefixHash, expectedHash);
    assert.equal(s1.prefixHash, s2.prefixHash);
    assert.equal(s2.prefixHash, s4.prefixHash);

    // Changing volatile 03_PROGRESS lines from Ch.137 -> Ch.138 must NOT bust Group A prefixHash
    const arcCh138 = {
      ...activeArc!,
      raw_md: `${activeArc!.raw_md.replace('[ĐÃ XONG]', '[ĐÃ XONG - Ch.137]')}\nTiến độ: Đã xong Ch.137\nĐang viết: Ch.138`,
    };
    const ch138 = { ...ch137, chapter_num: 138, title: 'Dấu Ấn Thứ Hai' };
    const split138 = splitArcStaticAndProgress(arcCh138, ch138);
    assert.ok(split138.progressLines.some((l) => l.includes('Ch.138')));
    assert.ok(!split138.staticMd.includes('Tiến độ: Đã xong Ch.137'));

    const s1Ch138 = compileThreeLayerContext({
      ...baseInput,
      activeArc: arcCh138,
      chapter: ch138,
      stepKey: 'step1_outline',
    });
    const s2Ch138 = compileThreeLayerContext({
      ...baseInput,
      activeArc: arcCh138,
      chapter: ch138,
      stepKey: 'step2_outline_audit',
    });
    const s4Ch138 = compileThreeLayerContext({
      ...baseInput,
      activeArc: arcCh138,
      chapter: ch138,
      stepKey: 'step4_logic_audit',
    });
    assert.equal(s1Ch138.prefixHash, s1.prefixHash);
    assert.equal(s2Ch138.prefixHash, s2.prefixHash);
    assert.equal(s4Ch138.prefixHash, s4.prefixHash);
    assert.ok(s1Ch138.layer3SurgicalDynamicPayload.includes('Ch.138'));

    // Layer 2 swaps role skills across steps
    assert.ok(s1.layer2RoleOrTone.includes('SKILL_OUTLINE'));
    assert.ok(s2.layer2RoleOrTone.includes('SKILL_OUTLINE_AUDIT'));
    assert.ok(s4.layer2RoleOrTone.includes('SKILL_LOGIC'));

    // Strict L1 < L2 < L3 order inside fullPromptText
    for (const compiled of [s1, s2, s4]) {
      const i1 = compiled.fullPromptText.indexOf('<<< LAYER 1');
      const i2 = compiled.fullPromptText.indexOf('<<< LAYER 2');
      const i3 = compiled.fullPromptText.indexOf('<<< LAYER 3');
      assert.ok(i1 >= 0 && i2 > i1 && i3 > i2);
      assert.equal(compiled.deepseekCacheBlocks, Math.floor(compiled.estimatedLayer1Tokens / 64));
      assert.equal(compiled.geminiExplicitCacheEligible, compiled.estimatedLayer1Tokens >= 2048);
    }
  });

  it('keeps Group B (Step 3) Layer 1 frozen across Scene 1, Scene 2, and full_chapter with Seamless Stitch', () => {
    const seed = cloneSeed();
    const project = seed.projects[0];
    const activeArc = seed.arc_outlines.find((a) => a.status === 'active') ?? null;
    const ch137 = seed.chapters.find((c) => c.chapter_num === 137)!;
    const outlineSpec: OutlineSpec = {
      chapter_goal: 'Đối thoại kiểm toán tại Tầng 40',
      guardrails: [],
      chapter_laws: [],
      scenes: [
        {
          scene_no: 1,
          tone_key: 'tone_1',
          pov_code: 'CHAR_RYAN',
          codex_codes: ['CHAR_RYAN', 'CHAR_MIA'],
          law_codes: ['LAW_LINHHOAN'],
          beats: [{ speed: 'Trọng tâm', text: 'Mở cảnh 1.' }],
          scene_end_hook: 'Tiếng bước chân.',
        },
        {
          scene_no: 2,
          tone_key: 'tone_3',
          pov_code: 'CHAR_JULIA',
          codex_codes: ['CHAR_JULIA', 'F-005'],
          law_codes: [],
          beats: [{ speed: 'Lướt', text: 'Mở cảnh 2.' }],
          scene_end_hook: 'Chìa khóa rơi.',
        },
      ],
    };

    const baseInput = {
      project,
      ruleDocs: seed.rule_docs,
      codexEntries: seed.codex_entries,
      knowledgeMatrix: seed.knowledge_matrix,
      rpgState: seed.rpg_state[0] ?? null,
      activeArc,
      chapter: ch137,
      allChapters: seed.chapters,
      stepKey: 'step3_draft' as const,
      fogOfWarEnabled: true,
      outlineSpec,
    };

    const sc1 = compileThreeLayerContext({
      ...baseInput,
      mode: 'scene_by_scene',
      sceneNo: 1,
      sceneDrafts: {},
    });
    const sc2 = compileThreeLayerContext({
      ...baseInput,
      mode: 'scene_by_scene',
      sceneNo: 2,
      sceneDrafts: { 1: 'ĐOẠN CẢNH 1 ĐÃ VIẾT XONG.' },
    });
    const full = compileThreeLayerContext({
      ...baseInput,
      mode: 'full_chapter',
    });

    assert.equal(sc1.cacheGroup, 'B');
    assert.equal(sc1.layer1FrozenCachePrefix, sc2.layer1FrozenCachePrefix);
    assert.equal(sc2.layer1FrozenCachePrefix, full.layer1FrozenCachePrefix);
    assert.equal(sc1.prefixCacheKey, sc2.prefixCacheKey);
    assert.equal(sc2.prefixCacheKey, full.prefixCacheKey);

    const idx00a = sc1.layer1FrozenCachePrefix.indexOf('[00A');
    assert.ok(idx00a >= 0);
    assert.ok(sc1.layer2RoleOrTone.includes('[SKILL_DRAFT'));

    assert.ok(sc1.layer2RoleOrTone.includes('TONE_1'));
    assert.ok(sc2.layer2RoleOrTone.includes('TONE_3'));
    assert.ok(sc2.layer3SurgicalDynamicPayload.includes('ĐOẠN CẢNH 1 ĐÃ VIẾT XONG.'));

    for (const compiled of [sc1, sc2, full]) {
      const i1 = compiled.fullPromptText.indexOf('<<< LAYER 1');
      const i2 = compiled.fullPromptText.indexOf('<<< LAYER 2');
      const i3 = compiled.fullPromptText.indexOf('<<< LAYER 3');
      assert.ok(i1 >= 0 && i2 > i1 && i3 > i2);
    }
  });

  it('enforces Fog-of-War stripping for unknown secrets and ĐÃ BIẾT tagging for known secrets', () => {
    const seed = cloneSeed();

    const ryanReport = runFogOfWarPreProcessor({
      povCode: 'CHAR_RYAN',
      presentEntities: ['CHAR_RYAN', 'LAW_LINHHOAN', 'F-005'],
      codexEntries: seed.codex_entries,
      knowledgeMatrix: seed.knowledge_matrix,
      chapterNum: 137,
      fogOfWarEnabled: true,
    });
    const linhHoanForRyan = ryanReport.entityBlocks.find((b) => b.entityCode === 'LAW_LINHHOAN')!;
    assert.equal(linhHoanForRyan.secretIncluded, true);
    assert.ok(linhHoanForRyan.knownTag?.includes('ĐÃ BIẾT từ Ch.122'));

    const f005ForRyan = ryanReport.entityBlocks.find((b) => b.entityCode === 'F-005')!;
    assert.equal(f005ForRyan.secretIncluded, false);
    assert.ok(f005ForRyan.strippedSecretCodes.includes('F-005'));
    assert.ok(ryanReport.raoChanLines.some((l) => l.includes('CẤM LỘ / POV CHƯA BIẾT')));

    const juliaReport = runFogOfWarPreProcessor({
      povCode: 'CHAR_JULIA',
      presentEntities: ['CHAR_JULIA', 'LAW_LINHHOAN', 'F-005'],
      codexEntries: seed.codex_entries,
      knowledgeMatrix: seed.knowledge_matrix,
      chapterNum: 137,
      fogOfWarEnabled: true,
    });
    const linhHoanForJulia = juliaReport.entityBlocks.find((b) => b.entityCode === 'LAW_LINHHOAN')!;
    assert.equal(linhHoanForJulia.secretIncluded, false);
    assert.ok(linhHoanForJulia.strippedSecretCodes.includes('LAW_LINHHOAN'));
    assert.ok(juliaReport.knownTagged.some((k) => k.secretCode === 'F-005' && k.sinceChapter === 136));
  });

  it('orders Group C (Step 5), Group D (Step 7), and pure-code Step 6 accurately', () => {
    const seed = cloneSeed();
    const project = seed.projects[0];
    const activeArc = seed.arc_outlines.find((a) => a.status === 'active') ?? null;
    const ch137 = seed.chapters.find((c) => c.chapter_num === 137)!;

    const baseInput = {
      project,
      ruleDocs: seed.rule_docs,
      codexEntries: seed.codex_entries,
      knowledgeMatrix: seed.knowledge_matrix,
      rpgState: seed.rpg_state[0] ?? null,
      activeArc,
      chapter: ch137,
      allChapters: seed.chapters,
      fogOfWarEnabled: true,
    };

    const s5 = compileThreeLayerContext({ ...baseInput, stepKey: 'step5_style_audit' });
    assert.equal(s5.cacheGroup, 'C');
    assert.ok(s5.layer1FrozenCachePrefix.includes('[00A'));
    assert.ok(s5.layer2RoleOrTone.includes('[SKILL_STYLE'));
    assert.ok(s5.layer2RoleOrTone.includes('[MÔ-ĐUN TÔNG ĐỐI CHIẾU GU'));
    assert.ok(s5.layer3SurgicalDynamicPayload.includes('[00D · SEMANTIC-ONLY'));
    assert.ok(s5.layer3SurgicalDynamicPayload.includes('TIER-1 CODE LINTER SUMMARY'));
    assert.ok(s5.fullPromptText.indexOf('<<< LAYER 1') < s5.fullPromptText.indexOf('<<< LAYER 3'));

    const s6 = compileThreeLayerContext({ ...baseInput, stepKey: 'step6_patch' });
    assert.equal(s6.cacheGroup, 'PURE_CODE');
    assert.equal(s6.estimatedLayer1Tokens, 0);
    assert.equal(s6.prefixHash, '00000000');

    const s7 = compileThreeLayerContext({ ...baseInput, stepKey: 'step7_lockin' });
    assert.equal(s7.cacheGroup, 'D');
    assert.ok(s7.layer1FrozenCachePrefix.includes('[00A'));
    assert.ok(s7.layer2RoleOrTone.includes('[SKILL_LOCKIN'));
    assert.ok(s7.sharedContextPrefix.includes('CHỈ SỐ & KHO ĐỒ HIỆN TẠI'));
    assert.ok(!s7.layer3SurgicalDynamicPayload.includes('CHỈ SỐ & KHO ĐỒ HIỆN TẠI'));
    assert.ok(s7.fullPromptText.indexOf('<<< LAYER 1') < s7.fullPromptText.indexOf('<<< LAYER 3'));
  });
});

describe('APP_ACCESS_PIN security layer', () => {
  it('allows requests when APP_ACCESS_PIN is unset and verifies constant-time match when set', () => {
    const reqNoPin = new Request('https://example.com/api/ai-proxy');
    assert.equal(isPinConfigured({}), false);
    assert.equal(verifyAppPin(reqNoPin, {}), true);

    const env = { APP_ACCESS_PIN: '246810' };
    assert.equal(isPinConfigured(env), true);
    assert.equal(verifyAppPin(reqNoPin, env), false);
    assert.equal(
      verifyAppPin(
        new Request('https://example.com/api/ai-proxy', { headers: { 'X-App-Pin': '24681' } }),
        env,
      ),
      false,
    );
    assert.equal(
      verifyAppPin(
        new Request('https://example.com/api/ai-proxy', { headers: { 'X-App-Pin': '999999' } }),
        env,
      ),
      false,
    );
    assert.equal(
      verifyAppPin(
        new Request('https://example.com/api/ai-proxy', { headers: { 'X-App-Pin': '246810' } }),
        env,
      ),
      true,
    );
  });

  it('reports pinRequired/pinValid on GET /api/ai-proxy and rejects POST without valid X-App-Pin with 401', async () => {
    const env = { APP_ACCESS_PIN: '135790' };

    const getMissing = await aiProxyGet({
      request: new Request('https://example.com/api/ai-proxy'),
      env,
    });
    const missingBody = (await getMissing.json()) as { pinRequired: boolean; pinValid: boolean };
    assert.equal(missingBody.pinRequired, true);
    assert.equal(missingBody.pinValid, false);

    const getValid = await aiProxyGet({
      request: new Request('https://example.com/api/ai-proxy', {
        headers: { 'X-App-Pin': '135790' },
      }),
      env,
    });
    const validBody = (await getValid.json()) as { pinRequired: boolean; pinValid: boolean };
    assert.equal(validBody.pinRequired, true);
    assert.equal(validBody.pinValid, true);

    const postBad = await aiProxyPost({
      request: new Request('https://example.com/api/ai-proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-App-Pin': 'wrong' },
        body: JSON.stringify({ prompt: 'test' }),
      }),
      env,
    });
    assert.equal(postBad.status, 401);
    const errJson = (await postBad.json()) as { code: string };
    assert.equal(errJson.code, 'PIN_REQUIRED');
  });

  it('rejects POST /api/pipeline-worker without valid X-App-Pin when APP_ACCESS_PIN is configured', async () => {
    const res = await workerPost({
      request: new Request('https://example.com/api/pipeline-worker', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ runId: 'r1', stepNumber: 1, prompt: 'test' }),
      }),
      env: { APP_ACCESS_PIN: '5555' },
    });
    assert.equal(res.status, 401);
    const json = (await res.json()) as { code: string };
    assert.equal(json.code, 'PIN_REQUIRED');
  });
});

describe('Google Drive Sync proxy (drive-sync.ts)', () => {
  it('enforces strict HTTPS Google Apps Script SSRF allowlist', () => {
    assert.equal(
      isAllowedAppsScriptUrl('https://script.google.com/macros/s/AKfycb123/exec'),
      true,
    );
    assert.equal(
      isAllowedAppsScriptUrl('https://script.googleusercontent.com/macros/echo?user=1'),
      true,
    );
    assert.equal(isAllowedAppsScriptUrl('http://script.google.com/macros/s/AKfycb/exec'), false);
    assert.equal(isAllowedAppsScriptUrl('https://script.google.com/home'), false);
    assert.equal(isAllowedAppsScriptUrl('https://evil.example/macros/s/abc/exec'), false);
    assert.equal(isAllowedAppsScriptUrl('http://127.0.0.1:8080/macros/s/abc/exec'), false);
    assert.equal(isAllowedAppsScriptUrl('not-a-url'), false);
  });

  it('reports config & PIN status on GET /api/drive-sync', async () => {
    const res = await driveSyncGet({
      request: new Request('https://example.com/api/drive-sync', {
        headers: { 'X-App-Pin': '9999' },
      }),
      env: {
        APP_ACCESS_PIN: '9999',
        DRIVE_BRIDGE_URL: 'https://script.google.com/macros/s/AKfy/exec',
        DRIVE_BRIDGE_SECRET: 'bridge-sec',
      },
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      ok: boolean;
      configured: boolean;
      hasServerSecret: boolean;
      pinRequired: boolean;
      pinValid: boolean;
    };
    assert.equal(body.ok, true);
    assert.equal(body.configured, true);
    assert.equal(body.hasServerSecret, true);
    assert.equal(body.pinRequired, true);
    assert.equal(body.pinValid, true);
  });

  it('rejects POST /api/drive-sync with 401 when APP_ACCESS_PIN is missing or wrong', async () => {
    const res = await driveSyncPost({
      request: new Request('https://example.com/api/drive-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-App-Pin': 'bad' },
        body: JSON.stringify({ action: 'list_files' }),
      }),
      env: { APP_ACCESS_PIN: '2468' },
    });
    assert.equal(res.status, 401);
    const body = (await res.json()) as { code: string };
    assert.equal(body.code, 'PIN_REQUIRED');
  });

  it('validates action, bridgeUrl, bridgeSecret, fileId, and backup payload fields', async () => {
    const validUrl = 'https://script.google.com/macros/s/AKfy123/exec';
    const post = (payload: Record<string, unknown>) =>
      driveSyncPost({
        request: new Request('https://example.com/api/drive-sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }),
        env: {},
      });

    assert.equal((await post({ action: 'delete_all', bridgeUrl: validUrl, bridgeSecret: 's' })).status, 400);
    assert.equal((await post({ action: 'list_files', bridgeUrl: 'https://evil.com/macros/x', bridgeSecret: 's' })).status, 400);
    assert.equal((await post({ action: 'list_files', bridgeUrl: validUrl })).status, 400);
    assert.equal((await post({ action: 'read_doc_markdown', bridgeUrl: validUrl, bridgeSecret: 's' })).status, 400);
    assert.equal((await post({ action: 'read_batch_markdown', bridgeUrl: validUrl, bridgeSecret: 's', fileIds: [] })).status, 400);
    assert.equal((await post({ action: 'read_batch_markdown', bridgeUrl: validUrl, bridgeSecret: 's' })).status, 400);
    assert.equal((await post({ action: 'save_backup', bridgeUrl: validUrl, bridgeSecret: 's', filename: 'a.json' })).status, 400);
  });

  it('forwards ping action to Google Apps Script bridge', async () => {
    const validUrl = 'https://script.google.com/macros/s/AKfy123/exec';
    const originalFetch = globalThis.fetch;
    let calledUrl = '';
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      calledUrl = String(input);
      return new Response(JSON.stringify({ ok: true, fileCount: 12 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    try {
      const res = await driveSyncPost({
        request: new Request('https://example.com/api/drive-sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'ping', bridgeUrl: validUrl, bridgeSecret: 's' }),
        }),
        env: {},
      });
      assert.equal(res.status, 200);
      assert.equal(calledUrl, validUrl);
      const body = (await res.json()) as { ok: boolean; fileCount: number };
      assert.equal(body.ok, true);
      assert.equal(body.fileCount, 12);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('classifies Drive filenames into rule_doc, arc_outline, codex_01, and other', () => {
    assert.deepEqual(classifyDriveFileName('00a. Quy tắc lõi'), { docType: 'rule_doc', suggestedKey: '00a' });
    assert.deepEqual(classifyDriveFileName('00b_System_Prompt.md'), { docType: 'rule_doc', suggestedKey: '00b' });
    assert.deepEqual(classifyDriveFileName('00c Replacement Table'), { docType: 'rule_doc', suggestedKey: '00c' });
    assert.deepEqual(classifyDriveFileName('00d-Blacklist.md'), { docType: 'rule_doc', suggestedKey: '00d' });
    assert.deepEqual(classifyDriveFileName('Tông 1 Trầm lắng.md'), { docType: 'rule_doc', suggestedKey: 'tone_1' });
    assert.deepEqual(classifyDriveFileName('Văn mẫu Tông 4'), { docType: 'rule_doc', suggestedKey: 'tone_4' });
    assert.deepEqual(classifyDriveFileName('03. Đề cương Arc 3'), { docType: 'arc_outline', suggestedKey: '03.' });
    assert.deepEqual(classifyDriveFileName('05.1a Sub-arc Bắc Hải'), { docType: 'arc_outline', suggestedKey: '05.1a' });
    assert.deepEqual(classifyDriveFileName('100. Tổng cương'), { docType: 'arc_outline', suggestedKey: '100.' });
    assert.deepEqual(classifyDriveFileName('01. Codex Nhân Vật'), { docType: 'codex_01', suggestedKey: '01.' });
    assert.deepEqual(classifyDriveFileName('skill_outline.md'), { docType: 'rule_doc', suggestedKey: 'skill_outline' });
    assert.deepEqual(classifyDriveFileName('Bước 2 - Soi dàn ý.md'), { docType: 'rule_doc', suggestedKey: 'skill_outline_audit' });
    assert.deepEqual(classifyDriveFileName('Skill Draft Viết Nháp'), { docType: 'rule_doc', suggestedKey: 'skill_draft' });
    assert.deepEqual(classifyDriveFileName('Bước 4 Soi Logic'), { docType: 'rule_doc', suggestedKey: 'skill_logic' });
    assert.deepEqual(classifyDriveFileName('skill_style'), { docType: 'rule_doc', suggestedKey: 'skill_style' });
    assert.deepEqual(classifyDriveFileName('Bước 7 Khóa sổ.md'), { docType: 'rule_doc', suggestedKey: 'skill_lockin' });
    assert.deepEqual(classifyDriveFileName('Ghi chú cá nhân.txt'), { docType: 'other', suggestedKey: null });
  });
});

describe('Mobile UX helpers (Track C)', () => {
  it('formats chapter manuscript cleanly for publishing platforms', () => {
    const raw = 'Dòng 1.   \r\n\r\n\r\n\r\nDòng 2.\t \n\nDòng 3.  \n';
    const out = formatForPublish(137, ' Kiểm Toán Tầng 40 ', raw);
    assert.equal(out, 'Chương 137: Kiểm Toán Tầng 40\n\nDòng 1.\n\nDòng 2.\n\nDòng 3.');

    assert.equal(formatForPublish(138, '', '  \n\n  '), 'Chương 138');
  });

  it('formats USD costs into approximate VNĐ strings', () => {
    assert.equal(formatVnd(0.038), '~965đ');
    assert.equal(formatVnd(0), '~0đ');
    assert.equal(formatVnd(-1), '~0đ');
  });
});

describe('Malformed AI payload guards', () => {
  it('skips C1 REPLACE cards with missing or empty replacement text', () => {
    const text = 'Màn hình kiểm toán khởi chạy lúc 03:07. Ryan ngồi im lặng.';
    const badCards = [
      {
        id: 'L1',
        severity: 'C1',
        action: 'REPLACE',
        quote: 'Màn hình kiểm toán khởi chạy lúc 03:07.',
        replacement: '',
        reason: 'Missing replacement',
      },
      {
        id: 'L2',
        severity: 'C1',
        action: 'REPLACE',
        quote: 'Ryan ngồi im lặng.',
        replacement: undefined as unknown as string,
        reason: 'Undefined replacement',
      },
    ] as LogicErrorCard[];

    const res = applyHardFixesWithTracking(text, [], badCards);
    assert.equal(res.patchedText, text);
    assert.equal(res.appliedSpans.length, 0);
  });

  it('ignores malformed arc_03_marks entries in commitAtomicLockinDelta without crashing', async () => {
    const seed = cloneSeed();
    const project = seed.projects[0];
    const chapter = seed.chapters[0];
    const activeArc = seed.arc_outlines[0] ?? null;

    const noopAdapter: StorageAdapter = {
      mode: 'local',
      async init() {},
      async getProjects() { return seed.projects; },
      async saveProject() {},
      async deleteProject() {},
      async getRuleDocs() { return seed.rule_docs; },
      async saveRuleDoc() {},
      async getCodexEntries() { return seed.codex_entries; },
      async saveCodexEntry() {},
      async deleteCodexEntry() {},
      async getKnowledgeMatrix() { return seed.knowledge_matrix; },
      async saveKnowledgeEntry() {},
      async deleteKnowledgeEntry() {},
      async getRpgStates() { return seed.rpg_state; },
      async saveRpgState() {},
      async getArcOutlines() { return seed.arc_outlines; },
      async saveArcOutline() {},
      async getChapters() { return seed.chapters; },
      async saveChapter() {},
      async deleteChapter() {},
      async getCodexHistory() { return []; },
      async saveCodexHistory() {},
      async getHumanEditDiffs() { return []; },
      async saveHumanEditDiff() {},
      async getBackupSnapshots() { return []; },
      async saveBackupSnapshot() {},
      async deleteBackupSnapshot() {},
      async getPipelineRuns() { return []; },
      async savePipelineRun() {},
      async deletePipelineRun() {},
      async exportAll() { return seed; },
      async importAll() {},
    };

    const malformedDelta: LockinDelta = {
      summary_short: 'Tóm tắt kiểm thử',
      no_repeat_checklist: '',
      bridge_excerpt: '',
      rpg_delta: {},
      codex_updates: [],
      knowledge_updates: [],
      foreshadowing_updates: [],
      arc_03_marks: [
        { cluster_id: undefined as unknown as string, new_status: '[ĐÃ XONG]' },
        { cluster_id: 'C1', new_status: undefined as unknown as string },
      ],
      milestone_alerts: [],
    };

    const result = await commitAtomicLockinDelta(malformedDelta, {
      adapter: noopAdapter,
      project,
      settings: {
        aiProvider: 'deepseek',
        geminiModel: 'gemini-helium',
        deepseekModel: 'deepseek-chat',
        thinkingLevel: 'off',
        routingMode: 'global',
        executionMode: 'direct',
        fogOfWarEnabled: true,
        checkpoint1PauseEnabled: false,
        explicitGeminiCacheEnabled: false,
        explicitCacheTtlMinutes: 45,
        stepModelMatrix: {},
      } as never,
      ruleDocs: seed.rule_docs,
      codexEntries: seed.codex_entries,
      knowledgeMatrix: seed.knowledge_matrix,
      rpgState: seed.rpg_state[0] ?? null,
      activeArc,
      chapter,
      allChapters: seed.chapters,
    });

    assert.equal(result.lockedChapter.status, 'locked');
  });
});

describe('Google Drive Direct OAuth client', () => {
  it('extracts folder IDs from Drive URLs and resolves sync modes accurately', () => {
    assert.equal(
      extractDriveFolderId('https://drive.google.com/drive/folders/1AbCdEf_12345?usp=sharing'),
      '1AbCdEf_12345',
    );
    assert.equal(extractDriveFolderId('1RawFolderId_99'), '1RawFolderId_99');
    assert.equal(resolveDriveSyncMode({ bridgeUrl: '', bridgeSecret: '', folderId: '' }), 'oauth');
    assert.equal(
      resolveDriveSyncMode({
        bridgeUrl: 'https://script.google.com/macros/s/abc/exec',
        bridgeSecret: 'sec',
        folderId: '',
      }),
      'apps_script',
    );
    assert.equal(
      resolveDriveSyncMode({
        mode: 'oauth',
        bridgeUrl: 'https://script.google.com/macros/s/abc/exec',
        bridgeSecret: 'sec',
        folderId: '',
      }),
      'oauth',
    );
  });

  it('lists files, exports Google Docs as Markdown, and saves backups via Drive API v3', async () => {
    const originalFetch = globalThis.fetch;
    const calls: Array<{ url: string; method: string; auth: string | null }> = [];
    setGoogleDriveSession('test-oauth-token', 3600, 'writer@example.com');

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      const headers = new Headers(init?.headers ?? {});
      calls.push({ url, method: init?.method ?? 'GET', auth: headers.get('Authorization') });

      if (url.includes('/upload/drive/v3/files')) {
        return new Response(
          JSON.stringify({
            id: 'bak-1',
            name: 'backup.json',
            webViewLink: 'https://drive.google.com/file/d/bak-1/view',
            parents: ['folder-99'],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/drive/v3/files?')) {
        return new Response(
          JSON.stringify({
            files: [
              {
                id: 'doc-1',
                name: '00a Luật cứng',
                mimeType: 'application/vnd.google-apps.document',
                modifiedTime: '2026-12-26T00:00:00.000Z',
                webViewLink: 'https://docs.google.com/document/d/doc-1/edit',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/drive/v3/files/doc-1/export')) {
        return new Response('# Luật cứng\n\nKhông phá vỡ quy tắc.', { status: 200 });
      }
      if (url.includes('/drive/v3/files/doc-1?fields=')) {
        return new Response(
          JSON.stringify({
            id: 'doc-1',
            name: '00a Luật cứng',
            mimeType: 'application/vnd.google-apps.document',
            modifiedTime: '2026-12-26T00:00:00.000Z',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response('Not found', { status: 404 });
    }) as typeof fetch;

    try {
      const cfg = { mode: 'oauth' as const, oauthClientId: 'cid', bridgeUrl: '', bridgeSecret: '', folderId: 'folder-99' };
      assert.equal(isDriveBridgeConfigured(cfg), true);

      const list = await listDriveFiles(cfg);
      assert.equal(list.count, 1);
      assert.equal(list.files[0].docType, 'rule_doc');
      assert.equal(list.files[0].suggestedKey, '00a');

      const doc = await readDriveDocMarkdown(cfg, 'doc-1');
      assert.equal(doc.isGoogleDoc, true);
      assert.match(doc.markdown, /Luật cứng/);

      const saved = await saveDriveBackup(cfg, {
        filename: 'backup.json',
        content: '{"ok":true}',
      });
      assert.equal(saved.fileId, 'bak-1');
      assert.equal(saved.folderId, 'folder-99');
      assert.ok(calls.every((c) => c.auth === 'Bearer test-oauth-token'));
    } finally {
      signOutGoogleDrive();
      globalThis.fetch = originalFetch;
    }
  });
});

describe('Data-driven parsers, Step 3 Tầng A injection, and Maintenance runners', () => {
  it('dynamically compiles 00d/00c Markdown into Tier-1 rules with zero hardcoded terms', () => {
    const md00d = [
      '## Mục 0 · Top Lỗi Đỏ',
      '| Cụm cấm | Thay thế | Ghi chú |',
      '| --- | --- | --- |',
      '| "rãnh khắc ma pháp" | mạch trận | Thuật ngữ sai |',
      '- "bỗng chốc" -> thoắt cái',
      '## Mục 6 · Lỗi ngữ nghĩa & Văn phong',
      '- Không viết câu kết kiểu trailer phim.',
    ].join('\n');
    const md00c = [
      '## Thuật ngữ chuẩn',
      '| Từ cũ | Từ chuẩn |',
      '| --- | --- |',
      '| rãnh khắc ma pháp | mạch trận, đường trận |',
    ].join('\n');

    const rules00d = parse00dMarkdownToRules(md00d);
    const rules00c = parse00cMarkdownToRules(md00c);
    assert.ok(rules00d.length >= 2);
    assert.ok(rules00c.length >= 1);

    const fakeDocs: RuleDocRecord[] = [
      {
        id: 'd00d',
        project_id: 'p1',
        doc_key: '00d',
        title: '00d',
        content_md: md00d,
        structured_json: null,
        updated_at: new Date().toISOString(),
      },
      {
        id: 'd00c',
        project_id: 'p1',
        doc_key: '00c',
        title: '00c',
        content_md: md00c,
        structured_json: null,
        updated_at: new Date().toISOString(),
      },
    ];
    const report = runTier1Lint('Ryan nhìn rãnh khắc ma pháp rồi bỗng chốc lùi lại.', fakeDocs);
    assert.equal(report.matches.length, 2);
    assert.ok(report.matches[0].suggestions.includes('mạch trận'));

    const semanticOnly = extractSemantic00dMarkdown(md00d);
    assert.ok(semanticOnly.includes('Mục 6'));
    assert.ok(!semanticOnly.includes('rãnh khắc ma pháp'));
  });

  it('dynamically extracts only relevant 00b branches from headings without hardcoded lore', () => {
    const sample00b = [
      '## Mục I · Hệ thống Linh Hoàn',
      'Trần tối đa 2-3 viên mỗi ngày, cần bảo quản chống xói mòn.',
      'Lorem ipsum dolor sit amet '.repeat(35),
      '## Mục II · Hệ thống Trận Pháp & Phù Văn',
      'Mạch trận nối Trận Kỳ, trần <= 5 phù văn trên mỗi linh kiện.',
      'Lorem ipsum dolor sit amet '.repeat(35),
      '## Mục III · Cơ chế Tinh Cầu Huyết Nguyệt Mới',
      'Cơ chế hoàn toàn mới tác giả mới thêm sau này: khi Huyết Nguyệt mọc thì mana tăng gấp đôi.',
      'Lorem ipsum dolor sit amet '.repeat(35),
    ].join('\n');

    const res = extractRelevant00bBranches(
      sample00b,
      'Chương 200: Cả nhóm đối mặt Tinh Cầu Huyết Nguyệt vừa mọc trên đỉnh tháp.',
    );
    assert.equal(res.totalBranches, 3);
    assert.equal(res.matchedHeadings.length, 1);
    assert.ok(res.text.includes('Huyết Nguyệt mọc'));
    assert.ok(!res.text.includes('Linh Hoàn'));
    assert.ok(res.reductionPct > 50);
  });

  it('parses real Mục I–VI 01. HỒ SƠ NÓNG markdown into characters, dormant tier, locations, F-xxx, guardrails, and Mục VI', () => {
    const sample01 = `
## Mục I · Rào chắn bí mật
- Cấm lộ danh tính thật của Lilith trước người ngoài.

## Mục II · Nhân vật chính: Ryan
- Định danh: Mạo hiểm giả Bậc 3.
- Khẩu khí: Điềm tĩnh, hay độc thoại hài.
- Trạng thái hiện tại: Đang ở Tầng 40.

## Mục III · Nhân vật đang hoạt động
### Mia
- Định danh: Trinh sát tổ đội.
- Khẩu khí: Hoạt bát, gọi Ryan bằng tên.
- Ranh giới nhận thức: Chưa biết bí mật máy chủ Offline.
- Trạng thái hiện tại: Đang canh cửa hầm.

### Tầng Tạm Khuất Tuyến
- **Elena** — Học giả hoàng gia tạm rời đoàn về thủ đô nghiên cứu.

## Mục IV · Bản đồ hiện hành
- Tầng 40 Hầm Ngục — Dưới tháp đá — Chỉ có 1 lối vào duy nhất.

## Mục V · Phục bút nóng
- [F-012] Con dấu thứ bảy — [CHƯA TRẢ] Chưa rõ chủ nhân.

## Mục VI · Cửa sổ trượt & Đoạn nối
- Ch.136: Ryan và Mia phá giải cơ quan cửa đá.
- Đã hoàn tất ở cảnh cuối Ch.136 (CẤM LẶP ở Ch.137): Đã kiểm kho dược, đã quét AI hành lang.
- Đoạn nối cuối chương:
Cánh cửa đá khép lại sau lưng hai người. Ryan đặt tay lên chuôi kiếm, lắng nghe tiếng nước nhỏ giọt trong bóng tối.
`;
    const parsed = parseHotProfile01Markdown(sample01);
    assert.ok(parsed.items.some((i) => i.name === 'Ryan' && i.category === 'character'));
    assert.ok(parsed.items.some((i) => i.name === 'Mia' && i.voice_speech?.includes('Hoạt bát')));
    assert.ok(parsed.items.some((i) => i.name === 'Elena' && i.status === 'dormant'));
    assert.ok(parsed.items.some((i) => i.category === 'location' && i.name.includes('Tầng 40')));
    assert.ok(parsed.items.some((i) => i.code === 'F-012' && i.category === 'foreshadowing'));
    assert.equal(parsed.guardrails.length, 1);
    assert.ok(parsed.noRepeatChecklist.includes('kiểm kho dược'));
    assert.ok(parsed.bridgeExcerpt.includes('Cánh cửa đá khép lại'));
  });

  it('injects chapter_laws, guardrails, and prevChapter no_repeat_checklist into Step 3 draft context', () => {
    const seed = cloneSeed();
    const project = seed.projects[0];
    const activeArc = seed.arc_outlines[0] ?? null;
    const ch137 = seed.chapters.find((c) => c.chapter_num === 137)!;
    const ch136 = seed.chapters.find((c) => c.chapter_num === 136);
    if (ch136) {
      ch136.no_repeat_checklist = 'Đã kiểm tra xong túi đồ và quét cảm biến hành lang.';
    }

    const compiled = compileThreeLayerContext({
      project,
      ruleDocs: seed.rule_docs,
      codexEntries: seed.codex_entries,
      knowledgeMatrix: seed.knowledge_matrix,
      rpgState: seed.rpg_state[0] ?? null,
      activeArc,
      chapter: ch137,
      allChapters: seed.chapters,
      stepKey: 'step3_draft',
      fogOfWarEnabled: true,
      mode: 'scene_by_scene',
      sceneNo: 1,
      outlineSpec: {
        chapter_goal: 'Mở cửa Tầng 40',
        guardrails: ['Cấm lộ cơ chế Hook Ch.138'],
        chapter_laws: ['Linh Hoàn trần tối đa 2-3 viên/ngày (luật ngầm — không nhắc ra mặt chữ)'],
        scenes: [
          {
            scene_no: 1,
            tone_key: 'tone_1',
            pov_code: 'CHAR_RYAN',
            codex_codes: ['CHAR_RYAN'],
            law_codes: [],
            beats: [{ speed: 'Trọng tâm', text: 'Ryan mở chốt khóa.' }],
            scene_end_hook: 'Đèn đỏ bật sáng.',
          },
        ],
      },
    });

    assert.ok(compiled.layer3SurgicalDynamicPayload.includes('NEO LUẬT CHƯƠNG'));
    assert.ok(compiled.layer3SurgicalDynamicPayload.includes('Linh Hoàn trần tối đa 2-3 viên/ngày'));
    assert.ok(compiled.layer3SurgicalDynamicPayload.includes('Cấm lộ cơ chế Hook Ch.138'));
    if (ch136) {
      assert.ok(compiled.layer3SurgicalDynamicPayload.includes('Đã kiểm tra xong túi đồ'));
    }
  });

  it('seeds all 10 editable skill templates without overwriting user edits and compiles maintenance prompts', () => {
    const seed = cloneSeed();
    const customSkill: RuleDocRecord = {
      id: 'custom-1',
      project_id: seed.projects[0].id,
      doc_key: 'skill_draft',
      title: 'Custom Draft Skill',
      content_md: 'CUSTOM USER RULE',
      structured_json: null,
      updated_at: new Date().toISOString(),
    };
    const toSave = buildDefaultSkillRuleDocs(seed.projects[0].id, [customSkill], false);
    assert.equal(toSave.length, 9);
    assert.ok(!toSave.some((d) => d.doc_key === 'skill_draft'));

    const prompt = compileMaintenancePrompt({
      taskKey: 'skill_canon_maint',
      settings: {
        aiProvider: 'deepseek',
        geminiModel: 'gemini-helium',
        deepseekModel: 'deepseek-chat',
        thinkingLevel: 'off',
      } as never,
      ruleDocs: [...seed.rule_docs, ...toSave],
      codexEntries: seed.codex_entries,
      knowledgeMatrix: seed.knowledge_matrix,
      activeArc: seed.arc_outlines[0] ?? null,
      chapters: seed.chapters,
      humanEditDiffs: [],
    });
    assert.ok(prompt.layer1.includes('SKILL_CANON_MAINT'));
    assert.ok(prompt.layer3.includes('CHỈ SỐ SỨC KHỎE BỘ 3 LÕI'));
  });
});

describe('Deep technical audit regression guards', () => {
  it('restores DELETE hard-patch spans accurately even after an earlier undo shifts text offsets', () => {
    const original = 'A B C D thừa cuối.';
    const { patchedText, appliedSpans } = applyHardFixesWithTracking(
      original,
      [
        {
          id: 'm1',
          ruleId: 'r1',
          ruleCode: '00d.01',
          label: 'A',
          matchedText: 'A',
          start: 0,
          end: 1,
          severity: 'warning',
          note: '',
          suggestions: ['ALONG'],
        },
      ],
      [
        {
          id: '#L1',
          severity: 'C1',
          quote: ' thừa',
          reason: 'xóa',
          action: 'DELETE',
          replacement: '',
        },
      ],
    );
    assert.equal(patchedText, 'ALONG B C D cuối.');
    const afterUndo1 = undoHardPatchSpan(patchedText, appliedSpans[0]);
    assert.equal(afterUndo1, 'A B C D cuối.');
    const afterUndo2 = undoHardPatchSpan(afterUndo1, appliedSpans[1]);
    assert.equal(afterUndo2, original);
  });

  it('joins data-driven 00d and 00c Markdown rules accurately and does not treat 00d Note columns as replacements', () => {
    const md00d = [
      '# 00d. Danh sách từ cấm',
      '## Mục 1: Từ sáo ngữ',
      '| Từ cấm | Ghi chú |',
      '| --- | --- |',
      '| "hít một hơi thật sâu" | Tránh dùng |',
    ].join('\n');
    const md00c = [
      '# 00c. Bảng từ thay thế',
      '## Mục 1: Thay thế tự nhiên',
      '| Từ gốc | Từ thay thế |',
      '| --- | --- |',
      '| hít một hơi thật sâu | hãm nhịp thở, siết chặt tay |',
    ].join('\n');

    const docs: RuleDocRecord[] = [
      {
        id: 'd1',
        project_id: 'p1',
        doc_key: '00d',
        title: '00d',
        content_md: md00d,
        structured_json: compileStructuredRulesForDoc('00d', md00d),
        updated_at: '',
      },
      {
        id: 'd2',
        project_id: 'p1',
        doc_key: '00c',
        title: '00c',
        content_md: md00c,
        structured_json: compileStructuredRulesForDoc('00c', md00c),
        updated_at: '',
      },
    ];

    const report = runTier1Lint('Ryan hít một hơi thật sâu rồi bước tới.', docs);
    assert.equal(report.matches.length, 1);
    assert.deepEqual(report.matches[0].suggestions, ['hãm nhịp thở', 'siết chặt tay']);

    // Clearing all 00d rules compiles to [] (not null) so old zombie rules are wiped
    const cleared = compileStructuredRulesForDoc('00d', '# 00d\nKhông có từ cấm.');
    assert.deepEqual(cleared, []);
  });

  it('rejects missing, non-numeric, and float stepNumber values in Cloudflare pipeline-worker', async () => {
    const post = (body: Record<string, unknown>) =>
      workerPost({
        request: new Request('https://example.com/api/pipeline-worker', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }),
        env: { DEEPSEEK_API_KEY: 'dummy' },
      });

    assert.equal((await post({ runId: 'r1', prompt: 'hi' })).status, 400);
    assert.equal((await post({ runId: 'r1', stepNumber: 'abc', prompt: 'hi' })).status, 400);
    assert.equal((await post({ runId: 'r1', stepNumber: 1.5, prompt: 'hi' })).status, 400);
    assert.equal((await post({ runId: 'r1', stepNumber: 8, prompt: 'hi' })).status, 400);
  });

  it('extracts JSON resiliently with prose brackets or multiple code fences', () => {
    const withBracket = 'Dàn ý cho [Chương 137]:\n{"chapter_goal":"Mục tiêu","scenes":[]}';
    assert.deepEqual(extractJsonFromOutput<OutlineSpec>(withBracket), {
      chapter_goal: 'Mục tiêu',
      scenes: [],
    });

    const multiFence =
      'Ghi chú:\n```text\nNháp nhanh\n```\nKết quả JSON:\n```json\n{"chapter_goal":"OK","scenes":[]}\n```';
    assert.deepEqual(extractJsonFromOutput<OutlineSpec>(multiFence), {
      chapter_goal: 'OK',
      scenes: [],
    });
  });

  it('handles partial OutlineSpec missing law_codes without crashing scanAliasesInOutline or compileThreeLayerContext', () => {
    const seed = cloneSeed();
    const partial = {
      chapter_goal: 'Gặp Mia',
      scenes: [
        {
          scene_no: 1,
          tone_key: 'tone_1',
          pov_code: 'CHAR_RYAN',
          codex_codes: ['CHAR_RYAN'],
          beats: [{ speed: 'Vừa', text: 'Mia bước vào.' }],
          scene_end_hook: 'Cửa khép.',
        },
      ],
    } as unknown as OutlineSpec;

    const missed = scanAliasesInOutline(partial, seed.codex_entries);
    assert.ok(missed.includes('CHAR_MIA'));

    const compiled = compileThreeLayerContext({
      project: seed.projects[0],
      ruleDocs: seed.rule_docs,
      codexEntries: seed.codex_entries,
      knowledgeMatrix: seed.knowledge_matrix,
      rpgState: seed.rpg_state[0] ?? null,
      activeArc: seed.arc_outlines[0] ?? null,
      chapter: seed.chapters[0],
      allChapters: seed.chapters,
      stepKey: 'step3_draft',
      fogOfWarEnabled: true,
      outlineSpec: partial,
      mode: 'scene_by_scene',
      sceneNo: 1,
    });
    assert.ok(compiled.layer3SurgicalDynamicPayload.includes('Mia bước vào.'));
  });

  it('sanitizes string rpg_delta values, preserves V2 arc tables on arc_03_marks, and avoids map_summary duplication', async () => {
    const seed = cloneSeed();
    const noop = async () => {};
    const adapter = new Proxy({ mode: 'local' }, { get: (_t, p) => (p === 'mode' ? 'local' : noop) }) as StorageAdapter;

    const v2TableMd = [
      '# 03. V2 Table Arc',
      'Era: Kỷ Nguyên II',
      'MapMode: SAME_MAP',
      '',
      '## I. Phục bút & Ma trận Tri thức',
      '- F-001: Bí mật cổ',
      '',
      '## II. Biến động nhân vật',
      '- CHAR_RYAN: Đang điều tra',
      '',
      '## III. Cụm diễn biến',
      '| Cụm | Nhịp & Diễn biến | Tông | Hook |',
      '| :--- | :--- | :--- | :--- |',
      '| Ch.137 | [»] Điều tra tầng 40 | T2 | Hook: Chìa khóa [ĐANG CHẠY] |',
      '| Ch.138 | [◎] Đánh trùm | T3 | Hook: Cổng mở |',
      '',
      '## IV. Bản đồ & Quy luật',
      'Tầng 40 là khu cấm không có luật W.',
    ].join('\n');

    const parsed = parseV2ArcMarkdown(v2TableMd);
    const arc = {
      id: 'arc-v2-test',
      project_id: seed.projects[0].id,
      arc_code: parsed.arc_code,
      title: parsed.title,
      era: parsed.era,
      map_mode: parsed.map_mode,
      status: 'active' as const,
      raw_md: v2TableMd,
      parsed_sections: parsed.parsed_sections,
      updated_at: '',
    };

    // Export should not duplicate map_summary when sec4 has no W laws
    const exported = exportV2ArcMarkdown(arc);
    assert.equal(exported.split('Tầng 40 là khu cấm không có luật W.').length - 1, 1);

    const delta: LockinDelta = {
      summary_short: 'Chốt chương',
      no_repeat_checklist: '',
      bridge_excerpt: '',
      rpg_delta: {
        stat_changes: { str: '+2' as unknown as number, con: 'not-a-num' as unknown as number },
        currency_delta: { gold: '+3' as unknown as number },
        inventory_add: ['Chìa khóa đồng' as unknown as { name: string; qty: string; location: string }],
        inventory_remove: [{ name: 'Thuốc giải' } as unknown as string],
      },
      codex_updates: [],
      knowledge_updates: [],
      foreshadowing_updates: [],
      arc_03_marks: [{ cluster_id: 'Ch.137', new_status: '[ĐÃ XONG - Ch.137]' }],
      milestone_alerts: [],
    };

    const res = await commitAtomicLockinDelta(delta, {
      adapter,
      project: seed.projects[0],
      settings: {} as never,
      ruleDocs: seed.rule_docs,
      codexEntries: seed.codex_entries,
      knowledgeMatrix: seed.knowledge_matrix,
      rpgState: seed.rpg_state[0] ?? null,
      activeArc: arc,
      chapter: seed.chapters[0],
      allChapters: seed.chapters,
    });

    assert.equal(res.updatedRpg?.stats.str, seed.rpg_state[0].stats.str + 2);
    assert.equal(res.updatedRpg?.stats.con, seed.rpg_state[0].stats.con);
    assert.equal(res.updatedRpg?.currency.gold, seed.rpg_state[0].currency.gold + 3);
    assert.ok(res.updatedRpg?.inventory.some((i) => i.name === 'Chìa khóa đồng'));
    assert.ok(res.updatedArc?.raw_md.includes('| Cụm | Nhịp & Diễn biến | Tông | Hook |'));
    assert.ok(res.updatedArc?.raw_md.includes('[ĐÃ XONG - Ch.137]'));
    assert.equal(
      res.updatedArc?.parsed_sections.beat_cluster_table?.find((r) => r.cluster_id === 'Ch.137')?.status,
      '[ĐÃ XONG - Ch.137]',
    );
  });

  it('respects fastOutlineMode in commitExternalStepOutput, resolves per_stage maintenance slots, and guards Drive skill detection', async () => {
    const seed = cloneSeed();
    const adapter = { savePipelineRun: async () => {} } as unknown as StorageAdapter;
    const run = createPipelineRun(seed.projects[0].id, 137, 'scene_by_scene');
    const updated = await commitExternalStepOutput(
      run,
      'step1_outline',
      JSON.stringify({ chapter_goal: 'test', guardrails: [], chapter_laws: [], scenes: [] }),
      {
        adapter,
        project: seed.projects[0],
        settings: { fastOutlineMode: true, checkpoint1PauseEnabled: false } as never,
        ruleDocs: seed.rule_docs,
        codexEntries: seed.codex_entries,
        knowledgeMatrix: seed.knowledge_matrix,
        rpgState: null,
        activeArc: null,
        chapter: seed.chapters[0],
        allChapters: seed.chapters,
      },
    );
    assert.equal(updated.current_step, 'step3_draft');

    // Per-stage maintenance routing should honor DeepSeek matrix slot even if global aiProvider is gemini
    const maintSlot = resolveMaintenanceSlot({
      routingMode: 'per_stage',
      aiProvider: 'gemini',
      geminiModel: 'gemini-helium',
      deepseekModel: 'deepseek-chat',
      thinkingLevel: 'medium',
      stepModelMatrix: {
        step4_logic_audit: { provider: 'deepseek', model: 'deepseek-chat', thinking: 'on' },
      },
    } as never);
    assert.deepEqual(maintSlot, {
      provider: 'deepseek',
      model: 'deepseek-flash',
      thinkingLevel: 'high',
    });

    // Normal chapter/note names containing "Bước 3" or "step 2" mid-title must NOT be classified as skills
    assert.deepEqual(classifyDriveFileName('Chương 15 - Bước 3 tiến quân.md'), {
      docType: 'chapter',
      suggestedKey: 'ch_15',
    });
    assert.deepEqual(classifyDriveFileName('Ghi chú kế hoạch step 2.txt'), {
      docType: 'other',
      suggestedKey: null,
    });

    // Apps Script returning docType="other" for skill_draft must fall back to client classifyDriveFileName
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          ok: true,
          count: 1,
          folderId: null,
          files: [
            {
              id: 's1',
              name: 'skill_draft - Bước 3.md',
              mimeType: 'text/markdown',
              isGoogleDoc: false,
              docType: 'other',
              suggestedKey: null,
              updatedAt: new Date().toISOString(),
              size: 100,
              url: '',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )) as typeof fetch;
    try {
      const res = await listDriveFiles({
        mode: 'apps_script',
        bridgeUrl: 'https://script.google.com/macros/s/abc/exec',
        bridgeSecret: 'sec',
        folderId: '',
      });
      assert.equal(res.files[0].docType, 'rule_doc');
      assert.equal(res.files[0].suggestedKey, 'skill_draft');
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});

describe('Real-workflow parser, Relationship Matrix, granular 00b/00d, and parallel Step 4+5 upgrades', () => {
  it('parses real nested-bullet 01. HỒ SƠ NÓNG into individual active & dormant characters, RPG state, relationships, guardrails, and clean F-xxx titles', () => {
    const md = `# 01. HỒ SƠ NÓNG — TRUYỆN MẪU

## I. RÀO CHẮN BÍ MẬT HIỆN HÀNH
- **AI Hệ Thống:** Duy nhất MC biết; cấm lộ không gian ẩn.

### Ranh giới nhận thức MC / Sự kiện chưa lộ hậu quả
- **Hồ Cổ:** MC chưa biết nguyên nhân dị biến.

## II. TRẠNG THÁI HIỆN TẠI CỦA KAI (Hết Chương 50)
- **Định danh & Ngoại hình (tham chiếu):** Nhân loại, 22 tuổi, Kiếm Sĩ Sơ cấp.
- **Khẩu khí & Xưng hô:** Thẳng thắn, thực tế.
- **Vị trí & Thể trạng:** Đang nghỉ tại tiểu viện phía Tây.

### Bảng Chỉ Số & Kỹ Năng
Kai
Tuổi: 22
Chức Nghiệp: Ảnh Kiếm Sĩ (Sơ cấp — Nhị Giai)
Lực Lượng: 21
Thể Chất: 20
Nhanh Nhẹn: 23
Tinh Thần: 12
Đặc Tính: Ám Nhận
Sở Trường: Chân • Kiếm Sĩ
Công Pháp: Bàn Thạch Hô Hấp Pháp, Tinh Hải Minh Tưởng Pháp
Kỹ Năng:
- Cơ Sở Kiếm Thuật cấp 4 (38/100)
- Ảnh Tập cấp 2 (40/100)
- **Nền tĩnh:** (+20% trần mọi cảnh giới — Sơ cấp trần 48).
- **AI Lilith hiện tại:** Mốc 0 (≤0,5m).

### Trang Bị, Tài Sản & Hậu Phương
- **Mang theo:** Ma Đạo Kiếm – Khinh Ảnh, Vòng Tay Không Gian (~5 kim 97 ngân), Thần Hi dây chuyền (còn 2/3 lần).
- **Tại tiểu viện:** Trường Cung, bộ dụng cụ luyện kim.
- **Tài sản & Nguồn thu:** Sạch nợ, 9 Điểm Cống Hiến.

## III. HỒ SƠ NHÂN VẬT & QUAN HỆ ĐANG HOẠT ĐỘNG

### 1. Dàn nữ chính đang đồng hành
- **Lyra (Chính cung):**
  - **Định danh & Ngoại hình (tham chiếu):** Nhân loại, 18 tuổi, Mục Sư.
  - **Khẩu khí & Xưng hô:** Ấm áp, chín chắn.
  - **Cơ chế Công pháp & Kỹ năng từ A–Z:**
    - **Thánh Quang Tiễn:** Xuyên phá mục tiêu và gây lóa mắt.
  - **Ranh giới nhận thức & Trạng thái:** CHƯA BIẾT AI Hệ Thống và chưa từng gặp Sera. Đã trở về tiểu viện phía Tây; thể trạng bình an.
- **Mina:**
  - **Định danh & Ngoại hình (tham chiếu):** Dạ Ảnh Miêu, Linh Trù Sư.
  - **Ranh giới nhận thức & Trạng thái:** Đang luyện kỹ năng trong bếp; CHƯA BIẾT nội tình gia tộc đối thủ.

### 3. Bảng Quan Hệ Đang Hoạt Động
| Cặp | Mức độ | Ranh giới hiện tại |
| --- | --- | --- |
| Kai ↔ Lyra & Mina | Người yêu | Sống chung tại tiểu viện. |
| Lyra ↔ Sera | Chưa gặp | Chưa từng gặp mặt. |

### 4. Tầng Tạm Khuất Tuyến
- **Sera Vance:**
  - **Định danh & Ngoại hình:** Nhân loại, Sơ cấp Tam Giai.
  - **Khẩu khí & Ranh giới:** Lạnh lùng, dứt khoát; giữ kín thân phận Công chúa; CHƯA BIẾT AI Hệ Thống.
  - **Trạng thái & Mốc hẹn:** Đã rời thành về Vương đô, hẹn tái ngộ.

## V. SỔ THEO DÕI PHỤC BÚT NÓNG
- **F-002 \\[ĐANG XỬ LÝ\\]:** Vụ thảo dược lạ (điều tra thương hội); ngọc bội nứt chờ sửa.
`;

    const parsed = parseHotProfile01Markdown(md);
    const byCode = new Map(parsed.items.map((i) => [i.code, i]));

    // Active MC + RPG profile
    const kai = byCode.get('CHAR_KAI');
    assert.ok(kai);
    assert.equal(kai.name, 'Kai');
    assert.ok(parsed.rpgProfile);
    assert.equal(parsed.rpgProfile.entity_code, 'CHAR_KAI');
    assert.equal(parsed.rpgProfile.chapter_num, 50);
    assert.equal(parsed.rpgProfile.stats?.agi, 23);
    assert.equal(parsed.rpgProfile.stat_caps?.current_cap, 48);
    assert.equal(parsed.rpgProfile.skills?.length, 2);
    assert.equal(parsed.rpgProfile.currency?.gold, 5);
    assert.equal(parsed.rpgProfile.currency?.silver, 97);
    assert.equal(parsed.rpgProfile.currency?.contribution, 9);
    assert.ok(parsed.rpgProfile.inventory?.some((i) => i.location === 'dorm' && i.name.includes('Trường Cung')));

    // Nested-bullet active characters (NOT grouped under "Dàn nữ chính")
    assert.ok(!byCode.has('CHAR_DAN_NU_CHINH_DANG_DONG_H'));
    const lyra = byCode.get('CHAR_LYRA');
    assert.ok(lyra);
    assert.equal(lyra.status, 'active');
    assert.ok(lyra.current_state.includes('tiểu viện phía Tây'));
    assert.ok(!lyra.current_state.includes('Xuyên phá mục tiêu')); // Nested skill line stayed in public_layer
    assert.ok(lyra.public_layer?.includes('Thánh Quang Tiễn'));
    assert.ok(lyra.secret_layer?.includes('CHƯA BIẾT AI Hệ Thống'));

    const mina = byCode.get('CHAR_MINA');
    assert.ok(mina);
    assert.ok(mina.current_state.includes('trong bếp'));
    assert.ok(mina.secret_layer?.includes('CHƯA BIẾT'));

    // Nested-bullet dormant character + short alias + giữ kín -> secret_layer
    const sera = byCode.get('CHAR_SERA_VANCE');
    assert.ok(sera);
    assert.equal(sera.status, 'dormant');
    assert.ok(sera.aliases?.includes('Sera'));
    assert.ok(sera.voice_speech?.includes('Lạnh lùng'));
    assert.ok(!sera.voice_speech?.includes('giữ kín'));
    assert.ok(sera.secret_layer?.includes('giữ kín thân phận Công chúa'));
    assert.ok(sera.current_state.includes('Vương đô'));

    // Relationship matrix + Mục I subheading guardrails + clean F-002 name
    assert.equal(parsed.relationships.length, 2);
    assert.ok(byCode.get('REL_MATRIX')?.category === 'relationship');
    assert.equal(parsed.guardrails.length, 2);
    const f002 = byCode.get('F-002');
    assert.ok(f002);
    assert.equal(f002.name, 'Vụ thảo dược lạ');
  });

  it('splits large 00b. TẦNG A bullet sections into granular branches and cuts loaded size by >=60%', () => {
    const filler = 'Chi tiết điều kiện biên và giới hạn tiêu hao năng lượng. '.repeat(20);
    const doc00b = `# 00b. SỔ LUẬT NỀN

## IV. TẦNG A — CANON CỨNG
- **Hệ thống Linh Hoàn:** Gồm Thể Lực Hoàn, Ma Lực Hoàn, Tam Vị Linh Hoàn; bảo quản trong Bảo Tiên Ma Hạp. ${filler}
- **Quá trình tu luyện (Hô Hấp Pháp & Minh Tưởng Pháp):** Thức Hải chỉ chứa Tinh Thần Lực và Ô Ma Pháp. ${filler}
- **Vòng Tay Không Gian & Truyền Tống Trận:** Cấm chứa sinh vật sống và cấm lồng 2 trang bị không gian. ${filler}
- **Cơ Chế Trận Pháp & Phân Cấp:** Gồm **mạch trận**, **Trận Kỳ**, **Trận Bàn** (trần ≤5 Phù Văn/linh kiện). ${filler}
- **Hệ thống 3 Hệ Độc:** Độc tự nhiên, Độc Luyện Kim (giải bằng **Giải Độc Dược Thủy**), Độc Hệ 3. ${filler}
`;

    const branches = splitIntoGranularBranches(doc00b);
    const tangABranches = branches.filter((b) => b.heading.includes('TẦNG A'));
    assert.equal(tangABranches.length, 5);

    const extracted = extractRelevant00bBranches(
      doc00b,
      'Nhân vật dựng Trận Kỳ và Trận Bàn nối mạch trận để khóa lối đi.',
    );
    assert.equal(extracted.matchedHeadings.length, 1);
    assert.ok(extracted.matchedHeadings[0].includes('Cơ Chế Trận Pháp'));
    assert.ok(extracted.text.includes('trần ≤5 Phù Văn/linh kiện'));
    assert.ok(extracted.reductionPct >= 60);
  });

  it('compiles 00d. bold comma-lists with inline arrows while guarding whitelists and conditional qualifiers', () => {
    const doc00d = `# 00d. BẢNG TỪ CẤM
## 0. TOP LỖI ĐỎ
- **Từ lạc hệ hay lọt:** "quét" dùng cho mắt thường (→ quan sát); "gã" với phe ta; tắt ngấm (→ tắt); mới toanh (→ mới).
## 2. Từ tiên hiệp & hệ năng lượng
- **Từ tu tiên cứng:** Linh Khí, Tụ Khí, Trúc Cơ, Kim Đan.
- **Từ kiếm hiệp:** cao thủ (→ cường giả), đa tạ (ưu tiên cảm ơn với người ngang hàng; chỉ giữ đa tạ với bề trên).
- **Cụm năng lượng lạc hệ:** đấu khí, huyết khí, kiếm khí. (Được dùng hắc khí, Đan Điền, Kinh Mạch.)
## 5. Thuật ngữ trận pháp sai
- **Thuật ngữ trận pháp sai:** cấm đường rãnh khắc / đường rãnh sáng (→ mạch trận / mạch dẫn năng lượng); cấm nguồn nuôi (→ duy trì).
## 6. Lỗi lặp nhãn tĩnh
- **Tái miêu tả:** Ngoại hình chỉ tả 1 lần.
`;

    const rules = parse00dMarkdownToRules(doc00d);
    assert.ok(rules.length >= 12);
    // Whitelist & conditional single-word safety
    assert.ok(!rules.some((r) => /hắc khí|đan điền|kinh mạch|quét|gã/i.test(r.pattern)));

    const draft =
      'Hắn dẫn hắc khí về Đan Điền, chạm vào đường rãnh sáng trên đá rồi gật đầu đa tạ một cao thủ dùng Linh Khí.';
    const lint = runTier1Lint(draft, [
      { id: 'r00d', project_id: 'p1', doc_key: '00d', title: '00d', content_md: doc00d, structured_json: rules, updated_at: '' },
    ]);
    const matchedTerms = lint.matches.map((m) => m.matchedText);
    assert.ok(matchedTerms.includes('đường rãnh sáng'));
    assert.ok(matchedTerms.includes('cao thủ'));
    assert.ok(matchedTerms.includes('Linh Khí'));
    assert.ok(matchedTerms.includes('đa tạ'));
    assert.ok(!matchedTerms.includes('hắc khí'));
    assert.ok(!matchedTerms.includes('Đan Điền'));

    // Step 6 hard fix replaces unambiguous terms but leaves conditional "đa tạ" intact
    const patched = applyHardFixesWithTracking(draft, lint.matches, []);
    assert.ok(patched.patchedText.includes('mạch trận'));
    assert.ok(patched.patchedText.includes('cường giả'));
    assert.ok(patched.patchedText.includes('đa tạ'));
  });

  it('injects Relationship Matrix & compact RPG state in Step 1/4, slices relationships surgically in Step 3, and skips REL_MATRIX in alias scan', () => {
    const seed = cloneSeed();
    const relEntry = {
      id: 'rel-1',
      project_id: seed.projects[0].id,
      code: 'REL_MATRIX',
      category: 'relationship' as const,
      name: 'Bảng Quan Hệ Đang Hoạt Động',
      aliases: ['Bảng Quan Hệ'],
      status: 'active' as const,
      one_line_index: '2 cặp quan hệ',
      public_layer: '- Ryan ↔ Mia [Người yêu]: Sống chung.\n- Alden ↔ Garrick [Đồng đội]: Chỉ huy.',
      secret_layer: '',
      voice_speech: '',
      current_state: '2 cặp quan hệ',
      metadata: {
        type: 'relationship_matrix',
        relationships: [
          { pair: 'Ryan ↔ Mia', level: 'Người yêu', boundary: 'Sống chung.' },
          { pair: 'Alden ↔ Garrick', level: 'Đồng đội', boundary: 'Chỉ huy.' },
        ],
      },
      updated_at: '',
    };
    const codexWithRel = [...seed.codex_entries, relEntry];

    const step1 = compileThreeLayerContext({
      project: seed.projects[0],
      ruleDocs: seed.rule_docs,
      codexEntries: codexWithRel,
      knowledgeMatrix: seed.knowledge_matrix,
      rpgState: seed.rpg_state[0] ?? null,
      activeArc: seed.arc_outlines[0] ?? null,
      chapter: seed.chapters[0],
      allChapters: seed.chapters,
      stepKey: 'step1_outline',
      fogOfWarEnabled: true,
    });
    assert.ok(step1.sharedContextPrefix.includes('BẢNG QUAN HỆ ĐANG HOẠT ĐỘNG'));
    assert.ok(step1.sharedContextPrefix.includes('Alden ↔ Garrick'));
    assert.ok(step1.sharedContextPrefix.includes('CHỈ SỐ & KHO ĐỒ HIỆN TẠI'));
    assert.ok(!step1.layer3SurgicalDynamicPayload.includes('BẢNG QUAN HỆ ĐANG HOẠT ĐỘNG'));
    assert.ok(!step1.layer3SurgicalDynamicPayload.includes('CHỈ SỐ & KHO ĐỒ HIỆN TẠI'));
    assert.ok(!step1.layer3SurgicalDynamicPayload.includes('REL_MATRIX |'));

    const step3 = compileThreeLayerContext({
      project: seed.projects[0],
      ruleDocs: seed.rule_docs,
      codexEntries: codexWithRel,
      knowledgeMatrix: seed.knowledge_matrix,
      rpgState: seed.rpg_state[0] ?? null,
      activeArc: seed.arc_outlines[0] ?? null,
      chapter: seed.chapters[0],
      allChapters: seed.chapters,
      stepKey: 'step3_draft',
      fogOfWarEnabled: true,
      selectedCodexCodes: ['CHAR_RYAN', 'CHAR_MIA'],
      mode: 'full_chapter',
    });
    assert.ok(step3.layer3SurgicalDynamicPayload.includes('Ryan ↔ Mia'));
    assert.ok(!step3.layer3SurgicalDynamicPayload.includes('Alden ↔ Garrick'));

    // scanAliasesInOutline must ignore REL_MATRIX even if beat mentions "Bảng Quan Hệ"
    const missed = scanAliasesInOutline(
      {
        chapter_goal: 'Xem Bảng Quan Hệ',
        guardrails: [],
        chapter_laws: [],
        scenes: [
          {
            scene_no: 1,
            tone_key: 'tone_1',
            pov_code: 'CHAR_RYAN',
            codex_codes: ['CHAR_RYAN'],
            law_codes: [],
            beats: [{ speed: 'Vừa', text: 'Kiểm tra Bảng Quan Hệ.' }],
            scene_end_hook: '',
          },
        ],
      },
      codexWithRel,
    );
    assert.ok(!missed.includes('REL_MATRIX'));
  });

  it('surgically slices large 03. Sub-Arcs by active chapter cluster & [W...] tags while keeping Layer 1 cache-invariant and including compact 00c. in Step 1', () => {
    const seed = cloneSeed();
    const pad = 'Chi tiết bối cảnh và diễn biến cốt lõi của cụm nhịp trong tiểu mạch. '.repeat(10);
    const largeArcMd = `# 03. ĐẠI CƯƠNG TƯƠNG LAI — CHẶNG 4
(Chặng đang chạy — đã xong Ch.132–139, kế tiếp Ch.140+)

## I. SỔ PHỤC BÚT & MA TRẬN RANH GIỚI THÔNG TIN
- F-004: Tranh đấu Hắc Nha
- F-005: AI Lilith mở Mốc 1

## II. BIẾN ĐỘNG NHÂN VẬT HOẠT ĐỘNG CHẶNG
- Ryan: Đầu chặng Sơ Nhị -> Giữa 4B lên Sơ Tam.
- Vivian: Nắm toàn quyền Thương hội Violet.

## III. ĐẠI CƯƠNG CHI TIẾT (BẢNG CỤM NHỊP) & CHỐT CHUYỂN TIẾP

### Tiểu Mạch 4A (Cụm 1–5)
| Cụm Nhịp + Số chương + Kiểu + Tông + POV | Chuỗi A -> B -> C | = Kết quả & Móc câu | Neo & Cấm lộ |
| --- | --- | --- | --- |
| [ĐÃ XONG - Ch.132–133] Cụm 1 [Ch.132–133] | A: Đón Vivian rời thẩm tra. ${pad} | Kết quả: Vivian nắm trọn Violet. | [W1] [F-004] |
| [ĐÃ XONG - Ch.135–136] Cụm 3 [Ch.135–136] | A: Quân viễn chinh tiến vào hầm ngục. ${pad} | Kết quả: Bị nhốt phòng đá. | [W1] [W2] |
| [ĐÃ XONG - Ch.138–139] Cụm 5 [Ch.138–139] | A: Đánh Trùm Khôi Lỗi tầng 40 bằng trận pháp cổ. ${pad} | Kết quả: Hạ Trùm tầng 40, thu đồ phổ Phù Văn. | [W1] [W3] [W5] |

### Tiểu Mạch 4B (Cụm 6–10)
| Cụm Nhịp + Số chương + Kiểu + Tông + POV | Chuỗi A -> B -> C | = Kết quả & Móc câu | Neo & Cấm lộ |
| --- | --- | --- | --- |
| Cụm 6 [2 ch. · Ch.140–141] · Tông: Ch.140 T1 | A: Đầu Đông, Ryan luyện Tinh Hải Minh Tưởng Pháp đẩy Tinh Thần 11 -> 20 mở Lilith Mốc 1; chế Bảo Tiên Ma Hạp. ${pad} | Kết quả: Mở khóa Lilith Mốc 1; chế Bảo Tiên Ma Hạp. Hook 1: Lilith khoe đa luồng nhẹ. | [W2] [W3] [W5] |
| Cụm 7 [3 ch. · Ch.142–144] · Tông: T2 | A: Dựng xưởng 3 khâu đánh sập Hắc Nha và đột phá Sơ Tam. ${pad} | Kết quả: Đánh sập Hắc Nha. Hook: Đêm tuyết Vivian hẹn riêng. | [W3] [W5] |
| Cụm 9 [2 ch. · Ch.147–148] · Tông: T2 | A: Thăng Mạo hiểm giả Cấp B nhận Hoàng Kim Huy Chương và Giáp Ma Đạo. ${pad} | Kết quả: Chạm đỉnh chiến lực địa phương. | [W4] [W5] |
| Cụm 10 [1 ch. · Ch.149] · Tông: T1 | A: Rời cổng thành Ravenfall tiến về Vương đô Lothian. ${pad} | Kết quả: Khép chặng sang 05.1a. | [W4] [F-002] |

### Chốt Chuyển Tiếp Sang 05.1a
- Thực lực cuối chặng: Ryan Sơ Tam hậu kỳ, Cấp B, rời Ravenfall.

## IV. TÓM TẮT BẢN ĐỒ & KHO LUẬT ĐỘC QUYỀN CHẶNG

### Tóm Tắt Bản Đồ Cập Nhật
- Thành Ravenfall — Trọng trấn Hầm Ngục — Bước vào mùa Đông.

### Mẫu Hậu Phương & Dòng Tiền Xuyên Bản Đồ
- Walter trấn thủ xưởng Ravenfall sau khi rời sang 05.1a.

### Kho Luật Độc Quyền Chặng 4
- **[W1] Trùm tầng 40:** Trùm Khôi Lỗi lực 1,6–4 tấn, cấm Ryan đỡ trực diện.
- **[W2] Thời hạn Tam Vị Linh Hoàn:** Hộp thường giữ 3–4h, Bảo Tiên Ma Hạp giữ 3–7 ngày.
- **[W3] Bảo Tiên Ma Hạp & Mẫu Ấn:** 4 Phù Văn Bậc 0 đóng ngắt luân phiên.
- **[W4] Hạng B & Giáp Ma Đạo:** Hoàng Kim Huy Chương Cấp B có Hộ Chủ Quang Thuẫn.
- **[W5] Khóa AI Lilith:** Tinh Thần chạm 20 mở Mốc 1 (tầm quét 2–3m).
`;

    const largeArc = {
      ...seed.arc_outlines[0],
      raw_md: largeArcMd,
    };
    const ch140 = { ...seed.chapters[0], chapter_num: 140, title: 'Đột phá Mốc 1' };
    const ch142 = { ...seed.chapters[0], chapter_num: 142, title: 'Dựng công xưởng' };

    const split140 = splitArcStaticAndProgress(largeArc, ch140);
    const split142 = splitArcStaticAndProgress(largeArc, ch142);

    // Layer 1 static core MUST be 100% identical across Ch.140 and Ch.142 (zero cache bust!)
    assert.equal(split140.staticMd, split142.staticMd);
    assert.ok(split140.arcReductionPct >= 30);
    // Layer 1 keeps Mục I/II/Map, strips Mục III table & Chốt Chuyển Tiếp & Mẫu Hậu Phương
    assert.ok(split140.staticMd.includes('F-005: AI Lilith mở Mốc 1'));
    assert.ok(split140.staticMd.includes('Thành Ravenfall'));
    assert.ok(!split140.staticMd.includes('Hoàng Kim Huy Chương Cấp B'));
    assert.ok(!split140.staticMd.includes('Chốt Chuyển Tiếp Sang 05.1a'));

    // Layer 3 slice for Ch.140 includes Cụm 6 + tagged [W2][W3][W5], excludes [W1][W4] & far-future Cụm 9/10 spoilers
    assert.ok(split140.activeClusterSlice.includes('Cụm 6 [2 ch. · Ch.140–141]'));
    assert.ok(split140.activeClusterSlice.includes('[W2]'));
    assert.ok(split140.activeClusterSlice.includes('[W3]'));
    assert.ok(split140.activeClusterSlice.includes('[W5]'));
    assert.ok(!split140.activeClusterSlice.includes('[W1] Trùm tầng 40'));
    assert.ok(!split140.activeClusterSlice.includes('[W4] Hạng B'));
    assert.ok(!split140.activeClusterSlice.includes('rời cổng thành Ravenfall'));

    // Step 1 compiled prompt includes active cluster slice (no full 00c. dump) and Step 5 keeps 00a-only Layer 1
    const step1 = compileThreeLayerContext({
      project: seed.projects[0],
      ruleDocs: seed.rule_docs,
      codexEntries: seed.codex_entries,
      knowledgeMatrix: seed.knowledge_matrix,
      rpgState: seed.rpg_state[0] ?? null,
      activeArc: largeArc,
      chapter: ch140,
      allChapters: seed.chapters,
      stepKey: 'step1_outline',
      fogOfWarEnabled: true,
    });
    assert.ok(step1.sharedContextPrefix.includes('03_ACTIVE_SLICE'));
    assert.ok(!step1.layer3SurgicalDynamicPayload.includes('03_ACTIVE_SLICE'));
    assert.ok(step1.layer3SurgicalDynamicPayload.includes('[00C'));

    const step3Check = compileThreeLayerContext({
      project: seed.projects[0],
      ruleDocs: seed.rule_docs,
      codexEntries: seed.codex_entries,
      knowledgeMatrix: seed.knowledge_matrix,
      rpgState: seed.rpg_state[0] ?? null,
      activeArc: largeArc,
      chapter: ch140,
      allChapters: seed.chapters,
      stepKey: 'step3_draft',
      fogOfWarEnabled: true,
    });
    assert.ok(!step3Check.layer3SurgicalDynamicPayload.includes('[00C'));

    const step5 = compileThreeLayerContext({
      project: seed.projects[0],
      ruleDocs: seed.rule_docs,
      codexEntries: seed.codex_entries,
      knowledgeMatrix: seed.knowledge_matrix,
      rpgState: seed.rpg_state[0] ?? null,
      activeArc: largeArc,
      chapter: ch140,
      allChapters: seed.chapters,
      stepKey: 'step5_style_audit',
      fogOfWarEnabled: true,
    });
    assert.ok(step5.layer1FrozenCachePrefix.includes('[00A'));
    assert.ok(!step5.layer1FrozenCachePrefix.includes('[00C'));
  });

  it('defines DEEPSEEK_OPTIMAL_MATRIX with deepseek-flash and tailored thinking levels per step', () => {
    assert.equal(DEEPSEEK_OPTIMAL_MATRIX.step1_outline.model, 'deepseek-flash');
    assert.equal(DEEPSEEK_OPTIMAL_MATRIX.step1_outline.thinking, 'high');
    assert.equal(DEEPSEEK_OPTIMAL_MATRIX.step2_outline_audit.model, 'deepseek-flash');
    assert.equal(DEEPSEEK_OPTIMAL_MATRIX.step2_outline_audit.thinking, 'low');
    assert.equal(DEEPSEEK_OPTIMAL_MATRIX.step4_logic_audit.model, 'deepseek-flash');
    assert.equal(DEEPSEEK_OPTIMAL_MATRIX.step4_logic_audit.thinking, 'high');
    assert.equal(DEEPSEEK_OPTIMAL_MATRIX.step3_draft.model, 'deepseek-flash');
    assert.equal(DEEPSEEK_OPTIMAL_MATRIX.step3_draft.thinking, 'off');
    assert.equal(DEEPSEEK_OPTIMAL_MATRIX.step5_style_audit.model, 'deepseek-flash');
    assert.equal(DEEPSEEK_OPTIMAL_MATRIX.step5_style_audit.thinking, 'low');
    assert.equal(DEEPSEEK_OPTIMAL_MATRIX.step7_lockin.model, 'deepseek-flash');
    assert.equal(DEEPSEEK_OPTIMAL_MATRIX.step7_lockin.thinking, 'low');
  });
});

describe('Real Story Bible PDF alignment & Wave 1-3 regressions', () => {
  it('extracts inverse mappings from real 00c bullets and attaches them to 00d lint hits', () => {
    const md00c = [
      '# 00c. Bảng Xoay Vòng Từ Vựng',
      '● **Biểu cảm quen tay:** thoáng sững (thay "khựng"), nhíu mày (thay chuẩn cho "chíu mày / cau mày")',
    ].join('\n');
    const md00d = [
      '# 00d. Bảng Từ Cấm',
      '## 2. Từ cấm cứng',
      '- **Biểu cảm lỗi:** chíu mày, cau mày',
      '## 4. Từ tủ AI lặp dày',
      '- **Từ lặp:** lập tức, gốc gọn (quát gọn, nói gọn), nhanh thừa nghĩa (liếc nhanh → liếc; quét nhanh → quan sát)',
    ].join('\n');

    const rules00c = parse00cMarkdownToRules(md00c);
    assert.ok(rules00c.some((r) => r.pattern === 'chíu mày' && r.replacements?.includes('nhíu mày')));
    assert.ok(rules00c.some((r) => r.pattern === 'cau mày' && r.replacements?.includes('nhíu mày')));
    assert.ok(!rules00c.some((r) => /biểu cảm quen tay/i.test(r.pattern)));

    const rules00d = parse00dMarkdownToRules(md00d);
    assert.ok(rules00d.some((r) => r.note.includes('gốc gọn') && r.pattern.includes('quát gọn')));
    assert.ok(rules00d.some((r) => r.note.includes('nhanh thừa nghĩa') && r.pattern.includes('liếc nhanh')));
    assert.ok(rules00d.some((r) => r.pattern.includes('lập tức') && r.kind === 'frequency_cliche'));

    const docs: RuleDocRecord[] = [
      { id: 'c', project_id: 'p', doc_key: '00c', title: '00c', content_md: md00c, structured_json: rules00c, updated_at: '' },
      { id: 'd', project_id: 'p', doc_key: '00d', title: '00d', content_md: md00d, structured_json: rules00d, updated_at: '' },
    ];
    // 1st hit of "lập tức" must NOT be flagged, while "chíu mày" MUST suggest "nhíu mày"
    const report = runTier1Lint('Ryan lập tức nhìn sang và chíu mày.', docs);
    assert.ok(!report.matches.some((m) => m.matchedText.toLowerCase() === 'lập tức'));
    const badMatch = report.matches.find((m) => m.matchedText.toLowerCase() === 'chíu mày');
    assert.ok(badMatch);
    assert.ok(badMatch?.suggestions.includes('nhíu mày'));
  });

  it('detects adjacent-sentence repeats, backticks, Lilith ancient units, skill cap format, and tone-scoped checks', () => {
    const sample = [
      'Ryan `đứng` dậy. [Cảnh báo: còn 2 canh giờ nữa].',
      'Hỏa Cầu cấp 5 (80/100) đã sáng.',
      'Ryan khẽ cười. Mia khẽ gật.',
      '',
      'Câu một dài hơn. Câu hai dài hơn. Câu ba dài hơn. Câu bốn dài hơn.',
      '',
      'RẦM! OÀNG! KENG! PHẬP! XOẸT!',
    ].join('\n');

    const report = runTier1Lint(sample, [], 'tone_3');
    assert.ok(report.matches.some((m) => m.ruleCode === '00d.FMT.BT'));
    assert.ok(report.matches.some((m) => m.ruleCode === '00a.LILITH.UNIT'));
    assert.ok(report.matches.some((m) => m.ruleCode === '00a.SKILL.MAX'));
    assert.ok(report.matches.some((m) => m.ruleCode === 'TONE.TONE_3.PARA'));
    assert.ok(report.matches.some((m) => m.ruleCode === 'TONE.3.SFX'));
    assert.ok((report.adjacentRepeatAlerts ?? []).some((a) => a.term === 'khẽ'));
  });

  it('parses real 03. 3-col Knowledge Matrix, multi-code F-xxx, bold Sec II deltas, and patches col0', () => {
    const md = [
      '# 03. ĐẠI CƯƠNG CHẶNG 4',
      '## I. PHỤC BÚT & MA TRẬN TRI THỨC',
      '| Mã & Phục bút | Trạng thái & Loại | Vai trò tại Chặng 4 | Mắt xích nối tiếp |',
      '| --- | --- | --- | --- |',
      '| F-007 & F-002. Huyết Ấn | Đang mở | Gợi manh mối | Ch.145 |',
      '',
      '| Đối tượng | ĐÃ BIẾT | CHƯA BIẾT / CẤM LỘ |',
      '| --- | --- | --- |',
      '| Julia | Thân phận dược sư | Bí mật Lilith Mốc 2 |',
      '## II. BIẾN ĐỘNG NHÂN VẬT',
      '- **Vivian Violet:** Xuất hiện tại sảnh đấu giá.',
      '## III. CỤM DIỄN BIẾN',
      '| Cụm & Chương | Diễn biến chính | Tông & Móc | Neo & Cấm lộ |',
      '| --- | --- | --- | --- |',
      '| Cụm 6 [Ch.140] | Ryan thử nghiệm trận | T2 Hook: Ấn nứt | Cấm lộ Lilith |',
    ].join('\n');

    const parsed = parseV2ArcMarkdown(md);
    const fCodes = (parsed.parsed_sections.foreshadowing_table ?? []).map((f) => f.code);
    assert.deepEqual(fCodes, ['F-007', 'F-002']);

    const km = parsed.parsed_sections.knowledge_matrix_table ?? [];
    assert.equal(km.length, 1);
    assert.equal(km[0].known_by_raw, 'Thân phận dược sư');
    assert.equal(km[0].unknown_to_raw, 'Bí mật Lilith Mốc 2');
    assert.equal(km[0].hard_guardrail, true);

    assert.equal(parsed.parsed_sections.char_delta_list?.[0]?.entity_code, 'CHAR_VIVIAN_VIOLET');
    assert.equal(parsed.parsed_sections.beat_cluster_table?.[0]?.hook, 'Ấn nứt');

    const arcRecord = {
      id: 'arc-test',
      project_id: 'p1',
      arc_code: '03.',
      title: 'Test',
      era: 'Kỷ Nguyên I' as const,
      map_mode: 'SAME_MAP' as const,
      status: 'active' as const,
      raw_md: md,
      parsed_sections: parsed.parsed_sections,
      updated_at: '',
    };
    const marked = applyArc03StatusMarks(arcRecord, [
      { cluster_id: 'Cụm 6', new_status: '[ĐÃ XONG - Ch.140]' },
    ]);
    assert.ok(marked.raw_md.includes('| [ĐÃ XONG - Ch.140] Cụm 6 [Ch.140] |'));
    assert.ok(!marked.raw_md.includes('Cấm lộ Lilith [ĐÃ XONG'));
  });

  it('ignores deeply indented ● skill bullets and unpacks Vòng Tay Không Gian into spatial_ring items', () => {
    const md01 = [
      '# 01. HỒ SƠ NÓNG',
      '## I. RÀO CHẮN & BÍ MẬT',
      '- Julia chưa biết bí mật AI Lilith.',
      '## II. TRẠNG THÁI HIỆN TẠI CỦA RYAN',
      '### Trang Bị, Tài Sản & Hậu Phương',
      '- **Mang theo:** Vòng Tay Không Gian (bên trong: Toái Tinh Hô Hấp Pháp, 3 lọ Cường Hóa Dược Tề, dao khắc)',
      '## III. NHÂN VẬT ĐANG HOẠT ĐỘNG',
      '### 1. Dàn nữ chính đang đồng hành',
      '● **Julia (Mục sư):** Đồng hành tuyến đầu.',
      '  ● **Tiểu Trị Liệu Thuật:** Hồi thương nhẹ.',
      '  ● **Thánh Quang Thuẫn:** Chắn sát thương.',
    ].join('\n');

    const parsed = parseHotProfile01Markdown(md01);
    const charNames = parsed.items.filter((i) => i.category === 'character').map((i) => i.name);
    assert.ok(charNames.includes('Julia'));
    assert.ok(!charNames.includes('Tiểu Trị Liệu Thuật'));
    assert.ok(!charNames.includes('Thánh Quang Thuẫn'));

    const ringItems = parsed.rpgProfile?.inventory ?? [];
    assert.ok(ringItems.some((i) => /Vòng Tay Không Gian/i.test(i.name)));
    assert.ok(ringItems.some((i) => /Toái Tinh Hô Hấp Pháp/i.test(i.name) && i.location === 'spatial_ring'));
    assert.ok(ringItems.some((i) => /Cường Hóa Dược Tề/i.test(i.name) && i.qty === '3' && i.location === 'spatial_ring'));

    const guard = parsed.guardrails[0];
    assert.ok(guard?.unknown_to?.includes('CHAR_JULIA'));
  });

  it('keeps Step 3 lean, injects no_repeat/bridge into Step 4, compact Tone into Step 5, and IDs into Step 7', () => {
    const seed = cloneSeed();
    const ch = {
      ...seed.chapters[0],
      chapter_num: 138,
      no_repeat_checklist: 'Đã kiểm kho dược.',
      bridge_excerpt: 'Đoạn nối nguyên văn cuối chương.',
    };
    const prevCh = {
      ...seed.chapters[0],
      chapter_num: 137,
      no_repeat_checklist: 'Đã khóa cửa kho.',
      bridge_excerpt: 'Ryan bước ra hành lang lạnh.',
    };

    const step3 = compileThreeLayerContext({
      project: seed.projects[0],
      ruleDocs: seed.rule_docs,
      codexEntries: seed.codex_entries,
      knowledgeMatrix: seed.knowledge_matrix,
      rpgState: seed.rpg_state[0] ?? null,
      activeArc: seed.arc_outlines[0] ?? null,
      chapter: { ...ch, outline_json: { premise: '', cliffhanger_goal: '', tone: 'tone_1', pov_code: 'CHAR_RYAN', scene_cards: [] } },
      allChapters: [prevCh, ch],
      stepKey: 'step3_draft',
      fogOfWarEnabled: true,
      selectedCodexCodes: [],
      mode: 'scene_by_scene',
      sceneNo: 1,
    });
    assert.ok(!step3.layer3SurgicalDynamicPayload.includes('[CHAR_MIA]') || !step3.layer3SurgicalDynamicPayload.includes('[NPC_'));

    const step4 = compileThreeLayerContext({
      project: seed.projects[0],
      ruleDocs: seed.rule_docs,
      codexEntries: seed.codex_entries,
      knowledgeMatrix: seed.knowledge_matrix,
      rpgState: seed.rpg_state[0] ?? null,
      activeArc: seed.arc_outlines[0] ?? null,
      chapter: ch,
      allChapters: [prevCh, ch],
      stepKey: 'step4_logic_audit',
      fogOfWarEnabled: true,
    });
    assert.ok(step4.layer3SurgicalDynamicPayload.includes('Đã khóa cửa kho.'));

    const ruleDocsWithTone = seed.rule_docs.map((d) =>
      d.doc_key === 'tone_1'
        ? { ...d, content_md: 'Nhịp nhanh vui.\nVăn mẫu\nĐoạn mẫu rất dài không được nạp vào Bước 5.' }
        : d,
    );
    const step5 = compileThreeLayerContext({
      project: seed.projects[0],
      ruleDocs: ruleDocsWithTone,
      codexEntries: seed.codex_entries,
      knowledgeMatrix: seed.knowledge_matrix,
      rpgState: seed.rpg_state[0] ?? null,
      activeArc: seed.arc_outlines[0] ?? null,
      chapter: { ...ch, outline_json: { ...ch.outline_json, tone: 'tone_1' } },
      allChapters: [prevCh, ch],
      stepKey: 'step5_style_audit',
      fogOfWarEnabled: true,
    });
    assert.ok(step5.layer2RoleOrTone.includes('Nhịp nhanh vui.'));
    assert.ok(step5.layer2RoleOrTone.includes('Đoạn mẫu rất dài không được nạp vào Bước 5.'));
    assert.ok(step5.layer2RoleOrTone.includes('[MÔ-ĐUN TÔNG ĐỐI CHIẾU GU'));
    assert.ok(!step4.layer2RoleOrTone.includes('Đoạn mẫu rất dài không được nạp vào Bước 5.'));

    const step7 = compileThreeLayerContext({
      project: seed.projects[0],
      ruleDocs: seed.rule_docs,
      codexEntries: seed.codex_entries,
      knowledgeMatrix: seed.knowledge_matrix,
      rpgState: seed.rpg_state[0] ?? null,
      activeArc: seed.arc_outlines[0] ?? null,
      chapter: ch,
      allChapters: [prevCh, ch],
      stepKey: 'step7_lockin',
      fogOfWarEnabled: true,
    });
    assert.ok(step7.layer3SurgicalDynamicPayload.includes('CỤM NHỊP 03. LIÊN QUAN'));
    assert.ok(step7.sharedContextPrefix.includes('CHỈ SỐ & KHO ĐỒ HIỆN TẠI'));
    assert.ok(!step7.layer3SurgicalDynamicPayload.includes('CHỈ SỐ & KHO ĐỒ HIỆN TẠI'));
  });

  it('retries transient HTTP 429 in invokeAIProxy and resumes Step 3 scene checkpoints with conditional ***', async () => {
    const originalFetch = globalThis.fetch;
    let calls = 0;
    globalThis.fetch = (async () => {
      calls += 1;
      if (calls === 1) {
        return new Response(JSON.stringify({ error: 'Rate limit' }), { status: 429 });
      }
      return new Response(
        JSON.stringify({
          text: 'Cảnh 2 mới viết.',
          telemetry: { provider: 'deepseek', model: 'deepseek-chat', inputTokens: 100, outputTokens: 20, cachedTokens: 0 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    try {
      const retryRes = await invokeAIProxy({
        provider: 'deepseek',
        model: 'deepseek-chat',
        thinkingLevel: 'off',
        executionMode: 'client',
        layer1FrozenPrefix: 'SYS',
        layer2RoleTone: '',
        layer3DynamicPayload: 'USER',
        stepKey: 'step3_draft',
      });
      assert.equal(calls, 2);
      assert.equal(retryRes.text, 'Cảnh 2 mới viết.');

      const seed = cloneSeed();
      const savedRuns: Array<Record<string, unknown>> = [];
      const mockAdapter = {
        savePipelineRun: async (r: Record<string, unknown>) => {
          savedRuns.push(structuredClone(r));
        },
      } as unknown as StorageAdapter;

      const run = createPipelineRun(seed.projects[0].id, 140, 'scene_by_scene');
      run.checkpoint_data.outline_spec = {
        chapter_goal: 'Test',
        guardrails: [],
        chapter_laws: [],
        scenes: [
          { scene_no: 1, tone_key: 'tone_1', pov_code: 'CHAR_RYAN', codex_codes: [], law_codes: [], beats: [], scene_end_hook: '' },
          { scene_no: 2, tone_key: 'tone_2', pov_code: 'CHAR_RYAN', codex_codes: [], law_codes: [], beats: [], scene_end_hook: '', scene_break: false },
        ],
      };
      // Pre-seed Scene 1 so Step 3 skips it and only generates Scene 2
      run.checkpoint_data.scene_drafts = { 1: 'Cảnh 1 đã lưu.' };
      calls = 1; // skip 429 on this run

      const stepRes = await executePipelineStep(run, 'step3_draft', {
        adapter: mockAdapter,
        project: seed.projects[0],
        settings: {
          storageMode: 'local',
          routingMode: 'global',
          aiProvider: 'deepseek',
          geminiModel: 'gemini-helium',
          deepseekModel: 'deepseek-chat',
          thinkingLevel: 'off',
          executionMode: 'client',
          pipelineMode: 'scene_by_scene',
          checkpoint1PauseEnabled: false,
          fogOfWarEnabled: true,
          explicitGeminiCacheEnabled: false,
          explicitCacheTtlMinutes: 45,
          stepModelMatrix: {},
          supabase: { url: '', anonKey: '' },
          driveBridge: { bridgeUrl: '', bridgeSecret: '', folderId: '' },
          theme: 'dark',
          readerFont: 'serif',
          readerFontSize: 18,
        },
        ruleDocs: seed.rule_docs,
        codexEntries: seed.codex_entries,
        knowledgeMatrix: seed.knowledge_matrix,
        rpgState: seed.rpg_state[0] ?? null,
        activeArc: seed.arc_outlines[0] ?? null,
        chapter: seed.chapters[0],
        allChapters: seed.chapters,
      });

      assert.equal(stepRes.outputText, 'Cảnh 1 đã lưu.\n\nCảnh 2 mới viết.');
      assert.ok(savedRuns.length >= 2);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

describe('Real-data Codex, Arc 03, Fog-of-War & Patcher regressions', () => {
  it('parses Google Docs 01.md (# I. / ## 1.) without leaking skills into guardrails, unpacks bold RPG stats & spatial ring, and supports colon locations', () => {
    const md = [
      '# 01. HỒ SƠ NÓNG — CÙNG AI CHINH PHỤC DỊ GIỚI!',
      '# I. RÀO CHẮN CỨNG & BÍ MẬT HIỆN HÀNH',
      '*(Hard Canon & Khóa Xưng Hô xem 00a.; lộ trình AI Lilith xem 00b.)*',
      '* **AI Lilith:** Duy nhất Ryan biết/thấy; giấu kín Không gian Mô Phỏng.',
      '* **Vivian & Violet:** Cấm lộ nội tình cha nàng mất tích.',
      '# II. TRẠNG THÁI HIỆN TẠI CỦA MC — RYAN (Hết Ch.139)',
      '* **Tuổi:** 24',
      '* **Chức Nghiệp:** Ảnh Kiếm Sĩ (Sơ cấp — Nhị Giai)',
      '* **Lực Lượng:** 21 | **Thể Chất:** 21 | **Nhanh Nhẹn:** 23 | **Tinh Thần:** 11 (+20% trần, trần hiện tại 48)',
      '* **AI Lilith:** Mốc 0',
      '## Bảng Chỉ Số & Kỹ Năng',
      '* Cơ Sở Cung Thuật cấp 4 (35/100)',
      '* Tật Ảnh Bộ cấp 3 (5/100)',
      '## Trang Bị, Tài Sản & Hậu Phương',
      '* Tài sản: ~5 kim 97 ngân 0 đồng, 9 Điểm Cống Hiến',
      '* Mang theo: Ma Đạo Kiếm – Khinh Ảnh, Vòng Tay Không Gian (vòng bạc, 1 m³: dây thừng, 3 lọ Cường Hóa Dược Tề), giữ sát người Thần Hi dây chuyền (2/3) và Truyền Âm Ngọc Bội ĐÃ NỨT',
      '# III. NHÂN VẬT ĐANG HOẠT ĐỘNG',
      '## 1. Dàn nữ chính đang đồng hành',
      '* **Julia (Mục sư):** Sơ Nhất, điềm đạm.',
      '* **Vivian Violet (Thương hội Violet):** Sắc sảo.',
      '# IV. BỐI CẢNH HIỆN HÀNH',
      '* **Thành Ravenfall:** Trọng trấn Hầm Ngục.',
    ].join('\n');

    const parsed = parseHotProfile01Markdown(md);
    assert.equal(parsed.guardrails.length, 2);
    assert.ok(!parsed.guardrails.some((g) => /Hard Canon|Cơ Sở Cung Thuật/i.test(g.fact_summary)));

    assert.ok(parsed.rpgProfile);
    assert.equal(parsed.rpgProfile.age, 24);
    assert.deepEqual(parsed.rpgProfile.stats, { str: 21, con: 21, agi: 23, spi: 11 });
    assert.deepEqual(parsed.rpgProfile.stat_caps, { cap_bonus_pct: 20, current_cap: 48 });
    assert.equal(parsed.rpgProfile.lilith_tier, 0);
    assert.equal(parsed.rpgProfile.skills?.length, 2);
    assert.deepEqual(parsed.rpgProfile.currency, { gold: 5, silver: 97, copper: 0, contribution: 9 });
    assert.ok(parsed.rpgProfile.inventory?.some((i) => i.location === 'spatial_ring' && /dây thừng/i.test(i.name)));
    assert.ok(parsed.rpgProfile.inventory?.some((i) => /Thần Hi dây chuyền/i.test(i.name) && i.qty === '2/3'));
    assert.ok(parsed.items.some((i) => i.category === 'location' && i.code === 'LOC_THANH_RAVENFALL'));
  });

  it('parses Google Docs 03.md escaped pipes, foreshadowing header, blockquote deltas, 3-col KM without self-collision, and [W5] laws', () => {
    const md = [
      '# 03. ĐẠI CƯƠNG CHẶNG 4',
      '## **I. SỔ PHỤC BÚT & MA TRẬN RANH GIỚI THÔNG TIN**',
      '### **1. Bảng Phục Bút**',
      '| Mã & Phục bút / Bí mật | Trạng thái & Loại | Vai trò | Mắt xích |',
      '| --- | --- | --- | --- |',
      '| **F-005. AI Lilith Mốc 1** | \\[SỬ DỤNG\\] | Mở khóa đa luồng | Ch.140 |',
      '### **2. Ma Trận Ranh Giới Thông Tin**',
      '| Đối tượng | ĐÃ BIẾT | CHƯA BIẾT / CẤM LỘ |',
      '| --- | --- | --- |',
      '| **Rào chắn cứng toàn chặng** | — | Giữ Thần Hi 2/3 lần. |',
      '| **Ryan** | Toàn bộ AI Lilith. | Thân phận Công chúa Rosalia. |',
      '| **Vivian & Walter** | Tên thật Ryan. | AI Lilith, Không gian Mô Phỏng. |',
      '## **II. BIẾN ĐỘNG NHÂN VẬT**',
      '*(Ngoại hình & hồ sơ nền giữ nguyên tại 01.)*',
      '> * **Ryan:** Sơ Nhị lên Sơ Tam.',
      '> * **Quản gia Walter:** Trấn thủ xưởng.',
      '## **III. CỤM DIỄN BIẾN**',
      '| Cụm Nhịp | Chuỗi A \\-\\> B | Kết quả & Móc câu | Neo |',
      '| --- | --- | --- | --- |',
      '| **Cụm 6 \\[Ch.140–141\\]** | **A:** Luyện Tinh Hải. **\\|\\|** **B:** Khắc Bảo Tiên. | **= Kết quả:** Mở Mốc 1. **Hook 1 (Ch.140):** Lilith giục giải bài toán hộp Mia. | \\[W5\\] |',
      '| **Cụm 7 \\[Ch.142–144\\]** | **A:** Dựng xưởng. | **= Kết quả:** Hạ Hắc Nha. | \\[W3\\] |',
      '| **Cụm 8 \\[Ch.145–146\\]** | **A:** Chuyển chức. | **= Kết quả:** Thành người yêu. | \\[W3\\] |',
      '| **Cụm 9 \\[Ch.147–148\\]** | **A:** Cấp B. | **= Kết quả:** Rời thành. | \\[W5\\] |',
      '## **IV. TÓM TẮT BẢN ĐỒ CHẶNG**',
      '> * **\\[W3\\] Bảo Tiên Ma Hạp:** Khóa trần 5 Phù Văn.',
      '> * **\\[W5\\] Khóa AI Lilith:** Thoại \\[...\\], gọi "chủ nhân".',
    ].join('\n');

    const parsed = parseV2ArcMarkdown(md);
    assert.equal(parsed.parsed_sections.foreshadowing_table?.map((f) => f.code).join(','), 'F-005');
    const km = parsed.parsed_sections.knowledge_matrix_table ?? [];
    assert.equal(km.length, 3);
    const kmGlobal = km.find((k) => k.secret_code === 'KM_GLOBAL_GUARDRAIL');
    assert.ok(kmGlobal && kmGlobal.unknown_entities.length === 0 && kmGlobal.hard_guardrail);
    const kmRyan = km.find((k) => k.secret_code === 'KM_RYAN');
    assert.deepEqual(kmRyan?.known_entities, []);
    assert.deepEqual(kmRyan?.unknown_entities, ['CHAR_RYAN']);

    const deltas = parsed.parsed_sections.char_delta_list ?? [];
    assert.deepEqual(
      deltas.map((d) => d.entity_code),
      ['CHAR_RYAN', 'CHAR_WALTER'],
    );

    const beats = parsed.parsed_sections.beat_cluster_table ?? [];
    assert.equal(beats[0]?.hook, 'Lilith giục giải bài toán hộp Mia.');

    const arcRecord = {
      id: 'arc-real-03',
      project_id: 'p1',
      arc_code: '03.',
      title: 'Test',
      era: 'Kỷ Nguyên I' as const,
      map_mode: 'SAME_MAP' as const,
      status: 'active' as const,
      raw_md: `${md}\n${'x'.repeat(4200)}`,
      parsed_sections: parsed.parsed_sections,
      updated_at: '',
    };
    const sliced = splitArcStaticAndProgress(arcRecord, {
      chapter_num: 140,
      title: 'Đột phá',
      status: 'drafting',
    });
    assert.ok(sliced.activeClusterSlice.includes('1/2 luật [W...]'));

    const existingCodex = [
      {
        id: 'cv',
        project_id: 'p1',
        code: 'CHAR_VIVIAN_VIOLET',
        category: 'character' as const,
        name: 'Vivian Violet',
        aliases: ['Vivian'],
        status: 'active' as const,
        one_line_index: '',
        public_layer: '',
        secret_layer: '',
        voice_speech: '',
        current_state: '',
        metadata: {},
        updated_at: '',
      },
    ];
    const firstSync = buildSection1SyncPayload({
      arc: arcRecord,
      projectId: 'p1',
      existingCodex,
      existingKnowledge: [],
    });
    const kmViv = firstSync.knowledgeToUpsert.find((k) => k.secret_code === 'KM_VIVIAN_WALTER');
    assert.deepEqual(kmViv?.unknown_to, ['CHAR_VIVIAN_VIOLET', 'CHAR_WALTER']);

    // Re-sync must keep CHAR_RYAN in unknown_to!
    const resync = buildSection1SyncPayload({
      arc: arcRecord,
      projectId: 'p1',
      existingCodex: [...existingCodex, ...firstSync.codexToUpsert],
      existingKnowledge: firstSync.knowledgeToUpsert,
    });
    assert.deepEqual(
      resync.knowledgeToUpsert.find((k) => k.secret_code === 'KM_RYAN')?.unknown_to,
      ['CHAR_RYAN'],
    );
  });

  it('resolves aliases case-insensitively in Fog-of-War & lock-in delta, and guards buildSoftFixCards against non-array inputs', async () => {
    const seed = cloneSeed();
    const codex = [
      {
        ...seed.codex_entries[0],
        id: 'viv',
        code: 'CHAR_VIVIAN_VIOLET',
        name: 'Vivian Violet',
        aliases: ['Vivian'],
        category: 'character' as const,
        status: 'active' as const,
        secret_layer: 'Bí mật gia tộc',
      },
    ];
    const km = [
      {
        id: 'km-viv',
        project_id: seed.projects[0].id,
        secret_code: 'km_lilith',
        fact_summary: 'Vivian chưa biết AI Lilith',
        known_by: [],
        unknown_to: ['char_vivian'],
        hard_guardrail: true,
        updated_at: '',
      },
    ];
    const fow = runFogOfWarPreProcessor({
      povCode: 'char_vivian_violet',
      presentEntities: ['char_vivian'],
      codexEntries: codex,
      knowledgeMatrix: km,
      chapterNum: 140,
      fogOfWarEnabled: true,
    });
    assert.equal(fow.entityBlocks[0]?.entityCode, 'CHAR_VIVIAN_VIOLET');
    assert.ok(fow.raoChanLines.some((l) => l.includes('CẤM LỘ / POV CHƯA BIẾT')));

    const noopAdapter = {
      saveBackupSnapshot: async () => undefined,
      saveCodexEntries: async () => undefined,
      saveCodexEntry: async () => undefined,
      saveCodexHistory: async () => undefined,
      saveKnowledgeEntries: async () => undefined,
      saveKnowledgeEntry: async () => undefined,
      saveRpgState: async () => undefined,
      saveArcOutline: async () => undefined,
      saveChapter: async () => undefined,
      saveHumanEditDiff: async () => undefined,
    } as unknown as StorageAdapter;

    const locked = await commitAtomicLockinDelta(
      {
        summary_short: 'Test',
        no_repeat_checklist: '',
        codex_updates: [
          {
            code: 'char_vivian_violet',
            action: 'update',
            summary: 'Cập nhật thường/hoa',
            current_state: 'Đã nắm xưởng.',
          },
        ],
        foreshadowing_updates: [],
        knowledge_updates: [
          {
            secret_code: 'KM_LILITH',
            fact_summary: 'Vivian chưa biết AI Lilith',
            learned_by_entity: 'char_vivian_violet',
            since_chapter: 140,
            note: 'Ch.140',
          },
        ],
        arc_status_marks: [],
      } as unknown as LockinDelta,
      {
        adapter: noopAdapter,
        project: seed.projects[0],
        settings: {
          storageMode: 'local',
          routingMode: 'global',
          aiProvider: 'deepseek',
          geminiModel: 'gemini-helium',
          deepseekModel: 'deepseek-chat',
          thinkingLevel: 'off',
          executionMode: 'client',
          pipelineMode: 'scene_by_scene',
          checkpoint1PauseEnabled: false,
          fogOfWarEnabled: true,
          explicitGeminiCacheEnabled: false,
          explicitCacheTtlMinutes: 45,
          stepModelMatrix: {},
          supabase: { url: '', anonKey: '' },
          driveBridge: { bridgeUrl: '', bridgeSecret: '', folderId: '' },
          theme: 'dark',
          readerFont: 'serif',
          readerFontSize: 18,
        },
        ruleDocs: seed.rule_docs,
        codexEntries: codex,
        knowledgeMatrix: km,
        rpgState: seed.rpg_state[0] ?? null,
        activeArc: seed.arc_outlines[0] ?? null,
        chapter: seed.chapters[0],
        allChapters: seed.chapters,
      },
    );
    assert.equal(
      locked.updatedCodex.find((c) => c.code === 'CHAR_VIVIAN_VIOLET')?.current_state,
      'Đã nắm xưởng.',
    );
    assert.equal(
      locked.updatedKnowledge.find((k) => k.secret_code === 'km_lilith')?.known_by[0]?.entity_code,
      'CHAR_VIVIAN_VIOLET',
    );

    const cards = buildSoftFixCards(
      { bad: true } as unknown as LogicErrorCard[],
      { notArray: 1 } as unknown as StyleErrorCard[],
    );
    assert.deepEqual(cards, []);
  });
});

describe('Cost Optimization: Step 2 Outline Patcher & Step 4 Pre-Patch Summary', () => {
  it('applies OutlinePatchOp diffs deterministically without mutating original outline', () => {
    const original: OutlineSpec = {
      chapter_goal: 'Mở xưởng thử nghiệm',
      guardrails: ['Không lộ Lilith'],
      chapter_laws: ['LAW_TEST'],
      scenes: [
        {
          scene_no: 1,
          tone_key: 'tone_2',
          pov_code: 'CHAR_RYAN',
          codex_codes: ['CHAR_RYAN'],
          law_codes: ['LAW_TEST'],
          beats: [
            { speed: 'Vừa', text: 'Beat cũ 0' },
            { speed: 'Trọng tâm', text: 'Beat cũ 1' },
          ],
          scene_end_hook: 'Hook cũ',
        },
      ],
    };

    const res = applyOutlinePatches(
      original,
      [
        { op: 'replace_beat', scene_no: 1, beat_idx: 0, speed: 'Lướt', text: 'Beat mới 0' },
        { op: 'add_beat', scene_no: 1, beat_idx: 1, speed: 'Vừa', text: 'Beat chèn giữa' },
        { op: 'remove_beat', scene_no: 1, beat_idx: 2 },
        { op: 'update_hook', scene_no: 1, scene_end_hook: 'Hook mới' },
        { op: 'add_codex', scene_no: 1, code: 'CHAR_MIA' },
        { op: 'add_codex', scene_no: 1, code: 'char_mia' }, // duplicate -> skipped
        { op: 'add_law', scene_no: 1, code: 'LAW_PHUVAN' },
        { op: 'add_guardrail', text: 'Cấm giải thích dài' },
        { op: 'add_chapter_law', text: 'LAW_LINHHOAN' },
        { op: 'replace_beat', scene_no: 99, beat_idx: 0, text: 'Không tồn tại' }, // skipped
      ],
      ['Bổ sung mã CHAR_MIA bị sót'],
    );

    // Original must remain untouched
    assert.equal(original.scenes[0].beats[0].text, 'Beat cũ 0');
    assert.deepEqual(original.scenes[0].codex_codes, ['CHAR_RYAN']);

    assert.equal(res.appliedCount, 8);
    assert.equal(res.skippedCount, 2);
    assert.equal(res.outline.scenes[0].beats.length, 2);
    assert.deepEqual(res.outline.scenes[0].beats[0], { speed: 'Lướt', text: 'Beat mới 0' });
    assert.deepEqual(res.outline.scenes[0].beats[1], { speed: 'Vừa', text: 'Beat chèn giữa' });
    assert.equal(res.outline.scenes[0].scene_end_hook, 'Hook mới');
    assert.deepEqual(res.outline.scenes[0].codex_codes, ['CHAR_RYAN', 'CHAR_MIA']);
    assert.deepEqual(res.outline.scenes[0].law_codes, ['LAW_TEST', 'LAW_PHUVAN']);
    assert.deepEqual(res.outline.guardrails, ['Không lộ Lilith', 'Cấm giải thích dài']);
    assert.deepEqual(res.outline.chapter_laws, ['LAW_TEST', 'LAW_LINHHOAN']);
    assert.deepEqual(res.outline.audit_notes, ['Bổ sung mã CHAR_MIA bị sót']);
  });

  it('compiles Step 2 with compact non-pretty JSON and patch contract, and Step 4 with pre-patch count', () => {
    const seed = MOCK_STUDIO_FIXTURE;
    const outline: OutlineSpec = {
      chapter_goal: 'Test goal',
      guardrails: [],
      chapter_laws: [],
      scenes: [
        {
          scene_no: 1,
          tone_key: 'tone_2',
          pov_code: 'CHAR_RYAN',
          codex_codes: ['CHAR_RYAN'],
          law_codes: [],
          beats: [{ speed: 'Trọng tâm', text: 'Thử nghiệm' }],
          scene_end_hook: 'Kết cảnh',
        },
      ],
    };

    const step2 = compileThreeLayerContext({
      project: seed.projects[0],
      ruleDocs: seed.rule_docs,
      codexEntries: seed.codex_entries,
      knowledgeMatrix: seed.knowledge_matrix,
      rpgState: seed.rpg_state[0] ?? null,
      activeArc: seed.arc_outlines[0] ?? null,
      chapter: seed.chapters[0],
      allChapters: seed.chapters,
      stepKey: 'step2_outline_audit',
      fogOfWarEnabled: true,
      outlineSpec: outline,
    });
    assert.ok(step2.layer3SurgicalDynamicPayload.includes(JSON.stringify(outline)));
    assert.ok(step2.layer3SurgicalDynamicPayload.includes('CHỈ trả bản vá diff'));

    const step4 = compileThreeLayerContext({
      project: seed.projects[0],
      ruleDocs: seed.rule_docs,
      codexEntries: seed.codex_entries,
      knowledgeMatrix: seed.knowledge_matrix,
      rpgState: seed.rpg_state[0] ?? null,
      activeArc: seed.arc_outlines[0] ?? null,
      chapter: seed.chapters[0],
      allChapters: seed.chapters,
      stepKey: 'step4_logic_audit',
      fogOfWarEnabled: true,
      outlineSpec: outline,
      prePatchedHardCount: 3,
    });
    assert.ok(
      step4.layer3SurgicalDynamicPayload.includes('Code đã tự vá 3 lỗi cứng 00d→00c trước lượt này'),
    );
  });

  it('cleans orphan punctuation on C1 DELETE hard patches while preserving lossless undo', () => {
    const src = 'Dư chấn cũ, đặc. Cái vết này hắn đã thấy đâu đó ở cảng Bắc, trên miệng thùng bị bỏ lại.';
    const res = applyHardFixesWithTracking(src, [], [
      {
        id: '#L2',
        severity: 'C1',
        quote: 'Cái vết này hắn đã thấy đâu đó ở cảng Bắc',
        reason: 'Bịa ký ức',
        action: 'DELETE',
        replacement: '',
      },
    ]);
    assert.equal(res.appliedSpans.length, 1);
    assert.equal(res.patchedText, 'Dư chấn cũ, đặc. trên miệng thùng bị bỏ lại.');
    assert.ok(!res.patchedText.includes('. ,'));

    const restored = undoHardPatchSpan(res.patchedText, res.appliedSpans[0]);
    assert.equal(restored, src);
  });

  it('includes secret_layer canon context in Step 4 Logic Audit to avoid false positives on valid secrets', () => {
    const seed = structuredClone(MOCK_STUDIO_FIXTURE);
    const mia = seed.codex_entries.find((c) => c.code === 'CHAR_MIA');
    assert.ok(mia && mia.secret_layer);

    const step4 = compileThreeLayerContext({
      project: seed.projects[0],
      ruleDocs: seed.rule_docs,
      codexEntries: seed.codex_entries,
      knowledgeMatrix: seed.knowledge_matrix,
      rpgState: seed.rpg_state[0] ?? null,
      activeArc: seed.arc_outlines[0] ?? null,
      chapter: seed.chapters[0],
      allChapters: seed.chapters,
      stepKey: 'step4_logic_audit',
      fogOfWarEnabled: true,
      priorStepOutputs: {
        step3_draft: 'Mia nấp trên xà gỗ quan sát kho muối.',
      },
    });
    assert.ok(step4.layer3SurgicalDynamicPayload.includes(`Secret (Canon): ${mia.secret_layer}`));
  });
});

describe('Story Bible real-doc compatibility (01., 00c., 00d.)', () => {
  it('parses Giai đoạn X / Mốc X lilith_tier, range currency ~15–20+ kim, and strips Google Docs PUA chars', () => {
    const mdStage1 = `\uFEFF# II. TRẠNG THÁI HIỆN TẠI CỦA MC — RYAN\uE002\uE003
- **Tuổi:** 18
- **Chức Nghiệp:** Kỵ Sĩ Tập Sự
- **Lực Lượng:** 14 | **Thể Chất:** 15 | **Nhanh Nhẹn:** 16 | **Tinh Thần:** 17
- **AI Lilith hiện tại:** Giai đoạn 1 (đồng bộ hoàn toàn, không dùng đơn vị cổ)
- **Tài sản:** Vòng Tay Không Gian (\uE002chứa\uE003: ~15–20+ kim (sau khi nhận hơn 20 kim)), tiểu viện (60 kim), 9 Điểm Cống Hiến
`;
    const parsed1 = parseHotProfile01Markdown(mdStage1);
    assert.ok(parsed1.rpgProfile);
    assert.equal(parsed1.rpgProfile.lilith_tier, 1);
    assert.deepEqual(parsed1.rpgProfile.currency, {
      gold: 15,
      silver: 0,
      copper: 0,
      contribution: 9,
    });
    assert.equal(parsed1.rpgProfile.realm, 'Kỵ Sĩ Tập Sự');
    assert.ok(!JSON.stringify(parsed1).includes('\uE002'));
    assert.ok(!JSON.stringify(parsed1).includes('\uE003'));
    assert.ok(!JSON.stringify(parsed1).includes('\uFEFF'));

    const mdMoc0 = `# II. TRẠNG THÁI HIỆN TẠI CỦA MC — RYAN
- **Tuổi:** 17
- **AI Lilith hiện tại:** Mốc 0 (khởi đầu)
`;
    const parsed0 = parseHotProfile01Markdown(mdMoc0);
    assert.ok(parsed0.rpgProfile);
    assert.equal(parsed0.rpgProfile.lilith_tier, 0);
  });

  it('parses 00c positive_vocab lists, catches hard 00c↔00d collisions while ignoring frequency_cliche, and keeps positive_vocab out of Tier-1 suggestions', () => {
    const now = new Date().toISOString();
    const projectId = MOCK_STUDIO_FIXTURE.projects[0].id;

    const md00c = `\uFEFF# Từ điển tích cực
*(Nguyên tắc: chỉ dùng từ tự nhiên, tránh sáo ngữ)*
* **Từ nối & nhịp mạch:** bất quá, lập tức, nhất thời, cao thủ
- **Nguyên tắc đặt tên:** nên dùng tên ngắn gọn, không quá dài
- Nhóm hành động: (1) rảo bước (khi đi nhanh), thu tay; hạ giọng | lách người, cụm chứa dấu ba chấm..., mục [placeholder], đây là một cụm từ quá dài hơn sáu từ để đưa vào danh sách
`;
    const rules00c = parse00cMarkdownToRules(md00c);
    assert.ok(rules00c.length >= 2);
    assert.ok(rules00c.every((r) => r.kind === 'positive_vocab'));
    assert.ok(rules00c.every((r) => r.pattern === ''));
    assert.ok(rules00c.every((r) => r.code.startsWith('00c.PV.')));

    const rhythmGroup = rules00c.find((r) => r.label === 'Từ nối & nhịp mạch');
    assert.ok(rhythmGroup);
    assert.deepEqual(rhythmGroup.replacements, ['bất quá', 'lập tức', 'nhất thời', 'cao thủ']);

    const actionGroup = rules00c.find((r) => r.label === 'Nhóm hành động');
    assert.ok(actionGroup);
    assert.deepEqual(actionGroup.replacements, ['rảo bước', 'thu tay', 'hạ giọng', 'lách người']);

    const md00d = `## 2. Từ tiên hiệp cấm
- **Từ vựng tiên hiệp:** cao thủ (→ người dày dạn)

## 4. Từ tủ AI lặp dày
- **Tần suất:** lập tức
`;
    const rules00d = parse00dMarkdownToRules(md00d);
    assert.ok(rules00d.some((r) => r.kind === 'frequency_cliche' && r.pattern.includes('lập tức')));
    assert.ok(rules00d.some((r) => r.kind !== 'frequency_cliche' && r.pattern.includes('cao thủ')));

    const ruleDocs: RuleDocRecord[] = [
      {
        id: 'doc-00c-pv',
        project_id: projectId,
        doc_key: '00c',
        title: '00c Positive Vocab',
        content_md: md00c,
        structured_json: rules00c,
        updated_at: now,
      },
      {
        id: 'doc-00d-test',
        project_id: projectId,
        doc_key: '00d',
        title: '00d Blacklist',
        content_md: md00d,
        structured_json: rules00d,
        updated_at: now,
      },
    ];

    const dlReport = runDeadlockTest(ruleDocs);
    const hardConflicts = dlReport.issues.filter((i) => i.type === '00c_triggers_00d');
    assert.equal(hardConflicts.length, 1);
    assert.ok(hardConflicts[0].summary.includes('cao thủ'));
    assert.ok(!hardConflicts.some((i) => i.summary.includes('lập tức')));

    const lintReport = runTier1Lint('Một cao thủ bước vào quán.', ruleDocs);
    assert.equal(lintReport.matches.length, 1);
    assert.equal(lintReport.matches[0].matchedText, 'cao thủ');
    assert.deepEqual(lintReport.matches[0].suggestions, ['người dày dạn']);
    assert.ok(!lintReport.matches[0].suggestions.includes('bất quá'));
    assert.ok(!lintReport.matches[0].suggestions.includes('lập tức'));
  });
});

describe('Pipeline Bug #1/#2 fixes & Shared Cache Prefix (DeepSeek Hit Boost)', () => {
  const makeTestSettings = () => ({
    storageMode: 'local' as const,
    routingMode: 'global' as const,
    aiProvider: 'deepseek' as const,
    geminiModel: 'gemini-helium' as const,
    deepseekModel: 'deepseek-chat' as const,
    thinkingLevel: 'off' as const,
    executionMode: 'client' as const,
    pipelineMode: 'scene_by_scene' as const,
    checkpoint1PauseEnabled: false,
    fogOfWarEnabled: true,
    explicitGeminiCacheEnabled: false,
    explicitCacheTtlMinutes: 45,
    stepModelMatrix: {},
    supabase: { url: '', anonKey: '' },
    driveBridge: { bridgeUrl: '', bridgeSecret: '', folderId: '' },
    theme: 'dark' as const,
    readerFont: 'serif' as const,
    readerFontSize: 18 as const,
  });

  it('Bug #1: forces full_chapter when scene_by_scene has <=1 distinct tone and ctx.sceneNo is undefined', async () => {
    const seed = cloneSeed();
    const capturedBodies: Array<Record<string, unknown>> = [];
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
      if (init?.body) {
        capturedBodies.push(JSON.parse(String(init.body)) as Record<string, unknown>);
      }
      return new Response(
        JSON.stringify({
          text: 'Bản thảo cả chương gồm đủ Cảnh 1 và Cảnh 2.',
          telemetry: {
            provider: 'deepseek',
            model: 'deepseek-chat',
            inputTokens: 200,
            outputTokens: 80,
            cachedTokens: 100,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    try {
      const mockAdapter = {
        savePipelineRun: async () => undefined,
      } as unknown as StorageAdapter;

      const run = createPipelineRun(seed.projects[0].id, 137, 'scene_by_scene');
      run.checkpoint_data.outline_spec = {
        chapter_goal: 'Hai cảnh cùng tông',
        guardrails: [],
        chapter_laws: [],
        scenes: [
          {
            scene_no: 1,
            tone_key: 'tone_1',
            pov_code: 'CHAR_RYAN',
            codex_codes: ['CHAR_RYAN'],
            law_codes: [],
            beats: [{ speed: 'Trọng tâm', text: 'Nhịp cảnh 1 duy nhất.' }],
            scene_end_hook: 'Hook 1',
          },
          {
            scene_no: 2,
            tone_key: 'tone_1',
            pov_code: 'CHAR_RYAN',
            codex_codes: ['CHAR_RYAN'],
            law_codes: [],
            beats: [{ speed: 'Vừa', text: 'Nhịp cảnh 2 không được rơi.' }],
            scene_end_hook: 'Hook 2',
          },
        ],
      };

      const res = await executePipelineStep(run, 'step3_draft', {
        adapter: mockAdapter,
        project: seed.projects[0],
        settings: makeTestSettings(),
        ruleDocs: seed.rule_docs,
        codexEntries: seed.codex_entries,
        knowledgeMatrix: seed.knowledge_matrix,
        rpgState: seed.rpg_state[0] ?? null,
        activeArc: seed.arc_outlines[0] ?? null,
        chapter: seed.chapters[0],
        allChapters: seed.chapters,
      });

      assert.equal(capturedBodies.length, 1);
      const sentPayload = String(capturedBodies[0].layer3DynamicPayload ?? '');
      assert.ok(sentPayload.includes('FULL CHAPTER'));
      assert.ok(sentPayload.includes('Nhịp cảnh 1 duy nhất.'));
      assert.ok(sentPayload.includes('Nhịp cảnh 2 không được rơi.'));
      assert.equal(res.run.checkpoint_data.step_statuses.step3_draft, 'completed');
      assert.equal(res.run.current_step, 'step4_logic_audit');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('Bug #2: keeps step3_draft pending with next active_scene_no on manual single-scene run and resumes remaining scenes on full call', async () => {
    const seed = cloneSeed();
    const capturedBodies: Array<Record<string, unknown>> = [];
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
      if (init?.body) {
        capturedBodies.push(JSON.parse(String(init.body)) as Record<string, unknown>);
      }
      const isSecond = capturedBodies.length >= 2;
      return new Response(
        JSON.stringify({
          text: isSecond ? 'Nội dung Cảnh 2.' : 'Nội dung Cảnh 1.',
          telemetry: {
            provider: 'deepseek',
            model: 'deepseek-chat',
            inputTokens: 150,
            outputTokens: 40,
            cachedTokens: 80,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    try {
      const mockAdapter = {
        savePipelineRun: async () => undefined,
      } as unknown as StorageAdapter;

      const run = createPipelineRun(seed.projects[0].id, 137, 'scene_by_scene');
      run.checkpoint_data.outline_spec = {
        chapter_goal: 'Hai cảnh cùng tông chạy thủ công rồi chạy tiếp',
        guardrails: [],
        chapter_laws: [],
        scenes: [
          {
            scene_no: 1,
            tone_key: 'tone_1',
            pov_code: 'CHAR_RYAN',
            codex_codes: ['CHAR_RYAN'],
            law_codes: [],
            beats: [{ speed: 'Trọng tâm', text: 'Beat 1' }],
            scene_end_hook: 'H1',
          },
          {
            scene_no: 2,
            tone_key: 'tone_1',
            pov_code: 'CHAR_RYAN',
            codex_codes: ['CHAR_RYAN'],
            law_codes: [],
            beats: [{ speed: 'Vừa', text: 'Beat 2' }],
            scene_end_hook: 'H2',
          },
        ],
      };

      const baseCtx = {
        adapter: mockAdapter,
        project: seed.projects[0],
        settings: makeTestSettings(),
        ruleDocs: seed.rule_docs,
        codexEntries: seed.codex_entries,
        knowledgeMatrix: seed.knowledge_matrix,
        rpgState: seed.rpg_state[0] ?? null,
        activeArc: seed.arc_outlines[0] ?? null,
        chapter: seed.chapters[0],
        allChapters: seed.chapters,
      };

      // Manual run of Scene 1 only
      const afterScene1 = await executePipelineStep(run, 'step3_draft', {
        ...baseCtx,
        sceneNo: 1,
      });
      assert.equal(afterScene1.run.current_step, 'step3_draft');
      assert.equal(afterScene1.run.checkpoint_data.step_statuses.step3_draft, 'pending');
      assert.equal(afterScene1.run.checkpoint_data.active_scene_no, 2);
      assert.equal(afterScene1.run.checkpoint_data.scene_drafts?.[1], 'Nội dung Cảnh 1.');

      // Next run with sceneNo === undefined must trigger split-scene resume (even with same tone)
      // and write ONLY Scene 2 without overwriting Scene 1!
      const afterResume = await executePipelineStep(afterScene1.run, 'step3_draft', baseCtx);
      assert.equal(capturedBodies.length, 2);
      assert.equal(afterResume.run.checkpoint_data.step_statuses.step3_draft, 'completed');
      assert.equal(afterResume.run.current_step, 'step4_logic_audit');
      assert.equal(afterResume.outputText, 'Nội dung Cảnh 1.\n\nNội dung Cảnh 2.');
      assert.equal(afterResume.run.checkpoint_data.scene_drafts?.[1], 'Nội dung Cảnh 1.');
      assert.equal(afterResume.run.checkpoint_data.scene_drafts?.[2], 'Nội dung Cảnh 2.');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('produces byte-identical sharedContextPrefix for B1<->B2 and B4<->B5<->B7 without duplicating blocks in layer3', () => {
    const seed = cloneSeed();
    const baseInput = {
      project: seed.projects[0],
      ruleDocs: seed.rule_docs,
      codexEntries: seed.codex_entries,
      knowledgeMatrix: seed.knowledge_matrix,
      rpgState: seed.rpg_state[0] ?? null,
      activeArc: seed.arc_outlines[0] ?? null,
      chapter: seed.chapters[0],
      allChapters: seed.chapters,
      fogOfWarEnabled: true,
      priorStepOutputs: {
        step3_draft: 'Ryan bước vào kho lạnh và chạm tay vào ấn ký cũ.',
      },
    };

    const s1 = compileThreeLayerContext({ ...baseInput, stepKey: 'step1_outline' });
    const s2 = compileThreeLayerContext({ ...baseInput, stepKey: 'step2_outline_audit' });
    assert.ok(s1.sharedContextPrefix.length > 0);
    assert.equal(s1.sharedContextPrefix, s2.sharedContextPrefix);
    assert.equal(s1.prefixHash, s2.prefixHash);
    assert.ok(!s1.layer3SurgicalDynamicPayload.includes('CHỈ SỐ & KHO ĐỒ HIỆN TẠI'));
    assert.ok(!s2.layer3SurgicalDynamicPayload.includes('CHỈ SỐ & KHO ĐỒ HIỆN TẠI'));
    assert.ok(
      s1.fullPromptText.indexOf('<<< LAYER 1') <
        s1.fullPromptText.indexOf('<<< SHARED CONTEXT PREFIX') &&
        s1.fullPromptText.indexOf('<<< SHARED CONTEXT PREFIX') <
          s1.fullPromptText.indexOf('<<< LAYER 2'),
    );

    const s4 = compileThreeLayerContext({ ...baseInput, stepKey: 'step4_logic_audit' });
    const s5 = compileThreeLayerContext({ ...baseInput, stepKey: 'step5_style_audit' });
    const s7 = compileThreeLayerContext({ ...baseInput, stepKey: 'step7_lockin' });
    assert.ok(s4.sharedContextPrefix.includes('--- WRITTEN CHAPTER TEXT ---'));
    assert.ok(s4.sharedContextPrefix.includes('CHỈ SỐ & KHO ĐỒ HIỆN TẠI'));
    assert.equal(s4.sharedContextPrefix, s5.sharedContextPrefix);
    assert.equal(s5.sharedContextPrefix, s7.sharedContextPrefix);
    assert.equal(s4.prefixHash, s5.prefixHash);
    assert.equal(s5.prefixHash, s7.prefixHash);
    assert.ok(!s4.layer3SurgicalDynamicPayload.includes('--- WRITTEN CHAPTER TEXT ---'));
    assert.ok(!s5.layer3SurgicalDynamicPayload.includes('--- FULL CHAPTER TEXT ---'));
    assert.ok(!s7.layer3SurgicalDynamicPayload.includes('--- HUMAN FINAL DRAFT ---'));

    // Dynamic Step 3 word targets: skill_only (default) vs custom_range
    const outline2: OutlineSpec = {
      chapter_goal: '2 cảnh',
      guardrails: [],
      chapter_laws: [],
      scenes: [
        { scene_no: 1, tone_key: 'tone_1', pov_code: 'CHAR_RYAN', codex_codes: [], law_codes: [], beats: [], scene_end_hook: '' },
        { scene_no: 2, tone_key: 'tone_2', pov_code: 'CHAR_RYAN', codex_codes: [], law_codes: [], beats: [], scene_end_hook: '' },
      ],
    };
    const outline3: OutlineSpec = {
      ...outline2,
      scenes: [
        ...outline2.scenes,
        { scene_no: 3, tone_key: 'tone_3', pov_code: 'CHAR_RYAN', codex_codes: [], law_codes: [], beats: [], scene_end_hook: '' },
      ],
    };
    const skillOnlyDocs = baseInput.ruleDocs.map((d) =>
      d.doc_key === 'skill_draft'
        ? { ...d, content_md: `${d.content_md}\nMục tiêu từ skill: {{target_words}}.` }
        : d,
    );
    const dSkillOnly = compileThreeLayerContext({
      ...baseInput,
      ruleDocs: skillOnlyDocs,
      project: {
        ...baseInput.project,
        settings: {
          ...baseInput.project.settings,
          wordCountMin: 1800,
          wordCountMax: 2400,
          wordCountPromptMode: 'skill_only',
        },
      },
      stepKey: 'step3_draft',
      mode: 'scene_by_scene',
      sceneNo: 1,
      outlineSpec: outline2,
    });
    assert.ok(!dSkillOnly.layer3SurgicalDynamicPayload.includes('1.500–2.000'));
    assert.ok(!dSkillOnly.layer3SurgicalDynamicPayload.includes('850–1.050'));
    assert.ok(!dSkillOnly.layer3SurgicalDynamicPayload.includes('600–750'));
    assert.ok(dSkillOnly.layer2RoleOrTone.includes('1.800–2.400 từ'));

    const customProject = {
      ...baseInput.project,
      settings: {
        ...baseInput.project.settings,
        wordCountMin: 1800,
        wordCountMax: 2400,
        wordCountPromptMode: 'custom_range' as const,
      },
    };
    const d2 = compileThreeLayerContext({
      ...baseInput,
      project: customProject,
      stepKey: 'step3_draft',
      mode: 'scene_by_scene',
      sceneNo: 1,
      outlineSpec: outline2,
    });
    const d3 = compileThreeLayerContext({
      ...baseInput,
      project: customProject,
      stepKey: 'step3_draft',
      mode: 'scene_by_scene',
      sceneNo: 1,
      outlineSpec: outline3,
    });
    assert.ok(d2.layer3SurgicalDynamicPayload.includes('900–1.200 TỪ/CẢNH'));
    assert.ok(d3.layer3SurgicalDynamicPayload.includes('600–800 TỪ/CẢNH'));
  });

  it('parse00dMarkdownToRules supports unbold bullets, delete-only empty replacement, conditional manualOnly, and auto-patch skips manualOnly', () => {
    const md = `## 2. Từ cấm kiếm hiệp
* Từ kiếm hiệp: cao thủ (→ cường giả), biết điều (cắt bỏ), một canh giờ (khi chỉ nghỉ ngắn → một lát)
`;
    const rules = parse00dMarkdownToRules(md);
    const caoThu = rules.find((r) => r.pattern.includes('cao thủ'));
    assert.ok(caoThu, 'Should parse unbold bullet term "cao thủ"');
    assert.deepEqual(caoThu.replacements, ['cường giả']);
    assert.equal(caoThu.manualOnly, undefined);

    const bietDieu = rules.find((r) => r.pattern.includes('biết điều'));
    assert.ok(bietDieu, 'Should parse delete-only term "biết điều"');
    assert.deepEqual(bietDieu.replacements, ['']);

    const canhGio = rules.find((r) => r.pattern.includes('một canh giờ'));
    assert.ok(canhGio, 'Should parse conditional term "một canh giờ"');
    assert.deepEqual(canhGio.replacements, ['một lát']);
    assert.equal(canhGio.manualOnly, true);
    assert.equal(canhGio.severity, 'warning');

    // Auto-patch must skip manualOnly matches while applying non-manualOnly matches
    const doc00d: RuleDocRecord = {
      id: 'd00d_test_manual',
      project_id: 'p1',
      doc_key: '00d',
      title: '00d Test',
      content_md: md,
      structured_json: rules,
      updated_at: new Date().toISOString(),
    };
    const sample = 'Tên cao thủ đó nghỉ một canh giờ rồi rời đi.';
    const report = runTier1Lint(sample, [doc00d]);
    const hitCaoThu = report.matches.find((m) => m.matchedText.toLowerCase() === 'cao thủ');
    const hitCanhGio = report.matches.find((m) => m.matchedText.toLowerCase() === 'một canh giờ');
    assert.ok(hitCaoThu);
    assert.ok(hitCanhGio);
    assert.equal(hitCanhGio.manualOnly, true);

    const hard = applyHardFixesWithTracking(sample, report.matches);
    assert.ok(hard.patchedText.includes('cường giả'), 'Hard patch should replace non-manualOnly term');
    assert.ok(hard.patchedText.includes('một canh giờ'), 'Hard patch must skip manualOnly term');

    const det = applyDeterministicPatches(sample, report.matches);
    assert.ok(det.patchedText.includes('cường giả'));
    assert.ok(det.patchedText.includes('một canh giờ'));
  });

  it('splitArcStaticAndProgress always slices exactly 1 cluster even for short 03. docs (<4000 chars, 2 clusters) and respects targetClusterId', () => {
    const shortArc: ArcOutlineRecord = {
      id: 'arc_short_test',
      project_id: 'p1',
      era: 'Kỷ Nguyên I',
      arc_code: '03.',
      title: 'Chặng ngắn test',
      map_mode: 'SAME_MAP',
      status: 'active',
      raw_md: `## I. Sổ Phục Bút
- F-001: Bí mật ngắn

## II. Biến động nhân vật
- CHAR_RYAN: Đang học việc

## III. Bảng Cụm Nhịp Chi Tiết
| Cụm nhịp | Chuỗi diễn biến | Kết quả & Hook | Neo & Cấm lộ |
| --- | --- | --- | --- |
| Cụm 1 (Ch.1-2) | Mở màn [W1] | [ĐÃ XONG] Hook 1 | Cấm lộ A |
| Cụm 2 (Ch.3-4) | Cao trào [W2] | Hook 2 | Cấm lộ B |

## IV. Kho Luật Độc Quyền
- [W1] Luật một: Nội dung W1
- [W2] Luật hai: Nội dung W2
`,
      parsed_sections: {
        sec1_foreshadowing: '',
        sec2_char_delta: '',
        sec3_beat_clusters: [],
        sec4_map_and_laws: [],
      },
      updated_at: new Date().toISOString(),
    };

    assert.ok(shortArc.raw_md.length < 4000);
    const autoSlice = splitArcStaticAndProgress(shortArc, {
      chapter_num: 3,
      title: 'Cao trào',
      status: 'outlining',
    });
    assert.equal(autoSlice.availableClusters.length, 2);
    assert.equal(autoSlice.selectedClusterId, 'Cụm 2 (Ch.3-4)');
    assert.ok(autoSlice.activeClusterSlice.includes('Cụm 2 (Ch.3-4)'));
    assert.ok(autoSlice.activeClusterSlice.includes('Luật hai'));
    assert.ok(!autoSlice.activeClusterSlice.includes('Luật một'));

    const manualSlice = splitArcStaticAndProgress(
      shortArc,
      { chapter_num: 3, title: 'Cao trào', status: 'outlining' },
      'Cụm 1 (Ch.1-2)',
    );
    assert.equal(manualSlice.selectedClusterId, 'Cụm 1 (Ch.1-2)');
    assert.ok(manualSlice.activeClusterSlice.includes('Luật một'));
    assert.ok(!manualSlice.activeClusterSlice.includes('Luật hai'));
  });
});

describe('SSE Streaming (ai-proxy.ts & aiClient.ts)', () => {
  it('streams DeepSeek reasoning_content as thinking, content as text, and done telemetry', async () => {
    const originalFetch = globalThis.fetch;
    let capturedStream = false;

    globalThis.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
      const parsed = JSON.parse(String(init?.body ?? '{}')) as { stream?: boolean };
      capturedStream = Boolean(parsed.stream);
      const encoder = new TextEncoder();
      const ssePayload = [
        'data: {"choices":[{"delta":{"reasoning_content":"Bước 1: phân tích "}}]}\n\n',
        'data: {"choices":[{"delta":{"reasoning_content":"nhân vật."}}]}\n\n',
        'data: {"choices":[{"delta":{"content":"Xin chào "}}]}\n\n',
        'data: {"choices":[{"delta":{"content":"dị giới!"}}]}\n\n',
        'data: {"choices":[],"usage":{"prompt_tokens":120,"completion_tokens":45,"total_tokens":165,"prompt_cache_hit_tokens":100}}\n\n',
        'data: [DONE]\n\n',
      ].join('');
      return new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(encoder.encode(ssePayload));
            controller.close();
          },
        }),
        { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
      );
    }) as typeof fetch;

    try {
      const res = await executeAIProxy(
        {
          provider: 'deepseek',
          model: 'deepseek-reasoner',
          thinkingLevel: 'on',
          layer1FrozenPrefix: 'SYS',
          layer3DynamicPayload: 'USER',
          stream: true,
        },
        { DEEPSEEK_API_KEY: 'sk-test-key' },
      );

      assert.equal(capturedStream, true);
      assert.ok((res.headers.get('content-type') || '').includes('text/event-stream'));

      const raw = await res.text();
      const events = raw
        .split('\n\n')
        .filter((b) => b.trim().startsWith('data:'))
        .map((b) => JSON.parse(b.trim().slice(5).trim()) as {
          type: string;
          delta?: string;
          text?: string;
          thinking?: string;
          telemetry?: { cachedTokens: number; inputTokens: number; cacheMode: string; estimatedCostUsd: number };
        });

      assert.deepEqual(
        events.map((e) => e.type),
        ['thinking', 'thinking', 'text', 'text', 'done'],
      );
      const done = events[events.length - 1];
      assert.equal(done.text, 'Xin chào dị giới!');
      assert.equal(done.thinking, 'Bước 1: phân tích nhân vật.');
      assert.equal(done.telemetry?.cachedTokens, 100);
      assert.equal(done.telemetry?.inputTokens, 120);
      assert.equal(done.telemetry?.cacheMode, 'deepseek_disk');
      assert.equal(typeof done.telemetry?.estimatedCostUsd, 'number');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('streams Gemini via streamGenerateContent?alt=sse emitting thinking/text/done', async () => {
    const originalFetch = globalThis.fetch;
    let capturedUrl = '';

    globalThis.fetch = (async (url: string | URL | Request) => {
      capturedUrl = String(url);
      const encoder = new TextEncoder();
      const ssePayload = [
        'data: {"candidates":[{"content":{"parts":[{"text":"Suy luận cảnh 1.","thought":true}]}}]}\n\n',
        'data: {"candidates":[{"content":{"parts":[{"text":"Ánh trăng "}]}}]}\n\n',
        'data: {"candidates":[{"content":{"parts":[{"text":"rơi xuống."}]}}],"usageMetadata":{"promptTokenCount":200,"candidatesTokenCount":30,"cachedContentTokenCount":150,"totalTokenCount":230}}\n\n',
      ].join('');
      return new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(encoder.encode(ssePayload));
            controller.close();
          },
        }),
        { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
      );
    }) as typeof fetch;

    try {
      const res = await executeAIProxy(
        {
          provider: 'gemini',
          model: 'gemini-helium',
          thinkingLevel: 'medium',
          layer1FrozenPrefix: 'SYS',
          layer3DynamicPayload: 'USER',
          stream: true,
        },
        { GEMINI_API_KEY: 'gm-test-key' },
      );

      assert.ok(capturedUrl.includes('streamGenerateContent?alt=sse'));
      const raw = await res.text();
      const events = raw
        .split('\n\n')
        .filter((b) => b.trim().startsWith('data:'))
        .map((b) => JSON.parse(b.trim().slice(5).trim()) as {
          type: string;
          delta?: string;
          text?: string;
          thinking?: string;
          telemetry?: { cachedTokens: number; cacheMode: string };
        });

      assert.deepEqual(
        events.map((e) => e.type),
        ['thinking', 'text', 'text', 'done'],
      );
      const done = events[events.length - 1];
      assert.equal(done.text, 'Ánh trăng rơi xuống.');
      assert.equal(done.thinking, 'Suy luận cảnh 1.');
      assert.equal(done.telemetry?.cachedTokens, 150);
      assert.equal(done.telemetry?.cacheMode, 'implicit');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('invokeAIProxy sends stream: true and forwards real-time chunks via onChunk', async () => {
    const originalFetch = globalThis.fetch;
    let sentStream = false;

    globalThis.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
      const parsed = JSON.parse(String(init?.body ?? '{}')) as { stream?: boolean };
      sentStream = Boolean(parsed.stream);
      const encoder = new TextEncoder();
      const ssePayload = [
        'data: {"type":"thinking","delta":"Đang nghĩ..."}\n\n',
        'data: {"type":"text","delta":"Nội dung "}\n\n',
        'data: {"type":"text","delta":"đang chảy."}\n\n',
        'data: {"type":"done","text":"Nội dung đang chảy.","thinking":"Đang nghĩ...","telemetry":{"provider":"deepseek","model":"deepseek-reasoner","inputTokens":50,"outputTokens":20,"cachedTokens":30}}\n\n',
      ].join('');
      return new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(encoder.encode(ssePayload));
            controller.close();
          },
        }),
        { status: 200, headers: { 'Content-Type': 'text/event-stream; charset=utf-8' } },
      );
    }) as typeof fetch;

    try {
      const chunks: Array<{ type: 'thinking' | 'text'; delta: string }> = [];
      const result = await invokeAIProxy({
        provider: 'deepseek',
        model: 'deepseek-reasoner',
        thinkingLevel: 'on',
        executionMode: 'client',
        layer1FrozenPrefix: 'SYS',
        layer2RoleTone: '',
        layer3DynamicPayload: 'USER',
        stepKey: 'step3_draft',
        onChunk: (chunk) => chunks.push(chunk),
      });

      assert.equal(sentStream, true);
      assert.deepEqual(chunks, [
        { type: 'thinking', delta: 'Đang nghĩ...' },
        { type: 'text', delta: 'Nội dung ' },
        { type: 'text', delta: 'đang chảy.' },
      ]);
      assert.equal(result.text, 'Nội dung đang chảy.');
      assert.equal(result.thinking, 'Đang nghĩ...');
      assert.equal(result.log.cached_tokens, 30);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

describe('codexScanner', () => {
  const makeEntry = (overrides: Partial<import('../src/types/database').CodexEntry>): import('../src/types/database').CodexEntry => ({
    id: overrides.id ?? overrides.code ?? 'id-1',
    project_id: 'proj-1',
    code: overrides.code ?? 'CHAR_TEST',
    category: overrides.category ?? 'character',
    name: overrides.name ?? 'Test',
    aliases: overrides.aliases ?? [],
    status: overrides.status ?? 'active',
    one_line_index: overrides.one_line_index ?? 'Mô tả ngắn',
    public_layer: overrides.public_layer ?? 'Thông tin công khai',
    secret_layer: overrides.secret_layer ?? '',
    voice_speech: overrides.voice_speech ?? '',
    current_state: overrides.current_state ?? 'Đang hoạt động',
    metadata: overrides.metadata ?? {},
    updated_at: '2026-12-29T00:00:00.000Z',
  });

  it('enforces Vietnamese Unicode word boundaries', () => {
    assert.equal(
      matchTermWithBoundaries('Cả nhóm giữ an toàn bên bàn ăn.', 'An', { caseSensitive: true }),
      false,
    );
    assert.equal(
      matchTermWithBoundaries('An bước vào phòng và ngồi xuống.', 'An', { caseSensitive: true }),
      true,
    );
    assert.equal(
      matchTermWithBoundaries('Căn phòng an toàn tuyệt đối.', 'An', { caseSensitive: false }),
      true,
    );
    assert.equal(
      matchTermWithBoundaries('Cả nhóm đang ngồi ăn sáng.', 'An', { caseSensitive: false }),
      false,
    );
    assert.equal(
      matchTermWithBoundaries('Người bạn ấy đứng yên.', 'An', { caseSensitive: false }),
      false,
    );
  });

  it('respects case_sensitive flag', () => {
    const may = makeEntry({
      code: 'CHAR_MAY',
      name: 'Mây',
      metadata: { case_sensitive: true },
    });
    const noHit = scanCodexContext({
      text: 'Trên trời có đám mây đen kéo tới.',
      codexEntries: [may],
    });
    assert.equal(noHit.matchedEntities.length, 0);

    const hit = scanCodexContext({
      text: 'Mây nhìn xuống quảng trường lặng lẽ.',
      codexEntries: [may],
    });
    assert.deepEqual(
      hit.matchedEntities.map((e) => e.code),
      ['CHAR_MAY'],
    );
    assert.equal(hit.trace.items[0]?.reason, 'direct');
  });

  it('ignores hits inside exclude_terms ranges while keeping valid hits outside', () => {
    const bac = makeEntry({
      code: 'CHAR_BAC',
      name: 'Bắc',
      metadata: { case_sensitive: true, exclude_terms: ['phương Bắc'] },
    });
    const excludedOnly = scanCodexContext({
      text: 'Đoàn xe đi về hướng phương Bắc giữa màn sương.',
      codexEntries: [bac],
    });
    assert.equal(excludedOnly.matchedEntities.length, 0);

    const validToo = scanCodexContext({
      text: 'Hướng về phương Bắc, Bắc rút kiếm ra khỏi vỏ.',
      codexEntries: [bac],
    });
    assert.deepEqual(
      validToo.matchedEntities.map((e) => e.code),
      ['CHAR_BAC'],
    );
  });

  it('pulls linked_codes strictly 1 hop without recursing to hop 2', () => {
    const hop2 = makeEntry({
      code: 'ITEM_VIOLET_RING',
      name: 'Nhẫn Tím',
      metadata: { tracking_mode: 'manual' },
    });
    const vivian = makeEntry({
      code: 'CHAR_VIVIAN_VIOLET',
      name: 'Vivian Violet',
      metadata: { tracking_mode: 'manual', linked_codes: ['ITEM_VIOLET_RING'] },
    });
    const guild = makeEntry({
      code: 'FAC_VIOLET',
      name: 'Thương hội Violet',
      category: 'faction',
      metadata: { linked_codes: ['CHAR_VIVIAN_VIOLET'] },
    });

    const result = scanCodexContext({
      text: 'Sứ giả từ Thương hội Violet đã đến cổng thành.',
      codexEntries: [guild, vivian, hop2],
    });
    assert.deepEqual(
      result.matchedEntities.map((e) => e.code),
      ['FAC_VIOLET', 'CHAR_VIVIAN_VIOLET'],
    );
    const linkedItem = result.trace.items.find((i) => i.code === 'CHAR_VIVIAN_VIOLET');
    assert.equal(linkedItem?.reason, 'linked');
    assert.equal(linkedItem?.linkedFrom, 'FAC_VIOLET');
    assert.equal(
      result.matchedEntities.some((e) => e.code === 'ITEM_VIOLET_RING'),
      false,
    );
  });

  it('handles tracking_mode always/manual plus pinnedCodes and excludedCodes', () => {
    const alwaysCard = makeEntry({
      code: 'LAW_CORE',
      name: 'Luật Cốt Lõi',
      category: 'mechanic_law',
      metadata: { tracking_mode: 'always' },
    });
    const manualCard = makeEntry({
      code: 'CHAR_SECRET',
      name: 'Hắc Y Nhân',
      metadata: { tracking_mode: 'manual' },
    });

    // Manual never auto-matches; always is always loaded
    const res1 = scanCodexContext({
      text: 'Hắc Y Nhân lướt qua mái nhà.',
      codexEntries: [alwaysCard, manualCard],
    });
    assert.deepEqual(res1.matchedLaws.map((l) => l.code), ['LAW_CORE']);
    assert.equal(res1.matchedEntities.length, 0);

    // Pinned forces manual in; excluded blocks always out
    const res2 = scanCodexContext({
      text: 'Không nhắc tên ai cả.',
      codexEntries: [alwaysCard, manualCard],
      pinnedCodes: ['CHAR_SECRET'],
      excludedCodes: ['LAW_CORE'],
    });
    assert.deepEqual(res2.matchedEntities.map((e) => e.code), ['CHAR_SECRET']);
    assert.equal(res2.matchedLaws.length, 0);
    assert.equal(res2.trace.items[0]?.reason, 'pinned');
    assert.deepEqual(res2.trace.excludedCodes, ['LAW_CORE']);
  });

  it('enforces maxTokenBudget in pinned > outline > always > direct > linked order', () => {
    const bigPublic = 'A'.repeat(320); // ~100 tokens
    const pinned = makeEntry({
      code: 'E_PIN',
      name: 'P',
      public_layer: bigPublic,
      metadata: { priority: 1 },
    });
    const outline = makeEntry({
      code: 'E_OUT',
      name: 'O',
      public_layer: bigPublic,
      metadata: { priority: 1 },
    });
    const always = makeEntry({
      code: 'E_ALW',
      name: 'W',
      public_layer: bigPublic,
      metadata: { tracking_mode: 'always', priority: 90 },
    });
    const direct = makeEntry({
      code: 'E_DIR',
      name: 'Trần Minh',
      public_layer: bigPublic,
      metadata: { priority: 99, linked_codes: ['E_LNK'] },
    });
    const linked = makeEntry({
      code: 'E_LNK',
      name: 'Liên Kết',
      public_layer: bigPublic,
      metadata: { tracking_mode: 'manual', priority: 100 },
    });

    // Budget fits ~350 tokens -> keeps pinned + outline + always (3 cards), drops direct + linked
    const res = scanCodexContext({
      text: 'Trần Minh xuất hiện.',
      codexEntries: [pinned, outline, always, direct, linked],
      baseSelectedCodes: ['E_OUT'],
      pinnedCodes: ['E_PIN'],
      maxTokenBudget: 350,
    });

    assert.deepEqual(
      res.trace.items.map((i) => i.code),
      ['E_PIN', 'E_OUT', 'E_ALW'],
    );
    assert.deepEqual(res.trace.droppedByBudget, ['E_DIR', 'E_LNK']);
    assert.equal(getCodexScanConfig(linked).priority, 100);
  });
});

describe('extractionVerifier', () => {
  const makeEntry = (
    overrides: Partial<import('../src/types/database').CodexEntry>,
  ): import('../src/types/database').CodexEntry => ({
    id: overrides.id ?? overrides.code ?? 'id-1',
    project_id: 'proj-1',
    code: overrides.code ?? 'CHAR_TEST',
    category: overrides.category ?? 'character',
    name: overrides.name ?? 'Test',
    aliases: overrides.aliases ?? [],
    status: overrides.status ?? 'active',
    one_line_index: overrides.one_line_index ?? 'Mô tả',
    public_layer: overrides.public_layer ?? '',
    secret_layer: overrides.secret_layer ?? '',
    voice_speech: overrides.voice_speech ?? '',
    current_state: overrides.current_state ?? 'Trạng thái cũ',
    metadata: overrides.metadata ?? {},
    updated_at: '2026-12-29T00:00:00.000Z',
  });

  it('verifyQuoteInDraft normalizes curly quotes, dashes, whitespace, and rejects fake/short quotes', () => {
    const draft = 'Hắn khẽ nói:\n  “Ta sẽ không lùi bước — dù chỉ một tấc.”\nRồi rút kiếm.';
    assert.equal(verifyQuoteInDraft(draft, '"Ta sẽ không lùi bước - dù chỉ một tấc."'), true);
    assert.equal(verifyQuoteInDraft(draft, 'Hắn khẽ nói: "Ta sẽ không lùi bước'), true);
    assert.equal(verifyQuoteInDraft(draft, 'Rút kiếm'), true);
    assert.equal(verifyQuoteInDraft(draft, 'ngắn'), false);
    assert.equal(verifyQuoteInDraft(draft, 'Câu này AI hoàn toàn tự bịa ra.'), false);
  });

  it('verifyAndNormalizeLockinDelta resolves duplicate create entries back to existing Codex codes', () => {
    const vivian = makeEntry({
      code: 'CHAR_VIVIAN_VIOLET',
      name: 'Vivian Violet',
      aliases: ['Tiểu thư Violet'],
    });
    const mia = makeEntry({
      code: 'CHAR_MIA',
      name: 'Mia',
      aliases: ['Mèo Con'],
    });
    const draft = 'Vivian Violet mỉm cười nhận chiếc nhẫn bạc. Mia gật đầu lặng lẽ đứng bên cạnh.';

    const normalized = verifyAndNormalizeLockinDelta(
      {
        summary_short: 'Gặp gỡ tại sảnh.',
        no_repeat_checklist: 'Không lặp cảnh nhận nhẫn.',
        bridge_excerpt: 'Đoạn nối nguyên bản.',
        rpg_delta: {},
        codex_updates: [
          {
            code: 'CHAR_VIVIAN',
            action: 'create',
            current_state: 'Đã nhận nhẫn bạc',
            evidence_quote: 'Vivian Violet mỉm cười nhận chiếc nhẫn bạc',
          },
          {
            code: 'CHAR_MIA_NEW',
            name: 'Mia',
            action: 'create',
            current_state: 'Đứng cạnh Vivian',
            evidence_quote: 'Mia gật đầu lặng lẽ đứng bên cạnh',
          },
          {
            code: 'CHAR_VIVIAN_VIOLET',
            action: 'update',
            current_state: 'Cầm nhẫn bạc và mỉm cười',
            evidence_quote: 'Vivian Violet mỉm cười nhận chiếc nhẫn bạc',
          },
        ],
        knowledge_updates: [
          {
            secret_code: 'sec_ring',
            learned_by_entity: 'CHAR_VIVIAN',
            since_chapter: 10,
            evidence_quote: 'Câu bịa không có trong chương',
          },
        ],
        foreshadowing_updates: [],
        arc_03_marks: [],
        milestone_alerts: ['Cần xem lại 00a.'],
      },
      draft,
      [vivian, mia],
      [
        {
          id: 'km-1',
          project_id: 'proj-1',
          secret_code: 'SEC_RING',
          fact_summary: 'Nguồn gốc chiếc nhẫn',
          known_by: [],
          unknown_to: [],
          hard_guardrail: false,
          updated_at: '2026-12-29T00:00:00.000Z',
        },
      ],
    );

    assert.equal(normalized.codex_updates.length, 2);
    assert.equal(normalized.codex_updates[0]?.code, 'CHAR_VIVIAN_VIOLET');
    assert.equal(normalized.codex_updates[0]?.action, 'update');
    assert.equal(normalized.codex_updates[0]?.resolved_from_code, 'CHAR_VIVIAN');
    assert.equal(normalized.codex_updates[0]?.verified_in_draft, true);
    assert.equal(normalized.codex_updates[0]?.current_state, 'Cầm nhẫn bạc và mỉm cười');

    assert.equal(normalized.codex_updates[1]?.code, 'CHAR_MIA');
    assert.equal(normalized.codex_updates[1]?.action, 'update');
    assert.equal(normalized.codex_updates[1]?.resolved_from_code, 'CHAR_MIA_NEW');
    assert.equal(normalized.codex_updates[1]?.verified_in_draft, true);

    assert.equal(normalized.knowledge_updates[0]?.secret_code, 'SEC_RING');
    assert.equal(normalized.knowledge_updates[0]?.learned_by_entity, 'CHAR_VIVIAN_VIOLET');
    assert.equal(normalized.knowledge_updates[0]?.verified_in_draft, false);
  });

  it('createDefaultLockinSelection excludes unverified items and filterLockinDeltaBySelection keeps bridge_excerpt', () => {
    const delta: import('../src/types/pipeline').LockinDelta = {
      summary_short: 'Tóm tắt ngắn',
      no_repeat_checklist: 'Cấm lặp',
      bridge_excerpt: 'Đoạn nối 200 từ bắt buộc giữ.',
      rpg_delta: { stat_changes: { str: 2 } },
      codex_updates: [
        {
          code: 'CHAR_A',
          action: 'update',
          current_state: 'Đã xác minh',
          evidence_quote: 'Hắn bước tới trước',
          verified_in_draft: true,
        },
        {
          code: 'CHAR_B',
          action: 'update',
          current_state: 'Chưa xác minh',
          evidence_quote: 'AI tự suy diễn câu này',
          verified_in_draft: false,
        },
      ],
      knowledge_updates: [
        {
          secret_code: 'SEC_1',
          learned_by_entity: 'CHAR_A',
          since_chapter: 5,
          evidence_quote: 'Không khớp bản thảo',
          verified_in_draft: false,
        },
      ],
      foreshadowing_updates: [],
      arc_03_marks: [{ cluster_id: 'Ch.5', new_status: '[ĐÃ XONG]' }],
      milestone_alerts: ['Alert 1'],
    };

    const selection = createDefaultLockinSelection(delta);
    assert.equal(selection.includeMeta, true);
    assert.equal(selection.includeRpg, true);
    assert.deepEqual(selection.codexIndices, [0]);
    assert.deepEqual(selection.knowledgeIndices, []);
    assert.deepEqual(selection.arcMarkIndices, [0]);

    const filtered = filterLockinDeltaBySelection(delta, {
      ...selection,
      includeMeta: false,
      includeRpg: false,
    });
    assert.equal(filtered.summary_short, '');
    assert.equal(filtered.no_repeat_checklist, '');
    assert.deepEqual(filtered.rpg_delta, {});
    assert.deepEqual(
      filtered.codex_updates.map((c) => c.code),
      ['CHAR_A'],
    );
    assert.equal(filtered.knowledge_updates.length, 0);
    assert.equal(filtered.bridge_excerpt, 'Đoạn nối 200 từ bắt buộc giữ.');
    assert.deepEqual(filtered.milestone_alerts, ['Alert 1']);
  });
});

describe('codexGraph', () => {
  const makeEntry = (
    overrides: Partial<import('../src/types/database').CodexEntry>,
  ): import('../src/types/database').CodexEntry => ({
    id: overrides.id ?? overrides.code ?? 'id-1',
    project_id: 'proj-1',
    code: overrides.code ?? 'CHAR_TEST',
    category: overrides.category ?? 'character',
    name: overrides.name ?? 'Test',
    aliases: overrides.aliases ?? [],
    status: overrides.status ?? 'active',
    one_line_index: overrides.one_line_index ?? 'Mô tả',
    public_layer: overrides.public_layer ?? 'Công khai gốc',
    secret_layer: overrides.secret_layer ?? 'Bí mật gốc',
    voice_speech: overrides.voice_speech ?? '',
    current_state: overrides.current_state ?? 'Trạng thái gốc',
    metadata: overrides.metadata ?? {},
    updated_at: '2026-12-29T00:00:00.000Z',
  });

  const makeChapter = (
    chapterNum: number,
    draft: string,
  ): import('../src/types/database').ChapterRecord => ({
    id: `ch-${chapterNum}`,
    project_id: 'proj-1',
    arc_code: '03.',
    chapter_num: chapterNum,
    title: `Chương ${chapterNum}`,
    status: 'drafting',
    outline_json: {
      pov_code: 'CHAR_MC',
      tone: 'tone_1',
      premise: '',
      cliffhanger_goal: '',
      scene_cards: [],
    },
    scenes_json: [],
    ai_clean_draft: draft,
    human_final_draft: draft,
    summary_short: '',
    no_repeat_checklist: '',
    bridge_excerpt: '',
    delta_log: [],
    word_count: draft.split(/\s+/).filter(Boolean).length,
    locked_at: null,
  });

  it('resolveEntryStateAtChapter returns correct milestone without leaking future chapters', () => {
    const entry = makeEntry({
      code: 'CHAR_RYAN',
      name: 'Ryan',
      current_state: 'Trạng thái ban đầu',
      metadata: {
        progressions: [
          {
            id: 'p2',
            chapter_num: 140,
            note: 'Bị thương vai trái',
            field: 'current_state',
            created_at: '2026-12-29T02:00:00.000Z',
          },
          {
            id: 'p1',
            chapter_num: 135,
            note: 'Ở cảng Bắc',
            field: 'current_state',
            created_at: '2026-12-29T01:00:00.000Z',
          },
        ],
      },
    });

    assert.equal(resolveEntryStateAtChapter(entry, 138).current_state, 'Ở cảng Bắc');
    assert.equal(resolveEntryStateAtChapter(entry, 142).current_state, 'Bị thương vai trái');
    assert.equal(resolveEntryStateAtChapter(entry, 130).current_state, 'Trạng thái ban đầu');
  });

  it('getBidirectionalLinks returns outgoing links and automatic labeled incoming backlinks', () => {
    const cardA = makeEntry({
      id: 'a',
      code: 'CHAR_VIVIAN',
      name: 'Vivian',
      metadata: {
        linked_codes: ['FAC_VIOLET'],
        relations: [{ target_code: 'FAC_VIOLET', label: 'Chủ hội' }],
      },
    });
    const cardB = makeEntry({
      id: 'b',
      code: 'FAC_VIOLET',
      name: 'Thương hội Violet',
      category: 'faction',
    });

    const linksA = getBidirectionalLinks(cardA, [cardA, cardB]);
    assert.equal(linksA.outgoing.length, 1);
    assert.equal(linksA.outgoing[0]?.entry.code, 'FAC_VIOLET');
    assert.equal(linksA.outgoing[0]?.label, 'Chủ hội');
    assert.equal(linksA.incoming.length, 0);

    const linksB = getBidirectionalLinks(cardB, [cardA, cardB]);
    assert.equal(linksB.outgoing.length, 0);
    assert.equal(linksB.incoming.length, 1);
    assert.equal(linksB.incoming[0]?.entry.code, 'CHAR_VIVIAN');
    assert.equal(linksB.incoming[0]?.label, 'Chủ hội');
  });

  it('computeCodexMentions counts exact Vietnamese word-boundary mentions and chaptersSinceLast', () => {
    const an = makeEntry({
      code: 'CHAR_AN',
      name: 'An',
      metadata: { case_sensitive: true },
    });
    const chapters = [
      makeChapter(10, 'Đoàn xe đi trong an toàn tuyệt đối.'),
      makeChapter(12, 'An mở cửa bước vào quán trà.'),
      makeChapter(15, 'Một buổi chiều yên ả tại trấn nhỏ.'),
      makeChapter(20, 'An rút kiếm trước cổng thành.'),
    ];

    const report = computeCodexMentions(an, chapters, 32);
    assert.equal(report.totalChapters, 2);
    assert.equal(report.lastChapterNum, 20);
    assert.equal(report.chaptersSinceLast, 12);
    assert.deepEqual(
      report.chapterList.map((c) => c.chapterNum),
      [20, 12],
    );
  });

  it('commitAtomicLockinDelta automatically records a progression milestone for the locked chapter', async () => {
    const savedCodex: import('../src/types/database').CodexEntry[] = [];
    const entry = makeEntry({
      id: 'c1',
      code: 'CHAR_RYAN',
      name: 'Ryan',
      current_state: 'Đang ở ký túc xá',
      metadata: {},
    });
    const chapter = makeChapter(137, 'Ryan tiến vào tháp thử luyện và bị thương nhẹ.');
    const fakeAdapter = {
      saveBackupSnapshot: async () => undefined,
      saveChapter: async () => undefined,
      saveCodexEntry: async (e: import('../src/types/database').CodexEntry) => {
        savedCodex.push(e);
      },
      saveCodexHistory: async () => undefined,
      saveKnowledgeEntry: async () => undefined,
      saveRpgState: async () => undefined,
      saveArcOutline: async () => undefined,
      saveHumanEditDiff: async () => undefined,
      savePipelineRun: async () => undefined,
    } as unknown as import('../src/storage/StorageAdapter').StorageAdapter;

    await commitAtomicLockinDelta(
      {
        summary_short: 'Ryan vào tháp.',
        no_repeat_checklist: '',
        bridge_excerpt: '',
        rpg_delta: {},
        codex_updates: [
          {
            code: 'CHAR_RYAN',
            action: 'update',
            current_state: 'Đang ở tháp thử luyện, bị thương nhẹ',
          },
        ],
        knowledge_updates: [],
        foreshadowing_updates: [],
        arc_03_marks: [],
        milestone_alerts: [],
      },
      {
        adapter: fakeAdapter,
        project: {
          id: 'proj-1',
          title: 'Test',
          current_chapter: 137,
          current_inworld_date: 'Ngày 1',
          settings: {},
          created_at: '2026-12-29T00:00:00.000Z',
        },
        chapter,
        codexEntries: [entry],
        knowledgeMatrix: [],
        rpgState: null,
        activeArc: null,
        settings: {} as import('../src/types/database').StudioSettings,
        ruleDocs: [],
        allChapters: [chapter],
      },
    );

    assert.equal(savedCodex.length, 1);
    const progs = getCodexProgressions(savedCodex[0]);
    assert.equal(progs.length, 1);
    assert.equal(progs[0]?.chapter_num, 137);
    assert.equal(progs[0]?.note, 'Đang ở tháp thử luyện, bị thương nhẹ');
  });
});

describe('Hybrid Codex Ingestion', () => {
  const baseCodex: Array<import('../src/types/database').CodexEntry> = [
    {
      id: 'cx-ryan',
      project_id: 'proj-1',
      code: 'CHAR_RYAN',
      category: 'character',
      name: 'Ryan Vance',
      aliases: ['Ryan', 'Học trò trẻ'],
      status: 'active',
      one_line_index: 'Nhân vật chính, pháp sư trẻ',
      public_layer: 'Ngoại hình bình thường',
      secret_layer: 'Sở hữu AI Lilith',
      voice_speech: 'Ngắn gọn, thực dụng',
      current_state: 'Đang ở học viện tầng 1',
      metadata: { linked_codes: ['LOC_ACADEMY'] },
      updated_at: '2026-12-29T00:00:00.000Z',
    },
    {
      id: 'cx-loc',
      project_id: 'proj-1',
      code: 'LOC_ACADEMY',
      category: 'location',
      name: 'Học Viện Tinh Không',
      aliases: ['Học viện'],
      status: 'active',
      one_line_index: 'Học viện pháp sư lớn nhất vùng',
      public_layer: 'Kiến trúc đá trắng',
      secret_layer: '',
      voice_speech: '',
      current_state: 'Đang mở kỳ khảo hạch mùa thu',
      metadata: {},
      updated_at: '2026-12-29T00:00:00.000Z',
    },
  ];

  it('diffCodexImportItems classifies create, update (with alias/code dedupe), and unchanged', () => {
    const report = diffCodexImportItems(
      [
        // Matches CHAR_RYAN via alias "Học trò trẻ" despite drifted code
        {
          code: 'CHAR_RYAN_ALT',
          name: 'Học trò trẻ',
          category: 'character',
          status: 'active',
          current_state: 'Đang ở tầng 40, bị thương nhẹ',
          aliases: ['Cung thủ bóng đêm'],
          metadata: { linked_codes: ['ITEM_BOW'] },
        },
        // Unchanged entry matching LOC_ACADEMY by code
        {
          code: 'LOC_ACADEMY',
          name: 'Học Viện Tinh Không',
          category: 'location',
          status: 'active',
          one_line_index: 'Học viện pháp sư lớn nhất vùng',
          public_layer: 'Kiến trúc đá trắng',
          current_state: 'Đang mở kỳ khảo hạch mùa thu',
        },
        // Brand new entry
        {
          code: 'ITEM_BOW',
          name: 'Cung Tinh Thiết',
          category: 'item',
          status: 'active',
          one_line_index: 'Vũ khí tầm xa của Ryan',
          current_state: 'Đang cất trong nhẫn không gian',
        },
      ],
      baseCodex,
    );

    assert.equal(report.createCount, 1);
    assert.equal(report.updateCount, 1);
    assert.equal(report.unchangedCount, 1);

    const updated = report.items.find((i) => i.status === 'update');
    assert.ok(updated);
    assert.equal(updated.item.code, 'CHAR_RYAN');
    assert.equal(updated.matchedBy, 'name_alias');
    assert.equal(updated.resolvedFromCode, 'CHAR_RYAN_ALT');
    assert.ok(updated.changedFields.includes('Trạng thái'));
    assert.ok(updated.changedFields.includes('Biệt danh'));
    assert.ok(updated.changedFields.includes('Liên kết'));

    const created = report.items.find((i) => i.status === 'create');
    assert.ok(created);
    assert.equal(created.item.code, 'ITEM_BOW');
    assert.deepEqual(created.changedFields, ['Tạo mới']);

    const unchanged = report.items.find((i) => i.status === 'unchanged');
    assert.ok(unchanged);
    assert.equal(unchanged.item.code, 'LOC_ACADEMY');
    assert.equal(unchanged.changedFields.length, 0);
  });

  it('resolveCheapIngestionSlot returns deepseek-flash (off) or gemini-3.5-flash-lite (minimal)', () => {
    const deepseekGlobal = {
      routingMode: 'global',
      aiProvider: 'deepseek',
      stepModelMatrix: {},
    } as unknown as import('../src/types/database').StudioSettings;
    assert.deepEqual(resolveCheapIngestionSlot(deepseekGlobal), {
      provider: 'deepseek',
      model: 'deepseek-flash',
      thinkingLevel: 'off',
    });

    const geminiGlobal = {
      routingMode: 'global',
      aiProvider: 'gemini',
      stepModelMatrix: {},
    } as unknown as import('../src/types/database').StudioSettings;
    assert.deepEqual(resolveCheapIngestionSlot(geminiGlobal), {
      provider: 'gemini',
      model: 'gemini-3.5-flash-lite',
      thinkingLevel: 'minimal',
    });

    const perStageDeepSeek = {
      routingMode: 'per_stage',
      aiProvider: 'gemini',
      stepModelMatrix: {
        step7_lockin: { provider: 'deepseek', model: 'deepseek-v4-pro', thinking: 'high' },
      },
    } as unknown as import('../src/types/database').StudioSettings;
    assert.deepEqual(resolveCheapIngestionSlot(perStageDeepSeek), {
      provider: 'deepseek',
      model: 'deepseek-flash',
      thinkingLevel: 'off',
    });
  });

  it('extractCodexWithAI sends closed-set codes, parses linked_codes & guardrails, and returns diff', async () => {
    const originalFetch = globalThis.fetch;
    let capturedBody: Record<string, unknown> | null = null;

    globalThis.fetch = (async (_url, init) => {
      capturedBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      const fakeResponseJson = {
        items: [
          {
            code: 'CHAR_RYAN_NEW',
            name: 'Ryan Vance',
            category: 'character',
            status: 'active',
            aliases: ['Ryan'],
            one_line_index: 'Pháp sư vừa đột phá',
            public_layer: 'Áo choàng xám',
            secret_layer: 'Giữ mảnh cổ ngọc',
            voice_speech: 'Điềm tĩnh',
            current_state: 'Đang bước vào tầng 40 tháp thử luyện',
            linked_codes: ['ITEM_JADE_SHARD'],
          },
          {
            code: 'item_jade_shard',
            name: 'Mảnh Cổ Ngọc',
            category: 'item',
            status: 'active',
            aliases: ['Cổ ngọc'],
            one_line_index: 'Cổ vật phát sáng nhẹ',
            current_state: 'Đang nằm trong túi áo Ryan',
            linked_codes: ['CHAR_RYAN'],
          },
        ],
        guardrails: [
          {
            secret_code: 'SEC_JADE_ORIGIN',
            fact_summary: 'Mảnh cổ ngọc liên kết trực tiếp với lõi tháp tầng 40',
            hard_guardrail: true,
            known_by: ['CHAR_RYAN'],
            unknown_to: ['CHAR_MIA'],
          },
        ],
      };

      return new Response(
        JSON.stringify({
          text: '```json\n' + JSON.stringify(fakeResponseJson) + '\n```',
          telemetry: {
            provider: 'deepseek',
            model: 'deepseek-flash',
            thinkingLevel: 'off',
            inputTokens: 420,
            outputTokens: 210,
            cachedTokens: 0,
            estimatedCostUsd: 0.000315,
            latencyMs: 650,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    try {
      const settings = {
        routingMode: 'global',
        aiProvider: 'deepseek',
        stepModelMatrix: {},
      } as unknown as import('../src/types/database').StudioSettings;

      const result = await extractCodexWithAI({
        rawText: 'Ryan Vance giữ chặt Mảnh Cổ Ngọc trong túi áo khi bước qua cổng đá tiến vào tầng 40 của Học Viện Tinh Không.',
        sourceKind: 'past_chapters',
        existingCodex: baseCodex,
        settings,
      });

      assert.ok(capturedBody);
      const body = capturedBody as Record<string, unknown>;
      assert.equal(body.stepKey, 'hybrid_codex_ingest');
      assert.equal(body.model, 'deepseek-flash');
      assert.equal(body.explicitCacheEnabled, false);
      const layer3 = String(body.layer3DynamicPayload ?? '');
      assert.ok(layer3.includes('CHAR_RYAN: Ryan Vance'));
      assert.ok(layer3.includes('LOC_ACADEMY: Học Viện Tinh Không'));

      assert.equal(result.truncated, false);
      assert.equal(result.diff.updateCount, 1);
      assert.equal(result.diff.createCount, 1);
      assert.equal(result.diff.unchangedCount, 0);

      const jadeItem = result.parsedProfile.items.find((i) => i.code === 'ITEM_JADE_SHARD');
      assert.ok(jadeItem);
      assert.deepEqual(jadeItem.metadata?.linked_codes, ['CHAR_RYAN']);
      assert.equal(jadeItem.metadata?.source, 'ai_ingest');

      assert.equal(result.parsedProfile.guardrails.length, 1);
      assert.equal(result.parsedProfile.guardrails[0].secret_code, 'SEC_JADE_ORIGIN');
      assert.equal(result.parsedProfile.guardrails[0].hard_guardrail, true);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

describe('DeepSeek V4 API & Vietnamese tokenCounter', () => {
  it('estimateTokensAccurate returns 0 for empty string and weights Vietnamese diacritics higher than English', () => {
    assert.equal(estimateTokensAccurate(''), 0);
    assert.equal(estimateTokensAccurate('', 'gemini'), 0);

    const viText = 'Hắn bước nhẹ qua ngưỡng cửa gỗ cũ kỹ, ánh mắt lướt khắp căn phòng mờ tối.';
    const enText = 'He stepped lightly across the old wooden threshold and scanned the dim room.';
    // Trim/pad so both strings have the exact same character length
    const minLen = Math.min(viText.length, enText.length);
    const viSlice = viText.slice(0, minLen);
    const enSlice = enText.slice(0, minLen);

    const viDeepSeek = estimateTokensAccurate(viSlice, 'deepseek');
    const enDeepSeek = estimateTokensAccurate(enSlice, 'deepseek');
    const viGemini = estimateTokensAccurate(viSlice, 'gemini');

    assert.ok(
      viDeepSeek > enDeepSeek,
      `Expected Vietnamese (${viDeepSeek}) > English (${enDeepSeek}) for ${minLen} chars`,
    );
    assert.ok(
      viDeepSeek > viGemini,
      `Expected DeepSeek Vietnamese (${viDeepSeek}) > Gemini Vietnamese (${viGemini})`,
    );
  });

  it('getStepSlot keeps deepseek model and 4 thinking levels independent and migrates legacy reasoner', () => {
    const baseSettings = {
      routingMode: 'per_stage' as const,
      aiProvider: 'deepseek' as const,
      geminiModel: 'gemini-helium',
      deepseekModel: 'deepseek-flash',
      thinkingLevel: 'off' as const,
      stepModelMatrix: {
        step1_outline: { provider: 'deepseek' as const, model: 'deepseek-v4-pro', thinking: 'low' as const },
        step4_logic_audit: { provider: 'deepseek' as const, model: 'deepseek-flash', thinking: 'max' as const },
        step2_outline_audit: { provider: 'deepseek' as const, model: 'deepseek-reasoner', thinking: 'on' as const },
        step5_style_audit: { provider: 'deepseek' as const, model: 'deepseek-reasoner', thinking: 'off' as const },
      },
    } as unknown as import('../src/types/database').StudioSettings;

    assert.deepEqual(getStepSlot(baseSettings, 'step1_outline'), {
      provider: 'deepseek',
      model: 'deepseek-v4-pro',
      thinking: 'low',
    });
    assert.deepEqual(getStepSlot(baseSettings, 'step4_logic_audit'), {
      provider: 'deepseek',
      model: 'deepseek-flash',
      thinking: 'max',
    });
    assert.deepEqual(getStepSlot(baseSettings, 'step2_outline_audit'), {
      provider: 'deepseek',
      model: 'deepseek-flash',
      thinking: 'high',
    });
    assert.deepEqual(getStepSlot(baseSettings, 'step5_style_audit'), {
      provider: 'deepseek',
      model: 'deepseek-flash',
      thinking: 'high',
    });
  });

  it('executeAIProxy sends DeepSeek V4 thinking/reasoning_effort payloads and maps legacy deepseek-reasoner', async () => {
    const originalFetch = globalThis.fetch;
    const capturedPayloads: Array<Record<string, unknown>> = [];

    globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
      capturedPayloads.push(JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>);
      const idx = capturedPayloads.length;
      const includeUsage = idx !== 4;
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: 'Kết quả kiểm thử.' } }],
          ...(includeUsage
            ? {
                usage: {
                  prompt_tokens: 120,
                  completion_tokens: 30,
                  prompt_cache_hit_tokens: 60,
                  total_tokens: 150,
                },
              }
            : {}),
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    try {
      const env = { DEEPSEEK_API_KEY: 'test-key' };

      // 1) thinkingLevel: 'off' -> deepseek-flash + thinking disabled, NO reasoning_effort
      const resOff = await executeAIProxy(
        {
          provider: 'deepseek',
          model: 'deepseek-chat',
          thinkingLevel: 'off',
          layer3DynamicPayload: 'Viết câu mở đầu.',
        },
        env,
      );
      const dataOff = (await resOff.json()) as { telemetry: Record<string, unknown> };
      assert.equal(capturedPayloads[0].model, 'deepseek-flash');
      assert.deepEqual(capturedPayloads[0].thinking, { type: 'disabled' });
      assert.equal('reasoning_effort' in capturedPayloads[0], false);
      assert.equal(capturedPayloads[0].max_tokens, 8192);
      assert.equal(dataOff.telemetry.tokenSource, 'api');

      // 2) deepseek-v4-pro + low | high | max
      for (const effort of ['low', 'high', 'max'] as const) {
        const res = await executeAIProxy(
          {
            provider: 'deepseek',
            model: 'deepseek-v4-pro',
            thinkingLevel: effort,
            layer3DynamicPayload: 'Phân tích logic cảnh.',
          },
          env,
        );
        const data = (await res.json()) as { telemetry: Record<string, unknown> };
        const sent = capturedPayloads[capturedPayloads.length - 1];
        assert.equal(sent.model, 'deepseek-v4-pro');
        assert.deepEqual(sent.thinking, { type: 'enabled' });
        assert.equal(sent.reasoning_effort, effort);
        assert.equal(sent.max_tokens, effort === 'max' ? 32768 : 16384);
        assert.equal(data.telemetry.thinkingLevel, effort);
      }

      // 3) Legacy deepseek-reasoner (no thinkingLevel) -> deepseek-flash + thinking enabled (high)
      const resLegacy = await executeAIProxy(
        {
          provider: 'deepseek',
          model: 'deepseek-reasoner',
          layer3DynamicPayload: 'Soi lỗi cũ.',
        },
        env,
      );
      const dataLegacy = (await resLegacy.json()) as { telemetry: Record<string, unknown> };
      const sentLegacy = capturedPayloads[capturedPayloads.length - 1];
      assert.equal(sentLegacy.model, 'deepseek-flash');
      assert.deepEqual(sentLegacy.thinking, { type: 'enabled' });
      assert.equal(sentLegacy.reasoning_effort, 'high');
      assert.equal(dataLegacy.telemetry.model, 'deepseek-flash');
      assert.equal(dataLegacy.telemetry.thinkingLevel, 'high');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

describe('deadlockTester line metadata & allow-in-tone exceptions', () => {
  it('returns accurate sourceLine, sourceExcerpt, targetLine, targetExcerpt for 00c_triggers_00d and tone_collision', () => {
    const ruleDocs: RuleDocRecord[] = [
      {
        id: 'd00d',
        project_id: 'p1',
        doc_key: '00d',
        title: '00d. Danh sách từ cấm',
        content_md: '# 00d\nDòng mô tả\nCấm từ "nhíu mày sâu"',
        structured_json: [
          {
            id: 'r_ban',
            code: 'BAN_01',
            label: 'nhíu mày sâu',
            pattern: 'nhíu mày sâu',
            flags: 'i',
            severity: 'error',
            note: 'Từ cấm',
          },
        ],
        updated_at: '2026-01-01T00:00:00Z',
      },
      {
        id: 'd00c',
        project_id: 'p1',
        doc_key: '00c',
        title: '00c. Bảng từ thay thế',
        content_md: '# 00c\n\nGợi ý thay: nhíu mày sâu',
        structured_json: [
          {
            id: 'r_rep',
            code: 'REP_01',
            label: 'Biểu cảm',
            pattern: 'cau mày',
            replacements: ['nhíu mày sâu'],
            note: 'Thay thế',
          },
        ],
        updated_at: '2026-01-01T00:00:00Z',
      },
      {
        id: 'dtone1',
        project_id: 'p1',
        doc_key: 'tone_1',
        title: 'Tông 1 · Đời thường',
        content_md: '# Tông 1\nVí dụ đời thường:\n“Hắn khẽ nhíu mày sâu rồi bật cười.”',
        structured_json: null,
        updated_at: '2026-01-01T00:00:00Z',
      },
    ];

    const report = runDeadlockTest(ruleDocs);
    const crit = report.issues.find((i) => i.type === '00c_triggers_00d');
    const tone = report.issues.find((i) => i.type === 'tone_collision');

    assert.ok(crit, 'Expected 00c_triggers_00d conflict');
    assert.equal(crit.sourceLine, 3);
    assert.ok(crit.sourceExcerpt?.includes('nhíu mày sâu'));
    assert.equal(crit.targetLine, 3);
    assert.ok(crit.targetExcerpt?.includes('nhíu mày sâu'));

    assert.ok(tone, 'Expected tone_collision warning');
    assert.equal(tone.sourceLine, 3);
    assert.ok(tone.sourceExcerpt?.includes('Hắn khẽ nhíu mày sâu rồi bật cười.'));
    assert.equal(tone.targetLine, 3);
    assert.ok(tone.targetExcerpt?.includes('nhíu mày sâu'));
  });

  it('ignores tone_collision listed in <!-- allow-in-tone: ... --> while keeping critical 00c_triggers_00d', () => {
    const ruleDocs: RuleDocRecord[] = [
      {
        id: 'd00d',
        project_id: 'p1',
        doc_key: '00d',
        title: '00d. Danh sách từ cấm',
        content_md: '# 00d\nCấm "nhíu mày sâu"',
        structured_json: [
          {
            id: 'r_ban',
            code: 'BAN_01',
            label: 'nhíu mày sâu',
            pattern: 'nhíu mày sâu',
            flags: 'i',
            severity: 'error',
            note: 'Từ cấm',
          },
        ],
        updated_at: '2026-01-01T00:00:00Z',
      },
      {
        id: 'd00c',
        project_id: 'p1',
        doc_key: '00c',
        title: '00c. Bảng từ thay thế',
        content_md: '# 00c\n<!-- allow-in-tone: nhíu mày sâu -->\nGợi ý: nhíu mày sâu',
        structured_json: [
          {
            id: 'r_rep',
            code: 'REP_01',
            label: 'Biểu cảm',
            pattern: 'cau mày',
            replacements: ['nhíu mày sâu'],
            note: 'Thay thế',
          },
        ],
        updated_at: '2026-01-01T00:00:00Z',
      },
      {
        id: 'dtone1',
        project_id: 'p1',
        doc_key: 'tone_1',
        title: 'Tông 1 · Đời thường',
        content_md:
          '# Tông 1\n“Hắn khẽ nhíu mày sâu rồi bật cười.”\n<!-- allow-in-tone: Hắn khẽ nhíu mày sâu rồi bật cười. -->',
        structured_json: null,
        updated_at: '2026-01-01T00:00:00Z',
      },
    ];

    const report = runDeadlockTest(ruleDocs);
    assert.equal(report.passed, false);
    assert.equal(
      report.issues.filter((i) => i.type === 'tone_collision').length,
      0,
      'Expected tone_collision to be ignored by allow-in-tone comment',
    );
    assert.equal(
      report.issues.filter((i) => i.type === '00c_triggers_00d').length,
      1,
      'Expected critical 00c_triggers_00d to still be reported',
    );
  });

  it('suppresses tone_3 collision containing commas and curly quotes via <!-- allow-in-tone: ... -->', () => {
    const ruleDocs: RuleDocRecord[] = [
      {
        id: 'd00d',
        project_id: 'p1',
        doc_key: '00d',
        title: '00d. Danh sách từ cấm',
        content_md: '# 00d\nCấm từ: "tính mắt"',
        structured_json: [
          {
            id: 'r_ban_tinhmat',
            code: 'BAN_TM',
            label: 'Từ cấm tính mắt',
            pattern: 'tính mắt',
            flags: 'i',
            severity: 'warning',
            note: 'Tránh từ mẫu',
            replacements: [],
          },
        ],
        updated_at: '2026-01-01T00:00:00Z',
      },
      {
        id: 'dtone3',
        project_id: 'p1',
        doc_key: 'tone_3',
        title: 'Tông 3 · Chiến đấu',
        content_md: [
          '# Tông 3',
          '“Tiểu cô nương, ngươi tính mắt thật đấy.” Torin nhìn không được cảm thán...',
          '<!-- allow-in-tone: Tiểu cô nương, ngươi tính mắt thật đấy. -->',
        ].join('\n'),
        structured_json: null,
        updated_at: '2026-01-01T00:00:00Z',
      },
    ];

    const report = runDeadlockTest(ruleDocs);
    assert.equal(report.passed, true);
    assert.equal(
      report.issues.filter((i) => i.type === 'tone_collision').length,
      0,
      'Expected tone_3 collision with comma & curly quotes to be suppressed by allow-in-tone',
    );
  });
});



function createMockLocalStorage(options?: {
  initial?: Record<string, string>;
  shouldThrowQuota?: (key: string, value: string, writeAttempt: number) => boolean;
}) {
  const store = new Map<string, string>(Object.entries(options?.initial ?? {}));
  let writeAttempt = 0;
  const originalDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');

  const mock: Storage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      writeAttempt += 1;
      if (options?.shouldThrowQuota?.(key, value, writeAttempt)) {
        throw new DOMException('Storage quota exceeded', 'QuotaExceededError');
      }
      store.set(key, String(value));
    },
  };

  Object.defineProperty(globalThis, 'localStorage', {
    value: mock,
    configurable: true,
    writable: true,
  });

  const restore = () => {
    if (originalDescriptor) {
      Object.defineProperty(globalThis, 'localStorage', originalDescriptor);
    } else {
      delete (globalThis as Record<string, unknown>).localStorage;
    }
  };

  return { store, restore, getWriteAttempts: () => writeAttempt };
}

function makeTestChapter(id: string, draft: string, overrides?: Partial<ChapterRecord>): ChapterRecord {
  return {
    id,
    project_id: 'proj-1',
    arc_code: '01.',
    chapter_num: 1,
    title: 'Chương thử nghiệm',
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
    human_final_draft: draft,
    summary_short: '',
    no_repeat_checklist: '',
    bridge_excerpt: computeBridgeExcerpt(draft),
    delta_log: [],
    word_count: countWords(draft),
    locked_at: null,
    ...overrides,
  };
}

describe('useChapterAutoSave draft rescue & migration', () => {
  it('reads legacy v1 format and migrates to v2 without losing existing chapter', () => {
    const legacy = JSON.stringify({
      chapterId: 'ch-1',
      content: 'Bản thảo chương một cũ',
      savedAt: 1700000000000,
    });
    const mock = createMockLocalStorage({
      initial: { [DRAFT_RESCUE_STORAGE_KEY]: legacy },
    });

    try {
      const readV1 = readDraftRescueMap();
      assert.deepEqual(readV1, {
        'ch-1': { content: 'Bản thảo chương một cũ', savedAt: 1700000000000 },
      });

      upsertDraftRescue('ch-2', 'Bản thảo chương hai mới');

      const raw = mock.store.get(DRAFT_RESCUE_STORAGE_KEY);
      assert.ok(raw, 'Expected rescue payload to be stored');
      const parsed = JSON.parse(raw) as {
        version: number;
        drafts: Record<string, { content: string; savedAt: number }>;
      };
      assert.equal(parsed.version, 2);
      assert.equal(parsed.drafts['ch-1']?.content, 'Bản thảo chương một cũ');
      assert.equal(parsed.drafts['ch-1']?.savedAt, 1700000000000);
      assert.equal(parsed.drafts['ch-2']?.content, 'Bản thảo chương hai mới');
      assert.equal(typeof parsed.drafts['ch-2']?.savedAt, 'number');
    } finally {
      mock.restore();
    }
  });

  it('isolates multiple chapters on selective removal and deletes key when empty', () => {
    const mock = createMockLocalStorage();
    try {
      upsertDraftRescue('ch-1', 'Nội dung 1');
      upsertDraftRescue('ch-2', 'Nội dung 2');

      removeDraftRescue('ch-1');
      const afterFirst = readDraftRescueMap();
      assert.equal('ch-1' in afterFirst, false);
      assert.equal(afterFirst['ch-2']?.content, 'Nội dung 2');
      assert.ok(mock.store.has(DRAFT_RESCUE_STORAGE_KEY));

      removeDraftRescue('ch-2');
      assert.equal(mock.store.has(DRAFT_RESCUE_STORAGE_KEY), false);
      assert.deepEqual(readDraftRescueMap(), {});
    } finally {
      mock.restore();
    }
  });

  it('prunes oldest chapters on QuotaExceededError and succeeds for active chapter', () => {
    const seed = JSON.stringify({
      version: 2,
      drafts: {
        'ch-old-1': { content: 'A'.repeat(200), savedAt: 100 },
        'ch-old-2': { content: 'B'.repeat(200), savedAt: 200 },
        'ch-recent': { content: 'C'.repeat(50), savedAt: 300 },
      },
    });
    const mock = createMockLocalStorage({
      initial: { [DRAFT_RESCUE_STORAGE_KEY]: seed },
      shouldThrowQuota: (_key, value) => {
        const parsed = JSON.parse(value) as { drafts: Record<string, unknown> };
        return 'ch-old-1' in parsed.drafts || 'ch-old-2' in parsed.drafts;
      },
    });

    try {
      upsertDraftRescue('ch-active', 'Bản thảo đang gõ');
      const result = readDraftRescueMap();
      assert.equal('ch-old-1' in result, false);
      assert.equal('ch-old-2' in result, false);
      assert.equal(result['ch-recent']?.content, 'C'.repeat(50));
      assert.equal(result['ch-active']?.content, 'Bản thảo đang gõ');
      assert.ok(mock.getWriteAttempts() >= 3);
    } finally {
      mock.restore();
    }
  });

  it('recovers newer draft, updates word_count & bridge_excerpt, saves and clears rescue entry', async () => {
    const rescueContent = 'Đây là bản thảo cứu hộ mới hơn với nhiều từ hơn bản cũ.';
    const mock = createMockLocalStorage({
      initial: {
        [DRAFT_RESCUE_STORAGE_KEY]: JSON.stringify({
          version: 2,
          drafts: {
            'ch-1': { content: rescueContent, savedAt: 1000 },
            'ch-other-project': { content: 'Chương thuộc dự án khác', savedAt: 1500 },
          },
        }),
      },
    });

    try {
      const saved: ChapterRecord[] = [];
      const queued: ChapterRecord[] = [];
      const adapter = {
        saveChapter: async (ch: ChapterRecord) => {
          saved.push(ch);
        },
      } as unknown as StorageAdapter;

      const loaded = [makeTestChapter('ch-1', 'Bản cũ')];
      const recovered = recoverChaptersFromRescue(loaded, adapter, (ch) => queued.push(ch));

      assert.equal(recovered[0].human_final_draft, rescueContent);
      assert.equal(recovered[0].word_count, countWords(rescueContent));
      assert.equal(recovered[0].bridge_excerpt, computeBridgeExcerpt(rescueContent));
      assert.equal(saved.length, 1);
      assert.equal(saved[0].human_final_draft, rescueContent);

      await new Promise<void>((resolve) => setImmediate(resolve));

      assert.equal(queued.length, 0);
      const afterMap = readDraftRescueMap();
      assert.equal('ch-1' in afterMap, false);
      assert.equal(afterMap['ch-other-project']?.content, 'Chương thuộc dự án khác');
    } finally {
      mock.restore();
    }
  });

  it('drops matching rescue entry without calling saveChapter', () => {
    const content = 'Nội dung đã lưu đầy đủ';
    const mock = createMockLocalStorage({
      initial: {
        [DRAFT_RESCUE_STORAGE_KEY]: JSON.stringify({
          version: 2,
          drafts: {
            'ch-same': { content, savedAt: 2000 },
          },
        }),
      },
    });

    try {
      let saveCalls = 0;
      const adapter = {
        saveChapter: async () => {
          saveCalls += 1;
        },
      } as unknown as StorageAdapter;

      const loaded = [makeTestChapter('ch-same', content)];
      const result = recoverChaptersFromRescue(loaded, adapter, () => {});
      assert.equal(result[0].human_final_draft, content);
      assert.equal(saveCalls, 0);
      assert.equal(mock.store.has(DRAFT_RESCUE_STORAGE_KEY), false);
    } finally {
      mock.restore();
    }
  });

  it('queues pending save and retains rescue entry when adapter.saveChapter rejects', async () => {
    const mock = createMockLocalStorage({
      initial: {
        [DRAFT_RESCUE_STORAGE_KEY]: JSON.stringify({
          version: 2,
          drafts: {
            'ch-fail': { content: 'Nội dung chưa kịp lưu', savedAt: 3000 },
          },
        }),
      },
    });

    try {
      const queued: ChapterRecord[] = [];
      const adapter = {
        saveChapter: async () => {
          throw new Error('Network offline');
        },
      } as unknown as StorageAdapter;

      const loaded = [makeTestChapter('ch-fail', 'Bản cũ')];
      const recovered = recoverChaptersFromRescue(loaded, adapter, (ch) => queued.push(ch));
      assert.equal(recovered[0].human_final_draft, 'Nội dung chưa kịp lưu');

      await new Promise<void>((resolve) => setImmediate(resolve));

      assert.equal(queued.length, 1);
      assert.equal(queued[0].id, 'ch-fail');
      assert.equal(queued[0].human_final_draft, 'Nội dung chưa kịp lưu');
      assert.equal(readDraftRescueMap()['ch-fail']?.content, 'Nội dung chưa kịp lưu');
    } finally {
      mock.restore();
    }
  });
});

describe('useFreeChat persistence & quota recovery', () => {
  it('sanitizeMessagesForStorage removes empty streaming placeholders, clears isStreaming, and caps at MAX_MESSAGES_PER_PROJECT', () => {
    const emptyStreaming: FreeChatMessage = {
      id: 'm-empty-stream',
      role: 'assistant',
      text: '   ',
      isStreaming: true,
      createdAt: '2026-01-01T00:00:00Z',
    };
    const partialStreaming: FreeChatMessage = {
      id: 'm-partial-stream',
      role: 'assistant',
      text: 'Đang viết dở...',
      isStreaming: true,
      createdAt: '2026-01-01T00:00:01Z',
    };
    const errorStreaming: FreeChatMessage = {
      id: 'm-error-stream',
      role: 'assistant',
      text: '',
      error: 'Timeout',
      isStreaming: true,
      createdAt: '2026-01-01T00:00:02Z',
    };

    const many: FreeChatMessage[] = Array.from({ length: MAX_MESSAGES_PER_PROJECT + 5 }, (_, i) => ({
      id: `m-${i}`,
      role: i % 2 === 0 ? 'user' : 'assistant',
      text: `Tin nhắn ${i}`,
      createdAt: `2026-01-01T00:01:${String(i).padStart(2, '0')}Z`,
    }));

    const sanitized = sanitizeMessagesForStorage([
      emptyStreaming,
      partialStreaming,
      errorStreaming,
      ...many,
    ]);

    assert.equal(sanitized.length, MAX_MESSAGES_PER_PROJECT);
    assert.equal(sanitized.some((m) => m.id === 'm-empty-stream'), false);
    assert.equal(sanitized[0].id, 'm-5');
    assert.equal(sanitized[sanitized.length - 1].id, `m-${MAX_MESSAGES_PER_PROJECT + 4}`);

    const sanitizedSmall = sanitizeMessagesForStorage([emptyStreaming, partialStreaming, errorStreaming]);
    assert.equal(sanitizedSmall.length, 2);
    assert.equal(sanitizedSmall[0].id, 'm-partial-stream');
    assert.equal(sanitizedSmall[0].isStreaming, false);
    assert.equal(sanitizedSmall[1].id, 'm-error-stream');
    assert.equal(sanitizedSmall[1].isStreaming, false);
  });

  it('persists separate history and context flag per project and handles corrupted JSON safely', () => {
    const mock = createMockLocalStorage();
    try {
      const msgA: FreeChatMessage = {
        id: 'a-1',
        role: 'user',
        text: 'Hỏi ở dự án A',
        createdAt: '2026-01-01T00:00:00Z',
      };
      const msgB: FreeChatMessage = {
        id: 'b-1',
        role: 'assistant',
        text: 'Trả lời ở dự án B',
        createdAt: '2026-01-01T00:00:01Z',
      };

      writeProjectFreeChat('proj-a', true, [msgA]);
      writeProjectFreeChat('proj-b', false, [msgB]);

      const loadedA = loadProjectFreeChat('proj-a');
      const loadedB = loadProjectFreeChat('proj-b');
      assert.equal(loadedA.includeStoryContext, true);
      assert.deepEqual(loadedA.messages.map((m) => m.id), ['a-1']);
      assert.equal(loadedB.includeStoryContext, false);
      assert.deepEqual(loadedB.messages.map((m) => m.id), ['b-1']);

      // Corrupted JSON fallback
      mock.store.set(FREE_CHAT_STORAGE_KEY, '{not-valid-json');
      assert.deepEqual(readFreeChatStore(), { version: 1, byProject: {} });
      const fallback = loadProjectFreeChat('proj-a');
      assert.equal(fallback.includeStoryContext, false);
      assert.deepEqual(fallback.messages, []);
    } finally {
      mock.restore();
    }
  });

  it('prunes multiple oldest projects via while loop on QuotaExceededError before trimming active project to 10 messages', () => {
    const makeMsgs = (prefix: string, count: number): FreeChatMessage[] =>
      Array.from({ length: count }, (_, i) => ({
        id: `${prefix}-${i}`,
        role: i % 2 === 0 ? 'user' : 'assistant',
        text: `${prefix} msg ${i}`,
        createdAt: '2026-01-01T00:00:00Z',
      }));

    // Case 1: pruning two oldest projects resolves quota without trimming active project
    const initialCase1 = JSON.stringify({
      version: 1,
      byProject: {
        'proj-oldest-1': { includeStoryContext: false, messages: makeMsgs('o1', 3), updatedAt: 100 },
        'proj-oldest-2': { includeStoryContext: false, messages: makeMsgs('o2', 3), updatedAt: 200 },
        'proj-newer': { includeStoryContext: true, messages: makeMsgs('nw', 2), updatedAt: 300 },
      },
    });
    const mock1 = createMockLocalStorage({
      initial: { [FREE_CHAT_STORAGE_KEY]: initialCase1 },
      shouldThrowQuota: (_key, value) => {
        const parsed = JSON.parse(value) as { byProject: Record<string, unknown> };
        return 'proj-oldest-1' in parsed.byProject || 'proj-oldest-2' in parsed.byProject;
      },
    });

    try {
      const activeMsgs = makeMsgs('act', 15);
      writeProjectFreeChat('proj-active', true, activeMsgs);
      const storeAfter = readFreeChatStore();
      assert.equal('proj-oldest-1' in storeAfter.byProject, false);
      assert.equal('proj-oldest-2' in storeAfter.byProject, false);
      assert.equal('proj-newer' in storeAfter.byProject, true);
      assert.equal(storeAfter.byProject['proj-active']?.messages.length, 15);
      assert.ok(mock1.getWriteAttempts() >= 3);
    } finally {
      mock1.restore();
    }

    // Case 2: even after all other projects are pruned, still full -> trims active project to last 10 messages
    const initialCase2 = JSON.stringify({
      version: 1,
      byProject: {
        'proj-other': { includeStoryContext: false, messages: makeMsgs('ot', 2), updatedAt: 100 },
      },
    });
    const mock2 = createMockLocalStorage({
      initial: { [FREE_CHAT_STORAGE_KEY]: initialCase2 },
      shouldThrowQuota: (_key, value) => {
        const parsed = JSON.parse(value) as {
          byProject: Record<string, { messages: FreeChatMessage[] }>;
        };
        return (
          'proj-other' in parsed.byProject ||
          (parsed.byProject['proj-active']?.messages.length ?? 0) > 10
        );
      },
    });

    try {
      const activeMsgs = makeMsgs('trim', 16);
      writeProjectFreeChat('proj-active', false, activeMsgs);
      const storeAfter = readFreeChatStore();
      assert.equal('proj-other' in storeAfter.byProject, false);
      assert.equal(storeAfter.byProject['proj-active']?.messages.length, 10);
      assert.equal(storeAfter.byProject['proj-active']?.messages[0].id, 'trim-6');
      assert.equal(storeAfter.byProject['proj-active']?.messages[9].id, 'trim-15');
    } finally {
      mock2.restore();
    }
  });
});

describe('editorHelpers word goal & chapter premise merge', () => {
  it('computes word goal status across empty, below, optimal, and over thresholds', () => {
    const empty = getWordGoalStatus(0);
    assert.equal(empty.state, 'empty');
    assert.equal(empty.progressPct, 0);
    assert.equal(empty.minMarkerPct, 75);
    assert.equal(empty.remainingToMin, 1500);
    assert.equal(empty.overMaxBy, 0);
    assert.equal(empty.label, 'Mục tiêu 1.500–2.000 chữ');

    const below = getWordGoalStatus(1200);
    assert.equal(below.state, 'below');
    assert.equal(below.progressPct, 60);
    assert.equal(below.minMarkerPct, 75);
    assert.equal(below.remainingToMin, 300);
    assert.equal(below.overMaxBy, 0);
    assert.equal(below.label, 'Còn 300 chữ đạt mốc');

    const optimalMin = getWordGoalStatus(1500);
    assert.equal(optimalMin.state, 'optimal');
    assert.equal(optimalMin.progressPct, 75);
    assert.equal(optimalMin.label, 'Đạt chuẩn đăng');

    const optimalMax = getWordGoalStatus(2000);
    assert.equal(optimalMax.state, 'optimal');
    assert.equal(optimalMax.progressPct, 100);
    assert.equal(optimalMax.label, 'Đạt chuẩn đăng');

    const over = getWordGoalStatus(2350);
    assert.equal(over.state, 'over');
    assert.equal(over.progressPct, 100);
    assert.equal(over.overMaxBy, 350);
    assert.equal(over.label, 'Vượt +350 chữ');
  });

  it('merges and replaces chapter premise safely without duplicating default placeholder', () => {
    assert.equal(mergeChapterPremise('', '  Ý tưởng mới  ', 'append'), 'Ý tưởng mới');
    assert.equal(
      mergeChapterPremise(DEFAULT_CHAPTER_PREMISE, 'Xung đột ở phủ thành chủ.', 'append'),
      'Xung đột ở phủ thành chủ.',
    );
    assert.equal(
      mergeChapterPremise('Mở đầu tại bến đò.', 'Cao trào lộ thân phận.', 'append'),
      'Mở đầu tại bến đò.\n\nCao trào lộ thân phận.',
    );
    assert.equal(
      mergeChapterPremise('Nội dung cũ.', 'Nội dung thay thế.', 'replace'),
      'Nội dung thay thế.',
    );
    assert.equal(
      mergeChapterPremise('Giữ nguyên premise cũ.', '   ', 'append'),
      'Giữ nguyên premise cũ.',
    );
    assert.equal(
      mergeChapterPremise('Giữ nguyên premise cũ.', '   ', 'replace'),
      'Giữ nguyên premise cũ.',
    );
  });
});

describe('Regression tests: 5 core data & pipeline audit fixes', () => {
  const makeTestSettings = () => ({
    storageMode: 'local' as const,
    routingMode: 'global' as const,
    aiProvider: 'deepseek' as const,
    geminiModel: 'gemini-helium' as const,
    deepseekModel: 'deepseek-flash' as const,
    thinkingLevel: 'off' as const,
    executionMode: 'client' as const,
    pipelineMode: 'scene_by_scene' as const,
    checkpoint1PauseEnabled: false,
    fogOfWarEnabled: true,
    explicitGeminiCacheEnabled: false,
    explicitCacheTtlMinutes: 45,
    stepModelMatrix: {},
    supabase: { url: '', anonKey: '' },
    driveBridge: { bridgeUrl: '', bridgeSecret: '', folderId: '' },
    theme: 'dark' as const,
    readerFont: 'serif' as const,
    readerFontSize: 18 as const,
  });

  it('step7_lockin prioritizes chapter.human_final_draft over priorStepOutputs.step3_draft and verifies quotes on human edits', async () => {
    const seed = cloneSeed();
    const rawStep3Draft = 'Ryan đứng im trong căn hầm cũ kỹ và không nói gì.';
    const authorEditedDraft = 'Ryan rút chiếc nhẫn đồng đen ra khỏi túi áo và đặt lên bàn đá lạnh.';
    const editedChapter = {
      ...seed.chapters[0],
      human_final_draft: authorEditedDraft,
      ai_clean_draft: rawStep3Draft,
    };

    const compiled = compileThreeLayerContext({
      project: seed.projects[0],
      ruleDocs: seed.rule_docs,
      codexEntries: seed.codex_entries,
      knowledgeMatrix: seed.knowledge_matrix,
      rpgState: seed.rpg_state[0] ?? null,
      activeArc: seed.arc_outlines[0] ?? null,
      chapter: editedChapter,
      allChapters: [editedChapter, ...seed.chapters.slice(1)],
      stepKey: 'step7_lockin',
      fogOfWarEnabled: true,
      priorStepOutputs: { step3_draft: rawStep3Draft },
    });

    assert.ok(
      compiled.sharedContextPrefix.includes(authorEditedDraft),
      'step7_lockin sharedContextPrefix must include human_final_draft',
    );
    assert.ok(
      !compiled.sharedContextPrefix.includes(rawStep3Draft),
      'step7_lockin sharedContextPrefix must not fall back to stale step3_draft when human_final_draft exists',
    );

    const run = createPipelineRun(seed.projects[0].id, editedChapter.chapter_num, 'scene_by_scene');
    run.checkpoint_data.step_outputs.step3_draft = rawStep3Draft;
    const mockAdapter = {
      savePipelineRun: async () => undefined,
    } as unknown as StorageAdapter;

    const lockinJson = JSON.stringify({
      summary_short: 'Ryan lấy nhẫn đồng đen.',
      no_repeat_checklist: 'Đã đặt nhẫn lên bàn.',
      rpg_delta: {},
      codex_updates: [
        {
          code: 'CHAR_RYAN',
          action: 'update',
          current_state: 'Đặt nhẫn đồng đen lên bàn đá',
          evidence_quote: 'đặt lên bàn đá lạnh',
        },
      ],
      knowledge_updates: [],
      foreshadowing_updates: [],
      arc_03_marks: [],
      milestone_alerts: [],
    });

    const updated = await commitExternalStepOutput(run, 'step7_lockin', lockinJson, {
      adapter: mockAdapter,
      project: seed.projects[0],
      settings: makeTestSettings(),
      ruleDocs: seed.rule_docs,
      codexEntries: seed.codex_entries,
      knowledgeMatrix: seed.knowledge_matrix,
      rpgState: seed.rpg_state[0] ?? null,
      activeArc: seed.arc_outlines[0] ?? null,
      chapter: editedChapter,
      allChapters: [editedChapter, ...seed.chapters.slice(1)],
    });

    assert.equal(updated.checkpoint_data.lockin_delta?.codex_updates.length, 1);
    assert.equal(updated.checkpoint_data.lockin_delta?.codex_updates[0].verified_in_draft, true);
    assert.ok(updated.checkpoint_data.lockin_delta?.bridge_excerpt.includes('bàn đá lạnh'));
  });

  it('step3_draft rerun resets scene_drafts when already completed or all scenes drafted, and clears stale pre_patch_spans', async () => {
    const seed = cloneSeed();
    const originalFetch = globalThis.fetch;
    let callCount = 0;

    globalThis.fetch = (async () => {
      callCount += 1;
      return new Response(
        JSON.stringify({
          text: `Bản thảo mới cảnh ${callCount}.`,
          usage: { input_tokens: 10, cached_tokens: 0, output_tokens: 5 },
          cache_mode: 'none',
          est_cost_usd: 0,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    try {
      const mockAdapter = {
        savePipelineRun: async () => undefined,
        saveChapter: async () => undefined,
      } as unknown as StorageAdapter;

      const run = createPipelineRun(seed.projects[0].id, seed.chapters[0].chapter_num, 'scene_by_scene');
      run.checkpoint_data.step_statuses.step3_draft = 'completed';
      run.checkpoint_data.scene_drafts = {
        1: 'Cảnh 1 cũ.',
        2: 'Cảnh 2 cũ.',
      };
      run.checkpoint_data.pre_patch_draft = 'Bản cũ trước vá.';
      run.checkpoint_data.pre_patch_spans = [
        {
          id: 'old-span',
          source: 'tier1_00d',
          ruleCode: '00d.01',
          before: 'cũ',
          after: 'mới',
          start: 0,
          end: 2,
          undone: false,
        },
      ];
      run.checkpoint_data.outline_spec = {
        chapter_goal: 'Chạy lại toàn bộ bước 3',
        guardrails: [],
        chapter_laws: [],
        scenes: [
          {
            scene_no: 1,
            tone_key: 'tone_1',
            pov_code: 'CHAR_RYAN',
            codex_codes: ['CHAR_RYAN'],
            law_codes: [],
            beats: [{ speed: 'Trọng tâm', text: 'Beat 1' }],
            scene_end_hook: 'H1',
          },
          {
            scene_no: 2,
            tone_key: 'tone_2',
            pov_code: 'CHAR_RYAN',
            codex_codes: ['CHAR_RYAN'],
            law_codes: [],
            beats: [{ speed: 'Vừa', text: 'Beat 2' }],
            scene_end_hook: 'H2',
          },
        ],
      };

      const res = await executePipelineStep(run, 'step3_draft', {
        adapter: mockAdapter,
        project: seed.projects[0],
        settings: makeTestSettings(),
        ruleDocs: seed.rule_docs,
        codexEntries: seed.codex_entries,
        knowledgeMatrix: seed.knowledge_matrix,
        rpgState: seed.rpg_state[0] ?? null,
        activeArc: seed.arc_outlines[0] ?? null,
        chapter: seed.chapters[0],
        allChapters: seed.chapters,
      });

      assert.equal(callCount, 2, 'must re-invoke AI for both scenes when step3_draft was completed');
      assert.equal(res.run.checkpoint_data.scene_drafts?.[1], 'Bản thảo mới cảnh 1.');
      assert.equal(res.run.checkpoint_data.scene_drafts?.[2], 'Bản thảo mới cảnh 2.');
      assert.equal(res.outputText, 'Bản thảo mới cảnh 1.\n\nBản thảo mới cảnh 2.');
      assert.equal(res.run.checkpoint_data.pre_patch_draft, undefined);
      assert.deepEqual(res.run.checkpoint_data.pre_patch_spans, []);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('step4_logic_audit rerun does not accumulate duplicate pre_patch_spans', async () => {
    const seed = cloneSeed();
    const originalFetch = globalThis.fetch;

    globalThis.fetch = (async () => {
      return new Response(
        JSON.stringify({
          text: '{"logic_cards":[],"style_cards":[]}',
          usage: { input_tokens: 10, cached_tokens: 0, output_tokens: 5 },
          cache_mode: 'none',
          est_cost_usd: 0,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    try {
      const mockAdapter = {
        savePipelineRun: async () => undefined,
        saveChapter: async () => undefined,
      } as unknown as StorageAdapter;

      const ruleDocsWithHardFix = [
        ...seed.rule_docs.filter((d) => d.doc_key !== '00d'),
        {
          id: 'r-00d-regress',
          project_id: seed.projects[0].id,
          doc_key: '00d' as const,
          title: '00d Regression',
          content_md: 'Thay từ cấm.',
          structured_json: [
            {
              id: 'rule-hard-1',
              code: '00d.99',
              label: 'Cấm từ thử nghiệm',
              pattern: 'hít một hơi thật sâu',
              flags: 'gi',
              severity: 'error' as const,
              note: 'Thay bằng hít sâu.',
              replacements: ['hít sâu'],
            },
          ],
          updated_at: '',
        },
      ];

      const run = createPipelineRun(seed.projects[0].id, seed.chapters[0].chapter_num, 'scene_by_scene');
      run.checkpoint_data.step_outputs.step3_draft = 'Ryan hít một hơi thật sâu rồi bước vào phòng.';
      run.checkpoint_data.pre_patch_spans = [
        {
          id: 'stale-span',
          source: 'tier1_00d',
          ruleCode: '00d.01',
          before: 'stale',
          after: 'fresh',
          start: 0,
          end: 5,
          undone: false,
        },
      ];

      const res = await executePipelineStep(run, 'step4_logic_audit', {
        adapter: mockAdapter,
        project: seed.projects[0],
        settings: makeTestSettings(),
        ruleDocs: ruleDocsWithHardFix,
        codexEntries: seed.codex_entries,
        knowledgeMatrix: seed.knowledge_matrix,
        rpgState: seed.rpg_state[0] ?? null,
        activeArc: seed.arc_outlines[0] ?? null,
        chapter: seed.chapters[0],
        allChapters: seed.chapters,
      });

      assert.equal(res.run.checkpoint_data.pre_patch_spans?.length, 1);
      assert.equal(res.run.checkpoint_data.pre_patch_spans?.[0].ruleCode, '00d.99');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('removeProjectFreeChat removes only the target project and clears localStorage key when empty', () => {
    const originalStorage = globalThis.localStorage;
    const map = new Map<string, string>();
    const mockStorage = {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => {
        map.set(k, v);
      },
      removeItem: (k: string) => {
        map.delete(k);
      },
      clear: () => {
        map.clear();
      },
      key: (i: number) => Array.from(map.keys())[i] ?? null,
      get length() {
        return map.size;
      },
    } as Storage;

    globalThis.localStorage = mockStorage;
    try {
      const msgA: FreeChatMessage = {
        id: 'm1',
        role: 'user',
        text: 'Tin dự án A',
        createdAt: '2026-01-01T00:00:00.000Z',
      };
      const msgB: FreeChatMessage = {
        id: 'm2',
        role: 'user',
        text: 'Tin dự án B',
        createdAt: '2026-01-01T00:00:00.000Z',
      };
      writeProjectFreeChat('proj_a', false, [msgA]);
      writeProjectFreeChat('proj_b', true, [msgB]);

      removeProjectFreeChat('proj_a');
      const afterFirst = readFreeChatStore();
      assert.equal(afterFirst.byProject['proj_a'], undefined);
      assert.equal(afterFirst.byProject['proj_b']?.messages[0]?.text, 'Tin dự án B');
      assert.ok(mockStorage.getItem(FREE_CHAT_STORAGE_KEY) !== null);

      removeProjectFreeChat('proj_b');
      assert.equal(mockStorage.getItem(FREE_CHAT_STORAGE_KEY), null);
    } finally {
      globalThis.localStorage = originalStorage;
    }
  });
});

describe('useFreeChat resolveRetryTarget', () => {
  it('locates the preceding user prompt, removes only the failed assistant bubble, and returns priorHistory before that prompt', () => {
    const messages: FreeChatMessage[] = [
      { id: 'u1', role: 'user', text: 'Câu hỏi 1', createdAt: '2026-01-01T00:00:00.000Z' },
      { id: 'a1', role: 'assistant', text: 'Trả lời 1', createdAt: '2026-01-01T00:00:01.000Z' },
      { id: 'u2', role: 'user', text: '  Câu hỏi 2 bị lỗi  ', createdAt: '2026-01-01T00:00:02.000Z' },
      {
        id: 'a2_err',
        role: 'assistant',
        text: '',
        error: 'Lỗi mạng tạm thời',
        createdAt: '2026-01-01T00:00:03.000Z',
      },
    ];

    const target = resolveRetryTarget(messages, 'a2_err');
    assert.ok(target !== null);
    assert.equal(target.prompt, 'Câu hỏi 2 bị lỗi');
    assert.deepEqual(
      target.priorHistory.map((m) => m.id),
      ['u1', 'a1'],
    );
    assert.deepEqual(
      target.cleanedMessages.map((m) => m.id),
      ['u1', 'a1', 'u2'],
    );
  });

  it('returns null when failedAssistantId is missing or has no preceding user message', () => {
    const messages: FreeChatMessage[] = [
      {
        id: 'a0_err',
        role: 'assistant',
        text: '',
        error: 'Lỗi không có user phía trước',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ];

    assert.equal(resolveRetryTarget(messages, 'not_found'), null);
    assert.equal(resolveRetryTarget(messages, 'a0_err'), null);
  });
});

describe('editorHelpers Find & Replace utilities', () => {
  it('finds Vietnamese and regex-special literal occurrences with and without case sensitivity', () => {
    const sample = 'Ánh đèn [mờ] chiếu vào ánh đèn [MỜ] trên phố *(đêm)*.';
    const insensitive = findTextOccurrences(sample, 'ánh đèn [mờ]', { caseSensitive: false });
    assert.equal(insensitive.length, 2);
    assert.equal(sample.slice(insensitive[0].start, insensitive[0].end), 'Ánh đèn [mờ]');
    assert.equal(sample.slice(insensitive[1].start, insensitive[1].end), 'ánh đèn [MỜ]');

    const sensitive = findTextOccurrences(sample, 'ánh đèn [MỜ]', { caseSensitive: true });
    assert.equal(sensitive.length, 1);
    assert.equal(sample.slice(sensitive[0].start, sensitive[0].end), 'ánh đèn [MỜ]');

    const special = findTextOccurrences(sample, '*(đêm)*');
    assert.equal(special.length, 1);
    assert.deepEqual(findTextOccurrences(sample, ''), []);
  });

  it('replaces only the targeted occurrence using replaceOccurrenceAt', () => {
    const text = 'An nhìn An rồi mỉm cười.';
    const matches = findTextOccurrences(text, 'An');
    assert.equal(matches.length, 2);
    const updated = replaceOccurrenceAt(text, matches[1], 'Bình');
    assert.equal(updated, 'An nhìn Bình rồi mỉm cười.');
    assert.equal(replaceOccurrenceAt(text, { start: -1, end: 2 }, 'X'), text);
  });

  it('replaces all occurrences safely in a single pass when replacement contains query', () => {
    const text = 'An gọi An bên hiên nhà.';
    const res = replaceAllOccurrences(text, 'An', 'An Nhiên');
    assert.equal(res.count, 2);
    assert.equal(res.text, 'An Nhiên gọi An Nhiên bên hiên nhà.');
  });
});

describe('Step 4A: pricing SSOT & optimized computeCodexMentions', () => {
  it('estimateStepCostUsd matches estimateProxyCostUsd identically for Gemini and DeepSeek models', () => {
    const cases: Array<{
      provider: 'gemini' | 'deepseek';
      model: string;
      inputTokens: number;
      outputTokens: number;
      cachedTokens: number;
    }> = [
      { provider: 'gemini', model: 'gemini-helium', inputTokens: 12000, outputTokens: 2500, cachedTokens: 8000 },
      { provider: 'gemini', model: 'gemini-3.5-flash-lite', inputTokens: 9000, outputTokens: 1200, cachedTokens: 6000 },
      { provider: 'deepseek', model: 'deepseek-flash', inputTokens: 15000, outputTokens: 3000, cachedTokens: 12000 },
      { provider: 'deepseek', model: 'deepseek-v4-pro', inputTokens: 10000, outputTokens: 4000, cachedTokens: 7000 },
    ];

    for (const c of cases) {
      assert.equal(
        estimateStepCostUsd(c),
        estimateProxyCostUsd(c.provider, c.model, c.inputTokens, c.outputTokens, c.cachedTokens),
        `Mismatch for ${c.provider}/${c.model}`,
      );
    }
  });

  it('computeCodexMentions respects exclude_terms, case_sensitive, Vietnamese boundaries, and sorts descending over 250 chapters', () => {
    const seed = cloneSeed();
    const baseChapter = seed.chapters[0];
    const entry = {
      ...seed.codex_entries[0],
      code: 'CHAR_AN',
      name: 'An',
      aliases: ['Tiểu An'],
      metadata: {
        case_sensitive: true,
        exclude_terms: ['An ninh', 'Tiểu An giả'],
      },
    };

    const chapters = Array.from({ length: 250 }, (_, i) => {
      const num = i + 1;
      let text = 'Bối cảnh bình yên tại bến cảng không có nhân vật cần tìm.';
      if (num === 5) text = 'Lực lượng An ninh tuần tra qua bến cảng.';
      if (num === 10) text = 'Cái tên an viết thường hay Anh đều không khớp.';
      if (num === 25) text = 'Hắn gặp Tiểu An giả trong ngõ tối.';
      if (num === 40) text = 'Thư ký An bước vào phòng họp.';
      if (num === 120) text = 'Tin đồn về Tiểu An lan khắp phố.';
      if (num === 240) text = 'Hồ sơ ghi mã char_an rõ ràng.';
      return {
        ...baseChapter,
        id: `ch_${num}`,
        chapter_num: num,
        title: `Chương ${num}`,
        human_final_draft: text,
      };
    });

    const report = computeCodexMentions(entry, chapters, 250);
    assert.equal(report.totalChapters, 3);
    assert.equal(report.lastChapterNum, 240);
    assert.equal(report.chaptersSinceLast, 10);
    assert.deepEqual(
      report.chapterList.map((c) => c.chapterNum),
      [240, 120, 40],
    );
  });
});

describe('Phase 1: multi-project isolation, lint toggles & lock-in hardening', () => {
  it('runTier1Lint respects enableSystemBracketLint=false while keeping backticks and 00d rules', () => {
    const rules = makeSyntheticRules();
    const text = 'Anh `đánh` kỹ năng hỏa cầu cấp 5 (20/100) [mất 2 canh giờ] và hít một hơi thật sâu.';

    const strictReport = runTier1Lint(text, rules, undefined, { enableSystemBracketLint: true });
    assert.ok(strictReport.matches.some((m) => m.ruleId === 'fmt_backtick'));
    assert.ok(strictReport.matches.some((m) => m.ruleId === 'fmt_lilith_unit'));
    assert.ok(strictReport.matches.some((m) => m.ruleId === 'fmt_cap5'));
    assert.ok(strictReport.matches.some((m) => m.ruleCode === '00d.01'));

    const relaxedReport = runTier1Lint(text, rules, undefined, { enableSystemBracketLint: false });
    assert.ok(relaxedReport.matches.some((m) => m.ruleId === 'fmt_backtick'));
    assert.ok(relaxedReport.matches.some((m) => m.ruleCode === '00d.01'));
    assert.ok(!relaxedReport.matches.some((m) => m.ruleId === 'fmt_lilith_unit'));
    assert.ok(!relaxedReport.matches.some((m) => m.ruleId === 'fmt_cap5'));
    assert.ok(!relaxedReport.matches.some((m) => m.ruleId === 'fmt_cap6'));
  });

  it('compileThreeLayerContext omits RPG block from sharedContextPrefix when enableRpgTracking is false', () => {
    const seed = cloneSeed();
    const projectNoRpg = {
      ...seed.projects[0],
      settings: {
        ...seed.projects[0].settings,
        enableRpgTracking: false,
      },
    };
    const activeArc = seed.arc_outlines.find((a) => a.status === 'active') ?? null;
    const ch137 = seed.chapters.find((c) => c.chapter_num === 137)!;

    const compiled = compileThreeLayerContext({
      project: projectNoRpg,
      ruleDocs: seed.rule_docs,
      codexEntries: seed.codex_entries,
      knowledgeMatrix: seed.knowledge_matrix,
      rpgState: seed.rpg_state[0] ?? null,
      activeArc,
      chapter: ch137,
      allChapters: seed.chapters,
      stepKey: 'step1_outline',
      fogOfWarEnabled: true,
    });

    assert.ok(!compiled.sharedContextPrefix.includes('CHỈ SỐ & KHO ĐỒ HIỆN TẠI'));
    assert.ok(!compiled.layer3SurgicalDynamicPayload.includes('CHỈ SỐ & KHO ĐỒ HIỆN TẠI'));
  });

  it('commitAtomicLockinDelta protects current_state, status, and rpg_state when re-locking a historical chapter', async () => {
    const seed = cloneSeed();
    const savedCodex: import('../src/types/database').CodexEntry[] = [];
    let rpgSaved = false;
    const existingEntry = {
      ...seed.codex_entries[0],
      code: 'CHAR_MC',
      status: 'active' as const,
      current_state: 'Đang ở kinh đô (Ch.140)',
      metadata: {},
    };
    const existingRpg = {
      ...seed.rpg_state[0],
      chapter_num: 140,
      stats: { ...seed.rpg_state[0].stats, str: 25 },
    };
    const oldChapter = {
      ...seed.chapters[0],
      chapter_num: 10,
      human_final_draft: 'Nhân vật chính luyện kiếm tại làng cũ và tăng sức mạnh.',
    };
    const fakeAdapter = {
      saveBackupSnapshot: async () => undefined,
      saveChapter: async () => undefined,
      saveCodexEntry: async (e: import('../src/types/database').CodexEntry) => {
        savedCodex.push(e);
      },
      saveCodexHistory: async () => undefined,
      saveKnowledgeEntry: async () => undefined,
      saveRpgState: async () => {
        rpgSaved = true;
      },
      saveArcOutline: async () => undefined,
      saveHumanEditDiff: async () => undefined,
      savePipelineRun: async () => undefined,
    } as unknown as StorageAdapter;

    const result = await commitAtomicLockinDelta(
      {
        summary_short: 'Luyện kiếm chương cũ.',
        no_repeat_checklist: '',
        bridge_excerpt: '',
        rpg_delta: { stat_changes: { str: 3 } },
        codex_updates: [
          {
            code: 'CHAR_MC',
            action: 'update',
            current_state: 'Còn ở làng cũ (Ch.10)',
          },
        ],
        knowledge_updates: [],
        foreshadowing_updates: [],
        arc_03_marks: [],
        milestone_alerts: [],
      },
      {
        adapter: fakeAdapter,
        project: {
          ...seed.projects[0],
          current_chapter: 140,
        },
        chapter: oldChapter,
        codexEntries: [existingEntry],
        knowledgeMatrix: [],
        rpgState: existingRpg,
        activeArc: null,
        settings: {} as import('../src/types/database').StudioSettings,
        ruleDocs: [],
        allChapters: [oldChapter],
      },
    );

    assert.equal(result.historicalMode, true);
    assert.equal(savedCodex.length, 1);
    assert.equal(savedCodex[0].current_state, 'Đang ở kinh đô (Ch.140)');
    assert.equal(savedCodex[0].status, 'active');
    const progs = getCodexProgressions(savedCodex[0]);
    assert.ok(progs.some((p) => p.chapter_num === 10 && p.note === 'Còn ở làng cũ (Ch.10)'));
    assert.equal(rpgSaved, false);
    assert.equal(result.updatedRpg?.stats.str, 25);
  });

  it('verifyAndNormalizeLockinDelta and createDefaultLockinSelection verify evidence quotes for rpg_delta and arc_03_marks', () => {
    const draft = 'Nhân vật chính nhặt được thanh kiếm bạc dưới gốc cây cổ thụ. Đội khảo sát rời bến.';
    const delta: LockinDelta = {
      summary_short: 'Nhặt kiếm bạc.',
      no_repeat_checklist: '',
      bridge_excerpt: '',
      rpg_delta: {
        stat_changes: { str: 2 },
        evidence_quotes: ['Câu AI bịa đặt không hề có trong bản thảo'],
      },
      codex_updates: [],
      knowledge_updates: [],
      foreshadowing_updates: [],
      arc_03_marks: [
        {
          cluster_id: 'Cụm 1',
          new_status: '[ĐÃ XONG]',
          evidence_quote: 'nhặt được thanh kiếm bạc dưới gốc cây',
        },
        {
          cluster_id: 'Cụm 2',
          new_status: '[ĐÃ XONG]',
          evidence_quote: 'Cụm từ không tồn tại trong chương',
        },
      ],
      milestone_alerts: [],
    };

    const verified = verifyAndNormalizeLockinDelta(delta, draft, [], []);
    assert.equal(verified.rpg_delta.verified_in_draft, false);
    assert.equal(verified.arc_03_marks[0].verified_in_draft, true);
    assert.equal(verified.arc_03_marks[1].verified_in_draft, false);

    const sel = createDefaultLockinSelection(verified);
    assert.equal(sel.includeRpg, false);
    assert.deepEqual(sel.arcMarkIndices, [0]);
  });
});

describe('Phase 2: universal import, 60+ arcs, 140+ chapters & coverage check', () => {
  it('classifyDriveFileName classifies chapters, numbered 04..99 arcs, and prefixed Vietnamese arcs', () => {
    assert.deepEqual(classifyDriveFileName('Chương 140.txt'), {
      docType: 'chapter',
      suggestedKey: 'ch_140',
    });
    assert.deepEqual(classifyDriveFileName('Ch.12 - Test.md'), {
      docType: 'chapter',
      suggestedKey: 'ch_12',
    });
    assert.deepEqual(classifyDriveFileName('Chương 15 - Bước 3 tiến quân.md'), {
      docType: 'chapter',
      suggestedKey: 'ch_15',
    });
    assert.deepEqual(classifyDriveFileName('04. Chặng mới.md'), {
      docType: 'arc_outline',
      suggestedKey: '04.',
    });
    assert.deepEqual(classifyDriveFileName('Arc 15 - Bắc Hải.md'), {
      docType: 'arc_outline',
      suggestedKey: 'ARC_15',
    });
    assert.deepEqual(classifyDriveFileName('Quyển 2 - Đại cương.md'), {
      docType: 'arc_outline',
      suggestedKey: 'ARC_2',
    });
  });

  it('parseChaptersFromSingleText splits multi-chapter files and extracts single chapter numbers from filename', () => {
    const merged = [
      'Chương 1: Khởi đầu',
      'Nội dung chương một rất ngắn.',
      '',
      '## Chương 2: Hành trình',
      'Nội dung chương hai tiếp nối hành trình dài.',
      '',
      'Ch.3 - Cao trào',
      'Nội dung chương ba bùng nổ.',
    ].join('\n');

    const split = parseChaptersFromSingleText(merged, 'gop.txt');
    assert.equal(split.length, 3);
    assert.equal(split[0].chapter_num, 1);
    assert.equal(split[0].title, 'Khởi đầu');
    assert.ok(!split[0].content.includes('Chương 1'));
    assert.equal(split[1].chapter_num, 2);
    assert.equal(split[1].title, 'Hành trình');
    assert.equal(split[2].chapter_num, 3);
    assert.equal(split[2].title, 'Cao trào');

    const single = parseChaptersFromSingleText('Một đoạn văn xuôi thuần.', 'Ch.137 - Kiểm toán.md');
    assert.equal(single.length, 1);
    assert.equal(single[0].chapter_num, 137);
    assert.equal(single[0].title, 'Kiểm toán');
  });

  it('parseChaptersFromFiles detects duplicates and diffChapterImport separates create vs update', () => {
    const parsed = parseChaptersFromFiles([
      { name: 'Ch.10 - Bản cũ.txt', content: 'Chương 10: Bản cũ\nNội dung A.' },
      { name: 'Ch.10 - Bản mới.txt', content: 'Chương 10: Bản mới\nNội dung B dài hơn.' },
      { name: 'Ch.11 - Tiếp nối.txt', content: 'Nội dung chương 11.' },
    ]);
    assert.deepEqual(parsed.duplicateNums, [10]);
    assert.equal(parsed.chapters.length, 2);
    assert.equal(parsed.chapters[0].title, 'Bản mới');

    const existing = [
      {
        ...cloneSeed().chapters[0],
        id: 'existing-ch10',
        chapter_num: 10,
        title: 'Bản cũ',
        human_final_draft: 'Nội dung A.',
        word_count: 3,
      },
    ];
    const diff = diffChapterImport(parsed.chapters, existing);
    assert.equal(diff.toUpdate.length, 1);
    assert.equal(diff.toUpdate[0].existingId, 'existing-ch10');
    assert.equal(diff.toCreate.length, 1);
    assert.equal(diff.toCreate[0].chapter_num, 11);
    assert.equal(diff.unchangedCount, 0);
  });

  it('analyzeImportCoverage flags low coverage when >=120 words yield 0 extracted items', () => {
    const longText = Array.from({ length: 140 }, (_, i) => `từ${i}`).join(' ');
    const report = analyzeImportCoverage(longText, 0, 'codex_01');
    assert.equal(report.status, 'low');
    assert.equal(report.suggestAiFallback, true);
    assert.ok(report.wordCount >= 120);

    const okReport = analyzeImportCoverage(longText, 5, 'codex_01');
    assert.equal(okReport.status, 'good');
    assert.equal(okReport.suggestAiFallback, false);
  });

  it('readBatchDriveDocs auto-chunks 45 fileIds into batches of <=18 in apps_script mode', async () => {
    const batchSizes: number[] = [];
    const progressCalls: Array<[number, number]> = [];
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? '{}')) as { fileIds?: string[] };
      const ids = body.fileIds ?? [];
      batchSizes.push(ids.length);
      return new Response(
        JSON.stringify({
          ok: true,
          count: ids.length,
          errors: [],
          docs: ids.map((id) => ({
            fileId: id,
            name: `Chương ${id.replace(/\D/g, '') || 1}.md`,
            mimeType: 'text/markdown',
            isGoogleDoc: false,
            docType: 'other',
            updatedAt: '2026-12-30T00:00:00.000Z',
            markdown: `Nội dung ${id}`,
          })),
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    try {
      const ids = Array.from({ length: 45 }, (_, i) => `file_${i + 1}`);
      const res = await readBatchDriveDocs(
        {
          mode: 'apps_script',
          bridgeUrl: 'https://script.google.com/macros/s/test/exec',
          bridgeSecret: 'secret',
          folderId: '',
        },
        ids,
        (done, total) => progressCalls.push([done, total]),
      );

      assert.deepEqual(batchSizes, [18, 18, 9]);
      assert.ok(batchSizes.every((s) => s <= 18));
      assert.equal(res.count, 45);
      assert.equal(res.docs.length, 45);
      assert.deepEqual(progressCalls, [
        [18, 45],
        [36, 45],
        [45, 45],
      ]);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('parseV2ArcMarkdown preserves custom Era labels like Quyển 4 instead of forcing Kỷ Nguyên I', () => {
    const md = [
      '# 12.1 Hành trình Bắc Hải',
      'Era: Quyển 4',
      'MapMode: CHANGE_MAP',
      '',
      '## III. Cụm diễn biến',
      '- Cụm 1: Rời cảng.',
    ].join('\n');

    const parsed = parseV2ArcMarkdown(md);
    assert.equal(parsed.era, 'Quyển 4');
    assert.equal(parsed.map_mode, 'CHANGE_MAP');
    assert.equal(parsed.arc_code, '12.1');
  });
});

describe('cleanMarkdown utilities', () => {
  it('unescapeDriveMarkdown cleans PUA control chars, escapes, and hidden allow-in-tone comments while preserving Vietnamese diacritics', () => {
    const raw =
      '\uFEFF\uE002\\# Tiêu đề tiếng Việt có dấu \\(bản gốc\\)\n\\* Mục \\[1\\] \\- dấu chấm\\. <!-- allow-in-tone: khẽ cười -->';
    const cleaned = unescapeDriveMarkdown(raw);
    assert.ok(!cleaned.includes('\uFEFF'));
    assert.ok(!cleaned.includes('\uE002'));
    assert.ok(!cleaned.includes('allow-in-tone'));
    assert.ok(cleaned.includes('# Tiêu đề tiếng Việt có dấu (bản gốc)'));
    assert.ok(cleaned.includes('* Mục [1] - dấu chấm.'));
  });

  it('parseInlineRuns handles bold, italic, code, identifiers, and strips stray unmatched markers', () => {
    const runs = parseInlineRuns('Dùng **chữ đậm**, *chữ nghiêng*, `skill_draft` và dấu * thừa');
    assert.deepEqual(
      runs.map((r) => [r.type, r.value]),
      [
        ['text', 'Dùng '],
        ['bold', 'chữ đậm'],
        ['text', ', '],
        ['italic', 'chữ nghiêng'],
        ['text', ', '],
        ['code', 'skill_draft'],
        ['text', ' và dấu  thừa'],
      ],
    );
  });

  it('parseMarkdownToSections builds TOC, nested lists, escaped-pipe tables, blockquotes, and hides allow-in-tone comments', () => {
    const md = [
      '# 00a. Luật Viết',
      'Đoạn mở đầu với **quy tắc** rõ ràng.',
      '',
      '**I. RÀO CHẮN CỨNG**',
      '- Ý chính 1',
      '  - Ý phụ 1.1',
      '> Trích dẫn quan trọng',
      '<!-- allow-in-tone: thử nghiệm -->',
      '',
      '## Bảng Thay Thế',
      '| Cụm gốc | Gợi ý |',
      '| --- | --- |',
      '| A \\| B | C \\| D |',
      '',
      '---',
    ].join('\n');

    const parsed = parseMarkdownToSections(md);
    assert.equal(parsed.toc.length, 3);
    assert.equal(parsed.toc[0].title, '00a. Luật Viết');
    assert.equal(parsed.toc[1].title, 'I. RÀO CHẮN CỨNG');
    assert.equal(parsed.toc[2].title, 'Bảng Thay Thế');

    const sec1 = parsed.sections[1];
    assert.ok(sec1.blocks.some((b) => b.type === 'list' && b.items.length === 2 && b.items[1].indent === 1));
    assert.ok(sec1.blocks.some((b) => b.type === 'blockquote'));
    // Technical comment is hidden from rendered blocks but preserved in rawLines
    assert.ok(sec1.rawLines.some((l) => l.includes('allow-in-tone')));
    assert.ok(
      !JSON.stringify(sec1.blocks).includes('allow-in-tone'),
    );

    const sec2 = parsed.sections[2];
    const table = sec2.blocks.find((b) => b.type === 'table');
    assert.ok(table && table.type === 'table');
    assert.equal(table.rows.length, 1);
    assert.equal(table.rows[0][0].map((r) => r.value).join(''), 'A | B');
    assert.equal(table.rows[0][1].map((r) => r.value).join(''), 'C | D');
    assert.ok(sec2.blocks.some((b) => b.type === 'divider'));
  });

  it('replaceSectionLines updates only the targeted middle section and preserves every untouched line byte-for-byte', () => {
    const original = [
      '# Mục 1',
      'Giữ nguyên dòng 1.',
      '# Mục 2',
      'Nội dung cũ mục 2.',
      '<!-- allow-in-tone: giữ lại -->',
      '# Mục 3',
      'Giữ nguyên dòng cuối.',
    ].join('\n');

    const parsed = parseMarkdownToSections(original);
    const mid = parsed.sections[1];
    const next = replaceSectionLines(
      original,
      mid.startLine,
      mid.endLine,
      '# Mục 2 (đã sửa)\nDòng mới mục 2.\n<!-- allow-in-tone: giữ lại -->',
    );

    const expected = [
      '# Mục 1',
      'Giữ nguyên dòng 1.',
      '# Mục 2 (đã sửa)',
      'Dòng mới mục 2.',
      '<!-- allow-in-tone: giữ lại -->',
      '# Mục 3',
      'Giữ nguyên dòng cuối.',
    ].join('\n');

    assert.equal(next, expected);
  });

  it('stripMarkdownToPlainText outputs clean plain text without Markdown symbols', () => {
    const md = '# Tiêu đề\nĐoạn có **đậm**, *nghiêng*, `mã` và \\*ký hiệu\\*.\n<!-- allow-in-tone: ẩn -->';
    const plain = stripMarkdownToPlainText(md);
    assert.ok(!plain.includes('#'));
    assert.ok(!plain.includes('*'));
    assert.ok(!plain.includes('`'));
    assert.ok(!plain.includes('allow-in-tone'));
    assert.ok(plain.includes('Tiêu đề'));
    assert.ok(plain.includes('Đoạn có đậm, nghiêng, mã và ký hiệu.'));
  });

  it('parseInlineRuns handles inline code backticks nested inside bold text without raw backticks', () => {
    const runs = parseInlineRuns('**Trích nguyên văn `chapter_laws` (NEO LUẬT CHƯƠNG):**');
    assert.ok(!runs.some((r) => r.value.includes('`')));
    assert.deepEqual(
      runs.map((r) => [r.type, r.value, Boolean(r.bold)]),
      [
        ['bold', 'Trích nguyên văn ', false],
        ['code', 'chapter_laws', true],
        ['bold', ' (NEO LUẬT CHƯƠNG):', false],
      ],
    );
  });
});

describe('Phase 5: globalSearchEngine', () => {
  const emptyParsedArc = {
    sec1_foreshadowing: '',
    sec2_char_delta: '',
    sec3_beat_clusters: [],
    sec4_map_and_laws: [],
  };

  it('searchInProjectData scans chapters, arcs, and codex while respecting caseSensitive and targets', () => {
    const chapters: ChapterRecord[] = [
      {
        id: 'ch1',
        project_id: 'p1',
        arc_code: '01.',
        chapter_num: 2,
        title: 'Gặp Ryan',
        status: 'drafting',
        ai_clean_draft: '',
        human_final_draft: 'ryan bước vào quán rượu cùng Ryan.',
        summary_short: '',
        no_repeat_checklist: '',
        bridge_excerpt: '',
        word_count: 7,
        delta_log: [],
        outline_json: { pov_code: '', tone: 'tone_1' as const, premise: '', cliffhanger_goal: '', scene_cards: [] },
        scenes_json: [],
        locked_at: null,
      },
      {
        id: 'ch0',
        project_id: 'p1',
        arc_code: '01.',
        chapter_num: 1,
        title: 'Khởi đầu',
        status: 'drafting',
        ai_clean_draft: '',
        human_final_draft: 'Ryan rời làng.',
        summary_short: '',
        no_repeat_checklist: '',
        bridge_excerpt: '',
        word_count: 3,
        delta_log: [],
        outline_json: { pov_code: '', tone: 'tone_1' as const, premise: '', cliffhanger_goal: '', scene_cards: [] },
        scenes_json: [],
        locked_at: null,
      },
    ];
    const arcs: ArcOutlineRecord[] = [
      {
        id: 'a1',
        project_id: 'p1',
        arc_code: '01.',
        title: 'Đại cương Ryan',
        era: 'Kỷ Nguyên I',
        map_mode: 'SAME_MAP',
        status: 'active',
        raw_md: '# 01. Ryan\nRyan điều tra.',
        parsed_sections: emptyParsedArc,
        updated_at: '',
      },
    ];
    const codex = [
      {
        id: 'c1',
        project_id: 'p1',
        code: 'CHAR_RYAN',
        category: 'character' as const,
        name: 'Ryan',
        aliases: [],
        status: 'active' as const,
        one_line_index: 'Nhân vật chính Ryan',
        public_layer: '',
        secret_layer: '',
        voice_speech: '',
        current_state: '',
        metadata: {},
        updated_at: '',
      },
    ];

    const allHits = searchInProjectData({
      projectId: 'p1',
      projectTitle: 'Truyện A',
      query: 'Ryan',
      caseSensitive: false,
      targets: ['chapters', 'arcs', 'codex'],
      chapters,
      arcs,
      codexEntries: codex,
    });
    assert.equal(allHits.length, 4);
    assert.equal(allHits[0].chapterNum, 1); // sorted ascending
    assert.equal(allHits[1].chapterNum, 2);
    assert.equal(allHits[1].matchCount, 3); // title + 2 in body

    const sensitiveChaptersOnly = searchInProjectData({
      projectId: 'p1',
      projectTitle: 'Truyện A',
      query: 'Ryan',
      caseSensitive: true,
      targets: ['chapters'],
      chapters,
      arcs,
      codexEntries: codex,
    });
    assert.equal(sensitiveChaptersOnly.length, 2);
    assert.equal(sensitiveChaptersOnly[1].matchCount, 2); // ignores lowercase "ryan"
  });

  it('applyReplaceOnProjectData replaces only selectedKeys, captures pre_global_replace backup, and updates derived fields', async () => {
    const savedChapters: ChapterRecord[] = [];
    const savedArcs: ArcOutlineRecord[] = [];
    const savedBackups: Array<{ trigger_reason: string; project_id: string }> = [];

    const mockAdapter = {
      mode: 'local',
      saveChapter: async (ch: ChapterRecord) => {
        savedChapters.push(ch);
      },
      saveArcOutline: async (arc: ArcOutlineRecord) => {
        savedArcs.push(arc);
      },
      saveCodexEntry: async () => {},
      saveBackupSnapshot: async (snap: { trigger_reason: string; project_id: string }) => {
        savedBackups.push(snap);
      },
      getBackupSnapshots: async () => [],
      deleteBackupSnapshot: async () => {},
    } as unknown as StorageAdapter;

    const project = {
      id: 'p1',
      title: 'Truyện Test',
      current_chapter: 2,
      current_inworld_date: '',
      status: 'active' as const,
      settings: {},
      created_at: '',
      updated_at: '',
    };

    const chapters: ChapterRecord[] = [
      {
        id: 'ch1',
        project_id: 'p1',
        arc_code: '01.',
        chapter_num: 1,
        title: 'Biệt hiệu Cũ',
        status: 'drafting',
        ai_clean_draft: '',
        human_final_draft: 'Lâm Minh bước tới. Lâm Minh gật đầu.',
        summary_short: '',
        no_repeat_checklist: '',
        bridge_excerpt: '',
        word_count: 8,
        delta_log: [],
        outline_json: { pov_code: '', tone: 'tone_1' as const, premise: '', cliffhanger_goal: '', scene_cards: [] },
        scenes_json: [],
        locked_at: null,
      },
      {
        id: 'ch2',
        project_id: 'p1',
        arc_code: '01.',
        chapter_num: 2,
        title: 'Không đổi',
        status: 'drafting',
        ai_clean_draft: '',
        human_final_draft: 'Lâm Minh đứng ngoài cửa.',
        summary_short: '',
        no_repeat_checklist: '',
        bridge_excerpt: '',
        word_count: 5,
        delta_log: [],
        outline_json: { pov_code: '', tone: 'tone_1' as const, premise: '', cliffhanger_goal: '', scene_cards: [] },
        scenes_json: [],
        locked_at: null,
      },
    ];

    const arcs: ArcOutlineRecord[] = [
      {
        id: 'a1',
        project_id: 'p1',
        arc_code: '01.',
        title: 'Chặng 1',
        era: 'Kỷ Nguyên I',
        map_mode: 'SAME_MAP',
        status: 'active',
        raw_md: '# 01. Chặng 1\n## II. Biến động nhân vật\n- Lâm Minh: Khởi đầu hành trình.',
        parsed_sections: emptyParsedArc,
        updated_at: '',
      },
    ];

    const selectedKeys = new Set<string>(['p1:chapter:ch1', 'p1:arc:a1']);
    const res = await applyReplaceOnProjectData({
      adapter: mockAdapter,
      project,
      query: 'Lâm Minh',
      replacement: 'Trần Thiên Vũ',
      caseSensitive: false,
      selectedKeys,
      chapters,
      arcs,
      codexEntries: [],
      knowledgeMatrix: [],
      rpgStates: [],
      activeArc: arcs[0],
      activeChapter: chapters[0],
    });

    assert.equal(savedBackups.length, 1);
    assert.equal(savedBackups[0].trigger_reason, 'pre_global_replace');
    assert.equal(savedBackups[0].project_id, 'p1');
    assert.equal(res.updatedCount, 2);
    assert.equal(res.totalReplacements, 3);
    assert.equal(savedChapters.length, 1); // ch2 untouched
    assert.ok(savedChapters[0].human_final_draft.includes('Trần Thiên Vũ'));
    assert.equal(savedChapters[0].word_count, countWords(savedChapters[0].human_final_draft));
    assert.equal(
      savedChapters[0].bridge_excerpt,
      computeBridgeExcerpt(savedChapters[0].human_final_draft),
    );
    assert.equal(res.updatedChapters[1].human_final_draft, 'Lâm Minh đứng ngoài cửa.');
    assert.equal(savedArcs.length, 1);
    assert.ok(savedArcs[0].raw_md.includes('Trần Thiên Vũ'));
  });

  it('searchAcrossProjects separates results accurately by projectId', async () => {
    const projects = [
      { id: 'pA', title: 'Bộ A', current_chapter: 1, current_inworld_date: '', status: 'active' as const, settings: {}, created_at: '', updated_at: '' },
      { id: 'pB', title: 'Bộ B', current_chapter: 1, current_inworld_date: '', status: 'active' as const, settings: {}, created_at: '', updated_at: '' },
    ];
    const mockAdapter = {
      getChapters: async (pid: string): Promise<ChapterRecord[]> =>
        pid === 'pB'
          ? [
              {
                id: 'b1',
                project_id: 'pB',
                arc_code: '01.',
                chapter_num: 5,
                title: 'Đêm Huyết Nguyệt',
                status: 'drafting',
                ai_clean_draft: '',
                human_final_draft: 'Huyết Nguyệt treo cao.',
                summary_short: '',
                no_repeat_checklist: '',
                bridge_excerpt: '',
                word_count: 4,
                delta_log: [],
        outline_json: { pov_code: '', tone: 'tone_1' as const, premise: '', cliffhanger_goal: '', scene_cards: [] },
        scenes_json: [],
        locked_at: null,
              },
            ]
          : [],
      getArcOutlines: async () => [],
      getCodexEntries: async () => [],
    } as unknown as StorageAdapter;

    const groups = await searchAcrossProjects({
      adapter: mockAdapter,
      projects,
      activeProjectId: 'pA',
      activeData: {
        chapters: [
          {
            id: 'a1',
            project_id: 'pA',
            arc_code: '01.',
            chapter_num: 1,
            title: 'Khởi đầu',
            status: 'drafting',
            ai_clean_draft: '',
            human_final_draft: 'Truyền thuyết Huyết Nguyệt.',
            summary_short: '',
            no_repeat_checklist: '',
            bridge_excerpt: '',
            word_count: 4,
            delta_log: [],
        outline_json: { pov_code: '', tone: 'tone_1' as const, premise: '', cliffhanger_goal: '', scene_cards: [] },
        scenes_json: [],
        locked_at: null,
          },
        ],
        arcs: [],
        codexEntries: [],
      },
      query: 'Huyết Nguyệt',
      targets: ['chapters'],
    });

    assert.equal(groups.length, 2);
    assert.equal(groups[0].projectId, 'pA');
    assert.equal(groups[0].groups[0].recordId, 'a1');
    assert.equal(groups[1].projectId, 'pB');
    assert.equal(groups[1].groups[0].recordId, 'b1');
  });
});

describe('Phase 6: Codex accuracy, Tiered Injection & Prompt Cache Optimization', () => {
  it('enables Smart Case automatically for short 1-word non-law names while honoring explicit overrides and multi-word defaults', () => {
    const baseEntry = {
      id: 'e1',
      project_id: 'p1',
      code: 'CHAR_AN',
      category: 'character' as const,
      name: 'An',
      aliases: [],
      status: 'active' as const,
      one_line_index: 'Nhân vật phụ',
      public_layer: '',
      secret_layer: '',
      voice_speech: '',
      current_state: '',
      metadata: {},
      updated_at: '',
    };

    assert.equal(getCodexScanConfig(baseEntry).case_sensitive, true);

    // Lowercase "an toàn" must NOT match Smart Case "An"
    const missScan = scanCodexContext({
      text: 'Đường đi rất an toàn.',
      codexEntries: [baseEntry],
      includeLaws: false,
    });
    assert.equal(missScan.matchedEntities.length, 0);

    // Capitalized "An bước vào" MUST match
    const hitScan = scanCodexContext({
      text: 'An bước vào phòng.',
      codexEntries: [baseEntry],
      includeLaws: false,
    });
    assert.equal(hitScan.matchedEntities.length, 1);

    // Explicit case_sensitive: false overrides Smart Case
    const overrideEntry = { ...baseEntry, metadata: { case_sensitive: false } };
    assert.equal(getCodexScanConfig(overrideEntry).case_sensitive, false);
    const overrideScan = scanCodexContext({
      text: 'Đường đi rất an toàn.',
      codexEntries: [overrideEntry],
      includeLaws: false,
    });
    assert.equal(overrideScan.matchedEntities.length, 1);

    // Multi-word name defaults to false
    const multiWord = { ...baseEntry, code: 'CHAR_TRAN_MINH', name: 'Trần Minh' };
    assert.equal(getCodexScanConfig(multiWord).case_sensitive, false);
  });

  it('filters common Vietnamese stop phrases out of LAW_* aliases parsed from 00b', () => {
    const md00b = [
      '# 00b. Sổ Luật Nền',
      '## IV. TẦNG A',
      '- **Thời Gian & Hiệu Quả (Tối Đa):** Mỗi **Trận Bàn** duy trì hiệu quả tối đa trong phạm vi 5 mét; lưu ý nguyên tắc trạng thái.',
    ].join('\n');

    const items = parse00bMarkdownToLawItems(md00b);
    assert.ok(items.length >= 1);
    const allAliasesLower = items.flatMap((it) => it.aliases.map((a) => a.toLowerCase()));
    assert.ok(!allAliasesLower.includes('thời gian'));
    assert.ok(!allAliasesLower.includes('hiệu quả'));
    assert.ok(!allAliasesLower.includes('tối đa'));
    assert.ok(!allAliasesLower.includes('phạm vi'));
    assert.ok(!allAliasesLower.includes('trạng thái'));
    assert.ok(allAliasesLower.some((a) => a.includes('trận bàn')));
  });

  it('hides private_notes from AI prompts, filters unmatched dormant entries in Step 1, compacts linked 1-hop cards in Step 3, and orders Step 3 Append-Only', () => {
    const seed = cloneSeed();
    const secretAuthorNote = 'GHI_CHU_RIENG_TUYET_MAT_KHONG_GUI_AI_999';
    const codex = [
      {
        ...seed.codex_entries[0],
        metadata: {
          ...(seed.codex_entries[0].metadata ?? {}),
          private_notes: secretAuthorNote,
          linked_codes: ['LOC_SECRET_TOWER'],
        },
      },
      {
        id: 'loc-linked',
        project_id: seed.projects[0].id,
        code: 'LOC_SECRET_TOWER',
        category: 'location' as const,
        name: 'Tháp Cổ Phía Tây',
        aliases: ['Tháp Cổ'],
        status: 'active' as const,
        one_line_index: 'Tháp đá bỏ hoang',
        public_layer: 'Đây là mô tả Public rất dài không nên nạp nguyên văn cho thẻ 1-hop liên kết phụ.',
        secret_layer: '',
        voice_speech: '',
        current_state: 'Đang phong tỏa',
        metadata: {},
        updated_at: '',
      },
      {
        id: 'char-dormant',
        project_id: seed.projects[0].id,
        code: 'CHAR_DORMANT_XYZ',
        category: 'character' as const,
        name: 'Bóng Ma Khuất Tuyến',
        aliases: [],
        status: 'dormant' as const,
        one_line_index: 'Nhân vật ngủ đông không liên quan',
        public_layer: 'Không xuất hiện',
        secret_layer: '',
        voice_speech: '',
        current_state: 'Ở xa',
        metadata: {},
        updated_at: '',
      },
    ];

    const step1 = compileThreeLayerContext({
      project: seed.projects[0],
      ruleDocs: seed.rule_docs,
      codexEntries: codex,
      knowledgeMatrix: seed.knowledge_matrix,
      rpgState: seed.rpg_state[0] ?? null,
      activeArc: seed.arc_outlines[0] ?? null,
      chapter: seed.chapters[0],
      allChapters: seed.chapters,
      stepKey: 'step1_outline',
      fogOfWarEnabled: true,
    });
    assert.ok(!step1.fullPromptText.includes(secretAuthorNote));
    assert.ok(!step1.layer3SurgicalDynamicPayload.includes('CHAR_DORMANT_XYZ'));

    const outlineSpec: OutlineSpec = {
      chapter_goal: 'Khám phá',
      guardrails: [],
      chapter_laws: [],
      scenes: [
        {
          scene_no: 1,
          tone_key: 'tone_1',
          pov_code: codex[0].code,
          codex_codes: [codex[0].code],
          law_codes: [],
          beats: [{ speed: 'Trọng tâm', text: 'Nhân vật chính quan sát căn phòng.' }],
          scene_end_hook: 'Nghe tiếng động.',
        },
        {
          scene_no: 2,
          tone_key: 'tone_1',
          pov_code: codex[0].code,
          codex_codes: [codex[0].code],
          law_codes: [],
          beats: [{ speed: 'Vừa', text: 'Bước ra hành lang.' }],
          scene_end_hook: 'Cửa bật mở.',
        },
      ],
    };

    const prevCh: ChapterRecord = {
      ...seed.chapters[0],
      id: 'ch-prev',
      chapter_num: seed.chapters[0].chapter_num - 1,
      no_repeat_checklist: 'Không tả lại cảnh mưa.',
      bridge_excerpt: 'Đoạn nối cuối chương trước rất ngắn.',
    };
    const currCh: ChapterRecord = {
      ...seed.chapters[0],
      scenes_json: [],
    };

    const scene1 = compileThreeLayerContext({
      project: seed.projects[0],
      ruleDocs: seed.rule_docs,
      codexEntries: codex,
      knowledgeMatrix: seed.knowledge_matrix,
      rpgState: seed.rpg_state[0] ?? null,
      activeArc: seed.arc_outlines[0] ?? null,
      chapter: currCh,
      allChapters: [prevCh, currCh],
      stepKey: 'step3_draft',
      fogOfWarEnabled: true,
      outlineSpec,
      mode: 'scene_by_scene',
      sceneNo: 1,
    });

    assert.ok(!scene1.fullPromptText.includes(secretAuthorNote));
    // Linked 1-hop card must be Compact (no full Public paragraph)
    assert.ok(scene1.layer3SurgicalDynamicPayload.includes('Liên kết 1-hop'));
    assert.ok(!scene1.layer3SurgicalDynamicPayload.includes('không nên nạp nguyên văn cho thẻ 1-hop'));

    const scene2 = compileThreeLayerContext({
      project: seed.projects[0],
      ruleDocs: seed.rule_docs,
      codexEntries: codex,
      knowledgeMatrix: seed.knowledge_matrix,
      rpgState: seed.rpg_state[0] ?? null,
      activeArc: seed.arc_outlines[0] ?? null,
      chapter: currCh,
      allChapters: [prevCh, currCh],
      stepKey: 'step3_draft',
      fogOfWarEnabled: true,
      outlineSpec,
      mode: 'scene_by_scene',
      sceneNo: 2,
      sceneDrafts: { 1: 'Nội dung cảnh 1 đã hoàn tất.' },
    });

    // Append-Only: Scene 2 starts with the exact stable chapter prefix of Scene 1
    const markerIdx1 = scene1.layer3SurgicalDynamicPayload.indexOf('=== MỤC TIÊU HIỆN TẠI');
    const stablePrefix1 = scene1.layer3SurgicalDynamicPayload.slice(0, markerIdx1);
    assert.ok(stablePrefix1.length > 0);
    assert.ok(scene2.layer3SurgicalDynamicPayload.startsWith(stablePrefix1));
    // Prior scene text appears BEFORE Scene 2's variable SURGICAL SCENE CODEX
    const priorIdx = scene2.layer3SurgicalDynamicPayload.indexOf('[Cảnh 1 đã viết]');
    const codexIdx = scene2.layer3SurgicalDynamicPayload.indexOf('--- SURGICAL SCENE CODEX');
    assert.ok(priorIdx > 0 && codexIdx > priorIdx);
  });

  it('analyzeMatrixCacheContinuity detects unified vs mixed per-stage model matrices', () => {
    const unifiedRes = analyzeMatrixCacheContinuity({
      routingMode: 'per_stage',
      aiProvider: 'deepseek',
      geminiModel: 'gemini-helium',
      deepseekModel: 'deepseek-flash',
      thinkingLevel: 'low',
      stepModelMatrix: DEEPSEEK_OPTIMAL_MATRIX,
    } as never);
    assert.equal(unifiedRes.unified, true);
    assert.equal(unifiedRes.warning, null);

    const mixedRes = analyzeMatrixCacheContinuity({
      routingMode: 'per_stage',
      aiProvider: 'gemini',
      geminiModel: 'gemini-helium',
      deepseekModel: 'deepseek-flash',
      thinkingLevel: 'low',
      stepModelMatrix: {
        ...DEEPSEEK_OPTIMAL_MATRIX,
        step3_draft: { provider: 'gemini', model: 'gemini-helium', thinking: 'high' },
      },
    } as never);
    assert.equal(mixedRes.unified, false);
    assert.ok(mixedRes.distinctSlots.length >= 2);
    assert.ok(mixedRes.warning?.includes('đứt bộ nhớ đệm'));
  });

  it('executeAIProxy Gemini non-stream uses generateContent endpoint and parses candidates + cachedContentTokenCount', async () => {
    let calledUrl = '';
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async (url: string | URL | Request) => {
      calledUrl = String(url);
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  { text: 'Suy nghĩ nội bộ', thought: true },
                  { text: 'Câu trả lời sạch.' },
                ],
              },
            },
          ],
          usageMetadata: {
            promptTokenCount: 1200,
            candidatesTokenCount: 150,
            cachedContentTokenCount: 900,
            totalTokenCount: 1350,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    try {
      const res = await executeAIProxy(
        {
          provider: 'gemini',
          model: 'gemini-helium',
          thinkingLevel: 'medium',
          layer1FrozenPrefix: 'LUAT 00A',
          prompt: 'Viết thử 1 câu.',
          stream: false,
        },
        { GEMINI_API_KEY: 'dummy-key' },
      );
      assert.equal(res.status, 200);
      assert.ok(calledUrl.includes('/v1beta/models/gemini-helium:generateContent'));
      assert.ok(!calledUrl.includes('/interactions'));

      const body = (await res.json()) as {
        text: string;
        thinking?: string;
        telemetry: { cachedTokens: number; cacheHit: boolean; cacheMode: string };
      };
      assert.equal(body.text, 'Câu trả lời sạch.');
      assert.equal(body.thinking, 'Suy nghĩ nội bộ');
      assert.equal(body.telemetry.cachedTokens, 900);
      assert.equal(body.telemetry.cacheHit, true);
      assert.equal(body.telemetry.cacheMode, 'implicit');
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});

describe('Phase 7: 4-Provider Backend Parity (OpenAI & Anthropic), Caching & Slot Resolution', () => {
  it('executeAIProxy routes openai non-stream and SSE stream with prompt_cache_key and openai_auto cache telemetry', async () => {
    const origFetch = globalThis.fetch;
    let calledUrl = '';
    let calledBody: Record<string, unknown> = {};

    globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
      calledUrl = String(url);
      calledBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      if (calledBody.stream) {
        const sse = [
          'data: {"choices":[{"delta":{"content":"Xin chào "}}]}',
          'data: {"choices":[{"delta":{"content":"OpenAI."}}]}',
          'data: {"usage":{"prompt_tokens":1000,"completion_tokens":20,"total_tokens":1020,"prompt_tokens_details":{"cached_tokens":800}}}',
          'data: [DONE]',
          '',
        ].join('\n\n');
        return new Response(sse, {
          status: 200,
          headers: { 'Content-Type': 'text/event-stream' },
        });
      }
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: 'Phản hồi OpenAI.' } }],
          usage: {
            prompt_tokens: 500,
            completion_tokens: 30,
            total_tokens: 530,
            prompt_tokens_details: { cached_tokens: 400 },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    try {
      const nonStreamRes = await executeAIProxy(
        {
          provider: 'openai',
          model: 'gpt-5.4',
          thinkingLevel: 'medium',
          layer1FrozenPrefix: 'LUAT 00A',
          prompt: 'Thử OpenAI non-stream.',
          prefixCacheKey: 'proj-1-00a',
          stream: false,
        },
        { OPENAI_API_KEY: 'sk-test-openai' },
      );
      assert.equal(nonStreamRes.status, 200);
      assert.equal(calledUrl, 'https://api.openai.com/v1/chat/completions');
      assert.equal(calledBody.prompt_cache_key, 'proj-1-00a');
      const nonStreamBody = (await nonStreamRes.json()) as {
        text: string;
        telemetry: { provider: string; cachedTokens: number; cacheMode: string; cacheHit: boolean };
      };
      assert.equal(nonStreamBody.text, 'Phản hồi OpenAI.');
      assert.equal(nonStreamBody.telemetry.provider, 'openai');
      assert.equal(nonStreamBody.telemetry.cachedTokens, 400);
      assert.equal(nonStreamBody.telemetry.cacheMode, 'openai_auto');
      assert.equal(nonStreamBody.telemetry.cacheHit, true);

      const streamRes = await executeAIProxy(
        {
          provider: 'openai',
          model: 'gpt-5-mini',
          thinkingLevel: 'low',
          layer1FrozenPrefix: 'LUAT 00A',
          prompt: 'Thử OpenAI stream.',
          prefixCacheKey: 'proj-1-00a',
          stream: true,
        },
        { OPENAI_API_KEY: 'sk-test-openai' },
      );
      assert.equal(streamRes.status, 200);
      const sseOut = await streamRes.text();
      assert.ok(sseOut.includes('"type":"text","delta":"Xin chào "'));
      assert.ok(sseOut.includes('"text":"Xin chào OpenAI."'));
      assert.ok(sseOut.includes('"cacheMode":"openai_auto"'));
      assert.ok(sseOut.includes('"cachedTokens":800'));
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('executeAIProxy routes anthropic non-stream and SSE stream with ephemeral cache_control and thinking_delta', async () => {
    const origFetch = globalThis.fetch;
    let calledUrl = '';
    let calledHeaders: Record<string, string> = {};
    let calledBody: Record<string, unknown> = {};

    globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
      calledUrl = String(url);
      calledHeaders = (init?.headers ?? {}) as Record<string, string>;
      calledBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      if (calledBody.stream) {
        const sse = [
          'data: {"type":"message_start","message":{"usage":{"input_tokens":200,"cache_read_input_tokens":1500,"output_tokens":0}}}',
          'data: {"type":"content_block_delta","delta":{"type":"thinking_delta","thinking":"Phân tích nhanh."}}',
          'data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"Văn xuôi Claude."}}',
          'data: {"type":"message_delta","usage":{"output_tokens":45}}',
          '',
        ].join('\n\n');
        return new Response(sse, {
          status: 200,
          headers: { 'Content-Type': 'text/event-stream' },
        });
      }
      return new Response(
        JSON.stringify({
          content: [
            { type: 'thinking', thinking: 'Đang nghĩ.' },
            { type: 'text', text: 'Kết quả Claude.' },
          ],
          usage: {
            input_tokens: 150,
            cache_read_input_tokens: 1000,
            output_tokens: 60,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    try {
      const nonStreamRes = await executeAIProxy(
        {
          provider: 'anthropic',
          model: 'claude-sonnet-4-6',
          thinkingLevel: 'medium',
          layer1FrozenPrefix: 'LUAT 00A STATIC',
          prompt: 'Thử Claude non-stream.',
          stream: false,
        },
        { ANTHROPIC_API_KEY: 'sk-ant-test' },
      );
      assert.equal(nonStreamRes.status, 200);
      assert.equal(calledUrl, 'https://api.anthropic.com/v1/messages');
      assert.equal(calledHeaders['x-api-key'], 'sk-ant-test');
      assert.equal(calledHeaders['anthropic-version'], '2023-06-01');
      assert.deepEqual(calledBody.system, [
        { type: 'text', text: 'LUAT 00A STATIC', cache_control: { type: 'ephemeral' } },
      ]);
      const body = (await nonStreamRes.json()) as {
        text: string;
        thinking?: string;
        telemetry: {
          provider: string;
          inputTokens: number;
          cachedTokens: number;
          cacheMode: string;
          cacheHit: boolean;
        };
      };
      assert.equal(body.text, 'Kết quả Claude.');
      assert.equal(body.thinking, 'Đang nghĩ.');
      assert.equal(body.telemetry.provider, 'anthropic');
      assert.equal(body.telemetry.inputTokens, 1150);
      assert.equal(body.telemetry.cachedTokens, 1000);
      assert.equal(body.telemetry.cacheMode, 'anthropic_ephemeral');
      assert.equal(body.telemetry.cacheHit, true);

      const streamRes = await executeAIProxy(
        {
          provider: 'anthropic',
          model: 'claude-opus-4-6',
          thinkingLevel: 'high',
          layer1FrozenPrefix: 'LUAT 00A STATIC',
          prompt: 'Thử Claude stream.',
          stream: true,
        },
        { ANTHROPIC_API_KEY: 'sk-ant-test' },
      );
      assert.equal(streamRes.status, 200);
      const sseOut = await streamRes.text();
      assert.ok(sseOut.includes('"type":"thinking","delta":"Phân tích nhanh."'));
      assert.ok(sseOut.includes('"type":"text","delta":"Văn xuôi Claude."'));
      assert.ok(sseOut.includes('"cacheMode":"anthropic_ephemeral"'));
      assert.ok(sseOut.includes('"cachedTokens":1500'));
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('sanitizeCustomModelId, estimateProxyCostUsd, and getStepSlot handle all 4 providers safely', () => {
    assert.equal(sanitizeCustomModelId('gpt-5.4-preview', 'gpt-5.4'), 'gpt-5.4-preview');
    assert.equal(sanitizeCustomModelId('bad model / id!', 'gpt-5.4'), 'gpt-5.4');
    assert.equal(sanitizeCustomModelId('', 'claude-sonnet-4-6'), 'claude-sonnet-4-6');

    const openaiCost = estimateProxyCostUsd('openai', 'gpt-5.4', 1_000_000, 100_000, 800_000);
    assert.ok(openaiCost > 0 && openaiCost < 2.5);
    const anthropicCost = estimateProxyCostUsd(
      'anthropic',
      'claude-sonnet-4-6',
      1_000_000,
      100_000,
      900_000,
    );
    assert.ok(anthropicCost > 0 && anthropicCost < 3.0);

    const openaiSlot = getStepSlot(
      {
        storageMode: 'local',
        routingMode: 'global',
        aiProvider: 'openai',
        geminiModel: 'gemini-helium',
        deepseekModel: 'deepseek-flash',
        openaiModel: 'gpt-5-mini',
        thinkingLevel: 'low',
        executionMode: 'client',
        pipelineMode: 'scene_by_scene',
        checkpoint1PauseEnabled: true,
        fogOfWarEnabled: true,
        explicitGeminiCacheEnabled: true,
        explicitCacheTtlMinutes: 45,
        stepModelMatrix: {},
        supabase: { url: '', anonKey: '' },
        driveBridge: { bridgeUrl: '', bridgeSecret: '', folderId: '' },
        theme: 'dark',
        readerFont: 'serif',
        readerFontSize: 18,
      },
      'step1_outline',
    );
    assert.equal(openaiSlot.provider, 'openai');
    assert.equal(openaiSlot.model, 'gpt-5-mini');
  });
});

describe('lint upgrade: parser 00d, suppression, and clean delete', () => {
  it('ignores ambiguous Vietnamese single words like "câu" and preserves auto-delete arrow rules', () => {
    const md = [
      '## 2. Từ cấm văn phong',
      '- Không dùng từ "câu" lặp trong giải thích collocation, cấm "ngài", cấm "lời" sáo rỗng.',
      '- Cấm "từ" quá dài dòng và "mặt" vô hồn.',
      '### Cụm từ cấm & thay thế tùy chỉnh',
      '- "từ cấm xóa" → "" (tự động xóa bỏ)',
      '- "hít một hơi sâu" → "hãm nhịp / thở nhẹ"',
    ].join('\n');

    const rules = parse00dMarkdownToRules(md);
    const labels = rules.map((r) => r.label.toLowerCase());
    const patterns = rules.map((r) => r.pattern.toLowerCase());

    assert.ok(!patterns.some((p) => p.includes(')câu(')), 'should not ban standalone "câu"');
    assert.ok(!patterns.some((p) => p.includes(')lời(')), 'should not ban standalone "lời"');
    assert.ok(!patterns.some((p) => p.includes(')từ(')), 'should not ban standalone "từ"');
    assert.ok(!patterns.some((p) => p.includes(')mặt(')), 'should not ban standalone "mặt"');
    assert.ok(patterns.some((p) => p.includes('ngài')), 'should still capture "ngài"');

    const deleteRule = rules.find((r) => r.pattern.toLowerCase().includes('từ cấm xóa'));
    assert.ok(deleteRule, 'auto-delete rule with parenthetical note must be preserved');
    assert.deepEqual(deleteRule?.replacements, ['']);

    const replaceRule = rules.find((r) => r.pattern.toLowerCase().includes('hít một hơi sâu'));
    assert.ok(replaceRule, 'arrow rule with slash replacements must be preserved');
    assert.ok(replaceRule?.replacements && replaceRule.replacements.length >= 1);
    assert.ok(labels.length > 0);
  });

  it('suppresses matches and cliché/adjacent alerts for ignoredTerms and disabledTerms', () => {
    const rules = makeSyntheticRules();
    const text =
      'Ryan hít một hơi thật sâu rồi đột nhiên lùi lại. ' +
      'Anh khẽ gật đầu. Cô khẽ mỉm cười. Họ khẽ thở phào.';

    const baseline = runTier1Lint(text, rules);
    assert.equal(baseline.matches.length, 2);
    assert.ok(baseline.sceneClicheAlerts.some((a) => a.term === 'khẽ'));
    assert.ok((baseline.adjacentRepeatAlerts ?? []).some((a) => a.term === 'khẽ'));

    const suppressed = runTier1Lint(text, rules, undefined, {
      ignoredTerms: ['hít một hơi thật sâu'],
      disabledTerms: ['ĐỘT NHIÊN', 'khẽ'],
    });
    assert.ok(!suppressed.matches.some((m) => m.matchedText.toLowerCase() === 'hít một hơi thật sâu'));
    assert.ok(!suppressed.matches.some((m) => m.matchedText.toLowerCase() === 'đột nhiên'));
    assert.ok(!suppressed.sceneClicheAlerts.some((a) => a.term === 'khẽ'));
    assert.ok(!(suppressed.adjacentRepeatAlerts ?? []).some((a) => a.term === 'khẽ'));
  });

  it('cleans extra whitespace around empty-string deletions in applySinglePatch', () => {
    const sampleA = 'Nàng lầm bầm một câu , rồi đi';
    const startA = sampleA.indexOf('câu');
    const matchA: LintMatch = {
      id: 'm1',
      ruleId: 'r1',
      ruleCode: '00d.01',
      label: 'câu',
      matchedText: 'câu',
      start: startA,
      end: startA + 'câu'.length,
      severity: 'error',
      note: '',
      suggestions: [''],
    };
    const resA = applySinglePatch(sampleA, matchA, '');
    assert.equal(resA.patchedText, 'Nàng lầm bầm một, rồi đi');

    const sampleB = 'Hắn đứng một chỗ';
    const startB = sampleB.indexOf('một');
    const matchB: LintMatch = {
      id: 'm2',
      ruleId: 'r2',
      ruleCode: '00d.02',
      label: 'một',
      matchedText: 'một',
      start: startB,
      end: startB + 'một'.length,
      severity: 'error',
      note: '',
      suggestions: [''],
    };
    const resB = applySinglePatch(sampleB, matchB, '');
    assert.equal(resB.patchedText, 'Hắn đứng chỗ');
    assert.ok(!resB.patchedText.includes('  '));
  });
});

describe('pipeline-worker 4-provider parity', () => {
  it('forwards provider openai and anthropic with OPENAI_API_KEY / ANTHROPIC_API_KEY', async () => {
    const origFetch = globalThis.fetch;
    const seenUrls: string[] = [];
    const seenAuthHeaders: string[] = [];

    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      seenUrls.push(url);
      const headers = new Headers(init?.headers);
      seenAuthHeaders.push(headers.get('Authorization') || headers.get('x-api-key') || '');

      if (url.includes('api.openai.com')) {
        return new Response(
          JSON.stringify({
            choices: [{ message: { content: 'openai-worker-ok' } }],
            usage: { prompt_tokens: 100, completion_tokens: 20, prompt_tokens_details: { cached_tokens: 50 } },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('api.anthropic.com')) {
        return new Response(
          JSON.stringify({
            content: [{ type: 'text', text: 'anthropic-worker-ok' }],
            usage: { input_tokens: 40, cache_read_input_tokens: 60, output_tokens: 25 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response('unexpected url', { status: 500 });
    }) as typeof fetch;

    try {
      const openaiRes = await workerPost({
        request: new Request('https://example.test/api/pipeline-worker', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            runId: 'run-openai-1',
            stepNumber: 1,
            provider: 'openai',
            model: 'gpt-5-mini',
            thinkingLevel: 'max',
            prompt: 'Viết dàn ý.',
          }),
        }),
        env: { OPENAI_API_KEY: 'sk-test-openai' },
      });
      assert.equal(openaiRes.status, 200);
      const openaiJson = (await openaiRes.json()) as {
        ok: boolean;
        text: string;
        telemetry: { provider: string; cacheMode?: string };
      };
      assert.equal(openaiJson.ok, true);
      assert.equal(openaiJson.text, 'openai-worker-ok');
      assert.equal(openaiJson.telemetry.provider, 'openai');
      assert.equal(openaiJson.telemetry.cacheMode, 'openai_auto');

      const anthropicRes = await workerPost({
        request: new Request('https://example.test/api/pipeline-worker', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            runId: 'run-anthropic-1',
            stepNumber: 3,
            provider: 'anthropic',
            model: 'claude-sonnet-4-6',
            thinkingLevel: 'high',
            prompt: 'Viết cảnh 1.',
          }),
        }),
        env: { ANTHROPIC_API_KEY: 'sk-ant-test' },
      });
      assert.equal(anthropicRes.status, 200);
      const anthropicJson = (await anthropicRes.json()) as {
        ok: boolean;
        text: string;
        telemetry: { provider: string; cacheMode?: string };
      };
      assert.equal(anthropicJson.ok, true);
      assert.equal(anthropicJson.text, 'anthropic-worker-ok');
      assert.equal(anthropicJson.telemetry.provider, 'anthropic');
      assert.equal(anthropicJson.telemetry.cacheMode, 'anthropic_ephemeral');

      assert.ok(seenUrls.some((u) => u.includes('api.openai.com')));
      assert.ok(seenUrls.some((u) => u.includes('api.anthropic.com')));
      assert.ok(seenAuthHeaders.some((h) => h.includes('sk-test-openai')));
      assert.ok(seenAuthHeaders.some((h) => h.includes('sk-ant-test')));
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});

describe('Phase 1 Upgrade: new 00d/01/03 parsers & context completeness', () => {
  it('parses 00d PHẦN I/II, top-level arrows, long frequency label, and extracts semantic PHẦN II cleanly', () => {
    const md00dV2 = `
PHẦN I — DANH SÁCH TỪ CẤM & TỪ TỦ AI

1.1. Từ ngữ sai thế giới quan & xưng hô
* AI Lilith: "ký chủ" -> "chủ nhân"; "ký sinh" (chỉ Lilith) -> "dung hợp hoàn toàn với linh hồn"
* Từ thừa: "nằm chễm chệ / không nói thừa" (-> cắt bỏ)

1.2. Từ sáo & từ tủ AI
* Chỉ bắt khi lặp dày (>2 lần/cảnh hoặc sát 2 câu liền — giữ nguyên nếu rải rác tự nhiên đúng nhịp văn mẫu): lập tức, vội / vội vàng, khẽ
* Biến thể sáo: biến thể gốc "gọn" công nghiệp (nói gọn, chốt gọn), "phắt" (quay phắt, gạt phắt)

PHẦN II — 9 NGUYÊN TẮC PHÊ BÌNH HÀNH VĂN & BỐ CỤC

2.1. Giữ góc nhìn giới hạn
* Ví dụ minh họa cần tránh: "hắn ta đang thầm tính toán trong lòng" không được biến thành regex cấm cứng.

2.2. Cấm kết trailer
* Ví dụ: "Sóng gió thực sự chỉ mới bắt đầu."
`;
    const rules = parse00dMarkdownToRules(md00dV2);

    const kyChu = rules.find((r) => r.pattern.includes('ký chủ'));
    assert.ok(kyChu, 'should parse "ký chủ" -> "chủ nhân"');
    assert.deepEqual(kyChu.replacements, ['chủ nhân']);
    assert.equal(kyChu.manualOnly, undefined);
    assert.equal(kyChu.severity, 'error');
    assert.ok(kyChu.code.startsWith('00d.1.1.'), `expected 00d.1.1.* code, got ${kyChu.code}`);

    const kySinh = rules.find((r) => r.pattern.includes('ký sinh'));
    assert.ok(kySinh, 'should parse "ký sinh" (chỉ Lilith) -> ...');
    assert.equal(kySinh.manualOnly, true);
    assert.deepEqual(kySinh.replacements, ['dung hợp hoàn toàn với linh hồn']);

    const namChemChe = rules.find((r) => r.pattern.includes('nằm chễm chệ'));
    assert.ok(namChemChe, 'should parse delete-only slash variant');
    assert.deepEqual(namChemChe.replacements, ['']);

    const lapTuc = rules.find((r) => r.pattern.includes('lập tức'));
    assert.ok(lapTuc, 'should parse frequency label longer than 80 chars');
    assert.equal(lapTuc.kind, 'frequency_cliche');

    const noiGon = rules.find((r) => r.pattern.includes('nói gọn'));
    const quayPhat = rules.find((r) => r.pattern.includes('quay phắt'));
    assert.ok(noiGon, 'should expand biến thể gốc "gọn" công nghiệp');
    assert.ok(quayPhat, 'should expand "phắt" examples');

    assert.ok(
      !rules.some((r) => r.pattern.includes('hắn ta đang thầm tính toán')),
      'PHẦN II examples must NOT become hard regex rules',
    );

    const semantic = extractSemantic00dMarkdown(md00dV2);
    assert.ok(semantic.includes('2.1. Giữ góc nhìn giới hạn'));
    assert.ok(semantic.includes('2.2. Cấm kết trailer'));
    assert.ok(!semantic.includes('ký chủ'));
  });

  it('compiles B1-B4 with Lilith Giai đoạn, 03 Mục II/IV, knowledgeMatrix, 00C->vocab_hints, and B4 guardrails', () => {
    const seed = cloneSeed();
    const arcMd = `# 03. ĐẠI CƯƠNG CHẶNG 5A
## I. SỔ PHỤC BÚT
- F-010: Bí mật tháp cổ.

## II. BIẾN ĐỘNG NHÂN VẬT
* **Hầu tước Darian (Mới xuất hiện):** Chủ gia tộc phương Bắc, khẩu khí lạnh lùng ngắn gọn.

## III. ĐẠI CƯƠNG CHI TIẾT
| Cụm Nhịp | Chuỗi A -> B -> C | Kết quả & Hook | Neo & Cấm lộ |
| --- | --- | --- | --- |
| Cụm 1 [Ch.148] | A: Ryan vào Vương đô gặp Darian. | Hook: Bức thư niêm sáp đỏ. | [W1] |

## IV. TÓM TẮT BẢN ĐỒ & KHO LUẬT ĐỘC QUYỀN CHẶNG
- Vương đô Lothian — Mùa Đông lạnh giá.
- [W1] Luật vào cổng: Kiểm tra ấn tín quý tộc.
`;
    const activeArc = { ...seed.arc_outlines[0], raw_md: arcMd };
    const prevCh = {
      ...seed.chapters[0],
      chapter_num: 147,
      title: 'Rời Ravenfall',
      no_repeat_checklist: 'Đã lên xe rời cổng Bắc.',
      bridge_excerpt: 'Bánh xe gỗ lăn qua vũng băng tan dưới ánh đèn cổng thành.',
    };
    const ch148 = {
      ...seed.chapters[0],
      id: 'ch-148-test',
      chapter_num: 148,
      title: 'Cổng Vương đô',
      human_final_draft: 'Ryan bước xuống xe ngựa trước cổng Lothian.',
    };
    const km = [
      {
        id: 'km-test-1',
        project_id: seed.projects[0].id,
        secret_code: 'SEC_LILITH',
        fact_summary: 'AI Lilith ẩn trong linh hồn Ryan',
        known_by: [{ entity_code: 'CHAR_RYAN', since_chapter: 1, note: '' }],
        unknown_to: ['CHAR_JULIA'],
        hard_guardrail: true,
        updated_at: new Date().toISOString(),
      },
    ];
    const outlineWithVocab = {
      chapter_goal: 'Vào Vương đô Lothian',
      guardrails: ['Không lộ Lilith'],
      chapter_laws: ['[W1] Kiểm tra ấn tín'],
      vocab_hints: ['ấn tín', 'đại sảnh đá'],
      scenes: [
        {
          scene_no: 1,
          tone_key: 'tone_1' as const,
          pov_code: 'CHAR_RYAN',
          codex_codes: ['CHAR_RYAN'],
          law_codes: ['W1'],
          beats: [{ speed: 'Trọng tâm' as const, text: 'Ryan trình ấn tín.' }],
          scene_end_hook: 'Bức thư đỏ.',
        },
      ],
    };

    const s1 = compileThreeLayerContext({
      project: seed.projects[0],
      ruleDocs: seed.rule_docs,
      codexEntries: seed.codex_entries,
      knowledgeMatrix: km,
      rpgState: seed.rpg_state[0] ?? null,
      activeArc,
      chapter: ch148,
      allChapters: [prevCh, ch148],
      stepKey: 'step1_outline',
      fogOfWarEnabled: true,
    });
    const s2 = compileThreeLayerContext({
      project: seed.projects[0],
      ruleDocs: seed.rule_docs,
      codexEntries: seed.codex_entries,
      knowledgeMatrix: km,
      rpgState: seed.rpg_state[0] ?? null,
      activeArc,
      chapter: ch148,
      allChapters: [prevCh, ch148],
      stepKey: 'step2_outline_audit',
      fogOfWarEnabled: true,
      outlineSpec: outlineWithVocab,
    });
    const s3 = compileThreeLayerContext({
      project: seed.projects[0],
      ruleDocs: seed.rule_docs,
      codexEntries: seed.codex_entries,
      knowledgeMatrix: km,
      rpgState: seed.rpg_state[0] ?? null,
      activeArc,
      chapter: ch148,
      allChapters: [prevCh, ch148],
      stepKey: 'step3_draft',
      fogOfWarEnabled: true,
      outlineSpec: outlineWithVocab,
    });
    const s4 = compileThreeLayerContext({
      project: seed.projects[0],
      ruleDocs: seed.rule_docs,
      codexEntries: seed.codex_entries,
      knowledgeMatrix: km,
      rpgState: seed.rpg_state[0] ?? null,
      activeArc,
      chapter: ch148,
      allChapters: [prevCh, ch148],
      stepKey: 'step4_logic_audit',
      fogOfWarEnabled: true,
      outlineSpec: outlineWithVocab,
    });
    const s5 = compileThreeLayerContext({
      project: seed.projects[0],
      ruleDocs: seed.rule_docs,
      codexEntries: seed.codex_entries,
      knowledgeMatrix: km,
      rpgState: seed.rpg_state[0] ?? null,
      activeArc,
      chapter: ch148,
      allChapters: [prevCh, ch148],
      stepKey: 'step5_style_audit',
      fogOfWarEnabled: true,
      outlineSpec: outlineWithVocab,
    });
    const s7 = compileThreeLayerContext({
      project: seed.projects[0],
      ruleDocs: seed.rule_docs,
      codexEntries: seed.codex_entries,
      knowledgeMatrix: km,
      rpgState: seed.rpg_state[0] ?? null,
      activeArc,
      chapter: ch148,
      allChapters: [prevCh, ch148],
      stepKey: 'step7_lockin',
      fogOfWarEnabled: true,
      outlineSpec: outlineWithVocab,
    });

    assert.ok(s1.sharedContextPrefix.includes('Lilith Giai đoạn'));
    assert.ok(!s1.sharedContextPrefix.includes('Lilith Mốc'));
    assert.equal(s1.sharedContextPrefix, s2.sharedContextPrefix);
    assert.ok(s1.sharedContextPrefix.includes('Hầu tước Darian'));
    assert.ok(s1.sharedContextPrefix.includes('Vương đô Lothian'));
    assert.ok(s1.sharedContextPrefix.includes('SEC_LILITH'));
    assert.ok(s1.layer3SurgicalDynamicPayload.includes('[00C'));
    assert.ok(s1.layer3SurgicalDynamicPayload.includes('"vocab_hints"'));

    assert.ok(!s3.layer3SurgicalDynamicPayload.includes('[00C'));
    assert.ok(s3.layer3SurgicalDynamicPayload.includes('ấn tín, đại sảnh đá'));

    assert.equal(s4.sharedContextPrefix, s5.sharedContextPrefix);
    assert.equal(s4.sharedContextPrefix, s7.sharedContextPrefix);
    assert.ok(s4.layer3SurgicalDynamicPayload.includes('MA TRẬN NHẬN THỨC'));
    assert.ok(s4.layer3SurgicalDynamicPayload.includes('Bánh xe gỗ lăn qua vũng băng tan'));
    assert.ok(s4.layer3SurgicalDynamicPayload.includes('SEC_LILITH'));
  });

  it('parses plain-text character bullets and prefers Tài sản hiện hành cash gold in codex01Parser', () => {
    const plain01 = `# 01. HỒ SƠ NÓNG (HẾT CH.147)

## II. NHÂN VẬT CHÍNH
- Tuổi: 18
- Chức Nghiệp: Ma Đạo Sư Sơ Tam
- Đơn hàng Solkar: tổng giá trị 1.050 kim tệ trả góp 3 đợt.
- Tài sản hiện hành: 60 kim tệ tiền mặt, 9 Điểm Cống Hiến.

## III. DÀN NHÂN VẬT
### 1. Dàn nữ chính đang đồng hành
* Julia (Chính cung):
  * Định danh: Pháp sư ánh sáng tại Ravenfall.
  * Khẩu khí: Điềm tĩnh, giữ lễ nghi.
  * Trạng thái: Đồng hành cùng Ryan.
`;
    const parsed = parseHotProfile01Markdown(plain01);
    assert.equal(parsed.rpgProfile?.currency?.gold, 60);
    assert.equal(parsed.rpgProfile?.currency?.contribution, 9);
    assert.ok(
      parsed.items.some((i) => i.name.includes('Julia')),
      'should parse plain-text * Julia (Chính cung): bullet without **',
    );
  });

  it('syncs new Mục II NPCs and Mục IV W1-W5 laws in buildSection1SyncPayload without overwriting existing 01. characters', () => {
    const seed = cloneSeed();
    const arcMd = `# 03. CHẶNG 5A
## I. SỔ PHỤC BÚT
- F-020: Bức thư niêm sáp đỏ.

## II. BIẾN ĐỘNG NHÂN VẬT
* Ryan: Giữ nguyên thực lực Sơ Tam.
* Selana (Mới xuất hiện): Sứ giả Hoàng thất, khẩu khí sắc bén và ít lời.

## III. ĐẠI CƯƠNG CHI TIẾT
| Cụm Nhịp | Chuỗi | Kết quả | Neo |
| --- | --- | --- | --- |
| Cụm 1 [Ch.148] | A: Gặp Selana. | Nhận thư mời. | [W1] |

## IV. TÓM TẮT BẢN ĐỒ & KHO LUẬT ĐỘC QUYỀN CHẶNG
- [W1] Luật cổng Vương đô: Kiểm tra huy hiệu cấp B.
- [W2] Luật cấm đấu tay đôi: Nội thành cấm rút binh khí.
`;
    const parsedArc = parseV2ArcMarkdown(arcMd);
    const arcRecord = {
      ...seed.arc_outlines[0],
      arc_code: '05.1a',
      raw_md: arcMd,
      parsed_sections: parsedArc.parsed_sections,
    };
    const existingRyan = seed.codex_entries.find((c) => c.name.toLowerCase().includes('ryan'));
    const { codexToUpsert } = buildSection1SyncPayload({
      arc: arcRecord,
      projectId: seed.projects[0].id,
      existingCodex: seed.codex_entries,
      existingKnowledge: seed.knowledge_matrix,
    });

    if (existingRyan) {
      assert.ok(
        !codexToUpsert.some((c) => c.code === existingRyan.code),
        'must NOT overwrite existing Ryan character from 01.',
      );
    }
    const selana = codexToUpsert.find((c) => c.name.toLowerCase().includes('selana'));
    assert.ok(selana, 'should create new NPC Selana from Mục II');
    assert.ok(selana.voice_speech.toLowerCase().includes('khẩu khí'));

    const w1 = codexToUpsert.find((c) => c.code === 'W1' && c.category === 'mechanic_law');
    const w2 = codexToUpsert.find((c) => c.code === 'W2' && c.category === 'mechanic_law');
    assert.ok(w1, 'should sync [W1] as mechanic_law');
    assert.ok(w2, 'should sync [W2] as mechanic_law');
  });
});

describe('Phase 2 Upgrade: separated B4/B5, GU style audit & App-Native skills', () => {
  it('separates B4 (Logic-only) and B5 (00d Phần II + Full Tone GU) by default, and merges cleanly when mergedAuditMode=true', () => {
    const seed = cloneSeed();
    const ch = {
      ...seed.chapters[0],
      chapter_num: 148,
      title: 'Cổng Vương đô',
      human_final_draft: 'Ryan bước vào đại sảnh và rút tấm thẻ sắt ra đặt lên bàn đá.',
      outline_json: { ...seed.chapters[0].outline_json, tone: 'tone_1' as const },
    };
    const ruleDocs = seed.rule_docs.map((d) =>
      d.doc_key === 'tone_1'
        ? { ...d, content_md: 'Nhịp vui mộc.\nVăn mẫu\nĐOẠN VĂN MẪU GỐC TÔNG 1.' }
        : d.doc_key === '00d'
          ? {
              ...d,
              content_md:
                'PHẦN I — TỪ CẤM\n* "ký chủ" -> "chủ nhân"\n\nPHẦN II — NGUYÊN TẮC PHÊ BÌNH\n2.1. Giữ góc nhìn\n* Không tả nội cảm NPC.',
            }
          : d,
    );

    const s4Separated = compileThreeLayerContext({
      project: seed.projects[0],
      ruleDocs,
      codexEntries: seed.codex_entries,
      knowledgeMatrix: seed.knowledge_matrix,
      rpgState: seed.rpg_state[0] ?? null,
      activeArc: seed.arc_outlines[0] ?? null,
      chapter: ch,
      allChapters: [ch],
      stepKey: 'step4_logic_audit',
      fogOfWarEnabled: true,
      mergedAuditMode: false,
    });
    assert.ok(s4Separated.layer2RoleOrTone.includes('SKILL_LOGIC'));
    assert.ok(!s4Separated.layer2RoleOrTone.includes('SKILL_STYLE'));
    assert.ok(!s4Separated.layer2RoleOrTone.includes('ĐOẠN VĂN MẪU GỐC TÔNG 1.'));
    assert.ok(s4Separated.layer3SurgicalDynamicPayload.includes('LogicErrorCard[]'));
    assert.ok(!s4Separated.layer3SurgicalDynamicPayload.includes('00D · SEMANTIC-ONLY'));

    const s4Merged = compileThreeLayerContext({
      project: seed.projects[0],
      ruleDocs,
      codexEntries: seed.codex_entries,
      knowledgeMatrix: seed.knowledge_matrix,
      rpgState: seed.rpg_state[0] ?? null,
      activeArc: seed.arc_outlines[0] ?? null,
      chapter: ch,
      allChapters: [ch],
      stepKey: 'step4_logic_audit',
      fogOfWarEnabled: true,
      mergedAuditMode: true,
    });
    assert.ok(s4Merged.layer2RoleOrTone.includes('SKILL_LOGIC'));
    assert.ok(s4Merged.layer2RoleOrTone.includes('SKILL_STYLE'));
    assert.ok(s4Merged.layer2RoleOrTone.includes('ĐOẠN VĂN MẪU GỐC TÔNG 1.'));
    assert.ok(s4Merged.layer3SurgicalDynamicPayload.includes('00D · SEMANTIC-ONLY'));
    assert.ok(s4Merged.layer3SurgicalDynamicPayload.includes('T2|GU|GỌN'));

    const s5 = compileThreeLayerContext({
      project: seed.projects[0],
      ruleDocs,
      codexEntries: seed.codex_entries,
      knowledgeMatrix: seed.knowledge_matrix,
      rpgState: seed.rpg_state[0] ?? null,
      activeArc: seed.arc_outlines[0] ?? null,
      chapter: ch,
      allChapters: [ch],
      stepKey: 'step5_style_audit',
      fogOfWarEnabled: true,
    });
    assert.ok(s5.layer2RoleOrTone.includes('[MÔ-ĐUN TÔNG ĐỐI CHIẾU GU · TONE_1]'));
    assert.ok(s5.layer2RoleOrTone.includes('ĐOẠN VĂN MẪU GỐC TÔNG 1.'));
    assert.ok(s5.layer3SurgicalDynamicPayload.includes('2.1. Giữ góc nhìn'));
    assert.ok(!s5.layer3SurgicalDynamicPayload.includes('ký chủ'));
    assert.ok(s5.layer3SurgicalDynamicPayload.includes('T2|GU|GỌN'));
  });

  it('routes step4 -> step5 when mergedAuditMode=false, and skips step5 when mergedAuditMode=true with style_cards', async () => {
    const seed = cloneSeed();
    const runBase = createPipelineRun(seed.projects[0].id, 148, 'full_chapter');
    const savedRuns: typeof runBase[] = [];
    const adapter = {
      savePipelineRun: async (r: typeof runBase) => {
        savedRuns.push(r);
      },
      saveChapter: async () => undefined,
      saveCodexEntry: async () => undefined,
      saveKnowledgeEntry: async () => undefined,
      saveRpgState: async () => undefined,
      saveArcOutline: async () => undefined,
    } as unknown as Parameters<typeof commitExternalStepOutput>[3]['adapter'];

    const mergedOutput = JSON.stringify({
      logic_cards: [],
      style_cards: [
        {
          id: '#S1',
          type: 'GU',
          quote: 'câu cứng giọng dịch',
          reason: 'Sượng nhịp',
          action: 'REPLACE',
          replacement: 'câu mộc gọn',
        },
      ],
    });

    const afterSep = await commitExternalStepOutput(runBase, 'step4_logic_audit', mergedOutput, {
      adapter,
      project: seed.projects[0],
      ruleDocs: seed.rule_docs,
      codexEntries: seed.codex_entries,
      knowledgeMatrix: seed.knowledge_matrix,
      rpgState: seed.rpg_state[0] ?? null,
      activeArc: seed.arc_outlines[0] ?? null,
      chapter: seed.chapters[0],
      allChapters: seed.chapters,
      settings: {
        ...({
          storageMode: 'local',
          routingMode: 'per_stage',
          aiProvider: 'deepseek',
          geminiModel: 'gemini-helium',
          deepseekModel: 'deepseek-flash',
          thinkingLevel: 'low',
          executionMode: 'client',
          pipelineMode: 'full_chapter',
          fastOutlineMode: true,
          mergedAuditMode: false,
          checkpoint1PauseEnabled: true,
          fogOfWarEnabled: true,
          explicitGeminiCacheEnabled: false,
          explicitCacheTtlMinutes: 45,
          stepModelMatrix: {},
          supabase: { url: '', anonKey: '' },
          driveBridge: { mode: 'oauth', oauthClientId: '', bridgeUrl: '', bridgeSecret: '', folderId: '' },
          theme: 'dark',
          readerFont: 'serif',
          readerFontSize: 18,
        }),
      },
    });
    assert.equal(afterSep.current_step, 'step5_style_audit');
    assert.notEqual(afterSep.checkpoint_data.step_statuses.step5_style_audit, 'completed');

    const afterMerged = await commitExternalStepOutput(runBase, 'step4_logic_audit', mergedOutput, {
      adapter,
      project: seed.projects[0],
      ruleDocs: seed.rule_docs,
      codexEntries: seed.codex_entries,
      knowledgeMatrix: seed.knowledge_matrix,
      rpgState: seed.rpg_state[0] ?? null,
      activeArc: seed.arc_outlines[0] ?? null,
      chapter: seed.chapters[0],
      allChapters: seed.chapters,
      settings: {
        storageMode: 'local',
        routingMode: 'per_stage',
        aiProvider: 'deepseek',
        geminiModel: 'gemini-helium',
        deepseekModel: 'deepseek-flash',
        thinkingLevel: 'low',
        executionMode: 'client',
        pipelineMode: 'full_chapter',
        fastOutlineMode: true,
        mergedAuditMode: true,
        checkpoint1PauseEnabled: true,
        fogOfWarEnabled: true,
        explicitGeminiCacheEnabled: false,
        explicitCacheTtlMinutes: 45,
        stepModelMatrix: {},
        supabase: { url: '', anonKey: '' },
        driveBridge: { mode: 'oauth', oauthClientId: '', bridgeUrl: '', bridgeSecret: '', folderId: '' },
        theme: 'dark',
        readerFont: 'serif',
        readerFontSize: 18,
      },
    });
    assert.equal(afterMerged.current_step, 'step6_patch');
    assert.equal(afterMerged.checkpoint_data.step_statuses.step5_style_audit, 'completed');
    assert.equal(afterMerged.checkpoint_data.style_cards?.[0]?.type, 'GU');

    const softCards = buildSoftFixCards([], [
      {
        id: '#1',
        type: 'GU',
        quote: 'câu cứng giọng dịch',
        reason: 'Lệch gu tác giả',
        action: 'REPLACE',
        replacement: 'câu mộc gọn',
      },
    ]);
    assert.equal(softCards.length, 1);
    assert.equal(softCards[0].badge, 'GU');
  });

  it('ships 10 aligned App-Native skill templates with Giai đoạn 0-6, GU, patches, evidence_quote, and 1-in-1-out filter', () => {
    assert.equal(DEFAULT_APP_SKILL_TEMPLATES.length, 10);
    const byKey = new Map(DEFAULT_APP_SKILL_TEMPLATES.map((t) => [t.doc_key, t.content_md]));

    for (const t of DEFAULT_APP_SKILL_TEMPLATES) {
      assert.ok(
        !t.content_md.includes('Mốc 0') || t.doc_key === 'skill_workflow_audit' || t.doc_key === 'skill_canon_maint',
        `${t.doc_key} should use Giai đoạn 0–6 instead of old Mốc 0–6`,
      );
    }

    assert.ok(byKey.get('skill_outline')?.includes('vocab_hints'));
    assert.ok(byKey.get('skill_outline_audit')?.includes('patches'));
    assert.ok(byKey.get('skill_draft')?.includes('1.600–1.800 chữ'));
    assert.ok(byKey.get('skill_logic')?.includes('Giai đoạn'));
    assert.ok(byKey.get('skill_style')?.includes('`GU`'));
    assert.ok(byKey.get('skill_lockin')?.includes('evidence_quote'));
    assert.ok(byKey.get('skill_evolve')?.includes('1 vào – 1 ra'));
  });
});

describe('Phase 3 Upgrade: LockinDelta timeline/age bump, contiguous Tone grouping & canon diagnostics', () => {
  it('groups contiguous same-tone scenes in Step 3 drafting and resumes safely without leaking MERGED_SCENE_SENTINEL', async () => {
    const seed = cloneSeed();
    const outline = {
      chapter_goal: 'Test gom nhóm Tông',
      guardrails: [],
      chapter_laws: [],
      scenes: [
        {
          scene_no: 1,
          tone_key: 'tone_1' as const,
          pov_code: 'CHAR_RYAN',
          codex_codes: ['CHAR_RYAN'],
          law_codes: [],
          beats: [{ speed: 'Vừa' as const, text: 'BEAT_MOT_TONG_1' }],
          scene_end_hook: 'Hook 1',
        },
        {
          scene_no: 2,
          tone_key: 'tone_1' as const,
          pov_code: 'CHAR_RYAN',
          codex_codes: ['CHAR_RYAN'],
          law_codes: [],
          beats: [{ speed: 'Vừa' as const, text: 'BEAT_HAI_TONG_1' }],
          scene_end_hook: 'Hook 2',
          scene_break: true,
        },
        {
          scene_no: 3,
          tone_key: 'tone_3' as const,
          pov_code: 'CHAR_RYAN',
          codex_codes: ['CHAR_RYAN'],
          law_codes: [],
          beats: [{ speed: 'Trọng tâm' as const, text: 'BEAT_BA_TONG_3' }],
          scene_end_hook: 'Hook 3',
          scene_break: true,
        },
      ],
    };

    const grouped = groupContiguousScenesByTone(outline.scenes);
    assert.equal(grouped.length, 2);
    assert.deepEqual(grouped[0].map((s) => s.scene_no), [1, 2]);
    assert.deepEqual(grouped[1].map((s) => s.scene_no), [3]);

    const run = createPipelineRun(seed.projects[0].id, 148, 'scene_by_scene');
    run.checkpoint_data.outline_spec = outline;
    const savedRuns: typeof run[] = [];
    const adapter = {
      savePipelineRun: async (r: typeof run) => {
        savedRuns.push(structuredClone(r));
      },
      saveChapter: async () => undefined,
      saveCodexEntry: async () => undefined,
      saveCodexHistory: async () => undefined,
      saveKnowledgeEntry: async () => undefined,
      saveRpgState: async () => undefined,
      saveArcOutline: async () => undefined,
      saveBackupSnapshot: async () => undefined,
      saveHumanEditDiff: async () => undefined,
      saveProject: async () => undefined,
    } as unknown as Parameters<typeof executePipelineStep>[2]['adapter'];

    const capturedPrompts: string[] = [];
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
      const bodyStr = typeof init?.body === 'string' ? init.body : '';
      capturedPrompts.push(bodyStr);
      const reply = capturedPrompts.length === 1 ? 'Đoạn 1+2.' : 'Đoạn 3.';
      return new Response(
        JSON.stringify({
          ok: true,
          text: reply,
          telemetry: {
            provider: 'deepseek',
            model: 'deepseek-flash',
            inputTokens: 100,
            cachedTokens: 0,
            outputTokens: 50,
            estCostUsd: 0.001,
            cacheMode: 'deepseek_disk',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    const baseCtx = {
      adapter,
      project: seed.projects[0],
      ruleDocs: seed.rule_docs,
      codexEntries: seed.codex_entries,
      knowledgeMatrix: seed.knowledge_matrix,
      rpgState: seed.rpg_state[0] ?? null,
      activeArc: seed.arc_outlines[0] ?? null,
      chapter: { ...seed.chapters[0], chapter_num: 148 },
      allChapters: seed.chapters,
      settings: {
        storageMode: 'local' as const,
        routingMode: 'per_stage' as const,
        aiProvider: 'deepseek' as const,
        geminiModel: 'gemini-helium',
        deepseekModel: 'deepseek-flash',
        thinkingLevel: 'off' as const,
        executionMode: 'client' as const,
        pipelineMode: 'scene_by_scene' as const,
        fastOutlineMode: true,
        mergedAuditMode: false,
        checkpoint1PauseEnabled: true,
        fogOfWarEnabled: true,
        explicitGeminiCacheEnabled: false,
        explicitCacheTtlMinutes: 45,
        stepModelMatrix: {},
        supabase: { url: '', anonKey: '' },
        driveBridge: { mode: 'oauth' as const, oauthClientId: '', bridgeUrl: '', bridgeSecret: '', folderId: '' },
        theme: 'dark' as const,
        readerFont: 'serif' as const,
        readerFontSize: 18 as const,
      },
    };

    try {
      const res = await executePipelineStep(run, 'step3_draft', baseCtx);
      assert.equal(capturedPrompts.length, 2, 'should call API only 2 times for [T1, T1, T3]');
      assert.ok(capturedPrompts[0].includes('BEAT_MOT_TONG_1'));
      assert.ok(capturedPrompts[0].includes('BEAT_HAI_TONG_1'));
      assert.ok(capturedPrompts[1].includes('BEAT_BA_TONG_3'));
      assert.ok(capturedPrompts[1].includes('Đoạn 1+2.'));
      assert.ok(!res.outputText.includes(MERGED_SCENE_SENTINEL));
      assert.equal(res.outputText, 'Đoạn 1+2.\n\n***\n\nĐoạn 3.');

      // Resume test: group 1 already completed
      capturedPrompts.length = 0;
      const resumeRun = createPipelineRun(seed.projects[0].id, 148, 'scene_by_scene');
      resumeRun.checkpoint_data.outline_spec = outline;
      resumeRun.checkpoint_data.scene_drafts = {
        1: 'Đoạn 1+2.',
        2: MERGED_SCENE_SENTINEL,
      };
      const resumed = await executePipelineStep(resumeRun, 'step3_draft', baseCtx);
      assert.equal(capturedPrompts.length, 1, 'should only fetch remaining tone group on resume');
      assert.ok(capturedPrompts[0].includes('BEAT_BA_TONG_3'));
      assert.ok(!resumed.outputText.includes(MERGED_SCENE_SENTINEL));
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('bumps Vietnamese ages cleanly, applies expanded LockinDelta RPG/world time, and protects historicalMode', async () => {
    const bumped = bumpVietnameseAgeInText('Nhân loại, 18 tuổi (đồng bộ 19 sau 1/1/10027), Mục Sư.');
    assert.equal(bumped.changed, true);
    assert.equal(bumped.text, 'Nhân loại, 19 tuổi, Mục Sư.');

    const rangeKeep = bumpVietnameseAgeInText('Khoảng ~20–21 tuổi, trầm tính.');
    assert.equal(rangeKeep.changed, false);
    assert.equal(rangeKeep.text, 'Khoảng ~20–21 tuổi, trầm tính.');

    const seed = cloneSeed();
    const project = { ...seed.projects[0], current_chapter: 148, current_inworld_date: 'Cuối Tháng 12/10026' };
    const rpg = {
      ...(seed.rpg_state[0]),
      chapter_num: 147,
      age: 18,
      realm: 'Sơ Tam',
      lilith_tier: 1,
      techniques: ['Cũ'],
      traits: ['Nhanh trí'],
    };
    const activeChar = {
      ...seed.codex_entries[0],
      id: 'char-active-age',
      code: 'CHAR_JULIA_AGE',
      category: 'character' as const,
      status: 'active' as const,
      name: 'Julia',
      one_line_index: 'Pháp sư 18 tuổi',
      public_layer: '18 tuổi (đồng bộ 19 sau 1/1/10027), tính cách điềm tĩnh.',
    };
    const archivedChar = {
      ...seed.codex_entries[0],
      id: 'char-arch-age',
      code: 'CHAR_OLD_AGE',
      category: 'character' as const,
      status: 'archived' as const,
      name: 'Lão già',
      one_line_index: '60 tuổi',
      public_layer: '60 tuổi, đã mất.',
    };

    const savedProjects: typeof project[] = [];
    const adapter = {
      saveCodexEntry: async () => undefined,
      saveCodexHistory: async () => undefined,
      saveKnowledgeEntry: async () => undefined,
      saveRpgState: async () => undefined,
      saveArcOutline: async () => undefined,
      saveBackupSnapshot: async () => undefined,
      saveHumanEditDiff: async () => undefined,
      saveChapter: async () => undefined,
      saveProject: async (p: typeof project) => {
        savedProjects.push(p);
      },
    } as unknown as Parameters<typeof commitAtomicLockinDelta>[1]['adapter'];

    const delta = {
      summary_short: 'Tân Sinh Tiết 1/1/10027.',
      no_repeat_checklist: 'Đã ăn tiệc đón năm mới.',
      bridge_excerpt: '',
      inworld_date: 'Đầu Tháng 1/10027',
      new_year_age_bump: true,
      rpg_delta: {
        realm: 'Ảnh Kiếm Sĩ (Trung cấp)',
        lilith_tier: 2,
        techniques_add: ['Tinh Hải Minh Tưởng Pháp', 'Cũ'],
        traits_add: ['Vô Ảnh'],
      },
      codex_updates: [],
      knowledge_updates: [],
      foreshadowing_updates: [],
      arc_03_marks: [],
      milestone_alerts: [],
    };

    const res = await commitAtomicLockinDelta(delta, {
      adapter,
      project,
      settings: {} as Parameters<typeof commitAtomicLockinDelta>[1]['settings'],
      ruleDocs: seed.rule_docs,
      codexEntries: [activeChar, archivedChar],
      knowledgeMatrix: [],
      rpgState: rpg,
      activeArc: null,
      chapter: { ...seed.chapters[0], chapter_num: 148 },
      allChapters: seed.chapters,
    });

    assert.equal(res.historicalMode, false);
    assert.equal(res.updatedProject?.current_inworld_date, 'Đầu Tháng 1/10027');
    assert.equal(savedProjects.length, 1);
    assert.equal(res.updatedRpg?.age, 19);
    assert.equal(res.updatedRpg?.realm, 'Ảnh Kiếm Sĩ (Trung cấp)');
    assert.equal(res.updatedRpg?.lilith_tier, 2);
    assert.deepEqual(res.updatedRpg?.techniques, ['Cũ', 'Tinh Hải Minh Tưởng Pháp']);
    assert.deepEqual(res.updatedRpg?.traits, ['Nhanh trí', 'Vô Ảnh']);
    assert.equal(res.updatedCodex.find((c) => c.code === 'CHAR_JULIA_AGE')?.one_line_index, 'Pháp sư 19 tuổi');
    assert.equal(res.updatedCodex.find((c) => c.code === 'CHAR_OLD_AGE')?.one_line_index, '60 tuổi');

    // Historical chapter MUST NOT overwrite project/RPG/codex ages
    const histRes = await commitAtomicLockinDelta(delta, {
      adapter,
      project,
      settings: {} as Parameters<typeof commitAtomicLockinDelta>[1]['settings'],
      ruleDocs: seed.rule_docs,
      codexEntries: [activeChar],
      knowledgeMatrix: [],
      rpgState: rpg,
      activeArc: null,
      chapter: { ...seed.chapters[0], chapter_num: 10 },
      allChapters: seed.chapters,
    });
    assert.equal(histRes.historicalMode, true);
    assert.equal(histRes.updatedProject, undefined);
    assert.equal(histRes.updatedRpg?.age, 18);
    assert.equal(histRes.updatedRpg?.realm, 'Sơ Tam');
    assert.equal(histRes.updatedCodex.find((c) => c.code === 'CHAR_JULIA_AGE')?.one_line_index, 'Pháp sư 18 tuổi');
  });

  it('verifies expanded RPG/worldTime filters and 0-token canon maintenance sensors', () => {
    assert.equal(hasRpgDeltaChanges({ realm: 'Trung cấp' }), true);
    assert.equal(hasRpgDeltaChanges({ techniques_add: ['Tinh Hải'] }), true);
    assert.equal(hasRpgDeltaChanges({}), false);

    const baseDelta = {
      summary_short: 'S',
      no_repeat_checklist: 'N',
      bridge_excerpt: 'B',
      inworld_date: 'Đầu Tháng 1/10027',
      new_year_age_bump: true,
      rpg_delta: {},
      codex_updates: [],
      knowledge_updates: [],
      foreshadowing_updates: [],
      arc_03_marks: [],
      milestone_alerts: [],
    };
    const filteredOff = filterLockinDeltaBySelection(baseDelta, {
      includeMeta: true,
      includeRpg: false,
      includeWorldTime: false,
      codexIndices: [],
      knowledgeIndices: [],
      foreshadowingIndices: [],
      arcMarkIndices: [],
    });
    assert.equal(filteredOff.inworld_date, undefined);
    assert.equal(filteredOff.new_year_age_bump, undefined);

    const seed = cloneSeed();
    const compiledMaint = compileMaintenancePrompt({
      taskKey: 'skill_canon_maint',
      settings: {} as Parameters<typeof compileMaintenancePrompt>[0]['settings'],
      ruleDocs: seed.rule_docs.map((d) =>
        d.doc_key === '00a' ? { ...d, content_md: `${d.content_md}\nLilith Mốc 1` } : d,
      ),
      codexEntries: [
        {
          ...seed.codex_entries[0],
          code: 'F-099',
          category: 'foreshadowing',
          status: 'active',
          current_state: '[ĐÃ TRẢ] Bí mật chiếc hộp đá.',
        },
      ],
      knowledgeMatrix: [],
      rpgState: {
        ...seed.rpg_state[0],
        inventory: [{ name: 'Bình thuốc hết', qty: '0', location: 'person' }],
      },
      activeArc: null,
      chapters: seed.chapters,
      humanEditDiffs: [],
    });
    assert.ok(compiledMaint.layer3.includes('qty=0 còn sót trong kho đồ RPG: 1 (Bình thuốc hết)'));
    assert.ok(compiledMaint.layer3.includes('vẫn để active: 1 (F-099)'));
    assert.ok(compiledMaint.layer3.includes('Nhãn cũ "Mốc 0–6" còn sót (cần đổi sang "Giai đoạn 0–6"): 1 (00a.)'));
  });
});

describe('stripGemWorkflowMeta & 00b intro guard', () => {
  it('strips Gem/Drive-only workflow notes from 00a/00b/00c/00d while preserving real Canon parentheticals', () => {
    const raw00a = `00a. LUẬT CỨNG THẾ GIỚI
(TỆP CHỈ ĐỌC — 100% Canon dùng hằng chương; CẤM skill khóa sổ sửa. Nạp ở Dàn ý, Viết & Soi Logic [TUYỆT ĐỐI KHÔNG gắn 01. khi Viết ở Gem 02]. [chỉ nạp ở Gem 01] [chỉ nạp ở Gem 03B].)
* Chỉ số gốc: (Người thường = 5), kỹ năng đạt (cấp 5 [max]).
* Mốc cảnh giới: Ảnh Kiếm Sĩ (Sơ cấp — Tam Giai).`;

    const cleaned00a = stripGemWorkflowMeta(raw00a);
    assert.ok(cleaned00a.includes('00a. LUẬT CỨNG THẾ GIỚI'));
    assert.ok(!cleaned00a.includes('TỆP CHỈ ĐỌC'));
    assert.ok(!cleaned00a.includes('Gem 01'));
    assert.ok(!cleaned00a.includes('Gem 02'));
    assert.ok(!cleaned00a.includes('Gem 03B'));
    assert.ok(!cleaned00a.includes('CẤM skill khóa sổ'));
    assert.ok(cleaned00a.includes('(Người thường = 5)'));
    assert.ok(cleaned00a.includes('(cấp 5 [max])'));
    assert.ok(cleaned00a.includes('(Sơ cấp — Tam Giai)'));

    const raw00b = `00b. SỔ LUẬT NỀN (TẦNG A — CHỈ DÙNG CHO GEM 01 LÊN DÀN Ý & GEM 03 SOI LOGIC; CẤM NẠP KHI VIẾT BẢN THẢO)
(TỆP CHỈ ĐỌC — CẤM skill khóa sổ chỉnh sửa.)
## I. HỆ THỐNG NĂNG LỰC
- Linh Hoàn (xem 00b.) có tối đa 3 lớp.`;
    const cleaned00b = stripGemWorkflowMeta(raw00b);
    assert.ok(cleaned00b.startsWith('00b. SỔ LUẬT NỀN'));
    assert.ok(!cleaned00b.includes('GEM 01'));
    assert.ok(!cleaned00b.includes('TỆP CHỈ ĐỌC'));
    assert.ok(cleaned00b.includes('Linh Hoàn (xem 00b.)'));

    const raw00c = `(Tệp 100% từ điển tích cực — CHỈ dùng cho Gem 01 Lên Dàn Ý; TUYỆT ĐỐI KHÔNG nạp vào Gem 02 Viết Bản Thảo.)
* Thuật ngữ chuẩn: ấn tín, đại sảnh đá`;
    assert.ok(!stripGemWorkflowMeta(raw00c).includes('Gem 01'));
    assert.ok(stripGemWorkflowMeta(raw00c).includes('ấn tín, đại sảnh đá'));

    const raw00d = `(Nguồn chân lý duy nhất — chuyên dụng cho Gem 03B Soi Văn. TUYỆT ĐỐI KHÔNG nạp vào Gem 02 Viết Bản Thảo.)
* "ký chủ" -> "chủ nhân"`;
    assert.ok(!stripGemWorkflowMeta(raw00d).includes('Gem 03B'));
    assert.ok(stripGemWorkflowMeta(raw00d).includes('"ký chủ" -> "chủ nhân"'));
  });

  it('prevents parse00bMarkdownToLawItems from emitting junk LAW_* cards from long Gem intro notes', () => {
    const padMeta = 'Ghi chú nội bộ dành cho Gem 01 và Gem 03B khi tra cứu luật nền và đối chiếu chéo. '.repeat(6);
    const md00b = `00b. SỔ LUẬT NỀN (TẦNG A — CHỈ DÙNG CHO GEM 01 LÊN DÀN Ý; CẤM NẠP KHI VIẾT BẢN THẢO)
(${padMeta} TỆP CHỈ ĐỌC — CẤM skill khóa sổ chỉnh sửa.)

## I. Hệ thống Linh Hoàn
- Tầm hiệu lực tối đa 20 mét, không vượt quá 3 lớp phòng hộ.
`;
    const items = parse00bMarkdownToLawItems(md00b);
    assert.ok(
      !items.some((i) => i.code.includes('00B') || i.name.includes('SỔ LUẬT NỀN')),
      `must not create junk LAW_* card from 00b intro, got: ${items.map((i) => i.code).join(', ')}`,
    );
    assert.ok(items.some((i) => i.name.includes('Linh Hoàn')));
  });

  it('strips Gem meta from Layer 1 and keeps compileThreeLayerContext byte-identical with buildInlineQuickEditPrompt', () => {
    const seed = cloneSeed();
    const polluted00a = {
      ...seed.rule_docs.find((d) => d.doc_key === '00a')!,
      content_md: `(TỆP CHỈ ĐỌC — CẤM skill khóa sổ. TUYỆT ĐỐI KHÔNG gắn 01. khi Viết ở Gem 02.)\n* Quy tắc Canon: (Người thường = 5).`,
    };
    const ruleDocs = seed.rule_docs.map((d) => (d.doc_key === '00a' ? polluted00a : d));

    const s1 = compileThreeLayerContext({
      project: seed.projects[0],
      ruleDocs,
      codexEntries: seed.codex_entries,
      knowledgeMatrix: seed.knowledge_matrix,
      rpgState: seed.rpg_state[0] ?? null,
      activeArc: seed.arc_outlines[0] ?? null,
      chapter: seed.chapters[0],
      allChapters: seed.chapters,
      stepKey: 'step1_outline',
      fogOfWarEnabled: true,
    });
    const s3 = compileThreeLayerContext({
      project: seed.projects[0],
      ruleDocs,
      codexEntries: seed.codex_entries,
      knowledgeMatrix: seed.knowledge_matrix,
      rpgState: seed.rpg_state[0] ?? null,
      activeArc: seed.arc_outlines[0] ?? null,
      chapter: seed.chapters[0],
      allChapters: seed.chapters,
      stepKey: 'step3_draft',
      fogOfWarEnabled: true,
    });
    const quickEdit = buildInlineQuickEditPrompt({
      action: 'rewrite',
      selectedText: 'Ryan bước vào đại sảnh.',
      ruleDocs,
      chapterNum: seed.chapters[0].chapter_num,
      toneKey: 'tone_1',
    });

    assert.ok(!s1.layer1FrozenCachePrefix.includes('Gem 02'));
    assert.ok(!s1.layer1FrozenCachePrefix.includes('TỆP CHỈ ĐỌC'));
    assert.ok(!s3.layer1FrozenCachePrefix.includes('Gem 02'));
    assert.ok(!s3.layer1FrozenCachePrefix.includes('TỆP CHỈ ĐỌC'));
    assert.ok(s1.layer1FrozenCachePrefix.includes('(Người thường = 5)'));
    assert.equal(s1.layer1FrozenCachePrefix, s3.layer1FrozenCachePrefix);
    assert.equal(s1.layer1FrozenCachePrefix, quickEdit.layer1FrozenPrefix);
  });
});

describe('Step 1 data-loss guards (lazy hydration, cloud fallback, lock-in meta, scripts)', () => {
  it('package.json runs all tests and starts server with tsx', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const pkg = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8'),
    ) as { scripts: Record<string, string> };
    assert.equal(pkg.scripts.test, 'tsx --test tests/*.test.ts');
    assert.equal(pkg.scripts.start, 'tsx server.ts');
  });

  it('stripping body_deferred before saveChapter lets overwrite persist new draft content', async () => {
    const seed = cloneSeed();
    const original = seed.chapters[0];
    const deferred: ChapterRecord = {
      ...original,
      human_final_draft: '',
      body_deferred: true,
    };

    const stored = new Map<string, ChapterRecord>([
      [original.id, { ...original, human_final_draft: 'Nội dung cũ trên đĩa.' }],
    ]);

    const guardedAdapter = {
      async saveChapter(ch: ChapterRecord) {
        const { body_deferred, ...clean } = ch;
        if (body_deferred) {
          const existing = stored.get(clean.id);
          if (!existing) return;
          stored.set(clean.id, {
            ...clean,
            human_final_draft: existing.human_final_draft,
            ai_clean_draft: existing.ai_clean_draft,
            scenes_json: existing.scenes_json,
          });
          return;
        }
        stored.set(clean.id, clean);
      },
    };

    // Without stripping body_deferred, StorageAdapter silently discards new draft
    await guardedAdapter.saveChapter({
      ...deferred,
      human_final_draft: 'Nội dung mới (bị bỏ qua)',
    });
    assert.equal(stored.get(original.id)?.human_final_draft, 'Nội dung cũ trên đĩa.');

    // Stripping body_deferred (as in handleImportChapters) persists the new draft
    const { body_deferred: _removed, ...base } = deferred;
    const updatedCh: ChapterRecord = {
      ...base,
      human_final_draft: 'Nội dung mới đã nhập',
      word_count: countWords('Nội dung mới đã nhập'),
      bridge_excerpt: computeBridgeExcerpt('Nội dung mới đã nhập'),
    };
    assert.equal('body_deferred' in updatedCh, false);
    await guardedAdapter.saveChapter(updatedCh);
    assert.equal(stored.get(original.id)?.human_final_draft, 'Nội dung mới đã nhập');
  });

  it('guards useChapterAutoSave, ManuscriptEditor, useWorkspaceImportHandlers, App, and ReviewLockSheet', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const read = (rel: string) => fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');

    const autoSaveSrc = read('src/hooks/useChapterAutoSave.ts');
    assert.match(autoSaveSrc, /if\s*\(\s*!targetChapter\s*\|\|\s*targetChapter\.body_deferred\s*\)\s*return;/);

    const importSrc = read('src/hooks/useWorkspaceImportHandlers.ts');
    assert.match(importSrc, /const\s*\{\s*body_deferred:\s*_bodyDeferred,\s*\.\.\.existingBase\s*\}\s*=\s*existing;/);
    assert.match(importSrc, /setProjects\?\.\(\(prev\)\s*=>\s*prev\.map\(\(p\)\s*=>\s*\(p\.id\s*===\s*nextProject\.id\s*\?\s*nextProject\s*:\s*p\)\)\);/);

    const editorSrc = read('src/components/canvas/ManuscriptEditor.tsx');
    assert.match(editorSrc, /disabled=\{Boolean\(chapter\.body_deferred\)\}/);
    assert.match(editorSrc, /readOnly=\{Boolean\(chapter\.body_deferred\)\}/);

    const appSrc = read('src/App.tsx');
    assert.match(appSrc, /const\s*\[effectiveStorageMode,\s*setEffectiveStorageMode\]\s*=\s*useState/);
    assert.match(appSrc, /setEffectiveStorageMode\(activeAdapter\.mode\);/);
    assert.match(appSrc, /storageMode:\s*effectiveStorageMode,/);
    assert.match(appSrc, /storageMode=\{effectiveStorageMode\}/);
    assert.match(appSrc, /metaOverride\?:\s*Partial<Pick<ChapterRecord,\s*'summary_short'\s*\|\s*'no_repeat_checklist'>>/);

    const reviewSrc = read('src/components/sheets/ReviewLockSheet.tsx');
    assert.match(reviewSrc, /await onLockChapter\(metaOverride\);/);
  });
});

describe('Step 2 Backup Vault multi-chapter/arc rollback & accent-insensitive defaults', () => {
  it('applyReplaceOnProjectData modifies 3 chapters and restoreBackupSnapshot restores all 3 verbatim', async () => {
    const { restoreBackupSnapshot } = await import('../src/engines/backupVault');
    const seed = cloneSeed();
    const project = seed.projects[0];
    const baseCh = seed.chapters[0];

    const ch1: ChapterRecord = {
      ...baseCh,
      id: 'ch-multi-1',
      chapter_num: 1,
      title: 'Chương 1',
      human_final_draft: 'Lâm Phong bước vào đại sảnh đá.',
    };
    const ch2: ChapterRecord = {
      ...baseCh,
      id: 'ch-multi-2',
      chapter_num: 2,
      title: 'Chương 2',
      human_final_draft: 'Lâm Phong rút thanh kiếm cũ ra.',
    };
    const ch3: ChapterRecord = {
      ...baseCh,
      id: 'ch-multi-3',
      chapter_num: 3,
      title: 'Chương 3',
      human_final_draft: 'Lâm Phong nhìn về phía chân trời.',
    };

    const chaptersMap = new Map<string, ChapterRecord>([
      [ch1.id, ch1],
      [ch2.id, ch2],
      [ch3.id, ch3],
    ]);
    const arcsMap = new Map<string, ArcOutlineRecord>();
    const codexMap = new Map<string, typeof seed.codex_entries[number]>(
      seed.codex_entries.map((c) => [c.id, c]),
    );
    const kmMap = new Map<string, typeof seed.knowledge_matrix[number]>(
      seed.knowledge_matrix.map((k) => [k.id, k]),
    );
    const rpgMap = new Map<string, typeof seed.rpg_state[number]>(
      seed.rpg_state.map((r) => [r.id, r]),
    );
    const snapshotsMap = new Map<string, import('../src/types/database').BackupSnapshotRecord>();

    const adapter = {
      mode: 'local' as const,
      async init() {},
      async getProjects() { return [project]; },
      async saveProject() {},
      async deleteProject() {},
      async getRuleDocs() { return seed.rule_docs; },
      async saveRuleDoc() {},
      async getCodexEntries() { return Array.from(codexMap.values()); },
      async saveCodexEntry(e: typeof seed.codex_entries[number]) { codexMap.set(e.id, e); },
      async deleteCodexEntry(id: string) { codexMap.delete(id); },
      async getKnowledgeMatrix() { return Array.from(kmMap.values()); },
      async saveKnowledgeEntry(k: typeof seed.knowledge_matrix[number]) { kmMap.set(k.id, k); },
      async deleteKnowledgeEntry(id: string) { kmMap.delete(id); },
      async getRpgStates() { return Array.from(rpgMap.values()); },
      async saveRpgState(r: typeof seed.rpg_state[number]) { rpgMap.set(r.id, r); },
      async getArcOutlines() { return Array.from(arcsMap.values()); },
      async saveArcOutline(a: ArcOutlineRecord) { arcsMap.set(a.id, a); },
      async getChapters() { return Array.from(chaptersMap.values()); },
      async saveChapter(c: ChapterRecord) { chaptersMap.set(c.id, c); },
      async deleteChapter(id: string) { chaptersMap.delete(id); },
      async getCodexHistory() { return []; },
      async saveCodexHistory() {},
      async getHumanEditDiffs() { return []; },
      async saveHumanEditDiff() {},
      async getBackupSnapshots() { return Array.from(snapshotsMap.values()); },
      async saveBackupSnapshot(s: import('../src/types/database').BackupSnapshotRecord) { snapshotsMap.set(s.id, s); },
      async deleteBackupSnapshot(id: string) { snapshotsMap.delete(id); },
      async getPipelineRuns() { return []; },
      async savePipelineRun() {},
      async deletePipelineRun() {},
      async exportAll() { throw new Error('unused'); },
      async importAll() {},
    } satisfies StorageAdapter;

    const selectedKeys = new Set([
      `${project.id}:chapter:${ch1.id}`,
      `${project.id}:chapter:${ch2.id}`,
      `${project.id}:chapter:${ch3.id}`,
    ]);

    const replaceRes = await applyReplaceOnProjectData({
      adapter,
      project,
      query: 'Lâm Phong',
      replacement: 'Trần Hạo',
      caseSensitive: false,
      accentInsensitive: false,
      selectedKeys,
      chapters: [ch1, ch2, ch3],
      arcs: [],
      codexEntries: seed.codex_entries,
      knowledgeMatrix: seed.knowledge_matrix,
      rpgStates: seed.rpg_state,
      activeArc: null,
      activeChapter: ch1,
      ruleDocs: seed.rule_docs,
    });

    assert.equal(replaceRes.updatedCount, 3);
    assert.equal(replaceRes.totalReplacements, 3);
    assert.ok(replaceRes.snapshot);
    assert.equal(replaceRes.snapshot.payload.chapters?.length, 3);

    // All 3 chapters in storage now contain the replacement
    assert.ok(chaptersMap.get(ch1.id)?.human_final_draft.includes('Trần Hạo'));
    assert.ok(chaptersMap.get(ch2.id)?.human_final_draft.includes('Trần Hạo'));
    assert.ok(chaptersMap.get(ch3.id)?.human_final_draft.includes('Trần Hạo'));

    // Restore snapshot -> all 3 chapters revert verbatim
    const restored = await restoreBackupSnapshot(adapter, replaceRes.snapshot);
    assert.equal(restored.chapters?.length, 3);
    assert.equal(chaptersMap.get(ch1.id)?.human_final_draft, ch1.human_final_draft);
    assert.equal(chaptersMap.get(ch2.id)?.human_final_draft, ch2.human_final_draft);
    assert.equal(chaptersMap.get(ch3.id)?.human_final_draft, ch3.human_final_draft);
  });

  it('defaults accent-insensitive search to false in ManuscriptEditor and GlobalFindReplaceModal', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const read = (rel: string) => fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');

    const editorSrc = read('src/components/canvas/ManuscriptEditor.tsx');
    assert.match(editorSrc, /const\s+\[findAccentInsensitive,\s*setFindAccentInsensitive\]\s*=\s*useState\(false\);/);

    const modalSrc = read('src/components/sheets/GlobalFindReplaceModal.tsx');
    assert.match(modalSrc, /const\s+\[accentInsensitive,\s*setAccentInsensitive\]\s*=\s*useState\(false\);/);
    assert.match(modalSrc, /setSearchNonce\(\(n\)\s*=>\s*n\s*\+\s*1\);/);
  });
});

describe('Step 3 AI Pipeline, Fog-of-War, Context Compiler & SSE guards', () => {
  it('groupContiguousScenesByTone splits groups when same tone_key has different pov_code', () => {
    const groups = groupContiguousScenesByTone([
      {
        scene_no: 1,
        tone_key: 'tone_1',
        pov_code: 'CHAR_RYAN',
        codex_codes: [],
        law_codes: [],
        beats: [{ speed: 'Vừa', text: 'Beat 1' }],
        scene_end_hook: 'Hook 1',
      },
      {
        scene_no: 2,
        tone_key: 'tone_1',
        pov_code: 'char_ryan',
        codex_codes: [],
        law_codes: [],
        beats: [{ speed: 'Vừa', text: 'Beat 2' }],
        scene_end_hook: 'Hook 2',
      },
      {
        scene_no: 3,
        tone_key: 'tone_1',
        pov_code: 'CHAR_ELENA',
        codex_codes: [],
        law_codes: [],
        beats: [{ speed: 'Vừa', text: 'Beat 3' }],
        scene_end_hook: 'Hook 3',
      },
    ]);
    assert.equal(groups.length, 2);
    assert.deepEqual(groups[0].map((s) => s.scene_no), [1, 2]);
    assert.deepEqual(groups[1].map((s) => s.scene_no), [3]);
  });

  it('invokeAIProxy throws a clear Vietnamese error when SSE stream ends without done event', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () => {
      const encoder = new TextEncoder();
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(
            encoder.encode('data: {"type":"text","delta":"Nội dung bị cắt..."}\n\n'),
          );
          controller.close();
        },
      });
      return new Response(stream, {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream' },
      });
    }) as typeof fetch;

    try {
      await assert.rejects(
        () =>
          invokeAIProxy({
            provider: 'deepseek',
            model: 'deepseek-flash',
            thinkingLevel: 'off',
            executionMode: 'client',
            layer1FrozenPrefix: 'prefix',
            layer2RoleTone: '',
            layer3DynamicPayload: 'prompt',
            stepKey: 'step3_draft',
            onChunk: () => {},
          }),
        /Kết nối AI bị ngắt giữa chừng/,
      );
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('commitAtomicLockinDelta creates a new foreshadowing CodexEntry when F-xxx is not in Codex', async () => {
    const seed = cloneSeed();
    const savedCodex: typeof seed.codex_entries = [];
    const savedHistory: typeof seed.codex_history = [];
    const adapter = {
      mode: 'local' as const,
      async init() {},
      async getProjects() { return seed.projects; },
      async saveProject() {},
      async deleteProject() {},
      async getRuleDocs() { return seed.rule_docs; },
      async saveRuleDoc() {},
      async getCodexEntries() { return seed.codex_entries; },
      async saveCodexEntry(e: typeof seed.codex_entries[number]) { savedCodex.push(e); },
      async deleteCodexEntry() {},
      async getKnowledgeMatrix() { return seed.knowledge_matrix; },
      async saveKnowledgeEntry() {},
      async deleteKnowledgeEntry() {},
      async getRpgStates() { return seed.rpg_state; },
      async saveRpgState() {},
      async getArcOutlines() { return seed.arc_outlines; },
      async saveArcOutline() {},
      async getChapters() { return seed.chapters; },
      async saveChapter() {},
      async deleteChapter() {},
      async getCodexHistory() { return []; },
      async saveCodexHistory(h: typeof seed.codex_history[number]) { savedHistory.push(h); },
      async getHumanEditDiffs() { return []; },
      async saveHumanEditDiff() {},
      async getBackupSnapshots() { return []; },
      async saveBackupSnapshot() {},
      async deleteBackupSnapshot() {},
      async getPipelineRuns() { return []; },
      async savePipelineRun() {},
      async deletePipelineRun() {},
      async exportAll() { throw new Error('unused'); },
      async importAll() {},
    } satisfies StorageAdapter;

    const delta: LockinDelta = {
      summary_short: 'Tóm tắt chương',
      no_repeat_checklist: '',
      bridge_excerpt: '',
      rpg_delta: {},
      codex_updates: [],
      knowledge_updates: [],
      foreshadowing_updates: [
        { code: 'F-999', status: 'open', note: 'Chiếc nhẫn nứt phát sáng ở hành lang.' },
      ],
      arc_03_marks: [],
      milestone_alerts: [],
    };

    const res = await commitAtomicLockinDelta(delta, {
      adapter,
      project: seed.projects[0],
      settings: {
        storageMode: 'local',
        routingMode: 'per_stage',
        aiProvider: 'gemini',
        geminiModel: 'gemini-helium',
        deepseekModel: 'deepseek-flash',
        thinkingLevel: 'medium',
        executionMode: 'client',
        pipelineMode: 'scene_by_scene',
        checkpoint1PauseEnabled: true,
        fogOfWarEnabled: true,
        explicitGeminiCacheEnabled: false,
        explicitCacheTtlMinutes: 45,
        stepModelMatrix: {},
        supabase: { url: '', anonKey: '' },
        driveBridge: { bridgeUrl: '', bridgeSecret: '', folderId: '' },
        theme: 'dark',
        readerFont: 'serif',
        readerFontSize: 18,
      },
      ruleDocs: seed.rule_docs,
      codexEntries: seed.codex_entries,
      knowledgeMatrix: seed.knowledge_matrix,
      rpgState: seed.rpg_state[0] ?? null,
      activeArc: seed.arc_outlines[0] ?? null,
      chapter: seed.chapters[0],
      allChapters: seed.chapters,
    });

    const created = res.updatedCodex.find((c) => c.code === 'F-999');
    assert.ok(created, 'F-999 should be created in updatedCodex');
    assert.equal(created.category, 'foreshadowing');
    assert.equal(created.status, 'active');
    assert.ok(savedCodex.some((c) => c.code === 'F-999'));
    assert.ok(savedHistory.some((h) => h.entity_code === 'F-999' && h.change_type === 'created'));
  });

  it('clusterMatchesChapterNum matches repeated-prefix range Ch.140–Ch.142 for chapter 141', async () => {
    const { clusterMatchesChapterNum } = await import('../src/engines/contextCompiler');
    assert.equal(clusterMatchesChapterNum('Cụm 3 (Ch.140–Ch.142)', 141), true);
    assert.equal(clusterMatchesChapterNum('Chương 140 - Chương 142', 141), true);
    assert.equal(clusterMatchesChapterNum('Cụm 3 (Ch.140–Ch.142)', 143), false);
  });
});

describe('Step 4 Tier-1 Linter, Tone Alerts & 00d rule lifecycle', () => {
  it('runTier1Lint returns sorted matches with exact slice alignment for tone_wall_of_text and tone_sfx_cap', () => {
    const longPara =
      '   Đoạn văn thứ nhất rất dài để kiểm tra. Câu thứ hai tiếp tục diễn biến căng thẳng. Câu thứ ba đẩy nhịp truyện lên cao hơn. Câu thứ tư khép lại chuỗi mô tả.';
    const sfxScene = 'BÙM! RẦM! XOẸT! KENG! PHẬP!';
    const text = `${longPara}\n\n${sfxScene}`;
    const report = runTier1Lint(text, [], 'tone_3');

    const wall = report.matches.find((m) => m.ruleId === 'tone_wall_of_text');
    const sfx = report.matches.find((m) => m.ruleId === 'tone_sfx_cap');
    assert.ok(wall, 'expected tone_wall_of_text alert');
    assert.ok(sfx, 'expected tone_sfx_cap alert');
    assert.equal(wall.manualOnly, true);
    assert.equal(sfx.manualOnly, true);
    assert.equal(text.slice(wall.start, wall.end), wall.matchedText);
    assert.equal(text.slice(sfx.start, sfx.end), sfx.matchedText);
    assert.ok(sfx.matchedText.includes('PHẬP'));

    for (let i = 1; i < report.matches.length; i += 1) {
      assert.ok(
        report.matches[i].start >= report.matches[i - 1].start,
        'matches must be sorted by start ascending',
      );
    }
  });

  it('does not falsely flag narrator "hắn" after a closed dialogue longer than 250 chars', () => {
    const longDialogue = `"${'Đây là một câu thoại rất dài để kiểm tra ranh giới dấu ngoặc kép. '.repeat(6)}"`;
    assert.ok(longDialogue.length > 250);
    const text = `${longDialogue} Rồi hắn quay lưng bước đi trong im lặng.`;
    const rules: RuleDocRecord[] = [
      {
        id: 'r-00d-han',
        project_id: 'p1',
        doc_key: '00d',
        title: '00d',
        content_md: '',
        structured_json: [
          {
            id: 'ban_han',
            code: '00d.H',
            label: 'hắn',
            pattern: '(?<![\\p{L}\\p{N}_])hắn(?![\\p{L}\\p{N}_])',
            flags: 'giu',
            severity: 'error',
            replacements: ['anh ta'],
            note: 'Cấm hắn trong thoại',
          },
        ],
        updated_at: '',
      },
    ];
    const report = runTier1Lint(text, rules);
    assert.equal(
      report.matches.filter((m) => m.matchedText.toLowerCase() === 'hắn').length,
      0,
    );
  });

  it('parse00dMarkdownToRules keeps slash-separated replacements and custom warn_only rule after Part II', () => {
    const md = `# 00d. Danh sách từ cấm

## PHẦN II. NGUYÊN TẮC PHÊ BÌNH NGỮ NGHĨA
- Không viết dài dòng lê thê.

### Cụm từ cấm & thay thế tùy chỉnh
- "hít một hơi thật sâu" → "hãm nhịp / thở nhẹ"
- "cười lạnh như băng"
`;
    const rules = parse00dMarkdownToRules(md);
    const r1 = rules.find((r) => r.pattern.toLowerCase().includes('hít một hơi thật sâu'));
    const r2 = rules.find((r) => r.pattern.toLowerCase().includes('cười lạnh như băng'));
    assert.ok(r1, 'expected replace rule to be parsed');
    assert.deepEqual(r1.replacements, ['hãm nhịp', 'thở nhẹ']);
    assert.ok(r2, 'expected warn_only rule after Part II to be preserved');
  });
});

describe('Step 5 AI Proxy, Pipeline Worker & 4-provider parity', () => {
  it('DeepSeek non-streaming returns thinking from message.reasoning_content', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: 'Nội dung trả lời chính.',
                reasoning_content: 'Đang suy luận từng bước...',
              },
            },
          ],
          usage: { prompt_tokens: 100, completion_tokens: 40, total_tokens: 140 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )) as typeof fetch;

    try {
      const res = await executeAIProxy(
        {
          provider: 'deepseek',
          model: 'deepseek-flash',
          thinkingLevel: 'medium',
          layer1FrozenPrefix: 'Luật cứng',
          layer3DynamicPayload: 'Hãy phân tích cảnh 1.',
          stream: false,
        },
        { DEEPSEEK_API_KEY: 'sk-test-key' },
      );
      assert.equal(res.status, 200);
      const body = (await res.json()) as { text: string; thinking?: string };
      assert.equal(body.text, 'Nội dung trả lời chính.');
      assert.equal(body.thinking, 'Đang suy luận từng bước...');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('Gemini explicit cache returning 200 with empty text does not double-bill with a second fetch', async () => {
    const originalFetch = globalThis.fetch;
    let fetchCount = 0;
    globalThis.fetch = (async () => {
      fetchCount += 1;
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [] } }],
          usageMetadata: {
            promptTokenCount: 2500,
            candidatesTokenCount: 0,
            cachedContentTokenCount: 2200,
            totalTokenCount: 2500,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    try {
      const longLayer1 = 'Luật thế giới rất dài. '.repeat(450);
      const res = await executeAIProxy(
        {
          provider: 'gemini',
          model: 'gemini-helium',
          thinkingLevel: 'off',
          layer1FrozenPrefix: longLayer1,
          layer3DynamicPayload: 'Viết cảnh ngắn.',
          explicitCacheEnabled: true,
          cachedContentName: 'cachedContents/test-handle-123',
          stream: false,
        },
        { GEMINI_API_KEY: 'AIza-test-key' },
      );
      assert.equal(res.status, 200);
      assert.equal(fetchCount, 1, 'must NOT call implicit generateContent after explicit cache 200');
      const body = (await res.json()) as { text: string; telemetry: { cacheMode?: string } };
      assert.equal(body.text, '');
      assert.equal(body.telemetry.cacheMode, 'explicit');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('pipeline-worker forwards thinking field when returned by executeAIProxy', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: '{"scenes":[]}',
                reasoning_content: 'Kiểm tra logic trước khi trả JSON.',
              },
            },
          ],
          usage: { prompt_tokens: 50, completion_tokens: 20, total_tokens: 70 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )) as typeof fetch;

    try {
      const req = new Request('https://example.com/api/pipeline-worker', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          runId: 'run-test-1',
          stepNumber: 1,
          provider: 'deepseek',
          model: 'deepseek-flash',
          thinkingLevel: 'high',
          layer1FrozenPrefix: '00a',
          layer3DynamicPayload: 'Lập dàn ý.',
        }),
      });
      const res = await workerPost({
        request: req,
        env: { DEEPSEEK_API_KEY: 'sk-test-key' },
      });
      assert.equal(res.status, 200);
      const json = (await res.json()) as { text: string; thinking?: string };
      assert.equal(json.text, '{"scenes":[]}');
      assert.equal(json.thinking, 'Kiểm tra logic trước khi trả JSON.');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

describe('Step 7 parser (01.), Drive sync & publishFormat', () => {
  it('parseHotProfile01Markdown parses Vietnamese thousand-separated currency and keeps colliding 24-char slug entities', () => {
    const md = `# 01. HỒ SƠ NÓNG (Tính đến hết Ch.147)

## II. TRẠNG THÁI HIỆN TẠI CỦA RYAN (Hết Chương 147)
- Tài sản hiện hành: 1.050 kim tệ 12 ngân tệ 35 đồng tệ, 1.200 Điểm Cống Hiến.

## III. DANH SÁCH NHÂN VẬT
- **Kỹ Thuật Viên Phòng Thí Nghiệm Số Một**: Kỹ sư trưởng tầng một.
- **Kỹ Thuật Viên Phòng Thí Nghiệm Số Hai**: Kỹ sư phó tầng hai.
`;
    const parsed = parseHotProfile01Markdown(md);
    assert.equal(parsed.rpgProfile?.currency?.gold, 1050);
    assert.equal(parsed.rpgProfile?.currency?.silver, 12);
    assert.equal(parsed.rpgProfile?.currency?.copper, 35);
    assert.equal(parsed.rpgProfile?.currency?.contribution, 1200);

    const eng1 = parsed.items.find((i) => i.name.includes('Số Một'));
    const eng2 = parsed.items.find((i) => i.name.includes('Số Hai'));
    assert.ok(eng1, 'first colliding entity must exist');
    assert.ok(eng2, 'second colliding entity must not be silently dropped');
    assert.notEqual(eng1.code, eng2.code);
  });

  it('formatForPublish strips duplicate leading Chương X prefix from title', () => {
    assert.equal(
      formatForPublish(1, 'Chương 1', 'Nội dung'),
      'Chương 1\n\nNội dung',
    );
    assert.equal(
      formatForPublish(2, 'Chương 2: Bình minh mới', 'Nội dung'),
      'Chương 2: Bình minh mới\n\nNội dung',
    );
  });
});








