"""
The organisation behind the data: who works in which team, who manages whom, and when things happen.

    python3 src/build_org.py

`data/employees.csv` is frozen: seven repositories read it byte for byte and every figure they publish depends
on it. This script never changes it. It builds, around it, the register the other projects share:

    data/org/company.json      name, legal entities, sites, fiscal year, collective agreements
    data/org/teams.csv         one row per team: unit, manager, the manager's manager, size at the snapshot
    data/org/assignments.csv   one row per employee record: team and line manager (leavers: at their exit)
    data/org/calendar.csv      the HR year, dated, with the repository that tells each part of it
    data/org/manifest.json     sha256 of every shared file, so a copy elsewhere can prove it is the same

The org chart is drawn deterministically from the employee file with its own seed (2026), separate from the
generator's seed 42: the planted effects in the employee file are untouched by it.

How the chart is drawn
- A unit is one department in one country (24 units). Its head is the most senior person in it at the snapshot
  (highest level, then longest tenure). Each country head is the most senior unit head in that country; the
  group's chief executive is the Italian country head (head office in Milan).
- Team leads are the unit's L4 and L5 people at the snapshot, most tenured first, one per 14 non-managers
  (rounded up). Everyone else active is dealt to the unit's teams in turn after a seeded shuffle, so teams are
  mixed in level and tenure.
- A leaver is placed in a team of their unit whose lead had already joined when they left.
"""

from __future__ import annotations

import csv
import hashlib
import json
import math
import random
import sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from hrlib import ROOT, SNAPSHOT  # noqa: E402

DATA = ROOT / "data"
ORG = DATA / "org"
SEED = 2026
SPAN = 14                      # non-managers per team lead, the ceiling a team is split at
SOURCE_COMMIT = "201495b"      # the commit that fixed data/employees.csv; every copy cites it

COMPANY = {
    "name": "Velatura",
    "legal_name": "Velatura Group S.p.A.",
    "sector": "Customer operations and shared services, outsourced for European consumer brands",
    "head_office": "Milan",
    "business_lines": [
        "Customer service and back-office operations for consumer brands, from all four sites",
        "Payroll services for Italian clients, run from Milan by Velatura Italia (controlli-cedolini checks them)",
    ],
    "fiscal_year": "1 July to 30 June; FY2027 runs from 1 July 2026 to 30 June 2027",
    "snapshot": SNAPSHOT.isoformat(),
    "hr_system": "Orditura, the group's HR portal",
    "synthetic": True,
    "note": "A fictional company. No real employer, employee or client is described.",
    "entities": [
        {"country": "IT", "name": "Velatura Italia S.r.l.", "site": "Milan",
         "collective_agreement": "CCNL Terziario, Distribuzione e Servizi (Confcommercio)",
         "pay_transparency_law": "D.Lgs. 96/2026"},
        {"country": "PL", "name": "Velatura Polska sp. z o.o.", "site": "Krakow",
         "collective_agreement": "none; Labour Code (Kodeks pracy) and internal pay rules",
         "pay_transparency_law": "partly transposed"},
        {"country": "DE", "name": "Velatura Deutschland GmbH", "site": "Munich",
         "collective_agreement": "none; individual contracts",
         "pay_transparency_law": "not yet transposed"},
        {"country": "ES", "name": "Velatura España S.L.", "site": "Barcelona",
         "collective_agreement": "Convenio colectivo de contact center",
         "pay_transparency_law": "RDL 39/2026"},
    ],
}

# The HR year as the projects tell it. Each row names the repository and the file the date comes from.
CALENDAR = [
    ("2025-07-01", "", "FY2026 starts; the twelve-month reporting window opens",
     "hr-people-analytics", "src/hrlib.py WINDOW_START"),
    ("2025-07-01", "2026-06-30", "The recruiting year read from the applicant tracking system",
     "recruiting-funnel-analytics", "src/config.py FY_START, FY_END"),
    ("2026-05-04", "2026-05-22", "Voice 2026, the engagement survey, in the field",
     "engagement-survey-analytics", "src/generate_survey.py START, END"),
    ("2026-06-30", "", "Headcount snapshot: 3,443 people active; every project's 'today'",
     "hr-people-analytics", "src/hrlib.py SNAPSHOT"),
    ("2026-07-01", "2027-06-30", "FY2027: the people-cost budget and the first year of the hiring plan",
     "workforce-cost-model", "src/config.py"),
    ("2026-08-01", "2026-09-30", "Italian payroll for August and September checked line by line",
     "controlli-cedolini", "data/cedolini.csv"),
    ("2026-09-16", "", "Pay transparency dry run: the Article 9 report rehearsed on the year to June",
     "pay-transparency-readiness-kit", "src/config.py ASSESSMENT_DATE"),
    ("2026-10-24", "", "AI Act readiness review of the HR systems, the attrition model included",
     "ai-act-hr-readiness-kit", "src/config.py ASSESSMENT_DATE"),
    ("2027-01-01", "", "January pay review: merit matrix and the first step of closing unexplained gaps",
     "workforce-cost-model", "src/pay_review.py"),
    ("2027-01-01", "2028-01-31", "Pay ranges brought in over two January reviews",
     "equal-value-pay-ranges", "src/config.py REVIEWS"),
    ("2029-06-30", "", "End of the three-year workforce plan",
     "strategic-workforce-plan", "src/config.py YEARS"),
]

TEAM_FIELDS = ["team_id", "team_name", "country", "site", "department", "lead_id", "lead_level",
               "head_id", "size_at_snapshot"]
ASSIGN_FIELDS = ["employee_id", "team_id", "line_manager_id", "role"]

LEVEL_RANK = {f"L{i}": i for i in range(1, 7)}

def load_employees() -> list[dict]:
    with (DATA / "employees.csv").open(newline="", encoding="utf-8") as fh:
        return list(csv.DictReader(fh))

def seniority(row: dict) -> tuple:
    """Highest level first, then longest tenure, then the id, so ties never depend on file order."""
    return (-LEVEL_RANK[row["job_level"]], -int(row["tenure_months"]), row["employee_id"])

def build(employees: list[dict]) -> tuple[list[dict], list[dict]]:
    rng = random.Random(SEED)
    units: dict[tuple[str, str], list[dict]] = defaultdict(list)
    for row in employees:
        units[(row["country"], row["department"])].append(row)

    teams: list[dict] = []
    assign: dict[str, dict] = {}
    heads: dict[tuple[str, str], dict] = {}
    for key in sorted(units):
        active = sorted((r for r in units[key] if not r["exit_date"]), key=seniority)
        heads[key] = active[0]

    country_head = {}
    for country in sorted({c for c, _ in heads}):
        country_head[country] = min((h for (c, _), h in heads.items() if c == country), key=seniority)
    ceo = country_head["IT"]

    for key in sorted(units):
        country, dept = key
        site = units[key][0]["site"]
        active = sorted((r for r in units[key] if not r["exit_date"]), key=seniority)
        head = heads[key]
        boss_of_head = country_head[country] if head is not country_head[country] else ceo
        pool = [r for r in active if r is not head and r["job_level"] in ("L4", "L5")]
        others = [r for r in active if r is not head and r["job_level"] not in ("L4", "L5")]
        n_teams = max(1, math.ceil(len(others) / SPAN))
        pool.sort(key=lambda r: (-int(r["tenure_months"]), r["employee_id"]))
        leads = pool[:n_teams]
        rest = pool[n_teams:] + others
        rest.sort(key=lambda r: r["employee_id"])
        rng.shuffle(rest)

        code = f"{country}-{dept.replace(' ', '')[:4].upper()}"
        unit_teams = []
        for i, lead in enumerate(leads, start=1):
            team = {"team_id": f"{code}-{i:02d}", "team_name": f"{dept} {site} {i}", "country": country,
                    "site": site, "department": dept, "lead_id": lead["employee_id"],
                    "lead_level": lead["job_level"], "head_id": head["employee_id"],
                    "_lead_hire": lead["hire_date"], "size_at_snapshot": 1}
            unit_teams.append(team)
            assign[lead["employee_id"]] = {"employee_id": lead["employee_id"], "team_id": team["team_id"],
                                           "line_manager_id": head["employee_id"], "role": "team lead"}
        for j, row in enumerate(rest):
            team = unit_teams[j % len(unit_teams)]
            team["size_at_snapshot"] += 1
            assign[row["employee_id"]] = {"employee_id": row["employee_id"], "team_id": team["team_id"],
                                          "line_manager_id": team["lead_id"], "role": "member"}
        role = "chief executive" if head is ceo else ("country head" if head is country_head[country]
                                                      else "unit head")
        assign[head["employee_id"]] = {"employee_id": head["employee_id"], "team_id": f"{code}-00",
                                       "line_manager_id": "" if head is ceo else boss_of_head["employee_id"],
                                       "role": role}

        leavers = sorted((r for r in units[key] if r["exit_date"]), key=lambda r: r["employee_id"])
        for row in leavers:
            fits = [t for t in unit_teams if t["_lead_hire"] <= row["exit_date"]] or unit_teams
            team = fits[rng.randrange(len(fits))]
            assign[row["employee_id"]] = {"employee_id": row["employee_id"], "team_id": team["team_id"],
                                          "line_manager_id": team["lead_id"], "role": "member (left)"}
        teams.extend(unit_teams)

    for t in teams:
        t.pop("_lead_hire")
    rows = [assign[r["employee_id"]] for r in employees]
    return teams, rows

def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()

def write_csv(path: Path, fields: list[str], rows: list[dict]) -> None:
    with path.open("w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=fields, lineterminator="\n")
        w.writeheader()
        w.writerows(rows)

def main() -> None:
    ORG.mkdir(exist_ok=True)
    employees = load_employees()
    teams, assignments = build(employees)
    (ORG / "company.json").write_text(json.dumps(COMPANY, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    write_csv(ORG / "teams.csv", TEAM_FIELDS, teams)
    write_csv(ORG / "assignments.csv", ASSIGN_FIELDS, assignments)
    write_csv(ORG / "calendar.csv", ["start", "end", "event", "repository", "source"],
              [dict(zip(["start", "end", "event", "repository", "source"], c, strict=True)) for c in CALENDAR])
    shared = ["employees.csv", "org/company.json", "org/teams.csv", "org/assignments.csv", "org/calendar.csv"]
    manifest = {
        "employees_source_commit": SOURCE_COMMIT,
        "snapshot": SNAPSHOT.isoformat(),
        "files": {f"data/{name}": sha256(DATA / name) for name in shared},
    }
    (ORG / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    active = sum(1 for r in employees if not r["exit_date"])
    print(f"org: {len(teams)} teams, {active} active, {len(assignments)} records placed")

if __name__ == "__main__":
    main()
