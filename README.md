# JobsForGeeks (`jobsforgeeks.in`)

A clean, fast tech & AI job board covering **all experience levels** (`Fresher`, `Entry Level`, `Early Career`, `Senior`, and `Manager`) with **server-side proxied live syncing**, circular light/dark theme switching, and optional **Supabase + Razorpay** SaaS infrastructure.

## Security & Sync Architecture

**Browser requests NEVER touch Google Sheets directly.**
- Frontend calls only `/api/jobs` (or Supabase Postgres when configured).
- Google Sheet IDs, URLs, and credentials stay strictly in **server-only environment variables** (never prefixed with `VITE_`).
- `/api/jobs` ([server/jobsProxy.ts](server/jobsProxy.ts), [api/jobs.ts](api/jobs.ts), and Vite dev/preview middleware) fetches, sanitizes, strips private columns (`Why It Fits`, `Date Applied`), caches responses (`60s` TTL + `10s` refresh cooldown), and hides upstream errors/URLs.

### Recommended Extra Lock-Down (Lock the Sheet Itself)
If the Google Sheet link was ever shared publicly before, switch **Share → General access → Restricted** so nobody can open it directly. Once restricted, sync via **Supabase Postgres** using a private Service Account or private Apps Script trigger.

---

## Mode 1 — Server-Side `/api/jobs` Proxy (Active Immediately)
1. Copy `.env.example` to `.env` (gitignored).
2. Set `GOOGLE_SHEET_ID` (**no `VITE_` prefix!**).
3. Run `npm run dev` — frontend calls `/api/jobs` automatically on load, on tab focus, every 2 minutes, and on **Sync now**.

## Mode 2 — Supabase Postgres Sync (Optional, for Auth / Alerts / Payments)
1. Create a free project at [supabase.com](https://supabase.com).
2. Run `supabase/schema.sql` (fresh setup) or `supabase/migrations/001_sheet_sync.sql` (existing project) in **SQL Editor**.
3. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to `.env`.
4. Add repository secrets in GitHub (**Settings → Secrets → Actions**):
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `GOOGLE_SHEET_ID`
5. `.github/workflows/sync-jobs.yml` syncs **`Matches`** → `public.jobs` and **`Run Log`** → `public.scraper_runs` every 2 hours (at `:10`), keeping Postgres updated and preventing Supabase Free's 7-day inactivity pause.
6. **Optional instant push**: Deploy `supabase/functions/sheet-sync/index.ts` (`SHEET_SYNC_SECRET`, `GOOGLE_SHEET_ID`) and paste `scripts/apps_script_webhook.gs` into **Extensions → Apps Script** with an *On change* trigger.

---

## Quick Start
```bash
npm install
npm run dev
```

## Sync Script Checks
```bash
python -m unittest scripts/test_sync_sheet.py
$env:GOOGLE_SHEET_ID="your-sheet-id"; python scripts/sync_sheet_to_supabase.py --dry-run
```
