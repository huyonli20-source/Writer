import type { RuleDocKey, StepModelSlot } from '../types/database';
import type { PipelineCheckpointData, PipelineStepKey } from '../types/pipeline';

export const DEFAULT_PROJECT_ID = '00000000-0000-4000-8000-000000000000';

/**
 * 1-tap 100% DeepSeek Cost-Optimal Routing Matrix (target 200–400đ/chương):
 * - deepseek-chat (thinking: off) for ALL steps by default (~99% L1 cache hit via 00a. only)
 * - Users can still toggle deepseek-reasoner manually per step in Settings
 */
export const DEEPSEEK_OPTIMAL_MATRIX: Record<string, StepModelSlot> = {
  step1_outline: { provider: 'deepseek', model: 'deepseek-chat', thinking: 'off' },
  step2_outline_audit: { provider: 'deepseek', model: 'deepseek-chat', thinking: 'off' },
  step3_draft: { provider: 'deepseek', model: 'deepseek-chat', thinking: 'off' },
  step4_logic_audit: { provider: 'deepseek', model: 'deepseek-chat', thinking: 'off' },
  step5_style_audit: { provider: 'deepseek', model: 'deepseek-chat', thinking: 'off' },
  step7_lockin: { provider: 'deepseek', model: 'deepseek-chat', thinking: 'off' },
};

export const ALL_RULE_DOC_OPTIONS: Array<{ key: RuleDocKey; label: string }> = [
  { key: '00a', label: '00a · Luật cứng thế giới' },
  { key: '00b', label: '00b · Hệ thống & Cơ chế' },
  { key: '00c', label: '00c · Bảng từ thay thế' },
  { key: '00d', label: '00d · Danh sách từ cấm' },
  { key: 'tone_1', label: 'Tông 1 · Đời thường' },
  { key: 'tone_2', label: 'Tông 2 · Chế tạo & Suy luận' },
  { key: 'tone_3', label: 'Tông 3 · Chiến đấu' },
  { key: 'tone_4', label: 'Tông 4 · Tình cảm' },
  { key: 'skill_outline', label: 'Bước 1 · Lập dàn ý' },
  { key: 'skill_outline_audit', label: 'Bước 2 · Soi dàn ý' },
  { key: 'skill_draft', label: 'Bước 3 · Viết nháp' },
  { key: 'skill_logic', label: 'Bước 4 · Soi logic & văn' },
  { key: 'skill_style', label: 'Bước 5 · Soi văn (tùy chọn)' },
  { key: 'skill_lockin', label: 'Bước 7 · Khóa sổ' },
  { key: 'skill_evolve', label: 'Bảo trì · Tiến hóa hệ thống' },
  { key: 'skill_workflow_audit', label: 'Bảo trì · Kiểm toán Workflow' },
  { key: 'skill_canon_maint', label: 'Bảo trì · Canon 3 lõi' },
  { key: 'skill_story_bible', label: 'Bảo trì · Kiến trúc Story Bible' },
];

export const PIPELINE_STEPS_META: Array<{
  key: PipelineStepKey;
  index: number;
  shortLabel: string;
  title: string;
  skillDocKey?: string;
  isPureCode?: boolean;
  description: string;
}> = [
  {
    key: 'step1_outline',
    index: 1,
    shortLabel: 'Dàn ý',
    title: 'Bước 1 · Lập Dàn Ý (1 cụm nhịp)',
    skillDocKey: 'skill_outline',
    description: 'Chỉ nạp 00a., 1 cụm nhịp sắp viết và thẻ Codex/Luật khớp từ khóa (1.500–2.000 từ).',
  },
  {
    key: 'step2_outline_audit',
    index: 2,
    shortLabel: 'Soi dàn ý',
    title: 'Bước 2 · Soi Dàn Ý (Tự bỏ qua Tông 1)',
    skillDocKey: 'skill_outline_audit',
    description: 'Chỉ đọc thẻ cảnh + thẻ Codex/Luật trong cảnh (không nạp 00b./01. đầy đủ). Tự bỏ qua với chương đời thường.',
  },
  {
    key: 'step3_draft',
    index: 3,
    shortLabel: 'Viết nháp',
    title: 'Bước 3 · Viết Bản Thảo (1.500–2.000 từ)',
    skillDocKey: 'skill_draft',
    description: 'Viết văn xuôi sạch nguyên chương (hoặc tách cảnh khi đổi Tông), bám sát Tông giọng & thẻ Codex/Luật liên quan.',
  },
  {
    key: 'step4_logic_audit',
    index: 4,
    shortLabel: 'Soi lỗi',
    title: 'Bước 4 · Soi Logic & Văn Phong (Gộp 1 lượt)',
    skillDocKey: 'skill_logic',
    description: 'Quét từ khóa bản thảo để chỉ nạp thẻ Codex/Luật liên quan; trả đồng thời thẻ Logic + Văn phong trong 1 lượt rẻ.',
  },
  {
    key: 'step5_style_audit',
    index: 5,
    shortLabel: 'Soi văn',
    title: 'Bước 5 · Soi Văn Phong Riêng (Thủ công)',
    skillDocKey: 'skill_style',
    description: 'Tùy chọn chạy riêng khi cần soi sâu khẩu khí & cắt câu thừa.',
  },
  {
    key: 'step6_patch',
    index: 6,
    shortLabel: 'Áp dụng sửa',
    title: 'Bước 6 · Tự Động Áp Dụng Sửa Lỗi Cứng (0đ)',
    isPureCode: true,
    description: 'Bộ xử lý thuần mã lệnh tự động thay thế từ cấm 00d sang gợi ý chuẩn 00c, không tốn token AI.',
  },
  {
    key: 'step7_lockin',
    index: 7,
    shortLabel: 'Khóa sổ',
    title: 'Bước 7 · Khóa Sổ & Biến Động Delta',
    skillDocKey: 'skill_lockin',
    description: 'Chỉ đối chiếu thẻ Codex/F-xxx/KM xuất hiện trong chương; cắt đoạn nối tự động bằng code.',
  },
];

export function createEmptyCheckpointData(): PipelineCheckpointData {
  return {
    step_outputs: {},
    step_statuses: {
      step1_outline: 'pending',
      step2_outline_audit: 'pending',
      step3_draft: 'pending',
      step4_logic_audit: 'pending',
      step5_style_audit: 'pending',
      step6_patch: 'pending',
      step7_lockin: 'pending',
    },
    step_errors: {},
    selected_codex_codes: [],
  };
}
