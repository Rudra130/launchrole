import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import sync_sheet_to_supabase as sync  # noqa: E402


class TestSheetSyncNormalization(unittest.TestCase):
    def test_pad_time_found(self):
        self.assertEqual(sync.pad_time_found("6:18"), "06:18")
        self.assertEqual(sync.pad_time_found("14:05"), "14:05")
        self.assertEqual(sync.pad_time_found(""), "12:00")

    def test_normalize_posted_date_serial(self):
        self.assertEqual(sync.normalize_posted_date("46378.0"), "2026-12-22")
        self.assertEqual(sync.normalize_posted_date("2026-12-23"), "2026-12-23")
        self.assertEqual(sync.normalize_posted_date("Active / Recent"), "Active / Recent")

    def test_normalize_url_strips_tracking(self):
        url = "https://example.com/jobs/123/?utm_source=naukri&utm_medium=social&id=9&ref=abc"
        self.assertEqual(sync.normalize_url(url), "https://example.com/jobs/123/?id=9")
        self.assertIsNone(sync.normalize_url("javascript:alert(1)"))

    def test_split_skills_preserves_slashes_and_parens(self):
        raw = "Java, Spring Boot, CI/CD, AWS/GCP, Cloud (AWS, GCP), SQL"
        self.assertEqual(
            sync.split_skills(raw),
            ["Java", "Spring Boot", "CI/CD", "AWS/GCP", "Cloud (AWS, GCP)", "SQL"],
        )

    def test_derive_city(self):
        self.assertEqual(sync.derive_city("Remote - India"), "Remote")
        self.assertEqual(sync.derive_city("Bengaluru (Whitefield)"), "Bengaluru")
        self.assertEqual(sync.derive_city("Bangalore"), "Bengaluru")
        self.assertEqual(sync.derive_city("Gurgaon, Haryana"), "Gurugram")

    def test_infer_experience_level_all_tiers(self):
        self.assertEqual(sync.infer_experience_level("0 YOE / 2026 Batch", "Software Engineer"), "Fresher")
        self.assertEqual(sync.infer_experience_level("0-1 Years", "Associate SDE"), "Entry Level")
        self.assertEqual(sync.infer_experience_level("2-4 yrs", "Backend Developer"), "Early Career")
        self.assertEqual(sync.infer_experience_level("5-8 yrs", "Senior Java Engineer"), "Senior")
        self.assertEqual(sync.infer_experience_level("8+ yrs", "Engineering Manager"), "Manager")

    def test_parse_matches_csv_excludes_fit_notes_by_default(self):
        csv_text = (
            '"ID","Date Found (IST)","Time Found (IST)","Posted Date","Company","Role Title",'
            '"Track","Location","Work Mode","Experience Required","Salary / Compensation","Source",'
            '"Match Score","Matching Skills","Key Responsibilities & Requirements",'
            '"Why It Fits / Interview Process / Application Tips","Job URL","Status","Date Applied","Follow-up / Notes"\n'
            '"JOB-001","2026-12-25","6:18","2026-12-22","Acme","Senior Backend Engineer",'
            '"Java / Spring Boot","Bengaluru","Hybrid","5-7 yrs","₹30L/yr","Career Page",'
            '"9.5","Java, CI/CD, Cloud (AWS, GCP)","Build APIs","Personal resume tip",'
            '"https://example.com/j1?utm_source=test","New","","Great team"\n'
            '"JOB-002","2026-12-25","7:00","2026-12-22","Acme","Senior Backend Engineer",'
            '"Java / Spring Boot","Bengaluru","Hybrid","5-7 yrs","₹30L/yr","Career Page",'
            '"9.5","Java","Build APIs","dup","https://example.com/j1","New","","dup"\n'
            '"JOB-003","2026-12-25","8:00","2026-12-22","Beta","Intern","GenAI","Remote",'
            '"Remote","0 yrs","Not Disclosed","Naukri","8.0","Python","Learn","tip",'
            '"https://example.com/j3","Skipped","","skip"\n'
        )
        rows, dupes, filtered = sync.parse_matches_csv(csv_text, include_fit_notes=False)
        self.assertEqual(len(rows), 2)
        self.assertEqual(dupes, 1)
        self.assertEqual(filtered, 0)
        # Sorted latest-first: 08:00 (JOB-003, skipped) before 06:18 (JOB-001, active)
        self.assertEqual(rows[0]["external_id"], "JOB-003")
        self.assertFalse(rows[0]["is_active"])
        self.assertEqual(rows[1]["external_id"], "JOB-001")
        self.assertEqual(rows[1]["time_found"], "06:18")
        self.assertEqual(rows[1]["experience_level"], "Senior")
        self.assertEqual(rows[1]["fit_notes"], "")
        self.assertEqual(rows[1]["skills"], ["Java", "CI/CD", "Cloud (AWS, GCP)"])
        self.assertTrue(rows[1]["is_active"])

    def test_is_fresh_job_filters_old_postings(self):
        self.assertFalse(sync.is_fresh_job("2026-10-26", "2026-12-25", max_age_days=14))
        self.assertTrue(sync.is_fresh_job("Active / Recent", "2026-12-25", max_age_days=14))
        self.assertTrue(sync.is_fresh_job("2026-12-24", "2026-12-25", max_age_days=14))


if __name__ == "__main__":
    unittest.main()
