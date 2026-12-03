"""
Module 1b - Which pay correction pays back?

Section 1 sizes a blanket uplift for everyone paid below band and finds it recovers about half its cost in avoided
replacement. The question a reward lead asks next is *where* it pays back, and how far that answer depends on the
assumptions. This module answers both, from the same driver model:

- **By segment and target.** For each group of below-band employees - all of them, those in the highest-turnover
  department, those on fixed-term contracts, those rated 4 or 5 - the annual cost of bringing them to 0.92 or 0.95
  of band mid-point,
  the resignations the model expects that to avoid in a year, the replacement cost avoided, and the **break-even
  replacement cost**: the share of salary a replacement would have to cost for the uplift to pay for itself. A
  segment pays back when its break-even rate sits inside the 20-40% range the cost assumption is drawn from.
- **Sensitivity.** The two numbers the answer rests on are the replacement cost rate (20%, 30%, 40%) and the size of
  the pay effect (the odds ratio at its 95% interval bounds as well as its estimate). The grid shows whether the
  verdict for each segment survives both moving against it.

Every figure is the model's prediction with the pay term switched off, everything else held as it is; the model is
observational, so this sizes the prize and does not guarantee it. An uplift is paid every year and the avoided
exits recur every year, so the ratio is an annual one.
"""

from __future__ import annotations

import math

import analysis_attrition as A
from hrlib import (
    REPLACEMENT_COST_RATE,
    eur,
    group_by,
    load_cases,
    load_employees,
    md_table,
    turnover_rate,
)
from statsx import mean

PAY_KEY = "Paid below band (compa-ratio < 0.92)"
TARGETS = (0.92, 0.95)              # to the edge of the flag, and to 0.95 of band mid-point as in section 1
RATES = (0.20, 0.30, 0.40)          # the commonly cited range for non-executive replacement cost, and its mid-point
Z95 = 1.959963984540054


def _setup():
    employees = load_employees()
    cases = load_cases()
    rates = {d: turnover_rate(rows) for d, rows in group_by(employees, "department").items()}
    worst = max(rates, key=rates.get)
    frame = A.build_model_frame(employees, cases)
    drivers = A.build_drivers(worst)
    model = A.fit_driver_model(frame, drivers)
    return employees, frame, drivers, model, worst


def segments(worst: str) -> list[tuple[str, callable]]:
    return [
        ("Everyone below band", lambda e: True),
        (f"In {worst}", lambda e: e["department"] == worst),
        ("On a fixed-term contract", lambda e: e["contract_type"] == "Fixed-term"),
        (f"In {worst} or fixed-term", lambda e: e["department"] == worst or e["contract_type"] == "Fixed-term"),
        ("Rated 4 or 5", lambda e: e["performance_rating"] >= 4),
    ]


def evaluate(target: float = 0.95, pay_shift: float = 0.0, rate: float = REPLACEMENT_COST_RATE) -> list[dict]:
    """One row per segment. pay_shift moves the pay coefficient (log odds), for the sensitivity grid."""
    employees, frame, drivers, model, worst = _setup()
    beta = {n: model.get(n) for n in ["intercept", *drivers]}
    beta[PAY_KEY] += pay_shift

    def predicted(e: dict, below: float) -> float:
        eta = beta["intercept"] + sum(beta[n] * (below if n == PAY_KEY else float(t(e))) for n, t in drivers.items())
        return 1 / (1 + math.exp(-eta))

    def yearly(r: float) -> float:
        return 1 - (1 - r) ** (12 / 9)              # nine-month window to a year, constant monthly hazard

    rows = []
    for name, keep in segments(worst):
        active = [e for e in employees if e["active"] and e["compa_ratio"] < 0.92 and keep(e)]
        at_risk = [e for e in frame if drivers[PAY_KEY](e) and keep(e)]
        if not active or not at_risk:
            continue
        uplift = sum(e["salary_band_mid_eur"] * target - e["base_salary_eur"] for e in active)
        with_gap = yearly(mean([predicted(e, 1.0) for e in at_risk]))
        without = yearly(mean([predicted(e, 0.0) for e in at_risk]))
        avoided = len(active) * (with_gap - without)
        salary = mean([e["base_salary_eur"] for e in active])
        rows.append({"segment": name, "target": target, "people": len(active), "uplift": uplift, "uplift_per_head": uplift / len(active),
                     "risk_with": with_gap, "risk_without": without, "avoided": avoided,
                     "avoided_cost": avoided * salary * rate, "payback": avoided * salary * rate / uplift,
                     "break_even_rate": uplift / (avoided * salary)})
    return rows


def sensitivity() -> dict:
    """Payback by segment for each replacement cost rate and the pay effect at its estimate and 95% bounds."""
    _, _, _, model, _ = _setup()
    se = model.se[model.names.index(PAY_KEY)]
    out = {}
    for label, shift in (("low", -Z95 * se), ("estimate", 0.0), ("high", Z95 * se)):
        for r in RATES:
            for t in TARGETS:
                for row in evaluate(t, shift, r):
                    out[(row["segment"], t, label, r)] = row["payback"]
    odds = {label: math.exp(model.get(PAY_KEY) + s) for label, s in
            (("low", -Z95 * se), ("estimate", 0.0), ("high", Z95 * se))}
    return {"grid": out, "odds": odds}


def run() -> str:
    rows = [r for t in TARGETS for r in evaluate(t)]
    sens = sensitivity()
    odds, grid = sens["odds"], sens["grid"]
    at = {t: [r for r in rows if r["target"] == t] for t in TARGETS}
    best = {t: max(at[t], key=lambda r: r["payback"]) for t in TARGETS}
    every = {t: at[t][0] for t in TARGETS}
    cells = [(lab, r) for lab in ("low", "estimate", "high") for r in RATES]

    def verdict(seg: str, t: float) -> str:
        vals = [grid[(seg, t, lab, r)] for lab, r in cells]
        if min(vals) >= 1:
            return "pays back under every assumption"
        if max(vals) < 1:
            return "pays back under none"
        return f"pays back in {sum(v >= 1 for v in vals)} of 9"

    def label(r: dict) -> str:
        return f"{r['segment']}, to {r['target']:.2f}"

    md = [
        "### Which pay correction pays back?",
        "",
        "The blanket uplift above recovers about half its cost. Split by who receives it and how far they are "
        "raised - to 0.92 of band mid-point, the edge of the warning sign, or to 0.95 as above - with the break-even "
        "replacement cost: the share of salary a replacement would have to cost for the uplift to pay for itself.",
        "",
        md_table(
            ["Below band, and, raised to", "People", "Uplift a year", "Per head", "Yearly risk with gap", "without",
             "Exits avoided", "Avoided cost", "Pays back", "Break-even cost"],
            [[label(r), f"{r['people']:,}", eur(r["uplift"]), eur(r["uplift_per_head"]), f"{r['risk_with']:.1%}",
              f"{r['risk_without']:.1%}", f"{r['avoided']:.0f}", eur(r["avoided_cost"]), f"{r['payback']:.0%}",
              f"{r['break_even_rate']:.0%} of salary"] for r in rows],
            "lrrrrrrrrr"),
        "",
        f"**Raising to 0.95 does not pay back anywhere on retention alone.** The best segment, "
        f"{best[0.95]['segment'].lower()}, recovers {best[0.95]['payback']:.0%} and would need a replacement to cost "
        f"{best[0.95]['break_even_rate']:.0%} of salary; everyone together needs {every[0.95]['break_even_rate']:.0%}. "
        f"Both sit above the 20-40% range the assumption comes from. **Raising to 0.92 costs a third less per head and "
        f"breaks even at {min(r['break_even_rate'] for r in at[0.92]):.0%} to {max(r['break_even_rate'] for r in at[0.92]):.0%}"
        f" of salary**, inside the range, {best[0.92]['segment'].lower()} the strongest "
        f"({best[0.92]['payback']:.0%} back at {REPLACEMENT_COST_RATE:.0%}).",
        "",
        "One caution belongs with that number. The model sees pay as a line at 0.92: below it, the risk; above it, "
        "none. Real pay works on a slope, and someone raised to exactly 0.92 is unlikely to feel as settled as "
        "someone at 1.00. The 0.92 rows are the most the model can promise for the least money, not a target "
        "to set.",
        "",
        f"**How much it depends on the assumptions.** Year-one payback with the replacement cost at 20%, 30% and 40% "
        f"of salary and the pay effect at the low end of its 95% interval (odds ratio {odds['low']:.2f}), its "
        f"estimate ({odds['estimate']:.2f}) and the high end ({odds['high']:.2f}):",
        "",
        md_table(
            ["Below band, and, raised to", *[f"OR {odds[lab]:.2f}, {r:.0%}" for lab, r in cells], "Verdict"],
            [[label(r), *[f"{grid[(r['segment'], r['target'], lab, x)]:.0%}" for lab, x in cells],
              verdict(r["segment"], r["target"])] for r in rows],
            "l" + "r" * 9 + "l"),
        "",
        "Read across a row: a verdict that holds from the weak-effect, cheap-replacement cell to the strong-effect, "
        "dear-replacement cell is one the assumptions cannot overturn. None here does: every correction is a pilot, "
        "not a certainty, and should be run as one - the uplifted group's resignations measured against a "
        "comparison group the way section 4 measures the retention programme.",
        "",
        "Retention is not the only reason to correct pay below band: pay transparency asks the employer to justify "
        "it (section 2). The table says how much of that bill retention pays, and where it pays the most.",
    ]
    return "\n".join(md)


if __name__ == "__main__":
    print(run())
