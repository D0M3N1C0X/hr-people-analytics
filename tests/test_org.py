"""The organisation register: built around the frozen employee file, never changing it."""

import hashlib
import json
import sys
import unittest
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

import build_org  # noqa: E402

FROZEN = "372723241e92aa3d233c9298f8a0d2e713e72ff8f0c989e24a7bf743fc7da79c"


class OrgRegister(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.employees = build_org.load_employees()
        cls.teams, cls.rows = build_org.build(cls.employees)
        cls.by_id = {r["employee_id"]: r for r in cls.employees}

    def test_employee_file_is_the_frozen_one(self):
        digest = hashlib.sha256((ROOT / "data" / "employees.csv").read_bytes()).hexdigest()
        self.assertEqual(digest, FROZEN)

    def test_every_record_placed_once(self):
        self.assertEqual([r["employee_id"] for r in self.rows], [e["employee_id"] for e in self.employees])

    def test_one_chief_executive_and_a_head_per_unit(self):
        roles = Counter(r["role"] for r in self.rows)
        self.assertEqual(roles["chief executive"], 1)
        self.assertEqual(roles["chief executive"] + roles["country head"] + roles["unit head"], 24)

    def test_team_sizes_add_up_to_the_active_headcount(self):
        active = sum(1 for e in self.employees if not e["exit_date"])
        heads = sum(1 for r in self.rows if r["role"].endswith("head") or r["role"] == "chief executive")
        self.assertEqual(sum(t["size_at_snapshot"] for t in self.teams) + heads, active)
        self.assertLessEqual(max(t["size_at_snapshot"] for t in self.teams), build_org.SPAN + 6)

    def test_managers_are_active_and_in_the_same_unit(self):
        for r in self.rows:
            boss = r["line_manager_id"]
            if not boss:
                continue
            m, e = self.by_id[boss], self.by_id[r["employee_id"]]
            self.assertEqual(m["exit_date"], "")
            if r["role"] in ("member", "member (left)", "team lead"):
                self.assertEqual((m["country"], m["department"]), (e["country"], e["department"]))

    def test_leavers_had_their_lead_in_post(self):
        lead_hire = {t["lead_id"]: self.by_id[t["lead_id"]]["hire_date"] for t in self.teams}
        late = [r for r in self.rows if r["role"] == "member (left)"
                and lead_hire[r["line_manager_id"]] > self.by_id[r["employee_id"]]["exit_date"]]
        # only units where no lead had joined yet fall back; there should be almost none
        self.assertLess(len(late), 10)

    def test_committed_register_matches_the_code(self):
        committed = json.loads((ROOT / "data" / "org" / "manifest.json").read_text())
        for path, digest in committed["files"].items():
            self.assertEqual(hashlib.sha256((ROOT / path).read_bytes()).hexdigest(), digest, path)


if __name__ == "__main__":
    unittest.main()
