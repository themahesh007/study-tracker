# Study Tracker

A focused, mobile-first study tracker built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, and **Supabase (Google Auth + Postgres)**. Organize topics and lessons with optional YouTube links, track completion progress, maintain a 7-day study streak, and back up or import your data as JSON.

---

## Features (Phase 1 — Foundation)

- **Google OAuth sign-in & protected routes** via Supabase Auth and Next.js middleware.
- **Topics & Lessons CRUD** — add, rename, reorder (up/down), and delete with two-tap inline confirmation (no browser `confirm()` dialogs).
- **Video links & bulk add** — optional YouTube/video links (`Watch` opens in a new tab with `rel="noopener noreferrer"`), inline link editing, and bulk add using lines like `Loops | https://youtube.com/...`.
- **Progress tracking** — 44px+ tick box per lesson, thin single-accent progress bar per topic, and overall progress bar.
- **7-day strip & streak counter** — computed dynamically from `study_log` (never stored as a mutable counter).
- **Light & dark mode** — Spatial UI design tokens in `src/styles/tokens.css` with `>= 4.5:1` contrast, glass only on chrome, solid fallback without `backdrop-filter`, and `prefers-reduced-motion` support.
- **JSON backup & import** — versioned export and strictly validated import (supports v1 exports and older HTML prototype JSON).
- **Starter topics empty state** — one-click seed for Agentic AI, AI Engineering, Python, and Java.

---

## Screenshots

> Add your screenshots to `docs/screenshots/` and update the links below.

| Landing Page | Tracker (Dark Mode) | Tracker (Light / Mobile) |
|---|---|---|
| `docs/screenshots/landing.png` | `docs/screenshots/tracker-dark.png` | `docs/screenshots/tracker-mobile.png` |

---

## Data Model

One unified hierarchy (`track > subjects > lessons`) stored in Postgres with UUID primary keys, `created_at timestamptz default now()`, and `position int` for manual ordering.

| Table | Purpose | Key Columns |
|---|---|---|
| `profiles` | User profile & future mode preference | `id (pk -> auth.users)`, `display_name`, `mode ('career' \| 'college')` |
| `tracks` | Top-level study track (1 default in Phase 1) | `id`, `user_id`, `title`, `mode`, `template_id`, `position` |
| `subjects` | Topics inside a track | `id`, `track_id`, `user_id`, `title`, `group_label`, `position` |
| `lessons` | Ordered lessons inside a topic | `id`, `subject_id`, `user_id`, `title`, `video_url`, `notes`, `position`, `done`, `done_at` |
| `study_log` | Completion events powering 7-day strip & streak | `id`, `user_id`, `lesson_id`, `studied_on`, `action` |

Migrations live in `supabase/migrations/`:
- `0001_phase1_schema.sql` — tables, check constraints, cascading foreign keys, and indexes on `user_id` and foreign keys.
- `0002_phase1_rls.sql` — Row Level Security policies on all 5 tables.

---

## Row Level Security (RLS)

Every table has RLS enabled and enforces per-user isolation:

- `profiles`: users can only `SELECT`, `INSERT`, `UPDATE`, and `DELETE` rows where `id = auth.uid()`.
- `tracks`, `subjects`, `lessons`, `study_log`: users can only access rows where `user_id = auth.uid()`.
- `subjects` and `lessons` `INSERT`/`UPDATE` policies also verify via `EXISTS (...)` that the parent `track_id` / `subject_id` belongs to `auth.uid()`, preventing cross-user foreign key attachment.

### Verifying RLS with two users

Run the automated two-user isolation test:

```bash
npm run test:rls
```

The script (`scripts/test-rls.mjs`) creates two temporary users (User A and User B), inserts rows as User A across all 5 tables, proves User B cannot read, update, delete, spoof `user_id`, or attach child rows to User A's parents, and deletes both temporary users in a `finally` block.

---

## Local Setup

1. **Install dependencies**
   ```bash
   npm install
   ```
   *(On Windows PowerShell with script execution restricted, use `npm.cmd`.)*

2. **Configure environment variables**
   Copy `.env.example` to `.env.local` and fill in your Supabase project values:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-publishable-or-anon-key
   SUPABASE_SERVICE_ROLE_KEY=your-secret-or-service-role-key
   NEXT_PUBLIC_SITE_URL=http://localhost:3000
   ```
   `SUPABASE_SERVICE_ROLE_KEY` is only used by `scripts/test-rls.mjs` and must never be exposed to client code or prefixed with `NEXT_PUBLIC_`.

3. **Run database migrations**
   In **Supabase Dashboard → SQL Editor**, execute:
   1. `supabase/migrations/0001_phase1_schema.sql`
   2. `supabase/migrations/0002_phase1_rls.sql`

4. **Enable Google OAuth**
   In **Supabase → Authentication → Providers**, enable **Google** and add `http://localhost:3000/auth/callback` to **URL Configuration → Redirect URLs**.

5. **Run the RLS test & start the app**
   ```bash
   npm run test:rls
   npm run dev
   ```

---

## Deploying to Vercel

1. Push this repository to GitHub (make sure `.env.local` is gitignored).
2. Import the repository in [Vercel](https://vercel.com/new).
3. Add the following **Environment Variables** in Vercel Project Settings:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `NEXT_PUBLIC_SITE_URL` *(set to your Vercel production URL, e.g. `https://your-app.vercel.app`)*
   - Do **not** add `SUPABASE_SERVICE_ROLE_KEY` to Vercel client env vars (not needed at runtime for Phase 1).
4. Deploy.
5. In **Supabase → Authentication → URL Configuration**, set **Site URL** to your Vercel URL and add `https://your-app.vercel.app/auth/callback` to **Redirect URLs**.
6. Test on a phone: sign in with Google, add a topic/lesson, tick it off, close the tab, and verify it syncs on another device.
