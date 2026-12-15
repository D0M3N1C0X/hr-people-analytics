"""The promotion analysis: the grouped logit is the ordinary logit, the simulated rounds are the committed panel,
the planted effects come back, and the projection keeps headcount by level. Run with:
python3 -m unittest discover -s tests"""
import csv
import random
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))

import analysis_promotion as ap  # noqa: E402
import statsx  # noqa: E402


class GroupedLogit(unittest.TestCase):
    def test_equals_the_row_level_logit(self):
        rng = random.Random(7)
        X, y = [], []
        for _ in range(600):
            a, b = float(rng.random() < 0.4), float(rng.randint(-2, 2))
            X.append([1.0, a, b])
            y.append(int(rng.random() < ap.expit(-1 + 0.5 * a + 0.3 * b)))
        g = ap.grouped_logit(X, y, ["const", "a", "b"])
        r = statsx.logistic_regression(X, y, ["const", "a", "b"])
        for i in range(3):
            self.assertAlmostEqual(g.coef[i], r.coef[i], places=8)
            self.assertAlmostEqual(g.se[i], r.se[i], places=8)


class Panel(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rows = ap.simulate()

    def test_simulation_is_the_committed_panel(self):
        with ap.PANEL.open(encoding="utf-8") as f:
            saved = list(csv.DictReader(f))
        self.assertEqual(len(saved), len(self.rows))
        self.assertEqual([{k: str(v) for k, v in r.items()} for r in self.rows[:50]], saved[:50])

    def test_planted_rating_effect_comes_back(self):
        m = ap.fit(self.rows)["rung"]
        o, lo, hi = ap.odds(m, "rating - 3")
        self.assertLess(lo, ap.PLANTED["rating"])
        self.assertGreater(hi, ap.PLANTED["rating"])

    def test_nobody_at_the_top_is_at_risk_of_promotion(self):
        self.assertFalse(any(r["level"] == "L6" for r in self.rows))


class Projection(unittest.TestCase):
    def test_headcount_by_level_is_held(self):
        wf = ap.workforce()
        rates = {(lv, g): (0.2 if lv != "L6" else 0.0) for lv in ap.LEVELS for g in "FM"}
        path = ap.project(rates, 10)
        for lv in ap.LEVELS:
            start = wf["stock"][(lv, "F")] + wf["stock"][(lv, "M")]
            end = path[-1][(lv, "F")] + path[-1][(lv, "M")]
            self.assertAlmostEqual(start, end, places=6)
        self.assertTrue(all(v >= 0 for st in path for v in st.values()))

    def test_years_to_target(self):
        path = [{("L4", "F"): f, ("L4", "M"): 10 - f} for f in (3, 4, 5, 6)]
        self.assertEqual(ap.years_to(path, 0.5, ["L4"]), 2)
        self.assertIsNone(ap.years_to(path, 0.9, ["L4"]))


if __name__ == "__main__":
    unittest.main()
