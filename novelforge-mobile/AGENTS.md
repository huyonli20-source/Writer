# NovelForge Mobile — Project Rules & Design Guidelines (`AGENTS.md`)

Tài liệu chuẩn bắt buộc tuân thủ cho mọi phiên làm việc trên Google Antigravity trong `novelforge-mobile/`. Đọc kỹ trước khi lập kế hoạch hoặc chỉnh sửa mã nguồn.

## 1. Project Overview & Commands

- **Tech stack thực tế (`package.json`):**
  - **UI & Build:** React `19` (`react@^19.0.1`), TypeScript (`^7.0.2`), Vite `8` (`vite@^8.3.0`), Tailwind CSS v4 (`@tailwindcss/vite@^4.3.3`), `lucide-react`.
  - **Dữ liệu & Offline:** `idb@^8.0.4` (IndexedDB local-first), `@supabase/supabase-js` (cloud sync + RLS), `vite-plugin-pwa`.
  - **AI SDK:** gọi trực tiếp REST API của 4 nhà cung cấp AI (**DeepSeek**, **Gemini**, **OpenAI / ChatGPT**, **Anthropic / Claude**) với Prompt Caching riêng qua `fetch` trong `functions/api/ai-proxy.ts`, `functions/api/pipeline-worker.ts` và `server.ts`.
  - **Dual runtime & tích hợp backend thực tế trên đĩa:**
    - Express local: `server.ts` (dev server & API proxy cục bộ).
    - Cloudflare Workers / Pages Functions: `worker.ts`, `wrangler.jsonc`, `functions/api/` (`ai-proxy.ts`, `drive-sync.ts`, `health.ts`, `pipeline-worker.ts`).
    - Google Apps Script bridge: `scripts/google_apps_script_bridge.gs` (đồng bộ Google Drive qua bridge).
- **Cấu trúc thư mục chính (`src/`):**
  - `src/App.tsx`: shell chính, hydrate dual-storage, **điều phối 6 view toàn màn hình** (`write | agent | vault | review | projects | skills`) + các modal/drawer lazy-loaded, **debounce lưu 2 tầng** (`250ms` ở `ManuscriptEditor.tsx` kèm `pendingChapterIdRef` + `500ms` ở `useChapterAutoSave.ts`) và cứu hộ bản thảo khẩn cấp `novelforge_draft_rescue_v1`.
  - `src/components/`: `AppErrorBoundary.tsx`, `PinLockScreen.tsx`, `PWAInstallButton.tsx`.
  - `src/components/canvas/`: `ManuscriptEditor.tsx`, `ChapterFindReplaceBar.tsx`, `ChapterReferencePanel.tsx`, `TopMicroBar.tsx`, `InlineLintPopup.tsx`.
  - `src/components/navigation/`: `AppSidebar.tsx` (ngăn kéo điều hướng chính; `BottomPill.tsx` và `BottomSheet.tsx` đã được gỡ bỏ).
  - `src/components/sheets/`: `AgentStudioView.tsx` (kèm `agent/`: `FreeChatThread.tsx`, `PipelineStepThread.tsx`, `AgentComposer.tsx`), `AgentSettingsSheet.tsx`, `PromptInspectorModal.tsx`, `ArcSheet.tsx` (kèm `arc/`: `ChaptersBinderTab.tsx`, `ArcsLibraryTab.tsx`), `CodexSheet.tsx` (kèm `codex/`: `ExpandedCodexExtras.tsx`, `CodexEntryForm.tsx`, `CodexActiveTab.tsx`, `CodexLawsTab.tsx`, `CodexRpgTab.tsx`, `CodexArchiveTab.tsx`, `CodexVaultTab.tsx`), `DriveBatchSyncDrawer.tsx`, `DriveFilePickerPanel.tsx`, `GlobalFindReplaceModal.tsx`, `ProjectsView.tsx`, `ReviewLockSheet.tsx` (kèm `review/`: `BannedWordsTab.tsx`), `SettingsModal.tsx`, `SkillsHubView.tsx`, `UnifiedImportHubModal.tsx`.
  - `src/components/ui/`: `CleanMarkdownViewer.tsx`, `CodexImportDiffModal.tsx`, `LockinDeltaReviewPanel.tsx`, `MobilePrimitives.tsx`, `QuickBanModal.tsx`, `RuleFocusEditorModal.tsx`.
  - `src/engines/`: `aiClient.ts`, `backupVault.ts`, `chapterImportParser.ts`, `codePatcher.ts`, `codex01Parser.ts`, `codexGraph.ts`, `codexScanner.ts`, `contextCompiler.ts`, `deadlockTester.ts`, `driveSyncClient.ts`, `extractionVerifier.ts`, `globalSearchEngine.ts`, `hybridIngestion.ts`, `maintenanceEngine.ts`, `markdownArcParser.ts`, `pipelineEngine.ts`, `ruleDocParser.ts`, `tier1Linter.ts`.
  - `src/hooks/`: `useChapterAutoSave.ts`, `usePipelineController.ts`, `useFreeChat.ts`, `useWorkspaceImportHandlers.ts`, `useProjectManager.ts`, `useVaultCrudHandlers.ts`, `usePWAInstall.ts`, `useVirtualKeyboardOpen.ts`.
  - `src/storage/`: `StorageAdapter.ts`, `IndexedDBAdapter.ts`, `SupabaseAdapter.ts`, `emptyWorkspace.ts`, `defaultAppSkills.ts`, `pipelineMeta.ts`.
  - `src/types/`: `database.ts`, `pipeline.ts`, `linter.ts`.
  - `src/utils/`: `aiProxyShared.ts`, `cleanMarkdown.ts`, `editorHelpers.ts`, `publishFormat.ts`, `tokenCounter.ts`, `uuid.ts`.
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
  - **Cấm tuyệt đối:** Đổi tên DB, đổi tên object store, xóa field đang dùng, hoặc phá vỡ tương thích ngược schema của các `localStorage` key:
    - **`novelforge_mobile_settings_v3`** (`StudioSettings`).
    - **`novelforge_draft_rescue_v1`** (bản cứu hộ bản thảo đa chương, tương thích ngược định dạng cũ).
    - **`novelforge_active_project_id_v1`** (dự án đang mở gần nhất).
    - **`novelforge_pin_required_hint`** (gợi ý trạng thái khóa mã PIN khi khởi động).
    - **`novelforge_editor_mode_v1`** (chế độ mở mặc định của `ManuscriptEditor`: `'lint' | 'write'`).
    - **`novelforge_free_chat_v1`** (lịch sử Chat tự do đa dự án, tối đa 40 tin/dự án).
    - **`novelforge_writing_streak_v1`** (chuỗi ngày viết & số chữ mỗi ngày theo múi giờ địa phương `YYYY-MM-DD`).
    - **`novelforge_ai_usage_extra_v1`** (telemetry nhẹ cho lượt AI Sửa nhanh tại chỗ, tối đa 100 bản ghi gần nhất).
- **Core Engines (`src/engines/*`):**
  - Trong các tác vụ chỉ nâng cấp UI/UX, **không được sửa đổi hành vi** của:
    - `src/engines/contextCompiler.ts` — đặc biệt Layer 1 frozen cache prefix (từ doc `00a.`) để giữ cache hit + lọc Fog-of-War.
    - `src/engines/pipelineEngine.ts` — luồng 7 bước (`step1_outline` → `step7_lockin`) và checkpoint.
    - `src/engines/tier1Linter.ts` — Tier-1 linter tốc độ cao, `countWords`, `computeBridgeExcerpt`, `computeRetentionRate`.
    - `src/engines/codePatcher.ts` — vá deterministic, soft-fix card, hoàn tác per-span.
    - `src/engines/deadlockTester.ts` — kiểm tra bế tắc cốt truyện/canon và ngoại lệ `allow-in-tone`.
    - `src/engines/backupVault.ts` — snapshot nguyên tử trước khi vá, lock-in, hoặc upload.
- **API / Backend Parity & Tests:**
  - `server.ts` và `functions/api/ai-proxy.ts` dùng chung logic từ **`src/utils/aiProxyShared.ts`**; khi có yêu cầu sửa backend thì phải đồng bộ cả 2 runtime.
  - Không chỉnh sửa `functions/api/*`, `server.ts`, `worker.ts`, `wrangler.jsonc`, `scripts/google_apps_script_bridge.gs` trừ khi prompt người dùng yêu cầu đích danh.
  - Không tự ý chạm vào `supabase/supabase_schema.sql` hoặc `tests/engines.test.ts` trong tác vụ UI.

## 3. Design System & 3-Theme Rules (`src/index.css`)

- **Hỗ trợ bắt buộc đầy đủ 3 theme** trên mọi màn hình, sheet, modal và component mới/sửa (dùng `@custom-variant` khai báo trong `src/index.css`):
  - `dark` → `@custom-variant dark (&:where(.dark, .dark *));`
  - `oled` → `@custom-variant oled (&:where(.theme-oled, .theme-oled *));`
  - `sepia` → `@custom-variant sepia (&:where(.theme-sepia, .theme-sepia *));`
- **Bộ CSS custom properties chính xác từ `src/index.css`:**

| Token | Warm Sepia (`:root` / `.theme-sepia`) | Dark (`html.dark`) | OLED Black (`html.dark.theme-oled`) |
|---|---|---|---|
| `--nf-canvas` | `#f4ecd8` | `#141414` | `#000000` |
| `--nf-surface` | `#faf5e8` | `#1a1a1a` | `#171717` |
| `--nf-surface-subtle` | `#ede3cb` | `#212121` | `#212121` |
| `--nf-surface-elevated` | `#fffcf4` | `#2a2a2a` | `#2a2a2a` |
| `--nf-border` | `#ddd0b3` | `#2e2e2e` | `#2f2f2f` |
| `--nf-border-subtle` | `#e7dcc3` | `#242424` | `#242424` |
| `--nf-ink` | `#2a2117` | `#f3f3f3` | `#ffffff` |
| `--nf-ink-muted` | `#6f5f4b` | `#9e9e9e` | `#a1a1aa` |
| `--nf-accent` | `#c89b54` (vàng đồng) | `#3b82f6` (xanh dương) | `#3b82f6` (xanh dương) |
| `--nf-accent-ink` | `#8c5e1a` | `#60a5fa` | `#60a5fa` |

- **Utility & helper class sẵn có trong `src/index.css`:**
  - Surface: `.nf-canvas-bg`, `.nf-surface-bg`, `.nf-elevated-bg`.
  - Tương tác & cuộn: `.nf-tap`, `.no-scrollbar`.
  - Animation: `.animate-nf-sheet-up`, `.animate-nf-fade-in`.
  - Typography helper: `.font-reader-serif`, `.font-reader-sans`.
  - Safe-area: `.pt-safe`, `.pb-safe`, `.pl-safe`, `.pr-safe`.
- **Typography (`@theme`):**
  - **Lora** (`--font-display`, `--font-serif` / `font-display`, `font-reader-serif`): tiêu đề chương/mục và văn bản truyện.
  - **Plus Jakarta Sans** (`--font-sans` / `font-sans`, `font-reader-sans`): toàn bộ giao diện điều khiển, nút bấm, nhãn, thẻ.
  - **`font-mono tabular-nums`**: số từ, token, chi phí USD/VND, chỉ số RPG, mã Codex/Foreshadowing.
- **Ngôn ngữ UI:**
  - **100% tiếng Việt tự nhiên**, thống nhất cho tác giả viết tiểu thuyết mạng; tránh dịch máy.
  - Không trộn tiếng Anh không cần thiết trên nút/tab/nhãn (chỉ giữ thuật ngữ quen thuộc như `Arc`, `Codex`, `RPG`, `AI`, `OLED`, `Cache` khi thực sự tự nhiên).
- **Dependencies:**
  - Không tự ý cài thêm thư viện UI/icon/animation bên ngoài vào `package.json` nếu chưa được người dùng duyệt trước.

## 4. Mobile-First UX Rules (Ưu tiên OPPO A53 `360×800` & điện thoại `360px–430px`)

- **Touch target & Phản hồi chạm:**
  - Mọi nút bấm, tab, chip tương tác chính tối thiểu **`44px`** (`min-h-[44px]`).
  - Dùng class **`.nf-tap`** (`scale(0.97)`, `touch-action: manipulation`) cho các điều khiển chạm để phản hồi tức thời và triệt tiêu độ trễ double-tap.
  - Tôn trọng safe-area trên iOS/Android bằng **`.pt-safe`**, **`.pb-safe`**, **`.pl-safe`**, **`.pr-safe`** và CSS fast-path `--safe-area-max-inset-bottom` (không animate `padding-bottom` gây layout thrashing).
  - Tôn trọng `prefers-reduced-motion` (đã cấu hình sẵn trong `src/index.css`).
- **Kỷ luật hiệu năng GPU (Adreno 610 · 90Hz) & RAM (4GB ColorOS):**
  - **Cấm dùng `backdrop-blur-*`** trên các thanh `fixed`/`sticky`, popover nổi hoặc vùng cuộn để tránh rớt khung hình trên GPU Adreno 610; ưu tiên nền bán đục độ mờ cao (`96%–98%`) và lớp phủ modal tĩnh (`bg-black/60`).
  - **Kỷ luật Page Lifecycle 4GB RAM:** Duy trì flush đồng bộ bản thảo khi tab bị ẩn, đóng băng hoặc hủy (`visibilitychange` khi `hidden`, `freeze`, `pagehide`) ở cả `ManuscriptEditor.tsx` (tầng debounce 250ms) và `useChapterAutoSave.ts` (ghi đồng bộ `novelforge_draft_rescue_v1` trước khi gọi async `flushPendingChapterSaves()`), kèm `navigator.storage.persist()` khi khởi động.
- **Chuẩn tương phản WCAG 2.1 AA cho 3 theme:**
  - **Dark / OLED Black:** Nút primary CTA chữ trắng **phải** dùng nền `#2563EB` (`hover: #1D4ED8`), **không** dùng `#3B82F6` đi kèm chữ trắng.
  - **Warm Sepia:** Chữ/icon nhấn trên nền giấy sáng **phải** dùng `--nf-accent-ink` (`#8C5E1A`); chữ phụ **phải** dùng `--nf-ink-muted` (`#6F5F4B`), **không** dùng `#C89B54` hay `#7D6C56` làm màu chữ trên nền giấy sáng.
  - **OLED Black:** Ưu tiên màu chữ dịu `#F0EEE9` thay vì `#FFFFFF` gắt ở vùng đọc và tiêu đề chính.
- **Chống cắt cụt & bẻ dòng xấu:**
  - **Cấm** để nhãn tab/nút bị cắt cụt vô nghĩa (VD: `Mô hìn...`, `DeepSe...`).
  - **Cấm** ép chữ ngắn bẻ thành nhiều dòng dọc khó đọc (VD: `KHÓA / CỨNG / BẬT`); dùng `whitespace-nowrap`, rút gọn nhãn tiếng Việt súc tích, hoặc thanh cuộn ngang `.no-scrollbar`.
- **Bố cục cuộn & Layering:**
  - **Cấm** dùng phần tử `sticky` trôi đè lên vùng đọc hoặc vùng nhập liệu ở giữa màn hình.
  - Điều hướng giữa 6 view dùng ngăn kéo **`AppSidebar.tsx`** (`src/components/navigation/AppSidebar.tsx`) kết hợp **`TopMicroBar.tsx`** (`src/components/canvas/TopMicroBar.tsx`); tuân thủ `pt-safe` / `pb-safe`.
- **Empty State rõ ràng:**
  - Mọi trạng thái rỗng (VD: chương 0 chữ trong `ManuscriptEditor.tsx`, chưa có mục Codex, chưa có bản sao lưu) phải có Empty State rõ ràng kèm **CTA dẫn hướng** thay vì để màn hình trống trơn.

## 5. UI/UX Reference & Visual Verification Standards

- **Định hướng thẩm mỹ theo từng nhóm màn hình** (ưu tiên sự tinh gọn, yên tĩnh và dễ thao tác một tay):
  - **Viết & Thanh điều hướng** (`ManuscriptEditor.tsx`, `TopMicroBar.tsx`, `AppSidebar.tsx`): phong cách *Bear, Craft, Ulysses, Apple Books* — ít viền thừa, micro-header gọn, ngăn kéo điều hướng nhẹ nhàng.
  - **Trợ lý AI** (`AgentStudioView.tsx`): phong cách *Claude Mobile, ChatGPT Mobile, Perplexity* — phân cấp tin nhắn rõ, header gọn, composer thoáng.
  - **Hồ sơ, Kiểm duyệt & Cài đặt** (`ArcSheet.tsx`, `CodexSheet.tsx`, `ReviewLockSheet.tsx`, `SettingsModal.tsx`): phong cách *Notion Mobile, Obsidian Mobile, Linear Mobile* — card 2 tầng rõ ràng, mật độ thông tin cân đối.
  - **Quản lý Dự án, Kỹ năng & Nhập liệu** (`ProjectsView.tsx`, `SkillsHubView.tsx`, `UnifiedImportHubModal.tsx`): phong cách *ChatGPT Projects, Linear Mobile* — danh sách tối giản, phân cấp badge/CTA rõ ràng, ưu tiên nền trung tính ở Dark/OLED.
- **Bắt buộc khi nâng cấp UI/UX:**
  - Quy đổi toàn bộ màu sắc, font chữ, bo góc và border về đúng **Design System 3-theme của NovelForge** (`src/index.css`).
  - Giữ nguyên **100% props, event handlers, debounce 2 tầng (`250ms` ở `ManuscriptEditor.tsx` + `500ms` ở `App.tsx`) kèm `novelforge_draft_rescue_v1`, undo/redo per-span, và cơ chế Backup Vault**.
  - Kiểm chứng trực quan bắt buộc bằng **Browser Tool** ở **3 khung nhìn (`360×800`, `375×812`, `412×915`) × 3 theme (*Warm Sepia*, *Dark*, *OLED Black*)**, lấy **`360×800` (OPPO A53)** làm mốc hẹp ưu tiên hàng đầu.

## 6. Execution & Verification Protocol

- **Lập kế hoạch trước khi sửa:**
  - Với mọi tác vụ sửa từ **2 file trở lên** hoặc nâng cấp UI/UX: lập **Implementation Plan** ngắn gọn (file sẽ sửa, file cấm chạm, cách kiểm chứng) và chờ người dùng duyệt trước khi sửa code.
- **Kiểm chứng bắt buộc sau khi sửa code:**
  - Chạy đủ 3 lệnh trong `novelforge-mobile/` và đảm bảo đều xanh (exit code `0`):
    1. `npm run lint` (`tsc --noEmit`)
    2. `npm run test` (`tsx --test tests/engines.test.ts`)
    3. `npm run build` (`vite build`)
- **Kiểm chứng trực quan cho tác vụ UI:**
  - Kiểm tra thực tế trên trình duyệt ở **3 viewport mobile: `360×800` (OPPO A53 ưu tiên), `375×812`, và `412×915`**.
  - Đối chiếu đủ cả **3 theme** (*Warm Sepia*, *Dark*, *OLED Black*).
  - Đảm bảo không có lỗi console, không cắt chữ/bẻ dòng xấu, toàn bộ CTA/nhãn phụ đạt chuẩn tương phản WCAG AA, và không tràn ngang (`horizontal overflow`).
