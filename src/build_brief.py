"""
The one-page brief for the leadership team: deliverables/brief.html, every figure computed by the same functions as
the report, so the two cannot disagree.

Four decisions, the caveat each needs, and what the data cannot say yet. Built for A4; tools/render_brief.py renders
the PDF and refuses to write it if it runs past one page. Standard library only, like the rest of the pipeline.
"""

from __future__ import annotations

import html

import analysis_fairness
import analysis_pay_gap
import analysis_programme
import analysis_scenarios
import analysis_survival
import analysis_validation
from hrlib import REPLACEMENT_COST_RATE, ROOT, group_by, load_cases, load_employees, turnover_rate

OUT = ROOT / "deliverables" / "brief.html"
SITE = "https://d0m3n1c0x.github.io/hr-people-analytics/"
MONTHS = ["July", "August", "September", "October", "November", "December", "January", "February", "March", "April",
          "May", "June"]


def _eur(x: float) -> str:
    return f"€{x:,.0f}"


def _m(x: float) -> str:
    return f"€{x / 1e6:.1f}m"


def figures() -> dict:
    employees = load_employees()
    cases = load_cases()
    rates = {d: turnover_rate(rows) for d, rows in group_by(employees, "department").items()}
    worst = max(rates, key=rates.get)
    voluntary = [e for e in employees if e["is_voluntary_leaver"]]
    regretted = [e for e in voluntary if e["performance_rating"] >= 4]
    active = [e for e in employees if e["active"]]
    v = analysis_validation.evaluate()
    a = analysis_fairness.audit(v["scored"])
    flagged = [y for _, p, y in v["scored"] if p >= a["cut"]]
    cats = analysis_pay_gap.category_gaps(active)
    sla_month = [[] for _ in range(12)]
    for c in cases:
        sla_month[c["month"]].append(c["sla_met"])
    by_month = [sum(m) / len(m) for m in sla_month]
    low = by_month.index(min(by_month))
    prog = analysis_programme.evaluate("lasting")
    return {
        "turnover": turnover_rate(employees), "worst": worst, "worst_rate": rates[worst],
        "first_year": analysis_survival.first_year(), "voluntary": len(voluntary),
        "regretted_share": len(regretted) / len(voluntary),
        "cost": sum(e["base_salary_eur"] for e in voluntary) * REPLACEMENT_COST_RATE,
        "auc": v["pooled"]["model"]["auc"], "top10": v["pooled"]["model"]["top10"],
        "flag_stay": 1 - sum(flagged) / len(flagged),
        "gap": analysis_pay_gap.raw_gap(active), "adjusted": analysis_pay_gap.nested_models(active)[-1][1],
        "cats_over": sum(1 for c in cats if c[1] >= analysis_pay_gap.THRESHOLD), "cats": len(cats),
        "cats_sig": sum(1 for c in cats if c[1] >= analysis_pay_gap.THRESHOLD and c[3] < 0.05),
        "sla": sum(c["sla_met"] for c in cases) / len(cases), "sla_low": by_month[low], "sla_low_month": MONTHS[low],
        "did": prog["point"]["did"], "did_ci": prog["ci"]["did"], "headcount": len(active),
        "scenarios": [r for t in analysis_scenarios.TARGETS for r in analysis_scenarios.evaluate(t)],
    }


def build() -> str:
    f = figures()
    sc = f["scenarios"]
    keep = {"Everyone below band", "On a fixed-term contract", f"In {f['worst']}"}
    rows = "\n".join(
        f"<tr><td>{html.escape(r['segment'])}</td><td>{r['target']:.2f}</td><td>{r['people']:,}</td>"
        f"<td>{_eur(r['uplift'])}</td><td>{r['avoided']:.0f}</td><td>{r['payback']:.0%}</td>"
        f"<td><b>{r['break_even_rate']:.0%}</b></td></tr>"
        for r in sc if r["segment"] in keep)
    best92 = max((r for r in sc if r["target"] == 0.92), key=lambda r: r["payback"])
    lo, hi = f["did_ci"]

    page = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>People FY2026 brief</title>
<style>
@page {{ size: A4; margin: 10mm 12mm; }}
:root {{ --ink:#1d1d1f; --soft:#424245; --muted:#6e6e73; --line:#d2d2d7; --wash:#f5f5f7; --accent:#0066cc;
  --flag:#c4000f; --flagwash:#fdeceb; }}
* {{ box-sizing: border-box; }}
html {{ -webkit-print-color-adjust: exact; print-color-adjust: exact; }}
body {{ margin: 0 auto; max-width: 186mm; color: var(--ink); background: #fff;
  font: 9pt/1.34 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; }}
header {{ display: flex; justify-content: space-between; align-items: baseline; border-bottom: 2px solid var(--ink);
  padding-bottom: 2mm; margin-bottom: 3mm; }}
h1 {{ font-size: 16pt; margin: 0; letter-spacing: -.01em; }}
.meta {{ color: var(--muted); font-size: 8pt; text-align: right; }}
.kpis {{ display: grid; grid-template-columns: repeat(5, 1fr); gap: 2mm; margin-bottom: 2.4mm; }}
.kpi {{ background: var(--wash); border-radius: 2mm; padding: 2mm 2.5mm; }}
.kpi b {{ display: block; font-size: 13pt; letter-spacing: -.01em; }}
.kpi span {{ color: var(--soft); font-size: 7.6pt; }}
h2 {{ font-size: 10.5pt; margin: 2.6mm 0 1mm; display: flex; gap: 2mm; align-items: baseline; }}
h2 .no {{ background: var(--ink); color: #fff; border-radius: 50%; width: 5mm; height: 5mm; font-size: 8pt;
  display: inline-flex; align-items: center; justify-content: center; flex: none; }}
p {{ margin: 0 0 1.3mm; }}
.do {{ border-left: 3px solid var(--accent); padding-left: 2.5mm; }}
.flag {{ background: var(--flagwash); border-left: 3px solid var(--flag); padding: 1.6mm 2.5mm; border-radius: 0 2mm 2mm 0; }}
.cols {{ display: grid; grid-template-columns: 1fr 1fr; gap: 5mm; }}
table {{ border-collapse: collapse; width: 100%; font-size: 8.2pt; margin: .8mm 0 1.3mm; }}
th, td {{ padding: .5mm 1.2mm; border-bottom: 1px solid var(--line); text-align: right; }}
th:first-child, td:first-child {{ text-align: left; }}
th {{ color: var(--muted); font-weight: 600; font-size: 7.4pt; }}
.cant {{ background: var(--wash); border-radius: 2mm; padding: 1.6mm 3mm; margin-top: 2.4mm; }}
.cant ul {{ margin: .6mm 0 0; padding-left: 4mm; }}
footer {{ margin-top: 3mm; padding-top: 1.6mm; border-top: 1px solid var(--line); color: var(--muted); font-size: 7.2pt; }}
a {{ color: var(--accent); text-decoration: none; }}
</style>
</head>
<body>
<main>
<header>
  <h1>People FY2026: four decisions</h1>
  <div class="meta">July 2025 - June 2026 · {f["headcount"]:,} employees in Italy, Poland, Germany, Spain<br>For the leadership team</div>
</header>

<div class="kpis">
  <div class="kpi"><b>{f["turnover"]:.1f}%</b><span>voluntary turnover</span></div>
  <div class="kpi"><b>{100 * f["first_year"]:.0f} of 100</b><span>hires still here after a year</span></div>
  <div class="kpi"><b>{_m(f["cost"])}</b><span>replacement cost of {f["voluntary"]} resignations</span></div>
  <div class="kpi"><b>{f["gap"]:.1f}%</b><span>gender pay gap; {f["adjusted"]:.1f}% like for like</span></div>
  <div class="kpi"><b>{100 * f["sla"]:.1f}%</b><span>HR cases on time, target 90%</span></div>
</div>

<h2><span class="no">1</span>Retention: composition first, then the department</h2>
<p>{html.escape(f["worst"])} loses the most people ({f["worst_rate"]:.1f}%). With pay position, contract type and
tenure held constant most of its gap goes: it holds more of the people likely to leave anywhere. Not all of it, and
the data built in a direct effect the model cannot confirm at this size. The strongest warning sign is pay below 0.92
of band. {f["regretted_share"]:.0%} of resignations were people rated 4 or 5.</p>
<p class="do"><b>Decide:</b> act on the three signs - pay below band, fixed-term contracts, the first year - and keep
{html.escape(f["worst"])}'s workload and management under review. The first year is onboarding and managers, whatever the pay.</p>

<h2><span class="no">2</span>Pay below band: fund it as a pilot, not a policy</h2>
<table>
<thead><tr><th>Below band, and</th><th>Raised to</th><th>People</th><th>Cost a year</th><th>Exits avoided</th><th>Pays back at {REPLACEMENT_COST_RATE:.0%}</th><th>Break-even replacement cost</th></tr></thead>
<tbody>
{rows}
</tbody>
</table>
<p class="do"><b>Decide:</b> raising to 0.95 does not pay for itself on retention alone anywhere. Raising to 0.92 breaks
even if a replacement costs {best92["break_even_rate"]:.0%} of salary in the {best92["segment"].lower().removeprefix("on a ")}
group, though the model sees pay as a step at 0.92 and so flatters the smaller raise. Fund that group first, with a
random staggered start so the result can be measured, and ask finance which replacement cost to read the last column
against.</p>

<div class="cols">
<section>
<h2><span class="no">3</span>Pay transparency: the first report is due in 2027</h2>
<p>{f["gap"]:.1f}% headline, {f["adjusted"]:.1f}% for the same job: the gap is who holds senior roles.
<b>{f["cats_over"]} of {f["cats"]}</b> categories sit at or above the 5% trigger of Article 10, {f["cats_sig"]} beyond
chance.</p>
<p class="do"><b>Decide:</b> a documented, gender-neutral justification or a correction for each category before
the first report (by 7 June 2027); promotion decisions instrumented now.</p>
</section>
<section>
<h2><span class="no">4</span>The risk model: where to talk, never who</h2>
<p>On quarters it never saw, AUC {f["auc"]:.2f}; its top 10% of scores catches {f["top10"]:.0%} of resignations,
and {f["flag_stay"]:.0%} of the people it flags stay.</p>
<p class="do"><b>Decide:</b> team-level risk to HRBPs for stay conversations; no names or scores to managers; never
used for pay, promotion or contract decisions. It is a high-risk system under the AI Act.</p>
</section>
</div>

<div class="flag"><b>HR service breaks at the peak.</b> On-time cases fall to {100 * f["sla_low"]:.0f}% in
{f["sla_low_month"]}, when pay review and tax questions arrive together, and employees whose cases are reopened resign
more often in the months that follow. Flex capacity to the curve before adding headcount.</div>

<div class="cant"><b>What the data cannot say yet</b>
<ul>
<li>Whether a pay raise <i>causes</i> people to stay: the model is observational. The pilot is how to find out.</li>
<li>Whether retention programmes work, from the comparisons usually made: on a test panel, only a design with a
comparison group and a pre-period found the planted effect ({100 * f["did"]:+.0f}%, interval {100 * lo:+.0f}% to {100 * hi:+.0f}%).</li>
<li>Variable pay and benefits, where pay gaps are often widest: base pay only here.</li>
</ul></div>

<footer>Synthetic data, generated with a fixed seed. Full report, method and templates:
<a href="{SITE}">{SITE.removeprefix("https://")}</a> · github.com/D0M3N1C0X/hr-people-analytics. Not legal advice.</footer>
</main>
</body>
</html>
"""
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(page, encoding="utf-8")
    return page


if __name__ == "__main__":
    build()
