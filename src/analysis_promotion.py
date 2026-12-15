"""
Module 2b - Who gets promoted, and how long until the top reflects the workforce?

The pay-gap module ends on a finding: most of the gap is who holds the senior jobs. This module asks the next
question, the one that decides whether the gap closes by itself: are women promoted into those jobs at the same rate
as men, and if the organisation changes nothing, where does its management end up?

**The promotion rounds are simulated, with the answer planted**, as the programme panel of module 4 is. The people
are the organisation's own (everyone active at the snapshot, with their level, gender, performance rating, working
time and time since their last promotion), run through three annual promotion rounds. Leavers are drawn at each
level's and gender's observed exit rate and replaced by hires in the mix the organisation actually hired at that
level in the last year. Promotion is decided by a logit whose terms are stated in PLANTED:

- the chance of a promotion falls with level;
- a stronger rating, and two years or more in the level, raise it; part-time work lowers it;
- women at L3 are promoted into L4, the first management level, at 0.70 times the odds of men with the same rating,
  time in level and working time. Everywhere else gender plays no part.

That pattern, often called the broken rung, is the one large employer studies keep finding at the first step into
management. The question is whether the analysis finds it, and only there.

Then the projection: a Markov model of the real workforce at the snapshot, with promotion rates from the fitted
model, the observed exit rates and the observed hiring mix, run forward. It answers what a board asks: how many years
until management reflects the workforce, and which lever moves it.

Standard library and seeded, so the numbers are the same on every run.
"""

from __future__ import annotations

import csv
import math
import random
from datetime import date
from functools import lru_cache

import viz
from hrlib import ROOT, load_employees, md_table
from statsx import invert

SEED = 2024
ROUNDS = 3
PANEL = ROOT / "data" / "promotion_panel.csv"
FIG = ROOT / "reports" / "figures"
LEVELS = ["L1", "L2", "L3", "L4", "L5", "L6"]
MANAGEMENT = ["L4", "L5", "L6"]
RUNG = "L3"                  # the level whose promotion is into the first management level

PLANTED = {
    "base": {"L1": 0.15, "L2": 0.13, "L3": 0.11, "L4": 0.08, "L5": 0.05},   # promotion chance, rating 3, < 2 years
    "rating": 1.8,           # odds ratio per rating point above 3
    "two_years": 1.5,        # odds ratio for two years or more in the level
    "part_time": 0.6,        # odds ratio for working less than full time
    "women_at_rung": 0.70,   # odds ratio for women at L3 against men, everything else equal
}
HORIZON = 15                 # years projected
REDRAWS = 200                # the same three rounds drawn again (seeds SEED + 1 ...), for power and bias
LONG_RUN = 200               # years to the steady state


def logit(p: float) -> float:
    return math.log(p / (1 - p))


def expit(x: float) -> float:
    return 1 / (1 + math.exp(-x))


def planted_logit(level: str, rating: int, years: float, part_time: bool, female: bool) -> float:
    x = logit(PLANTED["base"][level]) + math.log(PLANTED["rating"]) * (rating - 3)
    x += math.log(PLANTED["two_years"]) * (years >= 2) + math.log(PLANTED["part_time"]) * part_time
    x += math.log(PLANTED["women_at_rung"]) * (female and level == RUNG)
    return x


# --------------------------------------------------------------------------
# The observed workforce: stock, exits and hires by level and gender
# --------------------------------------------------------------------------

@lru_cache(maxsize=1)
def workforce() -> dict:
    emps = load_employees()
    active = [e for e in emps if e["active"]]
    stock = {(lv, g): sum(1 for e in active if e["job_level"] == lv and e["gender"] == g)
             for lv in LEVELS for g in "FM"}
    leavers = {(lv, g): sum(1 for e in emps if e["is_leaver"] and e["job_level"] == lv and e["gender"] == g)
               for lv in LEVELS for g in "FM"}
    exit_rate = {k: leavers[k] / (stock[k] + leavers[k]) for k in stock}
    hires = [e for e in emps if e["hire_dt"] >= date(2025, 7, 1)]
    hire_f = {lv: sum(1 for e in hires if e["job_level"] == lv and e["gender"] == "F")
              / max(1, sum(1 for e in hires if e["job_level"] == lv)) for lv in LEVELS}
    ratings = [e["performance_rating"] for e in active]
    women = sum(1 for e in active if e["gender"] == "F") / len(active)
    return {"active": active, "stock": stock, "exit_rate": exit_rate, "hire_f": hire_f, "ratings": ratings,
            "women": women, "part_time": sum(1 for e in active if e["fte"] < 1) / len(active)}


# --------------------------------------------------------------------------
# The simulated rounds
# --------------------------------------------------------------------------

def simulate(seed: int = SEED) -> list[dict]:
    rng = random.Random(seed)
    wf = workforce()
    people = [{"id": e["employee_id"], "gender": e["gender"], "level": e["job_level"],
               "rating": e["performance_rating"], "part_time": e["fte"] < 1,
               "years": e["months_since_promotion"] / 12} for e in sorted(wf["active"], key=lambda e: e["employee_id"])]
    hired = 0
    rows = []
    for rnd in range(1, ROUNDS + 1):
        for p in people:
            if p["level"] == "L6":
                p["years"] += 1
                continue
            x = planted_logit(p["level"], p["rating"], p["years"], p["part_time"], p["gender"] == "F")
            promoted = int(rng.random() < expit(x))
            rows.append({"person": p["id"], "round": rnd, "level": p["level"], "gender": p["gender"],
                         "rating": p["rating"], "part_time": int(p["part_time"]),
                         "two_years_in_level": int(p["years"] >= 2), "promoted": promoted})
            if promoted:
                p["level"] = LEVELS[LEVELS.index(p["level"]) + 1]
                p["years"] = 0.0
            else:
                p["years"] += 1
        nxt = []
        for p in people:
            if rng.random() < wf["exit_rate"][(p["level"], p["gender"])]:
                hired += 1
                nxt.append({"id": f"H{hired:05d}", "gender": "F" if rng.random() < wf["hire_f"][p["level"]] else "M",
                            "level": p["level"], "rating": rng.choice(wf["ratings"]),
                            "part_time": rng.random() < wf["part_time"], "years": 0.0})
            else:
                nxt.append(p)
        people = nxt
    return rows


def write_panel(rows: list[dict]) -> None:
    with PANEL.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]), lineterminator="\n")
        w.writeheader()
        w.writerows(rows)


# --------------------------------------------------------------------------
# The analysis
# --------------------------------------------------------------------------

def design(rows: list[dict], rung_term: bool) -> tuple[list[list[float]], list[int], list[str]]:
    names = ["const", *[f"level={lv}" for lv in LEVELS[1:5]], "rating - 3", "two years in level", "part-time",
             "woman"]
    if rung_term:
        names.append(f"woman x {RUNG}")
    X = []
    for r in rows:
        row = [1.0, *[float(r["level"] == lv) for lv in LEVELS[1:5]], float(r["rating"] - 3),
               float(r["two_years_in_level"]), float(r["part_time"]), float(r["gender"] == "F")]
        if rung_term:
            row.append(float(r["gender"] == "F" and r["level"] == RUNG))
        X.append(row)
    return X, [r["promoted"] for r in rows], names


class Fit:
    """A fitted logit: names, coefficients, standard errors."""

    def __init__(self, names: list[str], coef: list[float], se: list[float]) -> None:
        self.names, self.coef, self.se = names, coef, se


def grouped_logit(X: list[list[float]], y: list[int], names: list[str]) -> Fit:
    """The same logit as statsx.logistic_regression, fitted on the distinct rows of X with their counts: the
    covariates here take a few hundred combinations, so this is exact and a hundred times faster."""
    cells: dict[tuple, list[int]] = {}
    for row, yi in zip(X, y, strict=True):
        c = cells.setdefault(tuple(row), [0, 0])
        c[0] += yi
        c[1] += 1
    keys = sorted(cells)
    k = len(names)
    beta = [0.0] * k
    for _ in range(100):
        hess = [[0.0] * k for _ in range(k)]
        score = [0.0] * k
        for row in keys:
            succ, n = cells[row]
            mu = expit(max(-35.0, min(35.0, sum(b * v for b, v in zip(beta, row, strict=True)))))
            w = n * mu * (1 - mu)
            for i in range(k):
                score[i] += row[i] * (succ - n * mu)
                for j in range(i, k):
                    hess[i][j] += w * row[i] * row[j]
        for i in range(k):
            for j in range(i):
                hess[i][j] = hess[j][i]
        inv = invert(hess)
        step = [sum(inv[i][j] * score[j] for j in range(k)) for i in range(k)]
        beta = [b + d for b, d in zip(beta, step, strict=True)]
        if max(abs(d) for d in step) < 1e-10:
            break
    return Fit(names, beta, [math.sqrt(inv[i][i]) for i in range(k)])


def odds(m, name: str) -> tuple[float, float, float]:
    i = m.names.index(name)
    return math.exp(m.coef[i]), math.exp(m.coef[i] - 1.96 * m.se[i]), math.exp(m.coef[i] + 1.96 * m.se[i])


def fit(rows: list[dict]) -> dict:
    X, y, names = design(rows, rung_term=False)
    pooled = grouped_logit(X, y, names)
    # The rung model, parameterised so each odds ratio has its own interval: women elsewhere, women at the rung.
    X2 = [row[:-1] + [row[-1] * (r["level"] != RUNG), row[-1] * (r["level"] == RUNG)]
          for row, r in zip(X, rows, strict=True)]
    names2 = names[:-1] + ["woman elsewhere", "woman at rung"]
    rung = grouped_logit(X2, y, names2)
    return {"pooled": pooled, "rung": rung}


def raw_rates(rows: list[dict]) -> dict:
    out = {}
    for g in "FM":
        sub = [r for r in rows if r["gender"] == g]
        out[("all", g)] = (sum(r["promoted"] for r in sub), len(sub))
        for lv in LEVELS[:5]:
            s = [r for r in sub if r["level"] == lv]
            out[(lv, g)] = (sum(r["promoted"] for r in s), len(s))
    return out


def predicted_rates(m, rung_fixed: bool = False) -> dict[tuple[str, str], float]:
    """Annual promotion probability by level and gender for the people at the snapshot, from the fitted model;
    with rung_fixed, women at the rung get men's odds."""
    wf = workforce()
    idx = {n: i for i, n in enumerate(m.names)}
    out = {}
    for lv in LEVELS[:5]:
        for g in "FM":
            ps = []
            for e in wf["active"]:
                if e["job_level"] != lv or e["gender"] != g:
                    continue
                x = m.coef[idx["const"]] + (m.coef[idx[f"level={lv}"]] if lv != "L1" else 0.0)
                x += m.coef[idx["rating - 3"]] * (e["performance_rating"] - 3)
                x += m.coef[idx["two years in level"]] * (e["months_since_promotion"] >= 24)
                x += m.coef[idx["part-time"]] * (e["fte"] < 1)
                if g == "F":
                    x += m.coef[idx["woman elsewhere"]] if lv != RUNG else (0.0 if rung_fixed else m.coef[idx["woman at rung"]])
                ps.append(expit(x))
            out[(lv, g)] = sum(ps) / len(ps)
    out.update({("L6", g): 0.0 for g in "FM"})
    return out


def project(promo: dict, years: int, hire_f: dict | None = None) -> list[dict[tuple[str, str], float]]:
    """Headcount by level held constant, and promotions limited by openings. Each year, from the top down: a level's
    openings are its leavers plus the people promoted out of it; promotions from the level below fill them, at the
    model's rates scaled down for both genders alike if they would overfill it; hires fill the rest in the hiring
    mix by gender."""
    wf = workforce()
    hire_f = hire_f or wf["hire_f"]
    s = dict(wf["stock"])
    path = [dict(s)]
    for _ in range(years):
        stay = {k: v * (1 - wf["exit_rate"][k]) for k, v in s.items()}
        new = dict(stay)
        out = {g: 0.0 for g in "FM"}                       # promoted out of the level above, filled from below
        for i in range(len(LEVELS) - 1, -1, -1):
            lv = LEVELS[i]
            openings = sum(s[(lv, g)] - stay[(lv, g)] for g in "FM") + sum(out.values())
            for g in "FM":
                new[(lv, g)] = stay[(lv, g)] - out[g]
            if i:
                below = LEVELS[i - 1]
                want = {g: stay[(below, g)] * promo[(below, g)] for g in "FM"}
                scale = min(1.0, openings / sum(want.values())) if sum(want.values()) else 0.0
                moved = {g: want[g] * scale for g in "FM"}
            else:
                moved = {g: 0.0 for g in "FM"}
            for g in "FM":
                new[(lv, g)] += moved[g]
            hires = openings - sum(moved.values())
            new[(lv, "F")] += hires * hire_f[lv]
            new[(lv, "M")] += hires * (1 - hire_f[lv])
            out = moved
        s = new
        path.append(dict(s))
    return path


def women_in(state: dict, levels: list[str]) -> float:
    f = sum(state[(lv, "F")] for lv in levels)
    return f / (f + sum(state[(lv, "M")] for lv in levels))


@lru_cache(maxsize=1)
def evaluate() -> dict:
    rows = simulate()
    write_panel(rows)
    models = fit(rows)
    wf = workforce()
    m = models["rung"]
    now = predicted_rates(m)
    fixed = predicted_rates(m, rung_fixed=True)
    even_hiring = {lv: (wf["women"] if lv in MANAGEMENT else wf["hire_f"][lv]) for lv in LEVELS}
    scen = {"As now": project(now, LONG_RUN),
            "Rung fixed": project(fixed, LONG_RUN),
            "Rung fixed, management hired in the workforce's mix": project(fixed, LONG_RUN, even_hiring)}
    # Promotions into L4 that women at L3 did not get in the three rounds, against men's odds
    idx = {n: i for i, n in enumerate(m.names)}
    missing = 0.0
    for r in rows:
        if r["gender"] == "F" and r["level"] == RUNG:
            x = (m.coef[idx["const"]] + m.coef[idx[f"level={RUNG}"]] + m.coef[idx["rating - 3"]] * (r["rating"] - 3)
                 + m.coef[idx["two years in level"]] * r["two_years_in_level"] + m.coef[idx["part-time"]] * r["part_time"])
            missing += expit(x) - expit(x + m.coef[idx["woman at rung"]])
    return {"rows": rows, "models": models, "raw": raw_rates(rows), "now": now, "fixed": fixed, "scenarios": scen,
            "missing": missing, "women": wf["women"], "hire_f": wf["hire_f"]}


@lru_cache(maxsize=1)
def redraws(n: int = REDRAWS) -> dict:
    """Run the three rounds n more times: how often the rung is found, and where the estimates centre."""
    rung, elsewhere, pooled, found = [], [], [], 0
    for k in range(1, n + 1):
        f = fit(simulate(SEED + k))
        o, lo, hi = odds(f["rung"], "woman at rung")
        rung.append(o)
        elsewhere.append(odds(f["rung"], "woman elsewhere")[0])
        pooled.append(odds(f["pooled"], "woman")[0])
        found += hi < 1
    med = lambda xs: sorted(xs)[len(xs) // 2]
    return {"n": n, "found": found / n, "rung": med(rung), "elsewhere": med(elsewhere), "pooled": med(pooled)}


def years_to(path: list[dict], target: float, levels: list[str]) -> int | None:
    for t, st in enumerate(path):
        if women_in(st, levels) >= target:
            return t
    return None


def run() -> str:
    ev = evaluate()
    raw, pooled, rung = ev["raw"], ev["models"]["pooled"], ev["models"]["rung"]
    rate = {k: v[0] / v[1] for k, v in raw.items() if v[1]}
    fo, flo, fhi = odds(pooled, "woman")
    ro, rlo, rhi = odds(rung, "woman at rung")
    eo, elo, ehi = odds(rung, "woman elsewhere")
    po, plo, phi = odds(rung, "part-time")
    rt, rtlo, rthi = odds(rung, "rating - 3")
    scen = ev["scenarios"]
    target = ev["women"] - 0.02
    behind = [lv for lv in LEVELS[:5] if rate[(lv, "F")] / rate[(lv, "M")] < 0.9]
    rd = redraws()
    mgmt0 = women_in(scen["As now"][0], MANAGEMENT)

    labels = [str(t) for t in range(HORIZON + 1)]
    viz.line_chart(FIG / "18_promotion_pipeline.svg", labels,
                   {k: [100 * women_in(s, MANAGEMENT) for s in v[:HORIZON + 1]] for k, v in scen.items()},
                   "Women in management (L4-L6), years from now",
                   f"Projection of the real workforce; the workforce is {ev['women']:.0%} women",
                   ylabel="% women", fmt=lambda v: f"{v:.0f}%")

    step_rows = [[f"{lv} to {LEVELS[i + 1]}", f"{raw[(lv, 'F')][1]:,}", f"{rate[(lv, 'F')]:.1%}",
                  f"{raw[(lv, 'M')][1]:,}", f"{rate[(lv, 'M')]:.1%}",
                  f"{rate[(lv, 'F')] / rate[(lv, 'M')]:.2f}"] for i, lv in enumerate(LEVELS[:5])]
    step_rows.append(["All levels", f"{raw[('all', 'F')][1]:,}", f"{rate[('all', 'F')]:.1%}",
                      f"{raw[('all', 'M')][1]:,}", f"{rate[('all', 'M')]:.1%}",
                      f"{rate[('all', 'F')] / rate[('all', 'M')]:.2f}"])

    scen_rows = []
    for name, path in scen.items():
        y = years_to(path, target, MANAGEMENT)
        scen_rows.append([name, f"{women_in(path[5], MANAGEMENT):.1%}", f"{women_in(path[10], MANAGEMENT):.1%}",
                          f"{women_in(path[-1], MANAGEMENT):.1%}", "never" if y is None else f"{y} years"])

    md = [
        "### Who gets promoted, and how long until the top reflects the workforce?",
        "",
        "Most of the gap is who holds the senior jobs, so the next question decides whether it closes by itself: are "
        "women promoted at the same rate as men? The organisation's people at the snapshot are run through "
        f"{ROUNDS} simulated annual promotion rounds, with leavers replaced at each level in the mix it actually "
        "hires ([`data/promotion_panel.csv`](../data/promotion_panel.csv)). The answer is planted: women at L3 are "
        f"promoted into L4, the first management level, at {PLANTED['women_at_rung']:.2f} times the odds of "
        "comparable men, and gender plays no part anywhere else.",
        "",
        md_table(["Step", "Women at risk", "Promoted", "Men at risk", "Promoted", "Ratio"], step_rows,
                 align="lrrrrr"),
        "",
        f"**Overall, women are promoted at {rate[('all', 'F')] / rate[('all', 'M')]:.2f} times the rate of men.** "
        "That is the number an annual HR report would print, and it hides the problem: more women sit at the lower "
        "levels, where promotion is commonest, which flatters their overall rate. Level by level, women fall behind "
        "at " + " and ".join(f"{lv} ({rate[(lv, 'F')]:.1%} against {rate[(lv, 'M')]:.1%}, {raw[(lv, 'F')][1]:,} women "
                             "at risk)" for lv in behind) + ". Raw rates cannot say which of these is real.",
        "",
        f"**Holding level, rating, time in level and working time equal**, a single gender term finds women at "
        f"{fo:.2f} times men's odds (95% interval {flo:.2f} to {fhi:.2f}), a diluted average. Letting the step into "
        f"management have its own term {'finds' if rhi < 1 else 'points at'} it: **{ro:.2f} at L3 ({rlo:.2f} to "
        f"{rhi:.2f})**{'' if rhi < 1 else ', an interval that does not quite exclude 1,'} against "
        f"{eo:.2f} ({elo:.2f} to {ehi:.2f}) everywhere else. Planted: {PLANTED['women_at_rung']:.2f} and 1. The "
        f"model also estimates the other levers: {rt:.2f} per rating point (planted {PLANTED['rating']}), "
        f"{po:.2f} for part-time work ({plo:.2f} to {phi:.2f}; planted {PLANTED['part_time']}, on the "
        f"{100 * workforce()['part_time']:.0f}% who work part-time). Over the three rounds that is about "
        f"**{ev['missing']:.0f} promotions into management** that women at L3 would have had at men's odds.",
        "",
        f"**Would another three years have shown it?** The same rounds drawn {rd['n']} more times: the estimate at the "
        f"rung centres on {rd['rung']:.2f} (median), elsewhere on {rd['elsewhere']:.2f}, and the single gender term "
        f"on {rd['pooled']:.2f}, so the method is not biased. But the interval at the rung excludes 1 in only "
        f"**{rd['found']:.0%}** of them"
        + (f", and this organisation's draw is among the {1 - rd['found']:.0%} that do not. "
           if rhi >= 1 else ". ")
        + "Three rounds at one employer of this size are not enough to prove a broken rung, or to rule one out: "
        "pool more years of promotion history, or read the point estimate as a reason to look at how L4 "
        "promotions are decided, not as a finding.",
        "",
        "**What happens if nothing changes?** A Markov projection of the real workforce at the snapshot: headcount "
        "per level held, each level's and gender's observed exit rate, promotion rates from the model, and hires in "
        f"the observed mix (women are {ev['hire_f']['L4']:.0%} of L4 hires, {ev['hire_f']['L5']:.0%} of L5, "
        f"{ev['hire_f']['L6']:.0%} of L6).",
        "",
        "![Women in management, years from now](figures/18_promotion_pipeline.svg)",
        "",
        md_table(["Scenario", "In 5 years", "In 10 years", "Where it settles",
                  f"Years to {target:.0%}"], scen_rows, align="lrrrr"),
        "",
        f"Women are {mgmt0:.1%} of management today and {ev['women']:.1%} of the workforce. "
        + _scenario_sentence(scen, target)
        + " The lesson for the board: the gap at the top is closing, slowly, by itself; the promotion step is the "
        "lever that buys years, and it costs a review of how one level's promotions are decided, not a pay budget.",
        "",
        "The rounds are simulated and the projection assumes this year's exit rates and hiring mix hold; it shows "
        "where the current system is heading, not a forecast. On real data the same model runs on the promotion "
        "history in the HRIS, one row per person per promotion round.",
        "",
    ]
    return "\n".join(md) + "\n"


def _scenario_sentence(scen: dict, target: float) -> str:
    names = list(scen)
    ys = {k: years_to(scen[k], target, MANAGEMENT) for k in names}
    ends = {k: women_in(scen[k][-1], MANAGEMENT) for k in names}
    def when(y: int | None) -> str:
        return "never" if y is None else f"in {y} years"
    now, fixed, both = names
    return (f"As things are, women reach {target:.0%} of management {when(ys[now])}: the entry levels hire more "
            f"women than men, and the pipeline slowly carries them up. Fixing the promotion step gets there "
            f"{when(ys[fixed])}; hiring into management in the workforce's mix as well, {when(ys[both])}. "
            f"Left alone long enough, the three settle at {ends[now]:.0%}, {ends[fixed]:.0%} and {ends[both]:.0%}.")
