import type { PipelineCheckpointData, PipelineStepKey } from '../types/pipeline';

export const SEED_PROJECT_ID = '11111111-1111-4111-8111-111111111137';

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
    description: 'Đọc chỉ mục tóm tắt 1 dòng của Hồ sơ đang dùng (01.) và cụm nhịp Chặng 03. để chia Thẻ Cảnh.',
  },
  {
    key: 'step2_outline_audit',
    index: 2,
    shortLabel: 'Soi dàn ý',
    title: 'Bước 2 · Soi Dàn Ý & Ma Trận Nhận Thức',
    skillDocKey: 'skill_outline_audit',
    description: 'Kiểm tra rào chắn Ai biết / Chưa biết ([MC CHƯA BIẾT]) và danh sách cấm lặp từ chương trước.',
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
    description: 'Đối chiếu quy luật Tam Vị Linh Hoàn, trần chỉ số (48), số lượng vật phẩm và mốc thời gian.',
  },
  {
    key: 'step5_style_audit',
    index: 5,
    shortLabel: 'Soi văn',
    title: 'Bước 5 · Soi Văn Phong & Khẩu Khí Tây Huyễn',
    skillDocKey: 'skill_style',
    description: 'Tinh chỉnh khẩu khí (Ryan, Mia, Julia, Lilith), xóa nội cảm NPC ngoài góc nhìn và cắt câu thừa.',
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
    selected_codex_codes: [
      'CHAR_RYAN',
      'CHAR_MIA',
      'CHAR_JULIA',
      'CHAR_LILITH',
      'LOC_TANG40',
      'LAW_LINHHOAN',
    ],
  };
}
