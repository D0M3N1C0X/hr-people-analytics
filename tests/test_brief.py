"""The one-page brief is current, one page, and carries the report's figures. Run after python3 src/run_all.py."""
import hashlib
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DELIV = ROOT / "deliverables"
FINDINGS = (ROOT / "reports" / "findings.md").read_text(encoding="utf-8")


class Brief(unittest.TestCase):
    def test_pdf_was_rendered_from_the_current_brief(self):
        recorded = (DELIV / "brief.pdf.sha256").read_text().split()[0]
        self.assertEqual(recorded, hashlib.sha256((DELIV / "brief.html").read_bytes()).hexdigest(),
                         "deliverables/brief.html changed: run python tools/render_brief.py")

    def test_pdf_is_one_page(self):
        pdf = (DELIV / "brief.pdf").read_bytes()
        self.assertEqual(len(re.findall(rb"/Type\s*/Page(?!s)", pdf)), 1)

    def test_headline_figures_match_the_report(self):
        page = (DELIV / "brief.html").read_text(encoding="utf-8")
        for figure in re.findall(r"<b>([\d.]+%)</b>", page)[:3]:
            self.assertIn(figure, FINDINGS)
        uplift = re.search(r"to 0.95 of band costs \*\*EUR ([\d,]+)\*\*", FINDINGS).group(1)
        self.assertIn(f"€{uplift}", page)


if __name__ == "__main__":
    unittest.main()
