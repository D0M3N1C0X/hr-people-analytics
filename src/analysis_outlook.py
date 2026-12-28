"""
Module 1e - What next year could look like, and what acting on it would do.

The browser tool forecasts the resignations of the next twelve months from the signs people carry today and lets HR
compare scenarios (tool_reference.outlook). Here the same forecast can be checked, because the generator that made
the data can be asked what happens next: its monthly hazard, latent traits included, is run on for another year.

- **The forecast** for the company, each country and each department, against the generator's own expectation, and
  against a thousand simulated years.
- **The actions.** For each sign, what removing it would really avoid (the generator rerun with the cause taken away)
  beside what the model promises if the whole link were cause. The ratio is the share of the link that was cause: the
  one number the tool cannot know, and asks its user to assume.
"""

from __future__ import annotations

import random
from datetime import date

import tool_reference as T
import viz
from analysis_validation import VOLUNTARY_SHARE, add_months, ceiling_scores
from hrlib import FIGURES, SNAPSHOT, md_table, months_between

YEARS, SEED = 1000, 2027
NAMES = {"below_band": "Raise everyone below 0.92 of band to it", "no_promotion": "A step up for everyone without one in 24 months",
         "fixed_term": "Permanent contracts for everyone on a fixed term", "onsite": "Hybrid work for everyone fully on site"}


def next_year(gen, e: dict) -> float:
    """Chance that a person employed at the snapshot resigns in the twelve months after it."""
    hire, stay, first = date.fromisoformat(e["hire_date"]), 1.0, add_months(SNAPSHOT, 1)
    for k in range(12):
        stay *= 1 - gen.logistic(gen.exit_logit(e, months_between(hire, add_months(first, k)), e["_msp_snapshot"] + k))
    return VOLUNTARY_SHARE * (1 - stay)


def without(e: dict, sign: str) -> dict:
    """The same person had the cause been absent, with what it does to engagement and friction in the generator."""
    e = dict(e)
    if sign == "below_band" and e["compa_ratio"] < 0.92:
        e["compa_ratio"], e["engagement_score"] = 0.92, e["engagement_score"] + 16
    elif sign == "no_promotion" and e["_msp_snapshot"] > 24:
        e["_msp_snapshot"], e["engagement_score"] = 0, e["engagement_score"] + 11
    elif sign == "fixed_term" and e["contract_type"] == "Fixed-term":
        e["contract_type"], e["_hr_friction"], e["engagement_score"] = "Permanent", e["_hr_friction"] - 0.08, e["engagement_score"] + 0.56
    elif sign == "onsite" and e["work_model"] == "Onsite":
        e["work_model"], e["engagement_score"] = "Hybrid", e["engagement_score"] + 4
    return e


def evaluate() -> dict:
    rows = T.canonical_from_repo()
    gen, truth = ceiling_scores()
    today = [r for r in rows if r["exit"] is None]
    chance = {r["id"]: next_year(gen, truth[r["id"]]) for r in today}
    forecast = T.outlook(rows, SNAPSHOT)
    places = [(dim, g, sum(chance[r["id"]] for r in today if r[dim] == g["name"]))
              for dim in ("country", "department") for g in forecast[dim]]

    rng = random.Random(SEED)
    ps = list(chance.values())
    years = [sum(rng.random() < p for p in ps) for _ in range(YEARS)]

    actions = []
    for sign, name in NAMES.items():
        real = sum(chance.values()) - sum(next_year(gen, without(truth[r["id"]], sign)) for r in today)
        lever = {"levers": {sign: {"share": 1.0, "target": 0.92, "raise": 0.0, "each": 0.0}}}
        promised = lambda cause, lever=lever: T.outlook(rows, SNAPSHOT, lever, {"cause": cause})
        full = promised(1.0)
        lo, hi = 0.0, 3.0
        for _ in range(30):
            mid = (lo + hi) / 2
            lo, hi = (mid, hi) if promised(mid)["avoided"] < real else (lo, mid)
        actions.append({"name": name, "people": full["touched"][sign], "real": real, "full": full["avoided"],
                        "half": promised(0.5)["avoided"], "cause": hi})
    return {"forecast": forecast, "truth": sum(ps), "places": places, "years": years, "actions": actions,
            "inside": sum(forecast["lo"] <= y <= forecast["hi"] for y in years) / YEARS,
            "drivers": T.analyse(rows, SNAPSHOT)["drivers"]}


COUNTRY = {"IT": "Italy", "PL": "Poland", "DE": "Germany", "ES": "Spain"}


def run() -> str:
    r = evaluate()
    f, years = r["forecast"], r["years"]
    step = 10
    low, high = min(years) // step * step, max(years) // step * step
    bins = list(range(low, high + step, step))
    viz.bar_chart(
        FIGURES / "19_outlook.svg", [str(b) for b in bins], [100 * sum(b <= y < b + step for y in years) / YEARS for b in bins],
        "The forecast, against a thousand simulated years",
        f"Resignations in the next twelve months among today's {f['people']:,} employees; in red, the years outside the forecast's 80% range",
        ylabel="% of years", fmt=lambda v: f"{v:.0f}",
        highlight={str(b) for b in bins if not f["lo"] <= b + step / 2 <= f["hi"]})
    off = [n for d, g, t in r["places"] if not g["lo"] <= t <= g["hi"] for n in [COUNTRY.get(g["name"], g["name"])]]
    pay = next(t for t in r["drivers"]["terms"] if t["term"] == "below_band")
    causes = {a["name"]: a["cause"] for a in r["actions"]}
    under = [a for a in r["actions"] if a["cause"] > 1]
    germany = next((g, t) for d, g, t in r["places"] if g["name"] == "DE")
    md = [
        "### What could next year look like?",
        "",
        "The browser tool answers this on any company's file: it takes the signs people carry today, their department "
        "and their country, and adds up the resignations to expect in the next twelve months. On a real company the "
        "answer arrives a year later. Here the generator can be run on for another year, so the forecast is marked now.",
        "",
        f"**It expects {f['expected']:.0f} resignations among today's {f['people']:,} employees, with an 80% range of "
        f"{f['lo']:.0f} to {f['hi']:.0f}; the generator's own expectation is {r['truth']:.0f}.** Of a thousand simulated "
        f"years, {r['inside']:.0%} fall inside the range. It is wider than one year's chance alone would need, because "
        "it also carries the model's own uncertainty.",
        "",
        "![The forecast against a thousand simulated years](figures/19_outlook.svg)",
        "",
        md_table(["", "People", "Expected", "80% range", "Generator"],
                 [[COUNTRY.get(g["name"], g["name"]), f"{g['people']:,}", f"{g['expected']:.0f}", f"{g['lo']:.0f} to {g['hi']:.0f}", f"{t:.0f}"]
                  for _, g, t in r["places"]], "lrrrr"),
        "",
        (f"The generator's figure falls inside the range in all {len(r['places'])} rows. " if not off else
         f"The generator's figure falls outside the range in {len(off)} of {len(r['places'])} rows ({', '.join(off)}); an 80% range "
         "is meant to miss about one in five. One year of data cannot tell a department that loses people from one that had a bad year. ")
        + f"Country is an input here, so Germany, which the score above over-reads, gets {germany[0]['expected']:.0f} "
        f"against {germany[1]:.0f}. The forecast is a count for a group: it gives nobody a score.",
        "",
        "**What acting would do is a harder question.** A sign can go with resigning without causing it, and no file "
        "says how much of the link is cause. The tool makes the assumption visible: a share of the link, half unless "
        "the user moves it. The generator knows the real share:",
        "",
        md_table(["If the company did this", "People", "Resignations it would really avoid", "Model, half the link is cause",
                  "Model, all of it", "Share that was cause"],
                 [[a["name"], f"{a['people']:,.0f}", f"{a['real']:.0f}", f"{a['half']:.0f}", f"{a['full']:.0f}",
                   f"{a['cause']:.0%}" if a["cause"] <= 1 else "over 100%"] for a in r["actions"]], "lrrrrr"),
        "",
        f"Pay below band is the clearest. The link looks like {pay['odds_ratio']:.1f} times the odds, more than in the driver "
        f"analysis because the tool never reads engagement scores, and {causes[NAMES['below_band']]:.0%} of it was cause. "
        + ("Half was a cautious guess in every row, because this company was built that way: in a real one some links have no cause in them at all."
           if all(a["cause"] > 0.5 for a in r["actions"]) else "Half was too generous a guess in some rows.")
        + (" Where the share is over 100% the model promises less than the action would do: its estimates carry their own error, and it "
           "misses the people who gain a sign during the year." if under else ""),
        "",
        "Neither range knows next year's job market. The tool lets the user move it, because a forecast built on one "
        "year repeats that year's.",
    ]
    return "\n".join(md)


if __name__ == "__main__":
    print(run())
