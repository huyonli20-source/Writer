# NovelForge Mobile — Project Rules & Design Guidelines (`AGENTS.md`)

Tài liệu chuẩn bắt buộc tuân thủ cho mọi phiên làm việc trên Google Antigravity trong `novelforge-mobile/`. Đọc kỹ trước khi lập kế hoạch hoặc chỉnh sửa mã nguồn.

## 1. Project Overview & Commands

- **Tech stack thực tế (`package.json`):**
  - **UI & Build:** React `19` (`react@^19.0.1`), TypeScript (`^7.0.2`), Vite `8` (`vite@^8.3.0`), Tailwind CSS v4 (`@tailwindcss/vite@^4.3.3`), `lucide-react`.
  - **Dữ liệu & Offline:** `idb@^8.0.4` (IndexedDB local-first), `@supabase/supabase-js` (cloud sync + RLS), `vite-plugin-pwa`.
  - **AI SDK:** `@google/genai` (Gemini) + hỗ trợ DeepSeek qua client/proxy.
  - **Dual runtime:**
    - Express local: `server.ts` (dev server & API proxy cục bộ).
    - Cloudflare Workers: `worker.ts`, `wrangler.jsonc`, `functions/api/` (`ai-proxy.ts`, `drive-sync.ts`, `health.ts`, `pipeline-worker.ts`).
- **Cấu trúc thư mục chính (`src/`):**
  - `src/App.tsx`: shell chính, hydrate dual-storage, auto-save (`500ms`), draft rescue, điều phối 6 sheet lazy-loaded.
  - `src/components/canvas/`: `ManuscriptEditor.tsx`, `TopMicroBar.tsx`, `InlineLintPopup.tsx`.
  - `src/components/navigation/`: `BottomPill.tsx`, `BottomSheet.tsx`.
  - `src/components/sheets/`: `AgentStudioView.tsx`, `ArcSheet.tsx`, `CodexSheet.tsx`, `ReviewLockSheet.tsx`, `SettingsModal.tsx`, `DriveBatchSyncDrawer.tsx`, `DriveFilePickerPanel.tsx`.
  - `src/components/ui/`: `MobilePrimitives.tsx`, `QuickBanModal.tsx`.
  - `src/storage/`: `StorageAdapter.ts`, `IndexedDBAdapter.ts`, `SupabaseAdapter.ts`, `emptyWorkspace.ts`, `defaultAppSkills.ts`, `pipelineMeta.ts`.
  - `src/types/`: `database.ts`, `pipeline.ts`, `linter.ts`.
- **Lệnh kiểm chứng bắt buộc** (chạy trong thư mục `novelforge-mobile/`):
  - `npm run lint` → `tsc --noEmit` (kiểm tra type toàn dự án).
  - `npm run test` → `tsx --test tests/engines.test.ts` (kiểm tra toàn bộ engine lõi).
  - `npm run build` → `vite build` (đảm bảo bundle production & PWA build sạch).
  - Dev / Preview: `npm run dev` (`tsx server.ts`), `npm run preview` (`vite preview`).

## 2. Architecture & Data Safety Guardrails (Bất khả xâm phạm)

- **Dual Storage — 11 bảng (`src/storage/StorageAdapter.ts`, `src/types/database.ts`):**
  - Local: IndexedDB tên **`novelforge-mobile-v4-canon`** (version `1`) trong `src/storage/IndexedDBAdapter.ts`.
  - Cloud: Supabase PostgreSQL + RLS trong `src/storage/SupabaseAdapter.ts` và `supabase/supabase_schema.sql`.
  - Danh sách đúng 11 object store / bảng:
    1. `projects`
    2. `rule_docs` (`by-project`)
    3. `codex_entries` (`by-project`)
    4. `knowledge_matrix` (`by-project`)
    5. `rpg_state` (`by-project`)
    6. `arc_outlines` (`by-project`)
    7. `chapters` (`by-project`)
    8. `codex_history` (`by-project`)
    9. `human_edit_diffs` (`by-project`)
    10. `backup_snapshots` (`by-project`)
    11. `pipeline_runs` (`by-project`)
  - **Cấm tuyệt đối:** Đổi tên DB, đổi tên object store, xóa field đang dùng, hoặc phá vỡ tương thích ngược schema của:
    - `StudioSettings` lưu tại `localStorage` key **`novelforge_mobile_settings_v3`** (`src/App.tsx`).
    - Bản cứu hộ bản thảo khẩn cấp tại `localStorage` key **`novelforge_draft_rescue_v1`** (`src/App.tsx`).
- **Core Engines (`src/engines/*`):**
  - Trong các tác vụ chỉ nâng cấp UI/UX, **không được sửa đổi hành vi** của:
    - `src/engines/contextCompiler.ts` — đặc biệt Layer 1 frozen cache prefix (từ doc `00a.`) để giữ cache hit + lọc Fog-of-War.
    - `src/engines/pipelineEngine.ts` — luồng 7 bước (`step1_outline` → `step7_lockin`) và checkpoint.
    - `src/engines/tier1Linter.ts` — Tier-1 linter tốc độ cao, `countWords`, `computeBridgeExcerpt`, `computeRetentionRate`.
    - `src/engines/codePatcher.ts` — vá deterministic, soft-fix card, hoàn tác per-span.
    - `src/engines/deadlockTester.ts` — kiểm tra bế tắc cốt truyện/canon.
    - `src/engines/backupVault.ts` — snapshot nguyên tử trước khi vá, lock-in, hoặc upload.
- **API / Backend & Tests:**
  - Không chỉnh sửa `functions/api/*`, `server.ts`, `worker.ts` trừ khi prompt người dùng yêu cầu đích danh.
  - Không tự ý chạm vào `supabase/supabase_schema.sql` hoặc `tests/engines.test.ts` trong tác vụ UI.

## 3. Design System & 3-Theme Rules (`src/index.css`)

- **Hỗ trợ bắt buộc đầy đủ 3 theme** trên mọi màn hình, sheet, modal và component mới/sửa (dùng `@custom-variant` sẵn có trong `src/index.css`):
  - **Warm Sepia** (`sepia:` → `html.theme-sepia`): `--nf-canvas: #f4ecd8`, `--nf-surface: #faf5e8`, `--nf-border: #ddd0b3`, `--nf-ink: #2a2117`, accent vàng đồng `#C89B54` (`--nf-accent-ink: #8c5e1a`).
  - **Dark** (`dark:` → `html.dark`, ChatGPT Neutral Dark): `--nf-canvas: #141414`, `--nf-surface: #1a1a1a`, `--nf-surface-subtle: #212121`, `--nf-border: #2e2e2e`, `--nf-ink: #f3f3f3`, accent xanh dương `#3B82F6` (`--nf-accent-ink: #60a5fa`) & nút trắng chữ đen cho CTA tối giản kiểu ChatGPT Projects.
  - **OLED Black** (`oled:` → `html.dark.theme-oled`, ChatGPT/Gemini Pure Black): `--nf-canvas: #000000`, `--nf-surface: #171717`, `--nf-surface-subtle: #212121`, `--nf-border: #2f2f2f`, `--nf-ink: #ffffff`, accent xanh dương `#3B82F6` (`--nf-accent-ink: #60a5fa`) & nút trắng chữ đen.
- **Ưu tiên CSS token và utility sẵn có:**
  - Surface & border: `--nf-canvas`, `--nf-surface`, `--nf-surface-subtle`, `--nf-surface-elevated`, `--nf-border`, `--nf-border-subtle`.
  - Ink & accent: `--nf-ink`, `--nf-ink-muted`, `--nf-accent` (vàng đồng **`#c89b54`**), `--nf-accent-ink` (`#8c5e1a` ở Sepia, `#e2b467` ở Dark/OLED).
  - Helper class: `.nf-canvas-bg`, `.nf-surface-bg`, `.nf-elevated-bg`, `.no-scrollbar`, `.animate-nf-sheet-up`, `.animate-nf-fade-in`.
- **Typography:**
  - **Lora** (`font-display`, `font-reader-serif`): tiêu đề chương/mục và văn bản truyện.
  - **Plus Jakarta Sans** (`font-sans`, `font-reader-sans`): toàn bộ giao diện điều khiển, nút bấm, nhãn, thẻ.
  - **`font-mono tabular-nums`**: số từ, token, chi phí USD, chỉ số RPG, mã Codex/Foreshadowing.
- **Ngôn ngữ UI:**
  - **100% tiếng Việt tự nhiên**, thống nhất cho tác giả viết tiểu thuyết mạng; tránh dịch máy.
  - Không trộn tiếng Anh không cần thiết trên nút/tab/nhãn (chỉ giữ thuật ngữ quen thuộc như `Arc`, `Codex`, `RPG`, `AI`, `OLED` khi thực sự tự nhiên).
- **Dependencies:**
  - Không tự ý cài thêm thư viện UI/icon/animation bên ngoài vào `package.json` nếu chưa được người dùng duyệt trước.

## 4. Mobile-First UX Rules (Ưu tiên điện thoại 375px–430px)

- **Touch target & Phản hồi chạm:**
  - Mọi nút bấm, tab, chip tương tác chính tối thiểu **`44px`** (`min-h-[44px]`).
  - Dùng class **`.nf-tap`** (`scale(0.97)` tactile feedback) cho các điều khiển chạm.
  - Tôn trọng safe-area trên iOS/Android bằng **`.pt-safe`**, **`.pb-safe`**, **`.pl-safe`**, **`.pr-safe`**.
  - Tôn trọng `prefers-reduced-motion` (đã cấu hình sẵn trong `src/index.css`).
- **Chống cắt cụt & bẻ dòng xấu:**
  - **Cấm** để nhãn tab/nút bị cắt cụt vô nghĩa (VD: `Mô hìn...`, `DeepSe...`).
  - **Cấm** ép chữ ngắn bẻ thành nhiều dòng dọc khó đọc (VD: `KHÓA / CỨNG / BẬT`); dùng `whitespace-nowrap`, rút gọn nhãn tiếng Việt súc tích, hoặc thanh cuộn ngang `.no-scrollbar`.
- **Bố cục cuộn & Layering:**
  - **Cấm** dùng phần tử `sticky` trôi đè lên vùng đọc hoặc vùng nhập liệu ở giữa màn hình.
  - Action footer trong sheet/drawer phải neo gọn ở cuối `BottomSheet.tsx`; các màn hình điều hướng dùng ngăn kéo **`AppSidebar`** (`src/components/navigation/AppSidebar.tsx`) và tuân thủ `pt-safe` / `pb-safe`.
- **Empty State rõ ràng:**
  - Mọi trạng thái rỗng (VD: chương 0 chữ trong `ManuscriptEditor.tsx`, chưa có mục Codex, chưa có bản sao lưu) phải có Empty State rõ ràng kèm **CTA dẫn hướng** thay vì để màn hình trống trơn.

## 5. UI/UX Reference & Visual Verification Standards

- **Định hướng thẩm mỹ theo từng nhóm màn hình** (ưu tiên sự tinh gọn, yên tĩnh và dễ thao tác một tay):
  - **Tab Viết & Thanh điều hướng** (`ManuscriptEditor.tsx`, `TopMicroBar.tsx`, `BottomPill.tsx`): phong cách *Bear, Craft, Ulysses, Apple Books* — ít viền thừa, micro-header gọn, tab bar bám sát đáy trên mobile.
  - **Tab Trợ lý AI** (`AgentStudioView.tsx`): phong cách *Claude Mobile, ChatGPT Mobile, Perplexity* — phân cấp tin nhắn rõ, composer thoáng.
  - **Tab Hồ sơ, Kiểm duyệt & Cài đặt** (`ArcSheet.tsx`, `CodexSheet.tsx`, `ReviewLockSheet.tsx`, `SettingsModal.tsx`): phong cách *Notion Mobile, Obsidian Mobile, Linear Mobile* — card 2 tầng rõ ràng, mật độ thông tin cân đối.
- **Bắt buộc khi nâng cấp UI/UX:**
  - Quy đổi toàn bộ màu sắc, font chữ, bo góc và border về đúng **Design System 3-theme của NovelForge** (`src/index.css`).
  - Giữ nguyên **100% props, event handlers, auto-save (`500ms` debounce + `novelforge_draft_rescue_v1`), undo/redo per-span, và cơ chế Backup Vault**.
  - Kiểm chứng trực quan bắt buộc bằng **Browser Tool** ở viewport **`375x812`** và **`412x915`** trên cả 3 theme (*Warm Sepia*, *Dark*, *OLED Black*).

## 6. Execution & Verification Protocol

- **Lập kế hoạch trước khi sửa:**
  - Với mọi tác vụ sửa từ **2 file trở lên** hoặc nâng cấp UI/UX: lập **Implementation Plan** ngắn gọn (file sẽ sửa, file cấm chạm, cách kiểm chứng) và chờ người dùng duyệt trước khi sửa code.
- **Kiểm chứng bắt buộc sau khi sửa code:**
  - Chạy đủ 3 lệnh trong `novelforge-mobile/` và đảm bảo đều xanh (exit code `0`):
    1. `npm run lint` (`tsc --noEmit`)
    2. `npm run test` (`tsx --test tests/engines.test.ts`)
    3. `npm run build` (`vite build`)
- **Kiểm chứng trực quan cho tác vụ UI:**
  - Kiểm tra thực tế trên trình duyệt ở 2 viewport mobile: **`375x812`** và **`412x915`**.
  - Đối chiếu đủ cả **3 theme** (*Warm Sepia*, *Dark*, *OLED Black*).
  - Đảm bảo không có lỗi console, không cắt chữ/bẻ dòng xấu, và không tràn ngang (`horizontal overflow`).
