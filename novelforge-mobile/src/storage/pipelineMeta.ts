import type { RuleDocKey, StepModelSlot } from '../types/database';
import type { PipelineCheckpointData, PipelineStepKey } from '../types/pipeline';

export const DEFAULT_PROJECT_ID = '00000000-0000-4000-8000-000000000000';

/**
 * 1-tap 100% DeepSeek Optimal Routing Matrix:
 * - deepseek-reasoner (thinking: on) for heavy multi-source reasoning steps (B1 Outline, B2 Outline Audit, B4 Logic Audit)
 * - deepseek-chat (thinking: off) for natural Vietnamese prose & fast structured JSON steps (B3 Draft, B5 Style Audit, B7 Lock-In)
 */
export const DEEPSEEK_OPTIMAL_MATRIX: Record<string, StepModelSlot> = {
  step1_outline: { provider: 'deepseek', model: 'deepseek-reasoner', thinking: 'on' },
  step2_outline_audit: { provider: 'deepseek', model: 'deepseek-reasoner', thinking: 'on' },
  step3_draft: { provider: 'deepseek', model: 'deepseek-chat', thinking: 'off' },
  step4_logic_audit: { provider: 'deepseek', model: 'deepseek-reasoner', thinking: 'on' },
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
  { key: 'skill_logic', label: 'Bước 4 · Soi logic' },
  { key: 'skill_style', label: 'Bước 5 · Soi văn' },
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
    title: 'Bước 1 · Lập Dàn Ý Cảnh & Chọn Hồ Sơ',
    skillDocKey: 'skill_outline',
    description: 'Đọc chỉ mục tóm tắt 1 dòng của Hồ sơ đang dùng (01.) và cụm nhịp Chặng (03.) để chia Thẻ Cảnh.',
  },
  {
    key: 'step2_outline_audit',
    index: 2,
    shortLabel: 'Soi dàn ý',
    title: 'Bước 2 · Soi Dàn Ý & Ma Trận Nhận Thức',
    skillDocKey: 'skill_outline_audit',
    description: 'Kiểm tra rào chắn Ai biết / Chưa biết ([GÓC NHÌN CHƯA BIẾT]) và danh sách cấm lặp từ chương trước.',
  },
  {
    key: 'step3_draft',
    index: 3,
    shortLabel: 'Viết nháp',
    title: 'Bước 3 · Viết Bản Thảo (Từng cảnh / Cả chương)',
    skillDocKey: 'skill_draft',
    description: 'Viết văn xuôi sạch bám sát Tông giọng đang chọn, Chỉ số & Kho đồ và đoạn nối chương trước.',
  },
  {
    key: 'step4_logic_audit',
    index: 4,
    shortLabel: 'Soi logic',
    title: 'Bước 4 · Soi Logic, Trần Chỉ Số & Luật Chặng',
    skillDocKey: 'skill_logic',
    description: 'Đối chiếu quy luật thế giới, trần chỉ số, số lượng vật phẩm và mốc thời gian.',
  },
  {
    key: 'step5_style_audit',
    index: 5,
    shortLabel: 'Soi văn',
    title: 'Bước 5 · Soi Văn Phong & Khẩu Khí',
    skillDocKey: 'skill_style',
    description: 'Tinh chỉnh khẩu khí từng nhân vật, xóa nội cảm nhân vật phụ ngoài góc nhìn và cắt câu thừa.',
  },
  {
    key: 'step6_patch',
    index: 6,
    shortLabel: 'Áp dụng sửa',
    title: 'Bước 6 · Tự Động Áp Dụng Sửa Lỗi Cứng (0 tốn phí)',
    isPureCode: true,
    description: 'Bộ xử lý thuần mã lệnh tự động thay thế từ cấm 00d sang gợi ý chuẩn 00c không tốn chữ AI.',
  },
  {
    key: 'step7_lockin',
    index: 7,
    shortLabel: 'Khóa sổ',
    title: 'Bước 7 · Khóa Sổ Chương & Trích Xuất Biến Động',
    skillDocKey: 'skill_lockin',
    description: 'Tạo tóm tắt ngắn (<=120 từ), xem trước biến động Hồ sơ, cắt đoạn nối 200–250 từ và chụp bản sao lưu.',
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
