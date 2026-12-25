#!/usr/bin/env python3
"""
Sync LaunchRole jobs from a local JSON file (src/data/seedJobs.json) into Supabase.
Run with:
  SUPABASE_URL=https://xxxx.supabase.co SUPABASE_SERVICE_ROLE_KEY=eyJ... python3 scripts/sync_sheet_to_supabase.py

Tip: Schedule this via GitHub Actions every 2 hours (or daily) to:
  1. Upsert newly scraped 0-1 YOE listings into Postgres
  2. Automatically prevent Supabase Free Tier 7-day inactivity pauses!
"""
import json
import os
import sys
import urllib.request
from pathlib import Path

SUPABASE_URL = os.environ.get("SUPABASE_URL", "").rstrip("/")
SERVICE_ROLE_KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
SEED_PATH = Path(__file__).resolve().parent.parent / "src" / "data" / "seedJobs.json"

def upsert_batch(rows: list[dict]) -> int:
    url = f"{SUPABASE_URL}/rest/v1/jobs?on_conflict=job_url"
    data = json.dumps(rows).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=data,
        method="POST",
        headers={
            "Content-Type": "application/json",
            "apikey": SERVICE_ROLE_KEY,
            "Authorization": f"Bearer {SERVICE_ROLE_KEY}",
            "Prefer": "resolution=merge-duplicates,return=minimal",
        },
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        return resp.status

def main():
    if not SUPABASE_URL or not SERVICE_ROLE_KEY:
        print("Error: Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY environment variables.", file=sys.stderr)
        sys.exit(1)

    jobs = json.loads(SEED_PATH.read_text(encoding="utf-8"))
    payload = [
        {
            "external_id": j["id"],
            "date_found": j["dateFound"],
            "time_found": j["timeFound"],
            "posted_date": j["postedDate"],
            "company": j["company"],
            "role_title": j["roleTitle"],
            "track": j["track"],
            "location": j["location"],
            "city": j["city"],
            "work_mode": j["workMode"],
            "experience": j["experience"],
            "salary": j["salary"],
            "salary_disclosed": j["salaryDisclosed"],
            "source": j["source"],
            "match_score": j["matchScore"],
            "skills": j["skills"],
            "responsibilities": j["responsibilities"],
            "fit_notes": j["fitNotes"],
            "job_url": j["jobUrl"],
            "extra_notes": j["notes"],
            "is_featured": j.get("isFeatured", False),
            "is_employer_posted": j.get("isEmployerPosted", False),
            "is_active": True,
        }
        for j in jobs
    ]

    batch_size = 50
    for i in range(0, len(payload), batch_size):
        status = upsert_batch(payload[i : i + batch_size])
        print(f"Batch {i // batch_size + 1}: HTTP {status} ({len(payload[i : i + batch_size])} rows)")

    print(f"Done! Synced {len(payload)} jobs to {SUPABASE_URL}")

if __name__ == "__main__":
    main()
