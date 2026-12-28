"""The forecast and its scenarios: they add up, move the right way, and agree with the generator's own next year."""
import sys
import unittest
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))

import analysis_outlook  # noqa: E402
import tool_reference as T  # noqa: E402

END = date(2026, 6, 30)
PAY = {"levers": {"below_band": {"share": 1.0, "target": 0.95}}}


class Outlook(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rows = T.canonical_from_repo()
        cls.plain = T.outlook(cls.rows, END)
        cls.checked = analysis_outlook.evaluate()

    def test_model_returns_the_resignations_that_happened(self):
        start, ends = T.window(END)
        m = T.fit(self.rows, start, ends[-1], ends[-1])
        frame = [r for r in self.rows if r["hire"] < start and (r["exit"] is None or r["exit"] >= start)]
        p = [T.sigmoid(sum(m["beta"][j] for j in T.columns_of(m["index"], r, T.signs(r, start, r["exit"] or END), start))) for r in frame]
        self.assertAlmostEqual(sum(p), m["events"], places=6)

    def test_places_add_up_to_the_company(self):
        for dim in ("department", "country"):
            self.assertAlmostEqual(sum(g["expected"] for g in self.plain[dim]), self.plain["expected"], places=8)

    def test_scenarios_move_the_right_way(self):
        self.assertEqual(self.plain["avoided"], 0)
        self.assertGreater(T.outlook(self.rows, END, {"market": 1.25})["expected"], self.plain["expected"])
        half, full = (T.outlook(self.rows, END, PAY, {"cause": c}) for c in (0.5, 1.0))
        self.assertAlmostEqual(T.outlook(self.rows, END, PAY, {"cause": 0.0})["avoided"], 0)
        self.assertGreater(full["avoided"], half["avoided"])
        self.assertEqual(half["cost"], full["cost"])
        poland = T.outlook(self.rows, END, {**PAY, "country": "PL"})
        self.assertAlmostEqual(sum(g["avoided"] for g in poland["country"] if g["name"] != "PL"), 0)

    def test_break_even_is_where_saving_equals_cost(self):
        cheap = {"levers": {"below_band": {"share": 1.0, "target": 0.92}}}
        costs = {"oncost": 0.0, "replacement": 0.4}
        share = T.outlook(self.rows, END, cheap, costs)["break_even"]
        self.assertAlmostEqual(T.outlook(self.rows, END, cheap, {**costs, "cause": share})["net"], 0, delta=1)
        rate = T.outlook(self.rows, END, PAY)["break_even_replacement"]
        self.assertAlmostEqual(T.outlook(self.rows, END, PAY, {"replacement": rate})["net"], 0, delta=1)

    def test_a_cost_nobody_can_recover_has_no_break_even(self):
        self.assertIsNone(T.outlook(self.rows, END, PAY)["break_even"])

    def test_the_generator_agrees(self):
        f = self.checked["forecast"]
        self.assertTrue(f["lo"] <= self.checked["truth"] <= f["hi"])
        self.assertGreater(self.checked["inside"], 0.75)
        inside = sum(g["lo"] <= t <= g["hi"] for _, g, t in self.checked["places"])
        self.assertGreaterEqual(inside, 0.8 * len(self.checked["places"]))


class CrossAndPay(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rows = T.canonical_from_repo()

    def test_expected_resignations_keep_the_totals(self):
        c = T.cross(self.rows, END, "department", "country")
        self.assertFalse(any(x.get("hidden") for x in c["cells"]))
        for side, key in (("rows", "a"), ("columns", "b")):
            for line in c[side]:
                self.assertAlmostEqual(sum(x["expected"] for x in c["cells"] if x[key] == line["name"]), line["voluntary"], places=6)

    def test_a_planted_combination_is_found_and_only_that_one(self):
        rows = [dict(r) for r in self.rows]
        spot = [r for r in rows if r["department"] == "Finance" and r["country"] == "IT" and r["exit"] is None and r["hire"] < date(2025, 7, 1)]
        for r in spot[:45]:
            r["exit"], r["voluntary"] = date(2026, 6, 15), True
        clear = [(x["a"], x["b"]) for x in T.cross(rows, END, "department", "country")["cells"] if x["p_all"] < 0.05]
        self.assertEqual(clear, [("Finance", "IT")])

    def test_a_hidden_cell_cannot_be_worked_out_from_the_totals(self):
        base = {"hire": date(2020, 1, 1), "exit": None, "voluntary": False}
        size = {("A", "IT"): 3, ("A", "PL"): 9, ("A", "DE"): 20, ("B", "IT"): 12, ("B", "PL"): 14, ("B", "DE"): 30}
        rows = [{**base, "id": f"{d}{c}{i}", "department": d, "country": c} for (d, c), n in size.items() for i in range(n)]
        cells = T.cross(rows, END, "department", "country")["cells"]
        hidden = {(x["a"], x["b"]) for x in cells if x.get("hidden")}
        self.assertEqual(hidden, {("A", "IT"), ("A", "PL"), ("B", "IT"), ("B", "PL")})

    def test_total_gap_is_base_plus_variable(self):
        p = T.pay_gap(T.paid(self.rows, END))
        self.assertAlmostEqual(p["variable"]["points_base"] + p["variable"]["points_variable"], p["mean_gap"])
        for g in T.pay_groups(self.rows, END, ("department", "level")):
            if g["gap"] is not None:
                self.assertGreaterEqual(min(g["women"], g["men"]), T.SMALL_GROUP)

    def test_the_variable_pay_is_the_kits(self):
        self.assertEqual(len(T.variable_pay()), sum(1 for r in self.rows if r["exit"] is None))


if __name__ == "__main__":
    unittest.main()
