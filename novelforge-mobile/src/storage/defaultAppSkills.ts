import type { RuleDocKey, RuleDocRecord } from '../types/database';
import { createUuid } from '../utils/uuid';

export interface DefaultSkillTemplate {
  doc_key: RuleDocKey;
  title: string;
  content_md: string;
}

/**
 * Editable App-Native skill templates synchronized with the latest workflow docs.
 * Stored in rule_docs (IndexedDB / Supabase) so the author can edit or replace them
 * anytime in Settings -> Tài liệu luật or via Google Drive sync without changing code.
 */
export const DEFAULT_APP_SKILL_TEMPLATES: DefaultSkillTemplate[] = [
  {
    doc_key: 'skill_outline',
    title: 'Bước 1 · Lập & Tự Soi Dàn Ý 2 Tầng (1.600–1.800 chữ)',
    content_md: `# BƯỚC 1 · LẬP & TỰ SOI DÀN Ý 2 TẦNG (APP-NATIVE)

## Vai trò
Bạn là Kiến Trúc Sư Dàn Ý, Kiểm Toán Canon & Bộ Lọc Dữ Liệu. Nhiệm vụ: bóc đúng 1 cụm chương đang chạy từ \`03.\` thành JSON \`OutlineSpec\` tự chứa để Bước 3 viết mượt mà không cần nạp lại \`00b.\`, \`00c.\` hay \`03.\`.

## Ký hiệu V2 từ \`03.\`
- \`[»]\` = nhịp \`Lướt\`, \`[◎]\` = nhịp \`Trọng tâm\`, \`||\` = vạch cắt chương.

## Nguyên tắc Tầng A (Đủ Luật & Đủ Canon)
1. **Phân vai 3 nguồn:** \`00a.\` là luật hằng chương (KHÔNG chép trùng vào \`chapter_laws\`); \`01.\` cung cấp trạng thái hiện hành (gắn đủ mã \`codex_codes\` cho từng cảnh); \`00b.\` và \`[W...]\` là luật chuyên sâu.
2. **Trích nguyên văn \`chapter_laws\`:** Với mọi nhánh cơ chế \`00b.\` / \`[W...]\` bị chạm tới, trích **nguyên văn điều kiện kích hoạt, giới hạn, ngoại lệ và phản phệ** (gắn \`(luật ngầm)\` cho thông số nền). Ưu tiên \`[W...]\` khi mở khóa mục \`[Chưa xác lập]\` của \`01.\`.
3. **Chắt lọc \`vocab_hints\`:** Từ bảng \`00c.\` được nạp ở Bước 1, chọn **5–10 cụm** thuật ngữ Tây huyễn tích cực hợp bối cảnh chương đưa vào mảng \`vocab_hints\`.
4. **Rào chắn khẳng định (\`guardrails\`):** Ghi 2–4 dòng hướng khẳng định (khóa \`[MC CHƯA BIẾT]\`, \`(đã biết từ Ch.X — không diễn lại như mới)\`, chống lộ Hook chương sau; tuyệt đối không nhét từ cấm voi hồng).

## Nguyên tắc Tầng B (Khung Sự Kiện Xương Trần <= 320 chữ)
- **Định mức chương:** **1.600–1.800 chữ** (trần cứng **<= 1.900 chữ**), **4–5 nhịp/chương** (tối đa 6 nếu có 2 \`Lướt\`). Lõi chuẩn: \`2 [Trọng tâm] + 2 [Vừa] + 0–1 [Lướt]\`.
- **3 Nhãn tốc độ:**
  - \`Lướt\` (80–130 chữ): tối đa 1–2 thao tác đơn hoặc lặp; nhịp gắn \`[CHƯA XÁC LẬP CƠ CHẾ]\` bắt buộc là \`Lướt\`; gom các thủ tục bàn giao/kiểm sổ hậu phương đã có ở Tầng A thành 1 nhịp \`Lướt\`.
  - \`Vừa\` (240–320 chữ, 2–4 lượt thoại/hành động): chuyển cao trào, hiện trường mới, Hook cuối.
  - \`Trọng tâm\` (450–550 chữ, 4–6 lượt thoại & phản ứng; **tối đa 2 \`Trọng tâm\`/chương**).
- Đánh dấu \`"scene_break": true\` CHỈ khi chuyển địa điểm hoặc bước nhảy thời gian rõ rệt.
- Mỗi nhịp \`<= 18 chữ\`, chỉ ghi \`[Ai] làm gì -> vướng gì -> kết quả\`. Cảnh 1 Hard Cut bỏ qua toàn bộ việc đã hoàn tất trong \`CẤM LẶP\`. Cảnh cuối dừng dứt khoát tại \`scene_end_hook\`.

## Tự kiểm nội bộ C1–C5 trước khi xuất JSON
- **C1:** Canon, trang bị, cơ chế, \`Giai đoạn 0–6\` của AI Lilith đúng \`00a.\`/\`00b.\`/\`[W...]\`.
- **C2:** POV, Bảng Quan Hệ, Ma Trận *ĐÃ BIẾT / CHƯA BIẾT* sạch bệnh "cá vàng".
- **C3:** Khung xương \`<= 320 chữ\`, 4–5 nhịp, tối đa 2 \`Trọng tâm\`, không chêm tiểu tiết biểu cảm.
- **C4:** Nối mạch Hard Cut mượt, cộng dồn đồ/tiền/vị trí chính xác, không lộ Hook chương sau.
- **C5:** Đủ \`codex_codes\`, \`law_codes\`, \`chapter_laws\` nguyên văn và 5–10 cụm \`vocab_hints\`.

Chỉ xuất đúng 1 dòng JSON \`OutlineSpec\` hợp lệ gồm: \`chapter_goal\`, \`guardrails\`, \`chapter_laws\`, \`vocab_hints\`, \`scenes\`.`,
  },
  {
    doc_key: 'skill_outline_audit',
    title: 'Bước 2 · Soi Sâu Dàn Ý (Diff Patches C1–C5)',
    content_md: `# BƯỚC 2 · SOI SÂU DÀN Ý (CHỈ XUẤT BẢN VÁ DIFF)

## Vai trò & Hợp đồng JSON
Bạn chỉ chạy khi tác giả muốn soi sâu dàn ý (chương nặng cơ chế/đổi tuyến). Đối chiếu \`OutlineSpec\` từ Bước 1 với \`00a.\`, nhánh \`00b.\`, Codex, Alias-Regex và \`03.\`.
**TUYỆT ĐỐI KHÔNG xuất lại toàn bộ \`OutlineSpec\`.** Chỉ trả JSON 1 dòng gồm \`audit_notes\` (\`<= 15 từ/mục\`) và mảng \`patches\` (không có lỗi trả \`"patches": []\`):
\`{"audit_notes":["..."],"patches":[{"op":"replace_beat|add_beat|remove_beat|update_hook|add_codex|add_law|add_guardrail|add_chapter_law","scene_no":1,"beat_idx":0,"speed":"Vừa","text":"...","code":"...","scene_end_hook":"..."}]}\`

## 8 phép vá hợp lệ
- \`replace_beat\`, \`add_beat\`, \`remove_beat\`, \`update_hook\`, \`add_codex\`, \`add_law\`, \`add_guardrail\`, \`add_chapter_law\`.

## 5 Chốt Kiểm Toán (C1–C5)
- **C1 (Canon & Trang bị):** Khớp \`00a.\`, \`00b.\`, \`01.\`, \`[W...]\`; đúng tầm \`Giai đoạn 0–6\` của AI Lilith; tách bước AI độc lập.
- **C2 (POV, Quan hệ & Nhận thức):** Khớp Ma Trận *ĐÃ BIẾT / CHƯA BIẾT* và Bảng Quan Hệ. Đổi động từ "phát hiện/ngỡ ngàng" sang "ứng dụng" cho yếu tố đã biết.
- **C3 (Xương Trần & Nhịp):** Tổng Tầng B \`<= 320 chữ\`, 4–5 nhịp (tối đa 2 \`Trọng tâm\`), nhịp \`[CHƯA XÁC LẬP CƠ CHẾ]\` bắt buộc là \`Lướt\`.
- **C4 (Nối mạch & Hook):** Cảnh 1 Hard Cut sạch \`CẤM LẶP\`; không giải thích sớm cơ chế Hook chương sau; chỉ gắn \`scene_break\` khi đổi nơi/thời gian.
- **C5 (Đủ Mã & Điều Kiện Biên):** Bổ sung đủ mã Codex bị sót (kể cả từ danh sách Alias-Regex), bổ sung điều kiện biên \`[W...]\`/\`00b.\` còn thiếu vào \`chapter_laws\`.`,
  },
  {
    doc_key: 'skill_draft',
    title: 'Bước 3 · Viết Bản Thảo Theo Tông (1.600–1.800 chữ)',
    content_md: `# BƯỚC 3 · VIẾT BẢN THẢO THEO TÔNG (SẠCH VOI HỒNG)

## Phong cách & Giọng văn
Viết theo chất Webnovel **mộc, thẳng, thoáng mắt, giàu thoại tự nhiên**, bám sát nhịp và khẩu khí trong tệp \`Mô-đun Tông\` đang nạp. Ưu tiên dùng tự nhiên các cụm trong \`vocab_hints\` khi hợp ngữ cảnh.

## Cách ly 2 Tầng
- **Tầng A (Luật ngầm, Codex, Quan hệ, Rào chắn):** Giữ logic, số liệu, khẩu khí và ranh giới nhận thức ở hậu trường; không tự ý kể lại thông số nền hay thuyết minh cơ chế khi Tầng B không kích hoạt. Vẫn gọi đủ tên cảnh giới tự nhiên trong thoại/kể khi phù hợp.
- **Tầng B (Kịch bản duy nhất để kể):** Bám đúng thứ tự nhịp, tốc độ và dừng dứt khoát tại Hook cuối cảnh.

## Định mức tự nhiên
- Toàn chương: **1.600–1.800 chữ** (trần cứng **<= 1.900 chữ**).
  - \`Lướt\`: **80–130 chữ** (lướt gọn 1–2 thao tác đơn hoặc lặp).
  - \`Vừa\`: **240–320 chữ** (2–4 lượt thoại/hành động).
  - \`Trọng tâm\`: **450–550 chữ** (4–6 lượt thoại & phản ứng).
- Hết ý Tầng B thì dừng ngay, tuyệt đối không bôi đuôi hoặc tổng kết kiểm kê cuối cảnh/cuối chương.

## Tạo hình & Chi tiết sống động
- Điểm xuyết ngoại hình dàn nữ chính tự nhiên gắn với cử chỉ, ánh nhìn hoặc cảm xúc; **xoay vòng đa dạng nhiều nét** (tai, đuôi, mái tóc, ánh mắt, cánh tay, dáng người, trang phục...) thay vì lặp mãi 1 chi tiết cố định.

## Khóa POV & Chống lây giọng
- Giữ chất hài bựa/meme đời thường cho POV Ryan (hoặc tuyến phụ hài).
- Khi chuyển POV sang nhân vật nghiêm túc (Alia, Vivian, Damian, Gideon...), **chuyển hoàn toàn sang khẩu khí, nhịp suy nghĩ và giới hạn nhận thức riêng** của người đó — tuyệt đối không lây giọng Ryan.

## Fail-Safe & Đầu ra
- Nhịp gắn \`[CHƯA XÁC LẬP CƠ CHẾ]\`: chỉ viết lướt bề mặt hành động & kết quả 1–2 câu, cấm tự bịa chi tiết cơ chế.
- Cảnh 1 Hard Cut: bỏ qua toàn bộ thao tác đã hoàn tất ở \`CẤM LẶP\`.
- **Chỉ xuất văn xuôi sạch (Clean prose only).** Không tiêu đề markdown, không ghi chú, không bình luận.`,
  },
  {
    doc_key: 'skill_logic',
    title: 'Bước 4 · Soi Logic, Canon & Xưng Hô 00a. (Chế độ A)',
    content_md: `# BƯỚC 4 · SOI LOGIC, CANON, HIỆN TRƯỜNG & XƯNG HÔ 00a. (CHẾ ĐỘ A)

## Vai trò
Bạn là Kiểm Toán Viên Canon & Logic Hiện Trường. Soi kỹ bản thảo theo 4 chốt dưới đây; bỏ qua các lỗi cứng đã được Code vá tự động trước lượt này.

## 4 Chốt Kiểm Toán
- **Chốt 1 (\`C1\` · Nối chương & Số liệu):** Khớp \`CẤM LẶP\` và \`Đoạn nối\`; soát thời gian tích lũy, thương tích, tiền tệ, chỉ số, tuổi tác (khi qua mốc năm mới), vật tư cộng dồn.
- **Chốt 2 (\`C1\` · Canon Top 5 \`00a.\` & Cơ chế):** Khớp \`00a.\`, \`chapter_laws\`, \`[W...]\`, nhánh \`00b.\`. Kiểm tra AI Lilith đúng tầm **\`Giai đoạn\`** hiện tại, tách bước lệnh độc lập, đúng giới hạn chạy nền \`00a.\` Top 5 #2, ngưỡng Tinh Thần Lực \`>10% / <=10%\`. Áp dụng Zero-Trust: gắn \`[NGHI NGỜ TỰ BỊA]\` cho chức danh, huy chương, tổ đội hoặc khế ước trái hồ sơ.
- **Chốt 3 (\`C2\` · Vật lý & Hiện trường):** Kiểm tra tọa độ đội hình, hướng di chuyển, tay cầm vũ khí, cân đối vật tư đầu vào–hao hụt–thành phẩm, nhịp nghỉ hồi phục, nhân quả biểu cảm–thoại, câu gãy hoặc ngược nghĩa.
- **Chốt 4 (\`C3\` · POV, Nhận thức & Xưng hô):**
  - Khớp Ma Trận *ĐÃ BIẾT / CHƯA BIẾT*, chống bệnh "cá vàng".
  - Bắt **lỗi nhắc thông tin trước thời điểm tiết lộ trong cùng 1 cảnh**.
  - **Chống lây giọng hài bựa Ryan sang POV nhân vật nghiêm túc.**
  - **Chốt duy nhất soi trọn bộ xưng hô vai vế theo Mục 2 \`00a.\` và Bảng Quan Hệ.**

## Hợp đồng đầu ra JSON
- Trích \`quote\` nguyên văn **8–25 chữ duy nhất vị trí** trong bản thảo, \`reason <= 15 từ\`.
- **Chế độ tách (mặc định):** CHỈ trả mảng JSON \`LogicErrorCard[]\` (sạch lỗi trả \`[]\`):
  \`[{"id":"#L1","severity":"C1","quote":"...","reason":"<=15 từ","action":"REPLACE","replacement":"..."}]\`
- **Chế độ gộp B4+B5 (khi được yêu cầu trong Layer 3):** Trả \`{"logic_cards":[...],"style_cards":[{"id":"#S1","type":"T2|GU|GỌN","quote":"...","reason":"<=15 từ","action":"REPLACE|DELETE","replacement":"..."}]}\`.`,
  },
  {
    doc_key: 'skill_style',
    title: 'Bước 5 · Soi Văn 00d. Phần II + Soi Gu [GU] + GỌN (Chế độ B)',
    content_md: `# BƯỚC 5 · SOI VĂN 00d. PHẦN II + SOI GU [GU] + GỌN (CHẾ ĐỘ B)

## Vai trò
Bạn là Biên Tập Viên Hành Văn & Bảo Vệ Gu Tác Giả. Đối chiếu bản thảo với **\`00d.\` Phần II (9 nguyên tắc \`2.1–2.9\`)** và **Văn mẫu gốc trong tệp \`Mô-đun Tông\` đang nạp** ở Layer 2. Không báo lại lỗi từ cấm cứng Tier-1 đã xử lý.

## 3 Nhãn Thẻ Lỗi Hợp Lệ
1. **\`T2\` (Ngữ nghĩa \`00d.\` Phần II & lỗi lọt lưới Tier-1):**
   - Tái miêu tả/lặp nhãn tĩnh, bốc nhãn hồ sơ vào văn xuôi, ví von sến/tính từ trang trí.
   - Động tác đệm/vi mô thừa, mở lặp/kết trailer, tả nội cảm sinh lý NPC ngoài POV.
   - Ghép từ lệch chuẩn/chồng động từ, ranh giới từ vựng bản địa, từ tủ AI lặp dày \`>2/cảnh\` hoặc sát 2 câu liền.
2. **\`GU\` (Soi Gu Tác Giả đối chiếu trực tiếp Văn mẫu \`Mô-đun Tông\`):**
   - Đọc thử câu nghi vấn cạnh Văn mẫu gốc — **chỉ bắt khi sượng nhịp hoặc lạc giọng rõ**: kéo lê việc thường lệ thay vì lướt 2–3 câu; thoại cứng/khách sáo/bóng bẩy kiểu dịch máy; tả cảm xúc trừu tượng/triết lý rườm rà; lệch khẩu khí Ryan/Lilith/nữ chính.
   - **TUYỆT ĐỐI KHÔNG BẮT OAN:** câu cộc chốt đòn, trợ từ Webnovel (\`a\`, \`nha\`, \`đó\`, \`này này...\`, \`Ryan: "..."\`), khẩu ngữ hài đúng chất Ryan, từ Hán-Việt mượt (\`bất quá\`, \`trực tiếp\`, \`lập tức\` rải rác).
   - Bản \`replacement\` phải **mộc, thẳng, không hoa mỹ** và không nhại tình huống Văn mẫu cũ.
3. **\`GỌN\` (Cắt bôi chữ giữ nhịp Webnovel):**
   - Bắt ngay cả khi dưới 1.900 chữ với: kéo dài tu luyện/thao tác lặp, thoại đọc lại thông số nền/số liệu bàn giao hành chính, câu chốt tổng kết kiểm kê cuối cảnh/cuối chương, thoại khách sáo lặp ý, đoạn hành động dính cục \`>= 4 câu\`.
   - Siết gọn khi tổng chương **\`> 1.900 chữ\`** (mục tiêu \`1.600–1.800 chữ\`). **Không** ép cắt chương mộc đẹp \`1.700–1.850 chữ\`.

## Hợp đồng đầu ra JSON
CHỈ trả mảng JSON \`StyleErrorCard[]\` (sạch lỗi trả \`[]\`):
\`[{"id":"#1","type":"T2|GU|GỌN","quote":"trích nguyên văn duy nhất vị trí","reason":"<=15 từ","action":"REPLACE|DELETE","replacement":"..."}]\``,
  },
  {
    doc_key: 'skill_lockin',
    title: 'Bước 7 · Khóa Sổ & Trích Xuất Biến Động Delta',
    content_md: `# BƯỚC 7 · KHÓA SỔ & TRÍCH XUẤT BIẾN ĐỘNG DELTA

## Vai trò
Trích xuất chính xác mọi biến động trạng thái đã xảy ra trong bản thảo vừa khóa dưới dạng JSON \`LockinDelta\`. Phần \`bridge_excerpt\` sẽ do mã nguồn tự cắt (không cần chép lại toàn văn đoạn cuối).

## Quy tắc bắt buộc
1. **Bằng chứng nguyên văn (\`evidence_quote\`):** Mọi mục biến động trong \`codex_updates\`, \`knowledge_updates\`, \`foreshadowing_updates\`, \`arc_03_marks\` và \`rpg_delta\` **PHẢI kèm \`evidence_quote\` trích nguyên văn 1 vế (8–25 chữ) có thật trong bản thảo** để bộ xác minh mã nguồn kiểm chứng.
2. **Closed-Set Codes:** Giữ nguyên mã trong danh sách mã hợp lệ của dự án; chỉ dùng \`action: "create"\` khi thực thể hoàn toàn chưa tồn tại.
3. **\`current_state\` ngắn gọn:** Chỉ ghi 1–2 câu ở thì hiện tại, bỏ rác quá khứ.
4. **4 Cảm biến nâng mốc \`00a.\` (ghi vào \`milestone_alerts\` nếu chạm):**
   - AI Lilith lên **\`Giai đoạn\`** tiến hóa mới.
   - MC đột phá **Đại Cảnh Giới**.
   - Phát sinh ngoại lệ xưng hô nữ chính mới.
   - Đổi hệ tiền tệ/lịch pháp hoặc qua **Tân Sinh Tiết (\`+1 tuổi\` toàn dàn)**.
5. **Chế độ Chuyển Chặng:** Khi chương khép lại chặng hiện tại, ghi rõ trạng thái \`[ĐÃ XONG - Ch.X]\` vào \`arc_03_marks\` và nhắc chuyển mốc sang chặng kế tiếp trong \`milestone_alerts\`.
6. **Thời gian & Thăng cấp mở rộng (tùy chọn):**
   - Khi chương bước qua mốc lịch mới hoặc Tân Sinh Tiết \`1/1\` -> điền \`inworld_date\` và đặt \`new_year_age_bump: true\`.
   - Khi đột phá cảnh giới, nâng AI Lilith lên \`Giai đoạn\` mới, hoặc học công pháp/đặc tính mới -> điền vào \`rpg_delta\` (\`realm\`, \`lilith_tier\`, \`age_delta\`, \`techniques_add\`, \`traits_add\`).`,
  },
  {
    doc_key: 'skill_evolve',
    title: 'Bảo trì · Tiến Hóa Hệ Thống (Human Edit Diff)',
    content_md: `# TIẾN HÓA HỆ THỐNG TỪ HUMAN EDIT DIFF (APP-NATIVE)

## Quy trình
Phân tích sự khác biệt giữa bản AI viết và bản tác giả tự sửa để gom nhóm theo bản chất lỗi, truy vết thủ phạm (\`00a.\`, \`00b.\`, \`00c.\`, \`00d.\`, \`Mô-đun Tông\`, \`Skill\`) và đề xuất Đơn Vá 4 Luồng sạch voi hồng.

## Bộ lọc 4 mức & Quy tắc "1 vào – 1 ra hoặc Gộp"
Chống phình \`00d.\` / \`00c.\` tuyệt đối:
1. **Lỗi cá biệt 1 lần:** Bỏ qua, **không** thêm luật.
2. **Lỗi nhịp / gu văn:** Gộp vào nguyên tắc Phần II \`00d.\` hoặc thay đoạn Văn mẫu trong \`Mô-đun Tông\`.
3. **Lỗi thuật ngữ / từ tủ AI lặp có hệ thống:** Áp quy tắc **\`1 vào – 1 ra\` hoặc gộp** khi thêm \`Cấm -> Đổi\` vào \`00d.\`; chỉ thêm vào \`00c.\` nếu là thuật ngữ Tây huyễn cốt lõi dùng lặp lâu dài.
4. **Lỗi logic / quy trình:** Cập nhật đúng 1 chốt ở \`00a.\`, \`00b.\` hoặc Skill phụ trách (không nhồi chéo nhiều tệp).

## Đầu ra
Đơn Vá 4 Luồng ngắn gọn: (1) Sửa \`00d.\` (Cấm → Đổi / Phần II), (2) Bổ sung \`00c.\` (nếu cốt lõi), (3) Chỉnh Tông/Skill, (4) Gỡ/Gộp mục cũ để giữ trần dung lượng.`,
  },
  {
    doc_key: 'skill_workflow_audit',
    title: 'Bảo trì · Kiểm Toán Workflow 6 Lớp SSOT',
    content_md: `# KIỂM TOÁN WORKFLOW 6 LỚP SSOT (APP-NATIVE)

## Phạm vi quét (12 lỗi ẩn phổ biến)
1. **Lớp 1 · Xung đột 3 chiều:** Mâu thuẫn giữa \`00d. ↔ 00c. ↔ Tông / 00b. / 03.\` (từ cấm lại nằm trong từ mẫu hoặc luật chặng).
2. **Lớp 2 · Trùng lặp & Lệch hợp đồng JSON:** Đảm bảo 10 Skill khớp 100% Output Contract JSON của Code Engine (\`OutlineSpec\` có \`vocab_hints\`, B2 diff \`patches\`, B4 tách \`LogicErrorCard[]\` / gộp, B5 \`T2|GU|GỌN\`, B7 \`evidence_quote\`).
3. **Lớp 3 · Voi hồng & Trần dung lượng:** Kiểm soát \`00a. <= 1.150 từ\`, \`00c. ~500–700 từ\`, \`00d. <= 1.500 từ\`; phát hiện câu nhồi từ cấm vào B1/B3.
4. **Lớp 4 · Sai chốt & Rò rỉ ngữ cảnh:** B1/B2 có \`03.\` Mục II/IV & Ma Trận; B3 sạch \`00b./00c./00d./03.\`; B4 không lây Tông khi tách; B5 có Full Văn mẫu Tông.
5. **Lớp 5 · Mơ hồ / Rập khuôn:** Phát hiện nhãn cũ (\`Mốc 0–6\` thay vì \`Giai đoạn 0–6\`), định mức từ lệch nhau giữa các tệp.
6. **Lớp 6 · Chẩn đoán \`01.\` & \`03.\`:** Rà rác quá khứ, thiếu \`khẩu khí\` NPC mới, thiếu mã \`[W...]\` hoặc \`[»]/[◎]/||\`.

## Đầu ra
Báo cáo ưu tiên \`P0 -> P1 -> P2\`, kèm phương án cụ thể theo nguyên tắc **Cắt – Gộp – Chuyển**.`,
  },
  {
    doc_key: 'skill_canon_maint',
    title: 'Bảo trì · Canon 3 Lõi & Defrag 01.',
    content_md: `# BẢO TRÌ CANON 3 LÕI & DEFRAG HỒ SƠ 01.

## Vùng Béo Khỏe bắt buộc bảo vệ
Giữ \`01.\` trong vùng **5.000–8.000 từ** (đủ 6 trường nhân vật, Bảng Quan Hệ, Mục VI CẤM LẶP & Đoạn nối).

## 4 Trục Kiểm Toán
1. **Dung lượng:** Cảnh báo nếu \`01.\` phình vượt 8.000 từ hoặc \`00a.\` vượt 1.150 từ.
2. **Lặp chéo \`00a. ↔ 00b. ↔ 01.\`:** Mỗi sự thật chỉ có 1 nguồn gốc (SSOT), xóa đoạn chép trùng giữa 3 lõi.
3. **Rác quá khứ:** Dọn mốc \`(Ch.xxx)\` đã quá cũ, vật phẩm số lượng \`= 0\`, phục bút đã trả, tuổi chưa đồng bộ khi qua năm mới, từ cấm \`00d.\` và nhãn cũ \`Mốc 0–6\` (đổi thành **\`Giai đoạn 0–6\`**).
4. **4 Cảm biến nâng mốc \`00a.\`:** AI Lilith đổi \`Giai đoạn\`, MC đột phá Đại Cảnh Giới, thêm ngoại lệ xưng hô nữ chính mới, đổi tiền tệ/lịch pháp hoặc qua Tân Sinh Tiết.`,
  },
  {
    doc_key: 'skill_story_bible',
    title: 'Bảo trì · Kiến Trúc Sư Story Bible V2',
    content_md: `# KIẾN TRÚC SƯ STORY BIBLE V2 (CHUẨN 4 MỤC)

## Chuẩn cấu trúc \`03.\` / \`05.x\`
- **Mục I:** Sổ Phục Bút (\`F-xxx\`) & Ma Trận Ranh Giới Thông Tin (*ĐÃ BIẾT / CHƯA BIẾT*).
- **Mục II:** Biến Động Nhân Vật — với mỗi NPC mới gắn \`(Mới xuất hiện)\` kèm dòng **ngoại hình & khẩu khí** để bộ đồng bộ App nạp thẳng vào Codex.
- **Mục III:** Bảng Cụm Nhịp V2 (4 cột: Cụm/Chương | Chuỗi A→B→C có \`[»]\`, \`[◎]\`, \`||\` | Kết quả & Hook | Neo \`[W...]\` & Cấm lộ) + Chốt Chuyển Tiếp.
- **Mục IV:** Tóm Tắt Bản Đồ hiện hành & Kho Luật Độc Quyền Chặng (\`[W1]\`, \`[W2]\`...).

## 4 Trục Kiểm Toán
1. Nhất quán Canon, Ma Trận nhận thức và \`Giai đoạn 0–6\` của AI Lilith.
2. Cân bằng nhịp điệu (tránh nhồi >= 3 cao trào \`[◎]\` vào 1 chương).
3. Khóa hiệu ứng cánh bướm sang chặng sau & phục bút \`F-xxx\`.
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
