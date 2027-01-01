import type { RuleDocKey, StepModelSlot } from '../types/database';
import type { PipelineCheckpointData, PipelineStepKey } from '../types/pipeline';

export const DEFAULT_PROJECT_ID = '00000000-0000-4000-8000-000000000000';

/**
 * 1-tap 100% DeepSeek V4 Cost-Optimal Routing Matrix:
 * - deepseek-flash: high (B1, B4), low (B2, B5, B7), off (B3 prose drafting)
 * - Users can independently choose deepseek-flash / deepseek-v4-pro and off / low / high / max per step
 */
export const DEEPSEEK_OPTIMAL_MATRIX: Record<string, StepModelSlot> = {
  step1_outline: { provider: 'deepseek', model: 'deepseek-flash', thinking: 'high' },
  step2_outline_audit: { provider: 'deepseek', model: 'deepseek-flash', thinking: 'low' },
  step3_draft: { provider: 'deepseek', model: 'deepseek-flash', thinking: 'off' },
  step4_logic_audit: { provider: 'deepseek', model: 'deepseek-flash', thinking: 'high' },
  step5_style_audit: { provider: 'deepseek', model: 'deepseek-flash', thinking: 'low' },
  step7_lockin: { provider: 'deepseek', model: 'deepseek-flash', thinking: 'low' },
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
  { key: 'skill_outline', label: 'Bước 1 · Lập & tự soi dàn ý' },
  { key: 'skill_outline_audit', label: 'Bước 2 · Soi sâu dàn ý (tùy chọn)' },
  { key: 'skill_draft', label: 'Bước 3 · Viết bản thảo' },
  { key: 'skill_logic', label: 'Bước 4 · Soi Logic, Canon & Xưng hô' },
  { key: 'skill_style', label: 'Bước 5 · Soi Văn 00d. + Gu [GU] + GỌN' },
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
    title: 'Bước 1 · Lập & Tự Soi Dàn Ý (1.600–1.800 chữ)',
    skillDocKey: 'skill_outline',
    description:
      'Lập 4–5 nhịp từ 1 cụm 03., chắt lọc 5–10 cụm 00c. vào vocab_hints, tự kiểm C1–C5 + quét Alias-Regex.',
  },
  {
    key: 'step2_outline_audit',
    index: 2,
    shortLabel: 'Soi dàn ý',
    title: 'Bước 2 · Soi Sâu Dàn Ý (Tùy chọn chương nặng)',
    skillDocKey: 'skill_outline_audit',
    description:
      'Chỉ chạy khi tắt "Dàn ý 1 lượt" hoặc bấm chạy riêng cho chương nặng cơ chế; trả diff patches gọn nhẹ.',
  },
  {
    key: 'step3_draft',
    index: 3,
    shortLabel: 'Viết nháp',
    title: 'Bước 3 · Viết Bản Thảo (1.600–1.800 chữ · <=1.900)',
    skillDocKey: 'skill_draft',
    description:
      'Viết gộp cùng Tông, tách cảnh khi đổi Tông, sạch voi hồng; dùng tự nhiên vocab_hints khi hợp ngữ cảnh.',
  },
  {
    key: 'step4_logic_audit',
    index: 4,
    shortLabel: 'Soi Logic',
    title: 'Bước 4 · Soi Logic, Canon & Xưng Hô (Chế độ A)',
    skillDocKey: 'skill_logic',
    description:
      'Đối chiếu 00a., Codex, Quan hệ, Ma trận nhận thức & Luật; hỗ trợ công tắc "Soi gộp B4+B5" cho chương nhẹ.',
  },
  {
    key: 'step5_style_audit',
    index: 5,
    shortLabel: 'Soi Văn/Gu',
    title: 'Bước 5 · Soi Văn 00d. + Soi Gu [GU] + GỌN (Chế độ B)',
    skillDocKey: 'skill_style',
    description:
      'Đối chiếu 00d. Phần II và Văn mẫu gốc Mô-đun Tông để bắt lỗi văn phong (T2), lỗi gu ([GU]) và cắt bôi chữ (GỌN).',
  },
  {
    key: 'step6_patch',
    index: 6,
    shortLabel: 'Áp dụng sửa',
    title: 'Bước 6 · Vá Sạch Bằng Code (0đ)',
    isPureCode: true,
    description:
      'Áp lỗi cứng 00d. Phần I + C1 thuần code (0 token) và mở duyệt thẻ mềm C2/C3/T2/GU/GỌN.',
  },
  {
    key: 'step7_lockin',
    index: 7,
    shortLabel: 'Khóa sổ',
    title: 'Bước 7 · Khóa Sổ & Biến Động Delta',
    skillDocKey: 'skill_lockin',
    description:
      'Trích xuất biến động kèm evidence_quote nguyên văn từ bản thảo; cắt đoạn nối tự động bằng code.',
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
