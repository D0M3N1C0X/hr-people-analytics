"""Builds the published site in site/: the report, the brief and the browser tool with its sample file.

    python3 tools/build_site.py [folder]

The Pages workflow publishes from it, and the browser tests run against it, so what is tested is what goes online.
"""
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def build(site: Path) -> None:
    if site.exists():
        shutil.rmtree(site)
    site.mkdir(parents=True)
    page = (ROOT / "reports" / "findings.html").read_text(encoding="utf-8")
    if page.count("<head>") != 1:
        raise SystemExit("reports/findings.html: expected one <head> tag")
    preview = (ROOT / "site-assets" / "og-meta.html").read_text(encoding="utf-8")
    (site / "index.html").write_text(page.replace("<head>", "<head>\n" + preview, 1), encoding="utf-8")
    shutil.copytree(ROOT / "reports", site / "reports")
    for name in ("brief.pdf", "brief.html"):
        shutil.copy(ROOT / "deliverables" / name, site / name)
    shutil.copy(ROOT / "site-assets" / "og.png", site / "og.png")
    shutil.copytree(ROOT / "web", site / "tool")
    shutil.copy(ROOT / "data" / "tool_sample.csv", site / "tool" / "sample_employees.csv")


if __name__ == "__main__":
    target = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else ROOT / "site"
    if target != ROOT / "site" and target.exists():
        raise SystemExit(f"{target} exists: choose a new folder")
    build(target)
    print(f"Site in {target}")
