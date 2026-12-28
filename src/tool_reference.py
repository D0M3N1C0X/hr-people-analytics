"""
The browser tool's calculations, in Python, so the JavaScript in web/engine.js can be checked against them.

The tool works on any HRIS export, so it cannot assume this repository's window or columns. It takes
canonical rows (one per employee, already parsed) and the last month of the period, and returns what the
page shows. Nothing it returns describes one person, and groups under five people are left out.

    analyse     turnover by department and country, survival on tenure time, what goes with resigning,
                warning signs per department, the pay gap on base, variable and total pay
    cross       turnover by two things at once, against what each of the two would explain on its own
    pay_groups  the pay gap inside each group of comparable work
    outlook     the resignations to expect in the next twelve months, under a scenario
    backtest    the same forecast made a year earlier, against what then happened

    python3 src/tool_reference.py    writes data/tool_sample.csv and tests/fixtures/tool_vectors.json

Every definition matches the report's: exits over the average of twelve month-end headcounts; tenure in
months of 30.4375 days; a person enters the survival risk set at the tenure they had when the period began.
"""

from __future__ import annotations

import csv
import hashlib
import json
import math
import random
from calendar import monthrange
from datetime import date, timedelta
from itertools import combinations

from hrlib import DATA, ROOT, load_employees
from statsx import invert, kaplan_meier, median, survival_at, two_sided_p, welch_t

VECTORS = ROOT / "tests" / "fixtures" / "tool_vectors.json"
SAMPLE = DATA / "tool_sample.csv"
PAYROLL = DATA / "source" / "payroll_extract.csv"
PAYROLL_SHA256 = "647531fa917a4f746f674e2313533d4b6528570de3eae5a7d821c7db297b6a93"
MONTH = 30.4375
SMALL_GROUP = 5            # groups with fewer people are never shown
SIGNS = ("below_band", "no_promotion", "fixed_term", "first_year", "onsite")
KNOWN = 0.9                # a sign is used when at least this share of people has a value for it
Z80, Z95 = 1.2815515655446004, 1.959963984540054
DIMENSIONS = ("department", "country", "level", "contract", "work_model", "gender", "tenure")
TENURE = ("under 1", "1-2", "3-5", "6+")


def month_end(y: int, m: int) -> date:
    return date(y, m, monthrange(y, m)[1])


def window(period_end: date) -> tuple[date, list[date]]:
    """First day of the period and the twelve month-ends it is measured on."""
    ends = []
    for back in range(11, -1, -1):
        y, m = divmod(period_end.year * 12 + period_end.month - 1 - back, 12)
        ends.append(month_end(y, m + 1))
    return ends[0].replace(day=1), ends


def months(a: date, b: date) -> float:
    return (b - a).days / MONTH


def whole_months(a: date, b: date) -> int:
    return (b.year - a.year) * 12 + (b.month - a.month)


def active_on(r: dict, d: date) -> bool:
    return r["hire"] <= d and (r["exit"] is None or r["exit"] > d)


def signs(r: dict, at: date, reference: date) -> dict[str, bool]:
    """The warning signs a row carries on `at`, for the columns the file has."""
    out = {}
    if r.get("compa") is not None:
        out["below_band"] = r["compa"] < 0.92
    if r.get("msp") is not None:
        out["no_promotion"] = r["msp"] - whole_months(at, reference) > 24
    if r.get("contract") is not None:
        out["fixed_term"] = r["contract"] == "fixed"
    out["first_year"] = whole_months(r["hire"], at) < 12
    if r.get("work_model") is not None:
        out["onsite"] = r["work_model"] == "onsite"
    return out


def value(r: dict, dim: str, at: date) -> str:
    """The group a person belongs to on a day, "" when the file does not say."""
    if dim == "tenure":
        m = whole_months(r["hire"], at)
        return TENURE[0 if m < 12 else 1 if m < 36 else 2 if m < 72 else 3]
    return r.get(dim) or ""


# ------------------------------------------------------------------ what goes with resigning

def fit(rows: list[dict], start: date, stop: date, snapshot: date) -> dict | None:
    """Who resigns between `start` and `stop`, from the signs people carried on the first day, their department and
    their country. A logistic regression in which every term is held towards "no difference" by a normal prior with
    standard deviation 1 on the log odds: it hardly moves a term with evidence behind it, and it keeps a department
    of eight people from being declared a hundred times riskier. The intercept is free, so the resignations the
    model expects over the period add up to the ones that happened."""
    frame = [r for r in rows if r["hire"] < start and (r["exit"] is None or r["exit"] >= start)]
    left = lambda r: r["exit"] is not None and r["exit"] <= stop
    events = sum(1 for r in frame if left(r) and r["voluntary"])
    if len(frame) < 50 or events < 10 or events == len(frame):
        return None
    had = [signs(r, start, min(r["exit"], snapshot) if r["exit"] is not None else snapshot) for r in frame]
    names = []
    for k in SIGNS:
        carried = sum(1 for s in had if s.get(k)) / len(frame)
        if sum(1 for s in had if k in s) >= KNOWN * len(frame) and 0.01 <= carried <= 0.99:
            names.append(("sign", k))
    for dim in ("department", "country"):
        groups = sorted({value(r, dim, start) for r in frame} - {""})
        if len(groups) > 1:
            names += [(dim, g) for g in groups]
    index = {n: i + 1 for i, n in enumerate(names)}
    # people with the same signs in the same place are one line, with how many they are and how many resigned
    cells: dict[tuple, list[int]] = {}
    for r, s in zip(frame, had, strict=True):
        cell = cells.setdefault(columns_of(index, r, s, start), [0, 0])
        cell[0] += 1
        cell[1] += int(left(r) and r["voluntary"])
    k = len(names) + 1
    rate = events / len(frame)
    beta = [math.log(rate / (1 - rate))] + [0.0] * (k - 1)

    def objective(b):
        total = -0.5 * sum(x * x for x in b[1:])
        for cols, (n, y) in cells.items():
            eta = sum(b[j] for j in cols)
            total += y * eta - n * (max(eta, 0.0) + math.log1p(math.exp(-abs(eta))))
        return total

    best = objective(beta)
    for _ in range(60):
        hess = [[float(i == j and i > 0) for j in range(k)] for i in range(k)]
        score = [-b if i else 0.0 for i, b in enumerate(beta)]
        for cols, (n, y) in cells.items():
            p = sigmoid(sum(beta[j] for j in cols))
            for a in cols:
                score[a] += y - n * p
                for b in cols:
                    hess[a][b] += n * p * (1 - p)
        cov = invert(hess)
        step = [sum(c * s for c, s in zip(row, score, strict=True)) for row in cov]
        size, move = max(abs(s) for s in step), 1.0
        while True:                                    # a full Newton step, halved until it improves the fit
            trial = [b + move * s for b, s in zip(beta, step, strict=True)]
            now = objective(trial)
            if now >= best - 1e-9 or move < 1e-6:
                break
            move /= 2
        beta, best = trial, now
        if size < 1e-10:
            break
    share = [0.0] * k
    for cols, (n, _) in cells.items():
        for j in cols:
            share[j] += n / len(frame)
    return {"index": index, "beta": beta, "cov": cov, "n": len(frame), "events": events, "share": share}


def columns_of(index: dict, r: dict, s: dict, at: date) -> tuple[int, ...]:
    """The model's columns that are 1 for a person, the intercept first."""
    keys = [("sign", k) for k in SIGNS if s.get(k)] + [(d, value(r, d, at)) for d in ("department", "country")]
    return (0, *(index[k] for k in keys if k in index))


def sigmoid(x: float) -> float:
    return 1 / (1 + math.exp(-max(-35.0, min(35.0, x))))


def quadratic(cov: list[list[float]], g: list[float]) -> float:
    return sum(a * sum(c * b for c, b in zip(row, g, strict=True)) for a, row in zip(g, cov, strict=True))


def terms(model: dict) -> dict:
    """Odds ratios with 95% intervals: each sign against not having it, each place against the average employee."""
    out = {"n": model["n"], "events": model["events"], "terms": [], "places": []}
    for (kind, name), j in model["index"].items():
        g = [0.0] * len(model["beta"])
        g[j] = 1.0
        if kind != "sign":
            for (other, _), i in model["index"].items():
                if other == kind:
                    g[i] -= model["share"][i]
        b, se = sum(x * y for x, y in zip(g, model["beta"], strict=True)), math.sqrt(max(0.0, quadratic(model["cov"], g)))
        row = {"odds_ratio": math.exp(b), "lo": math.exp(b - Z95 * se), "hi": math.exp(b + Z95 * se),
               "p": two_sided_p(b / se) if se > 0 else 1.0}
        out["terms" if kind == "sign" else "places"].append({"term": name, **row} if kind == "sign" else
                                                            {"dimension": kind, "name": name, **row})
    return out


# ------------------------------------------------------------------ the page's first sections

def analyse(rows: list[dict], period_end: date) -> dict:
    start, ends = window(period_end)
    end = ends[-1]
    in_window = lambda r: r["exit"] is not None and start <= r["exit"] <= end

    def turnover(group):
        avg = sum(sum(1 for r in group if active_on(r, d)) for d in ends) / 12
        vol = sum(1 for r in group if in_window(r) and r["voluntary"])
        allx = sum(1 for r in group if in_window(r))
        return avg, vol, allx

    def by(dim):
        out = []
        for g in sorted({value(r, dim, end) for r in rows} - {""}):
            a, v, _ = turnover([r for r in rows if value(r, dim, end) == g])
            out.append({"name": g, "avg_headcount": a, "voluntary": v, "rate": v / a if a else None})
        return sorted(out, key=lambda x: (-(x["rate"] or 0), x["name"]))

    avg, vol, allx = turnover(rows)
    out = {"start": start.isoformat(), "end": end.isoformat(), "employees": len(rows),
           "active_end": sum(1 for r in rows if active_on(r, end)), "avg_headcount": avg,
           "voluntary": vol, "exits": allx,
           "voluntary_rate": vol / avg if avg else None, "exit_rate": allx / avg if avg else None,
           "departments": by("department"), "countries": by("country")}

    # Survival on tenure time, delayed entry at the start of the period
    def subject(r):
        entry = max(0.0, months(r["hire"], start))
        stop = r["exit"] if in_window(r) else end
        if r["exit"] is not None and r["exit"] < start:
            return None
        t = months(r["hire"], stop)
        return (entry, t, int(in_window(r) and r["voluntary"])) if t > entry else None

    subjects = [(s, r) for r in rows if (s := subject(r)) is not None]

    def surv(group):
        curve = kaplan_meier([s for s, _ in group])
        return {str(t): survival_at(curve, t) for t in (12, 24, 36)} if curve else None

    out["survival"] = surv(subjects)
    if any(r.get("compa") is not None for _, r in subjects):
        out["survival_below"] = surv([(s, r) for s, r in subjects if r.get("compa") is not None and r["compa"] < 0.92])
        out["survival_at"] = surv([(s, r) for s, r in subjects if r.get("compa") is not None and r["compa"] >= 0.92])

    model = fit(rows, start, end, end)
    out["drivers"] = terms(model) if model else None

    # Team view: active at the end of the period, how many carry two or more signs. Small teams are not shown.
    team = []
    for d in sorted({r["department"] for r in rows}):
        members = [r for r in rows if r["department"] == d and active_on(r, end)]
        if len(members) < SMALL_GROUP:
            team.append({"department": d, "active": len(members), "two_or_more": None})
            continue
        flagged = sum(1 for r in members if sum(signs(r, end, end).values()) >= 2)
        team.append({"department": d, "active": len(members), "two_or_more": flagged})
    out["team"] = team
    out["pay"] = pay_gap(paid(rows, end))
    return out


# ------------------------------------------------------------------ two things at once

def poisson_p(k: int, mean: float) -> float:
    """Two-sided exact p-value: twice the smaller tail, at most 1."""
    if mean <= 0:
        return 1.0
    log_term, below = -mean, 0.0                         # in logs, so a large company does not underflow
    for i in range(k):
        below += math.exp(log_term)
        log_term += math.log(mean / (i + 1))
    return max(0.0, min(1.0, 2 * min(below + math.exp(log_term), 1 - below)))


def cross(rows: list[dict], period_end: date, a: str, b: str) -> dict:
    """Voluntary turnover by two things at once. `expected` is the resignations a cell would have if its row and its
    column each multiplied the company's rate by their own factor; a cell far from it is a combination worth a look.
    Cells under five people are hidden, and so is a second one in their row and column, or the totals would give the
    first away. The verdict corrects for the number of cells looked at (Holm)."""
    start, ends = window(period_end)
    head, left = {}, {}
    for r in rows:
        for d in ends:
            if active_on(r, d) and (c := (value(r, a, d), value(r, b, d))) and all(c):
                head[c] = head.get(c, 0) + 1
        if r["voluntary"] and r["exit"] is not None and start <= r["exit"] <= ends[-1]:
            c = (value(r, a, r["exit"]), value(r, b, r["exit"]))
            if all(c):
                left[c] = left.get(c, 0) + 1
    rank = lambda dim: (lambda v: (TENURE.index(v), v)) if dim == "tenure" else (lambda v: (0, v))
    A = sorted({c[0] for c in head}, key=rank(a))
    B = sorted({c[1] for c in head}, key=rank(b))
    size = {c: head[c] / 12 for c in head}
    quits = {c: left.get(c, 0) for c in size}
    row_n, col_n = {x: sum(quits[c] for c in size if c[0] == x) for x in A}, {y: sum(quits[c] for c in size if c[1] == y) for y in B}
    fa, fb = dict.fromkeys(A, 1.0), dict.fromkeys(B, 1.0)
    for _ in range(200):                                 # the two sets of factors, in turn, until the totals match
        for x in A:
            base = sum(size[(x, y)] * fb[y] for y in B if (x, y) in size)
            fa[x] = row_n[x] / base if base else 0.0
        for y in B:
            base = sum(size[(x, y)] * fa[x] for x in A if (x, y) in size)
            fb[y] = col_n[y] / base if base else 0.0
    hidden = {c for c in size if size[c] < SMALL_GROUP}
    again = True
    while again:
        again = False
        for line in [[(x, y) for y in B if (x, y) in size] for x in A] + [[(x, y) for x in A if (x, y) in size] for y in B]:
            seen = [c for c in line if c not in hidden]
            if len(line) - len(seen) == 1 and seen:
                hidden.add(min(seen, key=lambda c: (size[c], A.index(c[0]), B.index(c[1]))))
                again = True
    cells = []
    for x in A:
        for y in B:
            if (x, y) not in size:
                continue
            if (x, y) in hidden:
                cells.append({"a": x, "b": y, "hidden": True})
                continue
            n, k, e = size[(x, y)], quits[(x, y)], size[(x, y)] * fa[x] * fb[y]
            cells.append({"a": x, "b": y, "avg_headcount": n, "voluntary": k, "rate": k / n, "expected": e, "p": poisson_p(k, e)})
    shown = sorted((c for c in cells if "p" in c), key=lambda c: c["p"])
    worst = 0.0
    for i, c in enumerate(shown):
        worst = max(worst, min(1.0, (len(shown) - i) * c["p"]))
        c["p_all"] = worst
    line = lambda name, n, k: {"name": name, "avg_headcount": n, "voluntary": k, "rate": k / n if n >= SMALL_GROUP else None}
    return {"rows": [line(x, sum(size[c] for c in size if c[0] == x), row_n[x]) for x in A],
            "columns": [line(y, sum(size[c] for c in size if c[1] == y), col_n[y]) for y in B], "cells": cells}


# ------------------------------------------------------------------ the pay gap

def full_time(r: dict) -> float:
    return r["fte"] if r.get("fte") else 1.0


def paid(rows: list[dict], end: date) -> list[dict]:
    """Women and men employed at the end whose pay is known: base and variable at the full-time rate, and the sum.
    Base pay is read as full-time pay, variable pay as the amount received."""
    out = []
    for r in rows:
        if active_on(r, end) and r.get("salary") is not None and r.get("gender") in ("F", "M"):
            v = (r["variable"] or 0.0) / full_time(r) if "variable" in r else None
            out.append({"row": r, "id": r["id"], "gender": r["gender"], "base": r["salary"], "variable": v,
                        "total": r["salary"] + (v or 0.0)})
    return out


def split(people: list[dict], key: str) -> tuple[list[float], list[float]]:
    return [p[key] for p in people if p["gender"] == "F"], [p[key] for p in people if p["gender"] == "M"]


def ratio_gap(women: list[float], men: list[float], stat) -> float | None:
    m = stat(men)
    return (m - stat(women)) / m if m > 0 else None


def average(xs: list[float]) -> float:
    return sum(xs) / len(xs)


def pay_gap(people: list[dict]) -> dict | None:
    """Men as the reference, as Directive (EU) 2023/970 measures it (Article 9(1)(a) to (f))."""
    women, men = split(people, "total")
    if len(women) < SMALL_GROUP or len(men) < SMALL_GROUP:
        return None
    base_f, base_m = split(people, "base")
    ordered = sorted(people, key=lambda p: (p["total"], p["id"]))
    q = lambda i: 4 * i // len(ordered)
    share = lambda k: (sum(1 for i, p in enumerate(ordered) if q(i) == k and p["gender"] == "F")
                       / sum(1 for i in range(len(ordered)) if q(i) == k))
    out = {"women": len(women), "men": len(men), "mean_gap": ratio_gap(women, men, average),
           "median_gap": ratio_gap(women, men, median), "base_mean_gap": ratio_gap(base_f, base_m, average),
           "base_median_gap": ratio_gap(base_f, base_m, median), "women_by_quarter": [share(k) for k in range(4)],
           "variable": None}
    if people[0]["variable"] is not None:
        var_f, var_m = split(people, "variable")
        got_f, got_m = [v for v in var_f if v > 0], [v for v in var_m if v > 0]
        enough = len(got_f) >= SMALL_GROUP and len(got_m) >= SMALL_GROUP
        whole = average(men)
        out["variable"] = {
            "women_receiving": len(got_f) / len(women), "men_receiving": len(got_m) / len(men),
            "mean_gap": ratio_gap(got_f, got_m, average) if enough else None,
            "median_gap": ratio_gap(got_f, got_m, median) if enough else None,
            # the total gap in points: how much comes from base pay and how much from variable pay
            "points_base": (average(base_m) - average(base_f)) / whole if whole > 0 else None,
            "points_variable": (average(var_m) - average(var_f)) / whole if whole > 0 else None}
    return out


def pay_groups(rows: list[dict], period_end: date, by: tuple[str, ...], country: str = "") -> list[dict]:
    """The same gap inside each group, largest first. A group needs five women and five men; `p` is a Welch test on the
    log of total pay, because six points among forty people and among four hundred are not the same evidence."""
    end = window(period_end)[1][-1]
    groups: dict[tuple, list[dict]] = {}
    for p in paid(rows, end):
        k = tuple(value(p["row"], d, end) for d in by)
        if all(k) and (not country or p["row"].get("country") == country):
            groups.setdefault(k, []).append(p)
    out = []
    for k in sorted(groups):
        women, men = split(groups[k], "total")
        if len(women) < SMALL_GROUP or len(men) < SMALL_GROUP:
            out.append({"group": list(k), "gap": None})
            continue
        base, var = split(groups[k], "base"), split(groups[k], "variable")
        gap, whole = ratio_gap(women, men, average), average(men)
        logs = [[math.log(x) for x in xs if x > 0] for xs in (men, women)]
        p = welch_t(*logs)[1]
        out.append({"group": list(k), "women": len(women), "men": len(men), "gap": gap, "base_gap": ratio_gap(*base, average),
                    "points_variable": (average(var[1]) - average(var[0])) / whole if var[0][0] is not None and whole > 0 else None,
                    "p": None if math.isnan(p) else p})
    return sorted(out, key=lambda g: (g["gap"] is None, -(g["gap"] or 0), g["group"]))


# ------------------------------------------------------------------ the next twelve months

NOTHING = {"department": "", "country": "", "market": 1.0, "levers": {}}
COSTS = {"replacement": 0.30, "oncost": 0.30, "cause": 0.5}


def cost_each(r: dict, sign: str, lever: dict, oncost: float) -> float:
    """What it costs in a year to act on one person. Pay is a cost only for the hours the person works."""
    if sign == "below_band":
        if not r.get("salary") or not r.get("compa"):
            return 0.0
        return max(0.0, r["salary"] / r["compa"] * lever["target"] - r["salary"]) * full_time(r) * (1 + oncost)
    if sign == "no_promotion":
        return (r.get("salary") or 0.0) * lever["raise"] * full_time(r) * (1 + oncost)
    return lever["each"]


def outlook(rows: list[dict], period_end: date, scenario: dict | None = None, costs: dict | None = None,
            model: dict | None = None) -> dict | None:
    """The resignations to expect in the next twelve months among the people employed today.

    The model of the last twelve months is applied to the signs people carry now. A scenario changes the job market
    (it multiplies everyone's odds) and removes signs from a share of the people who carry them. How much of a sign's
    link with resigning is its doing is not in the data: `cause` says how much of it is assumed to be, and
    `break_even` the least it must be for the actions to pay for themselves. `break_even_replacement` turns the question
    round: what replacing someone would have to cost, as a share of a year's pay.

    The 80% range of the forecast adds the uncertainty of the model to the chance in who leaves; the range of the
    resignations avoided is the model's alone. Neither knows next year's job market."""
    start, ends = window(period_end)
    end = ends[-1]
    model = model or fit(rows, start, end, end)
    if not model:
        return None
    s, c = {**NOTHING, **(scenario or {})}, {**COSTS, **(costs or {})}
    beta, index, k = model["beta"], model["index"], len(model["beta"])
    today = [r for r in rows if active_on(r, end)]
    reach = lambda r: (not s["department"] or r["department"] == s["department"]) and (not s["country"] or r.get("country") == s["country"])
    earns = lambda r: r["salary"] * full_time(r) + (r.get("variable") or 0.0) if r.get("salary") is not None else None
    known = [x for r in today if (x := earns(r)) is not None]
    usual = average(known) if known else 0.0

    # people with the same signs, place and reach are one line: how many, what they earn, which signs an action removes
    cells: dict[tuple, list] = {}
    touched, cost = {}, 0.0
    for r in today:
        has, inside = signs(r, end, end), reach(r)
        off = tuple(x for x in SIGNS if inside and has.get(x) and x in s["levers"])
        for x in off:
            touched[x] = touched.get(x, 0.0) + s["levers"][x]["share"]
            cost += s["levers"][x]["share"] * cost_each(r, x, s["levers"][x], c["oncost"])
        cell = cells.setdefault((columns_of(index, r, has, end), off, r["department"], r.get("country") or ""), [0, 0.0])
        cell[0] += 1
        cell[1] += earns(r) if earns(r) is not None else usual
    market = math.log(s["market"])

    def run(cause: float) -> dict:
        """Expected resignations with and without the actions, with the derivatives the ranges need."""
        lines = []
        for (cols, off, dept, land), (n, pay) in cells.items():
            eta = market + sum(beta[j] for j in cols)
            before = sigmoid(eta)
            g0 = dict.fromkeys(cols, before * (1 - before))
            after, spread, g1 = 0.0, 0.0, dict.fromkeys(cols, 0.0)
            for size in range(len(off) + 1):
                for done in combinations(off, size):         # each action reaches its own share, independently
                    w = math.prod(s["levers"][x]["share"] if x in done else 1 - s["levers"][x]["share"] for x in off)
                    if not w:
                        continue
                    drop = [index[("sign", x)] for x in done if ("sign", x) in index]
                    p = sigmoid(eta - cause * sum(beta[j] for j in drop))
                    after += w * p
                    spread += w * p * (1 - p)
                    for j in cols:
                        g1[j] += w * p * (1 - p) * (1 - cause if j in drop else 1.0)
            lines.append((n, pay, dept, land, before, after, spread, g0, g1))
        return lines

    lines = run(c["cause"])

    def total(chosen) -> dict:
        exp0 = sum(x[0] * x[4] for x in chosen)
        exp1 = sum(x[0] * x[5] for x in chosen)
        g1, gd = [0.0] * k, [0.0] * k
        for n, _, _, _, _, _, _, a, b in chosen:
            for j in a:
                g1[j] += n * b[j]
                gd[j] += n * (a[j] - b[j])
        chance = sum(x[0] * x[6] for x in chosen)
        wide = Z80 * math.sqrt(quadratic(model["cov"], g1) + chance)
        move = Z80 * math.sqrt(max(0.0, quadratic(model["cov"], gd)))
        people = sum(x[0] for x in chosen)
        return {"people": people, "expected": exp1, "lo": max(0.0, exp1 - wide), "hi": min(float(people), exp1 + wide),
                "avoided": exp0 - exp1, "avoided_lo": exp0 - exp1 - move, "avoided_hi": exp0 - exp1 + move}

    saving = lambda ls: sum(x[1] * (x[4] - x[5]) for x in ls) * c["replacement"]
    out = total(lines)
    out["touched"] = touched
    out["cost"], out["saved"], out["net"], out["break_even"], out["break_even_replacement"] = None, None, None, None, None
    if known:
        out["cost"], out["saved"] = cost, saving(lines)
        out["net"] = out["saved"] - cost
        if cost > 0 and out["saved"] > 0:                # what replacing someone would have to cost, as a share of a year's pay
            out["break_even_replacement"] = cost / out["saved"] * c["replacement"]
        if cost > 0 and saving(run(1.0)) >= cost:
            lo, hi = 0.0, 1.0
            for _ in range(40):
                mid = (lo + hi) / 2
                lo, hi = (lo, mid) if saving(run(mid)) >= cost else (mid, hi)
            out["break_even"] = hi
    for at, dim in ((2, "department"), (3, "country")):
        out[dim] = []
        for g in sorted({x[at] for x in lines} - {""}):
            t = total([x for x in lines if x[at] == g])
            out[dim].append({"name": g, **t} if t["people"] >= SMALL_GROUP else {"name": g, "people": t["people"], "expected": None})
    out["other_exits"] = None
    gone = [r for r in rows if r["exit"] is not None and start <= r["exit"] <= end]
    avg = sum(1 for r in rows for d in ends if active_on(r, d)) / 12
    if avg:                                              # dismissals, contract ends and retirements, at last year's rate
        out["other_exits"] = sum(1 for r in gone if not r["voluntary"]) / avg * len(today)
    return out


def backtest(rows: list[dict], period_end: date) -> dict | None:
    """The forecast as it would have been made a year ago, against the resignations that followed. It needs the leavers of
    two years, so it is left out when the file's first leaver comes after the first two months of the earlier one."""
    start, ends = window(period_end)
    before = window(start - timedelta(days=1))
    left = [r["exit"] for r in rows if r["exit"] is not None and r["exit"] >= before[0]]
    if not left or min(left) > before[1][1]:
        return None
    then = start - timedelta(days=1)
    model = fit(rows, before[0], then, ends[-1])
    if not model:
        return None
    past = []
    for r in rows:
        if r["hire"] > then:
            continue
        out = r["exit"] is not None and r["exit"] > then
        q = {**r, "exit": None if out else r["exit"], "voluntary": r["voluntary"] and not out}
        if r.get("msp") is not None and q["exit"] is None:       # the months since promotion as they stood that day
            q["msp"] = r["msp"] - whole_months(then, min(r["exit"] or ends[-1], ends[-1]))
        past.append(q)
    f = outlook(past, then, model=model)
    real = sum(1 for r in rows if active_on(r, then) and r["voluntary"] and r["exit"] is not None and r["exit"] <= ends[-1])
    return {"made_on": then.isoformat(), "people": f["people"], "expected": f["expected"], "lo": f["lo"], "hi": f["hi"],
            "happened": real}


# ------------------------------------------------------------------ the sample file and the vectors

def variable_pay() -> dict[str, tuple[int, int]]:
    """Bonus and commission of Velatura's active employees, from the pay transparency kit's payroll extract."""
    data = PAYROLL.read_bytes()
    if hashlib.sha256(data).hexdigest() != PAYROLL_SHA256:
        raise SystemExit(f"{PAYROLL} is not the pinned copy")
    return {r["worker_id"].replace("W", "E"): (int(r["bonus"]), int(r["commission"]))
            for r in csv.DictReader(data.decode("utf-8").splitlines())}


def write_sample() -> int:
    """employees.csv with the year's bonus and commission, for the page's example. Leavers have none on file."""
    extra = variable_pay()
    with (DATA / "employees.csv").open(newline="", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    drop = {"exit_reason", "site", "age", "tenure_months", "performance_rating", "engagement_score"}   # the page never reads them
    fields = [k for k in rows[0] if k not in drop] + ["bonus_eur", "commission_eur"]
    with SAMPLE.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fields, lineterminator="\n", extrasaction="ignore")
        w.writeheader()
        for r in rows:
            bonus, commission = extra.get(r["employee_id"], ("", ""))
            w.writerow({**r, "bonus_eur": bonus, "commission_eur": commission})
    return len(rows)


def canonical_from_repo() -> list[dict]:
    extra, rows = variable_pay(), []
    for e in load_employees():
        v = extra.get(e["employee_id"])
        rows.append({"id": e["employee_id"], "hire": e["hire_dt"], "exit": e["exit_dt"],
                     "voluntary": e["exit_type"] == "Voluntary", "department": e["department"],
                     "country": e["country"], "level": e["job_level"], "fte": e["fte"], "gender": e["gender"],
                     "salary": e["base_salary_eur"], "variable": float(sum(v)) if v else None, "compa": e["compa_ratio"],
                     "msp": e["months_since_promotion"], "contract": "fixed" if e["contract_type"] == "Fixed-term" else "permanent",
                     "work_model": "onsite" if e["work_model"] == "Onsite" else "other"})
    return rows


def random_case(rng: random.Random, n: int) -> tuple[list[dict], date]:
    end = month_end(2026, rng.randint(1, 12))
    keep = {k: rng.random() < 0.75 for k in ("compa", "msp", "contract", "work_model", "gender", "salary", "country", "level", "fte", "variable")}
    depts = rng.sample(["Sales", "Ops", "Tech", "HR", "Finance", "Care"], rng.randint(1, 5))
    rows = []
    blank = lambda v: None if rng.random() < 0.02 else v          # a few cells are empty, as in real files
    for i in range(n):
        hire = end - timedelta(days=rng.randint(1, 3000))
        exit_ = None
        if rng.random() < 0.45:
            exit_ = hire + timedelta(days=rng.randint(1, 3200))
            exit_ = None if exit_ > end + timedelta(days=200) else exit_
        r = {"id": f"R{i:04d}", "hire": hire, "exit": exit_, "voluntary": exit_ is not None and rng.random() < 0.8,
             "department": rng.choice(depts)}
        draw = {"compa": lambda: blank(round(rng.uniform(0.78, 1.2), 3)), "msp": lambda: blank(rng.randint(0, 60)),
                "contract": lambda: rng.choice(["fixed", "permanent", "permanent"]), "work_model": lambda: blank(rng.choice(["onsite", "other", "other"])),
                "gender": lambda: rng.choice(["F", "M", "F", "M", None]), "salary": lambda: blank(round(rng.uniform(20000, 90000), 2)),
                "country": lambda: blank(rng.choice(["IT", "PL", "DE"])), "level": lambda: rng.choice(["L1", "L2", "L3"]),
                "fte": lambda: rng.choice([1.0, 1.0, 0.5, None]), "variable": lambda: rng.choice([0.0, None, round(rng.uniform(100, 9000), 2)])}
        for k, make in draw.items():
            if keep[k]:
                r[k] = make()
        rows.append(r)
    return rows, end


def random_scenario(rng: random.Random, rows: list[dict]) -> tuple[dict, dict]:
    lever = {"below_band": {"target": rng.choice([0.92, 0.95, 1.0])}, "no_promotion": {"raise": rng.choice([0.05, 0.08])},
             "fixed_term": {"each": rng.choice([0.0, 500.0])}, "first_year": {"each": 300.0}, "onsite": {"each": 0.0}}
    levers = {k: {"share": rng.choice([0.25, 0.5, 1.0]), **v} for k, v in lever.items() if rng.random() < 0.6}
    lands = sorted({r["country"] for r in rows if r.get("country")})
    return ({"department": rng.choice(["", "", rows[0]["department"]]), "country": rng.choice(["", *lands]),
             "market": rng.choice([0.8, 1.0, 1.25]), "levers": levers},
            {"replacement": rng.choice([0.2, 0.3, 0.4]), "oncost": rng.choice([0.0, 0.3]), "cause": rng.choice([0.25, 0.5, 1.0])})


CROSSES = (("department", "country"), ("department", "tenure"), ("country", "level"), ("contract", "gender"))
GROUPINGS = (("department",), ("country",), ("department", "level"))
EXAMPLES = (                                             # the three scenarios the page opens with
    {"levers": {"below_band": {"share": 1.0, "target": 0.95}}},
    {"levers": {"fixed_term": {"share": 0.5, "each": 0.0}, "no_promotion": {"share": 0.25, "raise": 0.05}}},
    {"market": 1.25},
)


def everything(rows: list[dict], end: date, scenarios: list[tuple[dict, dict]]) -> dict:
    return {"analyse": analyse(rows, end), "cross": [cross(rows, end, a, b) for a, b in CROSSES],
            "pay_groups": [pay_groups(rows, end, g) for g in GROUPINGS] + [pay_groups(rows, end, ("department",), "IT")],
            "outlook": [{"scenario": s, "costs": c, "result": outlook(rows, end, s, c)} for s, c in scenarios],
            "backtest": backtest(rows, end)}


def jsonable(rows: list[dict]) -> dict:
    """Rows as one header and lists of values: the same content in about half the bytes."""
    fields = list(rows[0])
    cell = lambda v: v.isoformat() if isinstance(v, date) else v
    return {"fields": fields, "values": [[cell(r.get(k)) for k in fields] for r in rows]}


def write_vectors() -> int:
    write_sample()
    rng, end = random.Random(2026), date(2026, 6, 30)
    cases = [{"name": "sample company", "source": "data/tool_sample.csv", "period_end": end.isoformat(),
              "result": everything(canonical_from_repo(), end, [({}, {}), *((s, {}) for s in EXAMPLES),
                                                                ({**EXAMPLES[0], "country": "PL"}, {"cause": 1.0})])}]
    for k in range(30):
        rows, end = random_case(rng, rng.choice([8, 60, 250, 500]))
        cases.append({"name": f"random {k + 1}", "rows": jsonable(rows), "period_end": end.isoformat(),
                      "result": everything(rows, end, [random_scenario(rng, rows) for _ in range(3)])})
    VECTORS.parent.mkdir(parents=True, exist_ok=True)
    VECTORS.write_text(json.dumps({"cases": cases}, sort_keys=True, separators=(",", ":")) + "\n", encoding="utf-8")
    return len(cases)


if __name__ == "__main__":
    print(f"     tests/fixtures/tool_vectors.json ({write_vectors()} cases)")
