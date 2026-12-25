// Supabase Edge Function: sheet-sync
// Instant push webhook invoked by Google Apps Script (or manual curl/cron)
// whenever new rows are added to the Google Sheet.
//
// Deploy:
//   supabase secrets set SHEET_SYNC_SECRET=your-long-random-secret
//   supabase functions deploy sheet-sync --no-verify-jwt

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type",
};

const DEFAULT_SHEET_TAB = "Matches";

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  const clean = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') inQuotes = true;
    else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\r") {
      if (clean[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
    } else if (ch === "\n") {
      row.push(field);
      field = "";
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.some((c) => c.trim() !== "")) rows.push(row);
  }
  return rows;
}

function normalizeUrl(raw: string): string | null {
  try {
    const parsed = new URL((raw || "").trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    for (const key of Array.from(parsed.searchParams.keys())) {
      const k = key.toLowerCase();
      if (k.startsWith("utm_") || k === "fbclid" || k === "gclid" || k === "ref" || k === "src") {
        parsed.searchParams.delete(key);
      }
    }
    const s = parsed.toString();
    return s.length > 1 && s.endsWith("/") ? s.slice(0, -1) : s;
  } catch {
    return null;
  }
}

function inferExperienceLevel(experience: string, title: string): string {
  const exp = (experience || "").toLowerCase();
  const t = (title || "").toLowerCase();
  if (/\b(engineering manager|product manager|delivery manager|program manager|project manager|manager|director|vp |vice president|head of)\b/.test(t) || /\b(manager|director|head of)\b/.test(exp)) return "Manager";
  const m = exp.match(/(\d+)\s*(?:\+|to|-|–)\s*(\d+)?/);
  const min = m ? Number(m[1]) : null;
  if (/\b(senior|sr\.?|staff|principal|architect|tech lead|lead engineer)\b/.test(t) || (min !== null && min >= 5)) return "Senior";
  if (/\b(early career|mid[- ]?level|sde[- ]?2|sde[- ]?ii)\b/.test(`${exp} ${t}`) || (min !== null && min >= 2 && min <= 4) || (min === 1 && !exp.includes("0-1") && !exp.includes("0 - 1"))) return "Early Career";
  if (/\b(fresher|fresh grad|intern|internship|apprentice|trainee|new grad|graduate|student|2025|2026|no experience|0 yoe|passout|batch)\b/.test(`${exp} ${t}`)) return "Fresher";
  return "Entry Level";
}

function splitSkills(raw: string): string[] {
  const out: string[] = [];
  let buf = "";
  let depth = 0;
  for (const ch of raw || "") {
    if (ch === "(") depth++;
    else if (ch === ")" && depth > 0) depth--;
    if (ch === "," && depth === 0) {
      if (buf.trim()) out.push(buf.trim());
      buf = "";
    } else buf += ch;
  }
  if (buf.trim()) out.push(buf.trim());
  return out.slice(0, 16);
}

function deriveCity(loc: string): string {
  if (/remote/i.test(loc)) return "Remote";
  const first = (loc || "").split(/[,(/]/)[0].trim();
  if (/bangalore/i.test(first)) return "Bengaluru";
  if (/gurgaon/i.test(first)) return "Gurugram";
  return first || "India";
}

function findCol(headers: string[], ...candidates: string[]): number {
  const norm = headers.map((h) => h.trim().toLowerCase().replace(/\s+/g, " "));
  for (const c of candidates) {
    const idx = norm.indexOf(c.toLowerCase());
    if (idx !== -1) return idx;
  }
  for (const c of candidates) {
    const idx = norm.findIndex((h) => h.includes(c.toLowerCase()));
    if (idx !== -1) return idx;
  }
  return -1;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const syncSecret = Deno.env.get("SHEET_SYNC_SECRET") ?? "";
  const authHeader = req.headers.get("Authorization") ?? "";
  if (!syncSecret || authHeader !== `Bearer ${syncSecret}`) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const sheetId = Deno.env.get("GOOGLE_SHEET_ID") ?? "";
  const sheetTab = Deno.env.get("GOOGLE_SHEET_TAB") || DEFAULT_SHEET_TAB;
  const includeFitNotes = Deno.env.get("SYNC_INCLUDE_FIT_NOTES") === "true";
  const parsedMaxAge = Number.parseInt(Deno.env.get("MAX_JOB_AGE_DAYS") || "14", 10);
  const maxAgeDays = Number.isFinite(parsedMaxAge) && parsedMaxAge > 0 ? parsedMaxAge : 14;
  const cutoffMs = Date.now() - maxAgeDays * 86400000;

  if (!supabaseUrl || !serviceRoleKey || !sheetId) {
    return new Response(JSON.stringify({ error: "Server sync secrets not configured" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const csvUrl = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(sheetId)}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(sheetTab)}`;
    const res = await fetch(csvUrl, { cache: "no-store" });
    if (!res.ok) {
      throw new Error(`Sheet fetch failed: HTTP ${res.status}`);
    }
    const table = parseCsv(await res.text());
    if (table.length < 2) {
      return new Response(JSON.stringify({ synced: 0 }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const headers = table[0];
    const col = {
      id: findCol(headers, "id"),
      dateFound: findCol(headers, "date found (ist)", "date found"),
      timeFound: findCol(headers, "time found (ist)", "time found"),
      postedDate: findCol(headers, "posted date"),
      company: findCol(headers, "company"),
      roleTitle: findCol(headers, "role title", "job title"),
      track: findCol(headers, "track"),
      location: findCol(headers, "location"),
      workMode: findCol(headers, "work mode"),
      experience: findCol(headers, "experience required", "experience"),
      salary: findCol(headers, "salary / compensation", "salary"),
      source: findCol(headers, "source"),
      matchScore: findCol(headers, "match score"),
      skills: findCol(headers, "matching skills", "skills"),
      responsibilities: findCol(headers, "key responsibilities & requirements", "responsibilities"),
      fitNotes: findCol(headers, "why it fits"),
      jobUrl: findCol(headers, "job url", "url"),
      status: findCol(headers, "status"),
      notes: findCol(headers, "follow-up / notes", "extra notes"),
    };

    const get = (r: string[], idx: number) => (idx >= 0 && idx < r.length ? r[idx].trim() : "");
    const seen = new Set<string>();
    const nowIso = new Date().toISOString();
    const payload: Record<string, unknown>[] = [];

    for (let i = 1; i < table.length; i++) {
      const r = table[i];
      const company = get(r, col.company);
      const roleTitle = get(r, col.roleTitle);
      const jobUrl = normalizeUrl(get(r, col.jobUrl));
      if (!company || !roleTitle || !jobUrl || seen.has(jobUrl)) continue;
      seen.add(jobUrl);

      const status = get(r, col.status).toLowerCase();
      const dateFoundRaw = get(r, col.dateFound);
      const dateFound = /^\d{4}-\d{2}-\d{2}$/.test(dateFoundRaw) ? dateFoundRaw : nowIso.slice(0, 10);
      const postedDate = get(r, col.postedDate) || "Active / Recent";
      const postedMs = /^\d{4}-\d{2}-\d{2}$/.test(postedDate) ? Date.parse(`${postedDate}T23:59:59Z`) : NaN;
      const foundMs = Date.parse(`${dateFound}T23:59:59Z`);
      const isFresh = (Number.isNaN(postedMs) || postedMs >= cutoffMs) && (Number.isNaN(foundMs) || foundMs >= cutoffMs);
      const isActive = status !== "skipped" && status !== "closed" && status !== "expired" && isFresh;
      const location = get(r, col.location) || "India";
      const experience = get(r, col.experience) || "Not Specified";
      const salary = get(r, col.salary) || "Not Disclosed";
      const rawTime = get(r, col.timeFound);
      const tm = rawTime.match(/^(\d{1,2}):(\d{2})/);
      const timeFound = tm ? `${tm[1].padStart(2, "0")}:${tm[2]}` : "12:00";
      const rawScore = Number.parseFloat(get(r, col.matchScore));

      payload.push({
        external_id: get(r, col.id) || `SHEET-${String(i).padStart(3, "0")}`,
        date_found: dateFound,
        time_found: timeFound,
        posted_date: postedDate,
        company,
        role_title: roleTitle,
        track: get(r, col.track) || "Full-Stack / SDE-1",
        location,
        city: deriveCity(location),
        work_mode: get(r, col.workMode) || "Not Specified",
        experience,
        experience_level: inferExperienceLevel(experience, roleTitle),
        salary,
        salary_disclosed: Boolean(salary) && !/not disclosed|tbd|^n\/?a$/i.test(salary),
        source: get(r, col.source) || "Career Page",
        match_score: Number.isFinite(rawScore) ? Math.max(0, Math.min(10, rawScore)) : 8.5,
        skills: splitSkills(get(r, col.skills)),
        responsibilities: get(r, col.responsibilities),
        fit_notes: includeFitNotes ? get(r, col.fitNotes) : "",
        job_url: jobUrl,
        extra_notes: get(r, col.notes),
        is_active: isActive,
        sync_source: "sheet",
        last_seen_at: nowIso,
      });
    }

    const admin = createClient(supabaseUrl, serviceRoleKey);
    const batchSize = 50;
    for (let i = 0; i < payload.length; i += batchSize) {
      const { error } = await admin
        .from("jobs")
        .upsert(payload.slice(i, i + batchSize), { onConflict: "job_url" });
      if (error) throw error;
    }

    return new Response(
      JSON.stringify({ ok: true, synced: payload.length, synced_at: nowIso }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: String(err) }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
