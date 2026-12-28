# Methodology

Every number in [the report](../reports/findings.md) comes from the code in `src/`. This note is for the people
analytics colleague who wants to know *why* each number is computed the way it is: the choice, the alternative that
was considered and rejected, and where the result stops being trustworthy. The report's own "Method, assumptions and
limits" section gives the formulas; this gives the reasoning.

## 1. Turnover: the definitions that decide the answer

| Choice | Why | Alternative rejected |
|---|---|---|
| Exits over **average** headcount | Closing headcount moves with hiring: a team that doubled in the year would show half the turnover it really had | Exits over opening or closing headcount, as many HRIS dashboards show |
| Voluntary and involuntary **reported apart** | Management can act on resignations; dismissals and contract ends are its own decisions. Mixing them hides the number that matters | One "attrition" figure |
| **Regretted** = voluntary leaver rated 4 or 5 | It is the share of the loss that costs most to replace and is hardest to fill | Manager-flagged regret: subjective and rarely recorded consistently |
| Tenure curve on **person-months at risk** | Someone who moved from the 6-11 month band to the 1-2 year band during the year is counted where they were each month | Leavers by tenure over headcount by tenure at year end: misattributes everyone who changed band |

## 2. The driver model ([src/analysis_attrition.py](../src/analysis_attrition.py))

**Logistic regression on a feature window and an outcome window.** Predictors are frozen on 1 October 2025; the
outcome is a resignation in the following nine months. Everyone in the sample carries the same exposure, and no
predictor is measured after the exit it predicts.

*The alternative most often seen* is a model fitted on everyone in the HRIS at year end with "left in the year" as
the outcome. It leaks: engagement, rating and promotion history recorded *after* someone decided to leave are partly
caused by the decision. The odds ratios look stronger and the model fails in use.

**Eight binary terms, not a long list of continuous ones.** Each term is something HR can act on and a manager can
understand ("paid below 0.92 of band"). The cost is that the model sees pay as a step at 0.92 rather than a slope;
the pay-correction scenarios in section 1 of the report show where that matters (it makes a raise to exactly 0.92 look as good as a raise to 0.95)
and says so.

**The department term is the department the descriptive analysis pointed at**, chosen before the model is fitted.
That makes the composition question a test rather than a story told afterwards: if Customer Service kept a
significant term with pay, contract and tenure held constant, the report would say so, and the code has that sentence
ready. A term that loses significance is not a term that is zero, so the report sets each odds ratio beside the
generator's own direct effect: here the department keeps one (1.57) that the model, at 1.32 with p = 0.052, cannot
confirm, and a reopened HR case predicts resignations without having any effect at all.

**Odds ratios are not risk ratios.** With a 28% base rate, an odds ratio of 3.53 is not "3.5 times as likely". The
intervention and the scenarios therefore use the model's own predicted probabilities with the pay term switched on
and off, never 1 - 1/OR. A test (`tests/test_findings.py`) fails if the README calls an odds ratio a risk.

## 3. Validation ([src/analysis_validation.py](../src/analysis_validation.py))

**Out of time, not out of sample.** The model is fitted once on the quarter starting 1 October 2025 and scored at the
start of the next two quarters, with predictors frozen on the scoring date. A random train-test split would put the
same people and the same months on both sides and overstate how well the model warns *in advance*, which is the only
thing it is for.

| Measure | Why it is shown |
|---|---|
| AUC with a Hanley-McNeil interval | Ranking: does a resigner outrank a stayer? |
| Share of resignations caught in the top 10% | What a HRBP with time for one conversation in ten actually gets |
| Calibration slope and predicted against observed | Whether a probability can be read as a probability |
| **A count of the same eight signs, unweighted** | The honest baseline: what HR could do with a checklist. The model beats it by 0.03 of AUC |
| **The generator's own hazard** | The ceiling no HRIS model can pass. Possible only on synthetic data, and the reason to use it |

**Limit.** Pay position, engagement and rating are single values per person here; in a real HRIS each must be taken
as it stood on the scoring date, or the test leaks the same way the year-end model does.

## 4. Fairness of the model ([src/analysis_fairness.py](../src/analysis_fairness.py))

Calibration and capture by sex, age band, country and working time, at one company-wide cut. The choice of *one*
cut matters: per-group thresholds would equalise flag rates by construction and hide the difference the audit
exists to show. The gap between predicted and observed is expressed in standard errors (from the sum of p(1 - p)
over the group) so that a large miss on 20 resignations is not mistaken for a finding.

What the audit found - Germany over-read by 62%, 2.9 standard errors out, because country is not an input - is the
kind of flaw that only a group breakdown shows: the model is calibrated overall.

**Limit.** Disability, origin and other characteristics are not in the data and should not be added to test the
model; the impact assessment asks the people concerned instead.

## 5. Survival ([src/analysis_survival.py](../src/analysis_survival.py))

**Tenure as the time axis, with delayed entry.** Someone hired in 2019 enters observation on 1 July 2025 with six
years behind them and counts only from then. Counting everyone from their first day would put first-year retention
at 94% instead of 77%: it credits the organisation with every early leaver who left before the data begins.

Kaplan-Meier for the curves, log-rank for two-group comparisons, Cox proportional hazards for the adjusted effects;
the pay effect is tested for change after the first year by splitting tenure at twelve months. *Alternative:*
annual retention cohorts. Simpler, but each cohort needs a full year of follow-up and the most recent hires, the ones
a plan cares about most, drop out.

## 6. Pay equity ([src/analysis_pay_gap.py](../src/analysis_pay_gap.py))

**Headline gaps as Article 9 of Directive (EU) 2023/970 defines them** (mean and median, men as reference), then OLS
on log salary with controls added in blocks - level, department, country and tenure - to separate the structural gap
from the like-for-like one.

**Never report the adjusted gap alone.** If women are under-represented in senior jobs, controlling for level
explains away exactly the gap the organisation most needs to close. The report leads with 15.4% and explains how
much of it is structure.

**Categories for Article 10** are department × level, with floors of 30 employees and 8 per gender. Too granular and
the report is noise; too coarse and it hides real gaps. The p-value is shown next to every category so that a 14%
gap on 66 people is read differently from a 5% gap on 40.

**Limit.** Base pay only; complementary and variable components are where the widest gaps often sit and are not
modelled.

## 7. Promotions and the pipeline ([src/analysis_promotion.py](../src/analysis_promotion.py))

| Choice | Why | Alternative considered |
|---|---|---|
| A discrete-time hazard model: one row per person per promotion round, logit on level, rating, two years in level, part-time and gender | Promotion is an event that can happen each round to anyone still at risk; person-rounds handle people who join, leave or move up mid-history without losing them | A logit on "ever promoted": it confuses time at risk with chance and favours long tenure |
| Its own gender term at the step into management, next to one for every other step | A broken rung is a gap at one step; a single gender term averages it with steps where there is none | Gender by every level: honest but six terms on small cells; the step is named in advance because it is where the research finds it |
| Fitted on the distinct covariate rows with their counts | Exactly the same estimates as the row-by-row logit (tested), fast enough for 200 redraws | statsx.logistic_regression on 10,000 rows: same numbers, a hundred times slower |
| 200 redraws of the three rounds | One panel can miss a real gap; the redraws show the method's bias (none) and its power (how often three rounds prove it) | A power formula: it needs the covariate mix the redraws use directly |
| A Markov projection with headcount per level fixed and promotions capped by openings | Organisations promote into vacancies; without the cap, promotion rates above openings inflate the levels above | Promotion rates applied uncapped: the first version did this, and the projection removed people from management to keep headcount, which no organisation does |

**Limits.** The rounds are simulated around the real workforce; the projection holds today's exit rates and hiring
mix, ignores that fixing the rung would change who stays, and treats the rating as fair. On real data, check the
rating for a gender gap first: a promotion model that controls for a biased rating hides the bias inside it.

## 8. Service desk ([src/analysis_service_desk.py](../src/analysis_service_desk.py))

Volume against attainment by month (r = -0.91), the category Pareto, and CSAT by outcome. The two CSAT penalties
(missed SLA, reopened case) overlap heavily and are measured against different baselines, so the report does not add
them; it gives the floor instead (both: 2.27, clean resolution: 4.69). The deflection estimate is a stated lever
(25% of two categories, 40 minutes a case, 1,600 hours an FTE), changeable in one place.

## 9. Which pay correction pays back? ([src/analysis_scenarios.py](../src/analysis_scenarios.py))

For each segment of below-band employees and two targets (0.92 and 0.95 of band mid-point): the annual uplift, the
resignations the model expects it to avoid, and the **break-even replacement cost**, the share of salary a
replacement would have to cost for the uplift to pay for itself. A sensitivity grid moves the two assumptions the
answer rests on: replacement cost at 20%, 30% and 40%, and the pay effect at the bounds of its 95% interval.

*Why break-even rather than ROI.* The replacement cost rate is the least certain number in the chain, and every
finance director will have their own. Reporting the rate at which the uplift pays for itself lets them plug in theirs.

**Limit.** The model is observational: a pay raise is not guaranteed to have the effect that being well paid is
associated with. The grid says every correction is a pilot; the [pilot plan template](../templates/en/pay-correction-pilot.md)
says how to run one so that it answers the question.

## 10. The retention programme ([src/analysis_programme.py](../src/analysis_programme.py))

A simulated panel on the organisation's own teams, with a 25% effect planted and the two biases real programmes have:
a market that moves everyone, and managers who enrol the teams losing most. Four answers are compared with the truth
(after-only, before-after, difference in differences, a placebo), on one organisation and on 200, with team-level
bootstrap intervals. The point is not the programme; it is which evaluation design an HR team can trust, and which
check (the placebo, the event study) tells them when not to.

## 11. Against the real labour market ([src/analysis_public.py](../src/analysis_public.py))

| Choice | Why | Alternative rejected |
|---|---|---|
| A decomposition on cells (Kitagawa), composition priced at men's pay | Published statistics are cell means and counts; the regression of section 6 needs microdata. The same decomposition run on the organisation's job levels makes the two sides comparable | Comparing the organisation's regression with the economy's raw gap: two different questions |
| Occupation groups (ISCO-08, nine major groups) as the economy's cells | The finest split Eurostat publishes for pay and headcount of all four countries | Occupation by age: too many cells suppressed for confidentiality |
| Enterprises with 10 or more employees | Italy's survey covers only those; the four countries are then read on the same footing, and the organisation is one of them | All sizes: Italy missing |
| Check the rebuilt raw gap against the official one | If the cells carry the whole gap, the two agree; they do within a point | Trusting the cells unchecked |
| Straight-line trend of women among managers, 2011-2025 | Long enough to average out the survey's noise; simple to read | A projection model: the national data have no flows by level to feed one |

None of it changes a number in sections 1-4.

## 12. Three engines

Python is the reference. The Excel workbook recomputes the headline figures with live formulas and is reconciled with
Python in CI after LibreOffice recalculates it; the browser tool's engine is recomputed in Node and compared with
Python. A number that differs between the tool an HR team uses and the report it reads is a number nobody trusts.

## 13. The browser tool's own calculations ([src/tool_reference.py](../src/tool_reference.py))

| Choice | Why | Alternative rejected |
|---|---|---|
| A logistic model with a normal prior of standard deviation 1 on every log odds ratio but the intercept | A company file may have thirty leavers: without a prior, a department nobody left gives an infinite estimate | Dropping small departments: the reader's own is often one of them |
| One forecast range made of two parts: the model's uncertainty and the chance in who leaves | Either alone is too narrow | A single number |
| The share of each link that is cause is an input, half by default | No HR file can tell it. The user sees the assumption and moves it | Reading odds ratios as effects |
| Break-even replacement cost next to the saving | As in section 9: finance has its own replacement cost | A return figure alone |
| Two characteristics at a time against the pattern that keeps both sets of totals (iterative proportional fitting), exact Poisson test, Holm correction | A department and a country can each run high without their combination being special | Colouring the highest cells |
| Cells under five hidden, and a second one when the first could be worked out from the totals | One hidden cell in a row is a subtraction away | Hiding only the small ones |
| Pay gap on base, variable and total pay, and inside groups of comparable work | The Directive asks for the variable part, and the widest gaps are often there | Base pay only |

**Limit.** The forecast repeats the year it was built on: it does not know next year's job market, which is why the market
is a lever. With two years of leavers in the file, the tool also shows what its forecast would have said a year ago.

## 14. What changes on real data

| Here | On a real HRIS |
|---|---|
| One snapshot of pay, rating and engagement per person | Each as it stood on the date it is used: time-varying covariates |
| A clean exit reason for every leaver | Exit reasons are often missing or "personal"; report the share missing next to the breakdown |
| Twelve months | At least two years before reading small departments; the out-of-time test needs it |
| Planted truth for the programme | No truth: the placebo and the event study are what stand in for it |
