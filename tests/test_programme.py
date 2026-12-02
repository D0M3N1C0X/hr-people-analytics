"""Module 4: each method's answer against the planted effect."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

import analysis_programme as P  # noqa: E402


class TestProgramme(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.main = P.evaluate("lasting")
        cls.dip = P.evaluate("dip")

    def test_the_difference_in_differences_interval_covers_the_planted_effect(self):
        lo, hi = self.main["ci"]["did"]
        self.assertLess(lo, P.TRUE_EFFECT)
        self.assertGreater(hi, P.TRUE_EFFECT)

    def test_the_placebo_interval_covers_zero_when_teams_are_chosen_for_what_they_are(self):
        lo, hi = self.main["placebo_ci"]
        self.assertLess(lo, 0)
        self.assertGreater(hi, 0)

    def test_on_average_after_only_is_wrong_in_sign_and_did_is_right(self):
        mc = P.monte_carlo(60)["lasting"]
        self.assertGreater(mc["after_only"][0], 0)
        self.assertAlmostEqual(mc["did"][0], P.TRUE_EFFECT, delta=0.05)
        self.assertLess(mc["before_after"][0], 0)
        self.assertGreater(mc["before_after"][0], P.TRUE_EFFECT)     # half-way: the market hides part of it

    def test_choosing_after_a_bad_patch_flatters_the_programme_and_the_placebo_sees_it(self):
        mc = P.monte_carlo(60)["dip"]
        self.assertLess(mc["did"][0], P.TRUE_EFFECT - 0.10)
        self.assertGreater(mc["placebo"][0], 0.3)
        self.assertAlmostEqual(mc["trimmed"][0], P.TRUE_EFFECT, delta=0.06)

    def test_the_panel_is_balanced_and_the_same_every_run(self):
        rows = P.simulate("lasting")
        self.assertEqual(len(rows), self.main["n_teams"] * P.MONTHS)
        self.assertEqual(rows, P.simulate("lasting"))


if __name__ == "__main__":
    unittest.main()
