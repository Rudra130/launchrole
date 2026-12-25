#!/usr/bin/env python3
"""
Sync JobsForGeeks (jobsforgeeks.in) jobs & run logs directly from Google Sheets into Supabase.

Zero external pip dependencies (pure Python stdlib).

Usage:
  # Dry run against the live Google Sheet (no Supabase keys needed):
  python3 scripts/sync_sheet_to_supabase.py --dry-run

  # Sync to Supabase Postgres (used by GitHub Actions cron):
  SUPABASE_URL=https://xxxx.supabase.co \
  SUPABASE_SERVICE_ROLE_KEY=eyJ... \
  GOOGLE_SHEET_ID=your-google-sheet-id \
  python3 scripts/sync_sheet_to_supabase.py
"""
from __future__ import annotations

import argparse
import csv
import io
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

DEFAULT_MATCHES_TAB = "Matches"
DEFAULT_RUN_LOG_TAB = "Run Log"
DEFAULT_MAX_JOB_AGE_DAYS = 14
TRACKING_PARAMS = {"fbclid", "gclid", "ref", "src"}


def is_fresh_job(posted_date: str, date_found: str, max_age_days: int = DEFAULT_MAX_JOB_AGE_DAYS) -> bool:
    cutoff = datetime.now(timezone.utc) - timedelta(days=max_age_days)
    for raw in (posted_date, date_found):
        if re.fullmatch(r"\d{4}-\d{2}-\d{2}", raw or ""):
            dt = datetime.strptime(raw, "%Y-%m-%d").replace(hour=23, minute=59, second=59, tzinfo=timezone.utc)
            if dt < cutoff:
                return False
    return True


def _numeric_seq(external_id: str) -> int:
    m = re.search(r"(\d+)$", external_id or "")
    return int(m.group(1)) if m else 0


def build_gviz_csv_url(sheet_id: str, tab_name: str) -> str:
    return (
        f"https://docs.google.com/spreadsheets/d/{urllib.parse.quote(sheet_id)}"
        f"/gviz/tq?tqx=out:csv&sheet={urllib.parse.quote(tab_name)}"
    )


def normalize_url(raw: str) -> str | None:
    trimmed = (raw or "").strip()
    if not trimmed:
        return None
    parts = urllib.parse.urlsplit(trimmed)
    if parts.scheme not in {"http", "https"} or not parts.netloc:
        return None
    query_items = [
        (k, v)
        for k, v in urllib.parse.parse_qsl(parts.query, keep_blank_values=True)
        if not k.lower().startswith("utm_") and k.lower() not in TRACKING_PARAMS
    ]
    cleaned = urllib.parse.urlunsplit(
        (parts.scheme, parts.netloc, parts.path, urllib.parse.urlencode(query_items), parts.fragment)
    )
    return cleaned[:-1] if len(cleaned) > 1 and cleaned.endswith("/") else cleaned


def pad_time_found(raw: str) -> str:
    m = re.match(r"^(\d{1,2}):(\d{2})", (raw or "").strip())
    if not m:
        return "12:00"
    return f"{int(m.group(1)):02d}:{m.group(2)}"


def normalize_posted_date(raw: str) -> str:
    s = (raw or "").strip()
    if not s:
        return "Active / Recent"
    if re.fullmatch(r"\d{5}(?:\.\d+)?", s):
        serial = int(float(s))
        dt = datetime(1899, 12, 30, tzinfo=timezone.utc) + timedelta(days=serial)
        return dt.strftime("%Y-%m-%d")
    return s


def derive_city(location: str) -> str:
    loc = (location or "").strip()
    if not loc:
        return "India"
    if re.search(r"remote", loc, re.I):
        return "Remote"
    primary = re.split(r"[,(/]", loc)[0].strip()
    if re.search(r"bangalore", primary, re.I):
        return "Bengaluru"
    if re.search(r"gurgaon", primary, re.I):
        return "Gurugram"
    return primary or "India"


def split_skills(raw: str) -> list[str]:
    src = (raw or "").strip()
    if not src:
        return []
    parts: list[str] = []
    buf: list[str] = []
    depth = 0
    for ch in src:
        if ch == "(":
            depth += 1
        elif ch == ")" and depth > 0:
            depth -= 1
        if ch == "," and depth == 0:
            item = "".join(buf).strip()
            if item:
                parts.append(item)
            buf = []
        else:
            buf.append(ch)
    tail = "".join(buf).strip()
    if tail:
        parts.append(tail)
    return parts[:16]


def infer_experience_level(experience: str, role_title: str = "") -> str:
    exp = (experience or "").lower()
    title = (role_title or "").lower()

    if re.search(
        r"\b(engineering manager|product manager|delivery manager|program manager|project manager|manager|director|vp |vice president|head of)\b",
        title,
    ) or re.search(r"\b(manager|director|head of)\b", exp):
        return "Manager"

    m = re.search(r"(\d+)\s*(?:\+|to|-|–)\s*(\d+)?", exp)
    min_years = int(m.group(1)) if m else None

    if re.search(r"\b(senior|sr\.?|staff|principal|architect|tech lead|lead engineer)\b", title) or (
        min_years is not None and min_years >= 5
    ):
        return "Senior"

    if (
        re.search(r"\b(early career|mid[- ]?level|sde[- ]?2|sde[- ]?ii)\b", f"{exp} {title}")
        or (min_years is not None and 2 <= min_years <= 4)
        or (min_years == 1 and "0-1" not in exp and "0 - 1" not in exp)
    ):
        return "Early Career"

    if re.search(
        r"\b(fresher|fresh grad|intern|internship|apprentice|trainee|new grad|graduate|student|2025|2026|no experience|0 yoe|passout|batch)\b",
        f"{exp} {title}",
    ):
        return "Fresher"

    return "Entry Level"


def _find_header(headers: list[str], *candidates: str) -> int:
    norm = [re.sub(r"\s+", " ", (h or "").strip().lower()) for h in headers]
    for cand in candidates:
        target = re.sub(r"\s+", " ", cand.strip().lower())
        if target in norm:
            return norm.index(target)
    for cand in candidates:
        target = re.sub(r"\s+", " ", cand.strip().lower())
        for idx, h in enumerate(norm):
            if target in h:
                return idx
    return -1


def parse_matches_csv(
    csv_text: str,
    include_fit_notes: bool = False,
    max_age_days: int = DEFAULT_MAX_JOB_AGE_DAYS,
) -> tuple[list[dict], int, int]:
    """Return (supabase_rows, duplicates_skipped, filtered_out)."""
    clean = csv_text.lstrip("\ufeff")
    rows = list(csv.reader(io.StringIO(clean)))
    if len(rows) < 2:
        return [], 0, 0

    headers = rows[0]
    col = {
        "id": _find_header(headers, "id"),
        "date_found": _find_header(headers, "date found (ist)", "date found"),
        "time_found": _find_header(headers, "time found (ist)", "time found"),
        "posted_date": _find_header(headers, "posted date"),
        "company": _find_header(headers, "company"),
        "role_title": _find_header(headers, "role title", "job title", "title"),
        "track": _find_header(headers, "track", "category"),
        "location": _find_header(headers, "location"),
        "work_mode": _find_header(headers, "work mode", "mode"),
        "experience": _find_header(headers, "experience required", "experience"),
        "salary": _find_header(headers, "salary / compensation", "salary", "compensation"),
        "source": _find_header(headers, "source"),
        "match_score": _find_header(headers, "match score", "score"),
        "skills": _find_header(headers, "matching skills", "skills"),
        "responsibilities": _find_header(headers, "key responsibilities & requirements", "responsibilities"),
        "fit_notes": _find_header(headers, "why it fits", "fit notes"),
        "job_url": _find_header(headers, "job url", "apply url", "url"),
        "status": _find_header(headers, "status"),
        "notes": _find_header(headers, "follow-up / notes", "extra notes", "notes"),
    }

    if col["company"] == -1 or col["role_title"] == -1 or col["job_url"] == -1:
        raise ValueError("Matches sheet is missing required Company / Role Title / Job URL columns.")

    def cell(r: list[str], key: str) -> str:
        idx = col[key]
        return r[idx].strip() if 0 <= idx < len(r) else ""

    now_iso = datetime.now(timezone.utc).isoformat()
    today_str = now_iso[:10]
    seen_urls: set[str] = set()
    payload: list[dict] = []
    duplicates_skipped = 0
    filtered_out = 0

    for i, r in enumerate(rows[1:], start=1):
        if not any(c.strip() for c in r):
            continue
        company = cell(r, "company")
        role_title = cell(r, "role_title")
        job_url = normalize_url(cell(r, "job_url"))
        if not company or not role_title or not job_url:
            filtered_out += 1
            continue

        if job_url in seen_urls:
            duplicates_skipped += 1
            continue
        seen_urls.add(job_url)

        status = cell(r, "status").lower()
        date_raw = cell(r, "date_found")
        date_found = date_raw if re.fullmatch(r"\d{4}-\d{2}-\d{2}", date_raw) else today_str
        posted_date = normalize_posted_date(cell(r, "posted_date"))
        is_active = (status not in {"skipped", "closed", "expired"}) and is_fresh_job(
            posted_date, date_found, max_age_days
        )

        location = cell(r, "location") or "India"
        experience = cell(r, "experience") or "Not Specified"
        salary = cell(r, "salary") or "Not Disclosed"
        salary_disclosed = bool(salary) and not re.search(r"not disclosed|tbd|^n/?a$", salary, re.I)

        raw_score = cell(r, "match_score")
        try:
            score = max(0.0, min(10.0, float(raw_score)))
        except ValueError:
            score = 8.5

        payload.append(
            {
                "external_id": cell(r, "id") or f"SHEET-{i:03d}",
                "date_found": date_found,
                "time_found": pad_time_found(cell(r, "time_found")),
                "posted_date": posted_date,
                "company": company,
                "role_title": role_title,
                "track": cell(r, "track") or "Full-Stack / SDE-1",
                "location": location,
                "city": derive_city(location),
                "work_mode": cell(r, "work_mode") or "Not Specified",
                "experience": experience,
                "experience_level": infer_experience_level(experience, role_title),
                "salary": salary,
                "salary_disclosed": salary_disclosed,
                "source": cell(r, "source") or "Career Page",
                "match_score": round(score, 1),
                "skills": split_skills(cell(r, "skills")),
                "responsibilities": cell(r, "responsibilities"),
                "fit_notes": cell(r, "fit_notes") if include_fit_notes else "",
                "job_url": job_url,
                "extra_notes": cell(r, "notes"),
                "is_active": is_active,
                "sync_source": "sheet",
                "last_seen_at": now_iso,
            }
        )

    payload.sort(
        key=lambda j: (
            f"{j['date_found']} {j['time_found']}",
            j["posted_date"] if re.fullmatch(r"\d{4}-\d{2}-\d{2}", j["posted_date"]) else "",
            _numeric_seq(j["external_id"]),
        ),
        reverse=True,
    )

    return payload, duplicates_skipped, filtered_out


def parse_run_log_csv(csv_text: str) -> list[dict]:
    clean = csv_text.lstrip("\ufeff")
    rows = list(csv.reader(io.StringIO(clean)))
    if len(rows) < 2:
        return []
    headers = rows[0]
    col = {
        "run_at": _find_header(headers, "timestamp (ist)", "timestamp"),
        "portals": _find_header(headers, "portals searched", "portals"),
        "new_count": _find_header(headers, "new roles added", "new count"),
        "dupes": _find_header(headers, "duplicates skipped", "duplicates"),
        "filtered": _find_header(headers, "filtered out"),
        "notes": _find_header(headers, "notes"),
    }
    if col["run_at"] == -1:
        return []

    def cell(r: list[str], key: str) -> str:
        idx = col[key]
        return r[idx].strip() if 0 <= idx < len(r) else ""

    def to_int(val: str) -> int:
        try:
            return max(0, int(float(val)))
        except ValueError:
            return 0

    out: list[dict] = []
    seen: set[str] = set()
    for r in rows[1:]:
        run_at = cell(r, "run_at")
        if not run_at or run_at in seen:
            continue
        seen.add(run_at)
        out.append(
            {
                "run_at": run_at,
                "portals_searched": cell(r, "portals"),
                "new_count": to_int(cell(r, "new_count")),
                "duplicates_skipped": to_int(cell(r, "dupes")),
                "filtered_out": to_int(cell(r, "filtered")),
                "notes": cell(r, "notes"),
                "status": "success",
                "error_summary": "",
            }
        )
    return out


def http_get_text(url: str, timeout: int = 30) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": "JobsForGeeks-Sync/1.0"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read().decode("utf-8", errors="replace")


def supabase_upsert(
    supabase_url: str,
    service_role_key: str,
    table: str,
    on_conflict: str,
    rows: list[dict],
    retries: int = 3,
) -> int:
    url = f"{supabase_url}/rest/v1/{table}?on_conflict={urllib.parse.quote(on_conflict)}"
    data = json.dumps(rows).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=data,
        method="POST",
        headers={
            "Content-Type": "application/json",
            "apikey": service_role_key,
            "Authorization": f"Bearer {service_role_key}",
            "Prefer": "resolution=merge-duplicates,return=minimal",
        },
    )
    last_err: Exception | None = None
    for attempt in range(retries):
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                return resp.status
        except urllib.error.HTTPError as err:
            last_err = err
            if err.code in {429, 500, 502, 503, 504} and attempt < retries - 1:
                time.sleep(2 ** attempt)
                continue
            body = err.read().decode("utf-8", errors="replace")
            raise RuntimeError(f"Supabase {table} upsert HTTP {err.code}: {body}") from err
        except urllib.error.URLError as err:
            last_err = err
            if attempt < retries - 1:
                time.sleep(2 ** attempt)
                continue
            raise
    raise RuntimeError(f"Supabase upsert failed: {last_err}")


def fetch_active_sheet_job_urls(supabase_url: str, service_role_key: str) -> list[str]:
    url = (
        f"{supabase_url}/rest/v1/jobs"
        "?select=job_url&is_active=eq.true&is_employer_posted=eq.false&sync_source=eq.sheet&limit=5000"
    )
    req = urllib.request.Request(
        url,
        headers={
            "apikey": service_role_key,
            "Authorization": f"Bearer {service_role_key}",
        },
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        rows = json.loads(resp.read().decode("utf-8"))
        return [r["job_url"] for r in rows if r.get("job_url")]


def deactivate_missing_jobs(
    supabase_url: str,
    service_role_key: str,
    current_urls: set[str],
) -> int:
    existing_urls = fetch_active_sheet_job_urls(supabase_url, service_role_key)
    if not existing_urls:
        return 0
    # Safety guard: refuse to deactivate if fetched sheet looks unexpectedly truncated (<50%)
    if len(current_urls) < max(1, int(len(existing_urls) * 0.5)):
        print(
            f"Safety guard triggered: fetched {len(current_urls)} URLs vs {len(existing_urls)} active; "
            "skipping deactivation.",
            file=sys.stderr,
        )
        return 0

    missing = [u for u in existing_urls if u not in current_urls]
    if not missing:
        return 0

    for i in range(0, len(missing), 40):
        batch = missing[i : i + 40]
        encoded = ",".join(f'"{u}"' for u in batch)
        url = (
            f"{supabase_url}/rest/v1/jobs"
            f"?job_url=in.({urllib.parse.quote(encoded, safe=':,\"')})"
            "&is_employer_posted=eq.false&sync_source=eq.sheet"
        )
        req = urllib.request.Request(
            url,
            data=json.dumps({"is_active": False}).encode("utf-8"),
            method="PATCH",
            headers={
                "Content-Type": "application/json",
                "apikey": service_role_key,
                "Authorization": f"Bearer {service_role_key}",
                "Prefer": "return=minimal",
            },
        )
        with urllib.request.urlopen(req, timeout=30):
            pass
    return len(missing)


def write_seed_files(jobs: list[dict], run_logs: list[dict]) -> None:
    root = Path(__file__).resolve().parent.parent
    seed_jobs_path = root / "src" / "data" / "seedJobs.json"
    seed_meta_path = root / "src" / "data" / "seedMeta.json"

    frontend_jobs = [
        {
            "id": j["external_id"],
            "dateFound": j["date_found"],
            "timeFound": j["time_found"],
            "postedDate": j["posted_date"],
            "company": j["company"],
            "roleTitle": j["role_title"],
            "track": j["track"],
            "location": j["location"],
            "city": j["city"],
            "workMode": j["work_mode"],
            "experience": j["experience"],
            "experienceLevel": j["experience_level"],
            "salary": j["salary"],
            "salaryDisclosed": j["salary_disclosed"],
            "source": j["source"],
            "matchScore": j["match_score"],
            "skills": j["skills"],
            "responsibilities": j["responsibilities"],
            "fitNotes": j["fit_notes"],
            "jobUrl": j["job_url"],
            "notes": j["extra_notes"],
            "isFeatured": False,
            "isEmployerPosted": False,
        }
        for j in jobs
        if j["is_active"]
    ]
    seed_jobs_path.write_text(json.dumps(frontend_jobs, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    last_log = run_logs[-1] if run_logs else {}
    meta = {
        "totalJobs": len(frontend_jobs),
        "totalScraperRuns": len(run_logs),
        "lastRunTimestamp": last_log.get("run_at", datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")),
        "lastRunPortals": last_log.get("portals_searched", ""),
    }
    seed_meta_path.write_text(json.dumps(meta, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Updated {seed_jobs_path} ({len(frontend_jobs)} active jobs) and {seed_meta_path}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Sync Google Sheet jobs & run logs to Supabase.")
    parser.add_argument("--dry-run", action="store_true", help="Fetch and validate without writing to Supabase.")
    parser.add_argument("--write-seed", action="store_true", help="Optionally refresh local seedJobs.json / seedMeta.json.")
    args = parser.parse_args()

    sheet_id = os.environ.get("GOOGLE_SHEET_ID", "").strip()
    matches_tab = os.environ.get("GOOGLE_SHEET_TAB", DEFAULT_MATCHES_TAB).strip() or DEFAULT_MATCHES_TAB
    run_log_tab = os.environ.get("GOOGLE_RUN_LOG_TAB", DEFAULT_RUN_LOG_TAB).strip() or DEFAULT_RUN_LOG_TAB
    matches_csv_override = os.environ.get("GOOGLE_SHEET_CSV_URL", "").strip()
    if not sheet_id and not matches_csv_override:
        print("Error: Set GOOGLE_SHEET_ID or GOOGLE_SHEET_CSV_URL environment variable.", file=sys.stderr)
        sys.exit(1)
    matches_url = matches_csv_override or build_gviz_csv_url(sheet_id, matches_tab)
    run_log_url = build_gviz_csv_url(sheet_id, run_log_tab) if sheet_id else ""
    include_fit_notes = os.environ.get("SYNC_INCLUDE_FIT_NOTES", "false").strip().lower() == "true"
    deactivate_missing = os.environ.get("SYNC_DEACTIVATE_MISSING", "false").strip().lower() == "true"
    try:
        max_age_days = max(1, int(os.environ.get("MAX_JOB_AGE_DAYS", str(DEFAULT_MAX_JOB_AGE_DAYS))))
    except ValueError:
        max_age_days = DEFAULT_MAX_JOB_AGE_DAYS

    print("Fetching Matches CSV from configured server source...")
    matches_csv = http_get_text(matches_url)
    jobs, dupes_skipped, filtered_out = parse_matches_csv(
        matches_csv, include_fit_notes=include_fit_notes, max_age_days=max_age_days
    )

    run_logs: list[dict] = []
    if run_log_url:
        print("Fetching Run Log CSV from configured server source...")
        run_logs = parse_run_log_csv(http_get_text(run_log_url))

    exp_counts: dict[str, int] = {}
    active_count = 0
    for j in jobs:
        if j["is_active"]:
            active_count += 1
        lvl = j["experience_level"]
        exp_counts[lvl] = exp_counts.get(lvl, 0) + 1

    print(
        f"Parsed {len(jobs)} jobs ({active_count} active, {dupes_skipped} duplicates skipped, "
        f"{filtered_out} invalid filtered) and {len(run_logs)} run log entries."
    )
    print(f"Experience breakdown: {exp_counts}")

    if args.write_seed:
        write_seed_files(jobs, run_logs)

    if args.dry_run:
        if jobs:
            sample = jobs[-1]
            print(
                f"Latest row sample: {sample['external_id']} | {sample['company']} — {sample['role_title']} "
                f"| {sample['experience_level']} | posted={sample['posted_date']} | skills={sample['skills'][:4]}"
            )
        print("Dry run complete — no writes made to Supabase.")
        return

    supabase_url = os.environ.get("SUPABASE_URL", "").rstrip("/")
    service_role_key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    if not supabase_url or not service_role_key:
        print("Error: Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (or pass --dry-run).", file=sys.stderr)
        sys.exit(1)

    batch_size = 50
    for i in range(0, len(jobs), batch_size):
        batch = jobs[i : i + batch_size]
        status = supabase_upsert(supabase_url, service_role_key, "jobs", "job_url", batch)
        print(f"Jobs batch {i // batch_size + 1}: HTTP {status} ({len(batch)} rows)")

    if run_logs:
        for i in range(0, len(run_logs), batch_size):
            batch = run_logs[i : i + batch_size]
            status = supabase_upsert(supabase_url, service_role_key, "scraper_runs", "run_at", batch)
            print(f"Run Log batch {i // batch_size + 1}: HTTP {status} ({len(batch)} rows)")

    if deactivate_missing:
        deactivated = deactivate_missing_jobs(
            supabase_url,
            service_role_key,
            {j["job_url"] for j in jobs if j["is_active"]},
        )
        print(f"Deactivated {deactivated} stale sheet jobs.")

    print(f"Done! Synced {len(jobs)} jobs and {len(run_logs)} run logs to {supabase_url}")


if __name__ == "__main__":
    main()
