# NovelForge Mobile — Production Deployment Guide (GitHub → Cloudflare Pages + Supabase)

NovelForge Mobile runs **100% offline locally via IndexedDB** out of the box (pre-seeded with Chapter 137: Ryan, Mia, Julia, Lilith Tier 0, Arc 4), and seamlessly upgrades to **Cloud Production Mode** on **Cloudflare Pages + Supabase**.

---

## 1. Supabase Database Setup (PostgreSQL + RLS)

1. Create a new project at [Supabase](https://supabase.com/dashboard).
2. Open **SQL Editor** → paste and execute `/supabase/supabase_schema.sql`.
   - Provisions all 11 mirrored tables (`projects`, `rule_docs`, `codex_entries`, `knowledge_matrix`, `rpg_state`, `arc_outlines`, `chapters`, `codex_history`, `human_edit_diffs`, `backup_snapshots`, `pipeline_runs`), indexes, and Row Level Security (RLS) policies.
3. Copy your project credentials from **Project Settings → API**:
   - `Project URL` → `VITE_SUPABASE_URL`
   - `anon public` key → `VITE_SUPABASE_ANON_KEY`
   - (Optional, for background worker checkpointing) `service_role` key → `SUPABASE_SERVICE_ROLE_KEY`

---

## 2. GitHub → Cloudflare Pages Deployment

1. Push this repository to GitHub.
2. In **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**, select the repository.
3. Configure **Build Settings**:
   - **Framework preset:** `Vite`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
   - **Functions directory:** `/functions` (automatically detected by Cloudflare Pages for `/functions/api/ai-proxy.ts` and `/functions/api/pipeline-worker.ts`)

---

## 3. Environment Variables & Secrets (Cloudflare Pages)

Configure these under **Cloudflare Pages → Settings → Environment variables** (Production & Preview):

### Server-Side Secrets (Encrypted — never exposed to browser)
| Variable | Required | Purpose |
| :--- | :--- | :--- |
| `GEMINI_API_KEY` | Yes (for Gemini) | Server-side key for `/api/ai-proxy` (Implicit + Explicit `cachedContents` + `thinkingConfig`) |
| `DEEPSEEK_API_KEY` | Optional | Server-side key for DeepSeek (`deepseek-chat` & `deepseek-reasoner`, 64-tok disk prefix caching) |
| `SUPABASE_URL` | Optional (Worker) | Used by `/functions/api/pipeline-worker.ts` to update `pipeline_runs` |
| `SUPABASE_SERVICE_ROLE_KEY` | Optional (Worker) | Server-only key for background checkpoint updates in `pipeline-worker.ts` |
| `PIPELINE_WEBHOOK_SECRET` | Optional (Worker) | Shared header `X-Pipeline-Secret` protecting background queue webhooks |
| `APP_ACCESS_PIN` | Optional (Recommended) | Access PIN protecting the app & API endpoints via `X-App-Pin` header |
| `DRIVE_BRIDGE_URL` | Optional (Drive Sync) | Server-side fallback Web App `/exec` URL from `scripts/google_apps_script_bridge.gs` |
| `DRIVE_BRIDGE_SECRET` | Optional (Drive Sync) | Shared `BRIDGE_SECRET` matching Apps Script Project Properties |
| `QSTASH_TOKEN` | Optional (Worker) | Upstash QStash token if scheduling durable mobile-background steps |

### Client-Side Build Variables (Public)
| Variable | Required | Purpose |
| :--- | :--- | :--- |
| `VITE_SUPABASE_URL` | Optional | Enables automatic Supabase Cloud mode on load (can also be entered at runtime in Settings → Storage & Sync) |
| `VITE_SUPABASE_ANON_KEY` | Optional | Public Supabase anon key used by `SupabaseAdapter` |

---

## 4. Migrating Local IndexedDB Drafts → Supabase Cloud

1. Open **Settings → Storage & Sync** in the NovelForge Mobile UI.
2. Enter your `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (the app automatically switches to `Supabase Cloud` when both fields are saved).
3. Tap **1-Click Sync Local IndexedDB → Supabase Cloud** to push all 11 local tables (Projects, 14 Rule Docs, Codex, Knowledge Matrix, RPG State, V2 Sub-Arcs, Chapters, History, 5-Chapter Diffs, Backup Vault, and Pipeline Runs) directly to PostgreSQL.

---

## 5. Verifying Production Health

- `GET https://<your-pages-domain>/api/ai-proxy` returns `{ ok: true, runtime: "cloudflare-pages-functions", providers: { gemini: true/false, deepseek: true/false } }`.
- Even without API keys configured, NovelForge Mobile supports **Hybrid Manual Fallback** (`Xem Prompt` → `Copy Compiled Prompt` → `Dán ngoài`) and 0-token local **Tier-1 Linter**, **Deadlock Unit Test**, and **Step 6 Pure-Code Patcher**.
