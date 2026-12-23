# Playbook: from the report to decisions

For the HR business partner, reward lead or HR director who will use these analyses rather than build them. It says
what to run each quarter, how to read each result, who decides what, and the mistakes that turn good analysis into
bad decisions. The reasoning behind each method is in [methodology.md](methodology.md); the forms are in
[templates/](../templates/).

## The quarter at a glance

| When | Step | Owner | Output |
|---|---|---|---|
| Week 1 | Extract the HRIS data as at the quarter end | HRIS / people analytics | [HRIS data request](../templates/en/hris-data-request.md) fulfilled; row counts reconciled with payroll headcount |
| Week 2 | Run the pipeline, or [the browser tool](https://d0m3n1c0x.github.io/hr-people-analytics/tool/) on the extract | People analytics | Turnover by department and tenure, drivers, team-level risk |
| Week 2 | Refit the model if pay bands, departments or the HRIS changed since the last fit | People analytics | A note in the review record; the model card regenerated |
| Week 3 | Quarterly people review with each HRBP and their leadership team | HRBP | [Review record](../templates/en/quarterly-people-review.md): where the risk sits, which teams get stay conversations, decisions |
| Week 4 | Stay conversations in the teams chosen | Line managers, with the [conversation guide](../templates/en/stay-conversation-guide.md) | Themes (not names) back to the HRBP |
| Twice a year | Pay position review: who is below band, what a correction costs and returns | Reward lead | Scenario table refreshed; any correction run as a [pilot](../templates/en/pay-correction-pilot.md) |

## Reading the results

### Turnover

| You see | It means | Do |
|---|---|---|
| One department well above average | Look at composition before culture: does it hold more below-band pay, fixed-term contracts and first-year staff? | Check the driver model's department term. A term near 1 says the gap is composition: fix pay, contracts and onboarding first. A term above 1 that is not significant is unsettled, not zero: ask the teams before ruling anything out |
| A high first-year rate | Onboarding, manager quality, expectations set at hiring | Compare with [recruiting-funnel-analytics](https://github.com/D0M3N1C0X/recruiting-funnel-analytics)' channel retention; review the first 90 days. Money rarely fixes it |
| A rise after five years | Promotion stagnation | Check months since promotion by band; career conversations, not retention bonuses |
| High regretted turnover | The loss is concentrated where replacement is hardest | Name the roles; succession cover first |

### The risk model

**What it is for:** deciding *where* to offer stay conversations next quarter - which teams, and which warning signs
drive the risk there. It catches 38% of next quarter's resignations in its top 10% of scores, and 88% of the people
it flags stay.

**What it is never for:** pay, bonuses or counter-offers; promotion, training, ratings or assignments; dismissal,
contract renewal or redundancy selection; any decision about a person they cannot see and contest. The
[model card](model_card.md) sets this out as the instructions for use the AI Act asks of a high-risk system.

**In practice:** share team-level risk and drivers with HRBPs and leadership. Do not give line managers a list of
names with scores. A manager who knows a person is "flagged" treats them differently, and the model is wrong about
most of them.

### Pay equity

| You see | Do |
|---|---|
| A headline gap well above the adjusted one | Most of the gap is who holds senior jobs. That explains it, it does not justify it: check how promotions are decided, then work on promotion and hiring; that takes years (report, section 2: 17 as things are, 11 with the broken rung fixed) |
| A category at or above 5% | Document a gender-neutral justification where one genuinely exists; otherwise correct. Under Article 10, a gap that is neither justified nor remedied within six months of the report triggers a joint pay assessment with workers' representatives |
| A category above 5% on a small group with a high p-value | It may be a few salaries; check them one by one before calling it a gap |

### The pay-correction scenarios

The break-even column is the one to bring to finance: *a correction for this group pays for itself in avoided
replacement if a replacement costs more than X% of salary*. Ask finance for their replacement cost and read the row.
The sensitivity grid says none of the corrections is certain on retention alone, so fund the best-returning segment
as a pilot with a comparison group, not as a policy.

### Programme evaluation

Before reporting that any retention programme worked, ask how the teams were chosen. If managers chose, a
before-and-after or enrolled-against-others comparison is biased by design. Use the difference in differences with
a placebo check, or better, stagger the start by a random draw so the waiting teams are the comparison.

## Questions leaders will ask

| Question | The answer the analysis supports |
|---|---|
| "Is Customer Service a culture problem?" | Partly a composition problem, not only that: with pay position, contract type and tenure held constant its odds ratio falls to 1.32 (p = 0.05), because it holds more of the people most likely to leave anywhere. The generator still gives the department a direct effect of 1.57, which the model cannot separate from noise at this size: keep its workload and management on the list. |
| "Should we raise everyone below band?" | On retention alone, not to 0.95: it returns about half its cost. Raising to 0.92 breaks even at a replacement cost of 33-38% of salary, inside the commonly cited range, but the model's step at 0.92 flatters it. Pilot it in the fixed-term group first. |
| "Can the model tell us who will leave?" | It can tell you where to look. Most people it flags stay; it must not be used for decisions about individuals. |
| "Is our gender pay gap discrimination?" | Mostly not like-for-like (1.6%); it is that women are 38% of the top pay quartile and 60% of the bottom. That still has to be explained and worked on, and it is published from June 2027. |
| "Did the coaching programme work?" | Only a design with a comparison and a pre-period can say. The difference in differences finds the planted 25% here; the comparisons managers usually make find 7% or point the wrong way. |

## Pitfalls

1. **Turnover on closing headcount.** It flatters growing teams and punishes shrinking ones.
2. **Year-end models.** Fitted on everyone in the HRIS at year end, with engagement and ratings recorded after people
   decided to leave: strong odds ratios, useless predictions.
3. **Odds ratios read as "times more likely".** Here an odds ratio of 3.53 means a yearly risk of 28.4% against 10.3%: 2.8 times, not 3.5.
4. **Individual scores in managers' hands.** See above.
5. **The adjusted pay gap reported on its own.** It explains away the gap that most needs closing.
6. **Small categories read as findings.** Show the p-value and the headcount next to every category gap.
7. **"The programme worked" from an after-only comparison** of teams that chose to join.
8. **Not refitting after a band review or reorganisation.** Both change an input for everyone at once.

## Adapting it to your organisation

- **The data.** The [HRIS data request](../templates/en/hris-data-request.md) lists the fields and the exact
  definitions; the browser tool reads the same columns, so a first look needs no code.
- **Different warning signs.** Replace the eight terms in `src/analysis_attrition.py` with what your HRIS records,
  keeping each one actionable and measured before the outcome window.
- **The replacement cost.** One constant in `src/hrlib.py`; every cost figure moves with it.
