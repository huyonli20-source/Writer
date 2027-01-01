import assert from 'node:assert/strict';
import test from 'node:test';
import { compileThreeLayerContext } from '../src/engines/contextCompiler';
import {
  buildInlineQuickEditPrompt,
  INLINE_EDIT_CONTEXT_CHARS,
  INLINE_EDIT_MAX_WORDS,
  runInlineQuickEdit,
  type InlineQuickEditAction,
} from '../src/engines/inlineQuickEdit';
import { findCodexSpansInText } from '../src/utils/codexHighlighter';
import type {
  ChapterRecord,
  CodexEntry,
  ProjectRecord,
  RuleDocRecord,
  StudioSettings,
} from '../src/types/database';

function makeProject(): ProjectRecord {
  return {
    id: 'proj-1',
    title: 'Dự án test Phase 5',
    current_chapter: 1,
    current_inworld_date: 'Đầu Tháng 9',
    settings: {},
    created_at: '2026-01-01T00:00:00.000Z',
  };
}

function makeRuleDoc00a(content = '  Luật bất biến về giọng văn và thế giới quan.\nDòng thứ hai.  '): RuleDocRecord {
  return {
    id: 'doc-00a',
    project_id: 'proj-1',
    doc_key: '00a',
    title: 'Hiến pháp cốt lõi',
    content_md: content,
    structured_json: null,
    updated_at: '2026-01-01T00:00:00.000Z',
  };
}

function makeChapter(chapterNum = 1): ChapterRecord {
  return {
    id: `ch-${chapterNum}`,
    project_id: 'proj-1',
    arc_code: '01.',
    chapter_num: chapterNum,
    title: 'Khởi đầu',
    status: 'drafting',
    outline_json: {
      pov_code: 'CHAR_RYAN',
      tone: 'tone_2',
      premise: 'Thử nghiệm',
      cliffhanger_goal: '',
      scene_cards: [],
    },
    scenes_json: [],
    ai_clean_draft: '',
    human_final_draft: 'Ryan bước vào căn phòng.',
    summary_short: '',
    no_repeat_checklist: '',
    bridge_excerpt: '',
    delta_log: [],
    word_count: 5,
    locked_at: null,
  };
}

function makeSettings(): StudioSettings {
  return {
    storageMode: 'local',
    routingMode: 'global',
    aiProvider: 'deepseek',
    deepseekModel: 'deepseek-flash',
    geminiModel: 'gemini-helium',
    thinkingLevel: 'off',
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
  };
}

function makeCodex(overrides: Partial<CodexEntry>): CodexEntry {
  return {
    id: overrides.id ?? 'cx-1',
    project_id: 'proj-1',
    code: overrides.code ?? 'CHAR_TEST',
    category: overrides.category ?? 'character',
    name: overrides.name ?? 'Vivian',
    aliases: overrides.aliases ?? [],
    status: overrides.status ?? 'active',
    one_line_index: overrides.one_line_index ?? 'Nhân vật thử nghiệm',
    public_layer: overrides.public_layer ?? '',
    secret_layer: overrides.secret_layer ?? '',
    voice_speech: overrides.voice_speech ?? '',
    current_state: overrides.current_state ?? '',
    metadata: overrides.metadata ?? {},
    updated_at: '2026-01-01T00:00:00.000Z',
  };
}

test('buildInlineQuickEditPrompt produces byte-identical Layer 1 prefix with compileThreeLayerContext', () => {
  const doc00a = makeRuleDoc00a();
  const project = makeProject();
  const chapter = makeChapter(3);

  const pipelineCompiled = compileThreeLayerContext({
    project,
    ruleDocs: [doc00a],
    codexEntries: [],
    knowledgeMatrix: [],
    rpgState: null,
    activeArc: null,
    chapter,
    allChapters: [chapter],
    stepKey: 'step3_draft',
    fogOfWarEnabled: true,
  });

  const quickEditCompiled = buildInlineQuickEditPrompt({
    action: 'rewrite',
    selectedText: 'Gió thổi qua khe cửa lạnh buốt.',
    ruleDocs: [doc00a],
    chapterNum: chapter.chapter_num,
    toneKey: 'tone_2',
  });

  assert.equal(
    quickEditCompiled.layer1FrozenPrefix,
    pipelineCompiled.layer1FrozenCachePrefix,
    'Layer 1 00a prefix must match contextCompiler.ts byte-for-byte',
  );
  assert.equal(
    quickEditCompiled.layer1FrozenPrefix,
    `[00A · ${doc00a.title}]\n${doc00a.content_md.trim()}`,
  );

  // Without doc 00a -> empty string
  const withoutDoc = buildInlineQuickEditPrompt({
    action: 'rewrite',
    selectedText: 'Đoạn thử nghiệm.',
    ruleDocs: [],
    chapterNum: 1,
  });
  assert.equal(withoutDoc.layer1FrozenPrefix, '');
});

test('buildInlineQuickEditPrompt covers all 5 actions and trims contextBefore/contextAfter to 250 chars', () => {
  const doc00a = makeRuleDoc00a('Quy tắc gốc');
  const actions: InlineQuickEditAction[] = ['rewrite', 'sensory', 'expand', 'shorten', 'custom'];
  const layer2Outputs = new Set<string>();

  const longBefore = 'A'.repeat(400) + 'CUỐI_TRƯỚC';
  const longAfter = 'ĐẦU_SAU' + 'B'.repeat(400);

  for (const action of actions) {
    const res = buildInlineQuickEditPrompt({
      action,
      selectedText: 'Anh ta đặt thanh kiếm xuống bàn.',
      contextBefore: longBefore,
      contextAfter: longAfter,
      ruleDocs: [doc00a],
      chapterNum: 7,
      toneKey: 'tone_3',
      customInstruction: action === 'custom' ? 'Tăng nhịp hành động dồn dập.' : undefined,
    });
    layer2Outputs.add(res.layer2RoleTone);
    assert.match(res.layer2RoleTone, /CHỈ trả về đoạn văn thay thế sạch/);
    assert.match(res.layer3DynamicPayload, /Chương 7/);
    assert.match(res.layer3DynamicPayload, /tone_3/);
    assert.match(res.layer3DynamicPayload, /CUỐI_TRƯỚC/);
    assert.match(res.layer3DynamicPayload, /ĐẦU_SAU/);
    assert.equal(res.layer3DynamicPayload.includes('A'.repeat(INLINE_EDIT_CONTEXT_CHARS)), false);
    assert.equal(res.layer3DynamicPayload.includes('B'.repeat(INLINE_EDIT_CONTEXT_CHARS)), false);
  }

  assert.equal(layer2Outputs.size, 5, 'All 5 actions must produce distinct Layer 2 instructions');

  const customRes = buildInlineQuickEditPrompt({
    action: 'custom',
    selectedText: 'Đoạn mẫu',
    ruleDocs: [doc00a],
    chapterNum: 2,
    customInstruction: 'Đổi sang giọng hài hước.',
  });
  assert.match(customRes.layer2RoleTone, /Đổi sang giọng hài hước\./);
});

test('buildInlineQuickEditPrompt appends compact tone_2 header without sample prose and keeps Layer 1 byte-identical', () => {
  const doc00a = makeRuleDoc00a('Luật bất biến 00a.');
  const docTone2: RuleDocRecord = {
    id: 'tone-2-test',
    project_id: 'proj-1',
    doc_key: 'tone_2',
    title: 'Tông 2 · Chế tạo & Suy luận',
    content_md: [
      'Nhịp & giọng riêng: Gọn gàng, thực dụng, ưu tiên chi tiết thao tác kỹ thuật rõ ràng.',
      'Văn mẫu',
      'Đoạn văn mẫu cực dài không được nhồi vào Quick Edit.',
    ].join('\n'),
    structured_json: null,
    updated_at: new Date().toISOString(),
  };

  const compiledBase = buildInlineQuickEditPrompt({
    action: 'rewrite',
    selectedText: 'Ryan chỉnh lại mạch khắc.',
    ruleDocs: [doc00a],
    chapterNum: 12,
    toneKey: 'tone_2',
  });
  const compiledWithTone = buildInlineQuickEditPrompt({
    action: 'rewrite',
    selectedText: 'Ryan chỉnh lại mạch khắc.',
    ruleDocs: [doc00a, docTone2],
    chapterNum: 12,
    toneKey: 'tone_2',
  });

  assert.equal(compiledWithTone.layer1FrozenPrefix, compiledBase.layer1FrozenPrefix);
  assert.match(compiledWithTone.layer2RoleTone, /NHỊP & GIỌNG TÔNG HIỆN HÀNH/);
  assert.match(compiledWithTone.layer2RoleTone, /thao tác kỹ thuật rõ ràng/);
  assert.equal(
    compiledWithTone.layer2RoleTone.includes('Đoạn văn mẫu cực dài không được nhồi vào Quick Edit.'),
    false,
  );
});

test('runInlineQuickEdit rejects empty selection, >1000 words, and empty custom instruction', async () => {
  const settings = makeSettings();

  await assert.rejects(
    () =>
      runInlineQuickEdit({
        action: 'rewrite',
        selectedText: '   ',
        ruleDocs: [],
        chapterNum: 1,
        settings,
      }),
    /bôi đen/,
  );

  const overLimit = Array.from({ length: INLINE_EDIT_MAX_WORDS + 5 }, (_, i) => `từ${i}`).join(' ');
  await assert.rejects(
    () =>
      runInlineQuickEdit({
        action: 'rewrite',
        selectedText: overLimit,
        ruleDocs: [],
        chapterNum: 1,
        settings,
      }),
    /1\.000|1,000/,
  );

  await assert.rejects(
    () =>
      runInlineQuickEdit({
        action: 'custom',
        selectedText: 'Một câu hợp lệ để sửa.',
        customInstruction: '   ',
        ruleDocs: [],
        chapterNum: 1,
        settings,
      }),
    /yêu cầu tùy chỉnh/,
  );
});

test('findCodexSpansInText enforces Vietnamese boundaries, smart-case, exclude_terms, and ignores archived/relationship', () => {
  const entries: CodexEntry[] = [
    makeCodex({
      id: 'id-an',
      code: 'CHAR_AN',
      name: 'An', // short single word -> default smart case (case_sensitive: true)
      aliases: [],
    }),
    makeCodex({
      id: 'id-bac',
      code: 'CHAR_BAC',
      name: 'Bắc',
      metadata: { exclude_terms: ['phương Bắc'] },
    }),
    makeCodex({
      id: 'id-arch',
      code: 'CHAR_OLD',
      name: 'Hùng',
      status: 'archived',
    }),
    makeCodex({
      id: 'id-rel',
      code: 'REL_MATRIX',
      category: 'relationship',
      name: 'Quan hệ',
    }),
  ];

  const text = 'Hôm nay an tâm lắm, còn An đi về phương Bắc gặp Bắc. Hùng và Quan hệ không soi.';
  const spans = findCodexSpansInText(text, entries);

  assert.deepEqual(
    spans.map((s) => ({ entryId: s.entryId, text: s.text })),
    [
      { entryId: 'id-an', text: 'An' },
      { entryId: 'id-bac', text: 'Bắc' },
    ],
  );
});

test('findCodexSpansInText prefers longest match and never overlaps Tier-1 Linter excludedRanges', () => {
  const entries: CodexEntry[] = [
    makeCodex({
      id: 'id-short',
      code: 'CHAR_VIVIAN_SHORT',
      name: 'Vivian',
    }),
    makeCodex({
      id: 'id-full',
      code: 'CHAR_VIVIAN_FULL',
      name: 'Vivian Violet',
      aliases: ['Vivi'],
    }),
  ];

  const text = 'Vivian Violet gọi Vivi rồi quay sang Vivian cười.';
  const secondVivianStart = text.lastIndexOf('Vivian');
  const excludedRanges = [{ start: secondVivianStart, end: secondVivianStart + 'Vivian'.length }];

  const spans = findCodexSpansInText(text, entries, excludedRanges);

  assert.deepEqual(
    spans.map((s) => ({ entryId: s.entryId, text: s.text, start: s.start })),
    [
      { entryId: 'id-full', text: 'Vivian Violet', start: 0 },
      { entryId: 'id-full', text: 'Vivi', start: text.indexOf('Vivi', 10) },
    ],
  );

  // Verify ascending sort order
  for (let i = 1; i < spans.length; i += 1) {
    assert.ok(spans[i].start >= spans[i - 1].end, 'Returned spans must be non-overlapping and sorted');
  }
});
