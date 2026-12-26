import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { describe, it } from 'node:test';
import {
  applyAllSoftFixCards,
  applyDeterministicPatches,
  applyHardFixesWithTracking,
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
import { formatVnd } from '../src/engines/aiClient';
import {
  classifyDriveFileName,
  extractDriveFolderId,
  isDriveBridgeConfigured,
  listDriveFiles,
  readDriveDocMarkdown,
  resolveDriveSyncMode,
  saveDriveBackup,
  setGoogleDriveSession,
  signOutGoogleDrive,
} from '../src/engines/driveSyncClient';
import { formatForPublish } from '../src/utils/publishFormat';
import {
  computeBridgeExcerpt,
  computeRetentionRate,
  countWords,
  runTier1Lint,
} from '../src/engines/tier1Linter';
import {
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
import type { RuleDocRecord } from '../src/types/database';
import type { LintMatch } from '../src/types/linter';
import {
  commitAtomicLockinDelta,
  commitExternalStepOutput,
  createPipelineRun,
  extractJsonFromOutput,
} from '../src/engines/pipelineEngine';
import {
  compileStructuredRulesForDoc,
  extractRelevant00bBranches,
  extractSemantic00dMarkdown,
  parse00cMarkdownToRules,
  parse00dMarkdownToRules,
} from '../src/engines/ruleDocParser';
import { exportV2ArcMarkdown, parseV2ArcMarkdown } from '../src/engines/markdownArcParser';
import { parseHotProfile01Markdown } from '../src/engines/codex01Parser';
import { compileMaintenancePrompt, resolveMaintenanceSlot } from '../src/engines/maintenanceEngine';
import { buildDefaultSkillRuleDocs } from '../src/storage/defaultAppSkills';
import type { StorageAdapter } from '../src/storage/StorageAdapter';
import type { LockinDelta, LogicErrorCard, OutlineSpec, StyleErrorCard } from '../src/types/pipeline';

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

    // Layer 1 contains 00a before active sub-arc (03_STATIC) and no dynamic chapter title
    const idx00a = s1.layer1FrozenCachePrefix.indexOf('[00A');
    const idxArc = s1.layer1FrozenCachePrefix.indexOf('[ACTIVE SUB-ARC · 03_STATIC · 03.');
    assert.ok(idx00a >= 0 && idxArc > idx00a);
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
    const idxSkill = sc1.layer1FrozenCachePrefix.indexOf('[SKILL_DRAFT');
    assert.ok(idx00a >= 0 && idxSkill > idx00a);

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
    const cSkill = s5.layer1FrozenCachePrefix.indexOf('[SKILL_STYLE');
    const c00d = s5.layer1FrozenCachePrefix.indexOf('[00D · SEMANTIC-ONLY');
    const c00c = s5.layer1FrozenCachePrefix.indexOf('[00C');
    assert.ok(cSkill >= 0 && c00d > cSkill && c00c > c00d);
    assert.equal(s5.layer2RoleOrTone, '');
    assert.ok(s5.layer3SurgicalDynamicPayload.includes('TIER-1 CODE LINTER SUMMARY'));
    assert.ok(s5.fullPromptText.indexOf('<<< LAYER 1') < s5.fullPromptText.indexOf('<<< LAYER 3'));

    const s6 = compileThreeLayerContext({ ...baseInput, stepKey: 'step6_patch' });
    assert.equal(s6.cacheGroup, 'PURE_CODE');
    assert.equal(s6.estimatedLayer1Tokens, 0);
    assert.equal(s6.prefixHash, '00000000');

    const s7 = compileThreeLayerContext({ ...baseInput, stepKey: 'step7_lockin' });
    assert.equal(s7.cacheGroup, 'D');
    const d00a = s7.layer1FrozenCachePrefix.indexOf('[00A');
    const dSkill = s7.layer1FrozenCachePrefix.indexOf('[SKILL_LOCKIN');
    assert.ok(d00a >= 0 && dSkill > d00a);
    assert.equal(s7.layer2RoleOrTone, '');
    assert.ok(s7.layer3SurgicalDynamicPayload.includes('CURRENT RPG STATE'));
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
      model: 'deepseek-reasoner',
      thinkingLevel: 'on',
    });

    // Normal chapter/note names containing "Bước 3" or "step 2" mid-title must NOT be classified as skills
    assert.deepEqual(classifyDriveFileName('Chương 15 - Bước 3 tiến quân.md'), {
      docType: 'other',
      suggestedKey: null,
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


