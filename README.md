# LaunchRole — 0–1 YOE Tech Job Board & Monetizable SaaS

A production-ready, Supabase-backed job board built from your **159 real verified fresher / new grad / 0–1 YOE tech listings** (GenAI, Java / Spring Boot, Backend Python, and Full-Stack / SDE-1).

Works **immediately out of the box** using the seeded local dataset (`src/data/seedJobs.json`) and automatically switches to live **Supabase Postgres + Supabase Auth + RLS** once you add your free Supabase keys to `.env`.

---

## 100% Free-Tier Launch Stack
| Layer | Service | Free Limit |
| :--- | :--- | :--- |
| Database + Auth + API | **Supabase Free** | 500 MB Postgres, 50,000 MAU, 500K Edge Function calls/mo |
| Frontend Hosting | **Vercel / Cloudflare Pages / Netlify Free** | Unlimited hobby static hosting + HTTPS |
| Payments (India) | **Razorpay** | ₹0/mo fixed fee (small % only when you earn) |
| Auto-Sync + Keep-Alive | **GitHub Actions Free** | Keeps Supabase active past the 7-day inactivity pause |

---

## Quick Start (Local)
```bash
npm install
npm run dev
```

---

## Connect Your Free Supabase Project (5 Minutes)
1. Go to [supabase.com](https://supabase.com), create a free project (no credit card needed).
2. Open **SQL Editor → New Query**, paste and run `supabase/schema.sql`.
3. Open another query, paste and run `supabase/seed.sql` to import all **159 verified jobs**.
4. Copy `.env.example` to `.env` and fill in:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
5. In **Authentication → Providers**, enable **Email** (and optionally **Google OAuth**).
6. Restart `npm run dev` — the footer status badge automatically flips to **Live Supabase Connected**.

---

## Turn On Live Razorpay Payments (Monetization)
1. Create a Razorpay account (zero setup/monthly fee) and grab your Key ID + Key Secret.
2. Add `VITE_RAZORPAY_KEY_ID` to `.env` (public key only — **never** expose Key Secret in frontend code).
3. Deploy both server-side Edge Functions:
   ```bash
   supabase secrets set RAZORPAY_KEY_ID=your_key_id RAZORPAY_KEY_SECRET=your_key_secret
   supabase functions deploy razorpay-create-order
   supabase functions deploy razorpay-verify
   ```
4. For Razorpay approval/KYC, the 4 required pages (**Privacy**, **Terms**, **Refunds**, **Contact**) are already linked in the footer. Update the contact email in `src/components/LegalModal.tsx` to your real email before submitting.

---

## Prevent Supabase Free 7-Day Pause
Supabase Free pauses projects with no database activity for 7 days. Schedule `scripts/sync_sheet_to_supabase.py` via a free GitHub Actions cron (e.g., every 2 hours or daily) so fresh jobs flow in **and** your database stays continuously active.

---

## Important Note on Job Sources
Before monetizing at scale, prefer **public ATS career pages** (Greenhouse, Lever, Ashby, Workday), **official job APIs**, and **employer-submitted roles** over reselling gated data scraped directly from LinkedIn or Naukri.
