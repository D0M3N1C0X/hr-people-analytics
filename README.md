<a href="https://d0m3n1c0x.github.io/hr-people-analytics/"><img src="site-assets/cover.svg" alt="Why people leave, and when. 77 of 100 hires are still here after a year, 65 after three." width="100%"></a>

<p align="center">
  <a href="https://d0m3n1c0x.github.io/hr-people-analytics/"><b>Read the report</b></a> ·
  <a href="https://d0m3n1c0x.github.io/hr-people-analytics/tool/"><b>Try it on your own file</b></a> ·
  <a href="deliverables/brief.pdf">One-page brief</a> ·
  <a href="docs/model_card.md">Model card</a> ·
  <a href="deliverables/people_analytics.xlsx">The workbook</a> ·
  <a href="reports/findings.md">The report in Markdown</a> ·
  <a href="sql/">The SQL layer</a>
</p>

<p align="center"><sub>Runs on <b>Velatura</b>, the fictional company this portfolio's HR projects share: 4,000 people in Milan, Kraków, Munich and Barcelona, one employee file, one org chart (<a href="https://github.com/D0M3N1C0X/hr-people-analytics/tree/main/data#org---the-organisation-the-portfolio-shares">the register</a>). <a href="https://d0m3n1c0x.github.io/cases/one-organisation.html">Read them as one story</a>.</sub></p>

<p align="center">
  <a href="https://github.com/D0M3N1C0X/hr-people-analytics/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/D0M3N1C0X/hr-people-analytics/actions/workflows/ci.yml/badge.svg"></a>
  <img alt="Python 3.10+" src="https://img.shields.io/badge/python-3.10%2B-0071e3">
  <img alt="No dependencies" src="https://img.shields.io/badge/dependencies-none-5e5ce6">
  <img alt="MIT licence" src="https://img.shields.io/badge/licence-MIT-6e6e73">
</p>

<!-- portfolio-status:start · generated from d0m3n1c0x.github.io/map/portfolio.json by tools/map.py; edit there, not here -->
> **Status: synthetic demo.** The pipeline rebuilds from its seed and 121 workbook figures match Python. Its results describe a generated workforce, not a real employer. Last checked: 21 December 2026.
<!-- portfolio-status:end -->

## Why this matters

Three questions every People function has to answer with numbers: *why are people leaving, is our pay defensible,
and is the HR service actually working.* They are answered here end to end on a 4,000-employee European
organisation, as an HR analytics team would hand them to leadership: data model, SQL warehouse, statistics, charts
and a written report with costed recommendations. The same organisation feeds the pay transparency kit, the
equal-value pay ranges and the workforce cost model in this portfolio.

> **The data is synthetic**, generated with a fixed seed by [`src/generate_data.py`](src/generate_data.py).
> No real employee data is used anywhere; section 5 of the report sets it against Eurostat's
> published statistics for the same four countries. The methods, the metric definitions and the way the
> findings are argued are what this repository is for.

---

## The headline findings

| | |
|---|---|
| **Voluntary turnover is 13.6%**, but it is not spread evenly — Customer Service runs at 16.8% and produces 36% of all exits on 30% of the workforce. | Employees paid **below 0.92 compa-ratio have 3.53x the odds of resigning**, holding contract type, tenure, engagement and department constant: in the model, about **28% a year against 10%** without the gap. The generator plants the step at 0.92 (2.34 times the monthly odds directly, more through lower engagement), so the threshold is known here; on real data it has to be found. |
| **The gender pay gap is 15.4% unadjusted and 1.6% like-for-like** (planted: 2.1%). On the log-pay model, whose raw gap is 13.9%, 88% of it is explained by job level, and explained is not justified: the same organisation holds women back at the step into management. | **10 of 27 worker categories** cross the modelled 5% pay-gap screen. The dataset does not model employer justification or remedy within six months, so it cannot establish that a joint pay assessment is required. |
| **SLA attainment is 76.4% against a 90% target**, and it collapses to 53% in January — the correlation between monthly volume and attainment is **r = −0.91**. | Cases that miss SLA **and** get reopened average **2.27 CSAT** against **4.69** for a clean resolution — and those reopened cases predict resignations nine months later: a warning sign, not a lever, since in the generator they share a cause with resigning and change nobody's odds. |
| **Tested on quarters it never saw, the attrition model keeps an AUC of 0.75** (0.72-0.79), and its top 10% of scores catches **38%** of the next quarter's resignations. | Counting the same eight warning signs gets **0.72**; the generator's own truth, latent traits included, gets **0.80**. The model closes **84%** of the gap between chance and that ceiling. |
| **The fairness audit finds the model's real flaw:** it over-reads Germany, **3.6%** predicted against **2.2%** resigning, **2.9** standard errors out, because country is not an input. | Of flagged people, **88%** stay. The [model card](docs/model_card.md) answers, as the provider, the 14 questions the [AI Act register](https://github.com/D0M3N1C0X/ai-act-hr-readiness-kit) asks of this high-risk system. |
| **Overall, women are promoted at 1.06 times the rate of men, and it hides a broken rung.** On simulated promotion rounds with the answer planted (0.70 at the step into management, 1 elsewhere), the model puts women at 0.80 at L3 and 1.04 elsewhere. | **Three rounds are often too few:** over 200 redraws the method centres on 0.70 but detects the gap at the 5% level in only 83% of them. Projected forward, women reach 48% of management in 17 years as things are, 11 if the promotion step is fixed. |
| **A retention programme that worked can look like it barely did.** On a simulated panel with a planted 25% cut, comparing enrolled teams with the others afterwards gives **−7%**, and **+11%** on average over 200 organisations: managers enrolled the teams losing most. | **The difference in differences recovers −25%** (90% interval −41% to −6%); a placebo dated before the programme finds nothing, and the [event study](reports/findings.md#4-did-the-retention-programme-work) shows when the same method would be fooled. |
| **On real pay the same split runs the other way.** Rebuilt from Eurostat's 2022 earnings survey, Italy's raw gap is **3.9%**, but pay inside the same occupation group differs by **12.6** points: women work in better-paid occupations. Only Germany looks like this organisation. | **A small headline gap is not a clean bill of health.** Women are **36%** of this organisation's management against 29% of managers in Italy and 30% in Germany, where the share has barely moved since 2011 ([section 5](reports/findings.md#5-against-the-real-labour-market)). |

## For the people who will use it

| If you are | Start with |
|---|---|
| An HR director with five minutes | [The one-page brief](deliverables/brief.pdf): four decisions - retention, pay below band, pay transparency, the risk model - with the caveat each needs and what the data cannot say yet. Rebuilt from the same functions as the report on every run; printable on A4 |
| A reward lead deciding what to fund | [Which pay correction pays back?](reports/findings.md#which-pay-correction-pays-back): by segment and target, the break-even replacement cost, and a sensitivity grid on the two assumptions it rests on. Raising everyone to 0.95 of band returns about half its cost; no correction is certain on retention alone, so each is a pilot |
| An HRBP running the quarter | [The playbook](docs/playbook.md): the quarter week by week, how to read each result, the questions leaders ask, eight pitfalls |
| A people analytics colleague | [The methodology](docs/methodology.md): every choice, the alternative rejected, and the limits |
| Putting it into practice | [Templates in English and Italian](templates/): HRIS data request, quarterly people review record, a stay-conversation guide for managers, and a pay-correction pilot plan with a power check |

![Voluntary turnover by department](reports/figures/01_turnover_by_department.svg)

![What predicts a voluntary exit](reports/figures/03_turnover_drivers.svg)

---

## What this project demonstrates

| HR domain | Analytics | Engineering |
|---|---|---|
| Turnover metrics defined properly (average headcount, voluntary vs involuntary, regretted attrition) | Logistic regression with a feature window / outcome window split to avoid look-ahead bias | Zero dependencies — stdlib Python only, runs anywhere |
| Cost of attrition with stated, changeable assumptions | Survival-style hazard on person-months at risk, not end-of-period headcount | Deterministic pipeline: same seed, same numbers, verified in CI |
| EU Pay Transparency Directive (2023/970): Art. 9 reporting items, Art. 10 joint pay assessment trigger | Nested OLS on log salary to separate structural from like-for-like pay gaps | SQL warehouse (SQLite) with CTEs, window functions and a view |
| HR service-desk operations: SLA, FCR, reopen rate, CSAT, deflection and capacity planning | Welch tests and p-values reported, small samples flagged rather than spun | Charts generated as SVG from scratch — no plotting library |
| Recommendations written for a leadership audience, not a technical one | Statistics implemented from first principles in [`src/statsx.py`](src/statsx.py) | Every figure and number in the report is reproduced by one command |
| Retention as a workforce-planning curve: how many of a hundred hires are still here after one, two, three years | Survival analysis from scratch: Kaplan-Meier with delayed entry, log-rank, Cox with Breslow ties, a time-varying effect | Cox fitted in one backward pass over the risk sets, tested against the log-rank identity |
| What a risk score may and may not be used for, written as the AI Act's instructions for use | Out-of-time validation: AUC with intervals, capture, calibration, a checklist baseline and the data's own ceiling | The ceiling rebuilt from the generator in memory, so the benchmark cannot drift from the data |
| The core figures as an Excel workbook an HR team can audit cell by cell | Turnover, warning signs and the Article 9 and 10 pay figures as live formulas | 121 figures reconciled with Python through [excel-twin](https://github.com/D0M3N1C0X/excel-twin), recalculated by LibreOffice in CI |
| A tool an HR team can run on its own export: teams, never lists of names | The same definitions in JavaScript, checked against Python on 14,334 values in 31 datasets | Runs in the browser on the user's file, nothing uploaded; English and Italian |
| Fairness by sex, age, country and working time, and what an audit cannot see | Calibration by group with the gap in standard errors; catch and false-flag rates at one cut | The model card is generated from the same code, so it cannot quote a stale number |

---

## Try it on your own file

**[The retention check](https://d0m3n1c0x.github.io/hr-people-analytics/tool/)** runs the same analysis on
any HRIS export, in the browser, in English and Italian. Hire date, leaving date and department are enough to
start; country, contract, promotion, base pay and variable pay each open more of it.

| Section | What it answers |
|---|---|
| Overview | Turnover by department and country, and how many hires are still there after one, two and three years (delayed entry, as above) |
| Two at a time | Turnover by any two of department, country, level, contract, work model, sex and tenure: which combinations lose more people than the two explain on their own |
| Signs | What goes with resigning, and where the signs pile up |
| Pay gap | Women and men on base, variable and total pay, overall and inside each group of comparable work |
| Next 12 months | The resignations to expect, with a range, and what changes if the job market moves or the company acts on pay, promotion, contracts, onboarding or remote work; what it costs and when it pays for itself |
| Documents | A Word note, an Excel workbook and an encrypted working file to pick up again next quarter |

What it does not do is by design: it never lists or scores a person, it hides groups under five, and it reads no
engagement scores. The file stays on the computer, and the page works offline. How much of a link is cause is the
user's assumption, on screen, not a claim of the tool.

Its engine, [`web/engine.js`](web/engine.js), is checked on every change against
[`src/tool_reference.py`](src/tool_reference.py): 14,334 values in 31 datasets. The forecast is tested
[in the report](reports/findings.md) against a thousand simulated years of the organisation that generated the data.

## The workbook

[`deliverables/people_analytics.xlsx`](deliverables/people_analytics.xlsx) holds the report's core figures
as live formulas over the 4,000 employee rows, for anyone who would rather audit a number by clicking on
it: voluntary turnover by department from twelve month-end headcounts, the warning signs the attrition
model is built on (who had each, who resigned), the Article 9 pay-gap items and the 36 department x level
categories with the Article 10 rules. Its Reconciliation sheet sets each of 121 figures against the value
Python computed, and CI recalculates the file with LibreOffice and fails if one disagrees, through
[excel-twin](https://github.com/D0M3N1C0X/excel-twin), the same check the rest of the portfolio uses.

The pipeline stays standard-library only; the workbook's builder is the one place with packages:

```bash
pip install -r tools/requirements.txt
python3 tools/build_workbook.py
excel-twin recalc deliverables/people_analytics.xlsx build/ && excel-twin check build/people_analytics.xlsx
```

## Run it

```bash
python3 src/run_all.py
```

That regenerates the data, rebuilds the SQLite warehouse, runs the four analyses and the
out-of-time test, the fairness audit and the survival analysis, writes 21 charts and assembles [`reports/findings.md`](reports/findings.md) plus a self-contained
[`reports/findings.html`](reports/findings.html) with every chart inlined. It takes a few
seconds and needs **no packages installed** — Python 3.10 or newer and nothing else.

```bash
python3 src/run_sql.py
```

runs the SQL layer against `data/hr.db` and prints the results as tables.

```bash
python3 -m unittest discover -s tests
node tests/js/check_engine.mjs
```

run the tests, also with no packages installed: the second checks the browser tool against Python.

```bash
npm ci && npx playwright install chromium
python3 tools/build_site.py
npm run test:e2e
```

builds the site as it is published and uses the tool as a person would, on a computer and on a phone.

---

## What's inside

```
├── src/
│   ├── generate_data.py          synthetic HR data with documented, planted effects
│   ├── hrlib.py                  shared loading + HR metric definitions
│   ├── statsx.py                 OLS, logistic regression, Welch test - pure stdlib
│   ├── viz.py                    small SVG charting library
│   ├── build_db.py               CSV -> SQLite warehouse
│   ├── run_sql.py                runs the sql/ queries and prints results
│   ├── analysis_attrition.py     module 1
│   ├── analysis_pay_gap.py       module 2
│   ├── analysis_service_desk.py  module 3
│   ├── analysis_validation.py    module 1b: the attrition model on quarters it never saw
│   ├── analysis_fairness.py      module 1c: who the model reads right and who it does not
│   ├── analysis_survival.py      module 1d: how long people stay, on tenure time
│   ├── analysis_outlook.py       the tool's 12-month forecast, against the generator's own future
│   ├── analysis_programme.py     module 4: did a retention programme work? four answers against a planted truth
│   ├── build_model_card.py       docs/model_card.md, from the same numbers
│   ├── tool_reference.py         the browser tool's calculations, and the cases it is checked on
│   ├── build_report_html.py      findings.md -> one self-contained HTML file
│   └── run_all.py                the whole pipeline, one command
├── sql/                          analysis queries: CTEs, window functions, cross-table joins
├── data/                         generated CSVs + data dictionary
└── reports/
    ├── findings.md               the written report
    ├── findings.html             the same report as one shareable file
    └── figures/                  21 SVG charts
docs/
    └── model_card.md             instructions for use, in the AI Act register's order
web/                              the retention check: engine.js (calculations), ws/ (one file a section), text.js (EN, IT)
tests/js/check_engine.mjs         recomputes every Python case in JavaScript
tests/e2e/                        the tool used as a person would (Playwright)
tools/build_site.py               assembles the published site
tools/build_workbook.py           the Excel twin (openpyxl and excel-twin: the only packages, and only here)
deliverables/people_analytics.xlsx  121 figures as formulas, reconciled with Python
```

---

## The four modules

### 1. Attrition & retention

Where the losses are, when in the lifecycle they happen, what predicts them, and what they cost.
The driver model is fitted on a **feature window** (Jul–Sep 2025) with the outcome measured in
the **following nine months**, so predictors are always observed before the exit they predict and
every employee carries the same exposure.

![Voluntary exit rate by tenure](reports/figures/02_turnover_by_tenure.svg)

The risk curve is not a straight line down: 27.9% annualised in the first year, 6.0% for people
between one and two years, then rising again as promotion stagnation sets in. Two different
problems, two different fixes.

The model also tempers the department story: once pay position, contract type and tenure are
controlled for, the Customer Service term falls to 1.32 and stops being significant. Composition
explains part of the gap, not all of it: the generator gives the department a direct effect of 1.57,
which one year at this size cannot separate from noise. The report puts the generator's own effect
beside every odds ratio, so the reader can see which factors the model reads right, and that a
reopened HR case predicts resignations without causing any.

**Does it predict, or only explain?** A model read on the people it was fitted to always looks
good. So the same eight terms are fitted once on the quarter from 1 October 2025 and scored on the
next two quarters, people and months the model never saw, with every predictor frozen on the
scoring date. Out of sample the AUC is 0.75 against 0.77 in sample, the probabilities hold (3.6%
predicted, 3.3% observed, calibration slope 0.96), and flagging the top 10% catches 38% of the
next quarter's resignations. Two reference points keep that honest: a checklist that just counts
the eight warning signs reaches 0.72, so most of the value is in knowing which signs to watch; and
the generator's own hazard, which knows a latent trait no HRIS holds, reaches 0.80, the most any
model built on this data could get.

![Resignations caught next quarter, by share of staff flagged](reports/figures/14_out_of_time_gains.svg)

Even the best tenth of scores misses most resignations, and most people it flags stay. A score
like this can decide where a manager's next stay conversation goes, never anything about the
person scored.

**Is it fair, and may it be used at all?** In the [AI Act register](https://github.com/D0M3N1C0X/ai-act-hr-readiness-kit)
built for the same organisation, this model is system S07: high-risk, and built in-house, so the
employer is its provider. Its [model card](docs/model_card.md) answers, as a provider would, the
questions the register sends every supplier: accuracy, performance by group, oversight, logs,
explanations, what counts as a significant change. The audit behind it breaks the unseen quarters
down by sex, age, country and working time. It finds the model's real flaw: country of work is not
an input, so Germany is over-read (3.6% predicted, 2.2% resigning) and Poland under-read. Fixing it
is version 1.1, and adding an input is a significant change under the AI Act, so the provider's
duties have to be in place first. The card also rules out pay, counter-offers, promotion and
dismissal as uses, and flags the engagement input: an individual survey score breaks the
confidentiality most surveys promise.

![Predicted against observed resignations, by group](reports/figures/16_fairness_calibration.svg)

**How long do people stay?** A workforce plan needs the curve, not the odds: of a hundred people
hired, how many are still here after one, two, three years. Survival analysis on tenure time answers
it: 77% after a year, 65% after three. The data covers twelve calendar months, so someone hired in
2019 only enters observation with six years of tenure; counting everyone from their first day would
say 94% survive the first year, crediting the organisation with every early leaver it never saw.
Over the first three years, people paid below 0.92 of band stay 22.4 months on average against 31.3
for the rest, and a Cox model puts the pay effect at 3.10 times the resignation hazard, the same in
the first year as after it.

![Still here, by months of tenure](reports/figures/17_survival_by_pay.svg)

### 2. Pay equity, EU Pay Transparency Directive

Directive (EU) 2023/970 had to be transposed by **7 June 2026**; employers of this size report
by **7 June 2027 and every year thereafter** (Art. 9(2)), on the preceding calendar year.
This analysis runs on a snapshot of active employees at 30 June 2026 — the shape of the
exercise, not a statutory submission, and not legal advice. The module produces
the Article 9 reporting items and identifies the categories that would trip the Article 10
5% joint-pay-assessment trigger.

![What is left of the pay gap as controls are added](reports/figures/07_pay_gap_decomposition.svg)

Adding controls one block at a time is the point: on the log-pay model, 13.9% raw (15.4% on
arithmetic means), 3.8% once job level is held constant, 1.6% fully adjusted. The remediation bill for the residual gap is small. Changing who
gets promoted — women are 38% of the top pay quartile and 60% of the bottom one — is the work
that actually moves the headline number.

**Who gets promoted, and how long until the top reflects the workforce?** The organisation's people run through
three simulated promotion rounds with a broken rung planted: women at L3 promoted into management at 0.70 times the
odds of comparable men. The overall rate hides it (women 1.06 times men, because more of them sit at the levels where
promotion is common); a discrete-time logit with its own term for the step finds 0.80, and 200 redraws show the
method is unbiased but that three rounds detect the gap only 83% of the time. A Markov projection of the real
workforce then answers the board's question: as things are, women reach 48% of management in 17 years; fixing the
step, in 11.

![Women in management, years from now](reports/figures/18_promotion_pipeline.svg)

### 3. HR service-desk performance

28,470 cases over twelve months: volume, seasonality, SLA, first-contact resolution, reopens
and CSAT, ending in three costed recommendations.

![SLA attainment by month](reports/figures/10_sla_by_month.svg)

Capacity is flat, demand is not. The desk misses its promise precisely in the months when the
questions are about pay, tax and contracts.

### 4. Did the retention programme work?

The question every programme meets a year later, asked of a panel where the answer is known: the organisation's
own teams, resignations simulated for two years with a planted 25% cut from a coaching programme that managers
opted their teams into, while the market raised resignations for everyone. After-only comparisons, before-and-after
and difference in differences, each with a bootstrap interval over teams; a placebo and an event study to check the
comparison; and 200 organisations drawn the same way, to show which methods are wrong by design and which only
unlucky. The lesson for a real programme: plan the comparison before the start, ideally a staggered rollout drawn
at random.

![Event study](reports/figures/programme_event_study.svg)

---

## The SQL layer

Every headline number can also be produced in SQL — the same analysis in the language most HR
data lives in. From [`sql/03_service_desk.sql`](sql/03_service_desk.sql), the cross-table
question that links the two datasets:

```sql
WITH case_history AS (
    SELECT employee_id, SUM(reopened) AS reopened_cases
    FROM hr_cases
    WHERE created_date < '2025-10-01'          -- feature window only, no look-ahead
    GROUP BY employee_id
)
SELECT CASE WHEN COALESCE(h.reopened_cases, 0) = 0 THEN 'no reopened case'
            ELSE 'reopened case' END                                    AS service_experience,
       COUNT(*)                                                         AS employees,
       ROUND(100.0 * SUM(CASE WHEN e.exit_type = 'Voluntary'
                               AND e.exit_date >= '2025-10-01'
                              THEN 1 ELSE 0 END) / COUNT(*), 1)         AS exit_pct
FROM employees e
LEFT JOIN case_history h ON h.employee_id = e.employee_id
WHERE e.hire_date < '2025-10-01'
  AND (e.exit_date IS NULL OR e.exit_date >= '2025-10-01')
GROUP BY service_experience;
```

The queries cover recursive CTEs for the month series, `NTILE(4)` for pay quartiles, running
totals for Pareto analysis, `RANK()` for department risk and moving averages for case volume.

---

## Method notes

- **Turnover** is exits over the period divided by *average* headcount, not closing headcount,
  and voluntary is reported separately from involuntary.
- **Tenure risk** uses person-months at risk as the denominator, so employees who move between
  tenure bands during the year are counted where they actually were.
- **Odds ratios describe association, not causation.** They rank risk and point at where to
  look; the report says so wherever a number could be read as a promise.
- **Assumptions are stated and centralised**: replacement cost at 30% of annual salary, 40
  minutes of agent handling effort per case, 1,600 productive hours per FTE. Change them in
  `src/hrlib.py` or `src/analysis_service_desk.py` and every dependent number updates.
- **Small samples are flagged, not spun.** Pay-gap categories under ~50 employees carry wide
  intervals and are labelled as such in the report.
- **What an intervention is worth comes from the model's own predictions.** For each employee below
  band, the predicted chance of resigning with the gap and without it, everything else held equal.
  An odds ratio is not a risk ratio once exits are common, so it is not applied to a base rate.
- **The statistics are tested against closed forms**: a logit with one binary predictor must return
  the log odds ratio of its 2×2 table and that ratio's standard error; OLS must match the simple
  regression formula. Tests also check that every headline figure in this README is in the report.

**Correction, 8 October 2026.** The intervention used to multiply the company-wide exit rate by
(1 − 1/OR), which treats an odds ratio as a risk ratio and applies the wrong base rate. Computed from
the model's predictions it avoids about 128 resignations a year, not 69, and recovers 52% of the
uplift bill, not 28%. The conclusion stands: a blanket uplift does not pay for itself.

Full write-up of methods and limits at the end of [`reports/findings.md`](reports/findings.md).

## Data

Two linked tables — 4,000 employees and 28,470 HR cases over the twelve months to 30 June 2026.
Column-by-column definitions, and an honest list of the effects deliberately planted in the
generator, are in [`data/README.md`](data/README.md).

<!-- portfolio-map:start · generated from d0m3n1c0x.github.io/map/portfolio.json by tools/map.py; edit there, not here -->
## Part of one system

<a href="https://d0m3n1c0x.github.io/map/#map-hr-people-analytics"><picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://d0m3n1c0x.github.io/map/img/hr-people-analytics-dark.svg">
  <img alt="Map of the portfolio with hr-people-analytics highlighted: takes from excel-twin; gives to pay-transparency-readiness-kit, equal-value-pay-ranges, workforce-cost-model, strategic-workforce-plan, recruiting-funnel-analytics, ai-act-hr-readiness-kit, engagement-survey-analytics, retention-uplift, job-architecture-and-levelling." src="https://d0m3n1c0x.github.io/map/img/hr-people-analytics-light.svg" width="100%">
</picture></a>

**On its own:** A complete people analytics study: attrition drivers, a model tested on quarters it never saw (AUC 0.75), a retention programme evaluated with difference in differences, and a SQL layer.
**In the system:** It creates the organisation the rest of the portfolio works on: its employee file is the starting point of seven other repositories.

| | |
|---|---|
| **Takes from** | [excel-twin](https://github.com/D0M3N1C0X/excel-twin) (the check that every Excel figure matches Python) |
| **Gives to** | [pay-transparency-readiness-kit](https://github.com/D0M3N1C0X/pay-transparency-readiness-kit) (employee file) · [equal-value-pay-ranges](https://github.com/D0M3N1C0X/equal-value-pay-ranges) (employee file) · [workforce-cost-model](https://github.com/D0M3N1C0X/workforce-cost-model) (employee file) · [strategic-workforce-plan](https://github.com/D0M3N1C0X/strategic-workforce-plan) (employee file) · [recruiting-funnel-analytics](https://github.com/D0M3N1C0X/recruiting-funnel-analytics) (employee file) · [ai-act-hr-readiness-kit](https://github.com/D0M3N1C0X/ai-act-hr-readiness-kit) (attrition model to classify) · [engagement-survey-analytics](https://github.com/D0M3N1C0X/engagement-survey-analytics) (employee file and org chart) · [retention-uplift](https://github.com/D0M3N1C0X/retention-uplift) (employee file) · [job-architecture-and-levelling](https://github.com/D0M3N1C0X/job-architecture-and-levelling) (employee file) |

[See the whole map →](https://d0m3n1c0x.github.io/map/) · every arrow checked against the code
<!-- portfolio-map:end -->

## About

Built by **Domenico Perroni** — HR advisory, people analytics and media education, based in Kraków.
[GitHub profile](https://github.com/D0M3N1C0X) · [LinkedIn](https://www.linkedin.com/in/domenico-perroni)

MIT licensed. Reuse anything here.
