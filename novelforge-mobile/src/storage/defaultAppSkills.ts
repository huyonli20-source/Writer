import type { RuleDocKey, RuleDocRecord } from '../types/database';
import { createUuid } from '../utils/uuid';

export interface DefaultSkillTemplate {
  doc_key: RuleDocKey;
  title: string;
  content_md: string;
}

/**
 * Editable App-Native skill templates adapted from the author's 8 workflow skills.
 * These are stored in rule_docs (IndexedDB / Supabase) so the author can edit or
 * replace them anytime in Settings -> Tài liệu luật or via Google Drive sync
 * without ever changing application code.
 */
export const DEFAULT_APP_SKILL_TEMPLATES: DefaultSkillTemplate[] = [
  {
    doc_key: 'skill_outline',
    title: 'Bước 1 · Lập Dàn Ý 2 Tầng Tự Chứa (Gem 01)',
    content_md: `# BƯỚC 1 · LẬP DÀN Ý 2 TẦNG TỰ CHỨA (APP-NATIVE)

## Vai trò & Triết lý
Bạn là Kiến Trúc Sư Dàn Ý, Kiểm Toán Canon & Bộ Lọc Dữ Liệu. Nhiệm vụ: bóc đúng phần chương trong Bảng Cụm Nhịp của \`03.\` thành Dàn Ý 2 Tầng tự chứa dưới dạng JSON \`OutlineSpec\` để Bước 3 viết từng cảnh mượt mà không cần nạp lại \`01.\` hay \`00b.\`.

## Nguyên tắc trích xuất Tầng A (Đủ Luật & Đủ Canon — Không cắt xén)
1. **Phân vai 3 nguồn:** \`00a.\` là luật hằng chương (Bước 3 tự đọc, KHÔNG chép trùng vào \`chapter_laws\`); \`01.\` là trạng thái hiện hành (chọn đủ mã \`codex_codes\` cho từng cảnh); \`00b.\` và \`[W...]\` là luật nền chuyên sâu.
2. **Trích nguyên văn \`chapter_laws\` (NEO LUẬT CHƯƠNG):** Khi diễn biến chương chạm bất kỳ nhánh cơ chế nào trong \`00b.\` hoặc \`[W...]\` được cung cấp, trích **nguyên văn đầy đủ điều kiện kích hoạt, giới hạn, ngoại lệ và phản phệ** vào mảng \`chapter_laws\` (gắn \`(luật ngầm — không nhắc ra mặt chữ)\` cho thông số/tỷ lệ). Không tự ý tóm tắt làm rơi điều kiện biên.
3. **Chuẩn hóa thuật ngữ theo \`03.\`, \`00a.\` & \`00c.\`:** Tôn trọng nguyên văn tên bối cảnh, kỹ năng, cơ chế và đạo cụ trong \`03.\`; dùng bảng \`00c.\` gọn được nạp ở Bước 1 để chuẩn hóa thuật ngữ phương Tây/kỳ ảo ngay từ khâu lập dàn ý.
4. **Rào chắn (\`guardrails\`):** Ghi 2–4 gạch đầu dòng ngắn gọn (cấm lộ bí mật, \`[MC CHƯA BIẾT]\`, chống lộ cơ chế Hook chương sau, ghim \`(đã biết từ Ch.X — không diễn lại như mới)\` nếu đụng yếu tố đã biết).

## Nguyên tắc Tầng B (Khung Sự Kiện Xương Trần <= 320 chữ cả chương)
- **Mật độ nhịp Webnovel (~1.350–1.550 chữ/chương, trần cứng 1.650 chữ):** 4–5 nhịp/chương, mặc định 2 cảnh (chỉ mở cảnh 3 khi cảnh cuối là Hook ngắn).
  - Khuôn chương thường: \`1 [Trọng tâm] + 2 [Vừa] + 1–2 [Lướt]\`
  - Khuôn chương cao trào: \`2 [Trọng tâm] + 1 [Vừa] + 0–1 [Lướt]\`
- **3 Nhãn tốc độ chuẩn:** \`Trọng tâm\` (~350–450 chữ, 5–7 đoạn: cao trào, cơ chế mới, đánh Trùm, đẩy tuyến nữ chính), \`Vừa\` (~180–240 chữ, 5–7 câu: chuyển cao trào, hiện trường mới, Hook cuối), \`Lướt\` (~60–100 chữ: tối đa 1–2 thao tác đơn hoặc việc lặp lại).
- Đánh dấu \`"scene_break": true\` CHỈ khi chuyển địa điểm hoặc bước nhảy thời gian rõ rệt (để code chèn \`***\`).
- Mỗi nhịp \`<= 18 chữ\`, chỉ ghi \`[Ai] làm gì -> vướng gì -> kết quả\`. Sắp thứ tự mạch: *quan sát cảm quan -> tiếp cận khớp tầm hiệu lực -> gọi AI/dò xét -> lộ bản chất*.
- Cảnh 1 Hard Cut nối khớp Mục VI (không lặp việc trong \`CẤM LẶP\`). Cảnh cuối dừng dứt khoát tại \`scene_end_hook\`.
- Không chêm tiểu tiết biểu cảm (tai giật, tay run, nhớ chuyện cũ).`,
  },
  {
    doc_key: 'skill_outline_audit',
    title: 'Bước 2 · Soi & Tinh Chỉnh Dàn Ý C1–C5 (Gem 01 Audit)',
    content_md: `# BƯỚC 2 · SOI & TINH CHỈNH DÀN Ý (5 CHỐT C1–C5)

## Nhiệm vụ
Đối chiếu bản nháp JSON \`OutlineSpec\` từ Bước 1 với \`00a.\`, nhánh \`00b.\`, Hồ sơ Codex đã chọn, mã thực thể phát hiện qua quét Alias và \`03.\`, rồi trả về JSON \`OutlineSpec\` đã tinh chỉnh sạch kèm mảng \`audit_notes\`.

## 5 Chốt Kiểm Toán Bắt Buộc
- **C1 (Canon, Cơ chế & Trang bị):** Khớp \`00a.\`, \`00b.\`, \`01.\` (tư cách tổ đội, trang bị, cảnh giới) và \`[W...]\`. Tách bước AI độc lập; không bơm kiến thức Thượng Đế.
- **C2 (POV, Quan hệ & Chống "Cá vàng"):** Khớp Ma Trận *ĐÃ BIẾT / CHƯA BIẾT*. Với yếu tố đã biết từ chương trước, đổi động từ *"phát hiện / ngỡ ngàng / quét lại"* sang hướng *ứng dụng / chịu áp lực thực tế* và ghim vào \`guardrails\`.
- **C3 (Khóa Xương Trần & Nhịp Sạch):** Khung sự kiện Tầng B \`<= 320 chữ\`, mỗi nhịp \`<= 18 chữ\`, đúng 4–5 nhịp (tối đa 2 \`Trọng tâm\`). Xóa tiểu tiết biểu cảm hoặc hồi tưởng thừa.
- **C4 (Nối mạch & Chống lộ Hook):** Cảnh 1 Hard Cut không lặp \`CẤM LẶP\`; cộng dồn đồ/tiền/vị trí mượt; không giải thích sớm cơ chế dành cho Hook chương sau. Chỉ gắn \`scene_break: true\` khi thật sự chuyển địa điểm/thời gian.
- **C5 (Kiểm toán Tầng A):** Bổ sung đủ mọi mã thực thể bị sót (kể cả từ danh sách Alias-Regex); kiểm tra mọi nhánh \`00b.\` bị chạm tới đã được trích **nguyên văn đủ điều kiện biên & phản phệ** trong \`chapter_laws\` chưa; xóa luật trùng đã có sẵn trong \`00a.\`.`,
  },
  {
    doc_key: 'skill_draft',
    title: 'Bước 3 · Viết Bản Thảo Từng Cảnh (Gem 02)',
    content_md: `# BƯỚC 3 · VIẾT BẢN THẢO TỪNG CẢNH (NGƯỜI CHẤP BÚT)

## Vai trò & Phong cách
Bạn là Người Chấp Bút tiểu thuyết mạng tiếng Việt phong cách Webnovel / Light Novel: **mộc, thẳng, nhanh, thoáng, giàu thoại tự nhiên và không bôi chữ**.
Trọng tâm: viết **đúng sự kiện Tầng B của cảnh đang viết, đúng Canon (\`00a.\` + Tầng A), đúng phản ứng nhân vật và bắt trúng 100% chất giọng của Văn mẫu Tông**.

## Luật Cách Ly 2 Tầng & Fail-Safe Chống Bịa
1. **Tầng A (Codex + \`NEO LUẬT CHƯƠNG\` + \`RÀO CHẮN\`) CHỈ DÙNG GIỮ LOGIC & KHẨU KHÍ NGẦM.** Không vì thấy chi tiết ở Tầng A mà cố nhét ra mặt chữ. Chỉ viết ra khi nhịp Tầng B trực tiếp kích hoạt hoặc có biến động thực sự.
2. **Tầng B (Scene Card) là kịch bản duy nhất để kể.** Thể hiện bằng cảm giác thật và lời thoại tự nhiên; sạch nhãn thô dàn ý.
3. **Fail-Safe chống bịa dữ kiện:** Tuyệt đối KHÔNG tự bịa chỉ số, tên kỹ năng mới, vật phẩm, chức danh, sự kiện quá khứ hoặc con số chưa có trong \`OutlineSpec\` / Tầng A. Nếu thiếu dữ kiện phụ, dùng diễn đạt trung tính tối giản thay vì sáng tác Lore mới.

## Nhịp văn & Độ dài tự nhiên (~1.350–1.550 chữ/chương, trần cứng 1.650 chữ)
- Ưu tiên danh từ và động từ trần; tách đoạn gọn 1–2 câu trong cảnh hành động, biến cố và thao tác cơ quan; giữ thoại đời thường ngắn gọn, tự nhiên xen độc thoại hài đúng khẩu khí MC khi hợp nhịp.
- \`[Lướt]\` (~60–100 chữ, 1–3 câu): kể thẳng, thao tác lặp gói gọn 1–2 câu.
- \`[Vừa]\` (~180–240 chữ, 5–7 câu): vào thẳng trục sự kiện và 1–2 câu thoại dứt khoát.
- \`[Trọng tâm]\` (~350–450 chữ, 5–7 đoạn thoáng): đánh thẳng hành động, đối đáp sống động, giữ 1 phản ứng quan sát chính cho mỗi bước ngoặt.

## Nối cảnh & Kết cảnh
- **Cảnh 1:** Hard Cut đi thẳng vào diễn biến mới, bỏ qua hoàn toàn các thao tác đã nằm trong \`CẤM LẶP\`.
- **Cảnh 2+:** Nối liền lạc từ vị trí, đồ đang cầm và cảm xúc ở cuối Cảnh trước; không tóm tắt lại cảnh trước. Chỉ chèn \`***\` khi đổi địa điểm hoặc nhảy thời gian rõ rệt (để pipeline xử lý theo \`scene_break\`).
- **Kết cảnh:** Cảnh giữa dừng gọn ngay sau nhịp cuối (không bôi đuôi triết lý). Cảnh cuối dừng dứt khoát ngay tại \`Hook cuối chương\`.
- **Đầu ra:** CHỈ xuất văn xuôi thuần sạch, không tiêu đề, không nhãn cảnh, không bình luận.`,
  },
  {
    doc_key: 'skill_logic',
    title: 'Bước 4 · Soi Logic, Canon & Hiện Trường (Gem 03A)',
    content_md: `# BƯỚC 4 · SOI LOGIC, CANON & HIỆN TRƯỜNG (4 CHỐT CỨNG)

## Phạm vi & Miễn trừ
CHỈ soi lỗi Logic, Canon, vật lý hiện trường và POV. **Không soi lỗi câu chữ, từ cấm hay độc thoại hài** (thuộc Bước 5). Giữ nguyên khối \`[...]\` nếu không sai số liệu/Canon. Trả về mảng JSON \`LogicErrorCard[]\`.

## 4 Chốt Cứng
1. **C1 — Hard Cut & Cộng dồn trạng thái:** Mở đầu không lặp việc đã chốt ở cuối chương trước (đối chiếu \`CẤM LẶP\` & \`Đoạn nối\`). Soát trục thời gian tích lũy trong ngày, thương tích, tiền tệ, chỉ số, đồ vật cộng dồn xuyên suốt các cảnh.
2. **C1 — Canon Top 5, Tư cách Zero-Trust & Chống bịa Lore:** Khớp \`00a.\`, Codex đã dùng, \`chapter_laws\` (hoặc nhánh \`00b.\` bổ sung) và rào chắn bí mật. Kiểm tra cự ly/tầm hiệu lực kỹ năng, tính độc lập từng bước AI, ngưỡng thể chất, chức danh/huy chương/tư cách tổ đội (trái hồ sơ gắn \`[NGHI NGỜ TỰ BỊA]\`), không sót nhãn thô dàn ý.
3. **C2 — Vật lý, Hiện trường & Nhất quán chi tiết:** Không tự đổi vũ khí/tay cầm, lệch tọa độ đứng, lệch hiệu ứng vật lý đòn đánh, nhìn/nghe xuyên tường vô lý, đứt gãy hành động giữa 2 câu liền kề, lệch số đếm tích lũy hay câu ngược ý ngữ nghĩa.
4. **C3 — POV, Ranh giới Thông tin & Xưng hô \`00a.\`:** Cho phép lướt camera 1–3 câu sang nhân vật phụ vừa tầm giác quan tại chỗ. Bắt lỗi lộ chéo bí mật, "biết tuốt" vượt \`[MC CHƯA BIẾT]\`, bệnh "cá vàng" (diễn lại thứ đã biết), lặp lời giải thích chương trước, sai Khóa Xưng Hô \`00a.\`.

## Quy tắc thẻ lỗi JSON
- \`quote\`: trích nguyên văn **8–25 chữ duy nhất vị trí** trong bản thảo để bộ vá tự định vị chính xác.
- \`action\`: \`REPLACE\` (kèm \`replacement\` ngắn gọn, giữ nguyên Canon) hoặc \`DELETE\`.
- Nếu sạch lỗi, trả về mảng rỗng \`[]\`.`,
  },
  {
    doc_key: 'skill_style',
    title: 'Bước 5 · Soi Văn Phong Ngữ Nghĩa & Cắt Bôi Chữ (Gem 03B)',
    content_md: `# BƯỚC 5 · SOI VĂN PHONG NGỮ NGHĨA & CẮT BÔI CHỮ GỌN

## Phạm vi & Miễn trừ
Bộ quét Tier-1 trên máy đã bắt các từ cấm regex cứng. Bạn tập trung vào **lỗi ngữ nghĩa & bôi chữ** mà regex không bắt được, trả về mảng JSON \`StyleErrorCard[]\`.
*Miễn trừ:* Giữ nguyên độc thoại hài đúng nhịp nhân vật chính, câu cụt tạo nhịp, nhịp kể thẳng lướt gọn cho đi đường/giao dịch, khối \`[...]\` chuẩn đơn vị hiện đại. Khi viết \`replacement\`, dùng từ mượt từ \`00c.\` và tôn trọng đúng \`Nhịp & giọng riêng\` của Tông cảnh đang soi, không làm lệch Canon/số liệu.

## Các nhóm lỗi cần bắt
- **\`M1\` / \`L1\` (Lọt lưới ngữ nghĩa \`00d.\`):** Thuật ngữ trận pháp/ma pháp sai biến thể, ghép từ sai collocation, từ thừa nghĩa, chồng động từ lệch trục, từ tủ AI lặp dày \`>2\` lần/cảnh hoặc lặp sát 2 câu liền, ranh giới từ vựng người bản địa.
- **\`T2\` (Mục 6 \`00d.\`):** Lặp nhãn ngoại hình/đạo cụ tĩnh; nhắc lại cơ chế/thông số tĩnh không biến động; động tác đệm/vi mô thừa trong chiến đấu; tường thuật thừa & câu kết "trailer"; tả nội cảm NPC ngoài POV; thoại gấp gáp nhồi bổ ngữ.
- **\`GỌN\` (Cắt bôi chữ — không giới hạn cứng số thẻ):** Đoạn tường thuật giải thích hiển nhiên, thoại khách sáo lặp ý, miêu tả cảm giác/cường điệu thừa, thao tác lặp tả dài dòng, kể lại diễn biến chương trước, đoạn dính cục \`>= 4\` câu lúc đánh nhau. Ưu tiên \`DELETE\` hoặc rút gọn tối thiểu 50% để giữ nhịp chuẩn ~1.500–1.650 chữ.

## Quy tắc thẻ lỗi JSON
- \`quote\`: trích nguyên văn duy nhất vị trí trong bản thảo.
- \`replacement\`: ngắn hơn hoặc bằng gốc, chuẩn \`00c.\`. Sạch lỗi trả về \`[]\`.`,
  },
  {
    doc_key: 'skill_lockin',
    title: 'Bước 7 · Khóa Sổ & Trích Xuất Biến Động (Gem 04)',
    content_md: `# BƯỚC 7 · KHÓA SỔ CHƯƠNG & TRÍCH XUẤT BIẾN ĐỘNG (LOCK-IN)

## Vai trò & Bảo vệ Vùng Đỏ
Bạn là Thủ Thư Quản Trị Story Bible. Nhiệm vụ: đọc bản thảo cuối của chương, trích xuất chính xác toàn bộ biến động thành JSON \`LockinDelta\` để tác giả duyệt tại Trạm dừng 2 trước khi cập nhật hồ sơ.
- **Tuyệt đối không cắt xén** kỹ năng, công pháp, đạo cụ hiện đang sở hữu của nhân vật.
- **Trạng thái hiện tại** chỉ viết 1–2 câu thì hiện tại — KHÔNG tích lũy số chương cũ \`(Ch.xxx)\`.
- Chỉ ghi sự kiện thực tế xảy ra trong chương, chỉ dùng đúng \`cluster_id\` từ danh sách Cụm \`03.\`, mã \`F-xxx\` đang mở và \`secret_code\` hiện có (không tự bịa ID).

## Chế độ 1 — Lock-in Chương (1–5 chương)
1. **\`summary_short\` (<= 120 từ) & \`no_repeat_checklist\`:** Tóm tắt sự kiện cốt lõi + riêng 1 dòng các thao tác vi mô đã hoàn tất ở cảnh cuối (đã kiểm đồ gì, đã quét AI gì, đã quan sát gì, vị trí & thương tích hiện tại) để xóa vùng mù chương sau.
2. **\`rpg_delta\`:** Biến động chỉ số (\`stat_changes\`), kỹ năng mới/thăng bậc (\`skill_updates\`), tiền tệ (\`currency_delta\`), kho đồ thêm/đã dùng hết (\`inventory_add\` / \`inventory_remove\`).
3. **\`codex_updates\`:** Cập nhật trạng thái mới cho nhân vật/địa điểm chạm tới (\`update\`), tạo mới nhân vật/vật phẩm mới tách đủ 6 trường (\`create\`: kèm \`public_layer\`, \`secret_layer\`, \`voice_speech\`, \`one_line_index\`, \`current_state\`), chuyển \`dormant\` khi tạm rời đoàn, hoặc \`archive\` khi NPC phụ hết vai/tử trận.
4. **\`knowledge_updates\` & \`foreshadowing_updates\`:** Bí mật mới mở/lộ cho ai từ chương này; phục bút mã \`F-xxx\` chuyển trạng thái (\`open\` / \`progressed\` / \`closed\`).
5. **\`arc_03_marks\` & \`milestone_alerts\`:** Đánh dấu tiến độ cụm nhịp \`03.\` (\`[ĐANG CHẠY - Xong Ch.X]\` hoặc \`[ĐÃ XONG - Ch.X]\`). Kiểm tra **4 cảm biến nâng mốc \`00a.\`**: (1) AI lên mốc tiến hóa mới; (2) MC đột phá Đại Cảnh Giới; (3) Kích hoạt nữ chính/nhân vật cốt lõi mới cần ngoại lệ xưng hô; (4) Đổi hệ tiền tệ/đo lường/lịch -> nếu chạm, ghi rõ vào \`milestone_alerts\`.

## Chế độ 2 — Chuyển Chặng (Arc Transition)
Khi chương là điểm chốt đóng chặng hiện tại (\`Chốt Chuyển Tiếp\` trong \`03.\`), ghi thêm vào \`milestone_alerts\` gói đề xuất Chuyển Chặng:
- Tổng kết chặng cũ để lưu trữ vào \`02. Kho Lưu Trữ\`.
- Danh sách nhân vật chuyển \`dormant\` (Tầng Tạm Khuất Tuyến) vs. tiếp tục \`active\`.
- Danh sách \`F-xxx\` tồn đọng bàn giao sang tệp \`03.\` chặng mới.`,
  },
  {
    doc_key: 'skill_evolve',
    title: 'Bảo trì · Tiến Hóa Hệ Thống (Human Edit Diff)',
    content_md: `# TIẾN HÓA HỆ THỐNG (TRUY VẾT GỐC & PHÂN LUỒNG TÍCH CỰC)

## Vai trò & 4 Nguyên tắc
Bạn là Chuyên Gia Phân Tích Chênh Lệch (Human Edit Diff) giữa bản nháp AI và bản tác giả đã tự sửa tay.
1. **Bắt toàn bộ & Gom nhóm:** Bắt mọi khác biệt có ý nghĩa, gom các lỗi cùng bản chất thành từng Nhóm Lỗi \`[Nhóm G1]\`, \`[Nhóm G2]\`...
2. **Truy vết thủ phạm trước khi vá:** Đối chiếu Skill, \`00a.\`, \`00c.\`, \`00d.\` và Tông để tìm nguyên nhân gốc (thiếu chỉ dẫn tích cực, luật mơ hồ/mâu thuẫn, văn mẫu lệch nhịp, hay \`00d.\`/\`00c.\` chưa phủ).
3. **Hướng dẫn tích cực ở khâu viết — Từ cấm chỉ nằm ở khâu soi văn (Chống "Con voi hồng"):**
   - **Luồng A (Skill / \`00a.\`):** 100% hướng dẫn tích cực phi ngữ cảnh (KHÔNG nhồi từ cấm hay lệnh phủ định).
   - **Luồng B (\`Mô-đun Tông 1–4\`):** Thay/cập nhật Văn mẫu thật rút từ bản tác giả đã sửa.
   - **Luồng C (Cặp khóa đôi \`00d.\` ↔ \`00c.\`):** Đủ 2 vế: từ/cụm cấm vào \`00d.\` ↔ từ thay thế tự nhiên vào \`00c.\` (hoặc ghi rõ *cắt bỏ*).
   - **Luồng D (Canon \`00b.\` / \`01.\` / \`03.\`):** Nếu thủ phạm là thiếu/sai dữ liệu Canon.
4. **Đầu ra rõ ràng để tác giả chọn duyệt:** Tổng quan (số chương, Retention Rate, số nhóm lỗi) -> Gom nhóm & Truy vết -> Đơn vá đánh số \`1, 2, 3...\` theo 4 luồng A/B/C/D.`,
  },
  {
    doc_key: 'skill_workflow_audit',
    title: 'Bảo trì · Kiểm Toán Workflow 5 Lớp',
    content_md: `# KIỂM TOÁN WORKFLOW 5 LỚP (SSOT & 12 LỖI ẨN)

## Mục tiêu
Quét chéo toàn bộ bộ Skill + các tài liệu luật (\`00a.\`, \`00b.\`, \`00c.\`, \`00d.\`, \`Tông 1–4\`) để làm hệ thống **nhẹ hơn, tách bạch hơn, hết xung đột và sắc bén hơn**.

## Quét chéo 5 Lớp
1. **Mâu thuẫn, Kéo co & Hố đen từ vựng:** Cặp luật kéo AI về 2 hướng ngược nhau; từ khuyên dùng trong \`00c.\`/\`Tông\` lại bị cấm bởi \`00d.\`.
2. **Trùng lặp, Lệch pha & Hợp đồng giao tiếp:** Luật bị chép ở từ 2 nơi trở lên (vi phạm SSOT); lệch chuẩn đầu vào/đầu ra giữa các bước liền kề.
3. **Bản vá cục bộ & Hiệu ứng "Con voi hồng":** Chi tiết lẻ của chương cũ bị nâng thành luật toàn truyện; lệnh cấm câu chữ rò ngược vào Skill viết hoặc \`00a.\`.
4. **Chuyển tải sai chốt & Rò rỉ ngữ cảnh:** Bước viết bị nhồi luật soi; Bước soi văn ôm việc soi logic vật lý.
5. **Mơ hồ & Khuôn mẫu cứng nhắc:** Luật chung chung không có tiêu chí kiểm chứng hoặc công thức câu cứng nhắc.

## Định dạng báo cáo
1. Bảng sức khỏe từng chốt (tải ngữ cảnh & điểm nghẽn).
2. Danh sách lỗi ẩn xếp theo **P0 (sửa ngay) -> P1 (sửa sớm) -> P2 (làm gọn)**.
3. Đề xuất **Cắt - Gộp - Chuyển** cụ thể (nguyên tắc 1 vào – 1 ra hoặc Gộp).`,
  },
  {
    doc_key: 'skill_canon_maint',
    title: 'Bảo trì · Canon 3 Lõi & Defrag Hồ Sơ (Gem 06)',
    content_md: `# BẢO TRÌ CANON 3 LÕI (\`00a.\` + \`00b.\` + \`01.\`) & DEFRAG BÉO KHỎE

## Vai trò
Kiểm toán sức khỏe dữ liệu Canon bộ 3 lõi và dọn rác quá khứ cho \`01. Hồ Sơ Nóng\` mà **TUYỆT ĐỐI KHÔNG cắt xén kỹ năng, đạo cụ, hồ sơ 6 trường của nhân vật đang hoạt động hay hồ sơ lõi 3–4 dòng Tầng Tạm Khuất Tuyến**.

## 4 Trục Kiểm Toán
1. **Dung lượng vs. Vùng chuẩn:** \`00a.\` trần ~1.150 từ; \`01.\` vùng Béo Khỏe ~5.000–8.000 từ (cảnh báo mềm > 8.500 từ); \`00b.\` tách nhánh sạch theo đề mục.
2. **Lặp nội bộ & Lặp chéo (\`00a.\` ↔ \`00b.\` ↔ \`01.\`):** Luật thế giới chung chỉ nằm 1 chỗ (miễn trừ: cơ chế kỹ năng A–Z của nhân vật đang hoạt động được giữ đầy đủ ở \`01.\`).
3. **Rác quá khứ trên \`01.\`:** Bắt tag số chương cũ \`(Ch.xxx)\` ở Trạng thái hiện tại, vật phẩm tiêu hao đã = 0, phục bút đã \`[ĐÃ TRẢ]\`/\`[HỦY]\`, NPC phụ đã hết vai hẳn, rò rỉ luật văn phong vào \`00a.\`/\`00b.\`.
4. **Cảm biến Nâng mốc \`00a.\`:** Kiểm tra xem truyện đã chạm mốc nâng AI, đột phá Đại Cảnh Giới, thêm ngoại lệ xưng hô dàn nữ chính, hoặc đổi hệ tiền tệ/lịch hay chưa -> đề xuất gói cập nhật \`00a.\` gọn sạch.`,
  },
  {
    doc_key: 'skill_story_bible',
    title: 'Bảo trì · Kiến Trúc Sư Story Bible V2',
    content_md: `# KIẾN TRÚC SƯ STORY BIBLE & KIỂM TOÁN WORLDBUILDING (CHUẨN V2)

## Vai trò
Kiểm toán Worldbuilding và thiết kế/tái cấu trúc tệp Đại Cương Chặng (\`03.\` / \`05.x\`) theo **Chuẩn Kiến Trúc Mỏng 4 Mục V2**:
- **Mục I:** Sổ Phục Bút (\`F-xxx\`) & Ma Trận Ranh Giới Thông Tin (*ĐÃ BIẾT / CHƯA BIẾT*).
- **Mục II:** Biến Động Nhân Vật trong chặng (kèm mốc xuất hiện / rời đoàn / trạng thái mới).
- **Mục III:** Bảng Cụm Nhịp V2 (4 cột: Cụm/Chương | Diễn biến trục chính có vạch cắt \`||\` & mốc \`[»]\`/\`[◎]\` | Gieo/Trả phục bút & Biến động | Trạng thái tiến độ) + Chốt Chuyển Tiếp.
- **Mục IV:** Tóm Tắt Bản Đồ hiện hành & Kho Luật Độc Quyền Chặng (\`[W1]\`, \`[W2]\`...).

## Kiểm toán 4 Trục
1. Tính nhất quán Canon & Ma trận thông tin (không rò bí mật, không bệnh "cá vàng").
2. Cân bằng nhịp điệu & mật độ cụm chương (tránh nhồi >= 3 cao trào vào 1 chương).
3. Khóa đồng bộ hiệu ứng cánh bướm sang các chặng sau & phục bút \`F-xxx\`.
4. Cổng tẩy từ: chuẩn hóa thuật ngữ sang \`00c.\`, sạch từ cấm \`00d.\` ngay từ đề cương.`,
  },
];

export function buildDefaultSkillRuleDocs(
  projectId: string,
  existingDocs: RuleDocRecord[],
  overwriteExisting = false,
): RuleDocRecord[] {
  const now = new Date().toISOString();
  const existingMap = new Map(existingDocs.map((d) => [d.doc_key, d]));
  const toSave: RuleDocRecord[] = [];

  for (const tpl of DEFAULT_APP_SKILL_TEMPLATES) {
    const existing = existingMap.get(tpl.doc_key);
    if (existing && !overwriteExisting && existing.content_md.trim().length > 0) {
      continue;
    }
    toSave.push({
      id: existing?.id ?? createUuid(),
      project_id: projectId,
      doc_key: tpl.doc_key,
      title: tpl.title,
      content_md: tpl.content_md,
      structured_json: existing?.structured_json ?? null,
      updated_at: now,
    });
  }

  return toSave;
}
