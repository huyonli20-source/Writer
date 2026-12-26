# CẦU NỐI DRIVE, NÂNG CẤP TRẢI NGHIỆM ĐIỆN THOẠI & KIẾN TRÚC SKILL–FILE ĂN TRỌN CACHE HIT

---

## PHẦN 1: CÀI ĐẶT CẦU NỐI GOOGLE DRIVE TRONG 3 PHÚT (LÀM ĐƯỢC NGAY TRÊN ĐIỆN THOẠI)

Tệp `google_apps_script_bridge.gs` vừa tạo giúp **NovelForge Mobile** kéo trực tiếp `00a–00d`, `Tông 1–4`, `01.`, `03.`, `05.x` từ Google Drive lên App (tự phân loại và giữ nguyên bảng 4 cột V2) mà **không cần cấu hình Google Cloud OAuth phức tạp**.

### 4 bước bật Cầu nối (trình duyệt điện thoại bật chế độ "Trang web cho máy tính")
1. Mở **script.google.com** bằng đúng tài khoản Google chứa bộ truyện → bấm **Dự án mới (New Project)** → đặt tên `NovelForge Drive Bridge`.
2. Xóa hết code mẫu trong `Code.gs`, dán trọn vẹn nội dung tệp `google_apps_script_bridge.gs`.
3. Sửa đúng **2 dòng** ở đầu `CONFIG`:
   * `BRIDGE_SECRET`: Đặt một chuỗi mật khẩu mạnh tùy anh (bắt buộc đổi khỏi chuỗi mặc định).
   * `ROOT_FOLDER_ID`: Dán ID thư mục chứa bộ tài liệu Story Bible trên Drive (phần mã nằm sau `/folders/` trên URL thư mục; hoặc để trống `""` nếu muốn nó tự quét theo tiền tố `00a.`, `01.`, `03.`, `Tông`).
4. Bấm **Triển khai (Deploy)** → **Tạo bản triển khai mới (New deployment)** → chọn loại **Ứng dụng web (Web app)**:
   * *Thực thi dưới tên (Execute as):* **Tôi (Me)**
   * *Người có quyền truy cập (Who has access):* **Bất kỳ ai (Anyone)** *(an toàn tuyệt đối vì mọi lệnh đều bị khóa cứng bởi `BRIDGE_SECRET`)*
   * Bấm **Triển khai** → Cấp quyền truy cập Drive cho chính mình → Copy đường link Web App (`https://script.google.com/macros/s/.../exec`) dán vào mục **Settings → Drive Bridge** trong NovelForge Mobile!

### Lệnh gửi Antigravity để nối Cầu nối Drive vào App
> *"Dựa trên tệp `google_apps_script_bridge.gs` (hỗ trợ `ping`, `list_files`, `read_doc_markdown`, `read_batch_markdown`, `save_backup`), hãy hoàn thiện tính năng **Google Drive Sync** trong `/home/antigravity/novelforge-mobile`: (1) Tạo Cloudflare Function `functions/api/drive-sync.ts` (kèm route tương ứng trong `server.ts` cho dev) làm proxy gọi Apps Script URL bằng `DRIVE_BRIDGE_URL` và `DRIVE_BRIDGE_SECRET` (hoặc nhận tạm từ Settings nếu chưa set env); (2) Trong `SettingsModal`, thêm mục Drive Bridge URL + Secret + nút **Test kết nối (`ping`)**; (3) Tạo Drawer **Đồng bộ từ Drive** cho phép tick chọn nhiều tệp (`read_batch_markdown`), tự nhận `docType` & `suggestedKey` để nạp thẳng vào `rule_docs` (`00a–00d`, `Tông 1–4`), `arc_outlines` (`03.`, `05.x` tự parse V2 + tự Backup bản cũ), hoặc mở trình bóc `01.` vào Codex; (4) Thêm nút **Đẩy Backup lên Drive** trong Backup Vault và sau khi Khóa sổ chương."*

---

## PHẦN 2: CÒN THIẾU GÌ ĐỂ DÙNG TRÊN ĐIỆN THOẠI "SƯỚNG NHƯ APP TRẢ PHÍ"?

Hiện tại app đã đủ "bộ máy cốt lõi", nhưng để **viết và sửa tay 1.700 chữ mỗi ngày hoàn toàn bằng điện thoại** mà không thấy mệt ngón tay, dưới đây là **7 mảnh ghép trải nghiệm (UX) đáng tiền nhất** anh nên thêm tiếp:

| # | Tính năng còn thiếu | Nỗi đau khi viết trên điện thoại | Cách hoạt động siêu tiện lợi |
| :-: | :--- | :--- | :--- |
| **1** | **Thanh gõ nhanh ký tự đặc thù (Quick-Insert Bar)** | Bàn phím điện thoại phải bấm đổi 2–3 tầng mới gõ được `[...]` của Lilith, `***` ngắt cảnh, `«...»`, hay dấu `—`. | Một thanh nhỏ nổi sát mép trên bàn phím ảo gồm 6 nút 1 chạm: `[...]` · `"..."` · `***` · `—` · `Undo` · `Redo`. |
| **2** | **Đọc to bản thảo kiểm lỗi (TTS Proofread)** | Mắt nhìn màn hình điện thoại nhỏ đọc 1.700 chữ rất dễ lướt qua câu sượng, lặp nhịp hoặc thiếu chữ. | 1 nút **🔊 Nghe duyệt** dùng giọng đọc tiếng Việt (Web Speech API, chỉnh tốc độ `1.2x–1.5x`). Nằm nhắm mắt nghe phát hiện câu cứng cực chuẩn! |
| **3** | **Kính lúp Codex ngay trong Editor (Tap-to-Peek)** | Đang sửa tay câu thoại Mia ở Cảnh 2, chợt quên Mia đang giữ mấy viên Linh Hoàn hay Torin có biết bí mật đó không → phải thoát ra mở Sheet tìm. | Chạm giữ (hoặc bấm vào tên nhân vật/đạo cụ được gạch nét chấm nhẹ) → hiện **thẻ mini nổi 3 dòng** (Trạng thái hiện tại + Ma trận `ĐÃ BIẾT/CHƯA BIẾT`), vuốt nhẹ là tắt. |
| **4** | **Thanh Nhảy Cảnh & Thanh Hành Động Thông Minh (Smart Next-Step)** | Cuộn tay từ Cảnh 1 xuống Cảnh 3 trên điện thoại khá mỏi; mở app lên đôi khi không nhớ chương đang dừng ở bước nào. | Trên thanh đỉnh có 3 chấm nhảy thẳng `C1 · C2 · C3 · Hook`, kèm 1 nút gợi ý ngữ cảnh duy nhất: vd `▶ Tiếp tục Ch.138 (Bước 3)` hoặc `🔒 Sửa xong? Khóa sổ ngay`. |
| **5** | **1 Chạm Lưu Văn Mẫu & Copy Chuẩn Đăng Truyện** | Sửa tay được 1 đoạn cực mượt muốn lưu vào `Tông 1–4`, hoặc sửa xong muốn copy mang đi đăng Metruyenchu/TruyenCV mà bị dính dòng trống lạ. | Bôi đen đoạn vừa sửa đẹp → bấm **⭐ Lưu vào Văn mẫu Tông** (tự gắn vào Tông đang viết). Thêm nút **📋 Copy Đăng Truyện** tự dọn dòng trống, ghép tiêu đề chương sạch bóng. |
| **6** | **Thông báo Telegram + Chi phí tính bằng VNĐ** | Chạy ngầm Agent 7 bước mất ~2 phút, cứ phải mở màn hình canh xem xong chưa; nhìn `$0.038` khó cảm nhận rẻ hay đắt. | Gắn 1 webhook Telegram Bot miễn phí (5 dòng code trong `pipeline-worker.ts`): chạy xong bắn tin *"Ch.138 xong! Cache Hit 88% · ~950đ · Mời đại ca sửa tay"* kèm link mở thẳng chương. |
| **7** | **Khóa an toàn PIN & Nhập/Xuất Full Backup 1 Tệp** | Để link Cloudflare mở công khai dễ bị gọi ké API Key; lỡ xóa nhầm dữ liệu trình duyệt Dev mất công nhập lại. | Màn hình khóa PIN 4–6 số cho cá nhân anh + nút **Xuất toàn bộ Dự án (`.json`)** đẩy thẳng lên `Backup_NovelForge` trên Drive chỉ bằng 1 chạm. |

---

## PHẦN 3: THIẾT KẾ LẠI CẤU TRÚC SKILL & FILE ĐỂ ĂN TRỌN PROMPT CACHE HIT (85% – 92%)

Nếu anh bưng nguyên xi 8 Skill và cấu trúc file Google Docs hiện tại vào API, tỷ lệ Cache Hit sẽ chỉ lẹt đẹt **30%–50%** (thậm chí **0% ở một số lượt**). Lý do nằm ở **3 kẻ thù âm thầm phá Cache**:
1. **Rác vận hành Google Docs nằm trong Skill:** ~40% dung lượng 8 skill cũ là hướng dẫn tìm file Drive, chống dính chữ, chống vỡ bảng Markdown, tách 2–3 nhịp, bọc code block copy tay — trong Web App, **Code làm hết việc này**, để lại chỉ tổ phình token vô ích.
2. **Sửa trực tiếp lên tệp Đại cương `03.` làm vỡ Cache mỗi chương:** Cứ khóa sổ xong 1 chương, dấu `[ĐÃ XONG - Ch.137]` thay đổi ngay trong ruột `03.` → **Prefix thay đổi → Cache Hit của cả tệp 5.800 tokens bị reset về 0!**
3. **Đặt thông tin động (Số chương, Ngày giờ, Tông cảnh, POV) lên đầu System Prompt:** Chỉ cần lệch 1 ký tự ở dòng đầu tiên là toàn bộ 5.000 tokens bên dưới mất Cache sạch sẽ!

### 1. Luật Vàng Tách File Để Bất Biến Hóa Tiền Tố (Immutable Core vs. Mutable Pointer)

Dựa trên dung lượng thực tế bộ tệp trên Drive của anh (ước tính `~1,75 tokens/từ` tiếng Việt), ta tái cấu trúc lại toàn bộ kho file như sau:

| Tệp cũ trên Drive | Cấu trúc mới trong Web App | Tầng đặt trong Prompt | Mục đích Cache Hit |
| :--- | :--- | :--- | :--- |
| **`00a. Luật Tác Chiến`** *(~2.200 tok)* | Giữ nguyên **100% bất biến** trong suốt 1 Đại Cảnh Giới (chỉ đổi khi Nâng mốc). | **Tầng 1 (Gốc Chung)** | Dùng làm "mỏ neo đầu tiên" cho cả Dàn ý, Viết, Soi Logic và Khóa sổ! |
| **`03. Đại Cương Chặng`** *(~5.800 tok)* | **Tách đôi thành 2 phần:**<br>• **`03_STATIC`** (Toàn bộ 4 mục gốc — **KHÓA CỨNG KHÔNG SỬA** suốt 18 chương)<br>• **`03_PROGRESS`** (2 dòng nhỏ: `Đã xong Cụm 1–3; đang viết Ch.138`) | • `03_STATIC` → **Tầng 1**<br>• `03_PROGRESS` → **Tầng 3** | **Đột phá lớn nhất:** `03_STATIC` giữ nguyên từng byte suốt cả tháng viết Chặng 4 → **Cache Hit 100% trên cả Bước 1, Bước 2 và Bước 4!** |
| **`00d. Bảng Từ Cấm`** *(~3.100 tok)* | **Tách đôi theo 2 tầng:**<br>• **`00d_CODE_RULES`** (JSON Regex — 70% bảng cũ, **0 đồng token**)<br>• **`00d_SEMANTIC`** (~1.000 tok — chỉ giữ lỗi ngữ cảnh như nội cảm NPC, câu trailer, báo cáo tĩnh) | • `00d_CODE_RULES` → Chạy bằng Code<br>• `00d_SEMANTIC` → **Tầng 1 (Group C)** | Cắt giảm **65% token Soi Văn** và giữ cố định để ăn Cache 100%. |
| **`00c. Xoay Vòng Từ Vựng`** *(~2.100 tok)* | Lưu cấu trúc JSON (tra gợi ý thay từ tức thì cho Linter Code) + bản gọn ~1.400 tok cho AI Soi Văn. | **Tầng 1 (Group C)** | Gom cùng `00d_SEMANTIC` + `Skill Soi Văn` đạt **~3.000 tok** → vượt ngọt ngưỡng Cache Gemini Pro! |
| **`Tông 1–4`** *(~1.400–1.600 tok/tệp)* | Bỏ sạch lời dẫn thừa, chỉ giữ: `3 dòng Nhịp riêng` + `2–3 Văn mẫu chuẩn giọng mới nhất` (cố định ổn định). | **Tầng 2 (Nhánh Cache)** | Đặt ngay sau `[Skill Viết + 00a.]`. Tạo 4 nhánh Cache ấm song song; đổi Tông vẫn **ăn Cache 100% ở Tầng 1**! |
| **`01.` + `02.` + `00b.` + `04.`** | **Giải thể thành Codex nguyên tử** (mỗi Nhân vật / Địa danh / Luật `[W]` / Cơ chế `00b.` / Phục bút `F-xxx` là 1 thẻ riêng). | **Tầng 3 (Đuôi Phẫu Thuật)** | Chỉ bốc đúng các thẻ xuất hiện trong cảnh đó (~300–600 tok) → **0% rác ngữ cảnh, không bao giờ làm hỏng Cache Tầng 1–2!** |

---

### 2. Tái Thiết Kế 8 Skill Cũ Thành 6 "Micro-Skill" Thuần API + 3 Bộ Máy Code (0 Token)

Mỗi Skill mới được **gọt sạch 100% hướng dẫn thao tác Drive/Markdown**, chỉ giữ đúng **tư duy nghiệp vụ + khuôn JSON đầu ra**, rút gọn từ ~1.800–3.000 tokens xuống còn **500–950 tokens/skill**:

| Skill Google Docs cũ | Chuyển hóa trong Web App | Tầng & Nhóm Cache |
| :--- | :--- | :--- |
| `len-va-toi-uu-dan-y` | Tách thành **`S1_OUTLINE`** (~600 tok, bóc thẻ cảnh + chọn `codex_codes`) và **`S2_OUTLINE_AUDIT`** (~500 tok, soi 4 chốt C1–C4). | **Nhóm Cache A** (dùng chung gốc `[00a. + 03_STATIC]` ~8.000 tok!) |
| `viet-ban-thao` | Tinh gọn thành **`S3_DRAFT`** (~900 tok: triết lý mộc gọn, Bộ 3 nhãn `[Trọng tâm]/[Vừa]/[Lướt]`, chống POV thượng đế, dừng đúng Hook). | **Nhóm Cache B** (đứng cùng `00a.` ở Tầng 1 = **~3.100 tok**!) |
| `soi-loi-va-chot-sach` | Tách 3 mũi nhọn:<br>• **`S4_LOGIC_AUDIT`** (~600 tok, xuất JSON thẻ `#L1..`)<br>• **Code Linter `00d.` (0 token)** + **`S5_STYLE_SEMANTIC`** (~500 tok, xuất JSON thẻ `#1..`)<br>• **Code Patcher (0 token)** thay thế chính xác 100% chuỗi, không bao giờ tốn Output Token chép lại cả chương! | • `S4` → **Nhóm Cache A** (ăn ké luôn gốc 8.000 tok của `S1/S2`!)<br>• `S5` → **Nhóm Cache C** (`~3.000 tok`) |
| `khoa-so-va-sao-luu` | **`S7_DELTA_EXTRACT`** (~600 tok, đọc bản sửa tay → chỉ trả JSON Delta) + **Code Commit & Auto-Backup (0 token)**. | **Nhóm Cache D** (đặt `00a.` lên đầu để **dùng chung gốc 2.200 tok với Nhóm A**!) |
| `tien-hoa-he-thong` | **`S8_EVOLUTION`** (chạy tay sau mỗi 5 chương trên bảng `human_edit_diffs`, áp Luật 3 Lần). | Chạy định kỳ (không tốn trong luồng viết hằng chương) |
| `thuc-thi-va-bao-tri-canon` & `bao-tri-workflow` | **Code thay thế 95%:** Codex luôn gọn không cần Defrag; `deadlockTester.ts` tự kiểm tra `00d.` đụng `00c.`/`Tông` mỗi lần anh sửa luật! | **0 token** |
| `kien-truc-su-story-bible` | Giữ nguyên ngoài AI Studio / Gemini Web để anh thảo luận thiết kế 60+ tệp `05.x` miễn phí, xong bấm **1 chạm Kéo từ Drive** vào App! | **0 đồng API** |

---

### 3. Bản Đồ Xếp Tầng "Ăn Trọn Cache Hit" Cho Cả Gemini & DeepSeek

Để **Gemini** (ngưỡng 1.024–2.048 tok) lẫn **DeepSeek** (ngưỡng 64 tok) đều ăn Cache tối đa, `contextCompiler.ts` phải tuân thủ **kiến trúc Cây Tiền Tố (Prefix Tree)** dưới đây — **TUYỆT ĐỐI KHÔNG đưa bất kỳ biến động nào (số chương, thời gian, tên cảnh) vào Tầng 1 và Tầng 2**:

```text
[NHÁNH 1 — KẾ HOẠCH, LOGIC & KHÓA SỔ]  (Dùng chung gốc 00a. lên tận đỉnh!)
├── Gốc 00a. Luật Tác Chiến (~2.200 tok — BẤT BIẾN)
│   ├── + 03_STATIC (~5.800 tok — BẤT BIẾN SUỐT CẢ CHẶNG) ═══ [8.000 TOK CACHE HIT!]
│   │   ├──► + S1_OUTLINE (~600 tok)        + [Tầng 3: 03_PROGRESS + Index Codex + Đoạn nối]
│   │   ├──► + S2_OUTLINE_AUDIT (~500 tok)  + [Tầng 3: Dàn ý S1 + Codex/Luật đã chọn]
│   │   └──► + S4_LOGIC_AUDIT (~600 tok)    + [Tầng 3: Toàn văn chương + Codex chương này & ch.trước]
│   └── + S7_DELTA_EXTRACT (~600 tok)       + [Tầng 3: Bản anh sửa tay + Trạng thái RPG/Codex chạm tới]

[NHÁNH 2 — VIẾT BẢN THẢO]  (Tách hẳn tường lửa khỏi 03./00b./00c./00d.!)
├── S3_DRAFT (~900 tok) + 00a. (~2.200 tok) ══════════════════ [3.100 TOK CACHE HIT 100%!]
│   ├── + Tông 1 (~1.550 tok) ═ [4.650 tok] ─► + [Tầng 3: Thẻ Cảnh + Codex cảnh này + Cảnh đã viết]
│   ├── + Tông 2 (~1.350 tok) ═ [4.450 tok] ─► + [Tầng 3: ...]
│   ├── + Tông 3 (~1.600 tok) ═ [4.700 tok] ─► + [Tầng 3: ...]
│   └── + Tông 4 (~1.620 tok) ═ [4.720 tok] ─► + [Tầng 3: ...]

[NHÁNH 3 — SOI VĂN NGỮ NGHĨA]  (Sạch Canon, chỉ soi văn!)
└── S5_STYLE_SEMANTIC (~500 tok) + 00d_SEMANTIC (~1.000 tok) + 00c_CORE (~1.500 tok) ═ [3.000 TOK CACHE HIT!]
    └──► + [Tầng 3: Toàn văn chương + Báo cáo tóm tắt từ Code Linter Tier-1]
```

### 4. Mẹo Kỹ Thuật Bảo Chứng Không Bao Giờ Rớt Cache (Chống "Miss Ngầm")
1. **Quy tắc "0 Ký Tự Động Trong System":** Không bao giờ chèn câu như `"Hôm nay đang viết Chương 138"` hay `"Thời gian: ..."` vào `systemInstruction` hoặc đầu khối Layer 1. Mọi thông tin của chương hiện tại đều phải nằm dưới vạch ngăn `=== DYNAMIC_PAYLOAD ===` ở cuối cùng.
2. **Đóng dấu mã băm SHA-256 (`prefixHash`) cho Tầng 1:** `contextCompiler.ts` tính 8 ký tự đầu của SHA-256 cho chuỗi Layer 1 trước khi gọi API và hiển thị thẳng trên màn hình Telemetry (`Prefix #a8f3c12e`). Anh chỉ cần nhìn thấy Bước 1, Bước 2, Bước 4 hiện **cùng 1 mã `#a8f3c12e`** là biết chắc 100% chuỗi đầu vào khớp từng byte, không bị bug âm thầm làm vỡ Cache!
3. **Bật Explicit Cache khi vào "Phiên cày liên tục" trên Gemini Pro:** Với Gemini Flash và DeepSeek, Implicit Cache tự động đã quá mượt. Riêng khi anh chọn **Gemini Pro** và định viết liền 2–3 chương trong 1 tiếng, bấm 1 nút **"Khởi động phiên Cache (TTL 60p)"** để App tạo sẵn 2 Explicit Cache cho Nhánh 1 (`8.000 tok`) và Nhánh 2 (`3.100 tok`) → đảm bảo **giảm giá cứng 75%–90% ngay từ giây đầu tiên**!

### 5. Lệnh gửi Antigravity để nâng cấp Chuẩn Cache Hit (03_STATIC + SHA-256 Lock + Micro-Skills)
> *"Hãy tối ưu sâu `src/engines/contextCompiler.ts`, `src/engines/pipelineEngine.ts` và `src/storage/seedDataCh137.ts` theo kiến trúc Cache-First: (1) Tách `arc_outlines` khi đưa vào prompt thành `03_STATIC` (không chứa các dòng tiến độ thay đổi theo chương, đặt cố định ở Layer 1 của Group A) và `03_PROGRESS` (2 dòng tiến độ hiện tại, đẩy xuống Layer 3) để các bước 1, 2, 4 giữ nguyên 100% Prefix Cache xuyên suốt cả chặng; (2) Đặt `00a.` lên đầu tiên ở Group D (Step 7) để tái sử dụng gốc Prefix; (3) Tính và trả về `prefixHash` (8 ký tự SHA-256 của Layer 1) hiển thị trực tiếp trong bảng Telemetry của `AgentSheet`; (4) Cập nhật unit test trong `tests/engines.test.ts` xác minh `prefixHash` của Step 1, Step 2 và Step 4 giống hệt nhau ngay cả khi `03_PROGRESS` thay đổi từ Ch.137 sang Ch.138."*