"""Section 5: the Eurostat reader, the pinned snapshots, and the decomposition that must add up."""
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))

import analysis_public as A  # noqa: E402


class Reader(unittest.TestCase):
    def test_a_hand_made_cube(self):
        cube = {"id": ["sex", "time"], "size": [2, 2],
                "dimension": {"sex": {"category": {"index": {"M": 0, "F": 1}}},
                              "time": {"category": {"index": {"2024": 0, "2025": 1}}}},
                "value": {"1": 2.0, "2": 3.0}}
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / "toy.json").write_text(json.dumps(cube), encoding="utf-8")
            self.assertEqual(A.read("toy", Path(d)), {("M", "2025"): 2.0, ("F", "2024"): 3.0})

    def test_snapshots_match_their_checksums(self):
        A.verify()


class Decomposition(unittest.TestCase):
    def test_the_parts_add_up_and_a_pure_composition_gap_has_nothing_within(self):
        pay = {("M", "a"): 10.0, ("F", "a"): 10.0, ("M", "b"): 20.0, ("F", "b"): 20.0}
        heads = {("M", "a"): 1, ("F", "a"): 3, ("M", "b"): 3, ("F", "b"): 1}
        d = A.decompose(pay, heads, ["a", "b"])
        self.assertAlmostEqual(d["within"], 0.0)
        self.assertAlmostEqual(d["composition"] + d["within"], d["raw"])
        self.assertAlmostEqual(d["raw"], 100 * (17.5 - 12.5) / 17.5)

    def test_rebuilt_gaps_match_the_official_ones(self):
        for g in A.GEOS:
            e = A.economy(g)
            self.assertAlmostEqual(e["composition"] + e["within"], e["raw"], places=9)
            self.assertLess(abs(e["raw"] - e["official"]), 1.05, g)


class Report(unittest.TestCase):
    def test_section_five_is_in_the_report_with_current_figures(self):
        findings = (A.DATA.parent / "reports" / "findings.md").read_text(encoding="utf-8")
        it = A.economy("IT")
        self.assertIn("## 5. Against the real labour market", findings)
        self.assertIn(f"{it['within']:.1f} points in Italy against a raw {it['raw']:.1f}", findings)


if __name__ == "__main__":
    unittest.main()
