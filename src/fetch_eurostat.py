"""
Refreshes the Eurostat snapshots in data/public/eurostat. Optional: the pipeline reads the snapshots and never calls
the API, so a rebuild does not depend on the API being up or unchanged. After a refresh, update PUBLIC_SHA256 in
analysis_public.py (the run refuses snapshots it does not know) and rebuild.

    python3 src/fetch_eurostat.py

Uses curl, which carries the system's certificates on macOS.
"""
from __future__ import annotations

import hashlib
import subprocess
import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from analysis_public import EUROSTAT, GEOS  # noqa: E402

API = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data"
GEO = "&".join(f"geo={g}" for g in GEOS)
QUERIES = {
    # Structure of Earnings Survey 2022: mean hourly earnings by sex and occupation, enterprises with 10+ employees
    "earn_ses22_14": f"format=JSON&lang=EN&{GEO}&age=TOTAL&sizeclas=GE10&indic_se=ERN&unit=EUR",
    # the same survey: employees by sex, occupation and enterprise size
    "earn_ses22_53": f"format=JSON&lang=EN&{GEO}",
    # the official unadjusted gender pay gap, business economy without public administration
    "earn_gr_gpgr2": f"format=JSON&lang=EN&{GEO}&nace_r2=B-S_X_O",
    # Labour Force Survey: people employed as managers (ISCO-08 group 1), by sex, from 2011
    "lfsa_egais": f"format=JSON&lang=EN&{GEO}&isco08=OC1&age=Y15-74&wstatus=EMP&sinceTimePeriod=2011",
}


def main() -> None:
    EUROSTAT.mkdir(parents=True, exist_ok=True)
    lines = ["file\turl\tretrieved"]
    for name, query in QUERIES.items():
        url = f"{API}/{name}?{query}"
        path = EUROSTAT / f"{name}.json"
        subprocess.run(["curl", "-sf", "--max-time", "120", "-o", str(path), url], check=True)
        lines.append(f"{name}\t{url}\t{date.today().isoformat()}")
        print(f"{name} saved, sha256 {hashlib.sha256(path.read_bytes()).hexdigest()}")
    (EUROSTAT / "SOURCES.tsv").write_text("\n".join(lines) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
