"""The pay-correction scenarios agree with section 1 and move the way the arithmetic says they must."""
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))

import analysis_scenarios as S  # noqa: E402
from hrlib import REPLACEMENT_COST_RATE  # noqa: E402

FINDINGS = (ROOT / "reports" / "findings.md").read_text(encoding="utf-8")


class Scenarios(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rows = S.evaluate(0.95)
        cls.cheap = S.evaluate(0.92)

    def test_everyone_row_is_section_one(self):
        every = self.rows[0]
        uplift = re.search(r"to 0.95 of band costs \*\*EUR ([\d,]+)\*\*", FINDINGS).group(1)
        avoided = re.search(r"roughly \*\*(\d+) fewer resignations\*\*", FINDINGS).group(1)
        self.assertEqual(f"{every['uplift']:,.0f}", uplift)
        self.assertEqual(f"{every['avoided']:.0f}", avoided)

    def test_break_even_is_where_payback_reaches_one(self):
        for r in self.rows + self.cheap:
            self.assertAlmostEqual(r["payback"] * r["break_even_rate"], REPLACEMENT_COST_RATE, places=12)

    def test_lower_target_costs_less_and_avoids_the_same(self):
        for a, b in zip(self.cheap, self.rows, strict=True):
            self.assertLess(a["uplift"], b["uplift"])
            self.assertAlmostEqual(a["avoided"], b["avoided"], places=9)   # the model sees pay as a line at 0.92

    def test_stronger_effect_pays_back_more(self):
        weak = S.evaluate(0.95, pay_shift=-0.2)[0]["payback"]
        strong = S.evaluate(0.95, pay_shift=0.2)[0]["payback"]
        self.assertLess(weak, self.rows[0]["payback"])
        self.assertLess(self.rows[0]["payback"], strong)

    def test_segments_are_subsets(self):
        every = self.rows[0]["people"]
        for r in self.rows[1:]:
            self.assertLess(r["people"], every)


if __name__ == "__main__":
    unittest.main()
