import type {
  RuleDocRecord,
  StudioSettings,
  ToneKey,
} from '../types/database';
import type { PipelineStepLog } from '../types/pipeline';
import { invokeAIProxy } from './aiClient';
import { extractCompactToneHeader } from './contextCompiler';
import { getStepSlot } from './pipelineEngine';
import { stripGemWorkflowMeta } from './ruleDocParser';
import { countWords } from './tier1Linter';

export type InlineQuickEditAction =
  | 'rewrite'
  | 'sensory'
  | 'expand'
  | 'shorten'
  | 'custom';

export const INLINE_EDIT_MAX_WORDS = 1000;
export const INLINE_EDIT_CONTEXT_CHARS = 250;

export const INLINE_QUICK_EDIT_LABELS: Record<InlineQuickEditAction, string> = {
  rewrite: 'Viết lại',
  sensory: 'Tả sâu',
  expand: 'Mở rộng',
  shorten: 'Rút gọn',
  custom: 'Lệnh riêng',
};

const ACTION_INSTRUCTIONS: Record<InlineQuickEditAction, string> = {
  rewrite:
    'Viết lại đoạn văn cho mượt mà, tự nhiên, giàu nhịp điệu, loại bỏ từ lặp hoặc sáo rỗng; giữ trọn sự kiện, thông tin và khẩu khí gốc của nhân vật.',
  sensory:
    'Tả sâu ngũ quan (thị giác, thính giác, xúc giác, khứu giác, chuyển động vật lý cụ thể), áp dụng triệt để show-don\'t-tell mà không làm chậm mạch truyện.',
  expand:
    'Mở rộng độ dài khoảng 1,4x–1,8x bằng chi tiết hành động, không gian, phản ứng cơ thể hoặc lời thoại ngắn hợp lý; TUYỆT ĐỐI cấm tự bịa nhân vật, vật phẩm hoặc lore mới.',
  shorten:
    'Rút gọn khoảng 30%–45% từ thừa và diễn giải rườm rà; giữ nguyên xương sống sự kiện, nhân quả và các câu thoại đắt.',
  custom: 'Thực hiện chính xác yêu cầu tùy chỉnh của tác giả bên dưới.',
};

const OUTPUT_RULE =
  'CHỈ trả về đoạn văn thay thế sạch để chèn thẳng vào bản thảo. KHÔNG giải thích, KHÔNG tiêu đề, KHÔNG bọc dấu ngoặc kép thừa.';

export interface BuildInlineQuickEditPromptParams {
  action: InlineQuickEditAction;
  selectedText: string;
  contextBefore?: string;
  contextAfter?: string;
  ruleDocs: RuleDocRecord[];
  chapterNum: number;
  toneKey?: ToneKey | string;
  customInstruction?: string;
}

export interface CompiledInlineQuickEditPrompt {
  layer1FrozenPrefix: string;
  layer2RoleTone: string;
  layer3DynamicPayload: string;
}

/**
 * Pure prompt builder for Inline Quick Edit.
 * Layer 1 (`00a.`) MUST remain byte-identical with `contextCompiler.ts`:
 *   `[00A · ${doc00a.title}]\n${doc00a.content_md.trim()}`
 * so DeepSeek / Gemini / OpenAI / Anthropic share the same prefix cache.
 */
export function buildInlineQuickEditPrompt(
  params: BuildInlineQuickEditPromptParams,
): CompiledInlineQuickEditPrompt {
  const {
    action,
    selectedText,
    contextBefore = '',
    contextAfter = '',
    ruleDocs,
    chapterNum,
    toneKey = 'tone_2',
    customInstruction = '',
  } = params;

  const doc00a = ruleDocs.find((d) => d.doc_key === '00a');
  const layer1FrozenPrefix = doc00a
    ? `[00A · ${doc00a.title}]\n${stripGemWorkflowMeta(doc00a.content_md)}`
    : '';

  const trimmedCustom = customInstruction.trim();
  const actionRule =
    action === 'custom' && trimmedCustom
      ? `${ACTION_INSTRUCTIONS.custom}\nYêu cầu của tác giả: ${trimmedCustom}`
      : ACTION_INSTRUCTIONS[action];

  const toneDoc = ruleDocs.find((d) => d.doc_key === toneKey);
  const rawToneGuide = toneDoc ? extractCompactToneHeader(toneDoc.content_md) : '';
  const toneGuide = rawToneGuide.slice(0, 600).trim();

  const layer2RoleTone = [
    '[VAI TRÒ · BIÊN TẬP VIÊN VĂN XUÔI TIỂU THUYẾT MẠNG TIẾNG VIỆT]',
    `Nhiệm vụ: ${INLINE_QUICK_EDIT_LABELS[action]}.`,
    actionRule,
    OUTPUT_RULE,
    ...(toneGuide ? [`[NHỊP & GIỌNG TÔNG HIỆN HÀNH]\n${toneGuide}`] : []),
  ].join('\n\n');

  const safeBefore =
    contextBefore.length > INLINE_EDIT_CONTEXT_CHARS
      ? contextBefore.slice(-INLINE_EDIT_CONTEXT_CHARS)
      : contextBefore;
  const safeAfter =
    contextAfter.length > INLINE_EDIT_CONTEXT_CHARS
      ? contextAfter.slice(0, INLINE_EDIT_CONTEXT_CHARS)
      : contextAfter;

  const layer3Parts: string[] = [
    `[THÔNG TIN CHƯƠNG]\nChương ${chapterNum} · Tông giọng ${toneKey}`,
  ];

  if (safeBefore.trim()) {
    layer3Parts.push(
      `[NGỮ CẢNH LIỀN TRƯỚC — CHỈ ĐỂ NỐI MẠCH, KHÔNG VIẾT LẠI]\n${safeBefore}`,
    );
  }

  layer3Parts.push(`[ĐOẠN VĂN CẦN CHỈNH SỬA]\n${selectedText}`);

  if (safeAfter.trim()) {
    layer3Parts.push(
      `[NGỮ CẢNH LIỀN SAU — CHỈ ĐỂ NỐI MẠCH, KHÔNG VIẾT LẠI]\n${safeAfter}`,
    );
  }

  return {
    layer1FrozenPrefix,
    layer2RoleTone,
    layer3DynamicPayload: layer3Parts.join('\n\n'),
  };
}

export interface RunInlineQuickEditParams extends BuildInlineQuickEditPromptParams {
  settings: StudioSettings;
  signal?: AbortSignal;
  onChunk?: (chunk: { type: 'thinking' | 'text'; delta: string }) => void;
}

export interface RunInlineQuickEditResult {
  text: string;
  log: PipelineStepLog;
}

export async function runInlineQuickEdit(
  params: RunInlineQuickEditParams,
): Promise<RunInlineQuickEditResult> {
  const words = countWords(params.selectedText);
  if (words === 0 || !params.selectedText.trim()) {
    throw new Error('Vui lòng bôi đen một đoạn văn có nội dung trước khi sửa nhanh.');
  }
  if (words > INLINE_EDIT_MAX_WORDS) {
    throw new Error(
      `Đoạn bôi đen đang có ${words.toLocaleString('vi-VN')} từ — vượt giới hạn tối đa ${INLINE_EDIT_MAX_WORDS.toLocaleString('vi-VN')} từ để đảm bảo chất lượng và tốc độ.`,
    );
  }
  if (params.action === 'custom' && !params.customInstruction?.trim()) {
    throw new Error('Vui lòng nhập yêu cầu tùy chỉnh trước khi chạy AI.');
  }

  const prompt = buildInlineQuickEditPrompt(params);
  const slot = getStepSlot(params.settings, 'step3_draft');

  const result = await invokeAIProxy({
    provider: slot.provider,
    model: slot.model,
    thinkingLevel: slot.thinking,
    executionMode: 'client',
    layer1FrozenPrefix: prompt.layer1FrozenPrefix,
    layer2RoleTone: prompt.layer2RoleTone,
    layer3DynamicPayload: prompt.layer3DynamicPayload,
    explicitCacheEnabled: false,
    stepKey: 'inline_quick_edit',
    signal: params.signal,
    onChunk: params.onChunk,
  });

  return {
    text: result.text.trim(),
    log: result.log,
  };
}
