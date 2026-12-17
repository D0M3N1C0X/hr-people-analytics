"""
5. Against the real labour market: the report's pay-gap and management questions put to Eurostat's published
statistics for the same four countries.

1. **Where the gap comes from, on real pay.** The Structure of Earnings Survey 2022 publishes mean hourly earnings
   and headcounts of women and men by occupation (ISCO-08 major groups, enterprises with 10 or more employees). The
   same split as section 2, done as a decomposition on cells: the raw gap is the part due to women and men being in
   differently paid occupations (composition, priced at men's pay) plus the part due to different pay inside the
   same occupation. The organisation is split the same way on job levels, so the two sides are read alike.
   The raw gap rebuilt from the cells is checked against Eurostat's official figure.
2. **How fast management changes.** The Labour Force Survey's managers (ISCO-08 group 1) by sex since 2011, the
   share of women and its straight-line trend, set against the organisation's own share and section 2's projection.

Reads only the snapshots in data/public/eurostat (src/fetch_eurostat.py), checked against pinned checksums.
Standard library only, like the rest of the pipeline.
"""
from __future__ import annotations

import hashlib
import json
from statistics import linear_regression

from hrlib import DATA, load_employees, md_table

EUROSTAT = DATA / "public" / "eurostat"
COUNTRIES = ["IT", "PL", "DE", "ES"]
GEOS = [*COUNTRIES, "EU27_2020"]
NAMES = {"IT": "Italy", "PL": "Poland", "DE": "Germany", "ES": "Spain", "EU27_2020": "EU"}
SES_YEAR = "2022"
OCCUPATIONS = ["OC1", "OC2", "OC3", "OC4", "OC5", "OC6", "OC7", "OC8", "OC9"]   # armed forces (OC0) left out
SIZES_10_PLUS = ["10-49", "50-249", "250-499", "500-999", "GE1000"]
LEVELS = ["L1", "L2", "L3", "L4", "L5", "L6"]
MANAGEMENT = ["L4", "L5", "L6"]                   # as in analysis_promotion
PUBLIC_SHA256 = {
    "earn_ses22_14": "ab5def212d4157ca20f84edea46f703643f62dc23ec81ad4aee91396380cb84b",
    "earn_ses22_53": "8b3b804af5b2d4647b574cdde3b3169c376eaac8bf8a8defd2c81da9d34411af",
    "earn_gr_gpgr2": "9257a5b50e4743f06cf75c006025db5fb4df73eb135b012ac477ec19c775251a",
    "lfsa_egais": "2cbf9f0cb5e5e0c6f5e574f9404739d75300f8247d56a1f247fc7237e5086507",
}


def verify() -> None:
    for name, digest in PUBLIC_SHA256.items():
        got = hashlib.sha256((EUROSTAT / f"{name}.json").read_bytes()).hexdigest()
        if got != digest:
            raise SystemExit(f"{name}.json does not match the pinned checksum: refresh PUBLIC_SHA256")


def read(name: str, folder=None) -> dict[tuple[str, ...], float]:
    """A JSON-stat 2.0 snapshot as {(category of each dimension, in order): value}."""
    d = json.loads(((folder or EUROSTAT) / f"{name}.json").read_text(encoding="utf-8"))
    labels = []
    for dim in d["id"]:
        index = d["dimension"][dim]["category"]["index"]
        labels.append(sorted(index, key=index.get) if isinstance(index, dict) else list(index))
    out = {}
    for key, value in d["value"].items():
        k, coords = int(key), []
        for size in reversed(d["size"]):
            coords.append(k % size)
            k //= size
        coords.reverse()
        out[tuple(labels[i][c] for i, c in enumerate(coords))] = value
    return out


def decompose(pay: dict[tuple[str, str], float], heads: dict[tuple[str, str], float], cells: list[str]) -> dict:
    """Raw gap and its two parts, in % of men's mean pay, over the cells both sexes fill.

    pay and heads are keyed (sex, cell). Composition = sum over cells of (men's share - women's share) x men's pay;
    within = sum of women's share x (men's pay - women's pay). The two add up to the raw gap exactly."""
    common = [c for c in cells if all((s, c) in pay and heads.get((s, c)) for s in "MF")]
    n = {s: sum(heads[(s, c)] for c in common) for s in "MF"}
    w = {(s, c): heads[(s, c)] / n[s] for s in "MF" for c in common}
    mean = {s: sum(w[(s, c)] * pay[(s, c)] for c in common) for s in "MF"}
    comp = sum((w[("M", c)] - w[("F", c)]) * pay[("M", c)] for c in common)
    within = sum(w[("F", c)] * (pay[("M", c)] - pay[("F", c)]) for c in common)
    return {"cells": len(common), "raw": 100 * (mean["M"] - mean["F"]) / mean["M"],
            "composition": 100 * comp / mean["M"], "within": 100 * within / mean["M"]}


def economy(geo: str) -> dict:
    earn, heads, gpg = read("earn_ses22_14"), read("earn_ses22_53"), read("earn_gr_gpgr2")
    pay, n = {}, {}
    for s in "MF":
        for c in OCCUPATIONS:
            e = earn.get(("A", s, "ERN", "TOTAL", "GE10", c, "EUR", geo, SES_YEAR))
            parts = [heads.get(("A", s, c, z, "NR", geo, SES_YEAR)) for z in SIZES_10_PLUS]
            if e is not None and all(p is not None for p in parts):
                pay[(s, c)], n[(s, c)] = e, sum(parts)
    out = decompose(pay, n, OCCUPATIONS)
    out["official"] = gpg[("A", "PC", "B-S_X_O", geo, SES_YEAR)]
    out["inside"] = {c: 100 * (pay[("M", c)] - pay[("F", c)]) / pay[("M", c)]
                     for c in OCCUPATIONS if ("M", c) in pay and ("F", c) in pay}
    return out


def organisation(country: str, rows: list[dict] | None = None) -> dict:
    """The same decomposition on the organisation's active employees, job levels as cells, base salary as pay."""
    rows = [e for e in (rows or load_employees()) if e["active"] and e["country"] == country]
    pay, n = {}, {}
    for s in "MF":
        for lv in LEVELS:
            group = [e["base_salary_eur"] for e in rows if e["gender"] == s and e["job_level"] == lv]
            if group:
                pay[(s, lv)], n[(s, lv)] = sum(group) / len(group), len(group)
    return decompose(pay, n, LEVELS)


def managers(geo: str) -> dict:
    cells = read("lfsa_egais")
    share = {}
    for (_, _, sex, _, _, _, g, t), v in cells.items():
        if g == geo and sex == "F" and ("A", "THS_PER", "T", "Y15-74", "EMP", "OC1", g, t) in cells:
            share[t] = v / cells[("A", "THS_PER", "T", "Y15-74", "EMP", "OC1", g, t)]
    years = sorted(share)
    slope = linear_regression([int(y) for y in years], [share[y] for y in years]).slope
    last = share[years[-1]]
    return {"first": years[0], "last": years[-1], "start": share[years[0]], "now": last, "per_year": slope,
            "to_parity": (0.5 - last) / slope if slope > 0.001 else None}


def organisation_managers(rows: list[dict] | None = None) -> float:
    m = [e for e in (rows or load_employees()) if e["active"] and e["job_level"] in MANAGEMENT]
    return sum(e["gender"] == "F" for e in m) / len(m)


def company_benchmarks() -> dict:
    """Section 2's own figures, taken from its modules so this section never quotes a stale one."""
    import analysis_pay_gap
    import analysis_promotion as P
    active = [e for e in load_employees() if e["active"]]
    steps = analysis_pay_gap.nested_models(active)
    ev = P.evaluate()
    target = ev["women"] - 0.02                                   # as in analysis_promotion.run
    return {"structural": (steps[0][1] - steps[-1][1]) / steps[0][1] * 100, "target": target,
            "years": P.years_to(ev["scenarios"]["As now"], target, P.MANAGEMENT)}


def results() -> dict:
    verify()
    rows = load_employees()
    return {"company": company_benchmarks(), "economy": {g: economy(g) for g in GEOS}, "organisation": {c: organisation(c, rows) for c in COUNTRIES},
            "managers": {g: managers(g) for g in GEOS}, "org_managers": organisation_managers(rows)}


def run() -> str:
    r = results()
    eco, org, mg = r["economy"], r["organisation"], r["managers"]
    negative = [c for c in COUNTRIES if eco[c]["composition"] < 0]
    max_err = max(abs(eco[g]["raw"] - eco[g]["official"]) for g in GEOS)
    flat = [g for g in COUNTRIES if mg[g]["to_parity"] is None]
    paced = [g for g in COUNTRIES if mg[g]["to_parity"] is not None]
    lines = [
        "## 5. Against the real labour market",
        "",
        "The organisation is synthetic; the four economies it employs people in are not. Eurostat publishes pay by "
        "sex and occupation and the number of women managers, so the two questions of section 2 (where the gap comes "
        "from, and how fast management changes) can be put to real data. Snapshots in `data/public/eurostat`, pinned "
        "by checksum.",
        "",
        "### On real pay the gap is the other way round",
        "",
        "The same split as section 2, done on cells: the raw gap is the part that comes from women and men being in "
        "differently paid jobs (composition) plus the part that comes from different pay inside the same job "
        "(within). For the organisation the cells are its six job levels; for each economy, the nine occupation "
        f"groups of the Structure of Earnings Survey {SES_YEAR} (hourly pay, enterprises with 10 or more employees). "
        f"Rebuilt from those cells, the raw gap lands within {max_err:.1f} points of Eurostat's official figure in "
        "every case, so the cells carry the whole gap.",
        "",
        md_table(["", "Raw gap", "From composition", "From pay within the cell", "Official raw gap"],
                 [[f"Organisation, {NAMES[c]}", f"{org[c]['raw']:.1f}%", f"{org[c]['composition']:+.1f}",
                   f"{org[c]['within']:+.1f}", "-"] for c in COUNTRIES]
                 + [[f"Economy, {NAMES[g]}", f"{eco[g]['raw']:.1f}%", f"{eco[g]['composition']:+.1f}",
                     f"{eco[g]['within']:+.1f}", f"{eco[g]['official']:.1f}%"] for g in GEOS],
                 "lrrrr"),
        "",
        "*Points of men's mean pay; the two parts add up to the raw gap. Organisation: base salary of active "
        "employees at 30 June 2026, cells = job level. Economy: mean gross hourly earnings, cells = ISCO-08 major "
        "group (armed forces left out), weighted by employees.*",
        "",
        "In the organisation almost all of the gap is composition: women are fewer in the senior levels, which is "
        f"where section 2 finds {r['company']['structural']:.0f}% of it. **In "
        + ", ".join(NAMES[c] for c in negative[:-1]) + (" and " if len(negative) > 1 else "") + NAMES[negative[-1]]
        + " the composition part is negative**: women work, on average, in occupations that pay more than men's, "
        "and the whole gap, and more, is pay inside the same occupation group: "
        + ", ".join(f"{eco[c]['within']:.1f} points in {NAMES[c]} against a raw {eco[c]['raw']:.1f}" for c in negative)
        + ". The headline understates the like-for-like gap there. Germany is the exception, with "
        f"{eco['DE']['composition']:+.1f} points of composition and {eco['DE']['within']:+.1f} within.",
        "",
        "Two lessons for an employer reading its own numbers. A small raw gap is not a clean bill of health: the "
        "same split must be run before it is quoted. And an occupation group is far coarser than a job level, so "
        "\"within\" on public data still mixes jobs of different value: managers alone show a gap of "
        + ", ".join(f"{eco[c]['inside']['OC1']:.0f}% in {NAMES[c]}" for c in COUNTRIES)
        + ". The comparison the Directive asks for, same work or work of equal value, can only be made on an "
        "employer's own job architecture.",
        "",
        "### How fast management changes",
        "",
        md_table(["", f"Women among managers, {mg['EU27_2020']['first']}", mg["EU27_2020"]["last"],
                  "Points a year", "Years to half at that pace"],
                 [[NAMES[g], f"{100 * mg[g]['start']:.1f}%", f"{100 * mg[g]['now']:.1f}%",
                   f"{100 * mg[g]['per_year']:+.2f}",
                   f"{mg[g]['to_parity']:.0f}" if mg[g]["to_parity"] is not None else "no trend"] for g in GEOS],
                 "lrrrr"),
        "",
        f"*Labour Force Survey, managers (ISCO-08 group 1), 15-74, straight-line trend over "
        f"{mg['EU27_2020']['first']}-{mg['EU27_2020']['last']}; the survey changed in 2021, which the trend "
        "ignores.*",
        "",
        f"Women are {100 * r['org_managers']:.0f}% of this organisation's management (levels L4-L6), against "
        f"{100 * mg[COUNTRIES[0]]['now']:.0f}% of managers in {NAMES[COUNTRIES[0]]}, "
        + ", ".join(f"{100 * mg[c]['now']:.0f}% in {NAMES[c]}" for c in COUNTRIES[1:-1])
        + f" and {100 * mg[COUNTRIES[-1]]['now']:.0f}% in {NAMES[COUNTRIES[-1]]}. Section 2 projects "
        f"{r['company']['years']} years for it to reach {r['company']['target']:.0%} as things are. Most of the "
        "economies move slower: at their "
        f"{mg['EU27_2020']['first']}-{mg['EU27_2020']['last']} pace, "
        + ", ".join(f"{mg[g]['to_parity']:.0f} years to half in {NAMES[g]}" for g in paced)
        + (f", and {' and '.join(NAMES[g] for g in flat)} has barely moved since {mg['EU27_2020']['first']}" if flat
           else "")
        + ". The one rung that section 2 finds broken is the kind of lever that national trends average away.",
        "",
    ]
    return "\n".join(lines)


if __name__ == "__main__":
    print(run())
