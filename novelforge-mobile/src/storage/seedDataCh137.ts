import type { StudioDatabaseDump } from '../types/database';
import { parseV2ArcMarkdown } from '../engines/markdownArcParser';
import { SEED_PROJECT_ID } from './pipelineMeta';

export { createEmptyCheckpointData, PIPELINE_STEPS_META, SEED_PROJECT_ID } from './pipelineMeta';

export const ARC_03_RAW_MD = "# **03. ĐẠI CƯƠNG TƯƠNG LAI — CHẶNG 4: HẦM NGỤC TẦNG 40 & LUYỆN KIM (GĐ 20 – 23)**\n\n(Chặng đang chạy — đã xong Ch.132–137, kế tiếp Ch.138+ — Kịch bản chuyển chặng 3.5 -\\> 4: CÙNG BẢN ĐỒ [Thành Ravenfall]. Chia 2 Tiểu mạch 4A & 4B, dự kiến ~18 chương [Ch.132–149], khung thời gian: Đầu Tháng 9 -\\> Cuối Tháng 12/10026 [~4 tháng, sát Tân Sinh Tiết 1/1/10027]. Quy tắc xoay vòng: Toàn bộ thông số kỹ thuật nằm duy nhất tại Mục IV [W...] để trích NEO LUẬT CHƯƠNG; KHÔNG dán Kho Luật vào 01. và KHÔNG gắn tệp này khi viết bản thảo. Xong Chặng 4, chuyển tệp vào 03. Lưu Trữ, kích hoạt 05.1a [Vương Đô Lothian — kịch bản ĐỔI BẢN ĐỒ: giữ khối Hậu Phương & Nguồn Thu Xuyên Bản Đồ ở Mục II của 01., thay Mục IV của 01. bằng 4–6 dòng chuẩn [Tên] — [Vị trí] — [Ràng buộc cứng]].)\n\n## **I. SỔ PHỤC BÚT & MA TRẬN RANH GIỚI THÔNG TIN**\n\n### **1. Bảng Phục Bút Hoạt Động Chặng 4**\n\n*(Đồng bộ hệ mã F-xxx theo Sổ Cái 02. hết Ch.131: giữ F-002, F-003, F-004, F-005, F-007 [F-006 đã đóng tại Ch.131 nên loại bỏ khỏi Chặng 4]; F-008 & F-009 là mã nối tiếp dự kiến, chốt cấp khi khóa sổ chương phát sinh.)*\n\n| Mã & Phục bút / Bí mật | Trạng thái & Loại | Vai trò tại Chặng 4 | Mắt xích nối tiếp & Mốc giải |\n| :---- | :---- | :---- | :---- |\n| **F-004. Hậu vụ Bramwell – Victor & Tranh đấu Hắc Nha** | [GIẢI TRỌN — Nội mạch] | Ryan chặn Darius Vance ép thu mua dược phường, đón Vivian rời thẩm tra, khép lại hồ sơ sát thủ mặt nạ sắt (Ch.125) thuộc hạ Bramwell đã bị bắt giữ kín; dẹp đổng sự lung lay. Cuối 4B tung Bảo Tiên Ma Hạp đánh sập tuyến vận chuyển cốt lõi của Hắc Nha. | Khép trọn tại Ravenfall; nâng vị thế Thương hội Violet làm bàn đạp tiến lên Vương đô (05.1a). |\n| **F-005. AI Lilith tiến hóa Mốc 1 & Kho 9 Phù Văn** | [SỬ DỤNG & MỞ MỐC 1 — Dài hạn] | Khóa chặt Mốc 0 suốt 4A; luyện Tinh Hải Minh Tưởng Pháp đẩy Tinh Thần 11 → 20 đầu 4B mở khóa Lilith Mốc 1 ([W5]). Kho Phù Văn tăng từ 6 → 9 nhờ đồ phổ tầng 40 ([W3]). | Nền tảng nghiên cứu Ma Cụ/Trận Pháp và đối chiếu Cổ Ma Văn/Không Gian ở 05.1–05.2. |\n| **F-008 [ĐANG XỬ LÝ]. Linh Vị Điều Hòa & Ám Dạ Cảm Tri của Mia** | [NUÔI NỀN — Ẩn dài hạn] | (nối tiếp ý định gia nhập đội từ F-005) Mia vào Ảnh Lang Tiểu Đội ([W2]), phát huy cảm tri bóng tối ở tầng sâu; việc hành quân dài ngày biến nhược điểm xói mòn Tam Vị Linh Hoàn thành vấn đề cấp bách thúc đẩy chế Bảo Tiên Ma Hạp. Giữ kín chức nghiệp Linh Trù Sư. | Nuôi năng lực Ngưng Linh lên C2 Thành Thục; giữ vỏ bọc tới các chặng sau tại Vương đô. |\n| **F-007 & F-002. Bí Cảnh Tầng 40 & Ngọc Bội nứt** | [GIẢI NỘI MẠCH & NỐI 05.1] | Cạn Linh Tuyền cổ + dư chấn Thông Đạo làm lệch địa mạch, kích hoạt Bí Cảnh tầng 40. Đồ phổ thu được có Phù Văn Ổn Định khớp bản quét Ngọc Bội Luna. Ryan giữ nguyên Ngọc Bội nứt mang đi. | Rosalia tái dùng tầm tung bàn ở 05.1c & sửa Ngọc Bội tại phòng thí nghiệm Iris ở 05.1. |\n| **F-009 [CHỜ CẤP]. Toái Tinh Hô Hấp Pháp (Bậc 6) & Xưởng Bảo Tiên Ma Hạp** | [GIEO MỚI — Dài hạn] | Thu cổ tịch vô thuộc tính Bậc 6 ([W3]) đẩy Ryan lên Sơ Tam hậu kỳ và truyền cho Julia/Mia. Ryan làm Phó hội trưởng Violet dựng xưởng 3 khâu dùng Mẫu Ấn Đóng Khắc mở nền móng thương nghiệp. | Đế chế thương mại Violet mở rộng lên Vương đô Lothian (05.1a+); nền tảng tu luyện hậu cung. |\n| **F-003. Cạn kiệt nguồn hàng Vật liệu Chuyển chức Trung cấp** | [NUÔI NỀN — NỐI 05.1] | Chiến sự biên giới Solkar + dư âm điều tra House Ironwood khiến Ravenfall cạn sạch vật liệu Trung cấp; Hầm Ngục bị phong tỏa vài tháng. | Khóa chặt động cơ rời Ravenfall lên Vương đô vào Phân viện Astra (05.1a). |\n\n### **2. Ma Trận Ranh Giới Thông Tin & Rào Chắn Cứng**\n\n| Đối tượng | ĐÃ BIẾT | CHƯA BIẾT / CẤM LỘ |\n| :---- | :---- | :---- |\n| **Rào chắn cứng toàn chặng** | — | Giữ nguyên Thần Hi dây chuyền **2/3 lần** (KHÔNG dùng tại Ravenfall); cấm truyền Tinh Hải Minh Tưởng Pháp (Khế ước); cấm lộ bí mật Alia, Sylvie, Selana, thân phận Công chúa Rosalia & Thủ Hộ Giả. |\n| **Ryan** | Toàn bộ bí mật AI Lilith, Không gian Mô Phỏng, Linh Trù Sư của Mia, thực chất Bramwell bị Thâm Uyên Ma Tộc ký sinh, nguồn gốc Ngọc Bội Luna/Rosalia; đã kiểm chứng nhược điểm xói mòn Tam Vị Linh Hoàn (Ch.122/124: 12h hao 70%, 24h tan hết, Vòng Không Gian không giữ được, đang tính kiếm vật chứa); Lilith đã quét thô 4 Phù Văn trên Ngọc Bội Luna từ Ch.118 (gồm Ổn Định); đã biết Thánh Ân Dư Vận của Julia (Ch.122) & thính giác nhạy của Mia (Ch.120–121). | Thân phận Công chúa Rosalia, lai lịch Thủ Hộ Giả, thân thế/hôn ước Alia, huyết mạch Fernir của Sylvie, thân phận Chuẩn Thánh Nữ Selana. |\n| **Julia & Mia** | Quan hệ với Ryan, nhược điểm xói mòn Tam Vị Linh Hoàn, chức nghiệp ẩn Linh Trù Sư của Mia. | Sự tồn tại của AI Lilith, Không gian Mô Phỏng, nội tình Bramwell bị Thâm Uyên Ma Tộc ký sinh, gia thế thật của Alia/Sylvie. |\n| **Vivian & Walter** | Mặt/tên thật của Ryan, Ryan đứng sau 2 loại dược thủy tối ưu & là tác giả Bảo Tiên Ma Hạp/Mẫu Ấn; phe Victor cấu kết Bramwell. | AI Lilith, Không gian Mô Phỏng, chức nghiệp ẩn Linh Trù Sư của Mia, Bramwell bị Thực Hồn Ký Sinh Ma ký sinh. |\n| **Garrick, Alden & Darius Vance** | Garrick & Alden biết hồ sơ mật Bramwell (vỏ bọc \"nổ kho Ma Tinh\"), đánh giá cao nhãn lực của Ryan. Darius chỉ biết Violet nắm 2 dược thủy bán chạy. | AI Lilith, cơ chế 3 lớp chống sao chép của xưởng Bảo Tiên Ma Hạp, bí mật huyết mạch/chức nghiệp ẩn của Mia. |\n\n## **II. BIẾN ĐỘNG NHÂN VẬT HOẠT ĐỘNG CHẶNG**\n\n*(Ngoại hình & hồ sơ nền dàn nhân vật cũ giữ nguyên tại 01. Hồ Sơ Nóng, chỉ ghi biến động trong Chặng 4)*\n\n> * **Ryan:** Đầu chặng: Sơ Nhị (Lực 21, Thể 21, Nhanh 23, Tinh Thần 11), Cấp C → Giữa 4B đột phá Sơ Tam (≥ 31), Tinh Thần chạm 20 mở Lilith Mốc 1 → Cuối chặng: Sơ Tam hậu kỳ (cận chiến 40–42, TT 20+), Cấp B (thăng bậc ngoại lệ), Phó hội trưởng Thương hội Violet.\n> * **Julia:** Đầu 4A cùng Mia nộp 1 ngân đăng ký Thiết Mộc Huy Chương Cấp F gia nhập Ảnh Lang Tiểu Đội; Sơ Nhất Mục Sư tự do; theo suất hậu cần tầng 40 (phát huy Thánh Quang tịnh hóa nhiễu loạn & hỗ trợ đánh Trùm); giữa 4B nhận thêm Toái Tinh Hô Hấp Pháp → cuối chặng tiến lên Sơ Nhất hậu kỳ/đỉnh phong; giữ vai chính cung điềm đạm, đôi lúc trêu ngược vui vẻ, ngầm chấp thuận đón Vivian.\n> * **Mia:** Nghỉ tiếp tân, mở Huy Chương Cấp F gia nhập Ảnh Lang Tiểu Đội ([W2]); làm tai mắt cảm tri bóng tối & hậu cần tiếp tế; giữa 4B nhận Toái Tinh Hô Hấp Pháp và có Bảo Tiên Ma Hạp giữ mẫu thử → cuối chặng đạt Sơ Nhất hậu kỳ, Ngưng Linh tiến sát/đạt C2 Thành Thục; nhiệt tình vun vén, trêu chọc chuyện Ryan – Vivian.\n> * **Vivian Violet:** Đầu 4A rời thẩm tra được Ryan đón đầu tiên → thanh lý đổng sự, cùng Ryan dựng xưởng 3 khâu đánh sập Hắc Nha, phong Ryan làm Phó hội trưởng → 4B chuyển chức thành công Sơ cấp Tinh Thần Thuật Sĩ ([W3]), vượt ranh giới cuối với Ryan rồi dẫn Thương đội Violet đưa cả nhóm lên Vương đô.\n> * **Quản gia Walter:** Gánh vác giữ vững dược phường & báo tin kịp lúc Hắc Nha chèn ép giá; cuối chặng ở lại trấn thủ xưởng Ravenfall & giữ lịch bảo dưỡng Mẫu Ấn.\n> * **Darius Vance (Hội trưởng Hắc Nha):** Gian thương tính toán lợi ích, tàn nhẫn theo luật tranh đấu phong kiến; đầu 4A bị Ryan chặn đứng tại dược phường, cuối 4B bị Bảo Tiên Ma Hạp đánh sập hoàn toàn tuyến thu mua – vận chuyển cốt lõi.\n> * **Garrick (Trung Nhị) & Alden (Trung Nhất):** Hoàn tất thẩm tra thả Vivian, khép hồ sơ sát thủ Ch.125; dẫn 12 mạo hiểm giả (Sơ Nhị–Tam) viễn chinh tầng 40, làm chủ lực kìm Trùm, ban lệnh phong tỏa Hầm Ngục & phá lệ thăng Ryan lên Cấp B.\n\n## **III. ĐẠI CƯƠNG CHI TIẾT (BẢNG CỤM NHỊP) & CHỐT CHUYỂN TIẾP**\n\n> * **Trục thời gian tổng:** Đầu Tháng 9 → Cuối Tháng 12/10026 (**~4 tháng**, mùa Đông Tháng 10–12). Chia **4A** (Đầu Tháng 9 – Giữa Tháng 10, Cụm 1–5) và **4B** (Giữa Tháng 10 – Cuối Tháng 12, Cụm 6–10).\n> * **Quy ước đánh dấu Cụm nhiều chương (khớp Bước 5 khóa sổ):** Cụm 2 chương mới viết xong 1 phần gắn [ĐANG CHẠY - Xong Ch.XX]; xong trọn cả cụm mới gắn [ĐÃ XONG - Ch.XX–YY].\n> * **Hiện trường đinh:** Đối chiếu Mục IV (Tóm Tắt Bản Đồ chuẩn [Tên] — [Vị trí] — [Ràng buộc cứng]).\n> * **Quy ước ký hiệu tốc độ & cắt chương:** [»] Lướt nhanh (gom 1 nhịp 2–3 câu) \\| [◎] Viết kỹ / Cảnh Đinh (dồn trọng tâm thoại & hành động, không bôi chữ) \\| \\|\\| Vạch cắt ranh giới chương trong Cụm nhiều chương (đi kèm Hook 1 / Hook 2 / Hook 3).\n\n### **Tiểu Mạch 4A: Đón Vivian, Ảnh Lang 3 Người & Bí Cảnh Tầng 40 (Cụm 1–5 \\| Ch.132–139 \\| 8 Chương)**\n\n| Cụm Nhịp + Số chương + Kiểu + Tông + POV | Chuỗi A -\\> B -\\> C (Kỹ năng / Vật phẩm / Chi phí) | \\= Kết quả & Móc câu + ★ Đắt giá + [Δ] | Neo & Cấm lộ |\n| :---- | :---- | :---- | :---- |\n| **[ĐÃ XONG - Ch.132–133] Cụm 1 [2 ch. · Ch.132–133]** · [Đối đầu -\\> Chuyển nhịp] · Tông: Cứng rắn -\\> Ấm áp · POV: Ryan | **A:** Sáng sau Ch.131, Darius Vance kéo người ép thu mua Dược Phường Violet khi Vivian còn trong thẩm tra -\\> Ryan đứng ra lấy vị thế nguồn cung 2 dược thủy tối ưu & khế ước độc quyền chặn đứng, buộc Hắc Nha rút lui, tối về gật đầu cho Mia vào đội. -\\> **B:** 1–2 ngày sau, Ryan đứng chờ đầu tiên trước cổng Giáo Hội đón Vivian; Garrick trả tài sản, báo vắn tắt 1 câu sát thủ mặt nạ sắt Ch.125 thuộc hạ Bramwell đã bị bắt giữ kín. -\\> **C:** Ryan tháp tùng Vivian về trụ sở, dùng nguồn thu từ hai loại dược thủy làm chỗ dựa thanh lý sạch đám đổng sự lung lay. | **\\= Kết quả:** Vivian nắm trọn ghế Chủ hội; khép đầu mối Ch.125. **Móc câu:** Alden báo số lượng ma vật Hầm Ngục Raven tăng bất thường, chuẩn bị mở đợt viễn chinh. **★ Đắt giá:** Ánh mắt dịu hiếm thấy của Vivian khi thấy Ryan chờ đầu tiên. **[Δ]** Quan hệ Ryan ↔ Vivian sát ngưỡng tình cảm; Hắc Nha thù Ryan. | [W1] [F-004] · Cấm Sưu Hồn; giữ vỏ bọc \"nổ kho Ma Tinh\". |\n| **[ĐÃ XONG - Ch.134] Cụm 2 [1 ch. · Ch.134]** · [Tích lũy/Đời thường] · Tông: T1 (Ấm áp – Gắn kết) · POV: Ryan / Mia | **A:** Mia xin nghỉ tiếp tân với Alden -\\> [»] Ryan bảo lãnh cả **Julia và Mia** nộp 2 ngân mở Thiết Mộc Huy Chương Cấp F gia nhập Ảnh Lang Tiểu Đội ([W2]) -\\> [◎] Mia tự hào xù đuôi khi đeo huy chương đứng ngang hàng Ryan – Julia. -\\> **B:** [»] Cả đội dạo chợ sắm đồ trinh sát nhẹ (vài chục ngân); [»] về sân tiểu viện lướt gọn khâu tập phối hợp 3 người (Ryan rèn phản xạ, Julia luyện Thánh Quang Thuẫn/Tiễn, Mia tập cảm tri) & vận dụng kỹ năng Ngưng Linh luyện mẻ Tam Vị Linh Hoàn dùng tại chỗ. -\\> **C:** [◎] Bữa tối 3 người ấm áp, Julia – Mia trêu chọc, vun vén chuyện Vivian. | **\\= Kết quả:** Ảnh Lang đủ biên chế 3 người ăn ý, sẵn sàng suất hậu cần. **Hook:** Lệnh triệu tập quân viễn chinh Hầm Ngục Raven ban xuống ngay rạng sáng. **★ Đắt giá:** Mia tự hào xù đuôi khi đeo huy chương đứng ngang hàng Ryan – Julia. **[Δ]** Julia & Mia thành Cấp F (tổng 2 ngân); trừ vài chục ngân sắm đồ. | [W2] [F-005] [F-008] · Cấm lộ Linh Trù Sư & huyết mạch Mia tại Công Hội · [CẤM giải thích/bàn xói mòn Tam Vị Linh Hoàn sớm ở Ch.134]. |\n| [ĐÃ XONG - Ch.135–136] Cụm 3 [2 ch. · Ch.135–136] · [Trinh thám/Thám hiểm] · Tông: Ch.135 T2 -\\> T3 · Ch.136 T3 · POV: Ryan | **A:** Quân viễn chinh (Garrick, Alden + 12 mạo hiểm giả Sơ Nhị–Tam) tiến vào hầm; Ảnh Lang đi tổ hậu cần -\\> [»] tầng 1–20 số lượng ma vật tăng mạnh -\\> [◎] Mia phát huy Ám Dạ Cảm Tri báo trước ổ phục kích cứu trọn tổ hậu cần khiến 1 đại diện tuyến tiên phong đổi hẳn ánh nhìn. **\\|\\|** **B:** [»] Đầu Ch.136 dừng nghỉ tầng 30 (~6–8 giờ tính từ mẻ Tam Vị Linh Hoàn mới Mia tranh thủ luyện rạng sáng trước giờ ra quân; mẻ chiều Ch.134 đã dùng hồi sức sau buổi tập): lấy ra ăn thấy đã tụt nửa hiệu lực đúng như Ryan từng kiểm chứng (Ch.122/124) — trước kia ở nhà chưa gấp, nay hành quân dài ngày mới thấm áp lực phải có hộp bảo quản. -\\> **C:** Tiến xuống ranh tầng 39–40 -\\> [◎] địa mạch lệch kích hoạt Bí Cảnh Trùng Điệp khóa kín lối rút; nhóm tiên phong phá cửa bằng vũ lực trúng bẫy xung kích bị thương -\\> Julia kịp dùng Tiểu Trị Liệu Thuật + Thánh Ân Dư Vận sơ cứu. | **\\= Kết quả:** Khẳng định giá trị cảm tri của Mia & biến bài toán xói mòn thành vấn đề cấp bách cho 4B. **Hook 1 (Ch.135):** Cả đoàn tới tầng 30 dừng nghỉ sau đợt phục kích Hắc Ảnh Tri Chu. **Hook 2 (Ch.136):** Cả đoàn bị nhốt kín trong chuỗi phòng đá Phù Văn cổ. **★ Đắt giá:** Mia cứu tổ hậu cần khiến 1 đại diện tuyến tiên phong đổi ánh nhìn (không xếp hàng khen ngợi). **[Δ]** Tiêu hao 1 phần dược thủy & Tam Vị Linh Hoàn. | [W1] [W2] [F-007] · Không dùng Thần Hi; gọi \"bánh lương khô dược thảo\" chỉ làm vỏ bọc trước người ngoài (nội tâm vẫn gọi Linh Hoàn / Tam Vị Linh Hoàn); [ĐÃ BIẾT TỪ CH.122/124: Ryan & Mia đã biết Tam Vị Linh Hoàn xói mòn theo giờ và Vòng Không Gian không giữ được — CẤM diễn như phát hiện mới hay gọi Lilith quét lại; cũng đã biết Thánh Ân Dư Vận của Julia (Ch.122), chỉ người ngoài bất ngờ; mẻ mang xuống hầm là mẻ mới Mia làm vội rạng sáng Ch.135 nên trưa Ch.136 còn ~50% và chiều Ch.138 viên cuối vẫn còn ~25–30% hiệu lực]. **[MC CHƯA BIẾT: Nguyên nhân địa mạch lệch là do hồ Linh Tuyền cạn + dư chấn Thông Đạo]**. |\n| [ĐÃ XONG - Ch.137] Cụm 4 [1 ch. · Ch.137] · [Giải đố cơ quan] · Tông: T2 (Kịch tính – Sắc bén) · POV: Ryan | **A:** [»] Phòng đá đầu nhận ra cơ chế giải đố cổ, Ryan bước lên áp sát tầm nhìn (≤ 0,5m) vào mạch trận khắc trên đá & Khối Đá Phù Văn có sẵn để Lilith (Mốc 0) quét thị giác tìm điểm đứt mạch. -\\> **B:** [◎] Vào đại sảnh cơ quan trung tâm có trường năng lượng cổ gây choáng nhẹ tinh thần: phối hợp 3 trục — Julia duy trì quang hoàn Thánh Quang nhẹ giữ đầu óc Ryan và nhóm sau tỉnh táo, Mia bắt nhịp rung cơ quan cảnh báo bẫy, Ryan tự tay chạm truyền Ma Lực xếp đúng chuỗi Khối Đá Phù Văn. -\\> **C:** Toàn bộ mạch trận nối thông, mở đại môn dẫn thẳng xuống Điện Trùm tầng 40. | **\\= Kết quả:** Vượt chuỗi phòng đá nguyên vẹn; Garrick & Alden ghi nhận nhãn lực của Ryan và độ ăn ý của Ảnh Lang 3 người. **Hook:** Đại môn mở xuống Điện Trùm tầng 40, cả đoàn nghỉ ngắn tại đại sảnh cơ quan trước trận ác chiến. **★ Đắt giá:** Phối hợp 3 trục Ryan (não/tay) – Mia (cảm tri) – Julia (giữ tỉnh táo/hậu tuyến). **[Δ]** Tinh Thần Ryan hao ~15–20%; nắm cảm nhận thực tế đầu tiên về nối mạch Phù Văn. | [W5] [F-005] · KHÓA CỨNG: Tách bạch nhìn sát (≤ 0,5m) để quét vs. chạm tay truyền Ma Lực kích hoạt; Ryan chưa biết tự khắc. |\n| **Cụm 5 [2 ch. · Ch.138–139]** · [Đối đầu -\\> Thu hoạch] · Tông: Ch.138 T3 · Ch.139 T2 · POV: Ryan | **A:** Cả đoàn từ đại sảnh cơ quan bước xuống bậc thang tiến vào Điện Trùm tầng 40; pho tượng Khôi Lỗi Phù Văn Cổ Đại (Trung Nhất) giữa đại điện bừng tỉnh, rung chuyển nền đá; Trùm có trận áp chế & 3 trụ tự hồi năng; Garrick & Alden chống đỡ chính diện ghìm chặt đòn đánh -\\> [◎] Ryan giữ cự ly 5–8m bật Tật Ảnh Bộ (C3) lao sát rìa mạch nền & mảnh giáp vỡ cho Lilith quét tìm mắt trận cắt mạch. -\\> **B:** Mia tung viên Tam Vị Linh Hoàn cuối hồi lực; Julia vừa bật Thánh Quang Thuẫn chắn đá văng vừa bắn Thánh Quang Tiễn đánh chói điểm cảm tri trên đầu Khôi Lỗi tạo một thoáng chững lại -\\> Ryan kích Ảnh Tập + Ám Nhận chém đứt 2 mắt trận nối đất. **\\|\\|** **C:** [»] Garrick & Alden hợp kích đập vỡ lõi Trùm, chiến trường lắng xuống -\\> [◎] Mở Bảo Rương Bạch Ngân & rương phụ chia chiến lợi phẩm: Ryan chọn trọn bộ tri thức (Toái Tinh Hô Hấp Pháp Bậc 6, Linh Dịch tôi thể cổ, bộ nhập môn Phù Văn + đồ phổ hướng dẫn khắc 4 Phù Văn (trong đó có bản khắc đầy đủ của Phù Văn Ổn Định — khớp mẫu Lilith từng quét thô từ Ngọc Bội Luna ở Ch.118)) -\\> [»] Cả đoàn rút ra, cửa Hầm Ngục bị phong tỏa vài tháng. | **\\= Kết quả:** Hạ Trùm Trung cấp, thu đủ 3 báu vật xoay chuyển 4B; lệnh phong tỏa Hầm Ngục tạo áp lực tranh đấu. **Hook 1 (Ch.138):** Hai mắt trận đứt lìa, trận áp chế vỡ tan mở lộ điểm yếu để Garrick & Alden tung đòn kết liễu. **Hook 2 (Ch.139):** Trở về tiểu viện đầu Đông, Tinh Thần Ryan đã chạm sát ngưỡng đột phá lớn. **★ Đắt giá:** Trận đánh vượt cấp chuẩn Luật Vật lý (Ch.138) & thu được bản đồ phổ khắc hoàn chỉnh của Phù Văn Ổn Định khớp mẫu quét cũ từ Ngọc Bội Luna (Ch.139). **[Δ]** Kho Phù Văn \\= 9; thu cổ tịch Bậc 6, Linh Dịch cổ & bộ dụng cụ khắc; xác lập chiến công cho suất Cấp B. | [W1] [W3] [W5] [F-002] [F-009] · Cấm Ryan đỡ trực diện đòn Trung cấp; giữ nguyên Ngọc Bội nứt. [ĐÃ BIẾT TỪ CH.118: Lilith đã lưu mẫu quét thô 4 Phù Văn Ngọc Bội — CẤM diễn như lần đầu biết Ngọc Bội có Phù Văn Ổn Định; cái mới là có bản đồ phổ hướng dẫn khắc + dụng cụ nhập môn]. |\n\n### **Tiểu Mạch 4B: Lilith Mốc 1, Bảo Tiên Ma Hạp, Tranh Đấu Thương Hội & Vivian (Cụm 6–10 \\| Ch.140–149 \\| 10 Chương)**\n\n| Cụm Nhịp + Số chương + Kiểu + Tông + POV | Chuỗi A -\\> B -\\> C (Kỹ năng / Vật phẩm / Chi phí) | \\= Kết quả & Móc câu + ★ Đắt giá + [Δ] | Neo & Cấm lộ |\n| :---- | :---- | :---- | :---- |\n| **Cụm 6 [2 ch. · Ch.140–141]** · [Đột phá -\\> Sáng chế] · Tông: Ch.140 T1 · Ch.141 T2 · POV: Ryan | **A:** [»] Đầu Đông (giữa Tháng 10), Ryan luyện Tinh Hải Minh Tưởng Pháp kết hợp mua Dược Tề Minh Tưởng Sơ cấp (~10–15 kim, giãn đúng Luật Kháng Dược Tề) & Tam Vị Linh Hoàn đẩy Tinh Thần 11 → 20 -\\> [◎] Lilith tiến hóa Mốc 1 ([W5]), lần đầu hóa tiểu tinh linh phồng má trêu chọc & ló nét ghen ngầm đáng yêu với Julia – Mia. **\\|\\|** **B:** [»] Dùng bộ tài liệu tầng 40 + Không gian Mô Phỏng (dừng an toàn đúng ngưỡng [W5]) mô phỏng thử sai hàng trăm lượt tổ hợp 4 Phù Văn Bậc 0 -\\> [◎] Nảy cách nghĩ đóng ngắt luân phiên + tận dụng hết nhánh Ma Tinh vụn thu từ mật đạo Linh Tuyền (Ch.126) nghiền thành bột pha men gốm làm lớp tích năng vi lượng. -\\> **C:** Khắc thành công nguyên mẫu Bảo Tiên Ma Hạp đầu tiên tặng Mia cất Tam Vị Linh Hoàn (mở đường cho Mia luyện Ngưng Linh lên C2) và phác thảo Mẫu Ấn Đóng Khắc ([W3]). | **\\= Kết quả:** Mở khóa Lilith Mốc 1; chế xong Bảo Tiên Ma Hạp 3 cỡ & phương pháp Mẫu Ấn giúp hạ mạnh giá bán, áp đảo thị trường. **Hook 1 (Ch.140):** Lilith Mốc 1 khoe năng lực đa luồng nhẹ, giục Ryan giải quyết ngay bài toán xói mòn hộp của Mia. **Hook 2 (Ch.141):** Mang bản mẫu sang Thương hội Violet bàn kế hoạch đánh sập Hắc Nha. **★ Đắt giá:** Lilith hóa tiểu tinh linh phồng má trêu chọc (Ch.140); cách đóng ngắt luân phiên tận dụng phế phẩm Ma Tinh vụn (Ch.141). **[Δ]** TT \\= 20, Lilith Mốc 1; Ryan thạo khắc Phù Văn Bậc 0; dùng hết nhánh Ma Tinh vụn Ch.126 + chi ~15–20 kim (Dược Tề & phôi gốm). | [W2] [W3] [W5] · Lilith vô hình với người ngoài, thoại [...], gọi \"chủ nhân\"; khóa trần ≤ 5 Phù Văn. |\n| **Cụm 7 [3 ch. · Ch.142–144]** · [Dựng xưởng -\\> Đột phá -\\> Tranh đấu] · Tông: Ch.142 T2 · Ch.143 T2/T3 · Ch.144 T2 · POV: Ryan / Vivian | **A:** [◎] Ryan trình diễn mẫu Bảo Tiên Ma Hạp cho Vivian, thống nhất chia 30–40% tiền lãi -\\> [»] Vivian lo Công Xưởng Đặc Hứa Trạng & dựng công xưởng 3 khâu kín kèm 3 lớp chống sao chép ([W3]). **\\|\\|** **B:** Song song chờ lô đầu, Ryan truyền Toái Tinh Hô Hấp Pháp cho Julia & Mia -\\> [◎] Ryan uống bình Linh Dịch cổ đầu tiên + chuyển luyện Toái Tinh đột phá **Sơ cấp Tam Giai (≥ 31)**, ra sân thử Bí Pháp Toái Tinh Kình (ghi rõ suy yếu sau chiêu) và nhận ra giáp da thường đã lỗi thời. **\\|\\|** **C:** Hắc Nha tưởng Hầm Ngục đóng sẽ bóp chết Violet nên ra sức chèn ép giá thu mua -\\> Vivian & Ryan tung lô đầu Bảo Tiên Ma Hạp nhắm thẳng thương đội đường dài & nhận đơn lớn Rương Thương Đội cấp tốc cho đoàn tiếp vận quân nhu tiền tuyến Solkar (thanh toán tiền đặt trước trước mùa đại hàn) -\\> [◎] Hắc Nha mua mẫu mổ xẻ liền bị lớp sáp kín làm cháy đen phôi, thuê thợ ngoài làm tay hỏng phần lớn ([W3]); toàn bộ thương đội và tuyến vận chuyển lớn quay sang Violet khiến Hắc Nha sụp đổ hoàn toàn. | **\\= Kết quả:** Công xưởng đi vào nề nếp ổn định; Ryan lên Sơ Tam; đánh sập triệt để Hắc Nha & thu nguồn lợi lớn. **Hook 1 (Ch.142):** Công xưởng vừa vào guồng ổn định chạy mẻ thử đầu tiên, Ryan trở về tiểu viện mở bình Linh Dịch cổ. **Hook 2 (Ch.143):** Người của Violet báo tin Hắc Nha đang dồn lực chèn ép giá thu mua hòng bóp chết thương hội. **Hook 3 (Ch.144):** Đêm tuyết đầu mùa sau đại thắng, Vivian hẹn Ryan ở lại công xưởng riêng \"đối chiếu sổ sách\". **★ Đắt giá:** Màn đột phá Sơ Tam (Ch.143) & cú đánh trúng tử huyệt hao hụt quân nhu Solkar đánh sập Hắc Nha (Ch.144). **[Δ]** Ryan đạt Sơ Tam (31+); Julia & Mia kiêm tu Toái Tinh; phần lãi chia bắt đầu đổ mạnh vào Ngân Phiếu. | [W3] [W5] [F-003] [F-004] [F-009] · Cấm truyền Tinh Hải; ghi rõ tác dụng phụ suy yếu của Toái Tinh Kình. |\n| **Cụm 8 [2 ch. · Ch.145–146]** · [Tình cảm -\\> Chuyển chức -\\> Vượt ranh giới] · Tông: T4 (Căng nhiệt -\\> Ngọt sâu) · POV: Ryan / Vivian | **A:** [◎] Đêm tuyết rơi tại công xưởng sau khi xong việc, hai người định ngày bảo dưỡng Mẫu Ấn và Vivian trao Thương Hội Tín Bài mời Ryan làm Phó hội trưởng -\\> Vivian cười đầy ẩn ý, trêu ngược chuyện \"tính toán nợ nần tình cảm\", bị Ryan áp sát xoay ngược thế trận hôn sâu kéo nhiệt sát ranh giới rồi cố ý dừng một nhịp hẹn đêm tiệc. **\\|\\|** **B:** [»] Gỡ sạch gánh nặng nội bộ & Hắc Nha, những ngày kế tiếp Vivian khép cửa tĩnh tâm hoàn tất đủ 4 điều kiện chuyển chức Sơ cấp Tinh Thần Thuật Sĩ ([W3]). -\\> **C:** [◎] Đêm tiệc mừng thắng lợi giữa Đông tại tiểu viện: chính cung Julia mỉm cười ngầm chấp thuận, Mia tinh nghịch chuốc rượu kéo Julia rút sớm -\\> trong men rượu ấm, ngự tỷ Vivian trêu ngược rồi bị Ryan đảo ngược thế trận, dỗ tới mềm nhũn, hai người vượt qua ranh giới cuối (Lilith ló bóng ghen ngầm bị dỗ rồi vội ngắt liên lạc ẩn đi). | **\\= Kết quả:** Ryan thành Phó hội trưởng; Vivian chuyển chức thành công & thành người yêu trọn vẹn trong hòa khí hậu cung. **Hook 1 (Ch.145):** Dứt mọi gánh nặng thương hội, Vivian quyết định khép cửa chuẩn bị vượt qua cánh cửa Chuyển chức. **Hook 2 (Ch.146):** Sáng hôm sau, sứ giả Công Hội mang thiệp triệu kiến khẩn từ Alden tới tận cổng. **★ Đắt giá:** Sự đối lập giữa nữ thương nhân khôn ngoan, quyết đoán ban ngày và hơi thở run rẩy khi bị đảo ngược thế trận; nét điềm đạm, thấu hiểu của chính cung Julia. **[Δ]** Nhận Thương Hội Tín Bài; Vivian lên Sơ cấp Tinh Thần Thuật Sĩ; quan hệ Ryan ↔ Vivian: Người yêu. | [W3] · KHÓA CỨNG: Vivian ngưng Ấn Ký vô hình bằng Hô Hấp Pháp nền tảng (KHÔNG dùng Minh Tưởng Pháp); giữ kín Lilith. |\n| **Cụm 9 [2 ch. · Ch.147–148]** · [Thu hoạch -\\> Chạm trần] · Tông: Ch.147 T1 -\\> T2 · Ch.148 T2 · POV: Ryan | **A:** [◎] Nhờ công vụ Bramwell & tầng 40, Alden phá lệ thăng Ryan lên Mạo hiểm giả Cấp B, trao Hoàng Kim Huy Chương ([W4]). -\\> **B:** Dùng tiền lãi + Điểm Cống Hiến Cấp B mua/đổi thành phẩm 1 bộ Giáp nhẹ Ma Đạo Sơ cấp tại quầy Cấp B thay giáp da thường ([W4]). **\\|\\|** **C:** [»] Nốt tháng cuối Đông, Ryan dùng hết Linh Dịch cổ + luyện Toái Tinh + Ma Thiện/Tam Vị Linh Hoàn của Mia + Dược Tề Luyện Thể Sơ cấp đẩy cận chiến chạm 40–42 (Sơ Tam hậu kỳ) -\\> [◎] Dò khắp các thương hội Ravenfall xác nhận cạn sạch vật liệu Chuyển chức Trung cấp do chiến sự Solkar & dư âm vụ Ironwood. | **\\= Kết quả:** Hoàn thiện trang bị Sơ Tam + khiên bảo mệnh; chạm đỉnh chiến lực địa phương, buộc phải rời thành. **Hook 1 (Ch.147):** Hoàn tất bộ trang bị Sơ Tam, Ryan trở về dồn toàn bộ tài nguyên tích lũy tập trung tu luyện tháng cuối Đông. **Hook 2 (Ch.148):** Ba động cơ hội tụ: Hầm Ngục đóng, Violet mở rộng lên Vương đô, lời hẹn Phân viện Astra của Luna. **★ Đắt giá:** Bước nhảy vị thế khi đeo Hoàng Kim Huy Chương Cấp B ngang hàng Kỵ Sĩ/Nam Tước. **[Δ]** Ryan đạt cận chiến 40–42, TT 20+, Cấp B; nhận Huy Chương & Giáp Ma Đạo; trừ chi phí giáp & Dược Tề. | [W4] [W5] [F-003] · Giáp mua thành phẩm (không tự khắc Kiên Cố, kho giữ nguyên 9 Phù Văn); không vượt trần 48. |\n| **Cụm 10 [1 ch. · Ch.149]** · [Chuyển tiếp/Khởi hành] · Tông: T1 -\\> T2 (Hào hứng – Mở chặng mới) · POV: Ryan | **A:** [»] Thống nhất kế hoạch theo Thương đội Violet mang lô hàng mẫu Bảo Tiên Ma Hạp lên Vương đô Lothian, vào Phân viện Astra tích lũy Học Phần đổi vật liệu Trung cấp & tìm cách sửa Ngọc Bội Luna. -\\> **B:** [»] Bàn giao tiểu viện Nội thành cho Violet làm cơ sở an toàn lấy ngang giá 60 kim tiền mặt; gộp phần lãi chia 4 tháng (nhờ khoản đặt trước của đơn lớn quân nhu Solkar) kết sổ kiểm kê tài sản & gửi gắm quản gia Walter trấn thủ công xưởng Ravenfall. -\\> **C:** [◎] Cuối Tháng 12/10026 (sát Tân Sinh Tiết 1/1/10027), cả nhóm theo Thương đội Violet rời cổng thành Ravenfall tiến về Vương đô Lothian. | **\\= Kết quả:** Khép lại trọn vẹn chặng biên địa; bàn giao mượt 100% sang 05.1a. **Hook:** Phía trước là Vương đô Lothian, Phân viện Astra cùng bóng dáng Sylvie – Alia Evernight và lời hẹn còn dang dở. **★ Đắt giá:** Cái ngoái nhìn lại tường thành đá cổ đầy quạ đen khép lại quãng thời gian gây dựng cơ nghiệp. **[Δ]** Chốt đủ thực lực, tài sản & trang bị mang theo. | [W4] [F-002] [F-003] · Kiểm đủ 100% vật phẩm mang theo (gồm đồ kỷ niệm & Thần Hi 2/3). |\n\n### **Chốt Chuyển Tiếp Sang 05.1a (Chặng 5A: Vương Đô Lothian)**\n\n> * **Thực lực cuối Chặng 4:**\n  * **Ryan:** Sơ cấp Tam Giai hậu kỳ (cận chiến **40–42** trên trần 48 nhờ +20% phá trần), Mạo hiểm giả **Cấp B**, **Tinh Thần 20+**, AI Lilith **Mốc 1** ([W5], kho **9 Phù Văn Sơ cấp độc lập**: *Sắc Bén, Khinh Linh, Liên Kết, Truyền Âm, Ghi Nhớ, Ổn Định, Cách Ly, Băng, Đặt Điều Kiện*); công pháp: Toái Tinh Hô Hấp Pháp (Bậc 6) & Tinh Hải Minh Tưởng Pháp (Bậc 7).\n  * **Hậu cung:** Julia đạt **Sơ Nhất hậu kỳ/đỉnh phong** Mục Sư tự do (kiêm tu Toái Tinh); Mia đạt **Sơ Nhất hậu kỳ** Linh Trù Sư (kiêm tu Toái Tinh, Cấp F Ảnh Lang Tiểu Đội, Ngưng Linh tiến sát/đạt C2 Thành Thục); Vivian là **Sơ cấp Tinh Thần Thuật Sĩ** (Chủ Thương hội Violet, đã vượt ranh giới cuối).\n> * **Tài sản & Giấy tờ:** **~60–65 kim tệ tiền mặt** (gồm 60 kim bàn giao tiểu viện) + **Định Danh Tài Phú Ngân Phiếu ~200–300+ kim** (lãi chia 4 tháng + khoản đặt trước đơn lớn quân nhu Solkar sau khi trừ chi phí); Hoàng Kim Huy Chương Cấp B, Thương Hội Tín Bài (Phó hội trưởng Violet), bản sao Công Xưởng Đặc Hứa Trạng, Thiết Mộc Huy Chương Cấp F (Mia).\n> * **Trang bị & Vật tư:** Vòng Tay Không Gian 1 m³, **Khinh Ảnh** (Ma Đạo Kiếm), Giáp nhẹ Ma Đạo Sơ cấp ([W4]), Thần Hi dây chuyền (**2/3 lần**, đeo ẩn); Cổ tịch Toái Tinh Hô Hấp Pháp, bộ nhập môn + dao/mực + đồ phổ 4 Phù Văn tầng 40, bộ Mẫu Ấn Đóng Khắc, Truyền Âm Ngọc Bội nứt của Luna (còn nguyên Phù Văn Liên Kết), bộ Bảo Tiên Ma Hạp (Mini đeo hông + Tiêu Chuẩn trong Vòng + lô hàng mẫu xe thương đội), cuộn phối phương Tái Sinh Dược Tề, bộ dụng cụ luyện kim, nồi chảo nhỏ của Mia, dược thủy dự phòng; Hắc Dực Trường Cung + ống tên sắt & dao luyện kim Sylvie tặng (đồ kỷ niệm).\n\n## **IV. TÓM TẮT BẢN ĐỒ (CHO 01.) & KHO LUẬT ĐỘC QUYỀN CHẶNG**\n\n*(Luật nền Thẩm Phán Đình, Linh Hoàn 5 bậc [C1/C2], 4 điều kiện Chuyển chức, Thang Công Pháp Bậc 1–10, tốc độ xe ngựa & quan thuế xem tại 00b. IV và 04. IV–VIII — KHÔNG chép lặp vào đây.)*\n\n### **Tóm Tắt Bản Đồ Cập Nhật Cho Mục IV Của 01.**\n\n*(Kịch bản chuyển chặng 3.5 -\\> 4: **CÙNG BẢN ĐỒ** [Thành Ravenfall] — Nhịp B @khoa-so-va-sao-luu có thể giữ nguyên Mục IV hiện hành của 01. hoặc đồng bộ gọn 4 dòng chuẩn [Tên] — [Vị trí] — [Ràng buộc cứng] bên dưới.)*\n\n> * **Thành Ravenfall** — Trọng trấn Hầm Ngục vương quốc Lothian (3 khu Ngoại/Nội/Thượng thành trên đồi; cổng thành và cổng phân khu có kiểm soát) — Bước vào mùa Đông (Tháng 10–12/10026); vật tư Trung cấp cạn sạch, khan hiếm nặng do chiến sự Solkar & dư âm vụ Ironwood; vỏ bọc vụ Bramwell là \"nổ kho Ma Tinh\"; Tử tước ở tiền tuyến.\n> * **Công Hội Mạo Hiểm Giả & Phân bộ Giáo Hội** — Ngoại thành (tòa đá 3 tầng) & khu Nội–Thượng thành — Phó hội trưởng Alden (Trung Nhất) tạm quyền Công Hội; Đội trưởng Garrick (Trung Nhị) xử lý hậu vụ Bramwell (cấm Sưu Hồn người vô tội) và chỉ huy viễn chinh; tầng hầm kín cũ đã bị tiếp quản phong tỏa.\n> * **Hầm Ngục Raven (Cấp C, 40 tầng)** — Quảng trường Ngoại thành (1 cửa vòm đá lớn, thu vé 1 ngân/người/lượt, ra vào mua lại vé) — Đầu 4A dị biến mở ra Bí Cảnh tầng 40; sau khi hạ Trùm Khôi Lỗi cuối 4A, cửa Hầm Ngục bị phong tỏa vài tháng.\n> * **Thương hội & Tiểu viện Ảnh Lang** — Nội thành (trụ sở/xưởng Violet & tiểu viện hẻm Tây Nội thành tường cao gần 3 thước; quầy Hắc Nha tại chợ Ngoại thành) — Violet (Vivian Chủ hội, Ryan Phó hội trưởng, xưởng Bảo Tiên Ma Hạp 3 khâu kín do Walter giữ); Hắc Nha sụp đổ hoàn toàn tuyến vận chuyển cuối 4B; Ảnh Lang đủ 3 người (Ryan Cấp C -\\> B, Julia, Mia Cấp F).\n\n### **Mẫu Hậu Phương & Dòng Tiền Xuyên Bản Đồ (3–5 dòng cho Mục II của 01. — Áp dụng khi ĐỔI BẢN ĐỒ sang 05.1a)**\n\n*(Giữ nguyên tên khung chuẩn để khớp quy trình khóa sổ; khi viết văn xuôi tuyệt đối không dùng từ \"dòng tiền\". Chặng 3.5 -\\> 4 là Cùng bản đồ nên chưa dán đè Mục II của 01.; khối này dựng sẵn để bốc thẳng khi rời Ravenfall sang 05.1a [Vương Đô Lothian].)*\n\n> * **Hậu phương Ravenfall:** Lão quản gia Walter trấn thủ xưởng Bảo Tiên Ma Hạp 3 khâu kín (giữ lịch bảo dưỡng/thay lõi Mẫu Ấn Đóng Khắc mỗi 50–100 lần/khuôn); tiểu viện Tây Nội thành đã bàn giao cho Thương hội Violet làm kho/cơ sở an toàn (đã thanh toán ngang giá 60 kim tiền mặt).\n> * **Nguồn thu định kỳ:** 20% tiền lãi Trị Liệu Dược Thủy 23% tại Bán Nguyệt Trấn (chuyển thẳng vợ chồng Dian – Givana); 20% lãi Trị Liệu 30% & Giải Độc độc quyền tại Violet; 30–40% tiền lãi xưởng Bảo Tiên Ma Hạp (kết chuyển qua Định Danh Tài Phú Ngân Phiếu).\n> * **Mạng lưới & Ràng buộc:** Thương hội Violet giữ đầu mối cung ứng dược thủy và đơn lớn Rương Thương Đội tuyến quân nhu Solkar; cửa Hầm Ngục Raven tạm phong tỏa vài tháng.\n\n### **Kho Luật Độc Quyền Chặng 4 (Nguồn Duy Nhất Trích NEO LUẬT CHƯƠNG)**\n\n> * **[W1] Lịch pháp, Thẩm tra & Trùm tầng 40:** Khung thời gian ~4 tháng (Đầu Tháng 9 → Cuối Tháng 12/10026, mùa Đông Tháng 10–12). Thẩm Phán Đình trả nguyên vẹn tài sản Violet sau khi xác minh vô tội (cấm Sưu Hồn); sát thủ mặt nạ sắt Ch.125 xác nhận thuộc hạ Bramwell đã bị bắt giữ kín. Trùm Khôi Lỗi Phù Văn Cổ Đại (Trung Nhất, lực 1,6–4 tấn — Ryan Sơ Nhị tuyệt đối không đỡ trực diện) chết chắc chắn mở Bảo Rương Bạch Ngân (= Trung cấp) & kích hoạt lệnh phong tỏa cửa Hầm Ngục vài tháng.\n> * **[W2] Quy chế Julia & Mia nhập đội & Cảm tri bóng tối:** Nộp 1 ngân/người (tổng 2 ngân) mở Thiết Mộc Huy Chương Cấp F (nhỏ 1 giọt máu khóa Huyết Ấn, không quét huyết mạch/chức nghiệp ẩn), Ryan dùng quyền Đội trưởng Cấp C bảo lãnh vào đội. Ám Dạ Cảm Tri phát hiện tiếng động, mùi máu, bóng ma thú bán kính **15–25m** trong hầm tối (không xuyên tường đá dày). Thời hạn Tam Vị Linh Hoàn: hộp thường/Vòng Không Gian giữ 3–4h, sau 6–8h còn ~50%, cất Bảo Tiên Ma Hạp giữ trọn 3–7 ngày (thông số hồi phục C1/C2 xem 00b.).\n> * **[W3] Thông số Phù Văn, Bảo Tiên Ma Hạp, Xưởng 3 khâu & Chuyển chức Vivian:** Đồ phổ tầng 40 gồm 4 Phù Văn Sơ cấp (*Cách Ly, Băng, Ổn Định, Đặt Điều Kiện* — trùng *Ổn Định* với Ngọc Bội Luna, nâng kho **6 → 9**). **Toái Tinh Hô Hấp Pháp:** Bậc 6 (x6,0, vô thuộc tính, không Khế ước) kèm Bí Pháp *Toái Tinh Kình* (+30% lực bộc phát & phản xạ trong 30–60 giây; hết giờ suy yếu nửa canh giờ, lạm dụng suy yếu 1–2 ngày). **Bảo Tiên Ma Hạp:** 4 Phù Văn Bậc 0 đóng ngắt luân phiên vài giây mỗi 2–3h, vỏ gốm 2 lớp men pha bột Ma Tinh vụn tích năng vi lượng, giữ tươi 3–7 ngày; giá 3 cỡ: Mini 3–5 kim, Tiêu Chuẩn 8–12 kim, Rương Thương Đội 30–50 kim. **Mẫu Ấn Đóng Khắc:** chỉ dùng cho Phù Văn Bậc 0 đơn giản, chịu tải **50–100 lần/khuôn** phải bảo dưỡng/thay lõi. **Xưởng 3 khâu:** Công Xưởng Đặc Hứa Trạng (thuế 5–8%) + 3 lớp chống sao chép (sáp/keo ma dẫn kín mạch cạy phá là cháy đen phôi; thợ Học Đồ+ đóng khuôn; tách 3 tổ thợ kèm Khế Ước Bảo Mật Sơ cấp da cừu 1–3 kim/tờ; thợ ngoài làm tay hỏng 70–80%). **Vivian chuyển chức Sơ cấp Tinh Thần Thuật Sĩ** (*Tâm Linh Động Sát / Tâm Linh Cảm Tri*): đủ 4 điều kiện 00b., bắt buộc vận chuyển Hô Hấp Pháp nền tảng ngưng tụ Ấn Ký vô hình (KHÔNG dùng Minh Tưởng Pháp khi ngưng Ấn Ký).\n> * **[W4] Hạng B & Giáp Ma Đạo:** **Hoàng Kim Huy Chương Cấp B** (thăng bậc ngoại lệ, 5 Phù Văn): có Quang Ảnh Biểu Độc Lập, **Hộ Chủ Quang Thuẫn** tự kích 1 lần (chặn trọn 1 đòn Sơ Tam ~800kg–1 tấn hoặc giảm 40–50% lực 1 đòn Trung Nhất ~1,6 tấn; không chặn nguyền rủa/Pháp Tắc; vỡ phải nạp lại tốn phí), miễn thuế cổng cá nhân & bảo lãnh 2–3 người nhà. **Giáp nhẹ Ma Đạo Sơ cấp** (*Kiên Cố + Khinh Linh* Bậc 0): mua/đổi thành phẩm tại quầy Cấp B Công Hội (Ryan không tự khắc *Kiên Cố*, kho giữ nguyên 9 Phù Văn).\n> * **[W5] Khóa AI Lilith & Lộ trình chỉ số:** Khóa chặt **Mốc 0** (≤ 0,5m, quét qua thị giác — TUYỆT ĐỐI KHÔNG tả chạm tay để quét) suốt 4A. Tinh Thần chạm 20 đầu 4B mở **Mốc 1** (hình bóng tiểu tinh linh bán trong suốt chập chờn, tóc dài trắng, cánh sáng nhỏ, đa luồng nhẹ, tầm quét **2–3m**). Mô Phỏng dừng an toàn ~12% Tinh Thần Lực (ngắt cứng 10%). Cận chiến Ryan đột phá **Sơ Tam (≥ 31)** giữa 4B và khóa cuối chặng ở **40–42** (trên trần Sơ cấp 48 nhờ +20% phá trần; tôn trọng Luật Kháng Dược Tề).\n> *";

export const ARC_05_1A_RAW_MD = "# **05.1a. ĐẠI CƯƠNG CHỜ — CHẶNG 5A: VƯƠNG ĐÔ LOTHIAN — NHẬP HỌC & THƯƠNG CHIẾN (GĐ 24 – 26)**\n\n*(Tiểu chặng chờ mở đầu Vương Đô — dự kiến ~10–12 chương, khung thời gian ~1,5 tháng. Hướng dẫn xoay vòng & Thay Máu 3 Tầng [ĐỔI BẢN ĐỒ]: Khi viết xong Chặng 4 [03c], chuyển tệp 03c vào thư mục **03. Lưu Trữ** với tên \"Đã Hoàn Thành — Chặng 4: Hầm Ngục Tầng 40 & Luyện Kim\", đổi tên tệp này thành **\"03. Đại Cương Tương Lai — Chặng 5A: Vương Đô Lothian — Nhập Học & Thương Chiến\"**. Lưu ý: Tầng A khóa cố định tại tệp \"00. Luật Cứng Xuyên Truyện\". Trong \"01. Hồ Sơ Nóng\", chạy chế độ ĐỔI BẢN ĐỒ: GIỮ NGUYÊN mục \"Hậu Phương & Dòng Tiền Xuyên Bản Đồ\"; XÓA SẠCH Tầng B [Ravenfall], Tầng C [Chặng 4] cùng NPC ở lại Ravenfall sau khi đã khóa sổ vào 02; dán nguyên khối Tầng B [Lõi Vương Đô Lothian] và Tầng C1 [Chặng 5A] ở Mục V tệp này vào Mục IV của 01. Hồ Sơ Nóng. Sau khi viết xong Chặng 5A, chuyển tệp này vào 03. Lưu Trữ và đôn tệp 05.1b lên 03. CHỈ GẮN TỆP NÀY KHI LẬP DÀN Ý; TUYỆT ĐỐI KHÔNG GẮN KHI VIẾT BẢN THẢO.)*\n\n# **0. BẢNG ĐIỀU KHIỂN PHƯƠNG HƯỚNG & TỐC ĐỘ (CHẶNG 5A)**\n\n*(Mở màn bản đồ mới Vương Đô Lothian: tập trung 3 nhịp nối tiếp — hành trình thời chiến qua đồng bằng Aurora, tái ngộ Sylvie nhập học Phân viện Astra, hội ngộ Alia tại phủ Công tước Evernight và thương chiến Bảo Tiên Ma Hạp giải vây cho Vivian.)*\n\n| Chế độ Tốc độ | Nhịp diễn biến Chặng 5A | Tổng số chương |\n| :---- | :---- | :---- |\n| **T1 — Nhanh (Cô đọng)** | 2 ch. hành trình gọn, tái ngộ Sylvie & nhập học Phân viện Astra · 3–4 ch. gặp Alia, ra mắt Công tước Evernight & tiệc hậu cung · 3 ch. thương chiến Bảo Tiên Ma Hạp & ký Quân Nhu Đặc Hứa Lệnh giải vây cho Vivian. | **8–9 chương** |\n| **T2 — Chuẩn Webnovel (Khuyên dùng)** | 2–3 ch. đường đi đồng bằng Aurora (đánh lui ma vật/giặc cướp thời chiến), tái ngộ Sylvie tại phố nguyên liệu & giải bài toán học phí (~45–50 kim) thuê tiểu viện chân đồi · 4–5 ch. tìm tới phủ Công tước Evernight gặp Alia, ra mắt Damian & Cecilia Hawthorne, lộ nội tình hôn ước Hoàng tử Richard & mở tiệc hội ngộ 5 nữ chính · 3–4 ch. Vivian bị Chi nhánh Thương hội Kim Sư (Chưởng quầy Gideon Mercer) ép giá Bảo Tiên Ma Hạp → móc nối Công tước Damian thử nghiệm hậu cần tiền tuyến, ký Quân Nhu Đặc Hứa Lệnh bảo kê Violet. | **10–12 chương** |\n| **T3 — Chậm Đằm (Khai thác sâu)** | Mở rộng không khí sinh hoạt học viện, đời sống Ma Cụ dân dụng 3 tầng ở Vương đô, độ ấm tiệc tái ngộ dàn nữ chính và màn đấu trí thương trường với Chi nhánh Thương hội Kim Sư (Chưởng quầy Gideon Mercer). | **13–14 chương** |\n\n## **Lựa chọn Phương hướng từng nút (Chặng 5A):**\n\n* *Nút A (Thứ tự Hội ngộ Evernight vs. Thương chiến Violet):* **A1 (Chuẩn — Đan xen mượt):** Nhập học nhờ Sylvie → gặp Alia & ra mắt Công tước Damian Evernight trước → dùng móc nối Evernight giải vây cho Vivian trước Chi nhánh Thương hội Kim Sư (Chưởng quầy Gideon Mercer) bằng Quân Nhu Đặc Hứa Lệnh. \\| **A2 (Đẩy thương chiến lên trước):** Giải vây bước đầu cho Vivian để Ryan tạo tiếng vang thương giới rồi mới bước vào phủ Công tước ra mắt cha mẹ Alia.\n* *Nút B (Độ dày hành trình qua đồng bằng Aurora):* **B1 (Chuẩn — Gọn 2–3 chương):** Dùng 1 trận đánh giặc cướp/ma vật thời chiến vừa khởi động thực lực Sơ cấp Tam Giai đỉnh phong + Ảnh Lang Tiểu Đội 3 người vừa cài phông nền Nhân loại đang thất thế trước Thú Nhân. \\| **B2 (Lướt nhanh 1 chương):** Lướt nhanh đường đi để bước thẳng vào cổng Vương đô và màn tái ngộ Sylvie.\n\n# **I. SỔ PHỤC BÚT & BÍ MẬT HOẠT ĐỘNG TẠI CHẶNG 5A**\n\n*(Rào chắn chung: giữ kín vỏ bọc Ấn Ký Ẩn, Độ thân hòa Đỉnh cấp & bản chất Raphael của Lilith; TUYỆT ĐỐI chưa lộ huyết mạch Fernir/Gia tộc Frostvale của Sylvie; giữ nguyên Thần Hi dây chuyền 2/3 lần; không thêm nữ chính mới vượt ranh giới — chỉ thân mật tự nhiên với 4 người cũ Julia – Mia – Alia – Vivian.)*\n\n| Phục bút / Bí mật | Gieo từ | Vai trò tại Chặng 5A | Mốc & File sẽ giải |\n| :---- | :---- | :---- | :---- |\n| **1. Thân phận Alia Evernight & Hôn ước ép buộc với Hoàng tử Richard** | Ch.100 (Bán Nguyệt Trấn) | **[LỘ NỘI TÌNH]** Gặp cha mẹ Alia (Công tước Damian Evernight & Cecilia Hawthorne), rõ thế bị trói bởi ý chỉ cân bằng quyền lực của Quốc vương Marcus. | Giải trọn khi Richard chết ở **Chặng 5.5 (File 05.1c)**. |\n| **2. Huyết mạch phản tổ Fernir & Gia tộc Frostvale của Sylvie** | Ch.103 | [GIỮ KÍN NGỤY TRANG] Bản thân Sylvie hoàn toàn không biết mình mang huyết mạch Fernir (chỉ nghĩ mình là Bán Tinh Linh bình thường, dùng Ma Cụ Huyễn Sắc Trâm ngụy trang tóc trắng sang vàng nhạt cho đỡ gây chú ý); đang học diện học bổng tài năng tại Phân viện Astra. | Nhá hàng bởi Iris ở **Chặng 5B (File 05.1b)** & Seraphina ở **Chặng 6B–6.5 (05.2b–05.2c)**; bùng nổ cuối **Chặng 10C (05.6c)** & giải trọn ở **Chặng 11 (05.7a–c)**. |\n| **3. Âm mưu Thú Nhân & Chiến sự biên giới** | Chặng 3 (03) | [PHÔNG NỀN THỜI CHIẾN] Đầu Chặng 5A Nhân loại đang thất thế trước Thú Nhân, giặc cướp giả danh hoành hành; Bảo Tiên Ma Hạp tiếp viện cho Evernight gián tiếp góp phần đảo chiều chiến sự. Nghe tin ngay sau vụ Edwin Ironwood dùng Xích Nhung Thảo ở Ravenfall, Luna Ashenford đã kết thúc sớm kỳ trao đổi tại Phân viện Astra để về Đế Đô Asteria báo cáo gia tộc điều tra nhà Ironwood; trước khi lên đường, nàng đã gặp và gửi nhờ bạn thân Rosalia giữ hộ nửa Ngọc Bội (kèm lời nhắn nhắc tên Ryan). | Đẩy lùi mở tiệc ở **Chặng 5.5 (05.1c)**; nối tuyến Luna ở **Chặng 8–9 (05.4–05.5)**. |\n| **4. Liên minh hậu cần Evernight – Thương hội Violet** | **[GIEO MỚI]** | Công tước Damian (nắm quân giới) ký đơn quân nhu Bảo Tiên Ma Hạp lớn & bảo kê Violet trước Chi nhánh Thương hội Kim Sư (Chưởng quầy Gideon Mercer). | Nâng cấp thành liên minh hậu cần ngầm cuối **Chặng 5.5 (File 05.1c)**. |\n| **5. Vật liệu Chuyển chức Trung cấp trong kho Học Phần Astra** | Chặng 4 (03c) | **[MỞ ĐỘNG CƠ]** Ryan phát hiện kho Học Phần Phân viện tích trữ vật liệu Chuyển chức Trung cấp đang cháy hàng ngoài thị trường. | Giải quyết bằng kèo bái sư Iris ở **Chặng 5B (File 05.1b)**. |\n| **6. Điểm nghẽn thiếu thợ khắc Phù Văn (Gieo mầm Dây chuyền tự động)** | **[GIEO MỚI — Ẩn dài hạn]** | Khi mở rộng xưởng Bảo Tiên Ma Hạp chạy đơn quân nhu Evernight, Ryan và Vivian vướng khâu thuê học đồ khắc Phù Văn quá chậm và tốn kém → Ryan buột miệng mong có cỗ máy tự động khắc theo khuôn thay người. | Nối trực tiếp sang dự án **Dây chuyền Ma Đạo Khí tự động** làm cùng Astrid & Sylvie ở **Chặng 8 (File 05.4)**. |\n\n# **II. HỒ SƠ NHÂN VẬT HOẠT ĐỘNG CHẶNG 5A**\n\n## **1. Đoàn đồng hành xuất phát (Tóm gọn — bản đầy đủ xem 01. Hồ Sơ Nóng & File 05.0)**\n\n* **Ryan:** Sơ cấp Tam Giai đỉnh phong (Ảnh Kiếm Sĩ), Mạo hiểm giả cấp B, Tinh Thần 20+; mang đặc quyền trần thuộc tính **+20%** từ Tiến Hóa Dược Tề Nguyên Bản (trần Sơ cấp đạt **48**) và định hướng rèn luyện thành thạo nhánh **U Ảnh** hướng tới mốc Đại Sư; tại Vương đô chức nghiệp hiếm không quá lạ nên không cần giấu chức nghiệp Ảnh Kiếm Sĩ.\n* **Lilith:** Hình bóng tiểu tinh linh bán trong suốt (Mốc 1 — chưa tiến hóa Mốc 2 ở 5A), bản chất tàn hồn Raphael cấm lộ.\n* **Julia (18 tuổi):** Mục Sư tự do hệ Quang, hiền thê chính cung \"ngoài dịu trong tinh nghịch\"; bộ kỹ năng đang dùng và định hướng gồm **Thánh Quang Thuẫn** (hướng tới **Thánh Quang Vũ** ở bậc sau); đậu sát hạch diện chính quy vào lớp Quang Minh phụ trợ Phân viện Astra.\n* **Mia (18 tuổi):** Dạ Ảnh Miêu, Sơ cấp Linh Trù Sư; đăng ký diện học viên thực hành Dược Thảo & Sinh Thái Ma Vật tại Phân viện Astra.\n* Vivian Violet (23 tuổi): Chủ Thương hội Violet, dẫn thương đội đưa nhóm Ryan lên Vương đô (để lại lão quản gia Walter trông coi cơ sở hậu phương tại Ravenfall, điều hành xưởng Bảo Tiên Ma Hạp và làm đầu mối tiếp vận hàng hóa, tình báo). Mang Bảo Tiên Ma Hạp mở thị trường tại Vương đô, bị Chi nhánh Thương hội Kim Sư (do Chưởng quầy Gideon Mercer cầm đầu) ép giá/đòi mua đứt bản quyền → nhờ Ryan–Alia móc nối Công tước Damian ký đơn quân nhu lớn để đứng vững; song song mở rộng thương hội và gom nguyên liệu trong ~5 tháng ở Vương đô, Vivian mua được phương pháp chuyển chức Sơ cấp Tinh Thần Thuật Sĩ tại Vương đô để tiến cấp từ ngưỡng Học Đồ, tiếp tục tu luyện tuyến Tinh Thần Thuật Sĩ với Tử Tinh Minh Tưởng Pháp, tạo nền cho Tâm Linh Động Sát và Khế Ước Thúc Phược.\n\n## **2. Nữ chính tái ngộ trọng tâm tại Chặng 5A**\n\n* **Alia Evernight (Nhân loại — 20 tuổi — TÁI NGỘ TRỌNG TÂM):**\n  * *Nhãn tính cách:* Lý trí, kiêu hãnh, tự trọng cao, quen gánh vác một mình và ghét sến súa; yêu thích đồ ngọt và sợ nhện. Đã vượt ranh giới với Ryan từ trước khi rời Bán Nguyệt Trấn; trong thời gian về phủ gia tộc đã hoàn thành chuyển chức **Sơ cấp Tật Phong Kiếm Sĩ** phát triển từ nền tảng Phong Kiếm.\n  * *Ngoại hình & Biểu cảm:* Cao ~1m70, tóc vàng óng, mắt xanh lam thẫm (sapphire), khí chất kiếm sĩ quý tộc anh tư; hay mặc yếm lụa hồng nhạt bên trong. Hiếm cười lớn, hay khẽ \"Hừ!\" che vẻ hài lòng hoặc che trán bất lực khi Ryan làm màu.\n  * *Gu trang phục:* Thường ngày váy quý tộc tối giản trắng ngà/xanh navy hoặc sơ mi trắng cổ V phối chân váy xẻ nhẹ; chiến đấu giáp da nhẹ phối hộ vai kim loại trắng bạc – xanh lam đậm, tóc đuôi ngựa cao.\n  * *Vai trò chặng này:* Tái ngộ Ryan tại phủ Công tước Evernight, làm rõ nội tình hôn ước ép buộc với Hoàng tử út Richard Lothian, dẫn Ryan ra mắt cha mẹ và làm cầu nối cho đơn hàng quân nhu Bảo Tiên Ma Hạp của Vivian.\n* **Sylvie (Frostvale — Bán Tinh Linh, ngoại hình ~19–20 tuổi — TÁI NGỘ):**\n  * Nhãn tính cách & Ngoại hình: Trầm tĩnh, tỉ mỉ, ít nói làm nhiều; cao ~1m62, mắt xanh lam nhạt, tai nhọn ngắn, đầu ngón tay có vết chai luyện kim. Đang dùng Ma Cụ Huyễn Sắc Trâm ngụy trang mái tóc gốc trắng tuyết thành vàng nhạt cho đỡ gây chú ý (bản thân Sylvie hoàn toàn không biết bí mật huyết mạch Fernir & gia tộc Frostvale; cấm lộ sớm trước độc giả/đoàn người).\n  * *Gu trang phục:* Thường ngày váy dài thanh nhã xanh lam nhạt/trắng/xám bạc; làm việc sơ mi trắng xắn tay khoác tạp dề da mềm nhiều túi, tóc buộc thấp sau gáy.\n  * *Vai trò chặng này:* Đang theo học Phân viện Astra diện học bổng tài năng nhờ thư giới thiệu của ông chủ Tiệm Luyện Kim cũ; tình cờ tái ngộ nhóm Ryan tại phố nguyên liệu Luyện Kim dưới chân đồi Phân viện, hướng dẫn bài toán học phí nhập học và thuê tiểu viện.\n\n## **3. Dàn NPC hoạt động tại Chặng 5A**\n\n* **Công tước Damian Evernight & Phu nhân Cecilia Hawthorne (Cha mẹ Alia):** Nắm binh quyền lớn và mảng quân giới tại Lothian, bất mãn với hôn ước ép buộc nhưng thân bất do kỷ vì ý chỉ Quốc vương. Tán thành Ryan khi gặp mặt tại phủ Công tước; Damian thử nghiệm Bảo Tiên Ma Hạp thấy quá hiệu quả cho tiền tuyến chống Thú Nhân nên lập tức ký đơn đặt hàng quân nhu lớn (Quân Nhu Đặc Hứa Lệnh) và đứng ra bảo kê Thương hội Violet.\n* **Chưởng quầy Gideon Mercer (Chi nhánh Thương hội Kim Sư tại Vương đô):** Lão thương nhân cáo già, đại diện nhánh địa phương của Thương hội Kim Sư (một trong Tam Đại Thương Hội) tại Nội Thành Thương Mại. Thấy Bảo Tiên Ma Hạp có tiềm năng liền tung 2 đòn chèn ép thực tế: (1) Bắt tay xưởng đầu mối Vương đô găm hàng, đẩy giá phôi vỏ và bột Ma Tinh tinh luyện khiến Violet khó mở xưởng; (2) Tung bài dìm hàng công khai trên *Vương Đô Tuần San* mỉa mai Bảo Tiên Ma Hạp là \"đồ chơi tỉnh lẻ dễ rò ma lực\" nhằm ép Vivian bán đứt bản quyền.\n* **Viện trưởng Godfrey (Cao cấp Tam Giai — NPC nền Phân viện Astra):** Trầm ổn, công tâm, giữ vững quy chế bán tự trị của Phân viện Astra.\n* **Hoàng tử út Richard Lothian (Nhắc nền qua lời nhà Evernight):** Con út Quốc vương Marcus, thực lực và mưu lược tầm thường nhưng được ban hôn ước với Alia để cân bằng binh quyền nhà Evernight (chưa đụng mặt trực tiếp tại 5A).\n\n# **III. ĐẠI CƯƠNG CHI TIẾT CHẶNG 5A (GĐ 24 – 26)**\n\n*(Khung thời gian: ~1,5 tháng đầu tại Vương đô. Ranh giới tình cảm: không thêm nữ chính mới vượt ranh giới; giữ độ ấm tự nhiên với Julia – Mia – Alia – Vivian và đẩy độ thân thiết của Sylvie khi hội ngộ.)*\n\n## **1. Bối cảnh 4 khu Vương Đô Lothian & Quy chế Phân viện Astra**\n\n* **Bố cục 4 khu Vương đô Lothian:** (1) **Hoàng Thành** (trung tâm, cung điện nguy nga, cấm địa Cung Đình Thủ Hộ Giả); (2) **Khu Quý Tộc & Thánh Đường** (phía Đông Bắc: phủ Công tước Evernight, Đại Giáo Đường Quang Minh, dinh thự đại quý tộc); (3) **Nội Thành Thương Mại** (phía Nam: chợ lớn sầm uất, chi nhánh Tam Đại Thương Hội, văn phòng mới của Violet, quán rượu nghe ngóng tin tức); (4) **Đồi Tây Bắc — Phân viện Astra** (khu bán tự trị phủ Trận pháp Truyền Kỳ, rìa chân đồi là phố nguyên liệu Luyện Kim và khu tiểu viện học viên thuê sinh hoạt).\n* **Phân viện Astra (Lothian):** Tọa lạc tại khu đồi yên tĩnh phía Tây Bắc Vương đô, trực thuộc Chủ Viện Astra (Đế Quốc Asteria) nên hưởng quy chế bán tự trị — Hoàng thất Lothian không thể tùy tiện xông vào bắt người. Toàn bộ Phân viện được **Trận pháp cấp Truyền Kỳ** bảo vệ (mạnh hơn cả Siêu Phàm trận pháp của Vương đô; Vương đô có thể bị hủy diệt nhưng Phân viện thì không). Cơ chế nhập học gồm 2 diện rõ ràng: **diện Chính quy khảo hạch** (học phí vừa phải ~10–15 kim/người/kỳ) và **diện Dự thính / Đặc cách không qua kỳ thi năm** (thu phí nặng ~30–50 kim/người). Hệ thống **Học Phần** phân tách 2 nhóm rõ ràng: **Học Phần Học Thuật** (từ nộp thiết kế Ma Cụ/luận văn Luyện Kim, dùng đổi công pháp, tài nguyên nghiên cứu, vật liệu Luyện Kim và tối đa một phần kỹ năng) và **Học Phần Thực Chiến** (từ ủy thác/càn quét Hầm Ngục hoặc khảo hạch thực chiến — điều kiện bắt buộc phải kèm theo khi muốn đổi **Chiến Kỹ Trung cấp thực chiến** và bí kỹ thực chiến trong kho học viện). Kho học viện tích trữ sẵn tài nguyên chiến lược, bao gồm **vật liệu Chuyển chức Trung cấp** đang khan hiếm ngoài thị trường vì chiến tranh.\n\n## **2. Hành trình qua đồng bằng Aurora, Tái ngộ Sylvie & Nhập học Phân viện Astra**\n\n* Nhóm Ryan (cùng Julia, Mia) đi nhờ thương đội Vivian qua đồng bằng Aurora tiến về Vương đô Lothian; dọc đường đánh lui ma vật và giặc cướp giả danh lợi dụng chiến loạn (Nhân loại đang thất thế trước Thú Nhân).\n* Tới Vương đô, tình cờ gặp lại Sylvie (đang theo diện học bổng tài năng nhờ thư giới thiệu của ông chủ Tiệm Luyện Kim cũ, dùng Huyễn Sắc Trâm ngụy trang mái tóc sang màu vàng nhạt) tại phố nguyên liệu Luyện Kim dưới chân đồi Phân viện; qua lời Sylvie, Ryan biết Luna Ashenford đã kết thúc sớm kỳ trao đổi ngay sau sự cố Xích Nhung Thảo ở Ravenfall để về Đế Đô Asteria báo cáo gia tộc Bá tước điều tra nhà Ironwood (trước khi rời đi, Luna đã gặp và gửi nhờ bạn thân Rosalia giữ hộ nửa Ngọc Bội kèm thư nhắn nhắc tên Ryan).\n* Nhờ Sylvie hướng dẫn, Ryan giải bài toán học phí hợp logic từ quỹ mang theo ở Ravenfall (gồm ~60–65 kim tệ tiền mặt bán tiểu viện/tích lũy cộng Định Danh Tài Phú Ngân Phiếu ~200–300+ kim tiền cổ tức Violet): chi tổng ~45–50 kim tiền mặt (chưa cần rút lớn từ Ngân phiếu) — Ryan và Julia đậu bài sát hạch thực lực (Sơ cấp Tam Giai + Mục Sư tự do) hưởng mức phí ưu đãi diện chính quy (~10–15 kim/người), riêng Mia đóng phí diện học viên thực hành Dược Thảo & Sinh Thái Ma Vật; cả ba thuê một tiểu viện kín đáo ngoài rìa chân đồi Phân viện giá ~2 kim/tháng để tiện sinh hoạt chung và thí nghiệm Ma Cụ.\n* Tại bảng đổi thưởng Phân viện, Ryan phát hiện **vật liệu Chuyển chức Trung cấp** nằm trong danh sách đổi Học Phần của học viện; đồng thời ngay sau khi ổn định nhập học, Ryan cùng **Sylvie** vào **Thư viện Phân viện Astra** dành **1–2 tuần** để AI Lilith quét **Thu Thập** toàn bộ đồ phổ **Phù Văn Sơ cấp 8 nhóm** (đặc biệt nạp đủ 6 Phù Văn mấu chốt: **Trữ Ma, Giới Hạn, Phản Hồi, Phóng Ma, Cảm Tri, Quan Trắc**), tạo nền tảng tri thức hoàn chỉnh hợp lệ trước khi nghiên cứu Ma Cụ mới.\n\n## **3. Tái ngộ Alia Evernight, Ra mắt Phủ Công Tước & Tiệc Hội Ngộ**\n\n* Nghe tin về **Alia** tại quán rượu Nội Thành Thương Mại → tìm tới phủ Công tước Evernight gặp lại nàng (trao nhau nụ hôn; trong thời gian trở về phủ gia tộc, Alia đã hoàn thành chuyển chức **Sơ cấp Tật Phong Kiếm Sĩ** phát triển từ nền tảng Phong Kiếm), nắm rõ nội tình hôn ước ép buộc với Hoàng tử út **Richard Lothian**.\n* Ra mắt cha mẹ Alia (**Damian Evernight** & **Cecilia Hawthorne**) và được hai người tán thành (họ phản đối hôn ước nhưng bị trói bởi ý chỉ cân bằng quyền lực của Quốc vương).\n* Tổ chức tiệc hội ngộ ấm áp cùng **Julia, Mia, Alia, Sylvie, Vivian**; dàn nữ chính hòa hợp, thân thiết.\n\n## **4. Mạch thương mại Vivian & Quân Nhu Đặc Hứa Lệnh**\n\n* Vivian mang Bảo Tiên Ma Hạp lên Vương đô mở rộng (giao lão quản gia Walter trông coi xưởng và cầu nối tiếp vận hậu phương từ Ravenfall), đồng thời âm thầm tu luyện tuyến Tinh Thần Thuật Sĩ (Tử Tinh Minh Tưởng Pháp, rèn Tâm Linh Động Sát, Khế Ước Thúc Phược) trong ~5 tháng bám rễ Vương đô. Nàng lập tức bị Chưởng quầy Gideon Mercer (Chi nhánh Thương hội Kim Sư) tung 2 đòn chèn ép: bóp nguồn cung phôi vỏ/bột Ma Tinh tinh luyện và tung bài dìm hàng trên Vương Đô Tuần San nhằm ép bán đứt bản quyền.\n* Nhờ Ryan–Alia móc nối, Công tước Damian Evernight (nắm quân giới) thử nghiệm Bảo Tiên Ma Hạp thấy cực hiệu quả cho việc giữ tươi dược liệu và lương thực trên tuyến tiếp vận tiền tuyến chống Thú Nhân → lập tức ký đơn đặt hàng quân nhu lớn (Quân Nhu Đặc Hứa Lệnh) và đứng ra bảo kê Thương hội Violet, đập gãy hoàn toàn mưu đồ của Gideon Mercer.\n* Bước ngoặt này giúp Thương hội Violet bám rễ vững chắc tại Vương đô, gián tiếp góp phần đảo chiều chiến sự Thú Nhân và đặt nền tự nhiên cho liên minh hậu cần ngầm Evernight – Violet ở cuối Chặng 5.5; Chưởng quầy Gideon Mercer tạm thời lùi bước nhưng vẫn ngấm ngầm bám đuôi thăm dò, tạo đà cho cú dứt điểm ở 05.1c.\n\nSau khi thương hội đứng vững nhờ đơn quân nhu Evernight, Vivian tận dụng nguồn vốn và mạng lưới giao dịch tại Nội Thành Thương Mại để tìm mua phương pháp chuyển chức Sơ cấp Tinh Thần Thuật Sĩ (một công pháp hiếm khó kiếm ở thành nhỏ như Ravenfall), chính thức hoàn thành bước chuyển chức từ Học Đồ lên Sơ cấp Tinh Thần Thuật Sĩ làm nền tảng tu luyện dài hơi tại Vương đô.\n\n* Khi mở rộng xưởng chạy đơn lớn, Ryan nhận ra điểm nghẽn thiếu thợ khắc Phù Văn (thuê học đồ chậm và tốn kém) → buột miệng mong có cỗ máy tự động khắc theo khuôn thay người, gieo mầm cho dây chuyền tự động Chặng 8.\n\n# **IV. CHỐT CHUYỂN TIẾP SANG FILE 05.1b (CHẶNG 5B: LUYỆN KIM HỒI TIẾP & TRUNG CẤP)**\n\n* Thực lực & Trạng thái: Ryan vẫn giữ Sơ cấp Tam Giai đỉnh phong (Ảnh Kiếm Sĩ, giữ đặc quyền trần +20% tiến sát trần cận chiến 46–48 và rèn độ thuần thục hướng tới Đại Sư nhánh U Ảnh), Tinh Thần 20+ (Lilith Mốc 1 bán trong suốt), đã cùng Sylvie Thu Thập trọn bộ đồ phổ Phù Văn Sơ cấp 8 nhóm tại Thư viện Phân viện Astra; Julia là Sơ cấp Mục Sư tự do (sở hữu Thánh Quang Thuẫn, định hướng lên Thánh Quang Vũ); Mia là Sơ cấp Linh Trù Sư; Alia là Sơ cấp Tật Phong Kiếm Sĩ (tiến sát Sơ Tam đỉnh phong); Sylvie giữ ngụy trang tóc vàng nhạt bằng Huyễn Sắc Trâm; Vivian (đã mua phương pháp chuyển chức và tiến cấp Sơ cấp Tinh Thần Thuật Sĩ từ ngưỡng Học Đồ) song song mở rộng thương hội và tu luyện tuyến Tinh Thần Thuật Sĩ (Tử Tinh Minh Tưởng Pháp, Tâm Linh Động Sát, Khế Ước Thúc Phược), cơ sở hậu phương Ravenfall do lão quản gia Walter trông coi; nền thế cục ghi nhận Selana (Chuẩn Thánh Nữ Quang Minh Giáo Hội, Trung cấp Nhị–Tam Giai) đang bí mật điều tra và chủ trì truy quét mạng lưới Tà Giáo tràn từ Vaelor sang Vương đô Lothian (chưa gặp lại ở 5A).\n* **Cơ sở & Hậu phương:** Cả nhóm đã nhập học Phân viện Astra, thuê tiểu viện chân đồi (~2 kim/tháng); quỹ tiền mặt dắt lưng còn ~10–20 kim, cộng Định Danh Tài Phú Ngân Phiếu ~200–300+ kim và dòng lãi chia 30–40% từ đơn quân nhu Bảo Tiên Ma Hạp của Vivian.\n* **Động cơ mở đầu File 05.1b:** Sau 1–2 tuần cùng Sylvie vào Thư viện Phân viện Astra để AI Lilith Thu Thập trọn bộ đồ phổ Phù Văn Sơ cấp 8 nhóm (Trữ Ma, Giới Hạn, Phản Hồi, Phóng Ma, Cảm Tri, Quan Trắc), Ryan đã có đủ cơ sở lý thuyết vững chắc; để nhanh chóng gom đủ Học Phần đổi vật liệu Chuyển chức Trung cấp và tạo vị thế/chỗ dựa phá vỡ hôn ước ép buộc cho Alia (đồng thời đáp trả màn gây sự của đám công tử quý tộc phe cánh Richard tại học viện), Ryan quyết định bỏ lối sống điệu thấp, tung cặp Ma Cụ Hồi Tiếp (Tam Vị Linh Hoàn).\n\n# **V. GÓI WORLD BUILDING THAY MÁU CHUẨN 3 TẦNG (KÉO SANG 01. HỒ SƠ NÓNG)**\n\n*(Hướng dẫn Thay Máu ĐỔI BẢN ĐỒ: Tầng A khóa cố định tại tệp \"00. Luật Cứng Xuyên Truyện\". Khi rời Thành Ravenfall sang Vương Đô Lothian, trong \"01. Hồ Sơ Nóng\": GIỮ NGUYÊN mục \"Hậu Phương & Dòng Tiền Xuyên Bản Đồ\"; XÓA SẠCH Tầng B [Ravenfall] và Tầng C [Chặng 4]; dán nguyên khối Tầng B và Tầng C1 bên dưới vào Mục IV của 01. Hồ Sơ Nóng. Khi xong Chặng 5A chuyển sang 05.1b, GIỮ NGUYÊN Tầng B và chỉ thay Tầng C1 bằng Tầng C2. Canon gốc luôn lưu trọn tại 04. Bách Khoa Thế Giới.)*\n\n## **Tầng B — [LÕI BẢN ĐỒ HIỆN TẠI: VƯƠNG ĐÔ LOTHIAN — CHỈ XÓA KHI ĐỔI BẢN ĐỒ]**\n\n*(Giữ nguyên xuyên suốt 3 tệp 05.1a → 05.1b → 05.1c; chỉ xóa sạch khi rời Vương Đô sang Đại Sâm Lâm Elvira [05.2a].)*\n\n* **Bố cục 4 khu & Thế lực lõi Vương Đô Lothian:** (1) **Hoàng Thành** (trung tâm, cấm địa Cung Đình Thủ Hộ Giả); (2) **Khu Quý Tộc & Thánh Đường** (Đông Bắc: phủ Công tước Evernight, Đại Giáo Đường Quang Minh); (3) **Nội Thành Thương Mại** (Nam: chợ lớn, Chi nhánh Thương hội Kim Sư do Chưởng quầy Gideon Mercer cầm đầu, văn phòng mới Thương hội Violet, quán rượu); (4) **Đồi Tây Bắc — Phân viện Astra** (khu bán tự trị trực thuộc Chủ Viện Astra Đế Quốc Asteria, phủ **Trận pháp cấp Truyền Kỳ** mạnh hơn trận Siêu Phàm Vương đô, Hoàng thất không thể tự ý xông vào; chân đồi có phố nguyên liệu Luyện Kim và khu tiểu viện học viên thuê ~2 kim/tháng).\n* **Quy chế Phân viện Astra & Học Phần:** 2 diện nhập học: Chính quy khảo hạch (~10–15 kim/người/kỳ) và Dự thính/Đặc cách (~30–50 kim/người). Tại Vương đô chức nghiệp hiếm không quá lạ nên Ryan không cần giấu chức nghiệp Ảnh Kiếm Sĩ. Hệ thống Học Phần phân tách rõ: **Học Phần Học Thuật** (từ nộp thiết kế Ma Cụ/luận văn Luyện Kim, dùng đổi công pháp, tài nguyên nghiên cứu, vật liệu Luyện Kim) vs. **Học Phần Thực Chiến** (từ ủy thác/càn quét Hầm Ngục hoặc khảo hạch thực chiến — bắt buộc phải có mới đổi được **Chiến Kỹ Trung cấp** và bí kỹ thực chiến). Kho học viện tích trữ vật liệu Chuyển chức Trung cấp đang khan hiếm ngoài chợ vì chiến tranh.\n* **Khung Thực chiến Trung cấp & Ngưỡng Cao tầng (đồng bộ File 04 V.6):**\n  * *Trung cấp (41–100, Ma lực Lỏng):* Hệ số x4 (Lực 1,6–4 tấn — riêng cá nhân Ryan hưởng đặc quyền trần +20% mở tới 120 Lực ở Tam Giai so với trần 100 thông thường; tổng Ma Lực gấp ~5–8 lần Sơ cấp); bứt tốc 40–80 m/s (~150–290 km/h); phi hành ngắn (lướt/bay thấp 1–3 phút, cao \\<50m); chém đôi khối thép/khôi lỗi đá; kiếm khí tầm trung 10–15m, diện rộng 15–25m (sập tòa nhà/quét tiểu đội); Tinh Thần Cảm Tri 10–30m (Nhất Giai) → 50m (Tam Giai), xuyên ẩn khí Sơ cấp; tầm phép 50–150m.\n  * *Ngưỡng Cao cấp (101–190, Ma lực Rắn — như Iris, Viện trưởng Godfrey):* Hệ số x8 (8–15 tấn), bứt tốc 100–200 m/s, tự do phi hành ~150–300 km/h, diện rộng 50–100m, cảm tri 100–500m.\n  * *Ngưỡng Siêu Phàm (191–310 — như Quốc vương Marcus, Cung Đình Thủ Hộ Giả, hình chiếu Bán Thần Ác Ma bị áp chế):* Hệ số x16 (30–50 tấn), chạm Mach 1 (~340 m/s), diện rộng 200–500m, cảm tri 1–3 km.\n* **Đời sống & Ma Cụ Dân Dụng 3 Tầng (đồng bộ File 04 VI.5):** Dân thường dùng đèn dầu/lò củi/muối thô; Nội thành/Thương hội dùng Ma Cụ bản thô 1–2 Phù Văn Sơ cấp (2–15 kim, nạp Ma Lực/bột Ma Tinh định kỳ): **Ma Đạo Đăng** (*Quang + Ổn Định*), **Hỏa Tinh Lô** (*Hỏa + Giới Hạn*), **Tịnh Thủy Pháp Bàn** (*Thủy + Thanh Lọc*); Đại Quý Tộc/Học Viện/Hoàng Thất dùng hầm **Hàn Băng Khố**, ống nước ấm Phù Văn, **Lưu Ảnh Thủy Tinh** và xe ngựa **Khinh Linh Trận Bàn**.\n\n## **Tầng C1 — [GÓI LUẬT TIỂU CHẶNG: CHẶNG 5A (NHẬP HỌC & THƯƠNG CHIẾN VIOLET)]**\n\n*(Dùng riêng cho tệp 05.1a; khi chuyển sang 05.1b thì giữ nguyên Tầng B và thay Tầng C1 bằng Tầng C2.)*\n\n* **Quân đội, Hậu cần Solkar & Bảo Tiên Ma Hạp:** Biên chế Công tước Evernight 20.000–40.000 quân (vương bài *Bạch Phong Kỵ Sĩ Đoàn*). Tuyến tiếp vận Sa mạc Solkar kéo dài 10–20 ngày gặp 3 tử huyệt: suy hao 20–35% dược tính, thịt ma thú hỏng sau 1–2 ngày, và thường xuyên bị kỵ binh Thú Nhân tập kích. **Bảo Tiên Ma Hạp** (bản rương thương đội 30–50 kim, nạp nhẹ Ma Lực giữ tươi 3–7 ngày không đốt Ma Tinh) cắt hơn nửa hao hụt → cơ sở thực tế để Công tước Damian cấp **Quân Nhu Đặc Hứa Lệnh** bảo kê Thương hội Violet, bẻ gãy 2 đòn chèn ép của Chi nhánh Thương hội Kim Sư (Chưởng quầy Gideon Mercer: găm nguồn phôi/bột Ma Tinh + bài dìm trên *Vương Đô Tuần San*).\n* **Bài toán Học phí, Tài chính & Nhịp thực chiến 5A:** Quỹ khởi đầu từ Ravenfall gồm ~60–65 kim tệ tiền mặt cộng Định Danh Tài Phú Ngân Phiếu ~200–300+ kim; chi ~45–50 kim tiền mặt nhập học 3 người (chính quy 10–15 kim/người cho Ryan–Julia; diện thực hành Dược Thảo & Sinh Thái Ma Vật cho Mia) và thuê tiểu viện chân đồi ~2 kim/tháng. Trong suốt 5A, Ryan vẫn ở ngưỡng Sơ cấp Tam Giai đỉnh phong (chuẩn thực chiến Sơ cấp x2: lực 800 kg – 1 tấn — riêng Ryan chạm ngưỡng ~960 kg nhờ đặc quyền trần 48 Lực (+20%) từ Tiến Hóa Dược Tề Nguyên Bản; bứt tốc 15–30 m/s, chưa có Tinh Thần Cảm Tri hay phi hành); Alia là Sơ cấp Tật Phong Kiếm Sĩ (tốc độ và phong nhận sắc bén).\n* **Luật Thương Chiến Phong Kiến & Tam Đại Thương Hội (đồng bộ File 04 IV.2):** Quan thuế cổng thành/biên giới 5–10% (hàng chiến lược thời chiến 15%), thương thuế 10%, công xưởng thuế 5–8% kèm *Công Xưởng Đặc Hứa Trạng*; **không có luật chống độc quyền** (găm hàng/phá giá/bóp nguồn cung là hợp pháp — chỉ phá được bằng **Quân Nhu Đặc Hứa Lệnh** của Đại Quý Tộc miễn quan thuế và đi tuyến quân đội). **Tam Đại Thương Hội:** *Hồng Nguyệt* (dược tề, nô lệ, tình báo ngầm) \\| *Kim Sư* (khoáng sản, vũ khí, quân nhu — đối thủ trực tiếp ở 5A) \\| *Thiên Không* (tuyến Ma Pháp Phi Thuyền, đấu giá cao cấp).";

export const ARC_05_1B_RAW_MD = "# **05.1b. ĐẠI CƯƠNG CHỜ — CHẶNG 5B: VƯƠNG ĐÔ LOTHIAN — LUYỆN KIM HỒI TIẾP & TRUNG CẤP (GĐ 27 – 29)**\n\n*(Tiểu chặng chờ giữa Vương Đô — dự kiến ~10–12 chương, khung thời gian ~2–2,5 tháng. Hướng dẫn xoay vòng & Thay Máu 3 Tầng [CÙNG BẢN ĐỒ]: Khi viết xong Chặng 5A [05.1a], chuyển tệp 05.1a vào thư mục 03. Lưu Trữ với tên \"Đã Hoàn Thành — Chặng 5A: Vương Đô Lothian — Nhập Học & Thương Chiến\", đổi tên tệp này thành \"03. Đại Cương Tương Lai — Chặng 5B: Luyện Kim Hồi Tiếp & Trung Cấp\". Lưu ý: Tầng A khóa cố định tại tệp \"00. Luật Cứng Xuyên Truyện\". Trong \"01. Hồ Sơ Nóng\", chạy chế độ CÙNG BẢN ĐỒ: GIỮ NGUYÊN Tầng B [Lõi Vương Đô Lothian] và mục \"Hậu Phương & Dòng Tiền Xuyên Bản Đồ\"; CHỈ XÓA Tầng C1 [Chặng 5A] và dán nguyên khối Tầng C2 [Chặng 5B] ở Mục V tệp này thay vào. Sau khi viết xong Chặng 5B, chuyển tệp này vào 03. Lưu Trữ và đôn tệp 05.1c lên 03. CHỈ GẮN TỆP NÀY KHI LẬP DÀN Ý; TUYỆT ĐỐI KHÔNG GẮN KHI VIẾT BẢN THẢO.)*\n\n# **0. BẢNG ĐIỀU KHIỂN PHƯƠNG HƯỚNG & TỐC ĐỘ (CHẶNG 5B)**\n\n*(Chặng bùng nổ danh tiếng học thuật & sức mạnh lõi tại Phân viện Astra: phá vỡ điệu thấp bằng cặp Ma Cụ Hồi Tiếp, bái sư Iris, đột phá Trung cấp Nhất Giai U Ảnh Kiếm Sĩ và tiến hóa AI Lilith Mốc 2 sắc nét.)*\n\n| Chế độ Tốc độ | Nhịp diễn biến Chặng 5B | Tổng số chương |\n| :---- | :---- | :---- |\n| **T1 — Nhanh (Cô đọng)** | 4 ch. Gareth Thorne gây sự → phá điệu thấp nộp Hồi Lưu Ổn Áp Khắc Bút làm sốc quản sự Harlen & Thám Mạch Ma Kính chốt bái sư Iris · 4–5 ch. sửa Truyền Âm Ngọc Bội, đột phá U Ảnh Kiếm Sĩ, AI Lilith Mốc 2 (Tinh Thần 41+) & nâng cấp đồng đội. | **8–9 chương** |\n| **T2 — Chuẩn Webnovel (Khuyên dùng)** | 4–5 ch. Gareth Thorne mỉa mai → phá điệu thấp chế Hồi Lưu Ổn Áp Khắc Bút (4 Phù Văn) gây sốt toàn Phân viện & đưa bản thiết kế Thám Mạch Ma Kính (4 Phù Văn) chốt kèo bái sư Iris bao vật liệu Trung cấp (nhá hàng dị thường kinh mạch Sylvie, sửa Truyền Âm Ngọc Bội, xử lý vị thế Tái Sinh Dược Tề) · 5–6 ch. luyện Cổ tịch Hô Hấp Pháp Trung cấp đột phá Trung cấp Nhất Giai U Ảnh Kiếm Sĩ (U Ảnh Ám Nhận, định hướng đổi Ảnh Bộ & U Ảnh Trảm), cộng hưởng 3 nguồn đưa Tinh Thần chạm 41+ kích hoạt Lilith Mốc 2 sắc nét & nâng cấp nền tảng cho Julia – Mia – Alia. | **10–12 chương** |\n| **T3 — Chậm Đằm (Khai thác sâu)** | Khai thác sâu tương tác sư đồ Iris–Ryan, từng bước thí nghiệm mạch hồi tiếp cùng Sylvie, màn cà khịa ghen ngầm đáng yêu của Lilith Mốc 2 và không khí luyện tập nâng cấp cả tiểu đội. | **13–14 chương** |\n\n## **Lựa chọn Phương hướng từng nút:**\n\n* *Nút A (Nhịp phá điệu thấp & Luyện Kim Hồi Tiếp):* **A1 (Chuẩn — Tông 2 kỹ thuật sắc nét):** Viết trọn 2 nhịp bùng nổ (Hồi Lưu Ổn Áp Khắc Bút làm sốc lão quản sự Harlen → Thám Mạch Ma Kính chốt hạ \"cuồng Luyện Kim\" Iris), rồi nối liền đột phá U Ảnh Kiếm Sĩ & Lilith Mốc 2. \\| **A2 (Nhịp nhanh thực dụng):** Cô đọng màn kiểm định Hồi Lưu Ổn Áp Khắc Bút trong nửa chương, dồn đất cho tương tác sư đồ Iris–Ryan và quá trình chuyển chức Trung cấp.\n* *Nút B (Nhịp đột phá U Ảnh Kiếm Sĩ & AI Lilith Mốc 2):* **B1 (Chuẩn — Tách 2 cao trào riêng):** Chốt đột phá U Ảnh Kiếm Sĩ + thử uy lực U Ảnh Ám Nhận trước, rồi bùng nổ Lilith Mốc 2 chạm Tinh Thần 41+ ở cảnh riêng ấm áp và hài hước. \\| **B2 (Đột phá kép cùng lúc):** Đẩy hiệu ứng tiến hóa sinh mệnh khi bước vào Trung cấp kích thẳng Tinh Thần vượt 41+ khiến Lilith hóa Tiểu tinh linh sắc nét ngay sau lễ chuyển chức.\n\n# **I. SỔ PHỤC BÚT & BÍ MẬT HOẠT ĐỘNG TẠI CHẶNG 5B**\n\n*(Rào chắn chung: TUYỆT ĐỐI CHƯA LỘ Iris là đệ tử Bán Thần Charlotte [chỉ biết Iris thực lực Cao cấp, lười xử lý hành chính]; giữ kín vỏ bọc Ấn Ký Ẩn, Độ thân hòa Đỉnh cấp & bản chất Raphael của Lilith; giữ kín huyết mạch Fernir/Gia tộc Frostvale của Sylvie; giữ nguyên suất chuyển chức Long Kỵ Sĩ cho Chặng 8; chưa thêm nữ chính mới vượt ranh giới.)*\n\n| Phục bút / Bí mật | Gieo từ | Vai trò tại Chặng 5B | Mốc & File sẽ giải |\n| :---- | :---- | :---- | :---- |\n| **1. Thân phận đệ tử Bán Thần Charlotte của Iris** | **[GIEO MỚI — CẤM LỘ SỚM]** | Trong suốt Chặng 5B (và 5C–5.5), tuyệt đối chưa tiết lộ Iris là đệ tử Bán Thần Charlotte; chỉ xây dựng hình tượng giáo sư Luyện Kim thực lực Cao cấp, cuồng Phù Văn và cực kỳ bao che đồ đệ. | Chính thức tiết lộ ở cuối **Chặng 6.5 (File 05.2c)** khi Iris tỉnh lại; gặp Charlotte ở **Chặng 8 (File 05.4)**. |\n| **2. Cổ tịch Hô Hấp Pháp Trung cấp & AI Lilith tiến hóa hoàn chỉnh** | Chặng 4 (03c) | **[TRẢ & TIẾN HÓA]** Ryan đột phá Trung cấp Nhất Giai (**U Ảnh Kiếm Sĩ** — Đặc tính tiến cấp **U Ảnh Ám Nhận**); Tinh Thần chạm **41+** kích hoạt **AI Lilith tiến hóa hoàn chỉnh (Mốc 2)** thành Tiểu tinh linh sắc nét. | Hậu cung biết Khí Linh AI ở **Chặng 18B–C (05.14b–c)**; đúc Thân Thể Người Thật ở **Chặng 22A (05.18a)**; giải trọn bản chất Tàn Hồn Nữ Thần Vương Raphael ở **Chặng 23B (05.19b)**; Máy chủ AI ở **Chặng 8 (05.4a–c)**. |\n| **3. Huyết mạch phản tổ Fernir & Gia tộc Frostvale của Sylvie** | Ch.103 | **[NHÁ HÀNG — CẤM LỘ]** Bản thân Sylvie hoàn toàn không biết mình có huyết mạch Fernir (chỉ tưởng mình là Bán Tinh Linh bị chứng nhói đau kinh mạch chưa rõ nguyên nhân và che tóc trắng cho đỡ gây chú ý). Trong lúc Sylvie phụ giúp tại khu thí nghiệm, Iris với nhãn lực đệ tử Bán Thần thoáng nhận ra kinh mạch Sylvie dị thường và dao động Ma Cụ che mái tóc vàng nhạt nhưng tôn trọng riêng tư không hỏi sâu. | Nhá tiếp bởi Seraphina ở **Chặng 6B–6.5 (File 05.2b–05.2c)**; bùng nổ cuối **Chặng 10C (05.6c)** & giải trọn ở **Chặng 11 (File 05.7a–c)**. |\n| **4. Truyền Âm Ngọc Bội (sửa chữa) & Vị thế Tái Sinh Dược Tề** | Ch.88 / Chặng 3–4 (03–03c) | **[XỬ LÝ TỰ NHIÊN]** Ryan dùng phòng thí nghiệm Iris sửa hoàn chỉnh **Truyền Âm Ngọc Bội** (4 Phù Văn: *Liên Kết, Truyền Âm, Ghi Nhớ, Ổn Định*; đã đối chiếu Phù Văn *Ổn Định* từ đồ phổ Bí Cảnh Chặng 4) và ghi nhớ sâu cấu trúc; xác định **Tái Sinh Dược Tề** là tinh phẩm Sơ cấp lưu thông (hiếm ở Troll Chi Tâm và độ khó luyện), cho Sylvie tham khảo bình thường. | Truyền Âm Ngọc Bội nối dự án mạng thông tín **Chặng 8–10 (File 05.4–05.6)**; Tái Sinh Dược Tề khép tự nhiên tại đây. |\n| **5. Trần băng thông Thức Hải của AI Lilith Mốc 2 (Gieo mầm Máy Chủ AI Offline)** | **[GIEO MỚI — Ẩn dài hạn]** | Khi Lilith Mốc 2 hỗ trợ mô phỏng đa luồng mạch Phù Văn/Ma Cụ bậc Trung cấp, nàng buột miệng than rằng Thức Hải người thường bắt đầu có dấu hiệu nghẽn luồng tính toán trước mô hình phức tạp bậc cao. | Làm nền tự nhiên cho đề xuất chế tạo **Máy Chủ AI Offline** đặt dưới tầng hầm ở **Chặng 8 (File 05.4)** và hoàn thiện ở **Chặng 10 (File 05.6)**. |\n\n# **II. HỒ SƠ NHÂN VẬT HOẠT ĐỘNG CHẶNG 5B**\n\n# **1. Nữ chính mới xuất hiện & trọng tâm tại Chặng 5B**\n\n* **Iris (Nhân loại — ~25–27 tuổi — MỚI XUẤT HIỆN):**\n  * *Nhãn tính cách:* Ngoài mặt điềm tĩnh, tao nhã chuẩn phong thái giáo sư học viện, thực chất lười xử lý giấy tờ hành chính và đấu đá phe phái (cố tình xin sang Phân viện Lothian cho rảnh nợ); hễ gặp thiết kế Ma Cụ hoặc tư duy Phù Văn độc lạ là mắt sáng rực quên sạch hình tượng, cực kỳ bao che đồ đệ và dễ mềm lòng trước sự quan tâm chân thành.\n  * *Ngoại hình cốt lõi:* Cao ~1m72, vóc dáng cao ráo đầy đặn quyến rũ chuẩn ngự tỷ; tóc dài gợn sóng màu tím than (tím sẫm) buông xõa mềm mại, mắt xám bạc ánh khói vừa lười biếng vừa thâm sâu, da trắng mịn màng. Đặc điểm riêng: lúc nghiên cứu hay đeo kính gọng mảnh và có thói quen vén lọn tóc ra sau tai khi tập trung suy nghĩ (tháo kính khi chiến đấu hoặc nghỉ ngơi).\n  * *Biểu cảm & Phản ứng:* Mỉm cười dịu dàng tao nhã kiểu giáo sư trước người ngoài, nhưng thấy bản vẽ Phù Văn hay thì mắt sáng rực như mèo thấy mỡ cười tít mắt đầy phấn khích; giận dỗi chống cằm thở dài bất lực, gõ nhẹ ngón tay lên trán Ryan trách yêu đầy nuông chiều.\n  * *Gu trang phục:* Thường ngày váy dài xẻ tà thanh lịch tím nhạt/trắng ngà tôn đường cong, khoác khăn choàng mỏng; làm việc/chiến đấu áo choàng học viện/Pháp Sư cao cấp trắng viền tím vàng chiết eo tôn dáng xẻ tà hai bên.\n  * Vai trò chặng này: Giáo sư Luyện Kim thực lực Cao cấp (giấu thân phận đệ tử Bán Thần Charlotte), bị bản thiết kế Thám Mạch Ma Kính của Ryan chinh phục, nhận Ryan làm đồ đệ, tài trợ trọn gói vật liệu Chuyển chức Trung cấp cùng lượng lớn Dược Tề Minh Tưởng Trung cấp tẩm bổ Tinh Thần và cho mượn phòng thí nghiệm.\n* **Lilith (Bước ngoặt tiến hóa Mốc 2):** Tinh Thần Ryan chạm **41+** định hình Tiểu tinh linh cỡ nắm tay sắc nét (tóc dài trắng xóa, mắt đỏ, răng nanh ma cà rồng, váy lolita xanh dương nhạt), cử chỉ và cảm xúc tự nhiên như người thật, hay cà khịa & ghen ngầm (chỉ mình Ryan thấy).\n\n# **2. Dàn nữ chính đồng hành trọng tâm Chặng 5B (Tóm gọn — đầy đủ xem 01. Hồ Sơ Nóng & 05.0)**\n\n* **Sylvie:** Phụ giúp Ryan thí nghiệm tại khu nghiên cứu, được tham khảo phối phương Tái Sinh Dược Tề; bị Iris thoáng nhận ra dị thường kinh mạch và Ma Cụ che tóc nhưng không hỏi sâu.\n* **Julia (18 tuổi):** Theo học lớp Quang Minh phụ trợ, giữ đồng bộ kỹ năng **Thánh Quang Thuẫn** (định hướng **Thánh Quang Vũ**), chuẩn bị dùng Học Phần đổi **Minh Tưởng Pháp Trung cấp hệ Quang** & học **Quang Minh Tịnh Hóa** (cùng đồng bộ củng cố **Thánh Quang Thuẫn / Thánh Quang Vũ**); đà tu luyện tiến sát Sơ cấp Nhị Giai.\n* Mia (18 tuổi): Thực hành Dược Thảo & Sinh Thái Ma Vật, nâng độ thuần thục Linh Vị Điều Hòa + Ngưng Linh, nấu Linh Thiện tẩm bổ Tinh Thần kết hợp khử tạp chất dược tính Dược Tề Minh Tưởng Trung cấp cho Ryan và lên công thức Tam Vị Linh Hoàn (cần nguyên liệu tầng giữa Hầm Ngục Hắc Vụ ở 5C để hoàn thiện); tiến sát Sơ cấp Nhị Giai.\n* **Alia Evernight (20 tuổi):** Thường xuyên luyện kiếm cùng Ryan, tiến sát **Sơ cấp Tam Giai đỉnh phong** (chuẩn bị sẵn sàng cho Chặng 5C và lên Trung cấp ở Elvira).\n* **Vivian Violet:** Tuyến song hành hậu phương Vương đô: vừa mở rộng xưởng Bảo Tiên Ma Hạp, gom nguyên liệu và duy trì thế giằng co thương trường với Chưởng quầy **Gideon Mercer** (Chi nhánh Kim Sư), vừa đều đặn tu luyện tuyến **Tinh Thần Thuật Sĩ** (**Tử Tinh Minh Tưởng Pháp, Tâm Linh Động Sát, Khế Ước Thúc Phược**), cơ sở hậu phương cũ có **lão quản gia Walter** trông coi vững chắc.\n\n# **3. Dàn NPC hoạt động tại Chặng 5B**\n\n* **Giáo sư / Quản sự phòng Học Phần Harlen (Trung cấp Nhị Giai):** Lão học giả Luyện Kim bảo thủ, khó tính, tạo cú sốc lan truyền khắp Phân viện khi trực tiếp kiểm định **Hồi Lưu Ổn Áp Khắc Bút** của Ryan.\n* **Gareth Thorne (Sơ cấp Nhị Giai):** Công tử quý tộc phe cánh Hoàng tử Richard, chuyên gây chuyện mỉa mai thân phận bình dân của Ryan và xỉa xói hôn ước Alia tại học viện, làm mồi nhử trực tiếp khiến Ryan phá vỡ điệu thấp.\n* **Viện trưởng Godfrey (Cao cấp Tam Giai):** Trầm ổn, công tâm, trực tiếp duyệt quy chế Học Phần lớn và giấy chứng nhận sáng chế học thuật nội bộ cho cặp Ma Cụ của Ryan.\n\n# **III. ĐẠI CƯƠNG CHI TIẾT CHẶNG 5B (GĐ 27 – 29)**\n\n*(Khung thời gian: ~2–2,5 tháng nghiên cứu Ma Cụ, bái sư và chuyển chức Trung cấp. Ranh giới tình cảm: đẩy nhiệt hảo cảm sư đồ Iris và độ gắn bó thí nghiệm với Sylvie; chưa vượt ranh giới với nữ chính mới.)*\n\n# **1. Phá vỡ điệu thấp — Cặp Ma Cụ \"Hồi Tiếp\" & Bái sư Iris**\n\n* Dựa trên trọn bộ đồ phổ Phù Văn Sơ cấp 8 nhóm mà Ryan và Sylvie đã dành 1–2 tuần Thu Thập tại Thư viện Phân viện Astra (gồm 6 Phù Văn mới: **Trữ Ma, Giới Hạn, Phản Hồi, Phóng Ma, Cảm Tri, Quan Trắc**), Ryan có đủ cơ sở kỹ thuật hợp lệ để nghiên cứu Ma Cụ mới. Tại học viện, công tử quý tộc **Gareth Thorne** (phe cánh Richard) liên tục gây chuyện mỉa mai thân phận bình dân của Ryan và xỉa xói chuyện Alia. Nhằm nhanh chóng có địa vị, Học Phần và chỗ dựa phá vỡ hôn ước ép buộc cho Alia, Ryan quyết định bỏ lối sống điệu thấp, vận dụng AI Lilith cùng tư duy mạch điều khiển hồi tiếp (feedback loop) thiết kế cặp Ma Cụ Sơ cấp chuẩn giới hạn an toàn (4 Phù Văn/vật phẩm) nhắm thẳng vào nỗi đau của giới Luyện Kim – Phù Văn:\n  * *Nhịp 1 — Hồi Lưu Ổn Áp Khắc Bút (Gây sốt toàn Phân viện):* Ryan tự tay chế 1 mẫu thử hoàn chỉnh kèm bản thiết kế nộp đổi Học Phần (khớp tay nghề Sơ cấp sau khi đã khắc Bảo Tiên Ma Hạp): lắp lõi vật liệu ma dẫn làm buồng đệm trong thân bút, khắc 4 Phù Văn Sơ cấp: **Trữ Ma** (tụ điện chứa ma lực đệm) + **Ổn Định** (san phẳng dao động dòng ma lực trước đầu ngòi) + **Giới Hạn** (khóa trần lưu lượng tối đa chống nổ phôi khi lỡ tay) + **Phản Hồi** (hồi phần ma lực thừa về buồng đệm và làm cán bút rung nhẹ báo hiệu chỉnh nhịp thở). Lão quản sự phòng Học Phần bảo thủ **Harlen** kiểm định xong sốc nặng, khiến cái tên Ryan nổ tung khắp Phân viện và lọt vào tai giáo sư **Iris**.\n  * Nhịp 2 — Thám Mạch Ma Kính (Chốt hạ \"cuồng Luyện Kim\" Iris): Khi Iris gọi Ryan lên phòng thí nghiệm truy hỏi nguyên lý vòng hồi tiếp, vì linh kiện đầu dò của Thám Mạch Ma Kính đòi hỏi tinh thể chuẩn cao, Ryan đưa bản thiết kế và mạch suy nghĩ để Iris tự tay lắp mẫu thử (tấm kính tinh thể cầm tay gắn đầu kim dò, khắc 4 Phù Văn Sơ cấp: Phóng Ma vi lượng bắn dòng dò cực nhỏ không đủ kích nổ + Cảm Tri bắt điểm tắc nghẽn đường khắc + Quan Trắc hiện điểm lỗi thành vệt đỏ mờ trên mặt kính + Đặt Điều Kiện tự ngắt mạch ngay nếu chạm xung đột Quy Tắc mạnh). Thấy giải quyết trúng nỗi đau \"hay nổ phôi khi thử Ma Cụ\" của mình, Iris mắt sáng rực vỡ òa, lập tức ra kèo: bái sư ngay, vật liệu Chuyển chức Trung cấp sư phụ bao trọn! Ryan đồng ý bái Iris làm sư phụ, và giữ lại chiếc Thám Mạch Ma Kính mẫu thử đó (do Iris giao cho đồ đệ dùng kèm) làm công cụ kiểm lỗi phôi thường trực về sau.\n* *Quyền lợi bản quyền & Xử lý vật phẩm cũ:* Phân viện Astra đổi bằng lượng Học Phần lớn thuộc diện **Học Phần Học Thuật** (dùng đổi sách Phù Văn, vật liệu nghiên cứu, một phần công pháp — còn Chiến Kỹ Trung cấp thực chiến như Ảnh Bộ, U Ảnh Trảm và Quang Minh Tịnh Hóa vẫn bắt buộc phải kèm điều kiện **Học Phần Thực Chiến** từ Hầm Ngục) + giấy chứng nhận sáng chế học thuật (chỉ lưu hành nội bộ hệ thống học viện Astra), còn quyền sản xuất thương mại bên ngoài vẫn thuộc Ryan. Ryan giữ bản quyền thương mại **Hồi Lưu Ổn Áp Khắc Bút** để vừa kiếm thêm vừa hỗ trợ học đồ xưởng Bảo Tiên Ma Hạp tăng tỷ lệ thành công, nhưng vẫn nhận ra khâu khắc tay không thể mở rộng quy mô lớn (tiếp tục nuôi ý tưởng tự động hóa). Trong thời gian thực hành tại phòng thí nghiệm của Iris, Ryan tranh thủ sửa hoàn chỉnh **Truyền Âm Ngọc Bội** bị nứt ở Chặng 3.5 (nhân tiện ghi nhớ sâu cấu trúc 4 Phù Văn cho dự án mạng thông tín Chặng 8); đồng thời để Sylvie tham khảo bình thường phối phương **Tái Sinh Dược Tề** (vốn là tinh phẩm Sơ cấp lưu thông, không cần giấu giếm).\n* *Nhá hàng phục bút Sylvie:* Trong một lần Sylvie phụ giúp Ryan tại khu thí nghiệm, Iris với nhãn lực đệ tử Bán Thần thoáng nhận ra kinh mạch Sylvie có dị thường và trên mái tóc vàng nhạt có dao động Ma Cụ che giấu (bản thân Sylvie vẫn hoàn toàn không biết mình có huyết mạch Fernir), nhưng tôn trọng riêng tư nên không hỏi sâu.\n\n# **2. Chuyển chức U Ảnh Kiếm Sĩ, Tiến hóa AI Lilith Mốc 2 & Nâng cấp Tiểu đội**\n\n* Trước khi đột phá, Ryan đã tích lũy nhóm thuộc tính cận chiến chạm đỉnh trần cá nhân **46–48** (đặc quyền trần **+20%** từ Tiến Hóa Dược Tề Nguyên Bản). Nhờ nền tảng thể chất đã luyện từ **Cổ tịch Hô Hấp Pháp Trung cấp** (thu được ở Bảo Rương Bạch Ngân tầng 40 Hầm Ngục Raven) kết hợp **vật liệu Chuyển chức Trung cấp** do Iris tài trợ, Ryan chính thức đột phá **Trung cấp Nhất Giai** (ma lực hóa lỏng, mở Tinh Thần Cảm Tri, phi hành ngắn; trần cảnh giới Trung cấp Tam Giai của Ryan mở rộng lên tới **120** thay vì 100 như người thường) và hoàn thành chuyển chức tiến cấp lần 2 từ Ảnh Kiếm Sĩ lên **U Ảnh Kiếm Sĩ**, bắt đầu lộ trình rèn độ thuần thục hướng tới mốc Đại Sư nhánh U Ảnh.\n* Tái rèn nâng cấp Ma Đạo Kiếm – Khinh Ảnh: Do theo quy chuẩn thực chiến, phôi vũ khí Sơ cấp rót toàn lực Ma lực hóa lỏng (Trung cấp, hệ số x4) sẽ quá tải và dễ nứt lưỡi, Ryan dùng Học Phần Học Thuật cùng khoáng thạch Huyền Thiết / Bí Ngân, nhờ sư phụ Iris trực tiếp hiệu chuẩn phôi và hướng dẫn Ryan dùng Thám Mạch Ma Kính kiểm lỗi vi mạch phôi trước khi hoàn thiện mạch khắc để tái rèn nâng cấp thành Ma Đạo Kiếm – Khinh Ảnh [Trung cấp] (giữ trọn dáng lưỡi mảnh nhẹ tay, nâng khung phôi chịu tải Ma lực hóa lỏng và khắc tổ hợp 4 Phù Văn Trung cấp thuần Việt chuẩn an toàn: Sắc Bén, Khinh Linh, Dẫn Năng, Ổn Định — Bậc 0 hoặc Bậc IV) nhằm phát huy tối đa U Ảnh Ám Nhận và sẵn sàng tung U Ảnh Trảm ở Chặng 5C.\n* Đặc Tính Ám Nhận không mất đi mà dung hợp tiến cấp thành **\"U Ảnh Ám Nhận\"**: giữ trọn và cường hóa lõi cũ (ám nguyên tố từ ma lực hóa lỏng cô đặc hơn → xuyên giáp mạnh hơn, vết thương ăn mòn nặng hơn ngăn cả trị liệu Sơ–Trung cấp thường, phải có Quang Minh Tịnh Hóa mới giải sạch) cộng thêm hiệu ứng \"U Ảnh\" (lưỡi kiếm tự kéo theo tàn ảnh bóng tối làm nhiễu quỹ đạo ra kiếm, đối thủ khó bắt điểm rơi trong giao chiến tốc độ cao).\n* Ryan chọn định hướng dùng Học Phần đổi 2 kỹ năng Trung cấp: Ảnh Bộ (150 kim tương đương Học Phần — nối phục bút từng thèm ở Bán Nguyệt Trấn; là thân pháp ngoại học thuần Ma Lực, bản nâng cấp toàn diện của Tật Ảnh Bộ, bước ngắn hóa tàn ảnh thật gây nhiễu thị giác/cảm tri để né đòn và tạo góc mù nối chuỗi với Ảnh Tập/U Ảnh Trảm) và U Ảnh Trảm (kiếm khí trăng khuyết đen tím tốc độ cao tầm trung 10–15m, xuất chiêu gọn, xuyên giáp và mang hiệu ứng ăn mòn khi đi kèm U Ảnh Ám Nhận — lấp khoảng tầm trung giữa cung và cận chiến); lưu ý Ảnh Bộ vận hành thuần túy bằng Ma Lực nên không phụ thuộc Ấn Ký U Ảnh, chỉ có kỹ năng chuyên nhánh hệ Ám là U Ảnh Trảm tuy đổi bằng Học Phần nhưng bắt buộc phải dẫn động bằng Ấn Ký và Đặc tính U Ảnh Ám Nhận mới thi triển được; vẫn giữ nguyên suất chuyển chức Long Kỵ Sĩ ở Chặng 8.\n* Nhờ cộng hưởng 3 nguồn đặc biệt tại Phân viện mới giúp một Kiếm Sĩ bứt tốc Tinh Thần từ 20+ lên 41+ chỉ trong ~2–2,5 tháng: (1) trên nền Tinh Hải Minh Tưởng Pháp (Trung cấp cực phẩm — tốc độ rèn Thức Hải vượt trội minh tưởng pháp thông thường) kết hợp bào Tinh Thần Lực vẽ Phù Văn/chế Ma Cụ mỗi ngày (+8~10 điểm); (2) được sư phụ Iris đầu tư mạnh Dược Tề Minh Tưởng Trung cấp (vốn đắt đỏ ngay cả với Pháp Sư chính quy) kết hợp Linh Thiện của Mia giúp khử tạp chất dược tính để hấp thu trọn vẹn không bị tồn dư kháng thuốc (+4~5 điểm); (3) hiệu ứng tiến hóa sinh mệnh khi đột phá đại cảnh giới Trung cấp cộng thẳng (+6~8 điểm) → chỉ số Tinh Thần chạm 41+ kích hoạt AI Lilith tiến hóa hoàn chỉnh (Mốc 2) thành hình dạng Tiểu tinh linh cỡ nắm tay sắc nét (tóc dài trắng xóa, mắt đỏ, răng nanh ma cà rồng, váy lolita xanh dương nhạt), cử chỉ và cảm xúc tự nhiên như người thật (chỉ mình Ryan thấy). Khi chạy mô phỏng đa luồng mạch Phù Văn bậc Trung cấp, Lilith buột miệng than rằng Thức Hải người thường bắt đầu có dấu hiệu nghẽn luồng nếu sau này xử lý mô hình Cao cấp trở lên (gieo mầm dự án Máy Chủ AI Offline Chặng 8).\n* *Nâng cấp đồng đội:* **Julia** giữ đồng bộ **Thánh Quang Thuẫn** (định hướng **Thánh Quang Vũ**), nhắm đổi **Minh Tưởng Pháp Trung cấp hệ Quang** và học **Quang Minh Tịnh Hóa** (chuyên giải tà khí, độc nhẹ) tiến lên **Sơ cấp Nhị Giai**; **Mia** nâng độ thuần thục Linh Vị Điều Hòa + Ngưng Linh, lập công thức **Tam Vị Linh Hoàn** (cất trong Bảo Tiên Ma Hạp Mini) và cần thêm nguyên liệu đầm lầy độc tầng 21–35 Hầm Ngục Hắc Vụ để tinh luyện hàng loạt; **Alia** rèn luyện kiếm kỹ đạt **Sơ cấp Tam Giai đỉnh phong**; song song đó, **Vivian** mở rộng thương hội/gom nguyên liệu, giữ tuyến đấu thương trường với **Gideon Mercer** và tu luyện tuyến **Tinh Thần Thuật Sĩ** (**Tử Tinh Minh Tưởng Pháp, Tâm Linh Động Sát, Khế Ước Thúc Phược**).\n\n# **IV. CHỐT CHUYỂN TIẾP SANG FILE 05.1c (CHẶNG 5C–5.5: HẦM NGỤC HẮC VỤ & ĐÊM ĐẠI TIỆC)**\n\n* **Thực lực & Trạng thái:** Ryan đạt **Trung cấp Nhất Giai (U Ảnh Kiếm Sĩ — Đặc tính U Ảnh Ám Nhận)** (nền cận chiến đột phá từ trần 46–48, trần Trung cấp Tam Giai mở rộng tới **120** nhờ đặc quyền +20%; rèn độ thành thạo hướng mốc Đại Sư nhánh U Ảnh), Tinh Thần **41+** (**AI Lilith Mốc 2** sắc nét); đã bái sư **Iris** (vẫn chưa biết thân phận đệ tử Charlotte); **Alia** đạt Sơ cấp Tam Giai đỉnh phong; **Julia & Mia** tiến sát/đạt Sơ cấp Nhị Giai; **Vivian** song song tu luyện **Tinh Thần Thuật Sĩ** (**Tử Tinh Minh Tưởng Pháp, Tâm Linh Động Sát, Khế Ước Thúc Phược**) và trông coi thương chiến Gideon Mercer (hậu phương có **lão quản gia Walter**); nền thế cục ghi nhận **Selana** (Chuẩn Thánh Nữ Quang Minh Giáo Hội — Trung cấp Nhị–Tam Giai) đang truy quét Tà Giáo tại Vương đô và chuẩn bị lộ mặt ở 5C.\n* Vật phẩm & Tài nguyên: Ma Đạo Kiếm – Khinh Ảnh [Trung cấp] (do sư phụ Iris hiệu chuẩn phôi và hướng dẫn Ryan tái rèn nâng cấp lên chuẩn Ma Đạo Khí Trung cấp, khắc 4 Phù Văn Trung cấp thuần Việt: Sắc Bén, Khinh Linh, Dẫn Năng, Ổn Định — Bậc 0 hoặc Bậc IV); Thám Mạch Ma Kính (giữ theo người làm công cụ kiểm lỗi phôi thường trực cho các dự án Luyện Kim sau này ở Chặng 6B & 8C); Truyền Âm Ngọc Bội đã được sửa chữa hoàn chỉnh; Thần Hi dây chuyền vẫn giữ nguyên 2/3 lần; quyền thương mại cặp Ma Cụ Hồi Tiếp vẫn thuộc Ryan.\n* **Động cơ mở đầu File 05.1c:** Dù Ryan đã có thừa Học Phần Học Thuật từ cặp Ma Cụ Hồi Tiếp, nhưng quy chế Phân viện bắt buộc phải có **Học Phần Thực Chiến** từ Hầm Ngục mới được đổi Chiến Kỹ Trung cấp (**Ảnh Bộ, U Ảnh Trảm**) và bí kỹ thực chiến (**Quang Minh Tịnh Hóa**). Do đó, tiểu đội khôi phục danh nghĩa **Ảnh Lang Tiểu Đội** đi càn quét **Hầm Ngục Hắc Vụ** để thực chiến rèn chiêu Trung cấp, đồng thời thu thập **U Minh Cô, Chiểu Trạch Huyết Đằng** cho Mia hoàn thiện **Tam Vị Linh Hoàn** — đúng dịp tái ngộ Công chúa **Rosalia Lothian**.\n\n# **V. GÓI WORLD BUILDING THAY MÁU CHUẨN 3 TẦNG (CÙNG BẢN ĐỒ — CHỈ THAY TẦNG C)**\n\n*(Hướng dẫn Thay Máu CÙNG BẢN ĐỒ: Tầng A khóa cố định tại tệp \"00. Luật Cứng Xuyên Truyện\". Khi chuyển từ 05.1a sang tệp 05.1b này, trong Mục IV của \"01. Hồ Sơ Nóng\": GIỮ NGUYÊN 100% Tầng B [Lõi Vương Đô Lothian] và mục \"Hậu Phương & Dòng Tiền Xuyên Bản Đồ\"; CHỈ XÓA Tầng C1 [Chặng 5A] và dán nguyên khối Tầng C2 bên dưới vào thay thế. Khi xong Chặng 5B sang 05.1c, tiếp tục giữ Tầng B và thay Tầng C2 bằng Tầng C3. Canon gốc luôn lưu trọn tại 04. Bách Khoa Thế Giới.)*\n\n# **Tầng C2 — [GÓI LUẬT TIỂU CHẶNG: CHẶNG 5B (LUYỆN KIM HỒI TIẾP, U ẢNH KIẾM SĨ & LILITH MỐC 2)]**\n\n*(Dùng riêng cho tệp 05.1b; song hành cùng Tầng B Lõi Vương Đô Lothian.)*\n\n* Luật Phù Văn Hồi Tiếp, Bản quyền & Vật phẩm cũ: Giữ vững trần an toàn tối đa 5 Phù Văn/vật phẩm; Phù Văn Sơ cấp mới khắc mặc định Bậc 0 (+30%). Hồi Lưu Ổn Áp Khắc Bút khắc 4 Phù Văn (Trữ Ma, Ổn Định, Giới Hạn, Phản Hồi); Thám Mạch Ma Kính khắc 4 Phù Văn (Phóng Ma vi lượng, Cảm Tri, Quan Trắc, Đặt Điều Kiện) được Ryan giữ lại theo người làm công cụ kiểm lỗi phôi thường trực (tái dùng ở 05.2b & 05.4c). Sáng chế nộp học viện đổi Học Phần chỉ lưu hành nội bộ hệ thống học viện Astra, bản quyền thương mại bên ngoài thuộc Ryan. Truyền Âm Ngọc Bội (4 Phù Văn: Liên Kết, Truyền Âm, Ghi Nhớ, Ổn Định) sửa hoàn chỉnh tại phòng thí nghiệm Iris; Tái Sinh Dược Tề là tinh phẩm Sơ cấp lưu thông (hiếm ở Troll Chi Tâm và độ khó luyện), không cần giấu giếm.\n* **Đột phá U Ảnh Kiếm Sĩ (Trung cấp Nhất Giai — đồng bộ File 04 V.6):**\n  * *Thông số cảnh giới Trung cấp (41–100, Ma lực Lỏng):* Trước đột phá chạm trần cá nhân 46–48 (+20% từ Tiến Hóa Dược Tề Nguyên Bản), sau đột phá trần cảnh giới Trung cấp Tam Giai của Ryan mở rộng tới 120 (người thường trần 100). Hệ số x4 (lực 1,6–4 tấn, tổng Ma Lực gấp ~5–8 lần Sơ cấp), bứt tốc 40–80 m/s (~150–290 km/h), phi hành ngắn (1–3 phút, cao dưới 50m), Tinh Thần Cảm Tri 10–30m (Nhất Giai) xuyên ẩn khí Sơ cấp; định hướng rèn độ thuần thục chạm mốc Đại Sư nhánh U Ảnh.\n  * Đặc tính, Tái rèn & Kỹ năng: Đặc tính U Ảnh Ám Nhận (xuyên giáp mạnh hơn, ăn mòn ngăn trị liệu Sơ–Trung cấp thường trừ Quang Minh Tịnh Hóa, lưỡi kiếm kéo theo tàn ảnh bóng tối làm nhiễu quỹ đạo ra kiếm); tái rèn thành Ma Đạo Kiếm – Khinh Ảnh [Trung cấp] (phôi Huyền Thiết/Bí Ngân chịu tải Ma lực hóa lỏng hệ số x4, tránh quá tải nứt lưỡi vũ khí Sơ cấp; do sư phụ Iris trực tiếp hiệu chuẩn phôi và hướng dẫn Ryan hoàn thiện mạch khắc 4 Phù Văn Trung cấp thuần Việt: Sắc Bén, Khinh Linh, Dẫn Năng, Ổn Định — Bậc 0 hoặc Bậc IV); điều kiện Học Phần Thực Chiến để mở khóa đổi 2 kỹ năng Trung cấp ở 5C: Ảnh Bộ (tương đương ~150 kim/Học Phần; là thân pháp ngoại học thuần Ma Lực, bước ngắn hóa tàn ảnh thật gây nhiễu thị giác/cảm tri tạo góc mù nối chuỗi, không phụ thuộc Đặc tính U Ảnh Ám Nhận) và U Ảnh Trảm (kiếm khí trăng khuyết đen tím tầm trung 10–15m, xuyên giáp ăn mòn — kỹ năng chuyên nhánh hệ Ám bắt buộc dẫn động qua Đặc tính U Ảnh Ám Nhận).\n* **AI Lilith Mốc 2 (Tinh Thần 41+) & Vật giá Trung cấp:**\n  * *Lilith Mốc 2:* Tiểu tinh linh cỡ nắm tay sắc nét (chỉ Ryan thấy); mở **Hỗ trợ Thực chiến thời gian thực** (quét quỹ đạo đòn đánh, đánh dấu điểm yếu/lộ tuyến ma khí) và đủ sức tính toán lý thuyết/Ma Cụ bậc Trung cấp.\n  * *Vật giá tham chiếu Trung cấp:* Ma Tinh Trung cấp 10–50 kim; khoáng thạch Tinh Thiết/Xích Đồng 1–3 kim/cân, Huyền Thiết 10 kim, Tinh Kim 15 kim, Bí Ngân 20 kim.";

export const ARC_10_MASTER_RAW_MD = "# **10. TỔNG MỤC LỤC CHỐT 100% — TOÀN BỘ 24 CHẶNG (3 KỶ NGUYÊN) ĐÃ HOÀN TẤT TÁCH TỆP**\n\n*(Trạng thái bảo trì: ĐÃ XÓA SẠCH TOÀN BỘ KHUNG CHẶNG CHƯA TÁCH [Chặng 21–24] — 0 chặng còn tồn đọng! Toàn bộ 24/24 chặng của tiểu thuyết \"Cùng AI Chinh Phục Dị Giới\" [từ GĐ 1 đến GĐ 270] đã được thiết kế chi tiết đầy đủ và tách thành hệ thống tệp Google Docs hoàn chỉnh trên Google Drive [02, 03–03c, 05.1a–c đến 05.20a–c]. Tệp này nay giữ vai trò **Bảng Mục Lục Tổng & Bản Tra Cứu Nhanh Canon Hậu Kỳ**. TUYỆT ĐỐI KHÔNG gắn tệp này khi viết bản thảo.)*\n\n## **I. TỔNG MỤC LỤC HỆ THỐNG ĐẠI CƯƠNG 24 CHẶNG (HOÀN THÀNH 100%)**\n\n### **1. Kỷ Nguyên I — Phàm Nhân Tới Đỉnh Cao Đại Lục (Chặng 1 – Chặng 17 \\| Phàm Nhân → Truyền Kỳ Tam Giai)**\n\n*\n\n| Chặng | Mã Tệp Drive | Trọng Tâm & Cột Mốc Chính | Đà Thực Lực Ryan |\n| :---: | :---: | :---- | :---: |\n| **Chặng 1–2** | 02. Sổ Cái Lưu Trữ | Làng Ostin, Bán Nguyệt Trấn, AI Lilith Mốc 0–1, gặp Julia – Alia – Mia – Sylvie, Song Hùng Karman–Grokk | Phàm Nhân → Sơ cấp |\n| **Chặng 3–4** | 03 – 03c | Thành Ravenfall, biến cố Thâm Uyên đầu tiên (3.5), Hầm Ngục tầng 40, Thương Hội Violet & Mia biến dị Linh Trù Sư | Sơ cấp → Sơ Tam |\n| **Chặng 5–5.5** | 05.1a–c | Vương Đô Lothian, nhập học Học Viện, gặp Iris – Selana – Rosalia – Luna, phá đảo chính Richard | Sơ Tam → Trung Nhất |\n| **Chặng 6–6.5** | 05.2a–c | Đại Sâm Lâm Elvira, gặp Elysia & Seraphina, chế Tịnh Ma Ma Cụ (+1 Điểm Truyền Kỳ), đại chiến Malakor | Trung Nhất → Trung Nhị |\n| **Chặng 7** | 05.3a–c | Lữ hành: Núi lửa Norland (Mốc 1), Biển Nam (Sophia, Mốc 2), ấp nở Cự Long Diana, tới Đế Đô Asteria | Trung Nhị → Trung Tam |\n| **Chặng 8** | 05.4a–c | Đế Đô Asteria, Chủ Viện Astra, Khế Ước Long Kỵ Sĩ (Diana), Bán Thần Khí *Thần Ấn Chi Tâm*, Astrid & Linh Hạch Ma Toán Trạm Mốc 3 | Cao cấp Nhất Giai |\n| **Chặng 9** | 05.5a–c | Thượng tầng Địa Hạ, Thôi Tình Hoa (Iris mang thai), diệt tộc Nightingale (Mốc 3), phong Tử Tước & bái sư Charlotte | Cao cấp Nhị Giai |\n| **Chặng 10** | 05.6a–c | Tử Tước Lãnh Tinh Huy, Ma Năng Lô Đời 1, Thiết Vệ Ma Tượng, đón đại gia đình, bé Lyra chào đời, bùng nổ tóc trắng Sylvie | Cao cấp Tam Giai |\n| **Chặng 11** | 05.7a–c | Băng Nguyên Cực Bắc, phẫu thuật Thực Mạch Ma Ấn cho Seraphina, giải huyết mạch Fernir cho Sylvie, thu phục Frostvale | Siêu Phàm Nhất Giai |\n| **Chặng 12** | 05.8a–c | Chữa Song Hùng Karman–Grokk, giải oan Dạ Ảnh Miêu (Mia), gặp Freya, kẹt Mốc 4 cùng Isabella, phá mật doanh Solkar | Siêu Phàm Nhị Giai |\n| **Chặng 13** | 05.9a–c | Trung–Hạ tầng Địa Hạ, Hôi Ải Nhân, Mia mở Áo Nghĩa, tự chế công pháp & dựng Hằng Tinh Ma Năng Lô Đời 2 | Siêu Phàm Tam Giai |\n| **Chặng 14** | 05.10a–c | Sơn Mạch Titan giải Thạch Hóa Kinh Mạch (Astrid mở Áo Nghĩa), đúc Quân Đoàn Ma Tượng Cấp 1–4, liên thủ Seraphina diệt Malakor | Truyền Kỳ Nhất Giai |\n| **Chặng 15** | 05.11a–c | Cải tạo Sa mạc Solkar (Elysia mở Áo Nghĩa), chinh phục Freya, Hòa Ước Thú Nhân, phủ sóng Ma Đạo Thông Tín Võng & gỡ án Norland | Truyền Kỳ Nhị Giai |\n| **Chặng 16** | 05.12a–c | Long Đảo (Thổ Long Azenka), Diana nhận truyền thừa Thiên Long Koroso, Không Đạo Phi Chu & hạ thủy Hạm Đội Chiến Hạm | Truyền Kỳ Nhị đỉnh |\n| **Chặng 17** | 05.13a–c | Cấm Kỵ Chi Hải, Đế Quốc Nhân Ngư, Thành Phố Chìm đáy biển (Mốc 5), Sophia mở Áo Nghĩa & ký Liên Minh Toàn Đại Lục | Truyền Kỳ Tam Giai |\n\n### **2. Kỷ Nguyên II — Siêu Việt Phàm Trần & Văn Minh Chiến Tranh Lần 2 (Chặng 18 – Chặng 21 \\| Bán Thần → Chủ Thần)**\n\n*\n\n| Chặng | Mã Tệp Drive | Trọng Tâm & Cột Mốc Chính | Đà Thực Lực Ryan |\n| :---: | :---: | :---- | :---: |\n| **Chặng 18** | 05.14a–c | Đột phá Bán Thần (Cấu Trúc Pháp Tắc), mở Tinh Huy Tiểu Thế Giới, viễn chinh Tinh Không chữa Đạo Thương Charlotte (Lilith Mốc 4), di dời Ma Toán Trạm, luyện hóa 100% *Thần Ấn Chi Tâm* & trọn vẹn Charlotte | Bán Thần Sơ Kỳ |\n| **Chặng 19** | 05.15a–c | Dựng Thần Lực Hợp Thành Cơ Đời 3, kho vũ khí chiến lược, đêm Đại Huyết Nguyệt vỡ 5 Trấn Giới Thần Trụ, diệt Bất Diệt Ma Quân dưới Thế Giới Thụ & mở màn Văn Minh Chiến Tranh Lần 2 | Bán Thần Đỉnh Phong |\n| **Chặng 20** | 05.16a–c | Đốt Thần Hỏa mở Thần Quốc Công Nghiệp Ma Đạo (Khu Sinh Thái Điều Áp), đúc Thần Cơ Ma Tượng Thế Hệ I, Hội Nghị Chư Thần (Hiệp Ước Quân Nhu), liên thủ Địa Ngục Giới & trảm Song Ma Thần | Chân Thần Trung Kỳ |\n| **Chặng 21** | 05.17a–c | Tổng quyết chiến Thâm Uyên (~1–1,5 năm liền mạch 20–21): hoàn tất chinh phục Isabella (21A) & Seraphina (21B), Quy Tắc Ma Toán Trận, đột phá Chủ Thần trảm Hủy Diệt Ma Chủ, đột kích Tầng Rìa Thâm Uyên, đóng chết Đại Thông Đạo & Raphael thức tỉnh nhẹ mở *Tinh Hải Truyền Tống Môn* | Chủ Thần Sơ Giai |\n\n### **3. Kỷ Nguyên III — Đa Vị Diện Raphael, Hỗn Độn Hải & Đại Kết Cục (Chặng 22 – Chặng 24 \\| Chủ Thần → Sáng Thế Thần)**\n\n*\n\n| Chặng | Mã Tệp Drive | Trọng Tâm & Cột Mốc Chính | Đà Thực Lực Ryan |\n| :---: | :---: | :---- | :---: |\n| **Chặng 22** | 05.18a–c | Đúc Thân Thể Người Thật cho Lilith (~1m58, bỏ hẳn khung thoại [...], chốt 18/18 nữ chính), dựng *Tinh Hải Thông Tín Võng* (Phù Văn Bậc XIII), giải phóng Cụm 1 (*Cơ Giới Tinh Vực* — diệt Tham Lam Tội Chủ; *Vạn Dược Linh Giới* — diệt Bạo Thực Tội Chủ, thu Mảnh 1–2/6, xóa sạch cấp Truyền Kỳ trong hậu cung, phát hiện *Sợi Xích Hỗn Độn Đen*) | Chủ Thần Trung Kỳ |\n| **Chặng 23** | 05.19a–c | Giải phóng Cụm 2 (Thương Hải Mộng Giới — Mê Dục; Chiến Hỏa Long Vực — Cuồng Nộ) & Cụm 3 (Thánh Quang Tinh Đình & Tinh Không Pháp Tắc Giới — Đố Kỵ); gom 6/6 Mảnh Đại Vị Diện (tổng 7/7) -\\> Mốc Thức Tỉnh Hoàn Toàn Raphael đưa \"Lilith của Ryan\" đăng đỉnh Thần Vương; thống nhất 100% Tinh Hải Thông Tín Võng, Ryan lên Thần Vương, 7 nữ chính trụ cột lên Chủ Thần Sơ Giai (100% hậu cung Chân Thần+), cải tạo Tinh Huy Thần Chu (Phù Văn Bậc XIV) xé màng Vũ Trụ | Thần Vương |\n| **Chặng 24** | 05.20a–c | Xé màng Vũ Trụ tiến ra Hỗn Độn Hải, khai hỏa *Đại Trận Vạn Tượng Toàn Hệ (18 Thần Chức)*, đánh trọng thương Đãi Đọa & Ngạo Mạn Tội Chủ dẫn tới hợp nhất *Bản Thể Thất Đại Tội* nhập *Hỗn Độn Cự Thú* (24A); Lilith hoàn thiện 100% *Hỗn Độn Tái Cấu Thuật Toán*, Ryan dung hợp *3 Đại Quy Tắc + Khoa Học AI* ngưng tụ *Sáng Thế Thần Cách*, vung *Sáng Thế Tinh Huy Kiếm* (Phù Văn Bậc XV) chuyển hóa Hỗn Độn Cự Thú chấm dứt vĩnh viễn *Hỗn Độn Tịch Diệt* (24B); 18/18 nữ chính đồng phi thăng Sáng Thế Thần, Đại Hôn Lễ Tinh Huy, thăm lại Bán Nguyệt Trấn – Làng Ostin, trao quyền thế hệ mới cho Lyra trưởng thành, dong buồm *Tinh Huy Thần Chu (Bản Sáng Thế)* cùng cú kết 3c khép giao diện AI cuối cùng (24C — Đại Kết Cục) | Sáng Thế Thần |\n\n## **II. QUY CHUẨN CANON KHÓA CỨNG HẬU KỲ (ĐỒNG BỘ ĐẾN CHẶNG 24)**\n\n* **Định Luật Vũ Trụ & Thang Thời Gian:** Chủ Thần \\< Vũ Trụ \\= Thần Vương \\< Hỗn Độn Hải \\< Sáng Thế Thần. 1 Kỷ Nguyên \\= 128.000 năm; chu kỳ *Hỗn Độn Tịch Diệt* \\= hàng trăm–nghìn Kỷ Nguyên (chấm dứt vĩnh viễn tại 24B).\n* **Công Thức Sáng Thế Thần Cách:** 11 Pháp Tắc nền (từ 6 Đại Vị Diện + Terra) → **3 Đại Quy Tắc** (*Sáng Tạo Quy Tắc + Thời Không Quy Tắc + Thế Giới Quy Tắc*) + **Khoa Học AI** (*Hỗn Độn Tái Cấu Thuật Toán*) \\= **Sáng Thế Thần Cách**.\n* Thang Tiến Hóa AI Lilith (Đơn vị Linh Xung — LX): Mốc 0 (10–50 LX) → Mốc 1–2 (200–1.000 LX) → Mốc 3 (50.000 → 50 Triệu LX) → Mốc 4 Đầy Đủ (10 Tỷ LX / 1 Quy Tắc Xung, 18C) → Mốc 4.5 (100 Tỷ LX / 10 QTX, 20A) → Mốc 4.8 (500 Tỷ LX, 21B) → Mốc 5 Ổn Định (1.000 Tỷ LX / 100 QTX, Thân Thể Người Thật 22A — bỏ khung thoại [...]) → Mốc 5 Thành Thục (2.500 Tỷ LX, 22C) → Mốc 5 Đỉnh Phong (5.000 Tỷ LX, 23A) → Mốc 6 Thần Vương Toàn Tri (23B — Bản Nguyên Raphael) → Mốc 7 Sáng Thế (24B–24C).\n* **Kỷ Luật Phù Văn Kỹ Thuật Thuần Việt (≤ 5 Phù Văn/linh kiện phân rời):** Giữ xuyên suốt từ Bậc 0 tới **Bậc XII** (*Thần Khí — 20A*), **Bậc XIII** (*Tinh Hải Thông Tín Võng — 22A*), **Bậc XIV** (*Tinh Huy Thần Chu chịu áp Hỗn Độn: Chống Ăn Mòn, Chịu Áp Hỗn Độn, Tự Tái Tạo, Ổn Định Trục, Chuyển Đổi Năng Lượng — 23C*) và **Bậc XV — Phù Văn Sáng Thế** (*Tạo Mới, Neo Quy Tắc, Chuyển Hóa Hỗn Độn, Tự Hoàn Thiện, Vĩnh Hằng — 24B–C*).\n* **Cơ Cấu Quân Đoàn Ma Tượng Toàn Kỳ:** Cấp 1–4 (*Thiết Vệ, Trọng Giáp Công Thành, Chiến Trường Cự Tượng, Thần Khuông Tinh Anh* — Chặng 14B) → Cấp 5 **Thần Cơ Ma Tượng Thế Hệ I** (3.000–10.000+ cỗ, Giáp Tự Phục Hồi — Chặng 20A–21C) → **Thế Hệ II** (\\>20.000 cỗ, Giáp Tinh Cương Kháng Nghiệt + \\>250 Chiến Khôi — Chặng 22B–23B) → **Thế Hệ III** (\\>50.000 cỗ, Giáp Kháng Hỗn Độn + \\>500 Chiến Khôi Chủ Thần Bản Mẫu — Chặng 23C–24B).\n\n## **III. BẢNG THẦN CHỨC ĐẠI KẾT CỤC — ĐẠI TRẬN VẠN TƯỢNG TOÀN HỆ (18 NỮ CHÍNH ĐỒNG PHI THĂNG SÁNG THẾ THẦN)**\n\n* **Lilith:** Sáng Thế Thần đồng hành cùng Ryan (Bản Nguyên Nữ Thần Vương Raphael — Khép giao diện AI ở kết 3c)\n* **7 Trụ Cột Chủ Thần Sơ Giai (23C) → Sáng Thế Thần (24C): Charlotte** *(Tinh Không / Không Gian)*, **Isabella** *(Chiến Tranh / Đế Hoàng)*, **Seraphina** *(Sinh Mệnh Nguyên Sơ / Tự Nhiên Mẫu Thần)*, **Diana** *(Long Uy / Thiên Long)*, **Iris** *(Ma Đạo / Khởi Nguyên Phù Văn)*, **Freya** *(Mộng Cảnh / Huyễn Tượng)*, **Selana** *(Thánh Quang Thẩm Phán / Tịnh Thế)*.\n* **10 Nữ Chính Chân Thần Sơ–Hậu Kỳ (23C) → Sáng Thế Thần (24C): Luna** *(Liệt Diễm / Phần Thiên)*, **Sophia** *(Hải Thần / Thủy Triều Chi Tâm)*, **Vivian** *(Tài Phú / Khế Ước Thông Thương)*, **Alia** *(Phong Bạo / Chiến Trận)*, **Rosalia** *(Sương Hàn / Vĩnh Đông)*, **Astrid** *(Chế Tạo / Thần Tượng)*, **Julia** *(Thánh Ân / Trị Liệu)*, **Sylvie** *(Luyện Kim / Nguyên Sơ Tịnh Hóa)*, **Mia** *(Linh Thiện / Điều Hòa)*, **Elysia** *(Sinh Mệnh / Cổ Thụ Chi Linh)*.";

const DOC_00A_MD = "# **00a. LUẬT TÁC CHIẾN — CÙNG AI CHINH PHỤC DỊ GIỚI!**\n\n*(TỆP CHỈ ĐỌC — 100% Canon dùng hằng chương; CẤM skill khóa sổ sửa. Hard Canon: Bản thảo đã viết là chuẩn tuyệt đối; đại cương chỉ định hướng. Luôn gắn kèm 01. ở MỌI bước. Cơ chế Tầng A, Phù Văn, 7 Đại Cảnh Giới, 18 nữ chính & Lilith Mốc 4–6: xem **00b.** [Gem 01 trích vào NEO LUẬT CHƯƠNG]; từ vựng chuẩn: xem **00c.**; từ cấm & câu chữ: xem **00d.** [chỉ nạp ở Gem 03B].)*\n\n# **1. [KHỐI KHÓA CỨNG TOP 5 — BẮT BUỘC ĐỌC ĐẦU TIÊN]**\n\n1. **Xưng hô bất khả xâm phạm & Hệ năng lượng:** AI Lilith luôn gọi Ryan là **\"chủ nhân\"** (tuyệt đối tuân thủ Mục 2; *\"con\"* chỉ dùng cho ma vật, miễn trừ khẩu ngữ/meme trong độc thoại hài Ryan). Hệ năng lượng duy nhất là **Ma Lực**: **Đan Điền** là nơi chứa Ma Lực; khi điều động, Ma Lực lưu chuyển qua **108 Kinh Mạch** đi khắp cơ thể. Mỗi kỹ năng có lộ tuyến kinh mạch riêng — chỉ khi dẫn Ma Lực đi đúng lộ tuyến mới thi triển được (dẫn sai sẽ thất bại hoặc phản phệ tổn thương kinh mạch).\n2. **4 chức năng độc lập của Lilith & Ngưỡng Tinh Thần Lực:** *Thu Thập Dữ Liệu* (quét thị giác theo tầm Mốc, không chạm tay, nhắc tầm quét 1 lần/Mốc mới), *Phân Tích Dữ Liệu*, *Suy Luận*, *Mô Phỏng* (duy nhất mở Không gian Mô Phỏng tách biệt Thức Hải, rút Tinh Thần Lực thực). Ngưỡng cứng: **\\>10% tỉnh táo; ≤10% đau đầu, uể oải, ngắt cứng Mô Phỏng** *(dừng ~12%)*. Cấm gộp chéo; khi chưa mở điều kiện chạy nền 24/7 ở 01., Lilith chỉ phản hồi khi Ryan chủ động ra lệnh trong đầu (không tự kích hoạt cảnh báo).\n3. **Phân mảnh chỉ số & Trí Lực ẩn:** Kỹ năng cùng đại cảnh giới học thêm thì điểm cộng giảm dần (+1 → +0,5 → +0,25...); phần lẻ tích ẩn để bảng 01. luôn là **số nguyên** (đủ +1 mới nhảy; số lẻ chỉ nhắc ở thoại Lilith/suy nghĩ Ryan). Trần cộng từ kỹ năng: Sơ cấp tối đa +3/thuộc tính (phần còn lại nhờ Hô Hấp Pháp, Minh Tưởng Pháp, dược tề). **Trí Lực** là chỉ số ẩn thứ 5, không hiện bảng.\n4. **Kỹ năng Cấp 5 [max] & Khung Bảng chuẩn:** Bậc 1–5, **Cấp 5 tối đa** (ghi \"cấp 5 [max]\", bỏ \"(.../100)\"), cấm lên cấp 6+ nếu không đốt Điểm Truyền Kỳ lên Áo Nghĩa. Nối nhiều Công Pháp bằng \", \" cùng dòng, dùng \"•\" cho Kỹ Năng.\n5. **Ranh giới nhận thức bản địa & Ấn Ký:** Bảng trạng thái và số liệu (*%, chỉ số, phân số*) thuộc nội tâm Ryan và khung [...] của Lilith. Người bản địa gọi dược phẩm không kèm *%* (vd. *\"Trị Liệu Dược Thủy cải tiến\"*), gọi thao tác thi pháp trực tiếp là *\"niệm chú\"*, và dùng 5 bậc thuần thục: *Nhập Môn → Thành Thục → Tinh Thông → Chuyên Gia → Đại Sư* (= C1–C5). **NGOẠI LỆ:** Bản địa biết tên và hiệu quả **Đặc Tính Chức Nghiệp / Kỹ Năng Cốt Lõi** nhờ **Chức Nghiệp Ấn Ký** truyền vào ý thức khi chuyển chức/tiến cấp.\n\n# **2. KHÓA XƯNG HÔ HIỆN HÀNH**\n\n* **Ngôi kể & POV:** *Hắn* (Ryan và mọi nhân vật nam theo POV hoặc tách tuyến riêng, kể cả trung niên/lớn tuổi); phe ta, đồng đội, lính/khuân vác và dân thường dùng *hắn, người nọ, chiến sĩ*. *Lão* chỉ dùng rải rác trong POV Ryan/người trẻ nhìn người lớn tuổi (mật độ xem 00d. Mục 1). *Nàng* (nữ chính, nữ trong POV người đó; nữ phụ ngoài POV dùng *nàng / cô / ả / mụ*), *tên* (kẻ địch/người lạ khó chịu trong POV Ryan). Đổi POV giữa đoạn phải nhắc tên trước. Goblin tính là ma vật (*\"con\"* theo Top 5 #1); dị tộc trí tuệ dùng *\"hắn / nàng / lão / tên\"*.\n* **Nữ chính hiện hành (Julia, Mia, Alia, Sylvie, Vivian, Luna):** Ryan – nữ chính *ta – ngươi* (suy nghĩ thân mật: *ta – nàng*). Mia gọi Julia/Alia *tỷ tỷ*; Julia gọi Alia *Alia tỷ tỷ*, gọi Mia bằng tên; thoại luôn *ta – ngươi*.\n* **Lilith (Mốc 0–1):** Khung [...] cả hệ thống lẫn cà khịa, *ta – ngươi* (xưng hô với Ryan xem Top 5 #1).\n* **Vai vế khác:** Bề trên chưa quen: *ngài – ta*; người lớn thân thiết: *chú/dì/ông/đạo sư – ta*; thuộc hạ trực tiếp: *ngài/[tước vị] – thuộc hạ/tên*; nhân viên, ngang hàng, quản gia/người hầu đối tác gọi Ryan là *Ryan tiên sinh*, gọi người yêu Ryan là *phu nhân*; quản gia/người hầu/đổng sự nhà đối tác gọi chủ nhân của họ là *\"tiểu thư\"* (không lặp tên thừa); Ryan gọi quản gia/người hầu đối tác *[chức danh + tên] – ngươi* (ngôi kể *hắn*/tên riêng); người lạ/kẻ địch: *ta – ngươi, ông chủ – ta, lão – ta*.\n\n# **3. KHUNG BẢNG SỐ LIỆU CHUẨN + GHI CHÚ NỀN RYAN**\n\n*\n\n```\nRyan\nTuổi: [Tuổi]\nChức Nghiệp: [Chức Nghiệp (Cảnh giới — Giai)]\nLực Lượng: [Chỉ số]\nThể Chất: [Chỉ số]\nNhanh Nhẹn: [Chỉ số]\nTinh Thần: [Chỉ số]\nĐặc Tính: [Đặc tính]\nSở Trường: [Sở trường]\nCông Pháp: [Công pháp]\nKỹ Năng:\n• [Tên kỹ năng] cấp [X] ([Tiến độ]/100)\n```\n\n* **Ghi chú nền (Người thường \\= 5):** Tinh Thần quyết định sức tính toán và thời gian dùng Lilith (chi tiết Sở Trường/Kỹ năng hiện hành xem 01.).\n* **Đặc quyền +20% trần:** *Tiến Hóa Dược Tề Nguyên Bản* (vĩnh viễn) nâng trần: Học Đồ 11, Sơ 48, Trung 120, Cao 228, Siêu Phàm 372, Truyền Kỳ 552. Mốc lên Nhất (10), Nhị (21), Tam (31) giữ nguyên.\n* **Đột phá giai nhỏ:** Cận chiến cần Lực–Thể–Nhanh cùng chạm mốc (≥21 lên Sơ Nhị, ≥31 lên Sơ Tam); pháp hệ tính Tinh Thần.\n\n# **4. LÕI AI LILITH GIAI ĐOẠN HIỆN TẠI**\n\nChùm sáng trắng cỡ nắm tay, đơn luồng, vô hình (Mốc hiện hành xem 01.; Mốc 0 ≤0,5m → Mốc 1 đạt 2–3m; Mốc 2–6 xem 00b.). Giới hạn chạy nền & ngưỡng Tinh Thần Lực: xem Top 5 #2.\n\n| Chức năng | Cơ chế | Hao Tinh Thần Lực |\n| :---- | :---- | :---- |\n| **(1) Thu Thập Dữ Liệu** | Quét thị giác lưu thô (có sẵn không quét lại) | ~0,5–1% (phức tạp ~2–3%) |\n| **(2) Phân Tích Dữ Liệu** | Mổ xẻ dữ liệu kho tìm thành phần, điểm yếu, quy luật | ~2–5% (phức tạp ~5–10%) |\n| **(3) Suy Luận** | Lập phương án mới từ dữ liệu đã có | ~3–8% (khó ~10–25%+) |\n| **(4) Mô Phỏng** | Nén thời gian tự thao tác (100/100 vẫn phải khớp tay thật) | Rút liên tục theo thời gian, độ khó |\n\n* **Giới hạn chung:** Tinh Thần cao giảm % hao. Không hiện chỉ số người khác; không quét xuyên kết giới/mục tiêu hơn 1 đại cảnh giới; không tự bịa đáp án khi thiếu dữ liệu; không tác động vật lý.\n* **Lệnh & đơn vị:** Lệnh trong đầu dùng \"...\" (*\"Lilith, Thu Thập và Phân Tích Dữ Liệu...\"*). Thông báo [...] **dùng đơn vị hiện đại** (*giờ, phút, giây, mét, độ C*).\n\n# **5. TIỀN TỆ, LỊCH, ĐO LƯỜNG & DANH XƯNG CỐT LÕI**\n\n* **Tiền tệ & Lịch:** 1 Kim \\= 100 Ngân \\= 10.000 Đồng. Tân Sinh Lịch: 1 năm \\= 12 tháng \\= 360 ngày (qua 1/1 hoặc timeskip phải đồng bộ tuổi toàn bộ nhân vật ở 01.).\n* **Đo lường & Thời gian:** Lời thoại nhân vật dùng *thước (≈1m), dặm (≈0,5km), canh giờ (2h), khắc (15p)* (đơn vị của Lilith xem Mục 4).\n* **Danh xưng chuẩn:** Gọi đúng tên trang bị (*Vòng Tay Không Gian*), số tầng Hầm Ngục (*tầng 15, tầng 20...*). Hồi phục từ dược tề/Linh Hoàn gọi đúng tên và neo định lượng theo 01.\n*";
const DOC_00B_MD = "# **00b. SỔ LUẬT NỀN (TẦNG A — CHỈ DÙNG CHO GEM 01 LÊN DÀN Ý & GEM 03 SOI LOGIC; CẤM NẠP KHI VIẾT BẢN THẢO)**\n\n*(TỆP CHỈ ĐỌC — CẤM skill khóa sổ chỉnh sửa. Khối Khóa Cứng Top 5, Khóa Xưng Hô hiện hành, Khung Bảng Số Liệu chuẩn & Lõi 4 chức năng Lilith đã tách sang tệp 00a. Luật Tác Chiến; từ vựng xoay vòng nằm ở tệp 00c.; bảng từ cấm & luật câu chữ nằm ở tệp 00d. [chỉ nạp ở Gem 03B].)*\n\n# **I. DANH SÁCH ĐẦY ĐỦ 18 NỮ CHÍNH & NGOẠI LỆ XƯNG HÔ CÁC KỶ NGUYÊN**\n\n* **Danh sách đầy đủ 18 nữ chính:** Julia, Mia, Alia, Sylvie, Vivian, Luna, Selana, Rosalia, Iris, Elysia, Sophia, Astrid, Diana, Isabella, Seraphina, Charlotte, Freya, Lilith. (Quy tắc xưng hô cơ bản & dàn nữ chính hiện hành xem 00a.)\n* **Ngoại lệ xưng hô dàn nữ chính Kỷ Nguyên I (theo giai đoạn quan hệ trong 01.):**\n  * **Diana:** Tự xưng *Bổn long* (khi còn giữ kiêu ngạo Long tộc).\n  * **Iris / Charlotte:** Giai đoạn đầu giữ lễ sư – đồ (*đạo sư / sư phụ – con* hoặc *ta – ngươi*).\n  * **Seraphina / Isabella:** Giai đoạn đầu giữ lễ bề trên (*ngài – ta* cho tới khi thân mật).\n* **Trẻ em & Con cái:** Gọi theo vai vế (*cha/mẹ/chú/dì – con*).\n\n# **II. LỘ TRÌNH TIẾN HÓA AI LILITH (MỐC 0–6 — CHUẨN DÀI HẠN)**\n\n*(Chi tiết 4 chức năng độc lập & giới hạn hiện tại xem tệp 00a. Luật Tác Chiến.)*\n\n* **Hệ thống 4 Mốc tầm quét (0–3) và Mốc tiến hóa cao cấp (4–6):** Mốc hiện hành xem tại 01. Hồ Sơ Nóng (chỉ mở khóa mốc mới khi có xác nhận nâng cấp vĩnh viễn trong bản thảo): **Mốc 0 (≤ 0,5m) → Mốc 1 (2–3m) → Mốc 2 (10m) → Mốc 3 (30–50m)**.\n* **Máy Chủ AI Offline & Ngoại lệ ngữ cảnh:** Điều kiện chưa chạy nền 24/7 hiện hành xem 00a.; chỉ từ cuối Chặng 8C (vẫn thuộc Kỷ Nguyên I) sau khi nối Máy Chủ AI Offline mới mở chạy nền và được phép dùng cụm *\"mô phỏng dữ liệu / siêu mô phỏng\"* khi máy chạy tính toán.\n* **Quy tắc 2 tầng bí mật & Thoại giai đoạn cao:** Mốc 0–3 vô hình tuyệt đối; **Mốc 4 (Chặng 18B+)** hậu cung biết là Khí Linh AI Tiểu Thế Giới; **Mốc 5 (Chặng 22A)** có thân thể thật, bỏ khung [...] chuyển sang \"...\" chuẩn *ta – ngươi*; **Mốc 6 (Chặng 23B)** mới lộ thân phận tàn hồn Nữ Thần Vương Raphael.\n\n# **III. QUY ƯỚC BẢNG QUAN HỆ**\n\n([CANON CỨNG — CẤM XÓA] Chỉ liệt kê dàn nhân vật xuất hiện trong chặng hiện tại. Mọi cặp KHÔNG có tên trong bảng mặc định là CHƯA TỪNG GẶP / chỉ biết qua lời kể — CẤM AI tự bịa độ thân thiết hay thái độ vồn vã.)\n\n# **IV. TẦNG A — [CANON CỨNG XUYÊN TRUYỆN — CẤM XÓA / CẤM RÚT GỌN]**\n\n*(Áp dụng xuyên suốt toàn bộ truyện — tuyệt đối cấm xóa khi chuyển chặng hay đổi bản đồ; chỉ cập nhật khi chính Ryan nâng cấp vĩnh viễn.)*\n\n* **Tiền tệ, Lịch, Tuổi tác & Đo lường:** Xem quy chuẩn chi tiết tại 00a. (Mục 5).\n* **Kỹ năng, Ô chứa, Thi pháp gốc & Hồi phục:** Bậc thuần thục xem 00a. (C4 mở Sở Trường, C5 [max] cường hóa gấp đôi & giảm hao); phân giai Sơ cấp (Nhất 10–20, Nhị 21–30, Tam 31–40), vũ khí/giáp thường chỉ gánh tới Sơ Nhị, Sơ Tam phải dùng Ma Đạo Khí; số Ô chứa theo đại cảnh giới: Học Đồ 2–3, Sơ 4–8, Trung 9–15, Cao 16–25; thời gian thi pháp gốc Sơ cấp C1: Ô chứa 0,5–1s (đại chiêu 1,5s) \\| Niệm tay 2–4s (đại chiêu 4–6s) \\| Chiến kỹ 0,2–0,5s (tụ đại chiêu 1–2s); hệ số thuần thục giảm cả Ô chứa & niệm tay: C2 -15%, C3 -30%, C4 -45%, C5 -60% (sàn cứng 0,15–0,2s), ngắt niệm tay gây phản phệ. Ma lực hồi thụ động 4–6 giờ; duy trì Hô Hấp Pháp hoặc tĩnh tâm minh tưởng hồi đầy 20–40 phút (8 phần ~15–20 phút); Tinh Thần Lực hồi chậm hơn Ma Lực (chủ yếu qua ngủ sâu, Minh Tưởng Pháp, dược tề/Linh Thiện chuyên biệt).\n* **Hệ thống Linh Hoàn (Ngưng Linh — Linh Trù Sư):** Phân làm 4 loại gồm Thể Lực Hoàn (hồi Thể Lực), Ma Lực Hoàn (hồi Ma Lực), Tinh Thần Hoàn (hồi Tinh Thần Lực — cần dược liệu dưỡng thần hiếm) và Tam Vị Linh Hoàn (bản tổng hợp hồi cả 3 loại, có thể kèm buff thuộc tính hoặc kháng độc nhẹ nếu phối thêm nguyên liệu đặc thù; không cộng dồn buff). Điều kiện nguyên liệu: Không thể nấu bừa từ nguyên liệu thường; nguyên liệu bắt buộc mang sẵn đặc tính/ma lực tương ứng hoặc phải phối trộn nhiều loại nguyên liệu bổ trợ (nhờ Đặc tính Linh Vị Điều Hòa). Hiệu năng tăng theo 5 bậc Ngưng Linh (quy đổi bậc xem 00a.): Nhập Môn [C1, cô đặc 1–3 nguyên liệu đơn giản] — Hoàn đơn hồi 20–25%, Tam Vị Linh Hoàn hồi 15–20% mỗi loại (+1 điểm thuộc tính/kháng độc nhẹ 30 phút); Thành Thục [C2, 3–5 nguyên liệu] — Hoàn đơn 30%, Tam Vị 25% (+1 điểm, 45 phút); Tinh Thông [C3, nhiều nguyên liệu phức tạp] — Hoàn đơn 40%, Tam Vị 30–35% (+1–2 điểm, 60 phút); Chuyên Gia [C4, dị liệu/nguyên liệu đặc thù] — Hoàn đơn 50%, Tam Vị 40–45% (+2 điểm, 60 phút); Đại Sư [C5 max, dung hợp đa dị liệu cực hạn] — Hoàn đơn 60–65%, Tam Vị 50% (+3 điểm thuộc tính/kháng độc mạnh, 60–90 phút). Trần an toàn chung tối đa 2–3 viên/người/ngày (không cộng dồn buff). Quy tắc bảo quản: Dược lực không hao do nóng hay nguội mà bị xói mòn ma lực/dược tính theo thời gian (kể cả trong Vòng Tay Không Gian thường) — để thường giữ trọn dược lực 3–4 tiếng, sau 6–8 tiếng hao còn ~50%, qua 12–24 tiếng gần như tan hết dược lực (chỉ còn là viên bột ăn đỡ đói); cất trong Bảo Tiên Ma Hạp giữ trọn 3–7 ngày.\n* **Ma Trận Khắc 10 Nguyên Tố, Khống Chế & Ẩn Thân:** Khắc nguyên tố +30–50% (Hỏa khắc Mộc/Băng/Kim, Thủy khắc Hỏa, Lôi khắc Thủy/Kim, Thổ tiếp địa kháng Lôi nhưng kỵ Mộc/Phong, Kim dẫn Lôi & kỵ Hỏa, Băng khắc Thủy/Mộc nhẹ & kỵ Hỏa, Phong trợ Hỏa +30–40%); Quang khắc Ám / Thâm Uyên +50–100% kèm thiêu đốt & phá tự lành. Mọi kỹ năng khống chế phá được bằng bùng phát Ma Lực vượt ngưỡng chịu tải, Tinh Thần kháng chế hoặc nguyên tố khắc chế; thang phát hiện ẩn thân: Mắt thường \\< Khứu/Thính giác dị tộc \\< Tinh Thần Cảm Tri (Trung+) \\< Thánh Quang soi tà / AI quét.\n* **Quá trình tu luyện (Hô Hấp Pháp, Minh Tưởng Pháp & Giới hạn Tinh Thần Lực) & Đột phá Giai nhỏ:**\n  * **Thang Phân Bậc Công Pháp Chung (Bậc 1–10 — Chi tiết xem 04. V.3):** Cả Hô Hấp Pháp và Minh Tưởng Pháp dùng chung thang Bậc 1–10 theo hiệu suất mỗi canh giờ tu luyện (Bậc 1 \\= x1,0 \\| Bậc 2 \\= x1,5 \\| Bậc 3 \\= x2,0 \\| Bậc 4 \\= x3,0 \\| Bậc 5 \\= x4,5 \\| Bậc 6 \\= x6,0 \\| Bậc 7 \\= x8,5 \\| Bậc 8 \\= x12,0 \\| Bậc 9 \\= x18,0 \\| Bậc 10 \\= x25,0; Bậc 1–3 \\= Sơ cấp, Bậc 4–6 \\= Trung cấp, Bậc 7–8 \\= Cao cấp, Bậc 9 \\= Siêu Phàm, Bậc 10 \\= Truyền Kỳ).\n  * **Hô Hấp Pháp (Cơ Chế 3 Lớp):** Cường hóa nhục thân (chỉ tăng Lực Lượng, Thể Chất, Nhanh Nhẹn; tuyệt đối không tăng Tinh Thần) thông qua vận động/rèn luyện cơ thể kết hợp vận chuyển Hô Hấp Pháp chuẩn Tây huyễn. Từ Bậc 3 trở lên có Hiệu quả Đặc biệt (tu luyện lâu dài làm Ma Lực mang tần suất thuộc tính/đặc tính của công pháp, tăng kháng nguyên tố và khi giao chiến chỉ cần tùy tâm dẫn truyền Ma Lực lên vũ khí/đòn đánh mà không cần niệm chú); hàng Bậc 5–6+ thường kèm Bí Pháp kích hoạt tạm cường hóa vượt ngưỡng đi kèm trạng thái suy yếu sau khi hết hiệu lực.\n  * **Minh Tưởng Pháp (Bậc 1–10):** Ngồi yên một chỗ (ngồi tĩnh tâm / minh tưởng, khác hẳn Hô Hấp Pháp) tập trung tinh thần cao độ để bắt các hạt ma lực trong không khí kéo vào cơ thể; các bản bậc cao yêu cầu khắc họa ý tượng tương ứng tên công pháp trong đầu (vd. Tinh Hải) trong lúc kéo hạt ma lực và cô đọng Tinh Thần Lực; quá trình này trực tiếp tiêu hao Tinh Thần Lực để rèn tăng thuộc tính Tinh Thần (như kéo tạ/kéo xà tinh thần), mở rộng Thức Hải (thêm Ô Ma Pháp) và tăng tốc hồi ma lực — KHÔNG vận hành trong Thức Hải và không cường hóa nhục thân (muốn mạnh toàn diện phải kiêm tu cả hai).\n  * **Thức Hải & Quy luật tiêu hao Tinh Thần Lực – Thể Lực:** **Thức Hải CHỈ có 2 chức năng duy nhất là chứa Tinh Thần Lực (Tinh Thần càng cao, Tinh Thần Lực càng nhiều) và chứa Ô Ma Pháp**, không làm bất kỳ việc nào khác. Thể Lực và Tinh Thần Lực có bản chất tương tự: làm bất cứ việc gì đều tiêu hao cả hai nhưng khác tỷ lệ — việc tay chân/Hô Hấp Pháp hao Thể Lực nhiều (làm lâu đầu óc vẫn uể oải); việc đòi hỏi tập trung và độ chính xác cao (Minh Tưởng, Luyện Kim, Luyện Dược, khắc Phù Văn...) hao Tinh Thần Lực nhiều (làm lâu cơ thể cũng mệt mỏi theo dù ít vận động). **Ngưỡng triệu chứng Tinh Thần Lực:** Áp dụng chung cho mọi hoạt động tốn Tinh Thần Lực (AI Lilith, Minh Tưởng, khắc Phù Văn, Luyện Dược...); xem 00a. Top 5 #2 (tuyệt đối không thể tu luyện 24/24).\n  * **Đột phá Giai nhỏ:** Vượt 1 giai nhỏ cần trội kỹ xảo/trang bị/yếu điểm; vượt 1 đại cảnh giới đánh 1vs1 gần như chắc thua. Đột phá các giai nhỏ phải chạm ngưỡng chỉ số và qua cửa ải tôi luyện/tích lũy, không tự nhảy cấp vo.\n  * **Đổi Công Pháp & Điều Kiện Tu Luyện Đặc Thù:** Cho phép bỏ Hô Hấp Pháp / Minh Tưởng Pháp cũ để chuyển sang công pháp bậc cao hơn mà không gặp di chứng hay phản phệ; Minh Tưởng Pháp phổ thông yêu cầu Tinh Thần ≥ 7; một số Hô Hấp Pháp hoặc Minh Tưởng Pháp đặc biệt đòi hỏi thêm điều kiện riêng (thuộc tính tương thích, vật liệu xúc tác hoặc kỹ năng nền) mới tu luyện được. Mọi Chức Nghiệp Giả đều có thể kiêm tu cả Hô Hấp Pháp lẫn Minh Tưởng Pháp và học Kỹ Năng Ngoại Học khác hệ.\n  * **Phân Biệt Kinh Mạch Sản Xuất vs. Chiến Đấu:** Xung đột huyết mạch hoặc rối loạn kinh mạch chỉ cản trở kỹ năng chiến đấu áp suất cao; Minh Tưởng Pháp, kỹ năng sản xuất (Luyện Kim, Luyện Dược, Phù Văn) và kích hoạt Ma Cụ vẫn vận hành bình thường.\n* **Vòng Tay Không Gian, Truyền Tống Trận & Khế Ước Ma Pháp:** Trang bị không gian chia 4 bậc (**Thấp / Trung / Cao / Đỉnh**) và tuân thủ 4 luật cứng: thời gian vẫn trôi; không chứa sinh vật sống; không ngăn xói mòn ma lực/dược tính; cấm lồng 2 trang bị không gian. Không gian bên trong Vòng Tay Không Gian cách ly hoàn toàn dao động Phù Văn và cảm tri từ bên ngoài (do đó vật cần giữ tín hiệu cộng hưởng với bên ngoài như Truyền Âm Ngọc Bội nứt không thể cất vào Vòng Không Gian mà phải giấu trực tiếp trên người). Lấy/cất vật phải chạm tay hoặc trong tầm tiếp xúc ý niệm sát người (\\<0,5–1m), chỉ nhận vật tĩnh vô chủ (không hút được tên/đạn/vũ khí đang bay của địch); khóa ấn chủ nhân (xác nhận chủ nhân bằng cách rót ma lực trực tiếp vào vòng để có phản ứng), nhặt từ xác địch phải đợi ấn tan hoặc phá ấn mới mở được. Ngoại lệ Luật 2: Long Ấn Cộng Sinh là không gian khế ước linh hồn chỉ chứa duy nhất Cự Long ký khế ước (tách xa \\>10 km khóa một phần cộng hưởng; lên Siêu Phàm+ chỉ chứa ngắn hạn vài giờ). **Truyền Tống Trận:** Bắt buộc có hai đầu cố định kết nối sẵn mới truyền tống được; hai đầu trạm luôn được quản lý rất nghiêm và có cường giả canh chừng kiểm tra trực tiếp, hoàn toàn không có cơ chế trận pháp tự động chặn Ma Khí hay bom ma đạo. **Khế Ước Ma Pháp Quyển Trục** (Sơ 1–3 kim, Trung 15–30 kim): bắt buộc tự nguyện, phạt đúng câu chữ, không bảo hộ bản quyền trước bên thứ ba (ngoại lệ: các bản chép tay/Cổ tịch/di vật cổ thu được từ Di tích hoặc Hầm Ngục cổ không gắn Khế Ước Ma Pháp thì được phép truyền thụ trực tiếp).\n* **Dược tề, Y tế, 3 Hệ Độc & Công Hội nền:** **Tiến Hóa Dược Tề:** Mỗi bậc/loại tối đa 1 ống cả đời (uống trùng vô hiệu), cấm uống vượt cấp (gây tổn thương kinh mạch/bạo thể). **Y tế, Thương tổn nặng & Hồi sinh:** Dược tề thường uống dồn tích tạp chất gây kháng thuốc; ma pháp trị liệu hệ Quang sơ cấp (*Tiểu Trị Liệu Thuật*) không kháng thuốc nhưng tiêu hao thể lực người bệnh cần ăn uống/Ma Thiện bù lại, chỉ chữa vết thương nhẹ. Dược tề thường không chữa được đứt chi/nát tạng phủ (cần Tái Sinh Dược Tề, Quang thuật cao cấp hoặc Sinh Mệnh Pháp Tắc) và tuyệt đối không thể hồi sinh người đã chết. Một khi đã chết hẳn, chỉ có Chân Thần tinh thông Pháp Tắc Sinh Mệnh, Luân Hồi hoặc Thời Không mới có thể hồi sinh, nhưng tiêu hao lượng Thần Lực rất lớn (một vị thần bình thường tuyệt đối không vô cớ hồi sinh phàm nhân). **Hệ thống 3 Hệ Độc:** (1) Độc tự nhiên & Ma thú (thảo mộc, khoáng độc, tơ Hắc Ảnh Tri Chu...) & (2) Độc/Thuốc Luyện Kim & Kích Phát (thuốc mê Tà Giáo, Xích Nhung Thảo...) giải/trung hòa bằng Giải Độc Dược Thủy; (3) Độc Hệ 3 (Ám / Thâm Uyên) & Nguyền Rủa Ám/Thâm Uyên cần Thánh Quang / Quang Minh Tịnh Hóa chuyên biệt. Công Hội Huy Chương khóa Huyết Ấn (≤5 Phù Văn, tuyệt đối không quét huyết mạch/cảnh giới ẩn): cấp D (**Thiết Huy Chương** — miễn thuế cổng & bảo lãnh 2–3 người nhà), cấp C (**Bạch Ngân Huy Chương** — 4 Phù Văn chiếu Quang Ảnh Biểu), cấp B (**Hoàng Kim Huy Chương** — 5 Phù Văn, có Quang Ảnh Biểu Độc Lập & Hộ Chủ Quang Thuẫn tự kích 1 lần khi chịu đòn chí mạng); Công Hội thu 10% hoa hồng chủ ủy thác; Điểm Cống Hiến dùng đổi vật phẩm/Ma Cụ. **Định Danh Tài Phú Ngân Phiếu** khóa Huyết Ấn tại Ngân hàng Tài Phú Giáo Hội, dùng lưu trữ và giao dịch số kim tệ lớn liên vùng an toàn.\n* **Thủ tục Quang Minh Giáo Hội & Thẩm Phán Đình:** Theo Thánh Minh Công Ước, người tự nguyện tố giác vẫn bị tạm giữ và phong tỏa tài sản để thẩm tra bằng Thánh Quang Chiếu Ám cùng Chân Ngôn Pháp Bàn (cấm Sưu Hồn người vô tội; xác minh vô tội sẽ thả người và gỡ bỏ phong tỏa). Tội phạm dính líu Thâm Uyên hoặc dị đoan do Quang Minh Giáo Hội giam giữ, chờ đội áp giải của Thẩm Phán Đình tới đưa đi (không giao Tổng bộ Công Hội).\n* **Hệ năng lượng & Quy chuẩn Pháp Tắc / Thần Lực:** Cơ chế Ma Lực, Đan Điền & 108 Kinh Mạch xem **00a.** (Top 5 #1). **CHỈ Bán Thần trở lên** mới lĩnh ngộ Pháp Tắc & điều động/hấp thu **Thần Lực** (100 Ma Lực \\= 1 Thần Lực; cấp dưới hấp thu Thần Lực sẽ bạo thể). **Quy tắc Cấm Chân Thần:** Chân Thần không thể tiến vào Terra; cưỡng ép giáng lâm sẽ chịu Thiên Phạt và bị nén thực lực xuống Bán Thần. *(Tên gọi năng lượng thuộc tính & thuật ngữ trận pháp chuẩn Tây huyễn xem **00c.**; danh sách từ cấm hệ năng lượng xem **00d.**)*\n* **Thang đo 7 Đại Cảnh Giới & Thông số Vật lý gốc (Chống vỡ trần):** Học Đồ (0–9, hệ số thực lực x1 [lực nền xấp xỉ Chỉ số × 10kg × Hệ số], ≤100kg) \\| Sơ Cấp (10–40, Khí, x2, 0,2–1 tấn, 15–30 m/s) \\| Trung Cấp (41–100, Lỏng, x4, 1,6–4 tấn, 40–80 m/s, phi hành ngắn, cảm tri 10–50m) \\| Cao Cấp (101–190, Rắn/Hạch Tâm, x8, 8–15 tấn, 100–200 m/s, tự do phi hành, cảm tri 100–500m) \\| Siêu Phàm (191–310, x16, 30–50 tấn, ~340 m/s, cảm tri 1–3km) \\| Truyền Kỳ (311–460, x32, Lĩnh Vực, cảm tri 5–20km) \\| Bán Thần (Pháp Tắc & Thần Lực).\n* **Luật Phù Văn, Luyện Dược & Đặt tên chuẩn:** Kỹ năng, trang bị, vật phẩm, ma thú, ma vật dùng **Hán Việt**; **Phù Văn giữ Thuần Việt**, trần an toàn **≤ 5 Phù Văn/linh kiện** — bao gồm **mỗi trận bàn, trận kỳ chỉ chứa tối đa 5 Phù Văn** (phá trần bằng cách ghép nhiều linh kiện trận hoặc cụm mô-đun phân rời nối qua **mạch trận / mạch dẫn năng lượng** để duy trì hoặc cung cấp năng lượng; chi tiết xem mục Cơ Chế Trận Pháp ngay bên dưới); sáng chế Ma Cụ mới bắt buộc bám sát cấu trúc Phù Văn & quy luật vật liệu bản địa Terra; mặc định Phù Văn Sơ cấp Bậc 0 (+30%), Trung cấp Bậc 0 (+60%), Cao cấp Bậc 0 (+90%), cường hóa **Bậc I+ (Bậc I–XII) bắt buộc dùng Tinh Chất đồng thuộc tính** (từ Chặng 11+ ghi đủ 4 thành tố: Phẩm chất, số Phù Văn, Bậc, Nguồn Tinh Chất). **Danh sách Phù Văn Thuần Việt chuẩn:** Tụ/Lưu/Trữ/Phóng/Chuyển/Khuếch Đại/Ổn Định; 10 nguyên tố (Hỏa, Thủy, Phong, Thổ, Lôi, Băng, Mộc, Kim, Quang, Ám) + Không Gian/Thời Gian; Kiên Cố, Cường Hóa, Khinh Linh, Trọng Lực, Nhu Hóa, Sắc Bén, Dẫn Năng, Cách Ly, Kháng Nhiệt/Băng/Ăn Mòn, Tản Nhiệt, Giữ Nhiệt, Chống Áp, Giảm Chấn; Định Vị, Mở Rộng, Thu Nhỏ, Liên Kết, Truyền Tống; Hồi Phục, Thanh Lọc, Tái Tạo, Sinh Trưởng, Ngưng Trệ; Cảm Tri, Quan Trắc, Theo Dõi, Khóa Mục Tiêu, Ẩn Thân, Che Giấu, Chiếu Sáng, Tiêu Âm, Đổi Dáng, Đổi Giọng, Tàng Hình (Trung+); Kích Hoạt, Tắt, Điều Khiển, Giới Hạn, Đặt Điều Kiện, Phản Hồi, Tự Động, Ưu Tiên, Hẹn Giờ, Động Lực, Bám Dính, Phản Chấn, Phá Mạch (Trung+), Cộng Hưởng (Trung+); Tăng Cường Tinh Thần, Trấn Tĩnh, Kháng Tinh Thần, Bảo Hộ Linh Hồn, Ghi Nhớ, Liên Kết Tinh Thần, Truyền Âm, Đồng Bộ. **Lộ trình cường hóa:** Chặng 1–10 hàng thương mại mặc định Bậc 0, đồ chiến đấu dùng Bậc I–VI; Chặng 11+ dùng Bậc VII–IX → X–XII. **Quy trình Luyện Dược 4 bước:** Sơ chế → gia nhiệt → dung hợp khuấy thủy tinh một chiều → đổi màu lọc khóa.\n* **Cơ Chế Trận Pháp & Phân Cấp:**\n  * **Cấu trúc & Phân vai:** Trận pháp gồm **mạch trận** (*mạch dẫn năng lượng* — đường rãnh khắc khảm vật liệu dẫn ma hoặc vẽ bằng mực dẫn năng lượng, chỉ dẫn Ma Lực) và **mạng lưới Phù Văn** (quyết định hiệu quả). **Trận Kỳ (trụ trận)** là linh kiện bố trí và tạo hiệu quả chính dạng cọc/trụ khắc Phù Văn có mũi cọc dẫn ma (tạo hình Tây huyễn, không dùng cờ vải trừ cờ hiệu đội hình quân đội), cắm quanh phạm vi bày trận để gánh tải, định hình ranh giới và tái sử dụng. **Trận Bàn** đóng vai bộ điều khiển trung tâm (khắc *Kích Hoạt, Tắt, Điều Khiển, Giới Hạn, Liên Kết* để bật/tắt, chỉnh cường độ mạnh–yếu, mở lối cho người nhà; ngoại lệ phạm vi ≤ 5m chức năng đơn như tàu, xe, phòng nhỏ dùng Trận Bàn độc lập ≤ 5 Phù Văn không cần Trận Kỳ). **Trận Hạch (lõi trận)** là trung tâm tiếp nhận và phân phối năng lượng (phá là sập toàn trận); **Trận Nhãn (mắt trận)** là các trụ trận neo rìa (phá 1–2 vị trí tạo lỗ thủng cục bộ).\n  * **Luật ghép linh kiện trận (vượt trần 5 Phù Văn):** Mỗi linh kiện trận (Trận Bàn / Trận Kỳ) giữ trần an toàn **≤ 5 Phù Văn** để trường nhiễu Quy Tắc Chi Lực không đè chồng gây nổ phôi; khi ghép trận lớn bắt buộc dành **1–2 ô cho Phù Văn cầu nối (*Dẫn Năng* hoặc *Liên Kết*)**, chỉ còn **3–4 ô chức năng**. Trận cố định nối bằng **mạch trận vật lý** (ít hao, bền vững); trận di động/dã chiến nối **không dây qua cộng hưởng Ma Lực** (*Liên Kết / Cộng Hưởng* — bày nhanh nhưng tốn Ma Tinh hơn và dễ bị nhiễu).\n  * **Phân cấp 6 bậc & Định mức (đồng bộ Phẩm chất Phù Văn/vật liệu + Số Trận Kỳ + Nguồn duy trì):** **Sơ cấp** (3–6 Trận Kỳ \\| Di động: bán kính 5–15m \\| Cố định: 15–40m \\| Ma Tinh); **Trung cấp** (6–12 Trận Kỳ \\| Di động: 15–40m \\| Cố định: 50–150m \\| Ma Tinh); **Cao cấp** (12–36 Trận Kỳ \\| Di động: 50–150m \\| Cố định: 300m–1,5 km \\| Ma Mạch nhỏ + kho Ma Tinh); **Siêu Phàm** (36–72 Trận Kỳ \\| Di động: 200–500m \\| Cố định: 2–5 km \\| Ma Mạch vừa + kho Ma Tinh); **Truyền Kỳ** (72–108 Trận Kỳ \\| Cố định: 5–20 km \\| Đại Ma Mạch); **Bán Thần** (Đại Trụ/Pháp Tắc cố định phủ cả vùng/đại lục \\| Pháp Tắc + Thần Lực). *Hệ số loại trận:* Trận Phòng Ngự / Công Kích giữ đúng khung trên (thu hẹp phạm vi thì kết giới càng dày); Trận Phụ Trợ / Ẩn Thân / Che Giấu / Cảm Tri ít tốn tải hơn nên phạm vi có thể rộng gấp **1,5–2 lần** cùng cấp.\n* **Chức Nghiệp Ấn Ký (Chuyển chức 2 nhánh), Đối Vị Luật & Trật tự Thế giới:** Mỗi người 1 Ấn Ký chính (**bản chất vô hình, dung hợp trực tiếp với linh hồn người sở hữu, hoàn toàn không có thực thể, hình dáng hay vị trí cố định trên cơ thể — CẤM tả Ấn Ký hiện hình vẽ/vật thể hay thu gọn vào mi tâm/lồng ngực**; cơ chế Ấn Ký tự truyền tên gọi & hiệu quả Đặc Tính/Kỹ Năng Cốt Lõi vào ý thức xem 00a. Top 5 #5); kỹ năng phân làm 2 loại: **Kỹ Năng Cốt Lõi** (độc quyền sinh ra theo Ấn Ký, không học được từ Thủy Tinh) và **Kỹ Năng Ngoại Học** (từ Thủy Tinh, Sách hoặc rèn luyện). Khi tiến cấp cùng nhánh (Sơ → Trung → Cao → Siêu Phàm): **Đặc Tính Chức Nghiệp** lột xác lên phiên bản bậc cao (giữ hiệu năng gốc, tăng cường độ + mở thêm 1 hiệu ứng mới), các Kỹ Năng Cốt Lõi cũ được nâng trần phẩm cấp/dung hợp thăng hoa, ĐỒNG THỜI Ấn Ký tự ban thêm 1 Kỹ Năng Cốt Lõi bậc mới (bắt buộc đạt ngưỡng thuộc tính [Trung 41+, Cao 101+, Siêu Phàm 191+] + đủ số Kỹ Năng Cốt Lõi Cấp 5 [max] theo bậc [Trung 1–2, Cao 2–3, Siêu Phàm ≥3] + Vật liệu Chuyển chức). Chỉ được đổi sang chức nghiệp khác hẳn ở mốc Trung & Cao cấp (Ấn Ký cũ tan rã mất toàn bộ Kỹ Năng Cốt Lõi cũ, giữ nguyên Kỹ Năng Ngoại Học, Đặc Tính cũ tùy tương thích mà mất hoặc dung hợp); từ Siêu Phàm trở lên **khóa nhánh**, chỉ tiến cấp cùng nhánh. Đại chiến tuân thủ **Đối Vị Luật** (cường giả cao khóa đối đẳng nhau). Tượng thần Giáo Hội tuân thủ **Tượng Thần Vô Diện**. Phân biệt **Ác Ma Địa Ngục Giới** (vệ tinh bản địa Terra) vs. **Thâm Uyên Ma Tộc** (ngoại lai ăn mòn quy tắc).\n  * **Cơ Chế Chức Nghiệp Phụ (Kiêm Tu):** Mỗi người tại một thời điểm chỉ có 1 Chức Nghiệp Ấn Ký duy nhất. Chức Nghiệp Phụ không sinh ra Ấn Ký thứ hai, không có Đặc Tính và không có Kỹ Năng Cốt Lõi, chỉ dùng Kỹ Năng Ngoại Học (từ sách/thủy tinh/tự rèn) kết hợp nền Ma Lực và Tinh Thần sẵn có để vận hành (nên yếu hơn nghề chính cùng cấp).\n  * **Điểm Truyền Kỳ:** Tuyệt đối không dùng để tăng cảnh giới; chỉ đốt 1–3 điểm ngay lúc tự đủ tích lũy lên Truyền Kỳ (mở Lĩnh Vực & Đặc Tính), đốt phá trần kỹ năng Đại Sư Cấp 5 lên Áo Nghĩa, tặng tối đa 3 điểm/người hoặc đổi bảo vật Thế Giới Ý Trí; chỉ thưởng lần đầu tiên cho kỳ tích khai sáng chưa từng có (không farm lặp).\n* **Sinh thái Ma Vật, Hầm Ngục, Huyết Nguyệt & Quy tắc Sinh sản Chủng tộc:** Phân biệt rạch ròi **Dã thú thường** (động vật hoang dã bình thường, hoàn toàn vô ma lực) với **Ma thú Cấp Thấp (Học Đồ 0–9)** có Ma Lực sơ khai; đồng thời tách bạch **Ma thú tự nhiên** (sinh trưởng ngoài hoang dã, có sinh thái và chu kỳ sinh sản riêng) với **Quái Hầm Ngục** (sinh ra từ lõi Hầm Ngục, chỉ làm mới sau khi Hầm Ngục hoàn tất chu kỳ phong tỏa/tái tạo). Quái sinh từ ma lực Hầm Ngục mới rơi Ma Tinh (cấp thấp 5–10%, Sơ 15–25%, canh rương 80–100%); phá hoại quá trình sinh Trùm mới quá lâu sẽ nối thông Hầm Ngục mạnh hơn 1–3 cấp. Quy tắc cấu trúc Hầm Ngục: Mỗi Hầm Ngục chỉ có duy nhất một lối vào chính (tuyệt đối không có khe nứt hay lối đi phụ từ mặt đất thông thẳng xuống các tầng bên dưới/sâu bên dưới); địa hình bên trong Hầm Ngục khi bị phá hủy sẽ tự khôi phục sau một khoảng thời gian. Huyết Nguyệt (1–3 lần/năm, 1–3 đêm): ma thú +20–30% hung tính, phép Ám/Vong Linh +15%, Quang -10%.\n  * **Cách ly sinh sản các chủng tộc:** Trên Terra chỉ có 3 tộc **Nhân Loại, Cự Long và Goblin** không có cách ly sinh sản (Nhân Loại có thể sinh con lai tự nhiên với Tinh Linh, Thú Nhân, Ải Nhân ra Bán Tinh Linh, Bán Thú Nhân, Bán Ải Nhân). Ngược lại, các dị tộc thuần huyết khác nhau (Tinh Linh – Thú Nhân – Ải Nhân – Nhân Ngư) và các Á Nhân (trừ trường hợp huyết mạch dị tộc đã loãng gần hết qua nhiều đời) đều bị cách ly sinh sản, không thể thụ thai tự nhiên với nhau nếu thiếu bí pháp huyết mạch cấp cao.\n  * **Luật Sinh Sản Hậu Cung:** Chức Nghiệp Giả càng lên cao càng khó thụ thai tự nhiên, kết hợp Ma Pháp/Dược Tề điều tiết sinh sản để chủ động khóa/mở khả năng mang thai.\n* **Vật chứa kỹ năng & Quy trình Chuyển Chức (4 Điều Kiện & Biến Dị Ấn Ký):** Phương pháp học kỹ năng và chuyển chức phổ biến là dùng **Kỹ Năng Thủy Tinh** (chỉ dùng bản sách/Cổ tịch khi thủy tinh cực hiếm, bị thế lực lớn lũng đoạn hoặc rơi ra ở di tích/bí cảnh). **Phân loại Khế ước bảo mật của Kỹ Năng Thủy Tinh:** Loại thương mại do Công Hội, Học Viện, Giáo Hội, Thương Hội bán ra mặc định gắn **Khế ước bảo mật** (hấp thu phải hiện & ký khế ước); tuy nhiên **KHÔNG phải mọi Kỹ Năng Thủy Tinh đều bắt buộc ký khế ước** — loại không cần ký khế ước có thể thu từ **bảo rương trong Hầm Ngục, bí cảnh, di tích cổ, chợ đen, hoặc kỹ năng tự tạo của người khác không yêu cầu ký khế ước** *(khi lên dàn ý hoặc viết cảnh mua/nhận Thủy Tinh bắt buộc ghi rõ có hay không có khế ước)*. Sau khi hấp thu vật chứa chuyển chức, tri thức bên trong quy định **4 điều kiện** bắt buộc để hoàn tất nghi thức chuyển chức:\n  * **(1) Ngưỡng thuộc tính tối thiểu theo nghề:** Chiến đấu chuộng Lực Lượng / Thể Chất / Nhanh Nhẹn; pháp hệ / luyện kim chuộng Tinh Thần; sản xuất (như Trù Sư) cần Tinh Thần & độ khéo léo tương ứng.\n  * **(2) Kỹ năng / tay nghề nền tảng đạt ngưỡng:** Vd. Mục Sư cần *Tiểu Trị Liệu Thuật* bậc Chuyên Gia (Cấp 4); Trù Sư cần kỹ xảo chế biến & dẫn ma lực thuần thục.\n  * **(3) Vật liệu dẫn xúc tác:** Quang Minh Thạch, Ma Tinh nguyên tố, hoặc nguyên liệu ma thú thực hành (đối với Trù Sư).\n  * **(4) Vận chuyển Hô Hấp Pháp theo lộ tuyến chuyển chức & ngưng tụ Ấn Ký:** Khi chuyển chức, người chuyển **vận chuyển Hô Hấp Pháp** (tuyệt đối **KHÔNG dùng Minh Tưởng Pháp**) dẫn ma lực theo đúng lộ tuyến của phương pháp chuyển chức, đồng thời truyền ma lực kích hoạt và hấp thu vật liệu xúc tác để ngưng tụ **Chức Nghiệp Ấn Ký** (xem mục Chức Nghiệp Ấn Ký ở trên); hoàn tất cảm nhận ma lực dồi dào tại Đan Điền.\n  * **Thăng cấp, Nhận năng lực Ấn Ký & Biến dị chức nghiệp ẩn:** Đạt đủ 4 điều kiện và ngưng tụ Ấn Ký thành công mới chính thức bước vào **Sơ cấp Nhất Giai** (đủ nền tảng gánh và thi triển kỹ năng Sơ cấp), ĐỒNG THỜI tự động nhận 1 **Đặc Tính Chức Nghiệp** (mạnh yếu tùy trải nghiệm lúc Học Đồ) và **Kỹ Năng Cốt Lõi** độc quyền ban đầu từ Ấn Ký. Nếu ngay khoảnh khắc ngưng Ấn Ký có **thiên phú hiếm cộng hưởng công pháp phù hợp** (vd. *Linh Trù* + *Nguyệt Dạ Hô Hấp Pháp*) sẽ kích phát biến dị thành **chức nghiệp ẩn**.";
const DOC_00C_MD = "# **00c. BẢNG XOAY VÒNG TỪ VỰNG — CÙNG AI CHINH PHỤC DỊ GIỚI!**\n\n*(Tệp 100% từ điển tích cực — **chuyên dùng làm nguồn đề xuất bản SỬA cho Gem 03B Soi Văn Phong (và tra cứu thuật ngữ cho Gem 01). TUYỆT ĐỐI KHÔNG nạp vào Gem 02 Viết Bản Thảo**. Chọn luân phiên giữa các nhóm, mỗi cụm đặc thù dùng tối đa 1 lần/chương và bám sát ngữ cảnh hiện trường.)*\n\n# **1. Nhịp văn, từ nối, dẫn thoại & biểu cảm Webnovel lõi**\n\n* **Từ nối & nhịp mạch:** *bất quá, lập tức, nhất thời, nhịn không được, không khỏi, ngay sau đó, nháy mắt, đúng lúc này, dường như, rõ ràng, chốc lát.*\n* **Lướt cảnh gọn:** *xong xuôi mọi việc, không nói nhiều, dọc theo đường cũ, thu lại đồ đạc, nhanh chóng đi tới, nói giảm nói tránh, kiểm tra bên trong (đồ vật vẫn còn đủ cả)*\n* **Dẫn thoại tự nhiên:** *cười nói, thản nhiên nói, thản nhiên đáp, lạnh nhạt đáp, chân thành nói, khinh bỉ nói, không mặn không nhạt nói, cười hỏi, hạ giọng, xua tay cười nói, lên tiếng nhắc nhở, bất đắc dĩ thỏa hiệp, hơi suy tư rồi nói, \"Hứ.\"*\n* **Biểu cảm quen tay:** *nhíu mày, khóe môi nhếch lên, mặt đen lại, trợn tròn mắt, ngẩn người, thở phào một hơi, hít sâu một hơi, sắc mặt nghiêm túc/khó coi, bạch nhãn, mặt mũi tràn đầy bất đắc dĩ, vỗ ngực cam đoan, cuống quýt, ăn như hổ đói, xem có thiếu miếng thịt nào không, sắc mặt tái nhợt (thay \"mặt cắt không còn giọt máu\"), lạnh lẽo (mắt/giọng, thay \"lạnh băng\").*\n* **Khẩu khí độc thoại hài (độc quyền POV Ryan):** *Đậu phộng!, Mẹ nó!, Còn có thiên lý sao?!, ăn không tiêu, không biết nói gì cho phải, không có cách nào* (được dùng tự nhiên trong độc thoại nội tâm kể cả tình huống dồn dập khi hợp nhịp).\n* **Trợ từ thoại & cụm diễn đạt mượt tự nhiên:** *trợ từ thoại (\"a\", \"nha\", \"đó\", \"này này...\"), người khuân vác, người nọ, mềm nhừ, chém đứt phăng, về chung đội, mở nắp, nhỏ máu nhận chủ, dọn sạch, kiếm quang, mũi hơi nhăn lại, cảm ơn (thay \"đa tạ\" với người ngang hàng/thân), mới (thay \"mới toanh\"), ngôn ngữ thông dụng (thay \"cổ ngữ thông dụng\"), giá rét đầu đông (thay \"cái rét ngọt\"), tăng cường thực lực (thay \"bồi đắp căn cơ\").*\n* **Nhịp trình bày cảnh:** *tách đoạn thoáng 1–2 câu (dùng cho cảnh hành động/cơ quan).*\n\n# **2. Hành động, thời gian, quan sát & cảm giác cơ thể**\n\n* **Khoảng thời gian ngắn:** (1) *vài giây, chốc lát*; (2) *một thoáng, một lúc, một lát (thay \"chưa đầy nửa khắc\" khi chỉ nghỉ ngắn)*; (3) *trong tích tắc, thoáng chốc*.\n* **Chờ đợi & hồi phục:** (1) *chậm rãi chờ, lặng lẽ đợi*; (2) *cơn đau dịu đi, bớt đau nhói, đỡ rát hơn*; (3) *lấy lại sức, nghỉ lấy hơi, giữ nhịp thở đều*.\n* **Cất / lấy đồ & dừng động tác:** (1) *định cất, vừa định đưa vào*; (2) *dừng tay lại, chững tay*; (3) *sực nhớ ra, rụt tay về*; xếp khít từng viên (tả khối đá); trơ trơ (thay \"trơ như gỗ mục\"); nhảy sang trái ngay (bỏ ước lượng số nhịp gượng); tắt (thay \"tắt ngấm\"); ánh sáng (thay \"quang mang\").\n* **Quan sát theo hiện trường:**\n  * *Không gian mở / không có người canh sát bên:* *nhìn quanh, đưa mắt dọc vách tường, quan sát một lượt, liếc về phía...*\n  * *Cần che giấu khi có kẻ nhìn trực tiếp:* *lén quan sát, thoáng liếc qua, vờ cúi đầu rồi nhìn xéo.*\n  * *Theo dõi từ xa:* *lần theo, lặng lẽ bám sát, nghe ngóng động tĩnh.*\n* **Suy đoán & chuyển ý thời gian:** (1) *chắc là, có lẽ, xem ra*; (2) *e là, nhiều khả năng*; (3) *đã quá giờ hẹn, bên ngoài hẳn đã bắt đầu hành động.*\n* **Nhấn sắc thái (tách lẻ mỗi câu 1 từ):** *rõ rệt* \\| *trầm xuống* \\| *hoàn toàn*.\n\n# **3. Thuật ngữ Trận pháp, năng lượng & danh xưng chuẩn Tây huyễn**\n\n* **Đặt tên & hiệu ứng trận pháp:** Theo công thức **trận pháp + hiệu quả** (vd: *trận pháp phong ấn, trận pháp cách âm, truyền tống trận / truyền tống trận pháp*), từ *trận* linh hoạt vị trí; xoay vòng với *kết giới, tầng phong tỏa, màn chắn năng lượng*.\n* **Cấu tạo & linh kiện trận:** *mạng lưới Phù Văn* (tập hợp ký tự chức năng), *trận bàn* (bộ điều khiển trung tâm), *trận kỳ / trụ trận* (cọc/trụ khắc Phù Văn cắm neo phạm vi theo tạo hình Tây huyễn), *linh kiện trận*, *mắt trận / Trận Nhãn* (vị trí rìa), *lõi trận / Trận Hạch* (trung tâm phân phối năng lượng).\n* **Đường dẫn & nguồn năng lượng của trận pháp:** Gọi thống nhất **mạch trận** hoặc **mạch dẫn năng lượng**, giao điểm mạch trận / mắt trận (thay mọi biến thể \"rãnh đá / rãnh sáng / rãnh dẫn / mạch dẫn\"); nguồn vận hành dùng *duy trì, cung cấp năng lượng, tiếp năng lượng*.\n* **Hiện tượng rò & quá tải:** *rò rỉ, lọt ra ngoài, dao động tràn ra, quá tải, rung chuyển, mất ổn định.*\n* **Năng lượng & danh xưng dị giới:**\n  * *Huyết tế / Thâm Uyên:* *năng lượng huyết tế, hắc khí, Thâm Uyên Chi Lực, Thâm Uyên Ma Khí, mùi máu tanh nồng, mùi tanh buồn nôn; sinh vật Thâm Uyên gọi đầy đủ Thâm Uyên Ma Tộc.*\n  * *Ác Ma / Địa Ngục Giới:* *Năng lượng Ác Ma thường gọi thống nhất Ác Ma Chi Lực; danh xưng gọi thẳng Ma Thần / Ác Ma.*\n  * *Băng / lạnh:* *hơi lạnh thấu xương, băng lực, sương giá buốt, hàn khí (tả cảm giác lạnh); khi có lực cắt phá dùng băng phong, lưỡi băng, tia sương giá.*\n  * *Áp bức / uy hiếp:* *sát khí, sát ý, khí tức (áp bức cận chiến), áp lực nặng nề, vẻ lạnh lẽo, âm u, tàn nhẫn.*\n* **Danh xưng nhân vật, thông cáo, không gian & thương hội:** *cường giả, cáo thị, phòng làm việc, tiểu thư Bá Tước / Công Tước (suy đoán thân phận quý tộc), dược phường, đổng sự, phần vốn, phòng nghị sự, buổi nghị sự khẩn, khế ước chuyển nhượng, giấy nhượng xưởng, tiền thuê cửa tiệm, kiểm kê, nguồn hàng, tranh đấu, Huy Chương (thay \"thẻ\" khi chỉ Huy Chương Mạo hiểm giả), Thanh Đồng Bảo Rương / Bạch Ngân Bảo Rương (thay \"rương gỗ viền sắt\"), Trung cấp ma cụ (thay \"Trung cấp tinh phẩm\").*\n* **Giao dịch, ngân quỹ & vận tải thương hội:** *nguồn thu, ngân quỹ thương hội, phần lãi chia đều, kết sổ, đối chiếu sổ sách, khoản đặt trước, đơn lớn, chuyến hàng số lượng lớn, khế ước cung ứng, tuyến vận chuyển, đường hàng, thương đội vận hàng, mối buôn, chèn ép giá thu mua, đè giá, hạ mạnh giá bán chiếm thị trường, nợ cũ, khoản nợ còn treo, thanh toán dứt điểm, trả đủ bạc vàng, gây dựng cơ nghiệp, mở mang xưởng, vào guồng ổn định, định ngày bảo dưỡng, trình tự các khâu, phá lệ, thăng bậc ngoại lệ, gánh vác, xoay ngược thế trận, chiếm lại thế chủ động.*\n* **Cơ quan, vật tư & hiệu ứng thay thế:** *đại sảnh cơ quan / cơ quan cổ (thay \"đại sảnh giải đố / cơ chế giải đố\"), hòm vật tư (thay \"hòm tiếp tế\"), bánh răng chuyển động (thay \"lên dây cót\"), luồng gió sắc lạnh / phong nhận (thay \"khí nén bén ngót\").*\n\n# **4. Chiến đấu, phản xạ cơ thể, ẩn nấp & Hầm Ngục**\n\n* **Né tránh & dừng đòn:** (1) *dừng bước, thu tay về, chững động tác, bật lùi nửa bước*; (2) *nghiêng mình tránh đòn, xoay người lách sang bên*; (3) *bứt tốc, kéo giãn khoảng cách, tản ra (đội hình)*; *đáp xuống* (thay \"chân nện mạnh xuống\"); *phản ngược dữ dội* (thay \"dội ngược gấp đôi\"); động từ thẳng thay chuỗi vi mô thừa: nhảy lên né, nghiêng người, dùng Tật Ảnh Bộ né sang một bên, chạy tới (thay \"đạp mũi chân / mũi chân điểm nhẹ / bật chéo / trượt ngang / mượn đà lao chéo\").\n* **Phá vật cản (chọn 1 động từ chính):** *đánh bật tung, hất văng, đập vỡ nát, đánh sập, xé toạc, phá nát.*\n* **Đổi thế kiếm & ra đòn:** (1) *chuyển hướng kiếm, vung kiếm quét ngang*; (2) *thu kiếm về, đâm thẳng*; (3) *gạt sang một bên, phản công ngay*; rút vũ khí / giơ vũ khí (thay \"bùng phát khí thế\"); gia trì ma lực (thay \"quấn ánh sáng dày đặc\"); sức quét (thay \"lực đánh\").\n* **Ẩn thân & ẩn nấp:** (1) *nấp vào góc khuất, ẩn nấp, ép sát vách đá*; (2) *che giấu thân hình, hạ thấp trọng tâm, cẩn thận dưới chân*; (3) *chờ cơ hội, lắng nghe động tĩnh*.\n* **Kết liễu mục tiêu:** (1) *đổ ập xuống, bất động tại chỗ*; (2) *không kịp kêu một tiếng, ngã gục xuống*; (3) *tiếng gầm đứt quãng giữa cổ họng, mắt mất dần tiêu cự*.\n* **Vị trí Hầm Ngục:** (1) *gọi thẳng số tầng (tầng 15, tầng 20)*; (2) *các tầng bên dưới*; (3) *sâu bên dưới hầm ngục.*\n\n# **5. 5 nhóm động từ chuẩn Tây huyễn**\n\n* **Ma Lực:** *truyền, rót, dẫn, điều động* (thay chuẩn cho \"bơm Ma Lực\").\n* **Kỹ năng (Liễm Tức Thuật, Tật Ảnh Bộ, Ảnh Tập, Cường Lực Tiễn...):** *kích hoạt, thi triển, vận dụng, sử dụng, dùng.*\n* **Hô Hấp Pháp:** *vận chuyển, duy trì, rèn luyện kết hợp.*\n* **Minh Tưởng Pháp:** *tĩnh tâm tu luyện, tiến hành minh tưởng, bước vào trạng thái minh tưởng.*\n* **Bí Pháp:** *kích hoạt, thi triển, cưỡng ép thúc động (khi đánh đổi/quá tải).*\n* **Ma Pháp:** *thi triển, niệm chú, kích phát (với Ô Ma Pháp), phóng thích.*\n* **Vật chứa kỹ năng (Kỹ Năng Thủy Tinh):** *hấp thu viên thủy tinh, ký khế ước, tri thức tràn thẳng vào đầu.*";
const DOC_00D_SEMANTIC_MD = "# 00d. BẢN RÚT GỌN NGỮ NGHĨA CHO TRỢ LÝ SOI VĂN (BƯỚC 5)\n*(Toàn bộ 48 nhóm từ cấm cơ học của 00d. đã được tách sang Bộ Quét Từ Cấm 0-Token để quét tức thời. AI Bước 5 chỉ tập trung soi các lỗi ngữ nghĩa, cấu trúc đoạn, POV và ranh giới nhận thức dưới đây — đối chiếu 00c. để đề xuất bản sửa chuẩn Tây huyễn.)*\n\n## 1. Xưng hô ngữ cảnh & Vai vế động\n- **AI Lilith:** Luôn gọi Ryan là *\"chủ nhân\"* (tuyệt đối cấm *\"ký chủ\"*); thông báo trong khung `[...]` bắt buộc dùng đơn vị hiện đại (*giờ, phút, giây, mét, độ C*).\n- **Ngôi kể & Đại từ theo phe:** Dùng *\"hắn\"* cho Ryan và nam nhân vật theo POV/tuyến riêng; phe ta, đồng đội, khuân vác và dân thường dùng *\"hắn / người nọ / chiến sĩ / người khuân vác\"* (cấm dùng *\"gã\"* với phe ta/dân thường). *\"Con\"* chỉ dùng cho ma vật (kể cả Goblin), cấm dùng cho dị tộc trí tuệ.\n- **Mật độ từ chỉ vai/ngoại hình:** Cấm lặp *\"lão\"* liên tiếp khi đã sang tuyến riêng nhân vật nam phụ (tối đa 1 lần mỗi 2–3 đoạn trong POV người trẻ); cấm lặp *\"bóng áo [màu]\"* thay tên nhân vật qua nhiều câu liền kề.\n- **Quản gia / Người hầu đối tác:** Gọi chủ nhân của họ là *\"tiểu thư\"*, gọi Ryan là *\"Ryan tiên sinh\"*, gọi người yêu Ryan là *\"phu nhân\"*; Ryan gọi họ là *\"[chức danh + tên] – ngươi\"*.\n\n## 2. Ngữ cảnh Hệ thống năng lượng & Miễn trừ khẩu khí POV Ryan\n- **Thức Hải:** CHỈ có 2 chức năng là chứa Tinh Thần Lực và chứa Ô Ma Pháp — cấm dùng *\"Thức Hải\"* cho chấn động, đau đầu hay áp lực thông thường.\n- **Miễn trừ độc thoại hài POV Ryan:** Cấm slang hiện đại/công sở/FPS trong lời kể trung tính và thoại trang trọng, NHƯNG miễn trừ khẩu ngữ hài bựa đặc trưng (*\"Đậu phộng!\"*, *\"Mẹ nó!\"*, *\"Còn có thiên lý sao?!\"*, *\"ăn không tiêu\"*) khi nằm trong độc thoại nội tâm đúng nhịp hài của Ryan.\n- **Vỏ bọc Linh Hoàn:** Chỉ gọi *\"bánh lương khô dược thảo\"* trước mặt người ngoài; trong lời kể và nội tâm riêng bắt buộc gọi đúng tên (*Tam Vị Linh Hoàn, Thể Lực Hoàn, Ma Lực Hoàn, Tinh Thần Hoàn*).\n\n## 3. Chống tái miêu tả, Nhãn tĩnh, Nội cảm NPC & Câu kết \"Trailer\" (Mục 6)\n- **Tái miêu tả & Nhãn tính cách hồ sơ:** Ngoại hình/màu mắt–tóc/trang phục nhân vật quen chỉ tả lần đầu (cấm tả lại nếu không đổi đồ/rách/dính máu); vũ khí quen bỏ tiền tố (*Ma Đạo Kiếm – Khinh Ảnh* → gọi gọn *Khinh Ảnh*); cấm bốc nguyên nhãn tính cách từ 01. (*thực dụng, bao dung, công minh*) dán vào lời kể.\n- **Nguyên tắc chỉ báo biến động:** Cơ chế, thông số, đặc tính, kỹ năng, tài sản nếu đứng yên không đổi thì CẤM nhắc lại hay thuyết minh; chỉ viết khi có biến động thực tế ngay tại cảnh.\n- **Tính từ trang trí & Động tác đệm:** Cắt tính từ tô vẽ không khí vô nghĩa, cắt từ lén lút thừa (*âm thầm đánh giá, lơ đãng đảo mắt* khi không bị giám sát), cắt động tác đệm cơ học và đuôi giải thích mục đích hiển nhiên (*\"...để ghi nhớ địa hình\"*, *\"...để tìm kẽ hở\"*).\n- **Nội cảm NPC ngoài POV:** Cấm tả cảm giác bên trong cơ thể NPC ngoài POV (*luồng ấm áp trong lồng ngực, mồ hôi lạnh sau lưng, nghẹn hô hấp*) — chỉ tả dấu hiệu nhìn thấy bằng mắt thường.\n- **Nhịp đoạn Mobile & Câu kết:** Cảnh hành động/cơ quan phải tách đoạn thoáng 1–2 câu (cấm dính cục ≥ 4 câu); cấm mở chương lặp lại cuối chương trước; cấm câu kết kiểu *\"trailer\"* (*\"Chuỗi ngày X chính thức bắt đầu\"*, *\"sắp có biến lớn\"*).\n\n## 4. Ranh giới nhận thức người bản địa Terra (Mục 7)\n- Người bản địa Terra KHÔNG biết bảng trạng thái: cấm để NPC bản địa nói *\"cấp 1..5\"*, *\"cơ bản\"*, số *%* dược phẩm hay phân số ma lực (*\"1/6\"*); bản địa dùng 5 bậc thuần thục (*Nhập Môn → Thành Thục → Tinh Thông → Chuyên Gia → Đại Sư*) và gọi thi pháp trực tiếp là *\"niệm chú\"*.";
const DOC_TONE_1_MD = "# **MÔ-ĐUN TÔNG 1 – ĐỜI THƯỜNG & HÀI BỰA**\n\n*Chỉ dùng tài liệu này để bắt nhịp câu, độ mộc gọn và không khí đời thường; không mượn lại tình huống hay lời thoại mẫu sang chương mới.*\n\n## **Nhịp & giọng riêng**\n\n* **Lướt nhanh việc thường, dừng đúng chỗ vui:** Đi đường, mua sắm, tập luyện thường lệ kể thẳng 2–3 câu gọn; chỉ dừng lại tung hứng thoại ở màn mặc cả, trêu mèo/NPC hoặc tương tác dàn nữ chính.\n* **Giọng Ryan tự nhiên, mộc, hơi bựa:** Dùng tự nhiên trợ từ thoại Webnovel (*\"a\", \"nha\", \"đó\", \"này này...\"*), tự giễu ngắn gọn hoặc tính thiệt hơn theo góc nhìn hiện đại (*\"Đậu phộng!\", \"không tiếp tục tiêu hao tế bào não\"*).\n* **Nhịp tấu hài gọn & giữ trọn không khí vui:** Dùng phản ứng lệch pha ngắn, diễn trò mặt dày hoặc nhịp dừng Ryan: \"...\" khi bị Lilith cà khịa ngược; khép cảnh vui gọn gàng, giữ nguyên mạch thoải mái tới cuối cảnh.\n\n# **Văn mẫu chuẩn giọng gốc (100% văn thật — POV Ryan)**\n\n## **Mẫu A: Trêu đùa đời thường & kể lướt gọn (Ch.91)**\n\nCánh cửa vừa hé, một cục lông đen sì đã cọ thẳng vào ống quần hắn, bật ra tiếng \"Meo\" kéo dài. Ryan dừng chân, cúi xuống nhìn đôi mắt vàng rực đang nheo lại đầy vô tội.\nHắn ngồi xổm xuống, đưa tay xoa đầu con mèo đen. Bộ lông ấm áp dụi vào lòng bàn tay, cổ họng nó rền lên tiếng gừ gừ.\n\"Mày đói rồi sao, thế thì nhịn đi.\"\nRyan cười xấu xa, bàn tay trái theo bản năng mò xuống đuôi con mèo. Nhưng chưa chạm tới, hắn kịp phản ứng lại, rút phắt tay trái về, trên mặt hiện lên vẻ trách cứ: \"Tay trái ngươi lại không nghe lời rồi.\"\nCon mèo đen nhìn Ryan biểu diễn, cái đầu nhỏ nghiêng sang một bên, như thể đang thắc mắc con người trước mặt liệu có tỉnh táo không...\nRyan xoa chán chê rồi mặc kệ nó, đứng dậy phủi mông bỏ đi, mặc con mèo uể oải liếm móng bên bậc thềm.\nSống ở đây những ngày này, ma quỷ chẳng thấy bóng dáng, chỉ thấy tên này đêm hôm leo mái rình chuột tạo tiếng động. Không những thế còn chui vào nhà bằng cửa sổ, làm rơi đồ vật.\nDân trấn cứ thế đồn ngôi nhà có ma, hắn cũng không biết nói gì cho phải.\n\n## **Mẫu B: Tung hứng cùng nữ chính & lập đội (Ch.92)**\n\nRyan khoanh tay liếc sang Alia. Đặt tên gì cho đỡ phèn bây giờ?\n\"Hắc Ưng hay Bạch Lang? Nghe hơi đại trà, ra đường khéo đụng hàng.\"\n\"Ảnh Lang đi.\" Alia hơi suy tư một chút rồi nói.\n\"Nghe được đấy chứ.\" Ryan gật đầu tán thưởng, cầm bút ký tên rồi đẩy tờ giấy sang cho Alia.\nMia đóng dấu, thế là thành lập tiểu đội xong xuôi.\n…\n\"Ryan, ngươi muốn làm nhiệm vụ một mình sao?\"\nMia khoanh tay trước ngực, lỗ tai dựng thẳng, nhìn chằm chằm hắn, sắc mặt nghiêm túc: \"Ngươi không được đi một mình, nếu không ta sẽ nói với Julia tỷ tỷ!\"\n\"Được rồi được rồi, không đi thì không đi.\" Ryan bất đắc dĩ thoả hiệp.\nKhông có cách nào, 'nũng nịu đại pháp' với 'khóc chi đại pháp' quá mạnh, hắn có chút ăn không tiêu.\n\n## **Mẫu C: Màn cà khịa ngắn với Lilith (Ch.92)**\n\nKhoan đã! Sở Trường?!\nĐây chẳng lẽ là tính năng mới?\n[Không phải tính năng mới đâu chủ nhân, là do Cơ Sở Cung Thuật của ngươi đột phá cấp 4 đó.]\nLilith trực tiếp giải đáp thắc mắc cho hắn.\nRyan liếc chùm sáng đang bay qua bay lại trước mặt.\nAi hỏi?\nDù ngươi có thể đọc được suy nghĩ của ta, nhưng ngươi cũng nên làm bộ một chút nha.\n[Chủ nhân muốn ta làm bộ sao?]\n\"Tùy ngươi.\"\nKhông tiếp tục để ý tới Lilith, Ryan xoa cằm suy tư.\nVậy kỹ năng đạt cấp 4 là sẽ mở khoá sở trường ư? Là do ta đặc thù hay người ở thế giới này cũng có?\nHắn nhìn Lilith, nháy nháy mắt, nhưng Lilith không phản ứng chút nào.\nRyan: \"...\"\n\"Đi ra giải đáp thắc mắc.\"\n[Là chủ nhân muốn ta làm bộ mà.]\nLilith mặc dù không có mặt, nhưng hắn có thể cảm nhận được nàng đang giang tay tỏ vẻ vô tội.\n\"Được rồi, ta sai rồi, được chưa.\" Mặt Ryan đen lên.\n\n## **Mẫu D: Lướt nhanh đời thường & bữa tối tung hứng (Ch.134 — Giọng mới chuẩn nhất)**\n\nVề đến nhà, cả ba bắt đầu tu luyện, ngoại trừ Hô Hấp Pháp và Minh Tưởng Pháp, hôm nay họ chủ yếu luyện tập phối hợp. Vì là lần đầu tiên nên Mia và Julia hơi luống cuống tay chân khi Ryan ra lệnh, bất quá hai nàng thích ứng rất nhanh, chẳng mấy chốc đã có thể phối hợp nhịp nhàng. Không biết trôi qua bao lâu, đến khi cả ba mồ hôi nhễ nhãi, buổi luyện tập cũng chính thức khép lại.\n…\nMia híp mắt húp ngụm súp, chợt chống cằm, đôi mắt lém lỉnh đảo qua Ryan. Nàng cố ý kéo dài giọng: \"Nghe nói hôm Vivian tỷ tỷ được thả, ai đó đã chạy tới đứng chờ từ đời nào rồi.\"\nThìa trên tay Ryan dừng lại. Hắn ho một tiếng, làm bộ thản nhiên nói: \"Vivian dù sao cũng là đối tác làm ăn quan trọng a, ta ra đón không phải rất bình thường.\"\n\"Đối tác làm ăn nha~\" Mia cười hì hì, lay vai Julia: \"Julia tỷ tỷ, lý do này ngươi tin nổi không?\"\nJulia lườm Ryan một cái, khẽ hừ: \"Ta đương nhiên tin rồi, Vivian tỷ tỷ vừa xinh đẹp lại còn tốt bụng, đổi lại là ta cũng sẽ chờ như vậy thôi.\"\nHai nàng kẻ tung người hứng, khiến Ryan mặt mũi tràn đầy bất đắc dĩ, cố gắng vãn hồi lại một chút uy tín.\n\"Này này, ta nói thật mà...\"\nMia và Julia hiển nhiên không tin, mặc kệ lời biện hộ của hắn, tiếp tục trò chuyện vui vẻ.\n\n## **Mẫu E: Khoảng lặng tung hứng ngắn giữa hành trình (Ch.136)**\n\n\"Julia, sang giúp họ một chút đi.\" Ryan nói khẽ, vừa đủ để hai nàng nghe.\nJulia nhìn hắn, ánh mắt loé lên vẻ nghi hoặc.\nRyan biết nàng nghĩ cái gì, bất đắc dĩ nói: \"Chúng ta hiện tại xem như châu chấu trên một sợi dây thừng, lát nữa có chiến đấu, thiếu ba người họ sẽ giảm lực chiến bên ta a.\"\nJulia bừng tỉnh đại ngộ, thè lưỡi: \"Hì hì, ta còn tưởng ngươi tốt bụng nữa nha.\"\nMia ở một bên che miệng cười khẽ. Ryan trợn trắng mắt.\nLời này là có ý gì? Hắn vốn là người tốt nha!";
const DOC_TONE_2_MD = "# **MÔ-ĐUN TÔNG 2 – CHẾ TẠO & SUY LUẬN**\n\n*Chỉ dùng tài liệu này để bắt nhịp thao tác gọn gàng và khẩu khí suy luận thực dụng; không mượn lại công thức hay lời thoại mẫu sang chương mới.*\n\n## **Nhịp & giọng riêng**\n\n* **Trình tự chế tạo chặt & mộc:** Đi thẳng theo mạch *Chuẩn bị đồ/nguyên liệu → Thao tác đo đạc & kiểm soát biến đổi vật lý → Thành phẩm*. Dùng từ ngữ dị giới mộc mạc.\n* **Suy luận thực tế của Ryan:** Cân thiệt–hơn trực diện trong 2–3 câu ngắn gọn có khẩu khí đời thường (*\"Cược một phen, xe đạp biến mô tô!\"*); giữ nghi vấn vừa tầm hiểu biết hiện tại, chuyển sang giọng điềm tĩnh khi gặp chuyện nghiêm túc.\n* **Lilith & tu luyện công pháp:** Mang giả thuyết thử nghiệm kèm tiêu hao thực tế rồi bất ngờ khi thành công; lúc luyện công pháp mới tả gọn bước hình dung, quá trình thử–sai kèm ví von đời thường (*kéo xà / kéo tạ tinh thần*) rồi dừng khi chạm ngưỡng an toàn.\n\n## **Văn mẫu chuẩn giọng gốc (100% văn thật — POV Ryan)**\n\n### **Mẫu A: Thao tác luyện dược gọn gàng, rõ từng khâu (Ch.91)**\n\nVề tới nhà, Ryan mang đồ vào gian bếp, tráng qua nước rồi xếp lên bàn gỗ. Hắn lấy hộp gỗ niêm phong chứa Troll Chi Tâm, đặt ngay cạnh cuộn phối phương và bốn loại thảo dược phụ trợ.\nHắn hít sâu một hơi, mở nắp hộp gỗ, lấy viên Troll Chi Tâm ra.\nRyan cầm dao luyện kim, cắt bỏ lớp màng gân dai bên ngoài Troll Chi Tâm, sau đó tách phần lõi mô thịt đỏ sẫm giàu sinh lực nhất, đặt lên đĩa.\nQuay sang chiếc cối đá xám mới mua, hắn cân đo bốn loại thảo dược phụ trợ theo đúng thứ tự và tỉ lệ trong phối phương.\nTiếng chày đá nện đều, từng loại thảo dược hóa thành bột mịn và dịch, chia riêng thành bốn phần.\nLửa trong bếp củi bùng lên, hơi nóng lan khắp đáy vạc đồng. Ryan châm nước sạch vào vạc, chờ mặt nước lăn tăn sủi bọt thả bốn phần phụ dược vào đun.\n\"Lilith, Thu Thập Dữ Liệu nhiệt độ.\"\nLilith lơ lửng trên miệng vạc: [Nhiệt độ vạc: 88 độ C. Dung dịch nền đã trung hòa hoàn toàn, đủ để tiếp nhận chủ dược.]\nRyan bỏ toàn bộ phần mô Troll Chi Tâm đã sơ chế vào vạc. Bọt khí sôi mạnh, mùi thảo mộc hòa lẫn mùi tanh bốc lên.\nKhâu dễ thất bại nhất đã tới. Ryan rút bớt hai thanh củi cho lửa dịu xuống, tay phải cầm muôi khuấy một chiều.\nDưới lớp hơi nước mỏng, sắc đục trong vạc dần tan biến. Chất lỏng sánh lại theo từng vòng khuấy, êm ru vượt qua ngưỡng tách lớp. Vạc truyền nhiệt đều tăm tắp, đỡ phải căn chỉnh đau đầu như đồ cũ.\nMười lăm phút sau, dung dịch cô đặc rút xuống chỉ còn một phần nhỏ, chuyển hẳn sang sắc đỏ nhạt trong suốt. Ryan nhấc vạc đồng khỏi bếp đặt lên tấm gỗ lót, dựng phễu lọc sắt trên miệng bình thủy tinh.\nHắn nghiêng vạc, chắt từng dòng chất lỏng qua lớp lưới lọc để giữ lại tạp chất. Giọt thuốc cuối cùng rơi xuống: Troll Chi Tâm cùng bốn loại phụ dược chỉ luyện ra đúng một bình Tái Sinh Dược Tề màu đỏ nhạt.\nRyan ấn nút bần đậy miệng bình, giơ lên soi. Chất lỏng sóng sánh, hơi ấm truyền qua lớp thủy tinh vào lòng bàn tay.\n\n### **Mẫu B: Suy luận thực dụng & tính toán chi phí – rủi ro (Ch.92)**\n\nHiện tại vấn đề lớn nhất chính là trở thành Chức Nghiệp Giả.\nThế giới này ngày càng trở nên bất ổn. Ngoài kia thì chiến tranh giữa các Đế Quốc, ở đây thì có nguy cơ xuất hiện thú triều.\nTrong đầu Ryan hiện lên phương pháp chuyển chức Ảnh Kiếm Sĩ.\nHắn từng kiểm tra danh sách ở Công Hội, không có ghi chép nào về chức nghiệp này.\nKhông tài liệu, mạnh yếu mù tịt, lại đòi Cơ Sở Kiếm Thuật cấp bốn, đồng nghĩa phải học kiếm lại từ con số không.\nTính bài toán chi phí thời gian, vụ này rủi ro chẳng hề nhỏ.\nNhưng đây chính là phần thưởng của Bí Cảnh.\nTỉ lệ chức nghiệp hiếm cực cao. Vả lại ban đầu hắn chọn cung chỉ vì thân thể quá yếu, sợ xáp lá cà là mất mạng.\nNay thuộc tính đã dư sức cận chiến, còn gì phải ngại?\nRyan giơ hai bàn tay lên, siết chặt rồi lẩm bẩm: \"Cược một phen, xe đạp biến mô tô!\"\n\n*\n\n### **Mẫu C: Giải cơ quan & phối hợp tổ đội thoáng nhịp (Ch.137 — Giọng mới chuẩn nhất)**\n\n\"Không có lỗ khóa, cũng chẳng có cần gạt.\" Ryan nheo mắt nhìn những mạch trận đứt quãng chạy từ chân tường ra giữa phòng, nơi đặt lác đác vài Khối Đá vuông khắc hoa văn tương tự.\nHắn bước lên hai bước, đi chậm một vòng qua các khối đá, cúi thấp người rồi gọi Lilith: \"Lilith, Thu Thập Dữ Liệu toàn bộ hoa văn quanh đây, sau đó Phân Tích điểm đứt.\"\n[Đã hoàn tất Thu Thập và Phân Tích Dữ Liệu. Phát hiện ba mạch trận đều bị ngắt tại khối đá vuông nằm lệch bên phải. Khối đá này đang xoay lệch góc chín mươi độ so với nền, có dấu hiệu dẫn Ma Lực kích hoạt.]\nRyan đứng dậy. Hắn bước tới khối đá đó, đặt hai tay lên mặt đá rồi điều động Ma Lực từ Đan Điền truyền vào.\nVừa có Ma Lực mồi, khối đá nặng cả trăm cân liền nhẹ bẫng đi, dễ dàng trượt theo rãnh ngầm khi Ryan xoay nó một góc vuông. Tiếng khớp đá ăn vào nhau vang lên dứt khoát. Luồng ánh sáng nhạt chạy dọc mạch trận, nối liền ba đoạn đứt, đổ dồn về bức tường phía trước.\nẦm!\nPhiến tường đá dày từ từ trượt sang một bên, để lộ hành lang tối dẫn sâu vào bên trong.\n…\n\"Trường năng lượng nhiễu loạn tinh thần, cẩn thận!\" Alden cảnh báo.\nNgay khoảnh khắc đó, Julia tiến lên nửa bước đứng sát sau lưng Ryan và Mia. Nàng nâng hai tay lên trước ngực. Một tầng Thánh Quang tản ra, lan rộng bao phủ cả ba người lẫn hàng đầu nhóm phía sau. Cơn choáng váng trong đầu Ryan tan biến gần hết, tầm nhìn rõ ràng trở lại.\n\"Ta giữ được, ngươi cứ xem mạch trận đi.\" Julia hạ giọng nói.\n\"Được.\" Ryan gật đầu, bước nhanh tới khu vực đặt các Khối Đá trung tâm. Hắn men dọc từng cụm từ các góc vào giữa, soi sát từng nút: \"Lilith, Thu Thập toàn bộ sơ đồ mạch ta vừa đi qua. Phân Tích quy luật nối rồi Suy Luận trình tự chỉnh ít bước nhất.\"\n[Đang Thu Thập Dữ Liệu... Hoàn tất. Đang Phân Tích cấu trúc mạch kép... Hoàn tất. Đang Suy Luận lộ trình tối ưu.]\nMồ hôi rịn nhẹ trên trán Ryan. Đại sảnh này phức tạp hơn phòng đầu nhiều, Tinh Thần Lực tiêu hao rõ rệt.\n…\nĐôi tai Mia dựng thẳng lên, tập trung lắng nghe động tĩnh dưới sàn.\n\"Ryan, nhảy sang trái ngay!\" Mia hô lớn.\nRyan không chần chờ. Ngay khi vừa xoay xong khối đá Đông Nam vào đúng khớp, hắn lập tức nhảy sang trái.\nRầm!\nHai phiến đá chỗ hắn vừa đứng bất ngờ sập xuống một nửa, để lộ khe tối sâu hoắm rồi đóng sập lại sau hai giây.\n\n### **Mẫu D: Chia chiến lợi phẩm gọn, bỏ khách sáo & suy luận nhanh (Ch.139 — Giọng mới chuẩn nhất)**\n\nHắn vươn tay cầm cuộn da thú lên, mở ra đọc thử. Trên da ghi bằng ngôn ngữ thông dụng: Toái Tinh Hô Hấp Pháp, một bộ Hô Hấp Pháp bậc sáu, không chuyên bất cứ thuộc tính nào.\nMắt Ryan lập tức sáng lên. Lúc này hắn vẫn đang dùng bộ Hô Hấp Pháp rẻ tiền mua từ Bán Nguyệt Trấn. Hắn vốn đã sớm muốn đổi, chỉ là chưa có cơ hội. Hôm nay lại gặp được Toái Tinh Hô Hấp Pháp, không phải thiên ý thì là cái gì?\nRyan không do dự thu lại cuộn da thú, tiện tay cầm lên chiếc hộp gỗ đựng ba lọ chất lỏng xanh nhạt bên cạnh.\n\"Ngươi bỏ qua vũ khí thật sao?\" Alden đứng bên cạnh khẽ nhướng mày, nhìn hai món đồ trên tay Ryan: \"Thanh đao kia ít nhất cũng Trung cấp ma cụ, đổi ra kim tệ không dưới ba con số đâu.\"\n\"Ta có vũ khí rồi, không cần đổi.\" Ryan khẽ lắc đầu, giơ cuộn da thú và hộp gỗ lên: \"Ta lấy hai vật này, mấy con dao khắc với tập đồ phổ kia, các vị không phiền chứ?\"\nGarrick gật đầu: \"Không có vấn đề.\"\nNhững người khác cũng không có ý kiến, dù sao tập đồ phổ hay dao khắc họ cũng không dùng tới.";
const DOC_TONE_3_MD = "# **MÔ-ĐUN TÔNG 3 – CHIẾN ĐẤU & SINH TỬ**\n\n*Chỉ dùng tài liệu này để bắt nhịp câu ngắn, động từ mạnh và độ dứt khoát khi giao chiến; không mượn lại chi tiết đánh nhau hay lời thoại mẫu sang chương mới.*\n\n## **Nhịp & giọng riêng**\n\n* **Thoáng mắt & dứt khoát:** Tách đoạn gọn 1–2 câu, ưu tiên câu ngắn 4–12 từ đan xen câu 1 dòng chốt đòn. Chỉ tả động tác, vị trí, tín hiệu vật lý và kết quả; kỹ năng quen gọi thẳng tên, gộp gọn thao tác đổi vũ khí.\n* **Giọng Ryan & AI đồng hành:** Ryan giữ đầu lạnh, nhìn thẳng sơ hở và tính nước phối hợp; độc thoại biến cố ngắn gắt đời thường. AI đồng hành báo tối đa 2 câu thẳng kết luận, giữ nghiêm túc.\n* **Tiếng động & chốt trận gọn:** Tách dòng riêng cho từ tượng thanh chốt đòn (*Vút!, Phập!, Keng!, Rắc!, Xèo!, Ầm!*) tối đa 3–4 lần/cảnh đúng chỗ trúng đích. Sau trận chỉ giữ 1 người đổi thái độ gọn gàng rồi chuyển nhịp ngay.\n\n## **Văn mẫu chuẩn giọng gốc (100% văn thật — POV Ryan)**\n\n### **Mẫu A: Chiến đấu thực chiến gọn gàng, phối hợp đồng đội (Ch.92)**\n\nMùi chua gắt xộc vào mũi ngay khi hai người bước vào đoạn đường hầm hẹp đầy vệt dịch ăn mòn.\nRyan cắm bó đuốc xuống khe đá. Giữa khoang khai thác rộng, một khối nhầy xanh đục to gấp đôi chiếc xe bò đang phập phồng chắn kín lối đi.\nTo hơn hẳn mô tả trên tờ ủy thác.\n\"Để ta lên trước.\" Alia ném bó đuốc xuống nền đá, tay phải rút kiếm lao tới.\nMũi kiếm vạch một đường vòng cung, đập vào khối nhầy.\nLưỡi kiếm lún sâu nửa thước rồi bật ngược lại, chỉ tạo thành một vết thương nhỏ. Thân nhầy rung bần bật, phun ra hàng loạt tia dịch xanh đặc quánh.\nXèo!\nVài giọt văng trúng vạt áo ngoài của Alia bốc khói trắng, ăn mòn thủng mấy lỗ nhỏ.\nAlia nhanh chóng lùi lại.\nRyan đứng ở phía xa thấy rõ ràng, trong thân thể con slime có một hạt nhân cỡ nắm tay đang di chuyển lung tung ở bên trong, lúc thì sang trái, lúc thì sang phải.\nDựa theo mô tả, đây chính là điểm yếu của nó!\nHắn rút liền ba mũi tên, kéo dây, nhắm chuẩn mục tiêu. Mũi tên xé gió lao đi, đáng tiếc chỉ cắm vào người con quái, không trúng hạt nhân.\nLần nữa!\nRyan kéo căng dây cung, rót ma lực vào mũi tên, bắn liên tiếp hai phát.\nHai chi Cường Lực Tiễn nối đuôi nhau xé toạc lớp màng nhầy dày đặc.\nDịch xanh nổ tung, nhưng chỉ sượt qua rìa hạt nhân.\nCon Slime kịp đẩy lõi trượt sâu xuống đáy, cuộn sóng nhầy cao quá đầu người đổ ập vào góc đá, vây kín đường lui của Alia.\n\"Dùng kỹ năng đi!\" Ryan hô, dồn tiếp ma lực vào mũi tên thứ sáu.\nAlia xoay cổ tay phải vung ra Phong Kiếm, luồng kiếm phong xé toạc một phần thân của slime, khiến phạm vi dịch chuyển của hạt nhân bị thu hẹp.\nRyan nhắm chuẩn thời cơ. Ngón tay buông dây.\nVút!\nMũi tên nháy mắt xuyên thủng hạt nhân, chỉ nghe một tiếng 'rắc!' vang lên, hạt nhân lập tức vỡ vụn thành nhiều mảnh. Cả con slime mềm oặt ra, biến thành một đống bầy nhầy.\n\n### **Mẫu B: Cao trào Boss sinh tử & dứt điểm (Ch.76)**\n\nRyan rút sạch chỗ ma lực ít ỏi cuối cùng, dồn hết vào mũi tên thứ ba, hạ thấp góc ngắm từ dưới lên.\n\"Cường Lực Tiễn!\"\nVệt sáng đen lao thẳng vào khoang miệng đang mở toang, xuyên qua vòm họng cắm sâu vào sọ não. Tiếng gầm tắt lịm. Thân xác khổng lồ cứng đờ một giây rồi đổ ầm xuống nền đá, nằm im lìm.\n\n### **Mẫu C: Phục kích ngắn gọn & chốt trận không rườm rà (Ch.135 — Giọng mới chuẩn nhất)**\n\n\"Lùi lại! Trên đầu có ma vật!\" Mia hô lớn, không kịp giải thích liền túm vai người khuân vác bên cạnh, giật mạnh ra sau.\nĐám khuân vác giật bắn mình, theo phản xạ vứt luôn gánh hàng, nháo nhào lùi lại.\nChớp mắt sau, khoảng tối ngay phía trên đầu họ chợt xuất hiện hàng chục bóng đen to cỡ chậu rửa mặt, nhào xuống đúng khoảng trống tổ hậu cần vừa đứng, tám cái chân đầy gai nhọn nện xuống nền đá lách cách.\nHắc Ảnh Tri Chu!\nCon đầu đàn to gấp rưỡi đồng loại vừa chạm đất đã bật lên, đôi càng mang theo độc tố bổ thẳng về phía Mia và người khuân vác vừa ngã ngồi xuống đất.\nRyan lập tức kích hoạt Tật Ảnh Bộ. Nháy mắt đã chắn ngang trước mặt Mia, tay phải rút Khinh Ảnh gia trì Ám Nhận chém ngược lên.\nPhập!\nLưỡi kiếm chém đứt phăng hai chân trước con đầu đàn, lực đạo mạnh mẽ hất nó đập thẳng vào vách đá.\nBầy nhện còn lại bị kích động, đồng loạt há miệng phun ra hàng loạt tia tơ đen về phía tổ hậu cần đang rối loạn.\nJulia đứng lệch phía sau đã sớm phản ứng, niệm chú dựng lên Thánh Quang Thuẫn chắn trước mặt đám người.\nXèo!\nĐám tơ độc đập vào màn chắn ánh sáng rồi rơi lả tả xuống nền đá, một sợi cũng không xuyên được.\n…\nTorin chống đại kiếm xuống nền đá, nhìn khoảng tối phía trên rồi quay sang nhìn Mia. Vẻ khinh thường lúc sáng trên gương mặt hắn hoàn toàn biến mất.\n\"Tiểu cô nương, ngươi tinh mắt thật đấy.\" Torin nhịn không được cảm thán: \"Không có tiếng hô vừa rồi, đám người này ít nhất cũng chết phân nửa.\"\nMia cười cười, cũng không đáp lời. Torin nhớ tới lời nói trước đó của mình, trong lòng có chút xấu hổ.\n\n### **Mẫu D: Đánh Trùm tốc độ cao, pha hài bựa & gói gọn thao tác lặp (Ch.138 — Giọng mới chuẩn nhất)**\n\nCả ba lập tức tản ra, cùng lúc đó, Mia cũng lấy ra viên Thể Lực Hoàn cuối cùng, ném về phía Ryan: \"Ryan, bắt lấy!\"\nHai mắt Ryan sáng lên, hắn không dùng tay bắt mà trực tiếp há mồm, Thể Lực Hoàn giống như đậu phộng, bay vào miệng hắn rồi trực tiếp bị nuốt xuống. Mặc dù dược lực đã biến mất khá nhiều, nhưng vẫn giúp hắn hồi lại một chút thể lực.\n…\n\"Thánh Quang Tiễn!\"\nTrước người nàng hình thành một mũi tên ánh sáng, ngay giây sau đã xé gió bay đi, đâm thẳng vào hốc mắt của Khôi Lỗi rồi nổ tung, toả ra ánh sáng chói mắt khiến con Khôi Lỗi tạm thời bị mù, nó nổi điên vung vẫy nắm đấm, những nơi đi qua, vạn vật tránh lui.\nRyan không bỏ lỡ cơ hội này. Hắn điều động ma lực phủ lên lưỡi kiếm, Khinh Ảnh mang theo Ám Nhận gia trì bổ mạnh xuống mạch trận.\nRắc!\nLưỡi kiếm dễ dàng xuyên qua nền đá như cắt đậu hũ, mắt trận thứ nhất trực tiếp nổ tung. Khôi Lỗi vừa thoát khỏi cơn chói mắt liền như bị điên lao ầm ầm về phía hắn.\nĐậu phộng!\nRyan trợn tròn mắt, hắn không dám cứng chọi cứng mà đợi nó đến khoảng cách nhất định rồi sử dụng Tật Ảnh Bộ né sang một bên.\nKhôi Lỗi đá mất phanh tông thẳng vào tường, phát ra âm thanh đinh tai nhức óc, cả đại sảnh rung lên một cái.\nMẹ nó, giờ ta mới hiểu cảm giác khi đối diện với xe tải-chan a, thật mẹ nó doạ người!\nRyan không dám dừng lại, trực tiếp chạy đến vị trí mạch trận tiếp theo. Vẫn là công thức cũ, hắn thành công phá vỡ mạch trận thứ hai.";
const DOC_TONE_4_MD = "# **MÔ-ĐUN TÔNG 4 – TÌNH CẢM TINH TẾ**\n\n*Chỉ dùng tài liệu này để bắt nhịp cảm xúc trực diện, sự tếu táo tự nhiên của Ryan và phản ứng sinh động của nữ chính; không mượn lại tình huống hay lời thoại mẫu sang chương mới.*\n\n## **Nhịp & giọng riêng**\n\n* **Trực diện & gọn:** Ưu tiên ánh mắt, biểu cảm, khoảng cách cơ thể và hành động dứt khoát; chạm cảm xúc đúng điểm rồi chuyển nhịp gọn.\n* **Đúng cấp độ quan hệ:** Với nữ chính đã là người của Ryan (Julia, Mia, Alia), tương tác thân mật tự nhiên, chủ động ôm hôn hoặc trêu chọc thoải mái. Với nữ chính chưa thân khi ở tình huống gần bất đắc dĩ, giữ phản ứng cơ thể thật của Ryan và nét lúng túng đời thường, giữ nguyên dư vị ngượng ấy lúc khép cảnh.\n* **Chất riêng của Ryan:** Thẳng thắn, hơi \"hư\", kiên nhẫn; khi bị ghen nhẹ thì tự biện hộ mặt dày hài bựa rồi chủ động dỗ ngọt, trêu ngược lại.\n\n# **Văn mẫu chuẩn giọng gốc (100% văn thật)**\n\n## **Mẫu A: POV Ryan — Trực diện, tếu táo & thân mật dứt khoát (Ch.91)**\n\nRyan ôm nàng, bàn tay vuốt ve sau lưng, ghé sát tai nàng nói nhỏ: \"Đau thì cứ kêu ra, đừng nhịn nữa.\"\nThân thể Alia cứng đờ rồi mềm xuống. Nàng vòng tay ôm lấy Ryan, vùi mặt vào cổ hắn. Hàm răng cắn phập lên bả vai.\nCơn đau nhói khiến Ryan hít sâu một hơi.\nĐậu phộng, ta bảo ngươi kêu chứ đâu có bảo cắn ta?\n…\n\"Xong rồi.\" Ryan thở phào một hơi, đang định đỡ Alia ngồi xuống ghế. Vừa liếc mắt nhìn qua, hắn liền ngẩn người.\nLớp vải mỏng ướt đẫm mồ hôi dính sát lấy da thịt Alia, để lộ rõ mồn một chiếc yếm màu hồng bên trong, da thịt trắng nõn như ẩn như hiện.\nRyan trợn tròn mắt, nhất thời quên mất định làm gì.\nAlia vừa hoàn hồn, bắt gặp ánh nhìn thẳng tuột kia liền nghi hoặc cúi đầu xuống. Ngay lập tức, mặt nàng đỏ bừng từ tai lan xuống tận cổ.\nNàng vội vàng rời khỏi người Ryan, dùng cả hai tay che trước ngực, quên luôn cánh tay phải mới mọc lại. \"Ngươi... ngươi còn nhìn cái gì nữa?\"\nGiọng nàng nhỏ và run, chẳng còn lấy nửa phần lạnh nhạt trước đó.\nRyan chẳng những không quay đi, mà còn nhếch môi cười: \"Thấy cánh tay mới cử động linh hoạt quá nên mừng giùm thôi. Với lại, màu hồng hợp với ngươi lắm.\"\nAlia trừng hắn một cái chẳng có chút lực uy hiếp nào, rồi chạy vào phòng trong, đóng sập cửa.\n…\nAlia cầm hộp thuốc và tấm khăn sạch bước lại gần, kéo vạt áo giúp Ryan cởi ra. Lớp vải vừa rời khỏi vai, thân hình săn chắc của hắn lộ ra ngay trước mắt nàng.\n\"Ực...\" Vành tai Alia ửng đỏ, nhịn không được nuốt một ngụm nước bọt.\nÁnh mắt Ryan tràn đầy cổ quái nhìn nàng.\nAlia giả vờ không thấy cái nhìn của hắn. Nàng nhẹ tay lau sạch vệt máu quanh dấu răng, rồi rắc thuốc bột lên vết thương trên vai hắn.\nNhìn gương mặt tuyệt mỹ của Alia gần trong gang tấc, Ryan nhịn không được cúi xuống, hôn thẳng lên đôi môi hé mở kia.\nCơ thể Alia cứng đờ nháy mắt, nhưng chẳng hề né tránh. Nàng vòng tay choàng lấy cổ hắn, chủ động đáp lại. Màn bôi thuốc biến thành một nụ hôn sâu, kéo dài đến khi nàng hụt hơi, đẩy nhẹ ngực hắn ra, mắt vương một tầng hơi nước.\nNhìn đôi môi đỏ mọng trước mặt, bàn tay Ryan trượt xuống vòng eo, định tiến thêm một bước.\nBàn tay nàng chặn lại trước ngực hắn. Ánh mắt Alia thoáng hiện lên một tia phức tạp, nhưng rất nhanh đã bị nàng giấu đi, đưa tay vén tóc: \"Hôm nay ta hơi mệt. Ngươi về nghỉ trước đi.\"\nRyan không hề khó chịu. Với nữ nhân của mình, hắn có thừa kiên nhẫn. Hắn gật đầu, cầm áo mặc lại: \"Được, ngươi nghỉ sớm đi.\"\nBước tới ngưỡng cửa, Ryan dừng lại. Hắn xoay người nhìn thẳng vào mắt nàng: \"Ta định thành lập tiểu đội, ngươi sẽ gia nhập sao?\"\nAlia gật đầu ngay, mỉm cười: \"Tính cả ta.\"\n\n## **Mẫu B: POV nữ chính — Dịu dàng pha lệch pha nhẹ (Ch.77 — Alia POV)**\n\nRyan cầm xiên cá chín vàng tiến lại gần. Alia dừng tay một nhịp, đưa tay trái ra đón. Vốn thuận tay phải, nay vừa mất cánh tay ấy, mấy ngón tay trái chạm vào que gỗ liền lóng ngóng làm xiên cá nghiêng hẳn đi, suýt rơi xuống đất.\nRyan nhanh tay giữ lấy que gỗ, rút ngược về: \"Để ta.\"\nKhông đợi nàng phản đối, hắn ngồi xếp bằng trước mặt, kiên nhẫn gỡ sạch từng chiếc xương nhỏ, xé thịt cá thành miếng vừa ăn rồi đưa tới bên miệng nàng.\n…\nNgón tay Alia siết nhẹ vạt áo. Nàng nghiêng đầu nhìn gương mặt hắn trong gang tấc, môi mấp máy định lên tiếng.\n\"Khò... khò...\"\nNgay bên cạnh, Ryan đã ngủ ngon lành từ lúc nào, đầu nghiêng tựa gần vai nàng. Nét dịu dàng trên mặt Alia vỡ vụn.\nTên này nằm sát một đại mỹ nữ như nàng vậy mà cũng lăn ra ngủ được sao?\n\n## **Mẫu C: Bị ghen nhẹ, tự biện hộ mặt dày & tái ngộ nữ chính sắc sảo (Ch.113 & Ch.133)**\n\nBắt gặp ánh mắt của Julia, Ryan không khỏi chột dạ ho nhẹ một tiếng. Nhưng hắn chợt phản ứng lại.\nKhoan! Ta chột dạ quái gì? Rõ ràng ta không làm gì hết a!\nNghĩ đến đây, Ryan thản nhiên bước tới...\n\"Đối tác làm ăn ư?\" Julia chu môi, vẩy vài giọt nước lên mặt hắn. \"Lúc ăn cơm mắt của ngươi sắp dán luôn lên người tiểu thư Vivian rồi kìa.\"\nCái này có thể trách ta sao? Đó rõ ràng là do mắt ta không nghe lời!\n…\nNàng đẩy nhẹ hắn ra: \"Thôi, mau về phòng ngủ sớm đi. Sáng mai ngươi còn phải ra Công Hội nữa đấy.\"\n\"Ngủ gì mà ngủ.\" Ryan cười xấu xa, bàn tay hướng xuống dưới vỗ cái bốp, sóng cả mãnh liệt: \"Tiếp chiêu!\"\nJulia kinh hô một tiếng, chưa kịp phản ứng đã bị Ryan ôm công chúa, chạy thẳng vào phòng ngủ.\n…\nÁnh mắt Vivian lập tức bắt gặp bóng dáng Ryan, bước chân nàng khựng lại nửa nhịp, khóe môi bất giác khẽ nhếch lên.\n\"Ngươi thậm chí còn béo lên.\" Khóe miệng Vivian co giật.\n\"Sợ có người vừa ra khỏi cửa lại chẳng thấy ai đón.\"\nVivian liếc xuống quản gia Walter đang vẫy tay. Không, thực ra vẫn có người đón ta a!";

const CH135_DRAFT = "\"Lùi lại! Trên đầu có ma vật!\" Mia hô lớn, không kịp giải thích liền túm vai người khuân vác bên cạnh, giật mạnh ra sau.\n\nĐám khuân vác giật bắn mình, theo phản xạ vứt luôn gánh hàng, nháo nhào lùi lại.\n\nChớp mắt sau, khoảng tối ngay phía trên đầu họ chợt xuất hiện hàng chục bóng đen to cỡ chậu rửa mặt, nhào xuống đúng khoảng trống tổ hậu cần vừa đứng, tám cái chân đầy gai nhọn nện xuống nền đá lách cách.\n\nHắc Ảnh Tri Chu!\n\nCon đầu đàn to gấp rưỡi đồng loại vừa chạm đất đã bật lên, đôi càng mang theo độc tố bổ thẳng về phía Mia và người khuân vác vừa ngã ngồi xuống đất.\n\nRyan lập tức kích hoạt Tật Ảnh Bộ. Nháy mắt đã chắn ngang trước mặt Mia, tay phải rút Khinh Ảnh gia trì Ám Nhận chém ngược lên.\n\nPhập!\n\nLưỡi kiếm chém đứt phăng hai chân trước con đầu đàn, lực đạo mạnh mẽ hất nó đập thẳng vào vách đá.\n\nBầy nhện còn lại bị kích động, đồng loạt há miệng phun ra hàng loạt tia tơ đen về phía tổ hậu cần đang rối loạn.\n\nJulia đứng lệch phía sau đã sớm phản ứng, niệm chú dựng lên Thánh Quang Thuẫn chắn trước mặt đám người.\n\nXèo!\n\nĐám tơ độc đập vào màn chắn ánh sáng rồi rơi lả tả xuống nền đá, một sợi cũng không xuyên được.\n\nTorin chống đại kiếm xuống nền đá, nhìn khoảng tối phía trên rồi quay sang nhìn Mia. Vẻ khinh thường lúc sáng trên gương mặt hắn hoàn toàn biến mất.\n\n\"Tiểu thư này tinh mắt thật đấy.\" Torin nhịn không được cảm thán: \"Không có tiếng hô vừa rồi, đám người này ít nhất cũng chết phân nửa.\"";
const CH136_DRAFT = "Tại khoảng trống ẩm lạnh tầng ba mươi, cả đoàn dừng chân nghỉ lấy hơi. Mia mở túi da chia mấy viên Tam Vị Linh Hoàn đã nhạt hơn nửa dược lực sau gần bốn canh giờ hành quân, chỉ giữ lại viên cuối cùng cất sát bên người.\n\nRyan nhìn viên linh hoàn trong lòng bàn tay, thầm ghi nhớ chuyện sau chuyến này nhất định phải tìm cách chế hộp giữ dược tính lâu ngày, bằng không đi xa chẳng khác nào đem bột khô đi ăn chống đói.\n\nKhi đoàn viễn chinh tiến xuống ranh giới tầng ba mươi chín và bốn mươi, cả lòng đất bất ngờ rung chuyển dữ dội. Khối đá khắc Phù Văn cổ sập xuống sau lưng, khóa chết hoàn toàn đường rút lui.\n\nBa mạo hiểm giả tuyến tiên phong rút vũ khí chém mạnh vào phiến đá, liền bị luồng phản chấn đánh bật ngược ra sau, máu tươi rỉ qua kẽ giáp. Garrick cùng Alden kịp thời tiến lên dựng màn chắn cản trọn dư chấn.\n\n\"Julia, sang giúp họ một chút đi.\" Ryan hạ giọng, vừa đủ để hai nàng nghe.\n\nJulia nhìn hắn, ánh mắt thoáng vẻ nghi hoặc.\n\nRyan biết nàng nghĩ gì, bất đắc dĩ nói: \"Chúng ta hiện tại xem như châu chấu trên một sợi dây thừng, lát nữa có chiến đấu, thiếu ba người họ sẽ giảm lực chiến bên ta a.\"\n\nJulia bừng tỉnh, khẽ cười: \"Hì hì, ta còn tưởng ngươi tốt bụng nữa nha.\"\n\nMia ở một bên che miệng cười khẽ. Ryan trợn trắng mắt, nhìn sâu vào hành lang đá cổ vừa mở ra trước mặt — Bí Cảnh Trùng Điệp đã nuốt trọn cả đoàn.";
const CH137_AI_DRAFT = "\"Không có lỗ khóa, cũng chẳng có cần gạt.\" Ryan nheo mắt nhìn những mạch trận đứt quãng chạy từ chân tường ra giữa phòng, nơi đặt lác đác vài Khối Đá vuông khắc hoa văn tương tự.\n\nHắn bước lên hai bước, đi chậm một vòng qua các khối đá, cúi thấp người giữ cự ly nửa thước rồi gọi trong đầu: \"Lilith, Thu Thập Dữ Liệu toàn bộ hoa văn quanh đây, sau đó Phân Tích điểm đứt.\"\n\n[Đã hoàn tất Thu Thập và Phân Tích Dữ Liệu. Phát hiện ba mạch trận đều bị ngắt tại khối đá vuông nằm lệch bên phải. Khối đá này đang xoay lệch góc 90 độ so với nền, có dấu hiệu dẫn Ma Lực kích hoạt.]\n\nRyan đứng dậy, bước tới đặt hai tay lên mặt đá rồi điều động Ma Lực từ Đan Điền truyền vào. Vừa có Ma Lực mồi, khối đá nặng cả trăm cân liền nhẹ bẫng đi, dễ dàng trượt theo khớp ngầm khi Ryan xoay nó một góc vuông. Tiếng khớp đá ăn vào nhau vang lên dứt khoát. Phiến tường đá dày từ từ trượt sang một bên, để lộ đại sảnh cơ quan rộng lớn phía trong.\n\n***\n\n\"Trường năng lượng nhiễu loạn tinh thần, cẩn thận!\" Alden cảnh báo.\n\nNgay khoảnh khắc đó, Julia tiến lên nửa bước đứng sát sau lưng Ryan và Mia. Nàng nâng hai tay lên trước ngực, một tầng Thánh Quang tản ra bao phủ cả ba người lẫn hàng đầu nhóm phía sau. Cơn choáng váng trong đầu Ryan tan biến gần hết, tầm nhìn rõ ràng trở lại.\n\n\"Ta giữ được, ngươi cứ xem mạch trận đi.\" Julia hạ giọng nói.\n\n\"Được.\" Ryan gật đầu, tiến tới khu vực đặt các Khối Đá trung tâm. Hắn men dọc từng cụm từ các góc vào giữa, soi sát từng điểm nối: \"Lilith, Thu Thập toàn bộ sơ đồ mạch ta vừa đi qua. Phân Tích quy luật nối rồi Suy Luận trình tự chỉnh ít bước nhất.\"\n\n[Đang Thu Thập Dữ Liệu... Hoàn tất. Đang Phân Tích cấu trúc mạch kép... Hoàn tất. Đang Suy Luận lộ trình tối ưu.]\n\nMồ hôi rịn nhẹ trên trán Ryan. Đại sảnh này phức tạp hơn phòng đầu nhiều, Tinh Thần Lực tiêu hao rõ rệt.\n\nĐôi tai Mia dựng thẳng lên, tập trung lắng nghe động tĩnh dưới sàn rồi hô lớn: \"Ryan, nhảy sang trái ngay!\"\n\nRyan không chần chờ. Ngay khi vừa xoay xong khối đá Đông Nam vào đúng khớp, hắn nhảy vọt sang trái. Hai phiến đá chỗ hắn vừa đứng sập xuống để lộ khe tối sâu hoắm rồi đóng sập lại sau hai giây.\n\n***\n\nKhi khối đá trung tâm cuối cùng ăn khớp, dòng Ma Lực chạy thông suốt theo từng khúc rẽ mạch trận trên mặt nền rồi bừng sáng khắp đại sảnh.\n\nLần đầu tiên hắn dẫn Ma Lực xuyên suốt cả mạch trận lớn đến vậy.\n\nTiếng bánh răng chuyển động dưới sàn im bặt. Trường năng lượng gây choáng cũng biến mất.\n\nRyan rút tay về, thở ra một hơi dài.\n\nJulia bước tới cạnh Ryan, lo lắng hỏi: \"Ngươi không sao chứ?\"\n\n\"Ổn, chỉ hơi tốn sức thôi.\" Ryan gật đầu cười, quay sang Mia, giơ ngón cái lên: \"Rất giỏi nha.\"\n\nMia vui vẻ híp mắt, chiếc đuôi phía sau hơi đong đưa.\n\nLúc này, ánh sáng trên nền đại sảnh hội tụ thành một rồi chạy thẳng tới cuối sảnh.\n\nTiếng đá ma sát trầm đục vang dội cả không gian. Đại môn nặng nề từ từ tách làm đôi, mở ra bậc thang rộng dẫn thẳng xuống tầng cuối cùng — Điện Trùm tầng bốn mươi.\n\nGarrick và Alden tiến tới, dừng lại trước mặt nhóm Ryan.\n\n\"Làm rất tốt.\" Garrick trầm giọng nói: \"Không có tiểu đội các ngươi, cả đoàn muốn qua đại sảnh này ít nhất cũng phải đổ máu.\"\n\nAlden cũng gật đầu: \"Nghỉ ngơi chút đi, xuống dưới chúng ta sợ rằng phải có một cuộc ác chiến a.\"";
const CH137_BRIDGE = "Dòng Ma Lực chạy thông suốt theo từng khúc rẽ mạch trận trên mặt nền rồi bừng sáng khắp đại sảnh.\nLần đầu tiên hắn dẫn Ma Lực xuyên suốt cả mạch trận lớn đến vậy.\nTiếng bánh răng chuyển động dưới sàn im bặt. Trường năng lượng gây choáng cũng biến mất.\nRyan rút tay về, thở ra một hơi dài.\nJulia bước tới cạnh Ryan, lo lắng hỏi: \"Ngươi không sao chứ?\"\n\"Ổn, chỉ hơi tốn sức thôi.\" Ryan gật đầu cười, quay sang Mia, giơ ngón cái lên: \"Rất giỏi nha.\"\nMia vui vẻ híp mắt, chiếc đuôi phía sau hơi đong đưa.\nLúc này, ánh sáng trên nền đại sảnh hội tụ thành một rồi chạy thẳng tới cuối sảnh.\nTiếng đá ma sát trầm đục vang dội cả không gian. Đại môn nặng nề từ từ tách làm đôi, mở ra bậc thang rộng dẫn thẳng xuống tầng cuối cùng — Điện Trùm tầng bốn mươi.\nGarrick và Alden tiến tới, dừng lại trước mặt nhóm Ryan.\n\"Làm rất tốt.\" Garrick trầm giọng nói: \"Không có tiểu đội các ngươi, cả đoàn muốn qua đại sảnh này ít nhất cũng phải đổ máu.\"\nAlden cũng gật đầu: \"Nghỉ ngơi chút đi, xuống dưới chúng ta sợ rằng phải có một cuộc ác chiến a.\"";

export const SEED_DATA_CH137: StudioDatabaseDump = {
  exported_at: '2026-12-26T05:15:00.000Z',
  projects: [
    {
      id: SEED_PROJECT_ID,
      title: 'Cùng AI Chinh Phục Dị Giới!',
      current_chapter: 137,
      current_inworld_date: 'Đầu Tháng 9/10026',
      settings: {},
      created_at: '2026-11-01T00:00:00.000Z',
    },
  ],
  rule_docs: [
    {
      id: '22222222-1111-4111-8111-000000000001',
      project_id: SEED_PROJECT_ID,
      doc_key: '00a',
      title: '00a · Luật Tác Chiến — Cùng AI Chinh Phục Dị Giới!',
      content_md: DOC_00A_MD,
      structured_json: null,
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    {
      id: '22222222-1111-4111-8111-000000000002',
      project_id: SEED_PROJECT_ID,
      doc_key: '00b',
      title: '00b · Sổ Luật Nền (Tầng A — Canon Cứng Xuyên Truyện)',
      content_md: DOC_00B_MD,
      structured_json: null,
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    {
      id: '22222222-1111-4111-8111-000000000003',
      project_id: SEED_PROJECT_ID,
      doc_key: '00c',
      title: '00c · Bảng Xoay Vòng Từ Vựng',
      content_md: DOC_00C_MD,
      structured_json: [
  {
    "id": "00c-01",
    "code": "00c.01",
    "label": "Gợi ý thay thế · Cấm gọi \"ký chủ\" (AI Lilith)",
    "pattern": "00d.01",
    "replacements": [
      "chủ nhân"
    ],
    "note": "Mục 1: AI Lilith bắt buộc gọi Ryan là \"chủ nhân\", tuyệt đối cấm \"ký chủ\"."
  },
  {
    "id": "00c-02",
    "code": "00c.02",
    "label": "Gợi ý thay thế · Đại từ cấm \"y\" / \"chàng\"",
    "pattern": "00d.02",
    "replacements": [
      "hắn",
      "người nọ"
    ],
    "note": "Mục 1: Bỏ hoàn toàn đại từ \"y\" và \"chàng\"; dùng \"hắn\" hoặc tên riêng."
  },
  {
    "id": "00c-03",
    "code": "00c.03",
    "label": "Gợi ý thay thế · Danh xưng sai \"phu khuân vác\"",
    "pattern": "00d.03",
    "replacements": [
      "người khuân vác"
    ],
    "note": "Mục 0 & 1: Đổi \"phu khuân vác\" sang \"người khuân vác\"."
  },
  {
    "id": "00c-04",
    "code": "00c.04",
    "label": "Gợi ý thay thế · Xưng hô cổ trang \"tỷ muội / bọn muội / cô nương\"",
    "pattern": "00d.04",
    "replacements": [
      "hai nàng",
      "tiểu thư",
      "nàng"
    ],
    "note": "Mục 1: Dàn nữ chính dùng ta – ngươi / tỷ tỷ, cấm \"bọn muội\" hoặc gọi người quen là \"cô nương\"."
  },
  {
    "id": "00c-05",
    "code": "00c.05",
    "label": "Gợi ý thay thế · Sai tên \"Giải Độc Dược Tề\" / \"bản địa Ma Thần\"",
    "pattern": "00d.05",
    "replacements": [
      "Giải Độc Dược Thủy",
      "Ma Thần",
      "Ác Ma"
    ],
    "note": "Mục 1: Bắt buộc gọi \"Giải Độc Dược Thủy\"; cấm ghép \"bản địa\" trước Ma Thần/Ác Ma."
  },
  {
    "id": "00c-06",
    "code": "00c.06",
    "label": "Gợi ý thay thế · Dùng \"viên...\" chỉ người hoặc \"con\" chỉ dị tộc trí tuệ",
    "pattern": "00d.06",
    "replacements": [
      "tên quản sự",
      "người Tinh Linh",
      "tên Thú Nhân"
    ],
    "note": "Mục 1: \"Con\" chỉ dùng cho ma vật/Goblin; cấm gọi dị tộc trí tuệ là \"con\" hay dùng \"viên...\"."
  },
  {
    "id": "00c-07",
    "code": "00c.07",
    "label": "Gợi ý thay thế · Từ tu tiên / cảnh giới tiên hiệp cấm tuyệt đối",
    "pattern": "00d.07",
    "replacements": [
      "Ma Lực",
      "Học Đồ",
      "Sơ cấp",
      "cường giả",
      "ngài"
    ],
    "note": "Mục 2: Hệ thống duy nhất là Ma Lực & 7 Đại Cảnh Giới Tây huyễn, cấm thuật ngữ tu tiên."
  },
  {
    "id": "00c-08",
    "code": "00c.08",
    "label": "Gợi ý thay thế · Xưng hô cổ trang cấm (Phu Quân, Thiếp, Nương Tử...)",
    "pattern": "00d.08",
    "replacements": [
      "ngươi",
      "ta",
      "phu nhân"
    ],
    "note": "Mục 2: Thoại Ryan – nữ chính dùng \"ta – ngươi\", cấm xưng hô kiếm hiệp/cung đấu."
  },
  {
    "id": "00c-09",
    "code": "00c.09",
    "label": "Gợi ý thay thế · Động từ tu tiên lạc tông (điều tức, đả tọa, thổ nạp...)",
    "pattern": "00d.09",
    "replacements": [
      "duy trì Hô Hấp Pháp",
      "tĩnh tâm minh tưởng",
      "giữ nhịp thở đều",
      "phản phệ tổn thương kinh mạch"
    ],
    "note": "Mục 2 & 00c Mục 5: Dùng động từ Hô Hấp Pháp / Minh Tưởng Pháp chuẩn Tây huyễn."
  },
  {
    "id": "00c-10",
    "code": "00c.10",
    "label": "Gợi ý thay thế · Hệ năng lượng \"...khí\" lạc tông Tây huyễn",
    "pattern": "00d.10",
    "replacements": [
      "Ma Lực",
      "Ác Ma Chi Lực",
      "năng lượng huyết tế",
      "hắc khí",
      "Thâm Uyên Ma Khí",
      "kiếm quang"
    ],
    "note": "Mục 0 & 2: Chỉ dùng Ma Lực, Ác Ma Chi Lực, Thâm Uyên Chi Lực/Ma Khí, năng lượng huyết tế, hắc khí."
  },
  {
    "id": "00c-11",
    "code": "00c.11",
    "label": "Gợi ý thay thế · Động từ Ma Lực sai (\"bơm Ma Lực\", \"vận công\", \"vận nhẹ/nặng\")",
    "pattern": "00d.11",
    "replacements": [
      "truyền Ma Lực",
      "điều động Ma Lực",
      "rót Ma Lực",
      "dẫn Ma Lực"
    ],
    "note": "Mục 0 & 2: Theo 00c Mục 5, Ma Lực dùng truyền / rót / dẫn / điều động."
  },
  {
    "id": "00c-12",
    "code": "00c.12",
    "label": "Gợi ý thay thế · Cụm \"vận + [tên kỹ năng]\" sai chuẩn",
    "pattern": "00d.12",
    "replacements": [
      "kích hoạt",
      "thi triển",
      "sử dụng"
    ],
    "note": "Mục 0 & 2: Kỹ năng phải dùng kích hoạt / thi triển / sử dụng, chỉ Hô Hấp Pháp mới dùng vận chuyển."
  },
  {
    "id": "00c-13",
    "code": "00c.13",
    "label": "Gợi ý thay thế · Từ kiếm hiệp lạc tông (cao thủ, mật thưởng, phất tay áo, quang mang...)",
    "pattern": "00d.13",
    "replacements": [
      "cường giả",
      "phần thưởng",
      "ánh sáng",
      "tăng cường thực lực",
      "Trung cấp ma cụ"
    ],
    "note": "Mục 2 & 00c: Thay bằng danh xưng chuẩn Tây huyễn."
  },
  {
    "id": "00c-14",
    "code": "00c.14",
    "label": "Gợi ý thay thế · Ước lượng cổ trang gượng \"chưa đầy nửa khắc\" / \"đa tạ\"",
    "pattern": "00d.14",
    "replacements": [
      "một lát",
      "chốc lát",
      "cảm ơn"
    ],
    "note": "Mục 0 & 2: Khi nghỉ ngắn đổi sang \"một lát / chốc lát\"; ngang hàng/thân ưu tiên \"cảm ơn\"."
  },
  {
    "id": "00c-15",
    "code": "00c.15",
    "label": "Gợi ý thay thế · Slang tài chính / kinh tế hiện đại",
    "pattern": "00d.15",
    "replacements": [
      "nguồn thu",
      "ngân quỹ thương hội",
      "phần lãi chia",
      "trình diễn mẫu",
      "đơn lớn",
      "đóng ngắt luân phiên"
    ],
    "note": "Mục 3 & 00c Mục 3: Cấm từ kinh tế/slang hiện đại trong văn xuôi Tây huyễn."
  },
  {
    "id": "00c-16",
    "code": "00c.16",
    "label": "Gợi ý thay thế · Danh xưng thương hội hiện đại (cổ đông, cổ phần, xưởng dược, thương chiến...)",
    "pattern": "00d.16",
    "replacements": [
      "đổng sự",
      "phần vốn",
      "dược phường",
      "tiền thuê cửa tiệm",
      "tranh đấu",
      "đóng cửa",
      "đích thân hỏi tội",
      "tiểu tử"
    ],
    "note": "Mục 3 & 00c Mục 3: Đổi sang thuật ngữ thương hội chuẩn dị giới."
  },
  {
    "id": "00c-17",
    "code": "00c.17",
    "label": "Gợi ý thay thế · Ngôn ngữ công sở / hành chính hiện đại",
    "pattern": "00d.17",
    "replacements": [
      "vào guồng ổn định",
      "trình tự các khâu",
      "xong việc",
      "đối chiếu sổ sách"
    ],
    "note": "Mục 3: Cấm giọng văn biên bản hành chính / công an hiện đại."
  },
  {
    "id": "00c-18",
    "code": "00c.18",
    "label": "Gợi ý thay thế · Danh từ công sở / vật dụng sai chuẩn (văn phòng, phòng họp, mới toanh...)",
    "pattern": "00d.18",
    "replacements": [
      "phòng làm việc",
      "phòng nghị sự",
      "buổi nghị sự khẩn",
      "khế ước chuyển nhượng",
      "mới",
      "Vòng Tay Không Gian",
      "Thanh Đồng Bảo Rương"
    ],
    "note": "Mục 0 & 3: Dùng đúng danh xưng cơ sở & trang bị chuẩn của truyện."
  },
  {
    "id": "00c-19",
    "code": "00c.19",
    "label": "Gợi ý thay thế · Thuật ngữ game FPS / quân sự hiện đại",
    "pattern": "00d.19",
    "replacements": [
      "tản ra",
      "cảm tri",
      "hỗ trợ",
      "tiêu hao gần nửa Ma Lực"
    ],
    "note": "Mục 3: Cấm thuật ngữ game FPS/MOBA trong bản thảo."
  },
  {
    "id": "00c-20",
    "code": "00c.20",
    "label": "Gợi ý thay thế · Vật tư & cơ quan hiện đại (\"hòm tiếp tế\", \"lên dây cót\", \"khí nén bén ngót\")",
    "pattern": "00d.20",
    "replacements": [
      "hòm vật tư",
      "luồng gió sắc lạnh",
      "phong nhận",
      "bánh răng chuyển động",
      "đại sảnh cơ quan",
      "cơ quan cổ"
    ],
    "note": "Mục 3 & 00c Mục 3: Thay bằng từ vựng cơ quan cổ chuẩn Tây huyễn."
  },
  {
    "id": "00c-21",
    "code": "00c.21",
    "label": "Gợi ý thay thế · Ngôn ngữ Meta-Dàn Ý lọt vào văn xuôi",
    "pattern": "00d.21",
    "replacements": [
      "điểm bất thường",
      "kế sách",
      "mấu chốt"
    ],
    "note": "Mục 3: Cấm để từ ngữ dàn ý/biên kịch lọt vào lời kể."
  },
  {
    "id": "00c-22",
    "code": "00c.22",
    "label": "Gợi ý thay thế · Dùng \"quét\" cho mắt thường / ánh nhìn",
    "pattern": "00d.22",
    "replacements": [
      "đưa mắt quan sát",
      "nhìn quanh",
      "quan sát một lượt"
    ],
    "note": "Mục 0 & 3: \"Quét\" chỉ dành cho chức năng Thu Thập Dữ Liệu của Lilith; mắt thường dùng \"quan sát / nhìn quanh\"."
  },
  {
    "id": "00c-23",
    "code": "00c.23",
    "label": "Gợi ý thay thế · Gốc \"gọn\" công nghiệp (nói gọn, đáp gọn, quát gọn...)",
    "pattern": "00d.23",
    "replacements": [
      "thản nhiên đáp",
      "lạnh nhạt đáp",
      "ngắn gọn nói",
      "dứt khoát nói"
    ],
    "note": "Mục 0 & 4: Cấm cụm dẫn thoại công nghiệp gốc \"gọn\"."
  },
  {
    "id": "00c-24",
    "code": "00c.24",
    "label": "Gợi ý thay thế · Phó từ giật cục \"phắt\" (rút phắt, quay phắt, gạt phắt)",
    "pattern": "00d.24",
    "replacements": [
      "rút tay về",
      "xoay người lại",
      "lạnh nhạt gạt đi",
      "đứng dậy"
    ],
    "note": "Mục 0 & 4: Hạn chế từ giật cục \"phắt\", thay bằng động tác tự nhiên."
  },
  {
    "id": "00c-25",
    "code": "00c.25",
    "label": "Gợi ý thay thế · Nhãn dẫn thoại & cảm xúc công nghiệp (chốt hạ, tỉnh bơ, kè sát...)",
    "pattern": "00d.25",
    "replacements": [
      "thản nhiên nói",
      "cười khẽ",
      "theo sát sau lưng"
    ],
    "note": "Mục 0 & 4: Xóa nhãn dẫn thoại công nghiệp hoặc thay bằng dẫn thoại tự nhiên ở 00c Mục 1."
  },
  {
    "id": "00c-26",
    "code": "00c.26",
    "label": "Gợi ý thay thế · Từ sượng cố hữu (\"tắt ngấm\", \"lực đánh\", \"khoan bước\", \"khóa ấn\")",
    "pattern": "00d.26",
    "replacements": [
      "tắt",
      "sức quét",
      "dừng bước",
      "nhỏ máu nhận chủ",
      "dễ dàng trượt"
    ],
    "note": "Mục 0 & 4: Bắt buộc đổi sang từ chuẩn 00c."
  },
  {
    "id": "00c-27",
    "code": "00c.27",
    "label": "Gợi ý thay thế · Sáo ngữ so sánh & miêu tả sượng (trơ như gỗ mục, lạnh băng, mặt cắt không còn giọt máu...)",
    "pattern": "00d.27",
    "replacements": [
      "trơ trơ",
      "đáp xuống",
      "sắc mặt tái nhợt",
      "lạnh lẽo",
      "giá rét đầu đông",
      "rút vũ khí",
      "gia trì ma lực"
    ],
    "note": "Mục 4 & 00c: Đổi toàn bộ cụm sáo sang động từ/tính từ gọn chuẩn Tây huyễn."
  },
  {
    "id": "00c-28",
    "code": "00c.28",
    "label": "Gợi ý thay thế · Cụm đệm thừa & sến cần cắt bỏ (mồ hôi mịn, như sương gặp nắng, không nói thừa...)",
    "pattern": "00d.28",
    "replacements": [
      "không nói nhiều",
      "không chần chờ"
    ],
    "note": "Mục 4: Cắt bỏ hoàn toàn cụm sáo ngữ phóng đại / đệm thừa của AI."
  },
  {
    "id": "00c-29",
    "code": "00c.29",
    "label": "Gợi ý thay thế · Đo thời gian suy nghĩ bằng giây/nhịp thở sượng",
    "pattern": "00d.29",
    "replacements": [
      "hơi suy tư rồi nói",
      "chốc lát",
      "một thoáng",
      "một bước"
    ],
    "note": "Mục 0 & 4: Không đếm giây cho suy nghĩ hay dùng nhịp thở đo thời gian."
  },
  {
    "id": "00c-30",
    "code": "00c.30",
    "label": "Gợi ý thay thế · Sáo ngữ dịch máy AI (ớn lạnh sống lưng / không thể không / thở phào không biết đang nín)",
    "pattern": "00d.30",
    "replacements": [
      "hơi lạnh thấu xương",
      "rõ ràng nhận thấy",
      "thở phào một hơi",
      "không gian tĩnh lặng"
    ],
    "note": "Cấm tuyệt đối cấu trúc văn dịch máy tiếng Anh."
  },
  {
    "id": "00c-31",
    "code": "00c.31",
    "label": "Gợi ý thay thế · Cụm tự chế sượng khác (vơi sạch, đọc chú ngữ, chém ngọt, đồng loạt thở phào...)",
    "pattern": "00d.31",
    "replacements": [
      "niệm chú",
      "chém đứt phăng",
      "Khế Ước Ma Pháp",
      "thở phào một hơi"
    ],
    "note": "Mục 4: Thay cụm tự chế sượng của AI bằng từ vựng chuẩn 00c."
  },
  {
    "id": "00c-32",
    "code": "00c.32",
    "label": "Gợi ý thay thế · Thuật ngữ đường dẫn trận pháp sai (rãnh đá, rãnh sáng, đường rãnh khắc...)",
    "pattern": "00d.32",
    "replacements": [
      "mạch trận",
      "mạch dẫn năng lượng",
      "giao điểm mạch trận",
      "mắt trận"
    ],
    "note": "Mục 0 & 5 (đối chiếu 00c Mục 3): Gọi thống nhất là \"mạch trận\" hoặc \"mạch dẫn năng lượng\"."
  },
  {
    "id": "00c-33",
    "code": "00c.33",
    "label": "Gợi ý thay thế · Linh kiện trận pháp & ẩn thân sai (vân khắc, nguồn nuôi, nút trận, ẩn tức)",
    "pattern": "00d.33",
    "replacements": [
      "mạng lưới Phù Văn",
      "mạch trận",
      "cung cấp năng lượng",
      "linh kiện trận",
      "mắt trận",
      "ẩn thân",
      "ẩn nấp"
    ],
    "note": "Mục 5 & 00c Mục 3–4: Chuẩn hóa linh kiện trận và động từ ẩn thân."
  },
  {
    "id": "00c-34",
    "code": "00c.34",
    "label": "Gợi ý thay thế · Ghép từ sai collocation (vết đau, tanh lợm giọng, hàn khí sắc lẹm, cổ ngữ thông dụng...)",
    "pattern": "00d.34",
    "replacements": [
      "cơn đau",
      "chỗ đau",
      "mùi tanh nồng",
      "luồng gió sắc lạnh",
      "rò rỉ",
      "dây trói",
      "xếp khít từng viên",
      "ngôn ngữ thông dụng"
    ],
    "note": "Mục 5: Sửa lỗi ghép danh–tính từ sai vật lý và sai chuẩn từ điển 00c."
  },
  {
    "id": "00c-35",
    "code": "00c.35",
    "label": "Gợi ý thay thế · Từ thừa nghĩa \"nhanh\" (liếc nhanh, quét nhanh, ghi nhanh, đảo nhanh)",
    "pattern": "00d.35",
    "replacements": [
      "liếc",
      "quan sát",
      "đưa mắt nhìn"
    ],
    "note": "Mục 0, 4 & 5: Cắt chữ \"nhanh\" thừa nghĩa sau động từ thị giác ngắn."
  },
  {
    "id": "00c-36",
    "code": "00c.36",
    "label": "Gợi ý thay thế · Cụm pleonasm & ước lượng cảm giác gượng (bước chậm rãi từ từ, dịu đi quá nửa, dội ngược gấp đôi...)",
    "pattern": "00d.36",
    "replacements": [
      "chậm rãi bước",
      "bất động tại chỗ",
      "cơn đau dịu đi",
      "phản ngược dữ dội",
      "ngay lập tức"
    ],
    "note": "Mục 5: Bỏ từ đồng nghĩa chồng chéo và bỏ phân số/con số ước lượng cảm giác gượng."
  },
  {
    "id": "00c-37",
    "code": "00c.37",
    "label": "Gợi ý thay thế · Chồng động từ lệch trục (đánh sập tung, giật tay lùi lại, bước rõ ra)",
    "pattern": "00d.37",
    "replacements": [
      "đánh bật tung",
      "đánh sập",
      "rụt tay về",
      "bật lùi nửa bước",
      "vẻ lạnh lẽo"
    ],
    "note": "Mục 5: Chỉ chọn 1 động từ chính dứt khoát, không chồng 2 động từ lệch hướng."
  },
  {
    "id": "00c-38",
    "code": "00c.38",
    "label": "Gợi ý thay thế · Sai lượng từ & động từ Kỹ Năng Thủy Tinh (quyển/cuốn thủy tinh, nuốt trọn thủy tinh)",
    "pattern": "00d.38",
    "replacements": [
      "viên Kỹ Năng Thủy Tinh",
      "hấp thu viên thủy tinh"
    ],
    "note": "Mục 5 & 00c Mục 5: Kỹ Năng Thủy Tinh bắt buộc dùng lượng từ \"viên\" và động từ \"hấp thu\"."
  },
  {
    "id": "00c-40",
    "code": "00c.40",
    "label": "Gợi ý thay thế · Từ lén lút thừa trước suy nghĩ nội tâm (\"âm thầm đo/đánh giá/suy tính\")",
    "pattern": "00d.40",
    "replacements": [
      "thầm tính",
      "quan sát",
      "thoáng liếc qua"
    ],
    "note": "Mục 6: Cấm ghép \"âm thầm\" trước động từ suy nghĩ nội tâm."
  },
  {
    "id": "00c-41",
    "code": "00c.41",
    "label": "Gợi ý thay thế · Chuỗi động tác chân vi mô rườm rà trong chiến đấu",
    "pattern": "00d.41",
    "replacements": [
      "nhảy lên né",
      "nghiêng người",
      "dùng Tật Ảnh Bộ né sang một bên",
      "lao thẳng tới"
    ],
    "note": "Mục 6 & 00c Mục 4: Thay chuỗi vi mô thừa bằng động từ thẳng dứt khoát."
  },
  {
    "id": "00c-43",
    "code": "00c.43",
    "label": "Gợi ý thay thế · Từ cấm người bản địa (\"niệm tay\")",
    "pattern": "00d.43",
    "replacements": [
      "niệm chú",
      "tay không niệm chú"
    ],
    "note": "Mục 7: Trong văn xuôi/thoại bản địa bắt buộc dùng \"niệm chú\", cấm viết tắt kỹ thuật \"niệm tay\"."
  }
],
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    {
      id: '22222222-1111-4111-8111-000000000004',
      project_id: SEED_PROJECT_ID,
      doc_key: '00d',
      title: '00d · Bảng Từ Cấm & Luật Câu Chữ',
      content_md: DOC_00D_SEMANTIC_MD,
      structured_json: [
  {
    "id": "00d-01",
    "code": "00d.01",
    "label": "Cấm gọi \"ký chủ\" (AI Lilith)",
    "pattern": "(?<![\\p{L}\\p{N}])(?:ký chủ)(?![\\p{L}\\p{N}])",
    "flags": "giu",
    "severity": "error",
    "replacements": [
      "chủ nhân"
    ],
    "note": "Mục 1: AI Lilith bắt buộc gọi Ryan là \"chủ nhân\", tuyệt đối cấm \"ký chủ\"."
  },
  {
    "id": "00d-02",
    "code": "00d.02",
    "label": "Đại từ cấm \"y\" / \"chàng\"",
    "pattern": "(?<![\\p{L}\\p{N}])(?:y|chàng)(?![\\p{L}\\p{N}])",
    "flags": "giu",
    "severity": "error",
    "replacements": [
      "hắn",
      "người nọ"
    ],
    "note": "Mục 1: Bỏ hoàn toàn đại từ \"y\" và \"chàng\"; dùng \"hắn\" hoặc tên riêng."
  },
  {
    "id": "00d-03",
    "code": "00d.03",
    "label": "Danh xưng sai \"phu khuân vác\"",
    "pattern": "(?<![\\p{L}\\p{N}])(?:phu khuân vác)(?![\\p{L}\\p{N}])",
    "flags": "giu",
    "severity": "error",
    "replacements": [
      "người khuân vác"
    ],
    "note": "Mục 0 & 1: Đổi \"phu khuân vác\" sang \"người khuân vác\"."
  },
  {
    "id": "00d-04",
    "code": "00d.04",
    "label": "Xưng hô cổ trang \"tỷ muội / bọn muội / cô nương\"",
    "pattern": "(?<![\\p{L}\\p{N}])(?:tỷ\\s*[-–—]\\s*muội|bọn muội|cô nương)(?![\\p{L}\\p{N}])",
    "flags": "giu",
    "severity": "warning",
    "replacements": [
      "hai nàng",
      "tiểu thư",
      "nàng"
    ],
    "note": "Mục 1: Dàn nữ chính dùng ta – ngươi / tỷ tỷ, cấm \"bọn muội\" hoặc gọi người quen là \"cô nương\"."
  },
  {
    "id": "00d-05",
    "code": "00d.05",
    "label": "Sai tên \"Giải Độc Dược Tề\" / \"bản địa Ma Thần\"",
    "pattern": "(?<![\\p{L}\\p{N}])(?:Giải Độc Dược Tề|bản địa\\s+(?:Ma Thần|Ác Ma))(?![\\p{L}\\p{N}])",
    "flags": "giu",
    "severity": "error",
    "replacements": [
      "Giải Độc Dược Thủy",
      "Ma Thần",
      "Ác Ma"
    ],
    "note": "Mục 1: Bắt buộc gọi \"Giải Độc Dược Thủy\"; cấm ghép \"bản địa\" trước Ma Thần/Ác Ma."
  },
  {
    "id": "00d-06",
    "code": "00d.06",
    "label": "Dùng \"viên...\" chỉ người hoặc \"con\" chỉ dị tộc trí tuệ",
    "pattern": "(?<![\\p{L}\\p{N}])(?:viên\\s+(?:quản sự|đội trưởng|kỵ sĩ|thư lại|quan)|con\\s+(?:Tinh Linh|Ải Nhân|Thú Nhân|Nhân Ngư|Bán Tinh Linh))(?![\\p{L}\\p{N}])",
    "flags": "giu",
    "severity": "error",
    "replacements": [
      "tên quản sự",
      "người Tinh Linh",
      "tên Thú Nhân"
    ],
    "note": "Mục 1: \"Con\" chỉ dùng cho ma vật/Goblin; cấm gọi dị tộc trí tuệ là \"con\" hay dùng \"viên...\"."
  },
  {
    "id": "00d-07",
    "code": "00d.07",
    "label": "Từ tu tiên / cảnh giới tiên hiệp cấm tuyệt đối",
    "pattern": "(?<![\\p{L}\\p{N}])(?:Linh Khí|Tụ Khí|Trúc Cơ|Kim Đan|Nguyên Anh|Đạo Hữu|Tiền Bối)(?![\\p{L}\\p{N}])",
    "flags": "giu",
    "severity": "error",
    "replacements": [
      "Ma Lực",
      "Học Đồ",
      "Sơ cấp",
      "cường giả",
      "ngài"
    ],
    "note": "Mục 2: Hệ thống duy nhất là Ma Lực & 7 Đại Cảnh Giới Tây huyễn, cấm thuật ngữ tu tiên."
  },
  {
    "id": "00d-08",
    "code": "00d.08",
    "label": "Xưng hô cổ trang cấm (Phu Quân, Thiếp, Nương Tử...)",
    "pattern": "(?<![\\p{L}\\p{N}])(?:Phu Quân|Tướng Công|Nương Tử|Ái Phi|Bổn tọa|Tại hạ)(?![\\p{L}\\p{N}])",
    "flags": "giu",
    "severity": "error",
    "replacements": [
      "ngươi",
      "ta",
      "phu nhân"
    ],
    "note": "Mục 2: Thoại Ryan – nữ chính dùng \"ta – ngươi\", cấm xưng hô kiếm hiệp/cung đấu."
  },
  {
    "id": "00d-09",
    "code": "00d.09",
    "label": "Động từ tu tiên lạc tông (điều tức, đả tọa, thổ nạp...)",
    "pattern": "(?<![\\p{L}\\p{N}])(?:điều tức|đả tọa|thổ nạp|nhập định|điều hòa khí tức|vận đại chu thiên|tẩu hỏa nhập ma|linh đài|kết ấn|tu luyện 24/24)(?![\\p{L}\\p{N}])",
    "flags": "giu",
    "severity": "error",
    "replacements": [
      "duy trì Hô Hấp Pháp",
      "tĩnh tâm minh tưởng",
      "giữ nhịp thở đều",
      "phản phệ tổn thương kinh mạch"
    ],
    "note": "Mục 2 & 00c Mục 5: Dùng động từ Hô Hấp Pháp / Minh Tưởng Pháp chuẩn Tây huyễn."
  },
  {
    "id": "00d-10",
    "code": "00d.10",
    "label": "Hệ năng lượng \"...khí\" lạc tông Tây huyễn",
    "pattern": "(?<![\\p{L}\\p{N}])(?:đấu khí|Thuần Ma Lực|huyết khí|tà khí|chân khí|kiếm khí|đao khí|âm sát chi khí|huyết năng|dao động hắc ám|Địa Ngục Chi Lực|tường khí)(?![\\p{L}\\p{N}])",
    "flags": "giu",
    "severity": "error",
    "replacements": [
      "Ma Lực",
      "Ác Ma Chi Lực",
      "năng lượng huyết tế",
      "hắc khí",
      "Thâm Uyên Ma Khí",
      "kiếm quang"
    ],
    "note": "Mục 0 & 2: Chỉ dùng Ma Lực, Ác Ma Chi Lực, Thâm Uyên Chi Lực/Ma Khí, năng lượng huyết tế, hắc khí."
  },
  {
    "id": "00d-11",
    "code": "00d.11",
    "label": "Động từ Ma Lực sai (\"bơm Ma Lực\", \"vận công\", \"vận nhẹ/nặng\")",
    "pattern": "(?<![\\p{L}\\p{N}])(?:bơm Ma Lực|vận chuyển Ma Lực|vận công|vận nhẹ|vận nặng)(?![\\p{L}\\p{N}])",
    "flags": "giu",
    "severity": "error",
    "replacements": [
      "truyền Ma Lực",
      "điều động Ma Lực",
      "rót Ma Lực",
      "dẫn Ma Lực"
    ],
    "note": "Mục 0 & 2: Theo 00c Mục 5, Ma Lực dùng truyền / rót / dẫn / điều động."
  },
  {
    "id": "00d-12",
    "code": "00d.12",
    "label": "Cụm \"vận + [tên kỹ năng]\" sai chuẩn",
    "pattern": "(?<![\\p{L}\\p{N}])(?:vận\\s+(?:Tật Ảnh Bộ|Ảnh Tập|Liễm Tức Thuật|Cường Lực Tiễn|Ám Nhận|Thánh Quang|Tiểu Trị Liệu))(?![\\p{L}\\p{N}])",
    "flags": "giu",
    "severity": "error",
    "replacements": [
      "kích hoạt",
      "thi triển",
      "sử dụng"
    ],
    "note": "Mục 0 & 2: Kỹ năng phải dùng kích hoạt / thi triển / sử dụng, chỉ Hô Hấp Pháp mới dùng vận chuyển."
  },
  {
    "id": "00d-13",
    "code": "00d.13",
    "label": "Từ kiếm hiệp lạc tông (cao thủ, mật thưởng, phất tay áo, quang mang...)",
    "pattern": "(?<![\\p{L}\\p{N}])(?:cao thủ|mật thưởng|phất tay áo|giữ đúng phép công|quang mang|bồi đắp căn cơ|Trung cấp tinh phẩm|Sơ cấp tinh phẩm)(?![\\p{L}\\p{N}])",
    "flags": "giu",
    "severity": "warning",
    "replacements": [
      "cường giả",
      "phần thưởng",
      "ánh sáng",
      "tăng cường thực lực",
      "Trung cấp ma cụ"
    ],
    "note": "Mục 2 & 00c: Thay bằng danh xưng chuẩn Tây huyễn."
  },
  {
    "id": "00d-14",
    "code": "00d.14",
    "label": "Ước lượng cổ trang gượng \"chưa đầy nửa khắc\" / \"đa tạ\"",
    "pattern": "(?<![\\p{L}\\p{N}])(?:chưa đầy nửa khắc|đa tạ)(?![\\p{L}\\p{N}])",
    "flags": "giu",
    "severity": "style",
    "replacements": [
      "một lát",
      "chốc lát",
      "cảm ơn"
    ],
    "note": "Mục 0 & 2: Khi nghỉ ngắn đổi sang \"một lát / chốc lát\"; ngang hàng/thân ưu tiên \"cảm ơn\"."
  },
  {
    "id": "00d-15",
    "code": "00d.15",
    "label": "Slang tài chính / kinh tế hiện đại",
    "pattern": "(?<![\\p{L}\\p{N}])(?:ga-lăng|khởi nghiệp|tất toán|chốt kèo|cân kèo|tính kèo|kèo này|kịch kim|mặt bằng giá|quỹ dự phòng|dòng vốn|dòng tiền|thị phần|lãi ròng|giá cắt cổ|bảo kê|chịu chơi|hời to|xôm tụ|đẩy thuyền|demo|đơn sỉ|rơ-le)(?![\\p{L}\\p{N}])",
    "flags": "giu",
    "severity": "error",
    "replacements": [
      "nguồn thu",
      "ngân quỹ thương hội",
      "phần lãi chia",
      "trình diễn mẫu",
      "đơn lớn",
      "đóng ngắt luân phiên"
    ],
    "note": "Mục 3 & 00c Mục 3: Cấm từ kinh tế/slang hiện đại trong văn xuôi Tây huyễn."
  },
  {
    "id": "00d-16",
    "code": "00d.16",
    "label": "Danh xưng thương hội hiện đại (cổ đông, cổ phần, xưởng dược, thương chiến...)",
    "pattern": "(?<![\\p{L}\\p{N}])(?:cổ đông|cổ phần|xưởng dược|tiền mặt bằng|thương chiến|tắt lò|mời lên uống trà|cậu bạn trẻ)(?![\\p{L}\\p{N}])",
    "flags": "giu",
    "severity": "warning",
    "replacements": [
      "đổng sự",
      "phần vốn",
      "dược phường",
      "tiền thuê cửa tiệm",
      "tranh đấu",
      "đóng cửa",
      "đích thân hỏi tội",
      "tiểu tử"
    ],
    "note": "Mục 3 & 00c Mục 3: Đổi sang thuật ngữ thương hội chuẩn dị giới."
  },
  {
    "id": "00d-17",
    "code": "00d.17",
    "label": "Ngôn ngữ công sở / hành chính hiện đại",
    "pattern": "(?<![\\p{L}\\p{N}])(?:triển khai đầu việc|chốt lịch|vận hành trơn tru|tối ưu hóa quy trình|chốt xong hồ sơ|tan ca|khép án|theo đúng quy trình|phá án|phòng lấy lời khai|dưới mọi hình thức)(?![\\p{L}\\p{N}])",
    "flags": "giu",
    "severity": "error",
    "replacements": [
      "vào guồng ổn định",
      "trình tự các khâu",
      "xong việc",
      "đối chiếu sổ sách"
    ],
    "note": "Mục 3: Cấm giọng văn biên bản hành chính / công an hiện đại."
  },
  {
    "id": "00d-18",
    "code": "00d.18",
    "label": "Danh từ công sở / vật dụng sai chuẩn (văn phòng, phòng họp, mới toanh...)",
    "pattern": "(?<![\\p{L}\\p{N}])(?:văn phòng|phòng họp|họp khẩn|bản thảo chuyển nhượng|bản cam kết|mới toanh|không gian chứa đồ|rương gỗ viền sắt)(?![\\p{L}\\p{N}])",
    "flags": "giu",
    "severity": "warning",
    "replacements": [
      "phòng làm việc",
      "phòng nghị sự",
      "buổi nghị sự khẩn",
      "khế ước chuyển nhượng",
      "mới",
      "Vòng Tay Không Gian",
      "Thanh Đồng Bảo Rương"
    ],
    "note": "Mục 0 & 3: Dùng đúng danh xưng cơ sở & trang bị chuẩn của truyện."
  },
  {
    "id": "00d-19",
    "code": "00d.19",
    "label": "Thuật ngữ game FPS / quân sự hiện đại",
    "pattern": "(?<![\\p{L}\\p{N}])(?:tuyến thủ|đón sóng đầu|bọc sườn|tỉa gục|đòn diện rộng|xả phát|nửa bình ma lực|vắt cạn ma lực|chia nhánh|cày nát|giữ cứng tuyến|radar|buff)(?![\\p{L}\\p{N}])",
    "flags": "giu",
    "severity": "error",
    "replacements": [
      "tản ra",
      "cảm tri",
      "hỗ trợ",
      "tiêu hao gần nửa Ma Lực"
    ],
    "note": "Mục 3: Cấm thuật ngữ game FPS/MOBA trong bản thảo."
  },
  {
    "id": "00d-20",
    "code": "00d.20",
    "label": "Vật tư & cơ quan hiện đại (\"hòm tiếp tế\", \"lên dây cót\", \"khí nén bén ngót\")",
    "pattern": "(?<![\\p{L}\\p{N}])(?:hòm tiếp tế|khí nén bén ngót|lên dây cót|đại sảnh giải đố|cơ chế giải đố)(?![\\p{L}\\p{N}])",
    "flags": "giu",
    "severity": "warning",
    "replacements": [
      "hòm vật tư",
      "luồng gió sắc lạnh",
      "phong nhận",
      "bánh răng chuyển động",
      "đại sảnh cơ quan",
      "cơ quan cổ"
    ],
    "note": "Mục 3 & 00c Mục 3: Thay bằng từ vựng cơ quan cổ chuẩn Tây huyễn."
  },
  {
    "id": "00d-21",
    "code": "00d.21",
    "label": "Ngôn ngữ Meta-Dàn Ý lọt vào văn xuôi",
    "pattern": "(?<![\\p{L}\\p{N}])(?:biến số|kịch bản|nút thắt|tuyến nhân vật|câu giờ theo kế hoạch|trả giá xứng đáng)(?![\\p{L}\\p{N}])",
    "flags": "giu",
    "severity": "error",
    "replacements": [
      "điểm bất thường",
      "kế sách",
      "mấu chốt"
    ],
    "note": "Mục 3: Cấm để từ ngữ dàn ý/biên kịch lọt vào lời kể."
  },
  {
    "id": "00d-22",
    "code": "00d.22",
    "label": "Dùng \"quét\" cho mắt thường / ánh nhìn",
    "pattern": "(?<![\\p{L}\\p{N}])(?:(?:ánh mắt|đưa mắt|mắt|nhìn)\\s+quét|quét\\s+(?:ánh mắt|mắt|nhìn))(?![\\p{L}\\p{N}])",
    "flags": "giu",
    "severity": "warning",
    "replacements": [
      "đưa mắt quan sát",
      "nhìn quanh",
      "quan sát một lượt"
    ],
    "note": "Mục 0 & 3: \"Quét\" chỉ dành cho chức năng Thu Thập Dữ Liệu của Lilith; mắt thường dùng \"quan sát / nhìn quanh\"."
  },
  {
    "id": "00d-23",
    "code": "00d.23",
    "label": "Gốc \"gọn\" công nghiệp (nói gọn, đáp gọn, quát gọn...)",
    "pattern": "(?<![\\p{L}\\p{N}])(?:nói gọn|đáp gọn|báo gọn|nhắc gọn|quát gọn|kể gọn|đứng gọn|hút gọn|gọn lỏn)(?![\\p{L}\\p{N}])",
    "flags": "giu",
    "severity": "error",
    "replacements": [
      "thản nhiên đáp",
      "lạnh nhạt đáp",
      "ngắn gọn nói",
      "dứt khoát nói"
    ],
    "note": "Mục 0 & 4: Cấm cụm dẫn thoại công nghiệp gốc \"gọn\"."
  },
  {
    "id": "00d-24",
    "code": "00d.24",
    "label": "Phó từ giật cục \"phắt\" (rút phắt, quay phắt, gạt phắt)",
    "pattern": "(?<![\\p{L}\\p{N}])(?:rút phắt|quay phắt|hất hàm gạt phắt|gạt phắt|đứng phắt)(?![\\p{L}\\p{N}])",
    "flags": "giu",
    "severity": "warning",
    "replacements": [
      "rút tay về",
      "xoay người lại",
      "lạnh nhạt gạt đi",
      "đứng dậy"
    ],
    "note": "Mục 0 & 4: Hạn chế từ giật cục \"phắt\", thay bằng động tác tự nhiên."
  },
  {
    "id": "00d-25",
    "code": "00d.25",
    "label": "Nhãn dẫn thoại & cảm xúc công nghiệp (chốt hạ, tỉnh bơ, kè sát...)",
    "pattern": "(?<![\\p{L}\\p{N}])(?:chốt hạ|tỉnh bơ|nụ cười xã giao sắc sảo|bật cười khẽ|kè sát|biết điều)(?![\\p{L}\\p{N}])",
    "flags": "giu",
    "severity": "warning",
    "replacements": [
      "thản nhiên nói",
      "cười khẽ",
      "theo sát sau lưng"
    ],
    "note": "Mục 0 & 4: Xóa nhãn dẫn thoại công nghiệp hoặc thay bằng dẫn thoại tự nhiên ở 00c Mục 1."
  },
  {
    "id": "00d-26",
    "code": "00d.26",
    "label": "Từ sượng cố hữu (\"tắt ngấm\", \"lực đánh\", \"khoan bước\", \"khóa ấn\")",
    "pattern": "(?<![\\p{L}\\p{N}])(?:tắt ngấm|lực đánh|khoan bước|khóa ấn|trượt êm)(?![\\p{L}\\p{N}])",
    "flags": "giu",
    "severity": "error",
    "replacements": [
      "tắt",
      "sức quét",
      "dừng bước",
      "nhỏ máu nhận chủ",
      "dễ dàng trượt"
    ],
    "note": "Mục 0 & 4: Bắt buộc đổi sang từ chuẩn 00c."
  },
  {
    "id": "00d-27",
    "code": "00d.27",
    "label": "Sáo ngữ so sánh & miêu tả sượng (trơ như gỗ mục, lạnh băng, mặt cắt không còn giọt máu...)",
    "pattern": "(?<![\\p{L}\\p{N}])(?:trơ như gỗ mục|chân nện mạnh xuống|mặt cắt không còn giọt máu|lạnh băng|cái rét ngọt|bùng phát khí thế|quấn ánh sáng dày đặc)(?![\\p{L}\\p{N}])",
    "flags": "giu",
    "severity": "warning",
    "replacements": [
      "trơ trơ",
      "đáp xuống",
      "sắc mặt tái nhợt",
      "lạnh lẽo",
      "giá rét đầu đông",
      "rút vũ khí",
      "gia trì ma lực"
    ],
    "note": "Mục 4 & 00c: Đổi toàn bộ cụm sáo sang động từ/tính từ gọn chuẩn Tây huyễn."
  },
  {
    "id": "00d-28",
    "code": "00d.28",
    "label": "Cụm đệm thừa & sến cần cắt bỏ (mồ hôi mịn, như sương gặp nắng, không nói thừa...)",
    "pattern": "(?<![\\p{L}\\p{N}])(?:mồ hôi mịn|như sương gặp nắng|hòa vào con suối ngầm cổ xưa|không nói thừa|không kịp nghĩ nhiều|đủ sức nghiền nát cả một mảng tường|một hạt bụi cũng không lọt vào được|thổi rát cả da mặt|đồng tử xanh thẳm thoáng lóe tia sáng)(?![\\p{L}\\p{N}])",
    "flags": "giu",
    "severity": "warning",
    "replacements": [
      "không nói nhiều",
      "không chần chờ"
    ],
    "note": "Mục 4: Cắt bỏ hoàn toàn cụm sáo ngữ phóng đại / đệm thừa của AI."
  },
  {
    "id": "00d-29",
    "code": "00d.29",
    "label": "Đo thời gian suy nghĩ bằng giây/nhịp thở sượng",
    "pattern": "(?<![\\p{L}\\p{N}])(?:trầm ngâm hai giây|lấy một giây|tim đập hụt một nhịp|mấy hơi thở|giữa hai nhịp chân|vài nhịp)(?![\\p{L}\\p{N}])",
    "flags": "giu",
    "severity": "style",
    "replacements": [
      "hơi suy tư rồi nói",
      "chốc lát",
      "một thoáng",
      "một bước"
    ],
    "note": "Mục 0 & 4: Không đếm giây cho suy nghĩ hay dùng nhịp thở đo thời gian."
  },
  {
    "id": "00d-30",
    "code": "00d.30",
    "label": "Sáo ngữ dịch máy AI (ớn lạnh sống lưng / không thể không / thở phào không biết đang nín)",
    "pattern": "(?<![\\p{L}\\p{N}])(?:một luồng ớn lạnh chạy dọc sống lưng|không thể không nhận ra|thở phào một hơi[^.\\n]{0,25}không hề biết mình đang nín giữ|sự im lặng nặng nề bao trùm không gian)(?![\\p{L}\\p{N}])",
    "flags": "giu",
    "severity": "error",
    "replacements": [
      "hơi lạnh thấu xương",
      "rõ ràng nhận thấy",
      "thở phào một hơi",
      "không gian tĩnh lặng"
    ],
    "note": "Cấm tuyệt đối cấu trúc văn dịch máy tiếng Anh."
  },
  {
    "id": "00d-31",
    "code": "00d.31",
    "label": "Cụm tự chế sượng khác (vơi sạch, đọc chú ngữ, chém ngọt, đồng loạt thở phào...)",
    "pattern": "(?<![\\p{L}\\p{N}])(?:vơi sạch|đọc chú ngữ|chém ngọt|ngoạm ngang|khoảng trống huơ|kẻ đầu đất|công tử bột|khinh khỉnh|đồng loạt thở phào nhẹ nhõm|Khế Ước Ma Pháp Quyển Trục bản gốc|dòng chữ sắc nét đập thẳng vào mắt)(?![\\p{L}\\p{N}])",
    "flags": "giu",
    "severity": "warning",
    "replacements": [
      "niệm chú",
      "chém đứt phăng",
      "Khế Ước Ma Pháp",
      "thở phào một hơi"
    ],
    "note": "Mục 4: Thay cụm tự chế sượng của AI bằng từ vựng chuẩn 00c."
  },
  {
    "id": "00d-32",
    "code": "00d.32",
    "label": "Thuật ngữ đường dẫn trận pháp sai (rãnh đá, rãnh sáng, đường rãnh khắc...)",
    "pattern": "(?<![\\p{L}\\p{N}])(?:vòng trận|đường rãnh khắc|đường rãnh sáng|rãnh khắc chìm|rãnh đá|rãnh sáng|rãnh dẫn|rãnh phụ|nhánh dẫn|đường rãnh nhánh|giao điểm rãnh dẫn|điểm giao rãnh đá|mạch dẫn năng(?!\\s+lượng))(?![\\p{L}\\p{N}])",
    "flags": "giu",
    "severity": "error",
    "replacements": [
      "mạch trận",
      "mạch dẫn năng lượng",
      "giao điểm mạch trận",
      "mắt trận"
    ],
    "note": "Mục 0 & 5 (đối chiếu 00c Mục 3): Gọi thống nhất là \"mạch trận\" hoặc \"mạch dẫn năng lượng\"."
  },
  {
    "id": "00d-33",
    "code": "00d.33",
    "label": "Linh kiện trận pháp & ẩn thân sai (vân khắc, nguồn nuôi, nút trận, ẩn tức)",
    "pattern": "(?<![\\p{L}\\p{N}])(?:vân khắc|đường vân|nguồn nuôi|nút trận|ẩn tức)(?![\\p{L}\\p{N}])",
    "flags": "giu",
    "severity": "error",
    "replacements": [
      "mạng lưới Phù Văn",
      "mạch trận",
      "cung cấp năng lượng",
      "linh kiện trận",
      "mắt trận",
      "ẩn thân",
      "ẩn nấp"
    ],
    "note": "Mục 5 & 00c Mục 3–4: Chuẩn hóa linh kiện trận và động từ ẩn thân."
  },
  {
    "id": "00d-34",
    "code": "00d.34",
    "label": "Ghép từ sai collocation (vết đau, tanh lợm giọng, hàn khí sắc lẹm, cổ ngữ thông dụng...)",
    "pattern": "(?<![\\p{L}\\p{N}])(?:vết đau|mảnh tênh xẻ ngang|tanh lợm giọng|hàn khí sắc lẹm|rò ra|vòng dây thừng|xếp khít từng mạch|cổ ngữ thông dụng)(?![\\p{L}\\p{N}])",
    "flags": "giu",
    "severity": "error",
    "replacements": [
      "cơn đau",
      "chỗ đau",
      "mùi tanh nồng",
      "luồng gió sắc lạnh",
      "rò rỉ",
      "dây trói",
      "xếp khít từng viên",
      "ngôn ngữ thông dụng"
    ],
    "note": "Mục 5: Sửa lỗi ghép danh–tính từ sai vật lý và sai chuẩn từ điển 00c."
  },
  {
    "id": "00d-35",
    "code": "00d.35",
    "label": "Từ thừa nghĩa \"nhanh\" (liếc nhanh, quét nhanh, ghi nhanh, đảo nhanh)",
    "pattern": "(?<![\\p{L}\\p{N}])(?:liếc nhanh|quét nhanh|ghi nhanh|đảo nhanh)(?![\\p{L}\\p{N}])",
    "flags": "giu",
    "severity": "warning",
    "replacements": [
      "liếc",
      "quan sát",
      "đưa mắt nhìn"
    ],
    "note": "Mục 0, 4 & 5: Cắt chữ \"nhanh\" thừa nghĩa sau động từ thị giác ngắn."
  },
  {
    "id": "00d-36",
    "code": "00d.36",
    "label": "Cụm pleonasm & ước lượng cảm giác gượng (bước chậm rãi từ từ, dịu đi quá nửa, dội ngược gấp đôi...)",
    "pattern": "(?<![\\p{L}\\p{N}])(?:bước chậm rãi từ từ|đứng sững bất động tại chỗ không nhúc nhích|dịu đi quá nửa|dội ngược gấp đôi|ba nhịp nữa|chờ hai hơi)(?![\\p{L}\\p{N}])",
    "flags": "giu",
    "severity": "warning",
    "replacements": [
      "chậm rãi bước",
      "bất động tại chỗ",
      "cơn đau dịu đi",
      "phản ngược dữ dội",
      "ngay lập tức"
    ],
    "note": "Mục 5: Bỏ từ đồng nghĩa chồng chéo và bỏ phân số/con số ước lượng cảm giác gượng."
  },
  {
    "id": "00d-37",
    "code": "00d.37",
    "label": "Chồng động từ lệch trục (đánh sập tung, giật tay lùi lại, bước rõ ra)",
    "pattern": "(?<![\\p{L}\\p{N}])(?:đánh sập tung|giật tay lùi lại|bước rõ ra|lạnh lẽo âm u đến rợn người)(?![\\p{L}\\p{N}])",
    "flags": "giu",
    "severity": "warning",
    "replacements": [
      "đánh bật tung",
      "đánh sập",
      "rụt tay về",
      "bật lùi nửa bước",
      "vẻ lạnh lẽo"
    ],
    "note": "Mục 5: Chỉ chọn 1 động từ chính dứt khoát, không chồng 2 động từ lệch hướng."
  },
  {
    "id": "00d-38",
    "code": "00d.38",
    "label": "Sai lượng từ & động từ Kỹ Năng Thủy Tinh (quyển/cuốn thủy tinh, nuốt trọn thủy tinh)",
    "pattern": "(?<![\\p{L}\\p{N}])(?:(?:quyển|cuốn)\\s+Kỹ Năng Thủy Tinh|nuốt trọn[^.\\n]{0,20}Thủy Tinh)(?![\\p{L}\\p{N}])",
    "flags": "giu",
    "severity": "error",
    "replacements": [
      "viên Kỹ Năng Thủy Tinh",
      "hấp thu viên thủy tinh"
    ],
    "note": "Mục 5 & 00c Mục 5: Kỹ Năng Thủy Tinh bắt buộc dùng lượng từ \"viên\" và động từ \"hấp thu\"."
  },
  {
    "id": "00d-39",
    "code": "00d.39",
    "label": "Dấu backtick (`) code lọt vào văn xuôi tiểu thuyết",
    "pattern": "`[^`]+`",
    "flags": "giu",
    "severity": "error",
    "replacements": [],
    "note": "Mục 5: Cấm chèn dấu backtick Markdown code trong bản thảo văn xuôi."
  },
  {
    "id": "00d-40",
    "code": "00d.40",
    "label": "Từ lén lút thừa trước suy nghĩ nội tâm (\"âm thầm đo/đánh giá/suy tính\")",
    "pattern": "(?<![\\p{L}\\p{N}])(?:âm thầm\\s+(?:đo|đánh giá|suy tính|quan sát|nghĩ|tính toán)|lơ đãng đảo mắt)(?![\\p{L}\\p{N}])",
    "flags": "giu",
    "severity": "style",
    "replacements": [
      "thầm tính",
      "quan sát",
      "thoáng liếc qua"
    ],
    "note": "Mục 6: Cấm ghép \"âm thầm\" trước động từ suy nghĩ nội tâm."
  },
  {
    "id": "00d-41",
    "code": "00d.41",
    "label": "Chuỗi động tác chân vi mô rườm rà trong chiến đấu",
    "pattern": "(?<![\\p{L}\\p{N}])(?:đạp mũi chân|mũi chân điểm nhẹ|bật chéo|trượt ngang|mượn đà lao chéo)(?![\\p{L}\\p{N}])",
    "flags": "giu",
    "severity": "style",
    "replacements": [
      "nhảy lên né",
      "nghiêng người",
      "dùng Tật Ảnh Bộ né sang một bên",
      "lao thẳng tới"
    ],
    "note": "Mục 6 & 00c Mục 4: Thay chuỗi vi mô thừa bằng động từ thẳng dứt khoát."
  },
  {
    "id": "00d-42",
    "code": "00d.42",
    "label": "Câu kết kiểu \"trailer\" / dự báo sến",
    "pattern": "(?<![\\p{L}\\p{N}])(?:chính thức bắt đầu|sắp có biến lớn|một cơn bão lớn sắp sửa|chỉ mới là khởi đầu)(?![\\p{L}\\p{N}])",
    "flags": "giu",
    "severity": "warning",
    "replacements": [],
    "note": "Mục 0 & 6: Cấm câu kết chương/cảnh kiểu trailer thuyết minh trước tương lai."
  },
  {
    "id": "00d-43",
    "code": "00d.43",
    "label": "Từ cấm người bản địa (\"niệm tay\")",
    "pattern": "(?<![\\p{L}\\p{N}])(?:niệm tay)(?![\\p{L}\\p{N}])",
    "flags": "giu",
    "severity": "error",
    "replacements": [
      "niệm chú",
      "tay không niệm chú"
    ],
    "note": "Mục 7: Trong văn xuôi/thoại bản địa bắt buộc dùng \"niệm chú\", cấm viết tắt kỹ thuật \"niệm tay\"."
  },
  {
    "id": "00d-44",
    "code": "00d.44",
    "label": "Đơn vị đo cổ (canh giờ, khắc, thước, dặm) lọt vào khung [...] của AI Lilith",
    "pattern": "\\[[^\\]\\n]*\\b(?:canh giờ|nửa khắc|một khắc|thước|dặm|tấc)\\b[^\\]\\n]*\\]",
    "flags": "giu",
    "severity": "error",
    "replacements": [],
    "note": "Mục 0 & 7 (và 00a Mục 4): Thông báo [...] của Lilith bắt buộc dùng giờ, phút, giây, mét, độ C."
  }
],
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    {
      id: '22222222-1111-4111-8111-000000000005',
      project_id: SEED_PROJECT_ID,
      doc_key: 'tone_1',
      title: 'Tông 1 · Đời Thường & Hài Bựa',
      content_md: DOC_TONE_1_MD,
      structured_json: [
        {
          id: 't1',
          code: 'tone_1',
          label: 'Tông 1 · Đời thường & Hài bựa',
          pattern: 'mộc gọn, trợ từ thoại tự nhiên, tự giễu ngắn gọn, cà khịa Lilith',
          tone_scope: ['tone_1'],
          note: 'Lướt nhanh việc thường 2–3 câu, dừng tung hứng đúng chỗ vui.',
        },
      ],
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    {
      id: '22222222-1111-4111-8111-000000000006',
      project_id: SEED_PROJECT_ID,
      doc_key: 'tone_2',
      title: 'Tông 2 · Chế Tạo & Suy Luận',
      content_md: DOC_TONE_2_MD,
      structured_json: [
        {
          id: 't2',
          code: 'tone_2',
          label: 'Tông 2 · Chế tạo & Suy luận',
          pattern: 'trình tự thao tác chặt mộc, suy luận thiệt-hơn thực dụng, kiểm soát tiêu hao Tinh Thần Lực',
          tone_scope: ['tone_2'],
          note: 'Dùng cho luyện dược, khắc Phù Văn, giải cơ quan và tính toán thương hội.',
        },
      ],
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    {
      id: '22222222-1111-4111-8111-000000000007',
      project_id: SEED_PROJECT_ID,
      doc_key: 'tone_3',
      title: 'Tông 3 · Chiến Đấu & Sinh Tử',
      content_md: DOC_TONE_3_MD,
      structured_json: [
        {
          id: 't3',
          code: 'tone_3',
          label: 'Tông 3 · Chiến đấu & Sinh tử',
          pattern: 'tách đoạn 1–2 câu, câu ngắn 4–12 từ, từ tượng thanh chốt đòn tách dòng riêng',
          tone_scope: ['tone_3'],
          note: 'Giữ đầu lạnh, tính nước phối hợp tổ đội và chốt trận gọn gàng.',
        },
      ],
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    {
      id: '22222222-1111-4111-8111-000000000008',
      project_id: SEED_PROJECT_ID,
      doc_key: 'tone_4',
      title: 'Tông 4 · Tình Cảm Tinh Tế',
      content_md: DOC_TONE_4_MD,
      structured_json: [
        {
          id: 't4',
          code: 'tone_4',
          label: 'Tông 4 · Tình cảm tinh tế',
          pattern: 'trực diện, tếu táo tự nhiên, đúng cấp độ quan hệ từng nữ chính',
          tone_scope: ['tone_4'],
          note: 'Chạm cảm xúc đúng điểm bằng ánh mắt, khoảng cách và hành động dứt khoát.',
        },
      ],
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    {
      id: '22222222-1111-4111-8111-000000000009',
      project_id: SEED_PROJECT_ID,
      doc_key: 'skill_outline',
      title: 'Kỹ năng · Bước 1 Lập Dàn Ý Cảnh',
      content_md:
        'Chọn đúng các mã Hồ sơ truyện (01.) xuất hiện thực tế trong chương và chia 2–3 Thẻ Cảnh bám sát Cụm Nhịp của 03. Đại cương Chặng 4 (<=300 từ cho toàn bộ phần cảnh, tối đa 2 nhịp Trọng tâm).',
      structured_json: null,
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    {
      id: '22222222-1111-4111-8111-000000000010',
      project_id: SEED_PROJECT_ID,
      doc_key: 'skill_outline_audit',
      title: 'Kỹ năng · Bước 2 Soi Dàn Ý & Ranh Giới Nhận Thức',
      content_md:
        'Đối chiếu Ma trận nhận thức để chặn tuyệt đối mọi chi tiết thuộc [MC CHƯA BIẾT] / CẤM LỘ (AI Lilith vô hình, Linh Trù Sư của Mia, Thần Hi 2/3 cấm dùng tại Ravenfall, Lilith Mốc 0 chỉ quét thị giác <=0,5m) và kiểm tra Danh sách cấm lặp.',
      structured_json: null,
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    {
      id: '22222222-1111-4111-8111-000000000011',
      project_id: SEED_PROJECT_ID,
      doc_key: 'skill_draft',
      title: 'Kỹ năng · Bước 3 Viết Bản Thảo Theo Cảnh',
      content_md:
        'Viết tiếp mượt mà từ đoạn nối 200–250 từ cuối chương trước, tuân thủ tuyệt đối Khóa Cứng Top 5 của 00a. (Ma Lực & 108 Kinh Mạch, Lilith gọi "chủ nhân" và dùng đơn vị hiện đại trong [...], xưng hô ta – ngươi), giữ đoạn ngắn thoáng mắt trên điện thoại.',
      structured_json: null,
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    {
      id: '22222222-1111-4111-8111-000000000012',
      project_id: SEED_PROJECT_ID,
      doc_key: 'skill_logic',
      title: 'Kỹ năng · Bước 4 Soi Logic & Chỉ Số',
      content_md:
        'Đối chiếu Chỉ số & Kho đồ của Ryan (24 tuổi, Sơ Nhị 21/21/23/11, trần Sơ cấp 48, 5 kim 97 ngân, Thần Hi 2/3, Ngọc Bội nứt, Lilith Mốc 0 <=0,5m, không đỡ trực diện đòn Trung cấp 1,6–4 tấn) và các quy luật [W1]–[W5] của Chặng 4.',
      structured_json: null,
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    {
      id: '22222222-1111-4111-8111-000000000013',
      project_id: SEED_PROJECT_ID,
      doc_key: 'skill_style',
      title: 'Kỹ năng · Bước 5 Soi Văn Phong Tây Huyễn',
      content_md:
        'Soi lỗi ngữ nghĩa theo bản 00d. rút gọn và đề xuất câu sửa giàu chất Tây huyễn theo 00c.: xóa nội cảm NPC ngoài POV, cắt tính từ trang trí/nhãn tĩnh không biến động, tách đoạn 1–2 câu cho cảnh hành động/cơ quan và giữ đúng giọng Ryan – Julia – Mia – Lilith.',
      structured_json: null,
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    {
      id: '22222222-1111-4111-8111-000000000014',
      project_id: SEED_PROJECT_ID,
      doc_key: 'skill_lockin',
      title: 'Kỹ năng · Bước 7 Khóa Sổ & Trích Xuất Biến Động',
      content_md:
        'Xuất tóm tắt chương <=120 từ, danh sách cấm lặp cho chương kế tiếp và danh sách Biến động JSON cập nhật Hồ sơ truyện 01. / Lưu trữ 02. / Tiến độ 03. / Chỉ số & Kho đồ.',
      structured_json: null,
      updated_at: '2026-12-26T05:15:00.000Z',
    },
  ],
  codex_entries: [
    {
      id: '33333333-1111-4111-8111-000000000001',
      project_id: SEED_PROJECT_ID,
      code: 'CHAR_LILITH',
      category: 'character',
      name: 'AI Lilith',
      aliases: ['Chùm sáng trắng', 'Nữ Thần Vương Raphael'],
      status: 'active',
      one_line_index: 'AI đồng hành Mốc 0 (<=0,5m, đơn luồng), vô hình tuyệt đối, luôn gọi Ryan là "chủ nhân".',
      public_layer: 'Hoàn toàn vô hình và không tồn tại với mọi người ngoài; chỉ mình Ryan nhìn thấy và giao tiếp trong đầu.',
      secret_layer: 'Mốc 0 chùm sáng trắng cỡ nắm tay (quét thị giác <=0,5m, chưa chạy nền 24/7, dừng Mô Phỏng ~12% Tinh Thần Lực); lưu 6 Phù Văn Sơ cấp; bản chất sâu nhất là tàn hồn Nữ Thần Vương Raphael (cấm lộ trước Mốc 6).',
      voice_speech: 'Thoại đặt trong khung [...], xưng ta – ngươi, gọi Ryan là "chủ nhân", dùng đơn vị hiện đại (giờ, phút, giây, mét, độ C), đôi lúc cà khịa tinh quái.',
      current_state: 'Mốc 0; vừa hỗ trợ Ryan thu thập, phân tích và suy luận sơ đồ mạch kép đại sảnh cơ quan mở đại môn Điện Trùm tầng 40.',
      metadata: { tier: 0, hard_anchor: true },
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    {
      id: '33333333-1111-4111-8111-000000000002',
      project_id: SEED_PROJECT_ID,
      code: 'CHAR_RYAN',
      category: 'character',
      name: 'Ryan',
      aliases: ['Đội trưởng Ảnh Lang', 'Ryan tiên sinh', 'Ảnh Kiếm Sĩ'],
      status: 'active',
      one_line_index: 'MC 24 tuổi, Ảnh Kiếm Sĩ Sơ cấp Nhị Giai (21/21/23/11), Đội trưởng Ảnh Lang cấp C.',
      public_layer: 'Mạo hiểm giả cấp C (Bạch Ngân Huy Chương), Đội trưởng Ảnh Lang Tiểu Đội, đối tác phối phương dược thủy của Thương hội Violet.',
      secret_layer: 'Xuyên việt giả sở hữu AI Lilith Mốc 0, Độ thân hòa Ma Lực Đỉnh cấp, Tiến Hóa Dược Tề Nguyên Bản (+20% trần Sơ cấp = 48), Tinh Hải Minh Tưởng Pháp Bậc 7 (Khế ước cấm truyền), giữ Thần Hi dây chuyền 2/3 lần và Truyền Âm Ngọc Bội nứt.',
      voice_speech: 'Thực tế, cẩn trọng, miệng độc nhưng trọng tình nghĩa; độc thoại tính thiệt hơn kèm cảm thán hài ngắn ("Đậu phộng!", "Mẹ nó!"); xưng ta – ngươi với dàn nữ chính.',
      current_state: 'Đang nghỉ ngắn trước đại môn Điện Trùm tầng 40 (Bí Cảnh Trùng Điệp); bình an nhưng hao rõ rệt Tinh Thần Lực sau khi dẫn Ma Lực nối thông đại trận cơ quan.',
      metadata: { tier: 1, is_mc: true },
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    {
      id: '33333333-1111-4111-8111-000000000003',
      project_id: SEED_PROJECT_ID,
      code: 'CHAR_MIA',
      category: 'character',
      name: 'Mia',
      aliases: ['Dạ Ảnh Miêu', 'Linh Trù Sư'],
      status: 'active',
      one_line_index: 'Thiếu nữ Dạ Ảnh Miêu 18 tuổi, Linh Trù Sư Sơ Nhất (vỏ bọc Trù Sư cấp F), cảm tri bóng tối 15–25m.',
      public_layer: 'Thành viên cấp F (Thiết Mộc Huy Chương) của Ảnh Lang Tiểu Đội, cựu tiếp tân Công Hội, khai chức nghiệp Trù Sư thường, thính giác và khứu giác nhạy bén.',
      secret_layer: 'Chức nghiệp biến dị ẩn Sơ cấp Nhất Giai Linh Trù Sư (Linh Vị Điều Hòa + Ngưng Linh C1 luyện 4 loại Linh Hoàn; vỏ bọc trước người ngoài gọi là "bánh lương khô dược thảo"); nắm bột cầm máu gia truyền Dạ Ảnh Miêu.',
      voice_speech: 'Hiền lành, lễ phép nhưng dứt khoát khi nguy cấp; xưng ta – ngươi với Ryan, gọi Julia là "Julia tỷ tỷ".',
      current_state: 'Thể trạng sung mãn, vừa bắt chấn động cứu Ryan khỏi hố sập đại sảnh cơ quan; trong túi da còn đúng 1 viên Tam Vị Linh Hoàn cuối (dược lực nhạt ~25–30%).',
      metadata: { tier: 1 },
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    {
      id: '33333333-1111-4111-8111-000000000004',
      project_id: SEED_PROJECT_ID,
      code: 'CHAR_JULIA',
      category: 'character',
      name: 'Julia',
      aliases: ['Chính cung Mục Sư', 'Mục Sư tự do'],
      status: 'active',
      one_line_index: 'Chính cung 18 tuổi, Mục Sư tự do Sơ Nhất cấp F, sở hữu Thánh Ân Dư Vận & Thánh Quang cực phẩm.',
      public_layer: 'Mục Sư tự do Sơ cấp Nhất Giai, thành viên cấp F Ảnh Lang Tiểu Đội, con gái chủ Bán Nguyệt Tửu Quán, tay không niệm chú hệ Quang.',
      secret_layer: 'Thiên phú Thánh Quang Thân Thiện cực phẩm (từng từ chối tranh Thánh Nữ Quang Minh Giáo Hội); Đặc tính Thánh Ân Dư Vận kéo dài hồi thương sau khi dừng thi pháp; chưa biết sự tồn tại của AI Lilith.',
      voice_speech: 'Ấm áp, đảm đang, chín chắn nhưng đôi lúc trêu ngược tinh nghịch; xưng ta – ngươi với Ryan & Mia, gọi Mia bằng tên.',
      current_state: 'Đang nghỉ trước đại môn Điện Trùm tầng 40; đã uống 1 bình dược tề hồi ma lực sau khi duy trì Thánh Quang giữ tỉnh táo cho cả nhóm qua đại sảnh cơ quan.',
      metadata: { tier: 1 },
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    {
      id: '33333333-1111-4111-8111-000000000005',
      project_id: SEED_PROJECT_ID,
      code: 'CHAR_VIVIAN',
      category: 'character',
      name: 'Vivian Violet',
      aliases: ['Chủ Thương hội Violet', 'Tiểu thư Violet'],
      status: 'active',
      one_line_index: 'Nữ chủ Thương hội Violet 23 tuổi (Học Đồ), đồng minh thân tín nắm độc quyền 2 dược thủy của Ryan.',
      public_layer: 'Chủ Thương hội Violet tại Nội thành Ravenfall, vừa được Giáo Hội minh oan trả tài sản và mua trọn phần vốn đổng sự cũ.',
      secret_layer: 'Biết tên/mặt thật Ryan đứng sau Trị Liệu Dược Thủy 30% & Giải Độc Dược Thủy; giấu nội tình cha mất tích; chưa biết AI Lilith và Linh Trù Sư của Mia.',
      voice_speech: 'Khôn ngoan, quyết đoán, trọng chữ tín; riêng tư xưng ta – ngươi với Ryan, trước người ngoài gọi "Ryan tiên sinh".',
      current_state: 'Đang chấn chỉnh dược phường chia công đoạn bảo mật tại Nội thành Ravenfall, chờ Ryan trở về bàn kế hoạch phản công Thương hội Hắc Nha.',
      metadata: { tier: 1 },
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    {
      id: '33333333-1111-4111-8111-000000000006',
      project_id: SEED_PROJECT_ID,
      code: 'NPC_WALTER',
      category: 'character',
      name: 'Walter',
      aliases: ['Quản gia Walter'],
      status: 'active',
      one_line_index: 'Quản gia trung thành tóc hoa râm của Thương hội Violet, gọi Ryan là "Ryan tiên sinh".',
      public_layer: 'Quản gia điều hành hậu cần và dược phường Thương hội Violet tại Ravenfall.',
      secret_layer: 'Biết Ryan là chủ 2 phối phương độc quyền và chỗ dựa của Vivian; chưa biết AI Lilith hay Linh Trù Sư.',
      voice_speech: 'Điềm tĩnh, lễ độ; luôn gọi Vivian là "tiểu thư" và gọi Ryan là "Ryan tiên sinh".',
      current_state: 'Cùng Vivian coi sóc trụ sở và dược phường Violet tại Nội thành Ravenfall.',
      metadata: {},
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    {
      id: '33333333-1111-4111-8111-000000000007',
      project_id: SEED_PROJECT_ID,
      code: 'NPC_GARRICK',
      category: 'character',
      name: 'Garrick',
      aliases: ['Đội trưởng Thẩm Phán Kỵ Sĩ'],
      status: 'active',
      one_line_index: 'Đội trưởng Thẩm Phán Kỵ Sĩ Trung cấp Nhị Giai, chỉ huy trưởng đoàn viễn chinh tầng 40.',
      public_layer: 'Chỉ huy Thẩm Phán Kỵ Sĩ Quang Minh Giáo Hội tại Ravenfall (Trung cấp Nhị Giai, sẹo gò má trái), sử dụng trường kiếm gia trì ma lực và Chân Ngôn Pháp Bàn.',
      secret_layer: 'Nắm hồ sơ mật vụ Bramwell bị Thực Hồn Ký Sinh Ma ký sinh (phong tỏa bên ngoài là "nổ kho Ma Tinh"); chưa biết AI Lilith và Linh Trù Sư.',
      voice_speech: 'Nghiêm thẳng, ít lời, công bằng; dùng ta – ngươi chuẩn chỉ huy.',
      current_state: 'Đang chỉ huy đoàn nghỉ ngắn trước đại môn Điện Trùm tầng 40 và đánh giá rất cao công mở đường của Ảnh Lang.',
      metadata: {},
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    {
      id: '33333333-1111-4111-8111-000000000008',
      project_id: SEED_PROJECT_ID,
      code: 'NPC_ALDEN',
      category: 'character',
      name: 'Alden',
      aliases: ['Phó hội trưởng Công Hội'],
      status: 'active',
      one_line_index: 'Phó hội trưởng tạm quyền Công Hội Ravenfall (Trung cấp Nhất Giai), đồng chỉ huy viễn chinh.',
      public_layer: 'Phó hội trưởng tạm quyền Công Hội Mạo Hiểm Giả Ravenfall (Trung cấp Nhất Giai, lực nền 1,6–4 tấn, cảm tri 10–50m).',
      secret_layer: 'Biết nội tình phong tỏa vụ Bramwell; chiếu cố Mia và ghi nhận năng lực phá giải cơ quan của Ryan; chưa biết AI Lilith hay Linh Trù Sư.',
      voice_speech: 'Điềm tĩnh, nghiêm nghị, công tư phân minh; đôi lúc dùng trợ từ cảm thán nhẹ.',
      current_state: 'Đang cùng Garrick cho đoàn nghỉ hồi sức tại đại sảnh cơ quan trước khi bước xuống Điện Trùm tầng 40.',
      metadata: {},
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    {
      id: '33333333-1111-4111-8111-000000000009',
      project_id: SEED_PROJECT_ID,
      code: 'NPC_DARIUS',
      category: 'character',
      name: 'Darius Vance',
      aliases: ['Hội trưởng Hắc Nha'],
      status: 'active',
      one_line_index: 'Hội trưởng Thương hội Hắc Nha thực dụng tàn nhẫn, đang ôm hận Ryan & Violet.',
      public_layer: 'Hội trưởng Thương hội Hắc Nha tại Ravenfall, đối thủ cạnh tranh trực tiếp với Thương hội Violet.',
      secret_layer: 'Độc lập với phe Thâm Uyên; đã biết Ryan (Cấp C, Sơ Nhị) đứng sau 2 dược thủy độc quyền của Violet sau lần bị Ryan bức lùi tại dược phường.',
      voice_speech: 'Thực dụng, lạnh lùng, tàn nhẫn theo luật tranh đấu thương hội.',
      current_state: 'Đang rình cơ hội chèn ép nguồn thu mua thảo dược tại Ravenfall.',
      metadata: {},
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    {
      id: '33333333-1111-4111-8111-000000000010',
      project_id: SEED_PROJECT_ID,
      code: 'NPC_TORIN',
      category: 'character',
      name: 'Torin',
      aliases: ['Tiên phong râu quai nón'],
      status: 'active',
      one_line_index: 'Mạo hiểm giả tuyến tiên phong Sơ Nhị+ dùng đại kiếm, nể phục cảm tri của Mia.',
      public_layer: 'Đại hán râu quai nón dùng đại kiếm thuộc nhóm 12 mạo hiểm giả tiên phong viễn chinh Hầm Ngục Raven.',
      secret_layer: 'Từng xem nhẹ cấp F nhưng sau khi Mia báo trước ổ phục kích Hắc Ảnh Tri Chu ở tầng 26 đã hoàn toàn nể phục; chưa biết Linh Trù Sư.',
      voice_speech: 'Thẳng miệng, bộc trực, tôn trọng người có bản lĩnh thực chiến.',
      current_state: 'Đang nghỉ cùng tuyến tiên phong trước đại môn Điện Trùm tầng 40.',
      metadata: {},
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    {
      id: '33333333-1111-4111-8111-000000000011',
      project_id: SEED_PROJECT_ID,
      code: 'LOC_TANG40',
      category: 'location',
      name: 'Bí Cảnh Trùng Điệp · Điện Trùm Tầng 40',
      aliases: ['Bí Cảnh Trùng Điệp', 'Điện Trùm tầng 40', 'Đại sảnh cơ quan'],
      status: 'active',
      one_line_index: 'Bí cảnh cổ nối tầng 39–40 Hầm Ngục Raven; cửa đá khóa đường lui, đại môn Điện Trùm vừa mở.',
      public_layer: 'Không gian đá Phù Văn cổ nối cuối Hầm Ngục Raven (Cấp C, 40 tầng); lối về bị khối đá Phù Văn phản chấn khóa kín.',
      secret_layer: 'Kích hoạt do đáy hồ Linh Tuyền cạn + dư chấn Thông Đạo làm lệch địa mạch (Ryan chưa biết nguyên nhân này); bên dưới Điện Trùm có Khôi Lỗi Phù Văn Cổ Đại (Trung Nhất) giữ Bảo Rương Bạch Ngân.',
      voice_speech: '',
      current_state: 'Đại sảnh cơ quan đã giải thông và tắt hết bẫy/trường nhiễu; đại môn dẫn xuống Điện Trùm tầng 40 đã mở rộng.',
      metadata: { hard_constraint: '[Bí Cảnh Trùng Điệp · Tầng 40 — Cửa đá Phù Văn khóa kín đường lui, chém vũ lực bị phản chấn]' },
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    {
      id: '33333333-1111-4111-8111-000000000012',
      project_id: SEED_PROJECT_ID,
      code: 'LOC_RAVENFALL',
      category: 'location',
      name: 'Thành Ravenfall & Tiểu Viện Tây',
      aliases: ['Thành Ravenfall', 'Tiểu viện Tây Nội thành', 'Dược phường Violet'],
      status: 'active',
      one_line_index: 'Trọng trấn Hầm Ngục 3 khu Ngoại/Nội/Thượng thành; hậu phương có tiểu viện 60 kim & dược phường Violet.',
      public_layer: 'Trọng trấn Hầm Ngục vương quốc Lothian, cổng kiểm soát nghiêm; vụ Bramwell được công bố là "nổ kho Ma Tinh".',
      secret_layer: 'Vật liệu Chuyển chức Trung cấp sắp cạn sạch vì chiến sự Solkar và dư âm điều tra nhà Ironwood.',
      voice_speech: '',
      current_state: 'Đầu Tháng 9/10026; Vivian & Walter giữ dược phường Nội thành trong lúc quân viễn chinh xuống tầng 40.',
      metadata: { hard_constraint: '[Thành Ravenfall — Phong tỏa tin Bramwell thành "nổ kho Ma Tinh", cấm dùng Thần Hi 2/3]' },
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    {
      id: '33333333-1111-4111-8111-000000000013',
      project_id: SEED_PROJECT_ID,
      code: 'LAW_LINHHOAN',
      category: 'mechanic_law',
      name: 'Tam Vị Linh Hoàn & Quy Luật Xói Mòn',
      aliases: ['Tam Vị Linh Hoàn', 'Bánh lương khô dược thảo'],
      status: 'active',
      one_line_index: 'Linh Hoàn C1 của Mia hồi 15–20% cả 3 loại (tối đa 2–3 viên/ngày), tự xói mòn dược lực sau 6–24h.',
      public_layer: 'Trước mặt người ngoài gọi bằng vỏ bọc "bánh lương khô dược thảo" bồi bổ thể lực.',
      secret_layer: 'Kỹ năng cốt lõi Ngưng Linh C1 của Linh Trù Sư Mia; Vòng Tay Không Gian thường không ngăn được xói mòn (3–4h nguyên vẹn, 6–8h còn ~50%, 12–24h tan thành bột khô; cất Bảo Tiên Ma Hạp mới giữ được 3–7 ngày).',
      voice_speech: '',
      current_state: 'Ryan & Mia đã kiểm chứng rõ từ Ch.122/124 (cấm diễn như phát hiện mới); viên cuối Mia giữ còn ~25–30% hiệu lực cho trận Điện Trùm Ch.138.',
      metadata: { daily_cap: '2-3 viên/người/ngày' },
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    {
      id: '33333333-1111-4111-8111-000000000014',
      project_id: SEED_PROJECT_ID,
      code: 'LAW_W1_BOSS40',
      category: 'mechanic_law',
      name: '[W1] Khôi Lỗi Phù Văn Cổ Đại (Trùm Tầng 40)',
      aliases: ['Khôi Lỗi Phù Văn Cổ Đại', 'Trùm Khôi Lỗi'],
      status: 'active',
      one_line_index: 'Trùm Trung cấp Nhất Giai (lực 1,6–4 tấn) giữ Điện Trùm tầng 40, Ryan Sơ Nhị cấm đỡ trực diện.',
      public_layer: 'Pho tượng Khôi Lỗi cổ đại trấn giữ Điện Trùm tầng 40 với trận áp chế và 3 trụ tự hồi năng.',
      secret_layer: 'Hạ Trùm mở Bảo Rương Bạch Ngân (Toái Tinh Hô Hấp Pháp Bậc 6, Linh Dịch tôi thể cổ, bộ nhập môn + đồ phổ 4 Phù Văn có Phù Văn Ổn Định khớp mẫu quét Ngọc Bội Luna từ Ch.118) và kích hoạt phong tỏa Hầm Ngục vài tháng.',
      voice_speech: '',
      current_state: 'Đang ngủ im dưới Điện Trùm tầng 40 ngay bên dưới bậc thang đại môn vừa mở.',
      metadata: { realm: 'Trung cấp Nhất Giai (1,6–4 tấn)' },
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    {
      id: '33333333-1111-4111-8111-000000000015',
      project_id: SEED_PROJECT_ID,
      code: 'F-002',
      category: 'foreshadowing',
      name: 'F-002 · Xích Nhung Thảo & Truyền Âm Ngọc Bội Nứt',
      aliases: ['Truyền Âm Ngọc Bội nứt', 'Xích Nhung Thảo'],
      status: 'active',
      one_line_index: '[ĐANG XỬ LÝ] Ngọc bội Luna nứt còn lõi Phù Văn Liên Kết trong túi áo Ryan; nửa kia ở chỗ Rosalia.',
      public_layer: ' Vụ sập tầng 15 được khai vỏ bọc là vướng bẫy cổ Hầm Ngục.',
      secret_layer: 'Luna về báo gia tộc Ashenford âm thầm điều tra nhà Ironwood vụ Xích Nhung Thảo; Lilith đã quét thô 4 Phù Văn Ngọc Bội từ Ch.118 (gồm Ổn Định), chờ đồ phổ tầng 40 và phòng thí nghiệm Vương đô để sửa.',
      voice_speech: '',
      current_state: 'Ryan giữ nửa ngọc bội nứt sát người (ngoài Vòng Không Gian) để duy trì tín hiệu cộng hưởng.',
      metadata: { foreshadow_status: 'open', planted_chapter: 116 },
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    {
      id: '33333333-1111-4111-8111-000000000016',
      project_id: SEED_PROJECT_ID,
      code: 'F-003',
      category: 'foreshadowing',
      name: 'F-003 · Chiến Sự Thú Nhân & Cạn Vật Liệu Trung Cấp',
      aliases: ['Chiến sự Solkar', 'Vật liệu Chuyển chức Trung cấp'],
      status: 'active',
      one_line_index: '[ĐANG XỬ LÝ] Chiến sự biên giới Solkar căng thẳng, vật liệu Chuyển chức Trung cấp tại Ravenfall cạn dần.',
      public_layer: 'Chiến sự Thú Nhân phía Bắc khiến giá vật tư chiến lược leo thang khắp Ravenfall.',
      secret_layer: 'Cuối Chặng 4 vật liệu Trung cấp cạn sạch cộng thêm Hầm Ngục phong tỏa, khóa chặt động cơ buộc Ryan lên Phân viện Astra tại Vương đô Lothian (05.1a).',
      voice_speech: '',
      current_state: 'Ma vật tầng 1–20 dâng lên hung hãn bất thường nhưng sát tầng 39–40 thưa hẳn trước địa chấn.',
      metadata: { foreshadow_status: 'open', planted_chapter: 119 },
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    {
      id: '33333333-1111-4111-8111-000000000017',
      project_id: SEED_PROJECT_ID,
      code: 'F-004',
      category: 'foreshadowing',
      name: 'F-004 · Hậu Vụ Bramwell & Tranh Đấu Hắc Nha',
      aliases: ['Phản công Hắc Nha', 'Sát thủ mặt nạ sắt'],
      status: 'active',
      one_line_index: '[ĐANG XỬ LÝ] Vivian nắm trọn Violet, hẹn Ryan về tung đòn thương nghiệp đánh sập Hắc Nha.',
      public_layer: 'Thương hội Violet vừa thoát phong tỏa, đang bị Thương hội Hắc Nha của Darius Vance dòm ngó chèn ép.',
      secret_layer: 'Sát thủ mặt nạ sắt Ch.125 thuộc hạ Bramwell đã bị Giáo Hội bắt giữ kín; Tiểu mạch 4B Ryan và Vivian sẽ dựng xưởng Bảo Tiên Ma Hạp 3 khâu đánh sập tuyến vận chuyển cốt lõi của Hắc Nha.',
      voice_speech: '',
      current_state: 'Vivian đã thanh lý xong đổng sự cũ, chờ Ryan kết thúc đợt viễn chinh tầng 40 trở về.',
      metadata: { foreshadow_status: 'open', planted_chapter: 105 },
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    {
      id: '33333333-1111-4111-8111-000000000018',
      project_id: SEED_PROJECT_ID,
      code: 'F-005',
      category: 'foreshadowing',
      name: 'F-005 · Kho 6 Phù Văn Sơ Cấp & Tiến Hóa Lilith Mốc 1',
      aliases: ['Kho 6 Phù Văn', 'Tinh Hải Minh Tưởng Pháp'],
      status: 'active',
      one_line_index: '[CHƯA TRẢ] Lilith lưu 6 Phù Văn Sơ cấp; Ryan vừa có cảm nhận đầu tiên khi nối đại trận tầng 40.',
      public_layer: 'Ryan thể hiện nhãn lực nhận biết điểm đứt mạch trận cổ tại Bí Cảnh Trùng Điệp.',
      secret_layer: 'Lilith lưu 6 Phù Văn (Sắc Bén, Khinh Linh, Liên Kết, Truyền Âm, Ghi Nhớ, Ổn Định — chưa tự khắc); thu đồ phổ tầng 40 sẽ nâng kho lên 9 Phù Văn và luyện Tinh Hải Minh Tưởng Pháp Bậc 7 đẩy Tinh Thần 11 -> 20 mở Lilith Mốc 1 ở đầu 4B.',
      voice_speech: '',
      current_state: 'Khóa chặt Lilith ở Mốc 0 suốt 4A; Ryan vừa lần đầu dẫn Ma Lực chạy xuyên đại trận cơ quan ở cuối Ch.137.',
      metadata: { foreshadow_status: 'open', planted_chapter: 116 },
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    {
      id: '33333333-1111-4111-8111-000000000019',
      project_id: SEED_PROJECT_ID,
      code: 'F-007',
      category: 'foreshadowing',
      name: 'F-007 · Hồ Linh Tuyền Rạn Nứt & Dư Chấn Thông Đạo',
      aliases: ['Hồ Linh Tuyền rạn nứt', 'Dư chấn Thông Đạo'],
      status: 'active',
      one_line_index: '[ĐANG XỬ LÝ] Đáy hồ Linh Tuyền cạn + dư chấn Thông Đạo làm lệch địa mạch mở Bí Cảnh tầng 40.',
      public_layer: 'Địa chấn ngầm bất ngờ xảy ra ở ranh tầng 39–40 cuốn đoàn viễn chinh vào Bí Cảnh Trùng Điệp.',
      secret_layer: 'Nguyên nhân thật là đáy hồ Linh Tuyền rạn nứt cộng hưởng dư chấn Thông Đạo Thâm Uyên đêm Ch.129 (Ryan tự gạt nghi vấn nên hiện vẫn CHƯA BIẾT mối liên hệ này); Lilith đang giữ 3 mẫu năng lượng/hoa văn vượt ngưỡng Phân Tích.',
      voice_speech: '',
      current_state: 'Đại môn Điện Trùm tầng 40 đã mở rộng trước mặt đoàn viễn chinh.',
      metadata: { foreshadow_status: 'open', planted_chapter: 123 },
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    {
      id: '33333333-1111-4111-8111-000000000020',
      project_id: SEED_PROJECT_ID,
      code: 'F-008',
      category: 'foreshadowing',
      name: 'F-008 · Cảm Tri Bóng Tối Của Mia & Bài Toán Bảo Quản',
      aliases: ['Ám Dạ Cảm Tri', 'Bảo Tiên Ma Hạp'],
      status: 'active',
      one_line_index: '[ĐANG XỬ LÝ] Mia liên tiếp lập công cảm tri; Linh Hoàn nhạt dược lực thúc đẩy chế Bảo Tiên Ma Hạp.',
      public_layer: 'Mia thể hiện thính giác và khứu giác nhạy bén của tộc Dạ Ảnh Miêu, hai lần cứu đoàn khỏi phục kích và bẫy sập.',
      secret_layer: 'Giữ kín tuyệt đối chức nghiệp biến dị Linh Trù Sư; nhược điểm xói mòn Tam Vị Linh Hoàn khi đi hầm dài ngày sẽ được giải quyết bằng Bảo Tiên Ma Hạp ở Ch.141.',
      voice_speech: '',
      current_state: 'Mia vừa cứu Ryan khỏi hố sập và gió bẫy đại sảnh cơ quan Ch.137; còn giữ viên Linh Hoàn cuối cùng.',
      metadata: { foreshadow_status: 'open', planted_chapter: 134 },
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    // === TẠM KHUẤT TUYẾN (DORMANT) ===
    {
      id: '33333333-1111-4111-8111-000000000021',
      project_id: SEED_PROJECT_ID,
      code: 'CHAR_ALIA',
      category: 'character',
      name: 'Alia Evernight',
      aliases: ['Tiểu thư Evernight', 'Cựu Đội trưởng Blood Rose'],
      status: 'dormant',
      one_line_index: 'Tiểu thư Công tước Evernight 20 tuổi, người yêu của Ryan, đang ở Vương đô Lothian chờ tái ngộ.',
      public_layer: 'Cựu Đội trưởng Blood Rose, tiểu thư gia tộc Công tước Evernight đã theo đoàn kỵ sĩ về Vương đô Lothian.',
      secret_layer: 'Đã vượt ranh giới cuối với Ryan và giữ chung bí mật 2 bảo vật Bí Cảnh; Ryan chưa biết nội tình hôn ước ép buộc với Hoàng tử Richard mà gia tộc nàng đang gánh.',
      voice_speech: 'Lý trí, ngoài nghiêm trong mềm, hay khẽ "Hừ!" khi được khen; xưng ta – ngươi.',
      current_state: 'Tạm khuất tuyến tại Vương đô Lothian (tái ngộ trọng tâm ở 05.1a).',
      metadata: { tier: 1 },
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    {
      id: '33333333-1111-4111-8111-000000000022',
      project_id: SEED_PROJECT_ID,
      code: 'CHAR_SYLVIE',
      category: 'character',
      name: 'Sylvie',
      aliases: ['Học đồ Luyện Kim Bán Nguyệt Trấn'],
      status: 'dormant',
      one_line_index: 'Luyện kim sư Bán Tinh Linh tỉ mỉ, đã lên Phân viện Astra tại Vương đô Lothian.',
      public_layer: 'Học đồ luyện kim cũ ở Bán Nguyệt Trấn, dùng trâm đổi tóc trắng sang vàng nhạt khi lên Vương đô nhập học.',
      secret_layer: 'Nắm phối phương Trị Liệu Dược Thủy 23% của Ryan; mang huyết mạch phản tổ Fernir (gia tộc Frostvale) mà chính nàng và Ryan đều chưa biết.',
      voice_speech: 'Điềm đạm, ít nói làm nhiều, quan tâm kín đáo.',
      current_state: 'Tạm khuất tuyến tại Phân viện Astra Vương đô Lothian (tái ngộ ở 05.1a).',
      metadata: { tier: 1 },
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    {
      id: '33333333-1111-4111-8111-000000000023',
      project_id: SEED_PROJECT_ID,
      code: 'CHAR_SELANA',
      category: 'character',
      name: 'Selana',
      aliases: ['Chuẩn Thánh Nữ'],
      status: 'dormant',
      one_line_index: 'Chuẩn Thánh Nữ ẩn danh của Quang Minh Giáo Hội, người tặng Ryan Thần Hi dây chuyền.',
      public_layer: 'Tự xưng người phụ trách điều tra của Quang Minh Giáo Hội tại Thành Stonebridge.',
      secret_layer: 'Thân phận thật là Chuẩn Thánh Nữ Quang Minh Giáo Hội (Ryan chưa biết danh phận này); đã tặng Ryan Thần Hi dây chuyền (còn 2/3 lần).',
      voice_speech: 'Lạnh lùng, quyết đoán, uy nghi.',
      current_state: 'Tạm khuất tuyến ngoài bản đồ Ravenfall.',
      metadata: { tier: 1 },
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    {
      id: '33333333-1111-4111-8111-000000000024',
      project_id: SEED_PROJECT_ID,
      code: 'CHAR_LUNA',
      category: 'character',
      name: 'Luna Ashenford',
      aliases: ['Tiểu thư Ashenford', 'Liệt Diễm Pháp Sư'],
      status: 'dormant',
      one_line_index: 'Con gái Bá tước Ashenford, Liệt Diễm Pháp Sư Sơ Nhị, hẹn Ryan lên Phân viện Astra.',
      public_layer: 'Học viên trao đổi của Phân viện Học viện Astra đã rời Ravenfall về báo cáo gia tộc.',
      secret_layer: 'Giữ bí mật chung với Ryan về Bảo Rương Thanh Đồng & vụ Edwin dùng Xích Nhung Thảo; gửi nửa Truyền Âm Ngọc Bội cho bạn thân Rosalia giữ.',
      voice_speech: 'Nhiệt huyết, thẳng thắn, sòng phẳng.',
      current_state: 'Tạm khuất tuyến, đã về Đế Quốc Asteria điều tra nhà Ironwood.',
      metadata: { tier: 1 },
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    {
      id: '33333333-1111-4111-8111-000000000025',
      project_id: SEED_PROJECT_ID,
      code: 'CHAR_ROSALIA',
      category: 'character',
      name: 'Rosalia',
      aliases: ['Sương Hàn Ma Kiếm Sĩ'],
      status: 'dormant',
      one_line_index: 'Sương Hàn Ma Kiếm Sĩ Sơ Tam (thân phận ẩn Công chúa), bạn thân Luna từng cứu Ryan.',
      public_layer: 'Nữ kiếm sĩ hệ Băng tóc bạc ánh xanh băng, bạn thân của Luna Ashenford.',
      secret_layer: 'Thân phận thật là Công chúa có Cung Đình Thủ Hộ Giả cấp Siêu Phàm hộ vệ (Ryan chưa biết thân phận Công chúa); đang giữ nửa Truyền Âm Ngọc Bội của Luna.',
      voice_speech: 'Lạnh lùng, dứt khoát, kín tiếng.',
      current_state: 'Tạm khuất tuyến sau khi rời Ravenfall ở Ch.130.',
      metadata: { tier: 1 },
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    // === LƯU TRỮ (ARCHIVED 02.) ===
    {
      id: '33333333-1111-4111-8111-000000000026',
      project_id: SEED_PROJECT_ID,
      code: 'F-006',
      category: 'foreshadowing',
      name: 'F-006 · Bóng Đen Rình Mò Đầu Hẻm Tiểu Viện Tây',
      aliases: ['Trinh sát đêm tân gia'],
      status: 'archived',
      one_line_index: '[ĐÃ TRẢ - Ch.131] Trinh sát phe Bramwell/Victor rình tiểu viện đêm tân gia Ch.121.',
      public_layer: 'Bóng đen lén rình đầu hẻm phía Tây Nội thành rồi rút mất ở Ch.121.',
      secret_layer: 'Thuộc đường dây Victor – Bramwell dò xét trước đêm biến cố Ch.127–129; đã đóng trọn hồ sơ cuối Ch.131.',
      voice_speech: '',
      current_state: 'Đã lưu trữ vào Sổ Cái 02. sau Ch.131.',
      metadata: { archived_chapter: 131 },
      updated_at: '2026-12-20T22:00:00.000Z',
    },
    {
      id: '33333333-1111-4111-8111-000000000027',
      project_id: SEED_PROJECT_ID,
      code: 'NPC_BRAMWELL',
      category: 'character',
      name: 'Bramwell (Hội Trưởng Cũ Công Hội)',
      aliases: ['Thực Hồn Ký Sinh Ma', 'Hội trưởng Bramwell'],
      status: 'archived',
      one_line_index: 'Cựu Hội trưởng Công Hội Ravenfall bị Thâm Uyên ký sinh, đã bị bắt giam kín chờ áp giải.',
      public_layer: 'Công bố bên ngoài là gặp nạn trong vụ "nổ kho Ma Tinh" tại Công Hội.',
      secret_layer: 'Bị Thực Hồn Ký Sinh Ma (Thâm Uyên Ma Tộc) ký sinh mở tế đàn Thông Đạo; bị Cung Đình Thủ Hộ Giả đánh gục ở Ch.129 và Giáo Hội giam kín chờ Thẩm Phán Đình áp giải.',
      voice_speech: '',
      current_state: 'Đã khép vai trò trực tiếp và lưu trữ vào Sổ Cái 02. từ Ch.131.',
      metadata: { archived_chapter: 131 },
      updated_at: '2026-12-20T22:00:00.000Z',
    },
  ],
  knowledge_matrix: [
    {
      id: '44444444-1111-4111-8111-000000000001',
      project_id: SEED_PROJECT_ID,
      secret_code: 'CHAR_LILITH',
      fact_summary: 'Sự tồn tại của AI Lilith Mốc 0, Không gian Mô Phỏng và Độ thân hòa Ma Lực Đỉnh cấp của Ryan.',
      known_by: [
        { entity_code: 'CHAR_RYAN', since_chapter: 1, note: 'Chủ nhân duy nhất giao tiếp với Lilith trong đầu' },
        { entity_code: 'CHAR_LILITH', since_chapter: 1, note: 'Bản thể AI đồng hành' },
      ],
      unknown_to: ['CHAR_JULIA', 'CHAR_MIA', 'CHAR_VIVIAN', 'NPC_GARRICK', 'NPC_ALDEN', 'NPC_TORIN'],
      hard_guardrail: true,
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    {
      id: '44444444-1111-4111-8111-000000000002',
      project_id: SEED_PROJECT_ID,
      secret_code: 'LAW_LINHHOAN',
      fact_summary: 'Mia mang chức nghiệp biến dị Linh Trù Sư và Tam Vị Linh Hoàn tự xói mòn dược lực sau 6–24 giờ kể cả trong Vòng Không Gian.',
      known_by: [
        { entity_code: 'CHAR_RYAN', since_chapter: 122, note: 'Đã kiểm chứng thực tế tốc độ xói mòn Tam Vị Linh Hoàn' },
        { entity_code: 'CHAR_MIA', since_chapter: 120, note: 'Trực tiếp luyện Ngưng Linh C1' },
        { entity_code: 'CHAR_JULIA', since_chapter: 122, note: 'Người nhà dùng chung Linh Hoàn' },
        { entity_code: 'CHAR_LILITH', since_chapter: 120, note: 'Đã ghi nhận dữ liệu Linh Hoàn' },
      ],
      unknown_to: ['CHAR_VIVIAN', 'NPC_WALTER', 'NPC_GARRICK', 'NPC_ALDEN', 'NPC_TORIN', 'NPC_DARIUS'],
      hard_guardrail: true,
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    {
      id: '44444444-1111-4111-8111-000000000003',
      project_id: SEED_PROJECT_ID,
      secret_code: 'F-007',
      fact_summary: 'Địa chấn mở Bí Cảnh Trùng Điệp tầng 40 bắt nguồn từ đáy hồ Linh Tuyền cạn rạn nứt cộng hưởng dư chấn Thông Đạo.',
      known_by: [],
      unknown_to: ['CHAR_RYAN', 'CHAR_JULIA', 'CHAR_MIA', 'NPC_TORIN'],
      hard_guardrail: true,
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    {
      id: '44444444-1111-4111-8111-000000000004',
      project_id: SEED_PROJECT_ID,
      secret_code: 'F-002',
      fact_summary: 'Vụ Edwin Ironwood dùng thuốc kích phát Xích Nhung Thảo và Bảo Rương Thanh Đồng tầng 15 (vỏ bọc khai sập bẫy cổ).',
      known_by: [
        { entity_code: 'CHAR_RYAN', since_chapter: 118, note: 'Trực tiếp trải qua cùng Luna ở tầng 15' },
        { entity_code: 'CHAR_LUNA', since_chapter: 118, note: 'Mang mẫu về báo gia tộc Ashenford' },
        { entity_code: 'CHAR_LILITH', since_chapter: 118, note: 'Đã quét thô 4 Phù Văn Ngọc Bội Luna' },
      ],
      unknown_to: ['CHAR_JULIA', 'CHAR_MIA', 'NPC_GARRICK', 'NPC_ALDEN'],
      hard_guardrail: true,
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    {
      id: '44444444-1111-4111-8111-000000000005',
      project_id: SEED_PROJECT_ID,
      secret_code: 'CHAR_ROSALIA',
      fact_summary: 'Rosalia là Công chúa mang Cung Đình Thủ Hộ Giả cấp Siêu Phàm; Alia vướng hôn ước ép buộc tại Vương đô; Sylvie mang huyết mạch Fernir.',
      known_by: [
        { entity_code: 'CHAR_ROSALIA', since_chapter: 129, note: 'Giữ kín thân phận Công chúa khi cứu Ryan' },
      ],
      unknown_to: ['CHAR_RYAN', 'CHAR_JULIA', 'CHAR_MIA', 'CHAR_VIVIAN'],
      hard_guardrail: true,
      updated_at: '2026-12-26T05:15:00.000Z',
    },
  ],
  rpg_state: [
    {
      id: '55555555-1111-4111-8111-000000000001',
      project_id: SEED_PROJECT_ID,
      entity_code: 'CHAR_RYAN',
      chapter_num: 137,
      is_current: true,
      age: 24,
      realm: 'Ảnh Kiếm Sĩ (Sơ cấp — Nhị Giai · Cấp C)',
      stats: {
        str: 21,
        con: 21,
        agi: 23,
        spi: 11,
        hidden_decimals: {},
      },
      stat_caps: {
        cap_bonus_pct: 20,
        current_cap: 48,
      },
      lilith_tier: 0,
      skills: [
        { name: 'Cơ Sở Cung Thuật', level: 4, progress: 35, max: false },
        { name: 'Cơ Sở Kiếm Thuật', level: 4, progress: 38, max: false },
        { name: 'Cường Lực Tiễn', level: 2, progress: 68, max: false },
        { name: 'Ảnh Tập', level: 2, progress: 40, max: false },
        { name: 'Liễm Tức Thuật', level: 2, progress: 65, max: false },
        { name: 'Tật Ảnh Bộ', level: 3, progress: 5, max: false },
      ],
      techniques: [
        'Bàn Thạch Hô Hấp Pháp (Sơ cấp)',
        'Tinh Hải Minh Tưởng Pháp (Bậc 7 — Khế ước cấm truyền)',
      ],
      traits: [
        'Đặc tính: Ám Nhận',
        'Sở trường: Chân • Cung Thủ (+50%)',
        'Sở trường: Chân • Kiếm Sĩ (+50%)',
        'Độ thân hòa Ma Lực Đỉnh cấp',
        'Tiến Hóa Dược Tề Nguyên Bản (+20% trần)',
      ],
      currency: {
        gold: 5,
        silver: 97,
        copper: 0,
        contribution: 9,
      },
      inventory: [
        { name: 'Ma Đạo Kiếm – Khinh Ảnh (Sắc Bén + Khinh Linh)', qty: '1', location: 'person' },
        { name: 'Bạch Ngân Huy Chương (Cấp C)', qty: '1', location: 'person' },
        { name: 'Vòng Tay Không Gian (1 m³)', qty: '1', location: 'person' },
        { name: 'Thần Hi dây chuyền (CẤM dùng ở Ravenfall)', qty: '2/3', location: 'person' },
        { name: 'Truyền Âm Ngọc Bội ĐÃ NỨT (còn lõi Liên Kết)', qty: '1', location: 'person' },
        { name: 'Trị Liệu & Giải Độc Dược Thủy + Bột cầm máu', qty: 'dự phòng', location: 'person' },
        { name: 'Ma Tinh Sơ cấp & Ma Tinh vụn', qty: '1 + vụn', location: 'person' },
        { name: 'Hắc Dực Trường Cung + Ống tên sắt + Giáp da', qty: '1 bộ', location: 'dorm' },
        { name: 'Bộ dụng cụ luyện kim mới + Dao Sylvie tặng', qty: '1 bộ', location: 'dorm' },
        { name: 'Cuộn phối phương Tái Sinh Dược Tề', qty: '1', location: 'dorm' },
      ],
      created_at: '2026-12-26T05:15:00.000Z',
    },
  ],
  arc_outlines: [
    {
      id: '66666666-1111-4111-8111-000000000001',
      project_id: SEED_PROJECT_ID,
      era: 'Kỷ Nguyên I',
      arc_code: '03.',
      title: 'Chặng 4: Hầm Ngục Tầng 40 & Luyện Kim (GĐ 20 – 23)',
      map_mode: 'SAME_MAP',
      status: 'active',
      raw_md: ARC_03_RAW_MD,
      parsed_sections: parseV2ArcMarkdown(ARC_03_RAW_MD, {
        era: 'Kỷ Nguyên I',
        arc_code: '03.',
        title: 'Chặng 4: Hầm Ngục Tầng 40 & Luyện Kim (GĐ 20 – 23)',
        map_mode: 'SAME_MAP',
      }).parsed_sections,
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    {
      id: '66666666-1111-4111-8111-000000000002',
      project_id: SEED_PROJECT_ID,
      era: 'Kỷ Nguyên I',
      arc_code: '05.1a',
      title: 'Chặng 5A: Vương Đô Lothian — Nhập Học & Thương Chiến (GĐ 24 – 26)',
      map_mode: 'CHANGE_MAP',
      status: 'upcoming',
      raw_md: ARC_05_1A_RAW_MD,
      parsed_sections: parseV2ArcMarkdown(ARC_05_1A_RAW_MD, {
        era: 'Kỷ Nguyên I',
        arc_code: '05.1a',
        title: 'Chặng 5A: Vương Đô Lothian — Nhập Học & Thương Chiến (GĐ 24 – 26)',
        map_mode: 'CHANGE_MAP',
      }).parsed_sections,
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    {
      id: '66666666-1111-4111-8111-000000000004',
      project_id: SEED_PROJECT_ID,
      era: 'Kỷ Nguyên I',
      arc_code: '05.1b',
      title: 'Chặng 5B: Vương Đô Lothian — Luyện Kim Hồi Tiếp & Trung Cấp (GĐ 27 – 29)',
      map_mode: 'SAME_MAP',
      status: 'upcoming',
      raw_md: ARC_05_1B_RAW_MD,
      parsed_sections: parseV2ArcMarkdown(ARC_05_1B_RAW_MD, {
        era: 'Kỷ Nguyên I',
        arc_code: '05.1b',
        title: 'Chặng 5B: Vương Đô Lothian — Luyện Kim Hồi Tiếp & Trung Cấp (GĐ 27 – 29)',
        map_mode: 'SAME_MAP',
      }).parsed_sections,
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    {
      id: '66666666-1111-4111-8111-000000000003',
      project_id: SEED_PROJECT_ID,
      era: 'Kỷ Nguyên I',
      arc_code: '10.',
      title: 'Tổng Mục Lục Chốt 100% — Toàn Bộ 24 Chặng (3 Kỷ Nguyên)',
      map_mode: 'CHANGE_MAP',
      status: 'completed',
      raw_md: ARC_10_MASTER_RAW_MD,
      parsed_sections: parseV2ArcMarkdown(ARC_10_MASTER_RAW_MD, {
        era: 'Kỷ Nguyên I',
        arc_code: '10.',
        title: 'Tổng Mục Lục Chốt 100% — Toàn Bộ 24 Chặng (3 Kỷ Nguyên)',
        map_mode: 'CHANGE_MAP',
      }).parsed_sections,
      updated_at: '2026-12-26T05:15:00.000Z',
    },
  ],
  chapters: [
    {
      id: '77777777-1111-4111-8111-000000000135',
      project_id: SEED_PROJECT_ID,
      arc_code: '03.',
      chapter_num: 135,
      title: 'Phục Kích Tầng 26 & Hắc Ảnh Tri Chu',
      status: 'locked',
      outline_json: {
        pov_code: 'CHAR_RYAN',
        tone: 'tone_3',
        premise: 'Quân viễn chinh tiến vào Hầm Ngục Raven; Mia phát huy Ám Dạ Cảm Tri báo trước ổ phục kích Hắc Ảnh Tri Chu cứu trọn tổ hậu cần ở tầng 26.',
        cliffhanger_goal: 'Torin đổi hẳn ánh nhìn nể phục Ảnh Lang; cả đoàn tới tầng 30 dừng nghỉ hồi sức.',
        scene_cards: [],
      },
      scenes_json: [],
      ai_clean_draft: CH135_DRAFT,
      human_final_draft: CH135_DRAFT,
      summary_short:
        'Quân viễn chinh xuống tầng 26 gặp ổ phục kích Hắc Ảnh Tri Chu; Mia báo động sớm, Ryan và Julia phối hợp chặn đòn cứu tổ hậu cần khiến tiên phong Torin nể phục. Đoàn tới tầng 30 nghỉ.',
      no_repeat_checklist: 'Đã qua trận phục kích Hắc Ảnh Tri Chu ở tầng 26 và Torin đã đổi thái độ (CẤM LẶP).',
      bridge_excerpt:
        'Torin chống đại kiếm xuống nền đá, nhìn khoảng tối phía trên rồi quay sang nhìn Mia. Vẻ khinh thường lúc sáng trên gương mặt hắn hoàn toàn biến mất.',
      delta_log: [],
      word_count: 304,
      locked_at: '2026-12-24T20:00:00.000Z',
    },
    {
      id: '77777777-1111-4111-8111-000000000136',
      project_id: SEED_PROJECT_ID,
      arc_code: '03.',
      chapter_num: 136,
      title: 'Ranh Giới Tầng 39 & Bí Cảnh Trùng Điệp',
      status: 'locked',
      outline_json: {
        pov_code: 'CHAR_RYAN',
        tone: 'tone_3',
        premise: 'Tầng 30 Mia chia Tam Vị Linh Hoàn đã nhạt dược lực; xuống ranh tầng 39–40 địa chấn cuốn cả đoàn vào Bí Cảnh Trùng Điệp khóa kín đường lui.',
        cliffhanger_goal: 'Tiên phong chém cửa đá bị phản chấn, Julia trị thương lộ Thánh Ân Dư Vận, cả đoàn bước vào phòng đá cơ quan đầu tiên.',
        scene_cards: [],
      },
      scenes_json: [],
      ai_clean_draft: CH136_DRAFT,
      human_final_draft: CH136_DRAFT,
      summary_short:
        'Tầng 30, Mia chia Tam Vị Linh Hoàn nhạt dược lực, giữ viên cuối. Xuống ranh tầng 39–40, địa chấn cuốn đoàn vào Bí Cảnh Trùng Điệp khóa lối lui; Garrick và Alden chắn phản chấn, Julia sơ cứu tiên phong rồi cả đoàn tiến sâu.',
      no_repeat_checklist: 'Đã ăn Linh Hoàn ở tầng 30 và đã bị khóa kín lối lui tại cửa Bí Cảnh Trùng Điệp (CẤM LẶP).',
      bridge_excerpt:
        'Julia bừng tỉnh, khẽ cười: "Hì hì, ta còn tưởng ngươi tốt bụng nữa nha." Mia ở một bên che miệng cười khẽ. Ryan trợn trắng mắt, nhìn sâu vào hành lang đá cổ vừa mở ra trước mặt — Bí Cảnh Trùng Điệp đã nuốt trọn cả đoàn.',
      delta_log: [],
      word_count: 289,
      locked_at: '2026-12-25T20:00:00.000Z',
    },
    {
      id: '77777777-1111-4111-8111-000000000137',
      project_id: SEED_PROJECT_ID,
      arc_code: '03.',
      chapter_num: 137,
      title: 'Đại Sảnh Cơ Quan & Cánh Cửa Điện Trùm Tầng 40',
      status: 'drafting',
      outline_json: {
        pov_code: 'CHAR_RYAN',
        tone: 'tone_2',
        premise:
          'Ryan áp sát tầm nhìn <=0,5m cho Lilith Mốc 0 quét điểm đứt mạch trận phòng đầu, rồi phối hợp 3 trục cùng Thánh Quang của Julia và Ám Dạ Cảm Tri của Mia giải thông 4 khối đá đại sảnh cơ quan mở đại môn Điện Trùm tầng 40.',
        cliffhanger_goal:
          'Đại môn nặng nề tách đôi mở bậc thang dẫn xuống Điện Trùm tầng 40; Garrick và Alden khen ngợi Ảnh Lang rồi hạ lệnh nghỉ ngắn trước trận ác chiến.',
        scene_cards: [
          {
            scene_no: 1,
            title: 'Phòng Đá Đầu & Điểm Đứt Mạch Trận',
            beat: 'Ryan giữ cự ly nửa thước cho Lilith quét thị giác, truyền Ma Lực xoay khối đá lệch 90 độ mở cửa.',
            codex_codes: ['CHAR_RYAN', 'CHAR_LILITH', 'LOC_TANG40'],
          },
          {
            scene_no: 2,
            title: 'Phối Hợp Ba Trục Giữa Đại Sảnh Cơ Quan',
            beat: 'Julia phủ Thánh Quang cản trường nhiễu tinh thần, Mia bắt chấn động cứu Ryan khỏi hố sập, Lilith suy luận thứ tự chỉnh 4 khối đá.',
            codex_codes: ['CHAR_RYAN', 'CHAR_JULIA', 'CHAR_MIA', 'CHAR_LILITH', 'NPC_ALDEN'],
          },
          {
            scene_no: 3,
            title: 'Đại Môn Điện Trùm Tầng 40 Mở Rộng',
            beat: 'Ryan lần đầu dẫn Ma Lực chạy xuyên suốt đại trận tắt hết bẫy; Garrick và Alden khen ngợi, cho đoàn nghỉ ngắn.',
            codex_codes: ['CHAR_RYAN', 'CHAR_JULIA', 'CHAR_MIA', 'NPC_GARRICK', 'NPC_ALDEN', 'F-005'],
          },
        ],
      },
      scenes_json: [
        {
          scene_no: 1,
          title: 'Đại Sảnh Cơ Quan Bí Cảnh Trùng Điệp',
          tone: 'tone_2',
          codex_ids: ['CHAR_RYAN', 'CHAR_JULIA', 'CHAR_MIA', 'CHAR_LILITH', 'NPC_GARRICK', 'NPC_ALDEN', 'LOC_TANG40'],
          text: CH137_AI_DRAFT,
        },
      ],
      ai_clean_draft: CH137_AI_DRAFT,
      human_final_draft: CH137_AI_DRAFT,
      summary_short:
        'Phòng đá đầu, Ryan dùng Lilith quét điểm đứt mạch Phù Văn mở lối. Vào đại sảnh cơ quan có trường nhiễu tinh thần, Julia phủ Thánh Quang, Mia cảnh báo hố sập, Ryan nối thông khối trung tâm mở đại môn Điện Trùm tầng 40. Garrick và Alden khen ngợi, lệnh nghỉ trước trận lớn.',
      no_repeat_checklist:
        'Đã giải xong phòng đá đầu và toàn bộ 4 khối đá đại sảnh cơ quan (bẫy và trường nhiễu đã tắt); đại môn xuống Điện Trùm tầng 40 đã mở rộng (CHƯA bước xuống Điện Trùm, CHƯA đánh thức Trùm Khôi Lỗi).',
      bridge_excerpt: CH137_BRIDGE,
      delta_log: [
        {
          id: 'delta-137-1',
          entity_code: 'CHAR_RYAN',
          change_type: 'updated',
          summary: 'Lần đầu dẫn Ma Lực nối thông đại trận cơ quan, tiêu hao rõ rệt Tinh Thần Lực',
          after_state: 'Nghỉ ngắn trước đại môn Điện Trùm tầng 40; hao rõ rệt Tinh Thần Lực nhưng nắm cảm nhận thực tế đầu tiên về nối mạch Phù Văn.',
          applied: true,
        },
        {
          id: 'delta-137-2',
          entity_code: 'CHAR_JULIA',
          change_type: 'updated',
          summary: 'Duy trì Thánh Quang chống trường nhiễu tinh thần và uống 1 bình dược tề hồi ma lực',
          after_state: 'Đang nghỉ trước đại môn Điện Trùm tầng 40; đã dùng 1 dược tề hồi ma lực dự phòng.',
          applied: true,
        },
        {
          id: 'delta-137-3',
          entity_code: 'LOC_TANG40',
          change_type: 'updated',
          summary: 'Tắt hoàn toàn bẫy đại sảnh cơ quan và mở rộng đại môn xuống Điện Trùm tầng 40',
          after_state: 'Đại sảnh cơ quan đã an toàn; bậc thang dẫn xuống Điện Trùm tầng 40 đã mở rộng chờ đoàn tiến xuống ở Ch.138.',
          applied: true,
        },
      ],
      word_count: 682,
      locked_at: null,
    },
  ],
  codex_history: [
    {
      id: '88888888-1111-4111-8111-000000000001',
      project_id: SEED_PROJECT_ID,
      chapter_num: 131,
      entity_code: 'F-006',
      change_type: 'archived',
      before_snapshot: { status: 'active', current_state: 'Bóng đen rình tiểu viện Tây Nội thành' },
      after_snapshot: { status: 'archived', current_state: 'Xác nhận trinh sát phe Bramwell/Victor; khép hồ sơ sau đêm biến cố Ch.131' },
      created_at: '2026-12-20T22:10:00.000Z',
    },
    {
      id: '88888888-1111-4111-8111-000000000002',
      project_id: SEED_PROJECT_ID,
      chapter_num: 134,
      entity_code: 'CHAR_MIA',
      change_type: 'updated',
      before_snapshot: { current_state: 'Tiếp tân Công Hội Mạo Hiểm Giả Ravenfall' },
      after_snapshot: { current_state: 'Nghỉ tiếp tân, đăng ký Thiết Mộc Huy Chương cấp F chính thức gia nhập Ảnh Lang Tiểu Đội' },
      created_at: '2026-12-23T23:35:00.000Z',
    },
  ],
  human_edit_diffs: [
    {
      id: '99999999-1111-4111-8111-000000000134',
      project_id: SEED_PROJECT_ID,
      chapter_num: 134,
      ai_text: 'Mia vui mừng nhận thẻ mạo hiểm giả cấp F rồi đứng cạnh Ryan.',
      human_text: 'Mia híp mắt nhận Thiết Mộc Huy Chương cấp F, chiếc đuôi xám tro phía sau khẽ xù lên đầy tự hào khi đứng ngang hàng cạnh Ryan và Julia.',
      retention_rate: 86.4,
      analyzed_in_batch_id: null,
      created_at: '2026-12-23T21:40:00.000Z',
    },
    {
      id: '99999999-1111-4111-8111-000000000135',
      project_id: SEED_PROJECT_ID,
      chapter_num: 135,
      ai_text: 'Ryan vận Tật Ảnh Bộ lao lên dùng kiếm chém mạnh vào con nhện đầu đàn.',
      human_text: 'Ryan lập tức kích hoạt Tật Ảnh Bộ, nháy mắt chắn ngang trước mặt Mia, tay phải rút Khinh Ảnh gia trì Ám Nhận chém đứt phăng hai chân trước con đầu đàn.',
      retention_rate: 88.9,
      analyzed_in_batch_id: null,
      created_at: '2026-12-24T20:05:00.000Z',
    },
    {
      id: '99999999-1111-4111-8111-000000000136',
      project_id: SEED_PROJECT_ID,
      chapter_num: 136,
      ai_text: 'Julia bừng tỉnh hiểu ra, mỉm cười trêu Ryan không tốt bụng như nàng nghĩ.',
      human_text: 'Julia bừng tỉnh đại ngộ, thè lưỡi: "Hì hì, ta còn tưởng ngươi tốt bụng nữa nha."',
      retention_rate: 91.2,
      analyzed_in_batch_id: null,
      created_at: '2026-12-25T20:10:00.000Z',
    },
  ],
  backup_snapshots: [
    {
      id: 'aaaaaaaa-1111-4111-8111-000000000001',
      project_id: SEED_PROJECT_ID,
      trigger_reason: 'truoc_khoa_so_ch136',
      chapter_num: 136,
      payload: {
        codex_entries: [],
        knowledge_matrix: [],
        rpg_state: [],
        active_arc_outline: null,
      },
      created_at: '2026-12-25T19:58:00.000Z',
    },
  ],
  pipeline_runs: [
    {
      id: 'bbbbbbbb-1111-4111-8111-000000000137',
      project_id: SEED_PROJECT_ID,
      chapter_num: 137,
      mode: 'scene_by_scene',
      status: 'paused_checkpoint',
      current_step: 'step3_draft',
      checkpoint_data: {
        selected_codex_codes: [
          'CHAR_RYAN',
          'CHAR_LILITH',
          'CHAR_JULIA',
          'CHAR_MIA',
          'NPC_GARRICK',
          'NPC_ALDEN',
          'LOC_TANG40',
          'LAW_LINHHOAN',
          'F-005',
          'F-008',
        ],
        step_statuses: {
          step1_outline: 'completed',
          step2_outline_audit: 'completed',
          step3_draft: 'completed',
          step4_logic_audit: 'pending',
          step5_style_audit: 'pending',
          step6_patch: 'pending',
          step7_lockin: 'pending',
        },
        step_outputs: {
          step1_outline:
            'THẺ CẢNH CHƯƠNG 137 (Tông 2 · Hồ sơ chọn lọc: CHAR_RYAN, CHAR_LILITH, CHAR_JULIA, CHAR_MIA, NPC_GARRICK, NPC_ALDEN, LOC_TANG40, F-005, F-008)\n1. Cảnh 1 (Phòng Đá Đầu): Ryan giữ cự ly <=0,5m cho Lilith Mốc 0 quét thị giác tìm điểm đứt mạch, điều động Ma Lực xoay khối đá lệch 90 độ mở cửa.\n2. Cảnh 2 (Đại Sảnh Cơ Quan): Julia phủ Thánh Quang cản trường nhiễu tinh thần, Mia bắt chấn động cứu Ryan khỏi hố sập, Lilith suy luận lộ trình xoay 4 khối đá.\n3. Cảnh 3 (Mở Đại Môn Tầng 40): Ryan dẫn Ma Lực nối thông đại trận mở đại môn xuống Điện Trùm tầng 40; Garrick và Alden khen ngợi, hạ lệnh nghỉ ngắn.',
          step2_outline_audit:
            'KIỂM DUYỆT DÀN Ý & MA TRẬN NHẬN THỨC ĐẠT CHUẨN (0 VI PHẠM)\n• Khóa cứng [CHAR_LILITH]: Mốc 0 chỉ quét thị giác <=0,5m, tách bạch với bước chạm tay truyền Ma Lực; vô hình với Julia/Mia/Garrick/Alden.\n• Khóa cứng [F-007]: Ryan CHƯA BIẾT nguyên nhân địa chấn là do hồ Linh Tuyền rạn nứt + dư chấn Thông Đạo.\n• Khóa cứng [LAW_LINHHOAN]: Giữ kín chức nghiệp Linh Trù Sư của Mia trước đoàn viễn chinh.\n• Cấm lặp: Nối thẳng sau cảnh cửa đá Bí Cảnh Trùng Điệp khóa đường lui cuối Ch.136.',
          step3_draft: CH137_AI_DRAFT,
        },
      },
      step_logs: [
        {
          step: 'step1_outline',
          provider: 'gemini',
          model: 'gemini-3.5-flash-lite',
          thinking: 'minimal',
          input_tokens: 4120,
          cached_tokens: 0,
          cache_hit_pct: 0,
          output_tokens: 310,
          est_cost_usd: 0.00042,
          duration_ms: 840,
          completed_at: '2026-12-26T05:10:00.000Z',
        },
        {
          step: 'step2_outline_audit',
          provider: 'gemini',
          model: 'gemini-helium',
          thinking: 'low',
          input_tokens: 4480,
          cached_tokens: 3890,
          cache_hit_pct: 86.8,
          output_tokens: 345,
          est_cost_usd: 0.00039,
          duration_ms: 1050,
          completed_at: '2026-12-26T05:11:00.000Z',
        },
      ],
      updated_at: '2026-12-26T05:12:00.000Z',
    },
  ],
};
