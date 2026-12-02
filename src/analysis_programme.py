"""
Module 4 - Did the retention programme work?

The question HR is asked after every programme, and the one the data answer worst when nobody planned the
comparison. In July 2025 the organisation offered a manager coaching programme meant to cut resignations; managers
put their own teams forward. A year later: did it work, and by how much?

**The panel is simulated, with the answer planted.** Teams are the organisation's own cells (country, department,
level, with five people or more at the snapshot), with their headcounts and their observed voluntary turnover from
module 1. Resignations are then drawn month by month for two years, July 2024 to June 2026, so the true effect is
known: the programme cuts each enrolled team's monthly resignation hazard by TRUE_EFFECT from July 2025. Two things
happen at the same time, as they do in a real organisation:

- **The market tightens.** Resignations rise everywhere by MARKET_RISE in the second year, programme or not.
- **Managers choose.** Teams with persistently high resignations are the likeliest to be put forward.

Four answers to the same question, each with a 90% interval from a bootstrap over teams:

1. **After only:** enrolled against other teams, second year. Mixes the effect with who enrolled.
2. **Before and after:** enrolled teams, second year against first. Mixes it with the market.
3. **Difference in differences:** the enrolled teams' change against the others' change. Right if, without the
   programme, both groups would have moved alike (parallel trends): checked month by month in an event study, and
   with a placebo programme dated in the first year, when nothing happened.
4. **If managers had chosen after a bad half-year:** the same difference in differences when enrolment follows
   January-June 2025's resignations instead of a team's lasting level. Part of that bad half-year was luck, which
   fades by itself (regression to the mean), so the method credits the programme with it. The event study shows the
   spike; leaving those months out of the baseline removes most of the bias.

Everything is standard library and seeded, so the numbers are the same on every run.
"""

from __future__ import annotations

import csv
import math
import random
from datetime import date
from functools import lru_cache

from hrlib import ROOT, group_by, load_employees, md_table, turnover_rate
from statsx import quantile
from viz import line_chart

FIG = ROOT / "reports" / "figures"
PANEL = ROOT / "data" / "programme_panel.csv"

SEED = 2025
TRUE_EFFECT = -0.25          # the planted effect: a quarter fewer resignations a month in enrolled teams
MARKET_RISE = 0.15           # resignations rise by 15% everywhere in the second year
TEAM_SPREAD = 0.35           # lasting differences between teams of the same department (log-scale sd)
MIN_TEAM = 5                 # cells smaller than this are not teams
ENROL_SHARE = 0.30           # about three teams in ten enrol
BOOT = 2000                  # bootstrap resamples over teams
RUNS = 200                   # organisations drawn the same way, to see each answer's average error
MONTHS = 24                  # July 2024 to June 2026; the programme starts in month 13
START = 13
LABELS = [date(2024 + (6 + m) // 12, (6 + m) % 12 + 1, 1).strftime("%b %y") for m in range(MONTHS)]


def teams() -> list[dict]:
    """The organisation's cells with five people or more, each with its department's observed voluntary turnover."""
    employees = load_employees()
    rate = {k: turnover_rate(v) / 100 for k, v in group_by(employees, "department").items()}
    active = [e for e in employees if e["active"]]
    cells: dict[tuple[str, str, str], int] = {}
    for e in active:
        key = (e["country"], e["department"], e["job_level"])
        cells[key] = cells.get(key, 0) + 1
    return [{"team": f"{c}-{d}-{lv}", "country": c, "department": d, "level": lv, "headcount": n,
             "annual_rate": rate[d]} for (c, d, lv), n in sorted(cells.items()) if n >= MIN_TEAM]


def _logit_pick(rng: random.Random, scores: list[float], share: float) -> list[int]:
    """Enrol teams with a probability rising with their score, about `share` of them on average."""
    mu = sum(scores) / len(scores)
    sd = (sum((s - mu) ** 2 for s in scores) / len(scores)) ** 0.5 or 1.0
    base = math.log(share / (1 - share))
    return [int(rng.random() < 1 / (1 + math.exp(-(base + 1.5 * (s - mu) / sd)))) for s in scores]


def simulate(selection: str = "lasting", seed: int = SEED) -> list[dict]:
    """One row per team and month: headcount (leavers replaced), resignations, enrolled or not.

    selection="lasting": managers put forward teams with a high lasting resignation level.
    selection="dip": they put forward teams that had a bad January-June 2025, part of it luck."""
    rng = random.Random(seed)
    ts = teams()
    frailty = [math.exp(rng.gauss(-TEAM_SPREAD ** 2 / 2, TEAM_SPREAD)) for _ in ts]
    hazard = [1 - (1 - t["annual_rate"]) ** (1 / 12) for t in ts]
    draws = [[rng.random() for _ in range(t["headcount"] * MONTHS)] for t in ts]   # one uniform per person-month

    def exits(i: int, m: int, h: float) -> int:
        n = ts[i]["headcount"]
        return sum(u < h for u in draws[i][m * n:(m + 1) * n])

    base = [[exits(i, m, hazard[i] * frailty[i] * (1 + MARKET_RISE * (m >= START - 1))) for m in range(MONTHS)]
            for i in range(len(ts))]
    if selection == "lasting":
        enrolled = _logit_pick(rng, [math.log(f) for f in frailty], ENROL_SHARE)
    else:
        recent = [sum(base[i][6:12]) / ts[i]["headcount"] for i in range(len(ts))]
        enrolled = _logit_pick(rng, recent, ENROL_SHARE)
    rows = []
    for i, t in enumerate(ts):
        for m in range(MONTHS):
            treated_now = enrolled[i] and m >= START - 1
            h = hazard[i] * frailty[i] * (1 + MARKET_RISE * (m >= START - 1)) * (1 + TRUE_EFFECT * treated_now)
            rows.append({"team": t["team"], "country": t["country"], "department": t["department"],
                         "level": t["level"], "month": m + 1, "label": LABELS[m], "headcount": t["headcount"],
                         "enrolled": enrolled[i], "exits": exits(i, m, h) if treated_now else base[i][m]})
    return rows


def _by_team(rows: list[dict]) -> dict[str, dict]:
    out: dict[str, dict] = {}
    for r in rows:
        t = out.setdefault(r["team"], {"enrolled": r["enrolled"], "n": r["headcount"], "exits": [0] * MONTHS})
        t["exits"][r["month"] - 1] = r["exits"]
    return out


def _rate(team_list: list[dict], months: range) -> float:
    exposure = sum(t["n"] for t in team_list) * len(months)
    return sum(t["exits"][m] for t in team_list for m in months) / exposure


PRE, POST = range(0, 12), range(12, 24)


def estimates(team_list: list[dict], pre: range = PRE, post: range = POST) -> dict[str, float]:
    """Relative effects on the monthly resignation rate (-0.25 = a quarter fewer)."""
    tr = [t for t in team_list if t["enrolled"]]
    co = [t for t in team_list if not t["enrolled"]]
    tp, tq, cp, cq = _rate(tr, pre), _rate(tr, post), _rate(co, pre), _rate(co, post)
    return {"after_only": tq / cq - 1, "before_after": tq / tp - 1, "did": (tq / tp) / (cq / cp) - 1}


def bootstrap(team_list: list[dict], fn, seed: int = SEED, reps: int = BOOT) -> list[dict[str, float]]:
    """Resample teams with replacement within each group, keeping the group sizes."""
    rng = random.Random(seed)
    tr = [t for t in team_list if t["enrolled"]]
    co = [t for t in team_list if not t["enrolled"]]
    out = []
    for _ in range(reps):
        sample = [rng.choice(tr) for _ in tr] + [rng.choice(co) for _ in co]
        out.append(fn(sample))
    return out


def interval(draws: list[dict[str, float]], key: str) -> tuple[float, float]:
    xs = [d[key] for d in draws]
    return quantile(xs, 0.05), quantile(xs, 0.95)


QUARTERS = [f"Q{(q + 2) % 4 + 1} {24 + (q + 2) // 4}" for q in range(MONTHS // 3)]   # Q3 24 … Q2 26


def event_study(team_list: list[dict]) -> list[float]:
    """Enrolled against other teams, quarter by quarter, as a ratio to the first-year ratio, minus one. Quarters,
    not months: with teams this small a single month is mostly noise."""
    tr = [t for t in team_list if t["enrolled"]]
    co = [t for t in team_list if not t["enrolled"]]
    ratio = [_rate(tr, range(3 * q, 3 * q + 3)) / _rate(co, range(3 * q, 3 * q + 3)) for q in range(MONTHS // 3)]
    pre = _rate(tr, PRE) / _rate(co, PRE)
    return [r / pre - 1 for r in ratio]


@lru_cache(maxsize=2)
def evaluate(selection: str = "lasting") -> dict:
    rows = simulate(selection)
    tl = list(_by_team(rows).values())
    point = estimates(tl)
    draws = bootstrap(tl, estimates)
    placebo = estimates(tl, range(0, 6), range(6, 12))["did"]
    placebo_ci = interval(bootstrap(tl, lambda s: estimates(s, range(0, 6), range(6, 12))), "did")
    trimmed = estimates(tl, range(0, 6), POST)["did"]
    trimmed_ci = interval(bootstrap(tl, lambda s: estimates(s, range(0, 6), POST)), "did")
    tr = [t for t in tl if t["enrolled"]]
    avoided = (sum(t["exits"][m] for t in tr for m in POST) * (1 / (1 + point["did"]) - 1))
    return {"rows": rows, "teams": tl, "point": point, "ci": {k: interval(draws, k) for k in point},
            "placebo": placebo, "placebo_ci": placebo_ci, "trimmed": trimmed, "trimmed_ci": trimmed_ci,
            "event": event_study(tl), "n_teams": len(tl), "n_enrolled": len(tr),
            "people": sum(t["n"] for t in tr), "avoided": avoided}


@lru_cache(maxsize=1)
def monte_carlo(runs: int = RUNS) -> dict[str, dict[str, tuple[float, float]]]:
    """Each answer over `runs` organisations drawn the same way: its average and its spread (standard deviation).
    One organisation can be lucky or unlucky; the average shows whether a method is wrong by design."""
    out: dict[str, dict[str, list[float]]] = {"lasting": {}, "dip": {}}
    for s in range(runs):
        for sel in out:
            tl = list(_by_team(simulate(sel, seed=SEED + 1 + s)).values())
            e = estimates(tl)
            e["placebo"] = estimates(tl, range(0, 6), range(6, 12))["did"]
            e["trimmed"] = estimates(tl, range(0, 6), POST)["did"]
            for k, v in e.items():
                out[sel].setdefault(k, []).append(v)
            for q, v in enumerate(event_study(tl)):
                out[sel].setdefault(f"event_{q}", []).append(v)
    def summary(xs: list[float]) -> tuple[float, float]:
        m = sum(xs) / len(xs)
        return m, (sum((x - m) ** 2 for x in xs) / len(xs)) ** 0.5
    return {sel: {k: summary(v) for k, v in d.items()} for sel, d in out.items()}


def write_panel(rows: list[dict]) -> None:
    with PANEL.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=["team", "country", "department", "level", "month", "label", "headcount",
                                          "enrolled", "exits"], lineterminator="\n")
        w.writeheader()
        w.writerows(rows)


def _pct(x: float) -> str:
    return f"{'−' if x < 0 else '+'}{abs(x) * 100:.0f}%"


def _ci(ci: tuple[float, float]) -> str:
    return f"{_pct(ci[0])} to {_pct(ci[1])}"


def run() -> str:
    main = evaluate("lasting")
    dip = evaluate("dip")
    write_panel(main["rows"])
    FIG.mkdir(parents=True, exist_ok=True)
    mc = monte_carlo()
    nq = MONTHS // 3
    line_chart(FIG / "programme_event_study.svg", QUARTERS,
               {"Teams chosen for a lasting high level": [100 * (1 + mc["lasting"][f"event_{q}"][0]) for q in range(nq)],
                "Teams chosen after a bad half-year": [100 * (1 + mc["dip"][f"event_{q}"][0]) for q in range(nq)]},
               f"Enrolled teams' resignations against the others: average of {RUNS} organisations",
               "100 = their first-year ratio; programme from Q3 2025, true effect 75. A spike before it: a bad patch.",
               "index", fmt=lambda v: f"{v:.0f}")
    p, ci = main["point"], main["ci"]
    rows = [["After only: enrolled vs others, second year", _pct(p["after_only"]), _ci(ci["after_only"])],
            ["Before and after: enrolled teams, second year vs first", _pct(p["before_after"]),
             _ci(ci["before_after"])],
            ["Difference in differences", _pct(p["did"]), _ci(ci["did"])],
            ["Placebo: a programme dated January 2025, when nothing happened", _pct(main["placebo"]),
             _ci(main["placebo_ci"])]]
    dp = dip["point"]["did"]
    ml, md = mc["lasting"], mc["dip"]
    sd = lambda v: f"{_pct(v[0])} (± {v[1] * 100:.0f} points)"  # noqa: E731
    mc_rows = [["After only", sd(ml["after_only"]), "—"],
               ["Before and after", sd(ml["before_after"]), "—"],
               ["Difference in differences", sd(ml["did"]), sd(md["did"])],
               ["… measured from July-December 2024", sd(ml["trimmed"]), sd(md["trimmed"])],
               ["Placebo, January 2025", sd(ml["placebo"]), sd(md["placebo"])]]
    lines = [
        "## 4. Did the retention programme work?",
        "",
        "In July 2025 managers could enrol their teams in a coaching programme meant to cut resignations. "
        f"{main['n_enrolled']} of {main['n_teams']} teams joined, {main['people']:,} people. The panel is simulated on "
        "the organisation's own teams and turnover with the answer planted: the programme cuts resignations by "
        f"**{_pct(TRUE_EFFECT)[1:]}**, while the market raises them by {MARKET_RISE:.0%} for everyone and managers "
        "enrol the teams that lose people most ([method](../src/analysis_programme.py); data in "
        "[`data/programme_panel.csv`](../data/programme_panel.csv)).",
        "",
        md_table(["Answer", "Effect on resignations", "90% interval"], rows, "lrr"),
        "",
        f"- **Only the difference in differences finds the planted effect** ({_pct(p['did'])} against "
        f"{_pct(TRUE_EFFECT)}), and its interval covers it. Comparing enrolled teams with the others after the "
        f"programme gives {_pct(p['after_only'])}: they were the teams that lost most to start with. Comparing them "
        f"with their own first year gives {_pct(p['before_after'])}: the market rose under them.",
        f"- **The check that makes it believable:** a placebo programme dated in January 2025 finds "
        f"{_pct(main['placebo'])}, interval {_ci(main['placebo_ci'])}, which includes zero: no sign that the groups "
        "were drifting apart before July, though with teams this small one year cannot rule out a modest drift.",
        f"- **What it saved:** about **{main['avoided']:.0f} resignations** in the year among the enrolled teams, "
        "the number to set against the programme's cost.",
        f"- **When the same method fails.** If managers had enrolled the teams that had a bad January-June 2025, the "
        f"difference in differences would claim {_pct(dp)}, interval {_ci(dip['ci']['did'])}: part of that bad "
        "half-year was luck that would have faded anyway. The event study shows it as a spike just before July; "
        f"measuring from July-December 2024 instead gives {_pct(dip['trimmed'])} ({_ci(dip['trimmed_ci'])}).",
        "",
        "![Event study](figures/programme_event_study.svg)",
        "",
        f"*The chart averages {RUNS} organisations to show what each design does. One organisation is far noisier: "
        "in this one, the enrolled teams' quarterly ratio ranges from "
        f"{min(100 * (1 + v) for v in main['event'][:4]):.0f} to {max(100 * (1 + v) for v in main['event'][:4]):.0f} "
        "in the first year with nothing happening.*",
        "",
        f"**One organisation can be lucky; a method that is wrong by design is wrong on average.** The same programme "
        f"in {RUNS} organisations drawn the same way, each answer's average and its spread (truth "
        f"{_pct(TRUE_EFFECT)}):",
        "",
        md_table(["Answer", "Teams chosen for a lasting high level", "Teams chosen after a bad half-year"],
                 mc_rows, "lrr"),
        "",
        f"- Comparing after the programme only is wrong in sign on average ({_pct(ml['after_only'][0])}): the "
        "enrolled teams were the ones losing most people, programme or not.",
        f"- The difference in differences is right on average ({_pct(ml['did'][0])}) when teams are chosen for what "
        f"they are, and too optimistic ({_pct(md['did'][0])}) when they are chosen after a bad patch, which the "
        f"placebo then flags ({_pct(md['placebo'][0])} on average).",
        f"- The spread is the price of small teams: ± {ml['did'][1] * 100:.0f} points on one organisation's answer. A "
        "programme that cuts resignations by a tenth would often be indistinguishable from none in a single year.",
        "",
        "*Before relying on the answer, ask how the teams were chosen. A programme offered to some teams and not "
        "others is an experiment only if the comparison is planned: the cleanest is to stagger the start by a random "
        "draw, so every team eventually gets it and the waiting ones are the comparison.*",
    ]
    return "\n".join(lines)
