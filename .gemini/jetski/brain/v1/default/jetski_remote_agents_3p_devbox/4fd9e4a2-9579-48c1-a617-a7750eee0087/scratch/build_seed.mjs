import fs from 'node:fs';
import path from 'node:path';

const SCRATCH = '/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/4fd9e4a2-9579-48c1-a617-a7750eee0087/scratch/drive_docs';
const TARGET = '/home/antigravity/novelforge-mobile/src/storage/seedDataCh137.ts';

function readCleanDriveMd(filename) {
  const raw = fs.readFileSync(path.join(SCRATCH, filename), 'utf8');
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\\([.!#[\]()+\-*_~])/g, '$1')
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const doc00a = readCleanDriveMd('00a.md');
const doc00b = readCleanDriveMd('00b.md');
const doc00c = readCleanDriveMd('00c.md');
const docTone1 = readCleanDriveMd('tone_1.md');
const docTone2 = readCleanDriveMd('tone_2.md');
const docTone3 = readCleanDriveMd('tone_3.md');
const docTone4 = readCleanDriveMd('tone_4.md');
const arc03 = readCleanDriveMd('03.md');
const arc05_1a = readCleanDriveMd('05_1a.md');
const arc05_1b = readCleanDriveMd('05_1b.md');
const arc10 = readCleanDriveMd('10_master.md');

// Helper to wrap Vietnamese terms with Unicode word boundaries
const wb = (inner) => `(?<![\\p{L}\\p{N}])(?:${inner})(?![\\p{L}\\p{N}])`;

// Distilled semantic-only 00d markdown for Step 5 AI Style Audit (Gem 03B)
const doc00dSemanticMd = `# 00d. BẢN RÚT GỌN NGỮ NGHĨA CHO TRỢ LÝ SOI VĂN (BƯỚC 5)
*(Toàn bộ 48 nhóm từ cấm cơ học của 00d. đã được tách sang Bộ Quét Từ Cấm 0-Token để quét tức thời. AI Bước 5 chỉ tập trung soi các lỗi ngữ nghĩa, cấu trúc đoạn, POV và ranh giới nhận thức dưới đây — đối chiếu 00c. để đề xuất bản sửa chuẩn Tây huyễn.)*

## 1. Xưng hô ngữ cảnh & Vai vế động
- **AI Lilith:** Luôn gọi Ryan là *"chủ nhân"* (tuyệt đối cấm *"ký chủ"*); thông báo trong khung \`[...]\` bắt buộc dùng đơn vị hiện đại (*giờ, phút, giây, mét, độ C*).
- **Ngôi kể & Đại từ theo phe:** Dùng *"hắn"* cho Ryan và nam nhân vật theo POV/tuyến riêng; phe ta, đồng đội, khuân vác và dân thường dùng *"hắn / người nọ / chiến sĩ / người khuân vác"* (cấm dùng *"gã"* với phe ta/dân thường). *"Con"* chỉ dùng cho ma vật (kể cả Goblin), cấm dùng cho dị tộc trí tuệ.
- **Mật độ từ chỉ vai/ngoại hình:** Cấm lặp *"lão"* liên tiếp khi đã sang tuyến riêng nhân vật nam phụ (tối đa 1 lần mỗi 2–3 đoạn trong POV người trẻ); cấm lặp *"bóng áo [màu]"* thay tên nhân vật qua nhiều câu liền kề.
- **Quản gia / Người hầu đối tác:** Gọi chủ nhân của họ là *"tiểu thư"*, gọi Ryan là *"Ryan tiên sinh"*, gọi người yêu Ryan là *"phu nhân"*; Ryan gọi họ là *"[chức danh + tên] – ngươi"*.

## 2. Ngữ cảnh Hệ thống năng lượng & Miễn trừ khẩu khí POV Ryan
- **Thức Hải:** CHỈ có 2 chức năng là chứa Tinh Thần Lực và chứa Ô Ma Pháp — cấm dùng *"Thức Hải"* cho chấn động, đau đầu hay áp lực thông thường.
- **Miễn trừ độc thoại hài POV Ryan:** Cấm slang hiện đại/công sở/FPS trong lời kể trung tính và thoại trang trọng, NHƯNG miễn trừ khẩu ngữ hài bựa đặc trưng (*"Đậu phộng!"*, *"Mẹ nó!"*, *"Còn có thiên lý sao?!"*, *"ăn không tiêu"*) khi nằm trong độc thoại nội tâm đúng nhịp hài của Ryan.
- **Vỏ bọc Linh Hoàn:** Chỉ gọi *"bánh lương khô dược thảo"* trước mặt người ngoài; trong lời kể và nội tâm riêng bắt buộc gọi đúng tên (*Tam Vị Linh Hoàn, Thể Lực Hoàn, Ma Lực Hoàn, Tinh Thần Hoàn*).

## 3. Chống tái miêu tả, Nhãn tĩnh, Nội cảm NPC & Câu kết "Trailer" (Mục 6)
- **Tái miêu tả & Nhãn tính cách hồ sơ:** Ngoại hình/màu mắt–tóc/trang phục nhân vật quen chỉ tả lần đầu (cấm tả lại nếu không đổi đồ/rách/dính máu); vũ khí quen bỏ tiền tố (*Ma Đạo Kiếm – Khinh Ảnh* → gọi gọn *Khinh Ảnh*); cấm bốc nguyên nhãn tính cách từ 01. (*thực dụng, bao dung, công minh*) dán vào lời kể.
- **Nguyên tắc chỉ báo biến động:** Cơ chế, thông số, đặc tính, kỹ năng, tài sản nếu đứng yên không đổi thì CẤM nhắc lại hay thuyết minh; chỉ viết khi có biến động thực tế ngay tại cảnh.
- **Tính từ trang trí & Động tác đệm:** Cắt tính từ tô vẽ không khí vô nghĩa, cắt từ lén lút thừa (*âm thầm đánh giá, lơ đãng đảo mắt* khi không bị giám sát), cắt động tác đệm cơ học và đuôi giải thích mục đích hiển nhiên (*"...để ghi nhớ địa hình"*, *"...để tìm kẽ hở"*).
- **Nội cảm NPC ngoài POV:** Cấm tả cảm giác bên trong cơ thể NPC ngoài POV (*luồng ấm áp trong lồng ngực, mồ hôi lạnh sau lưng, nghẹn hô hấp*) — chỉ tả dấu hiệu nhìn thấy bằng mắt thường.
- **Nhịp đoạn Mobile & Câu kết:** Cảnh hành động/cơ quan phải tách đoạn thoáng 1–2 câu (cấm dính cục ≥ 4 câu); cấm mở chương lặp lại cuối chương trước; cấm câu kết kiểu *"trailer"* (*"Chuỗi ngày X chính thức bắt đầu"*, *"sắp có biến lớn"*).

## 4. Ranh giới nhận thức người bản địa Terra (Mục 7)
- Người bản địa Terra KHÔNG biết bảng trạng thái: cấm để NPC bản địa nói *"cấp 1..5"*, *"cơ bản"*, số *%* dược phẩm hay phân số ma lực (*"1/6"*); bản địa dùng 5 bậc thuần thục (*Nhập Môn → Thành Thục → Tinh Thông → Chuyên Gia → Đại Sư*) và gọi thi pháp trực tiếp là *"niệm chú"*.`;

const rulesPair = [
  // === MỤC 0 & 1: XƯNG HÔ, NGÔI KỂ, DANH XƯNG ===
  {
    num: '01',
    label: 'Cấm gọi "ký chủ" (AI Lilith)',
    pattern: wb('ký chủ'),
    severity: 'error',
    replacements: ['chủ nhân'],
    note: 'Mục 1: AI Lilith bắt buộc gọi Ryan là "chủ nhân", tuyệt đối cấm "ký chủ".',
  },
  {
    num: '02',
    label: 'Đại từ cấm "y" / "chàng"',
    pattern: wb('y|chàng'),
    severity: 'error',
    replacements: ['hắn', 'người nọ'],
    note: 'Mục 1: Bỏ hoàn toàn đại từ "y" và "chàng"; dùng "hắn" hoặc tên riêng.',
  },
  {
    num: '03',
    label: 'Danh xưng sai "phu khuân vác"',
    pattern: wb('phu khuân vác'),
    severity: 'error',
    replacements: ['người khuân vác'],
    note: 'Mục 0 & 1: Đổi "phu khuân vác" sang "người khuân vác".',
  },
  {
    num: '04',
    label: 'Xưng hô cổ trang "tỷ muội / bọn muội / cô nương"',
    pattern: wb('tỷ\\s*[-–—]\\s*muội|bọn muội|cô nương'),
    severity: 'warning',
    replacements: ['hai nàng', 'tiểu thư', 'nàng'],
    note: 'Mục 1: Dàn nữ chính dùng ta – ngươi / tỷ tỷ, cấm "bọn muội" hoặc gọi người quen là "cô nương".',
  },
  {
    num: '05',
    label: 'Sai tên "Giải Độc Dược Tề" / "bản địa Ma Thần"',
    pattern: wb('Giải Độc Dược Tề|bản địa\\s+(?:Ma Thần|Ác Ma)'),
    severity: 'error',
    replacements: ['Giải Độc Dược Thủy', 'Ma Thần', 'Ác Ma'],
    note: 'Mục 1: Bắt buộc gọi "Giải Độc Dược Thủy"; cấm ghép "bản địa" trước Ma Thần/Ác Ma.',
  },
  {
    num: '06',
    label: 'Dùng "viên..." chỉ người hoặc "con" chỉ dị tộc trí tuệ',
    pattern: wb('viên\\s+(?:quản sự|đội trưởng|kỵ sĩ|thư lại|quan)|con\\s+(?:Tinh Linh|Ải Nhân|Thú Nhân|Nhân Ngư|Bán Tinh Linh)'),
    severity: 'error',
    replacements: ['tên quản sự', 'người Tinh Linh', 'tên Thú Nhân'],
    note: 'Mục 1: "Con" chỉ dùng cho ma vật/Goblin; cấm gọi dị tộc trí tuệ là "con" hay dùng "viên...".',
  },

  // === MỤC 2: TIÊN HIỆP, CỔ TRANG & NĂNG LƯỢNG LẠC HỆ ===
  {
    num: '07',
    label: 'Từ tu tiên / cảnh giới tiên hiệp cấm tuyệt đối',
    pattern: wb('Linh Khí|Tụ Khí|Trúc Cơ|Kim Đan|Nguyên Anh|Đạo Hữu|Tiền Bối'),
    severity: 'error',
    replacements: ['Ma Lực', 'Học Đồ', 'Sơ cấp', 'cường giả', 'ngài'],
    note: 'Mục 2: Hệ thống duy nhất là Ma Lực & 7 Đại Cảnh Giới Tây huyễn, cấm thuật ngữ tu tiên.',
  },
  {
    num: '08',
    label: 'Xưng hô cổ trang cấm (Phu Quân, Thiếp, Nương Tử...)',
    pattern: wb('Phu Quân|Tướng Công|Nương Tử|Ái Phi|Bổn tọa|Tại hạ'),
    severity: 'error',
    replacements: ['ngươi', 'ta', 'phu nhân'],
    note: 'Mục 2: Thoại Ryan – nữ chính dùng "ta – ngươi", cấm xưng hô kiếm hiệp/cung đấu.',
  },
  {
    num: '09',
    label: 'Động từ tu tiên lạc tông (điều tức, đả tọa, thổ nạp...)',
    pattern: wb('điều tức|đả tọa|thổ nạp|nhập định|điều hòa khí tức|vận đại chu thiên|tẩu hỏa nhập ma|linh đài|kết ấn|tu luyện 24/24'),
    severity: 'error',
    replacements: ['duy trì Hô Hấp Pháp', 'tĩnh tâm minh tưởng', 'giữ nhịp thở đều', 'phản phệ tổn thương kinh mạch'],
    note: 'Mục 2 & 00c Mục 5: Dùng động từ Hô Hấp Pháp / Minh Tưởng Pháp chuẩn Tây huyễn.',
  },
  {
    num: '10',
    label: 'Hệ năng lượng "...khí" lạc tông Tây huyễn',
    pattern: wb('đấu khí|Thuần Ma Lực|huyết khí|tà khí|chân khí|kiếm khí|đao khí|âm sát chi khí|huyết năng|dao động hắc ám|Địa Ngục Chi Lực|tường khí'),
    severity: 'error',
    replacements: ['Ma Lực', 'Ác Ma Chi Lực', 'năng lượng huyết tế', 'hắc khí', 'Thâm Uyên Ma Khí', 'kiếm quang'],
    note: 'Mục 0 & 2: Chỉ dùng Ma Lực, Ác Ma Chi Lực, Thâm Uyên Chi Lực/Ma Khí, năng lượng huyết tế, hắc khí.',
  },
  {
    num: '11',
    label: 'Động từ Ma Lực sai ("bơm Ma Lực", "vận công", "vận nhẹ/nặng")',
    pattern: wb('bơm Ma Lực|vận chuyển Ma Lực|vận công|vận nhẹ|vận nặng'),
    severity: 'error',
    replacements: ['truyền Ma Lực', 'điều động Ma Lực', 'rót Ma Lực', 'dẫn Ma Lực'],
    note: 'Mục 0 & 2: Theo 00c Mục 5, Ma Lực dùng truyền / rót / dẫn / điều động.',
  },
  {
    num: '12',
    label: 'Cụm "vận + [tên kỹ năng]" sai chuẩn',
    pattern: wb('vận\\s+(?:Tật Ảnh Bộ|Ảnh Tập|Liễm Tức Thuật|Cường Lực Tiễn|Ám Nhận|Thánh Quang|Tiểu Trị Liệu)'),
    severity: 'error',
    replacements: ['kích hoạt', 'thi triển', 'sử dụng'],
    note: 'Mục 0 & 2: Kỹ năng phải dùng kích hoạt / thi triển / sử dụng, chỉ Hô Hấp Pháp mới dùng vận chuyển.',
  },
  {
    num: '13',
    label: 'Từ kiếm hiệp lạc tông (cao thủ, mật thưởng, phất tay áo, quang mang...)',
    pattern: wb('cao thủ|mật thưởng|phất tay áo|giữ đúng phép công|quang mang|bồi đắp căn cơ|Trung cấp tinh phẩm|Sơ cấp tinh phẩm'),
    severity: 'warning',
    replacements: ['cường giả', 'phần thưởng', 'ánh sáng', 'tăng cường thực lực', 'Trung cấp ma cụ'],
    note: 'Mục 2 & 00c: Thay bằng danh xưng chuẩn Tây huyễn.',
  },
  {
    num: '14',
    label: 'Ước lượng cổ trang gượng "chưa đầy nửa khắc" / "đa tạ"',
    pattern: wb('chưa đầy nửa khắc|đa tạ'),
    severity: 'style',
    replacements: ['một lát', 'chốc lát', 'cảm ơn'],
    note: 'Mục 0 & 2: Khi nghỉ ngắn đổi sang "một lát / chốc lát"; ngang hàng/thân ưu tiên "cảm ơn".',
  },

  // === MỤC 3: SLANG HIỆN ĐẠI, KINH TẾ, CÔNG SỞ, FPS & META-DÀN Ý ===
  {
    num: '15',
    label: 'Slang tài chính / kinh tế hiện đại',
    pattern: wb('ga-lăng|khởi nghiệp|tất toán|chốt kèo|cân kèo|tính kèo|kèo này|kịch kim|mặt bằng giá|quỹ dự phòng|dòng vốn|dòng tiền|thị phần|lãi ròng|giá cắt cổ|bảo kê|chịu chơi|hời to|xôm tụ|đẩy thuyền|demo|đơn sỉ|rơ-le'),
    severity: 'error',
    replacements: ['nguồn thu', 'ngân quỹ thương hội', 'phần lãi chia', 'trình diễn mẫu', 'đơn lớn', 'đóng ngắt luân phiên'],
    note: 'Mục 3 & 00c Mục 3: Cấm từ kinh tế/slang hiện đại trong văn xuôi Tây huyễn.',
  },
  {
    num: '16',
    label: 'Danh xưng thương hội hiện đại (cổ đông, cổ phần, xưởng dược, thương chiến...)',
    pattern: wb('cổ đông|cổ phần|xưởng dược|tiền mặt bằng|thương chiến|tắt lò|mời lên uống trà|cậu bạn trẻ'),
    severity: 'warning',
    replacements: ['đổng sự', 'phần vốn', 'dược phường', 'tiền thuê cửa tiệm', 'tranh đấu', 'đóng cửa', 'đích thân hỏi tội', 'tiểu tử'],
    note: 'Mục 3 & 00c Mục 3: Đổi sang thuật ngữ thương hội chuẩn dị giới.',
  },
  {
    num: '17',
    label: 'Ngôn ngữ công sở / hành chính hiện đại',
    pattern: wb('triển khai đầu việc|chốt lịch|vận hành trơn tru|tối ưu hóa quy trình|chốt xong hồ sơ|tan ca|khép án|theo đúng quy trình|phá án|phòng lấy lời khai|dưới mọi hình thức'),
    severity: 'error',
    replacements: ['vào guồng ổn định', 'trình tự các khâu', 'xong việc', 'đối chiếu sổ sách'],
    note: 'Mục 3: Cấm giọng văn biên bản hành chính / công an hiện đại.',
  },
  {
    num: '18',
    label: 'Danh từ công sở / vật dụng sai chuẩn (văn phòng, phòng họp, mới toanh...)',
    pattern: wb('văn phòng|phòng họp|họp khẩn|bản thảo chuyển nhượng|bản cam kết|mới toanh|không gian chứa đồ|rương gỗ viền sắt'),
    severity: 'warning',
    replacements: ['phòng làm việc', 'phòng nghị sự', 'buổi nghị sự khẩn', 'khế ước chuyển nhượng', 'mới', 'Vòng Tay Không Gian', 'Thanh Đồng Bảo Rương'],
    note: 'Mục 0 & 3: Dùng đúng danh xưng cơ sở & trang bị chuẩn của truyện.',
  },
  {
    num: '19',
    label: 'Thuật ngữ game FPS / quân sự hiện đại',
    pattern: wb('tuyến thủ|đón sóng đầu|bọc sườn|tỉa gục|đòn diện rộng|xả phát|nửa bình ma lực|vắt cạn ma lực|chia nhánh|cày nát|giữ cứng tuyến|radar|buff'),
    severity: 'error',
    replacements: ['tản ra', 'cảm tri', 'hỗ trợ', 'tiêu hao gần nửa Ma Lực'],
    note: 'Mục 3: Cấm thuật ngữ game FPS/MOBA trong bản thảo.',
  },
  {
    num: '20',
    label: 'Vật tư & cơ quan hiện đại ("hòm tiếp tế", "lên dây cót", "khí nén bén ngót")',
    pattern: wb('hòm tiếp tế|khí nén bén ngót|lên dây cót|đại sảnh giải đố|cơ chế giải đố'),
    severity: 'warning',
    replacements: ['hòm vật tư', 'luồng gió sắc lạnh', 'phong nhận', 'bánh răng chuyển động', 'đại sảnh cơ quan', 'cơ quan cổ'],
    note: 'Mục 3 & 00c Mục 3: Thay bằng từ vựng cơ quan cổ chuẩn Tây huyễn.',
  },
  {
    num: '21',
    label: 'Ngôn ngữ Meta-Dàn Ý lọt vào văn xuôi',
    pattern: wb('biến số|kịch bản|nút thắt|tuyến nhân vật|câu giờ theo kế hoạch|trả giá xứng đáng'),
    severity: 'error',
    replacements: ['điểm bất thường', 'kế sách', 'mấu chốt'],
    note: 'Mục 3: Cấm để từ ngữ dàn ý/biên kịch lọt vào lời kể.',
  },
  {
    num: '22',
    label: 'Dùng "quét" cho mắt thường / ánh nhìn',
    pattern: wb('(?:ánh mắt|đưa mắt|mắt|nhìn)\\s+quét|quét\\s+(?:ánh mắt|mắt|nhìn)'),
    severity: 'warning',
    replacements: ['đưa mắt quan sát', 'nhìn quanh', 'quan sát một lượt'],
    note: 'Mục 0 & 3: "Quét" chỉ dành cho chức năng Thu Thập Dữ Liệu của Lilith; mắt thường dùng "quan sát / nhìn quanh".',
  },

  // === MỤC 0 & 4: TỪ TỦ AI, DẪN THOẠI CÔNG NGHIỆP & SÁO NGỮ ===
  {
    num: '23',
    label: 'Gốc "gọn" công nghiệp (nói gọn, đáp gọn, quát gọn...)',
    pattern: wb('nói gọn|đáp gọn|báo gọn|nhắc gọn|quát gọn|kể gọn|đứng gọn|hút gọn|gọn lỏn'),
    severity: 'error',
    replacements: ['thản nhiên đáp', 'lạnh nhạt đáp', 'ngắn gọn nói', 'dứt khoát nói'],
    note: 'Mục 0 & 4: Cấm cụm dẫn thoại công nghiệp gốc "gọn".',
  },
  {
    num: '24',
    label: 'Phó từ giật cục "phắt" (rút phắt, quay phắt, gạt phắt)',
    pattern: wb('rút phắt|quay phắt|hất hàm gạt phắt|gạt phắt|đứng phắt'),
    severity: 'warning',
    replacements: ['rút tay về', 'xoay người lại', 'lạnh nhạt gạt đi', 'đứng dậy'],
    note: 'Mục 0 & 4: Hạn chế từ giật cục "phắt", thay bằng động tác tự nhiên.',
  },
  {
    num: '25',
    label: 'Nhãn dẫn thoại & cảm xúc công nghiệp (chốt hạ, tỉnh bơ, kè sát...)',
    pattern: wb('chốt hạ|tỉnh bơ|nụ cười xã giao sắc sảo|bật cười khẽ|kè sát|biết điều'),
    severity: 'warning',
    replacements: ['thản nhiên nói', 'cười khẽ', 'theo sát sau lưng'],
    note: 'Mục 0 & 4: Xóa nhãn dẫn thoại công nghiệp hoặc thay bằng dẫn thoại tự nhiên ở 00c Mục 1.',
  },
  {
    num: '26',
    label: 'Từ sượng cố hữu ("tắt ngấm", "lực đánh", "khoan bước", "khóa ấn")',
    pattern: wb('tắt ngấm|lực đánh|khoan bước|khóa ấn|trượt êm'),
    severity: 'error',
    replacements: ['tắt', 'sức quét', 'dừng bước', 'nhỏ máu nhận chủ', 'dễ dàng trượt'],
    note: 'Mục 0 & 4: Bắt buộc đổi sang từ chuẩn 00c.',
  },
  {
    num: '27',
    label: 'Sáo ngữ so sánh & miêu tả sượng (trơ như gỗ mục, lạnh băng, mặt cắt không còn giọt máu...)',
    pattern: wb('trơ như gỗ mục|chân nện mạnh xuống|mặt cắt không còn giọt máu|lạnh băng|cái rét ngọt|bùng phát khí thế|quấn ánh sáng dày đặc'),
    severity: 'warning',
    replacements: ['trơ trơ', 'đáp xuống', 'sắc mặt tái nhợt', 'lạnh lẽo', 'giá rét đầu đông', 'rút vũ khí', 'gia trì ma lực'],
    note: 'Mục 4 & 00c: Đổi toàn bộ cụm sáo sang động từ/tính từ gọn chuẩn Tây huyễn.',
  },
  {
    num: '28',
    label: 'Cụm đệm thừa & sến cần cắt bỏ (mồ hôi mịn, như sương gặp nắng, không nói thừa...)',
    pattern: wb('mồ hôi mịn|như sương gặp nắng|hòa vào con suối ngầm cổ xưa|không nói thừa|không kịp nghĩ nhiều|đủ sức nghiền nát cả một mảng tường|một hạt bụi cũng không lọt vào được|thổi rát cả da mặt|đồng tử xanh thẳm thoáng lóe tia sáng'),
    severity: 'warning',
    replacements: ['không nói nhiều', 'không chần chờ'],
    note: 'Mục 4: Cắt bỏ hoàn toàn cụm sáo ngữ phóng đại / đệm thừa của AI.',
  },
  {
    num: '29',
    label: 'Đo thời gian suy nghĩ bằng giây/nhịp thở sượng',
    pattern: wb('trầm ngâm hai giây|lấy một giây|tim đập hụt một nhịp|mấy hơi thở|giữa hai nhịp chân|vài nhịp'),
    severity: 'style',
    replacements: ['hơi suy tư rồi nói', 'chốc lát', 'một thoáng', 'một bước'],
    note: 'Mục 0 & 4: Không đếm giây cho suy nghĩ hay dùng nhịp thở đo thời gian.',
  },
  {
    num: '30',
    label: 'Sáo ngữ dịch máy AI (ớn lạnh sống lưng / không thể không / thở phào không biết đang nín)',
    pattern: wb('một luồng ớn lạnh chạy dọc sống lưng|không thể không nhận ra|thở phào một hơi[^.\\n]{0,25}không hề biết mình đang nín giữ|sự im lặng nặng nề bao trùm không gian'),
    severity: 'error',
    replacements: ['hơi lạnh thấu xương', 'rõ ràng nhận thấy', 'thở phào một hơi', 'không gian tĩnh lặng'],
    note: 'Cấm tuyệt đối cấu trúc văn dịch máy tiếng Anh.',
  },
  {
    num: '31',
    label: 'Cụm tự chế sượng khác (vơi sạch, đọc chú ngữ, chém ngọt, đồng loạt thở phào...)',
    pattern: wb('vơi sạch|đọc chú ngữ|chém ngọt|ngoạm ngang|khoảng trống huơ|kẻ đầu đất|công tử bột|khinh khỉnh|đồng loạt thở phào nhẹ nhõm|Khế Ước Ma Pháp Quyển Trục bản gốc|dòng chữ sắc nét đập thẳng vào mắt'),
    severity: 'warning',
    replacements: ['niệm chú', 'chém đứt phăng', 'Khế Ước Ma Pháp', 'thở phào một hơi'],
    note: 'Mục 4: Thay cụm tự chế sượng của AI bằng từ vựng chuẩn 00c.',
  },

  // === MỤC 5: LỖI GHÉP TỪ AI, THUẬT NGỮ TRẬN PHÁP, PLEONASM & VẬT CHỨA ===
  {
    num: '32',
    label: 'Thuật ngữ đường dẫn trận pháp sai (rãnh đá, rãnh sáng, đường rãnh khắc...)',
    pattern: wb('vòng trận|đường rãnh khắc|đường rãnh sáng|rãnh khắc chìm|rãnh đá|rãnh sáng|rãnh dẫn|rãnh phụ|nhánh dẫn|đường rãnh nhánh|giao điểm rãnh dẫn|điểm giao rãnh đá|mạch dẫn năng(?!\\s+lượng)'),
    severity: 'error',
    replacements: ['mạch trận', 'mạch dẫn năng lượng', 'giao điểm mạch trận', 'mắt trận'],
    note: 'Mục 0 & 5 (đối chiếu 00c Mục 3): Gọi thống nhất là "mạch trận" hoặc "mạch dẫn năng lượng".',
  },
  {
    num: '33',
    label: 'Linh kiện trận pháp & ẩn thân sai (vân khắc, nguồn nuôi, nút trận, ẩn tức)',
    pattern: wb('vân khắc|đường vân|nguồn nuôi|nút trận|ẩn tức'),
    severity: 'error',
    replacements: ['mạng lưới Phù Văn', 'mạch trận', 'cung cấp năng lượng', 'linh kiện trận', 'mắt trận', 'ẩn thân', 'ẩn nấp'],
    note: 'Mục 5 & 00c Mục 3–4: Chuẩn hóa linh kiện trận và động từ ẩn thân.',
  },
  {
    num: '34',
    label: 'Ghép từ sai collocation (vết đau, tanh lợm giọng, hàn khí sắc lẹm, cổ ngữ thông dụng...)',
    pattern: wb('vết đau|mảnh tênh xẻ ngang|tanh lợm giọng|hàn khí sắc lẹm|rò ra|vòng dây thừng|xếp khít từng mạch|cổ ngữ thông dụng'),
    severity: 'error',
    replacements: ['cơn đau', 'chỗ đau', 'mùi tanh nồng', 'luồng gió sắc lạnh', 'rò rỉ', 'dây trói', 'xếp khít từng viên', 'ngôn ngữ thông dụng'],
    note: 'Mục 5: Sửa lỗi ghép danh–tính từ sai vật lý và sai chuẩn từ điển 00c.',
  },
  {
    num: '35',
    label: 'Từ thừa nghĩa "nhanh" (liếc nhanh, quét nhanh, ghi nhanh, đảo nhanh)',
    pattern: wb('liếc nhanh|quét nhanh|ghi nhanh|đảo nhanh'),
    severity: 'warning',
    replacements: ['liếc', 'quan sát', 'đưa mắt nhìn'],
    note: 'Mục 0, 4 & 5: Cắt chữ "nhanh" thừa nghĩa sau động từ thị giác ngắn.',
  },
  {
    num: '36',
    label: 'Cụm pleonasm & ước lượng cảm giác gượng (bước chậm rãi từ từ, dịu đi quá nửa, dội ngược gấp đôi...)',
    pattern: wb('bước chậm rãi từ từ|đứng sững bất động tại chỗ không nhúc nhích|dịu đi quá nửa|dội ngược gấp đôi|ba nhịp nữa|chờ hai hơi'),
    severity: 'warning',
    replacements: ['chậm rãi bước', 'bất động tại chỗ', 'cơn đau dịu đi', 'phản ngược dữ dội', 'ngay lập tức'],
    note: 'Mục 5: Bỏ từ đồng nghĩa chồng chéo và bỏ phân số/con số ước lượng cảm giác gượng.',
  },
  {
    num: '37',
    label: 'Chồng động từ lệch trục (đánh sập tung, giật tay lùi lại, bước rõ ra)',
    pattern: wb('đánh sập tung|giật tay lùi lại|bước rõ ra|lạnh lẽo âm u đến rợn người'),
    severity: 'warning',
    replacements: ['đánh bật tung', 'đánh sập', 'rụt tay về', 'bật lùi nửa bước', 'vẻ lạnh lẽo'],
    note: 'Mục 5: Chỉ chọn 1 động từ chính dứt khoát, không chồng 2 động từ lệch hướng.',
  },
  {
    num: '38',
    label: 'Sai lượng từ & động từ Kỹ Năng Thủy Tinh (quyển/cuốn thủy tinh, nuốt trọn thủy tinh)',
    pattern: wb('(?:quyển|cuốn)\\s+Kỹ Năng Thủy Tinh|nuốt trọn[^.\\n]{0,20}Thủy Tinh'),
    severity: 'error',
    replacements: ['viên Kỹ Năng Thủy Tinh', 'hấp thu viên thủy tinh'],
    note: 'Mục 5 & 00c Mục 5: Kỹ Năng Thủy Tinh bắt buộc dùng lượng từ "viên" và động từ "hấp thu".',
  },
  {
    num: '39',
    label: 'Dấu backtick (`) code lọt vào văn xuôi tiểu thuyết',
    pattern: '`[^`]+`',
    severity: 'error',
    replacements: [],
    note: 'Mục 5: Cấm chèn dấu backtick Markdown code trong bản thảo văn xuôi.',
  },

  // === MỤC 6 & 7: ĐỘNG TÁC VI MÔ THỪA, CÂU TRAILER, BẢN ĐỊA & KHUNG [...] LILITH ===
  {
    num: '40',
    label: 'Từ lén lút thừa trước suy nghĩ nội tâm ("âm thầm đo/đánh giá/suy tính")',
    pattern: wb('âm thầm\\s+(?:đo|đánh giá|suy tính|quan sát|nghĩ|tính toán)|lơ đãng đảo mắt'),
    severity: 'style',
    replacements: ['thầm tính', 'quan sát', 'thoáng liếc qua'],
    note: 'Mục 6: Cấm ghép "âm thầm" trước động từ suy nghĩ nội tâm.',
  },
  {
    num: '41',
    label: 'Chuỗi động tác chân vi mô rườm rà trong chiến đấu',
    pattern: wb('đạp mũi chân|mũi chân điểm nhẹ|bật chéo|trượt ngang|mượn đà lao chéo'),
    severity: 'style',
    replacements: ['nhảy lên né', 'nghiêng người', 'dùng Tật Ảnh Bộ né sang một bên', 'lao thẳng tới'],
    note: 'Mục 6 & 00c Mục 4: Thay chuỗi vi mô thừa bằng động từ thẳng dứt khoát.',
  },
  {
    num: '42',
    label: 'Câu kết kiểu "trailer" / dự báo sến',
    pattern: wb('chính thức bắt đầu|sắp có biến lớn|một cơn bão lớn sắp sửa|chỉ mới là khởi đầu'),
    severity: 'warning',
    replacements: [],
    note: 'Mục 0 & 6: Cấm câu kết chương/cảnh kiểu trailer thuyết minh trước tương lai.',
  },
  {
    num: '43',
    label: 'Từ cấm người bản địa ("niệm tay")',
    pattern: wb('niệm tay'),
    severity: 'error',
    replacements: ['niệm chú', 'tay không niệm chú'],
    note: 'Mục 7: Trong văn xuôi/thoại bản địa bắt buộc dùng "niệm chú", cấm viết tắt kỹ thuật "niệm tay".',
  },
  {
    num: '44',
    label: 'Đơn vị đo cổ (canh giờ, khắc, thước, dặm) lọt vào khung [...] của AI Lilith',
    pattern: '\\[[^\\]\\n]*\\b(?:canh giờ|nửa khắc|một khắc|thước|dặm|tấc)\\b[^\\]\\n]*\\]',
    severity: 'error',
    replacements: [],
    note: 'Mục 0 & 7 (và 00a Mục 4): Thông báo [...] của Lilith bắt buộc dùng giờ, phút, giây, mét, độ C.',
  },
];

const structured00d = rulesPair.map((r) => ({
  id: `00d-${r.num}`,
  code: `00d.${r.num}`,
  label: r.label,
  pattern: r.pattern,
  flags: 'giu',
  severity: r.severity,
  replacements: r.replacements,
  note: r.note,
}));

const structured00c = rulesPair
  .filter((r) => r.replacements.length > 0)
  .map((r) => ({
    id: `00c-${r.num}`,
    code: `00c.${r.num}`,
    label: `Gợi ý thay thế · ${r.label}`,
    pattern: `00d.${r.num}`,
    replacements: r.replacements,
    note: r.note,
  }));

const ch135Text = `"Lùi lại! Trên đầu có ma vật!" Mia hô lớn, không kịp giải thích liền túm vai người khuân vác bên cạnh, giật mạnh ra sau.

Đám khuân vác giật bắn mình, theo phản xạ vứt luôn gánh hàng, nháo nhào lùi lại.

Chớp mắt sau, khoảng tối ngay phía trên đầu họ chợt xuất hiện hàng chục bóng đen to cỡ chậu rửa mặt, nhào xuống đúng khoảng trống tổ hậu cần vừa đứng, tám cái chân đầy gai nhọn nện xuống nền đá lách cách.

Hắc Ảnh Tri Chu!

Con đầu đàn to gấp rưỡi đồng loại vừa chạm đất đã bật lên, đôi càng mang theo độc tố bổ thẳng về phía Mia và người khuân vác vừa ngã ngồi xuống đất.

Ryan lập tức kích hoạt Tật Ảnh Bộ. Nháy mắt đã chắn ngang trước mặt Mia, tay phải rút Khinh Ảnh gia trì Ám Nhận chém ngược lên.

Phập!

Lưỡi kiếm chém đứt phăng hai chân trước con đầu đàn, lực đạo mạnh mẽ hất nó đập thẳng vào vách đá.

Bầy nhện còn lại bị kích động, đồng loạt há miệng phun ra hàng loạt tia tơ đen về phía tổ hậu cần đang rối loạn.

Julia đứng lệch phía sau đã sớm phản ứng, niệm chú dựng lên Thánh Quang Thuẫn chắn trước mặt đám người.

Xèo!

Đám tơ độc đập vào màn chắn ánh sáng rồi rơi lả tả xuống nền đá, một sợi cũng không xuyên được.

Torin chống đại kiếm xuống nền đá, nhìn khoảng tối phía trên rồi quay sang nhìn Mia. Vẻ khinh thường lúc sáng trên gương mặt hắn hoàn toàn biến mất.

"Tiểu thư này tinh mắt thật đấy." Torin nhịn không được cảm thán: "Không có tiếng hô vừa rồi, đám người này ít nhất cũng chết phân nửa."`;

const ch136Text = `Tại khoảng trống ẩm lạnh tầng ba mươi, cả đoàn dừng chân nghỉ lấy hơi. Mia mở túi da chia mấy viên Tam Vị Linh Hoàn đã nhạt hơn nửa dược lực sau gần bốn canh giờ hành quân, chỉ giữ lại viên cuối cùng cất sát bên người.

Ryan nhìn viên linh hoàn trong lòng bàn tay, thầm ghi nhớ chuyện sau chuyến này nhất định phải tìm cách chế hộp giữ dược tính lâu ngày, bằng không đi xa chẳng khác nào đem bột khô đi ăn chống đói.

Khi đoàn viễn chinh tiến xuống ranh giới tầng ba mươi chín và bốn mươi, cả lòng đất bất ngờ rung chuyển dữ dội. Khối đá khắc Phù Văn cổ sập xuống sau lưng, khóa chết hoàn toàn đường rút lui.

Ba mạo hiểm giả tuyến tiên phong rút vũ khí chém mạnh vào phiến đá, liền bị luồng phản chấn đánh bật ngược ra sau, máu tươi rỉ qua kẽ giáp. Garrick cùng Alden kịp thời tiến lên dựng màn chắn cản trọn dư chấn.

"Julia, sang giúp họ một chút đi." Ryan hạ giọng, vừa đủ để hai nàng nghe.

Julia nhìn hắn, ánh mắt thoáng vẻ nghi hoặc.

Ryan biết nàng nghĩ gì, bất đắc dĩ nói: "Chúng ta hiện tại xem như châu chấu trên một sợi dây thừng, lát nữa có chiến đấu, thiếu ba người họ sẽ giảm lực chiến bên ta a."

Julia bừng tỉnh, khẽ cười: "Hì hì, ta còn tưởng ngươi tốt bụng nữa nha."

Mia ở một bên che miệng cười khẽ. Ryan trợn trắng mắt, nhìn sâu vào hành lang đá cổ vừa mở ra trước mặt — Bí Cảnh Trùng Điệp đã nuốt trọn cả đoàn.`;

const ch137Text = `"Không có lỗ khóa, cũng chẳng có cần gạt." Ryan nheo mắt nhìn những mạch trận đứt quãng chạy từ chân tường ra giữa phòng, nơi đặt lác đác vài Khối Đá vuông khắc hoa văn tương tự.

Hắn bước lên hai bước, đi chậm một vòng qua các khối đá, cúi thấp người giữ cự ly nửa thước rồi gọi trong đầu: "Lilith, Thu Thập Dữ Liệu toàn bộ hoa văn quanh đây, sau đó Phân Tích điểm đứt."

[Đã hoàn tất Thu Thập và Phân Tích Dữ Liệu. Phát hiện ba mạch trận đều bị ngắt tại khối đá vuông nằm lệch bên phải. Khối đá này đang xoay lệch góc 90 độ so với nền, có dấu hiệu dẫn Ma Lực kích hoạt.]

Ryan đứng dậy, bước tới đặt hai tay lên mặt đá rồi điều động Ma Lực từ Đan Điền truyền vào. Vừa có Ma Lực mồi, khối đá nặng cả trăm cân liền nhẹ bẫng đi, dễ dàng trượt theo khớp ngầm khi Ryan xoay nó một góc vuông. Tiếng khớp đá ăn vào nhau vang lên dứt khoát. Phiến tường đá dày từ từ trượt sang một bên, để lộ đại sảnh cơ quan rộng lớn phía trong.

***

"Trường năng lượng nhiễu loạn tinh thần, cẩn thận!" Alden cảnh báo.

Ngay khoảnh khắc đó, Julia tiến lên nửa bước đứng sát sau lưng Ryan và Mia. Nàng nâng hai tay lên trước ngực, một tầng Thánh Quang tản ra bao phủ cả ba người lẫn hàng đầu nhóm phía sau. Cơn choáng váng trong đầu Ryan tan biến gần hết, tầm nhìn rõ ràng trở lại.

"Ta giữ được, ngươi cứ xem mạch trận đi." Julia hạ giọng nói.

"Được." Ryan gật đầu, tiến tới khu vực đặt các Khối Đá trung tâm. Hắn men dọc từng cụm từ các góc vào giữa, soi sát từng điểm nối: "Lilith, Thu Thập toàn bộ sơ đồ mạch ta vừa đi qua. Phân Tích quy luật nối rồi Suy Luận trình tự chỉnh ít bước nhất."

[Đang Thu Thập Dữ Liệu... Hoàn tất. Đang Phân Tích cấu trúc mạch kép... Hoàn tất. Đang Suy Luận lộ trình tối ưu.]

Mồ hôi rịn nhẹ trên trán Ryan. Đại sảnh này phức tạp hơn phòng đầu nhiều, Tinh Thần Lực tiêu hao rõ rệt.

Đôi tai Mia dựng thẳng lên, tập trung lắng nghe động tĩnh dưới sàn rồi hô lớn: "Ryan, nhảy sang trái ngay!"

Ryan không chần chờ. Ngay khi vừa xoay xong khối đá Đông Nam vào đúng khớp, hắn nhảy vọt sang trái. Hai phiến đá chỗ hắn vừa đứng sập xuống để lộ khe tối sâu hoắm rồi đóng sập lại sau hai giây.

***

Khi khối đá trung tâm cuối cùng ăn khớp, dòng Ma Lực chạy thông suốt theo từng khúc rẽ mạch trận trên mặt nền rồi bừng sáng khắp đại sảnh.

Lần đầu tiên hắn dẫn Ma Lực xuyên suốt cả mạch trận lớn đến vậy.

Tiếng bánh răng chuyển động dưới sàn im bặt. Trường năng lượng gây choáng cũng biến mất.

Ryan rút tay về, thở ra một hơi dài.

Julia bước tới cạnh Ryan, lo lắng hỏi: "Ngươi không sao chứ?"

"Ổn, chỉ hơi tốn sức thôi." Ryan gật đầu cười, quay sang Mia, giơ ngón cái lên: "Rất giỏi nha."

Mia vui vẻ híp mắt, chiếc đuôi phía sau hơi đong đưa.

Lúc này, ánh sáng trên nền đại sảnh hội tụ thành một rồi chạy thẳng tới cuối sảnh.

Tiếng đá ma sát trầm đục vang dội cả không gian. Đại môn nặng nề từ từ tách làm đôi, mở ra bậc thang rộng dẫn thẳng xuống tầng cuối cùng — Điện Trùm tầng bốn mươi.

Garrick và Alden tiến tới, dừng lại trước mặt nhóm Ryan.

"Làm rất tốt." Garrick trầm giọng nói: "Không có tiểu đội các ngươi, cả đoàn muốn qua đại sảnh này ít nhất cũng phải đổ máu."

Alden cũng gật đầu: "Nghỉ ngơi chút đi, xuống dưới chúng ta sợ rằng phải có một cuộc ác chiến a."`;

const ch137Bridge = `Dòng Ma Lực chạy thông suốt theo từng khúc rẽ mạch trận trên mặt nền rồi bừng sáng khắp đại sảnh.
Lần đầu tiên hắn dẫn Ma Lực xuyên suốt cả mạch trận lớn đến vậy.
Tiếng bánh răng chuyển động dưới sàn im bặt. Trường năng lượng gây choáng cũng biến mất.
Ryan rút tay về, thở ra một hơi dài.
Julia bước tới cạnh Ryan, lo lắng hỏi: "Ngươi không sao chứ?"
"Ổn, chỉ hơi tốn sức thôi." Ryan gật đầu cười, quay sang Mia, giơ ngón cái lên: "Rất giỏi nha."
Mia vui vẻ híp mắt, chiếc đuôi phía sau hơi đong đưa.
Lúc này, ánh sáng trên nền đại sảnh hội tụ thành một rồi chạy thẳng tới cuối sảnh.
Tiếng đá ma sát trầm đục vang dội cả không gian. Đại môn nặng nề từ từ tách làm đôi, mở ra bậc thang rộng dẫn thẳng xuống tầng cuối cùng — Điện Trùm tầng bốn mươi.
Garrick và Alden tiến tới, dừng lại trước mặt nhóm Ryan.
"Làm rất tốt." Garrick trầm giọng nói: "Không có tiểu đội các ngươi, cả đoàn muốn qua đại sảnh này ít nhất cũng phải đổ máu."
Alden cũng gật đầu: "Nghỉ ngơi chút đi, xuống dưới chúng ta sợ rằng phải có một cuộc ác chiến a."`;

const countWords = (s) => s.trim().split(/\s+/).filter(Boolean).length;

const outputTs = `import type { StudioDatabaseDump } from '../types/database';
import { parseV2ArcMarkdown } from '../engines/markdownArcParser';
import { SEED_PROJECT_ID } from './pipelineMeta';

export { createEmptyCheckpointData, PIPELINE_STEPS_META, SEED_PROJECT_ID } from './pipelineMeta';

export const ARC_03_RAW_MD = ${JSON.stringify(arc03)};

export const ARC_05_1A_RAW_MD = ${JSON.stringify(arc05_1a)};

export const ARC_05_1B_RAW_MD = ${JSON.stringify(arc05_1b)};

export const ARC_10_MASTER_RAW_MD = ${JSON.stringify(arc10)};

const DOC_00A_MD = ${JSON.stringify(doc00a)};
const DOC_00B_MD = ${JSON.stringify(doc00b)};
const DOC_00C_MD = ${JSON.stringify(doc00c)};
const DOC_00D_SEMANTIC_MD = ${JSON.stringify(doc00dSemanticMd)};
const DOC_TONE_1_MD = ${JSON.stringify(docTone1)};
const DOC_TONE_2_MD = ${JSON.stringify(docTone2)};
const DOC_TONE_3_MD = ${JSON.stringify(docTone3)};
const DOC_TONE_4_MD = ${JSON.stringify(docTone4)};

const CH135_DRAFT = ${JSON.stringify(ch135Text)};
const CH136_DRAFT = ${JSON.stringify(ch136Text)};
const CH137_AI_DRAFT = ${JSON.stringify(ch137Text)};
const CH137_BRIDGE = ${JSON.stringify(ch137Bridge)};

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
      structured_json: ${JSON.stringify(structured00c, null, 2)},
      updated_at: '2026-12-26T05:15:00.000Z',
    },
    {
      id: '22222222-1111-4111-8111-000000000004',
      project_id: SEED_PROJECT_ID,
      doc_key: '00d',
      title: '00d · Bảng Từ Cấm & Luật Câu Chữ',
      content_md: DOC_00D_SEMANTIC_MD,
      structured_json: ${JSON.stringify(structured00d, null, 2)},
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
      word_count: ${countWords(ch135Text)},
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
      word_count: ${countWords(ch136Text)},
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
      word_count: ${countWords(ch137Text)},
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
            'THẺ CẢNH CHƯƠNG 137 (Tông 2 · Hồ sơ chọn lọc: CHAR_RYAN, CHAR_LILITH, CHAR_JULIA, CHAR_MIA, NPC_GARRICK, NPC_ALDEN, LOC_TANG40, F-005, F-008)\\n1. Cảnh 1 (Phòng Đá Đầu): Ryan giữ cự ly <=0,5m cho Lilith Mốc 0 quét thị giác tìm điểm đứt mạch, điều động Ma Lực xoay khối đá lệch 90 độ mở cửa.\\n2. Cảnh 2 (Đại Sảnh Cơ Quan): Julia phủ Thánh Quang cản trường nhiễu tinh thần, Mia bắt chấn động cứu Ryan khỏi hố sập, Lilith suy luận lộ trình xoay 4 khối đá.\\n3. Cảnh 3 (Mở Đại Môn Tầng 40): Ryan dẫn Ma Lực nối thông đại trận mở đại môn xuống Điện Trùm tầng 40; Garrick và Alden khen ngợi, hạ lệnh nghỉ ngắn.',
          step2_outline_audit:
            'KIỂM DUYỆT DÀN Ý & MA TRẬN NHẬN THỨC ĐẠT CHUẨN (0 VI PHẠM)\\n• Khóa cứng [CHAR_LILITH]: Mốc 0 chỉ quét thị giác <=0,5m, tách bạch với bước chạm tay truyền Ma Lực; vô hình với Julia/Mia/Garrick/Alden.\\n• Khóa cứng [F-007]: Ryan CHƯA BIẾT nguyên nhân địa chấn là do hồ Linh Tuyền rạn nứt + dư chấn Thông Đạo.\\n• Khóa cứng [LAW_LINHHOAN]: Giữ kín chức nghiệp Linh Trù Sư của Mia trước đoàn viễn chinh.\\n• Cấm lặp: Nối thẳng sau cảnh cửa đá Bí Cảnh Trùng Điệp khóa đường lui cuối Ch.136.',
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
`;

fs.writeFileSync(TARGET, outputTs, 'utf8');
console.log('Generated seedDataCh137.ts successfully:', fs.statSync(TARGET).size, 'bytes');
console.log('00d rules:', structured00d.length, '| 00c mappings:', structured00c.length);
