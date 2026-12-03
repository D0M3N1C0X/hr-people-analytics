# HRIS data request

**To:** [HRIS / payroll team]
**From:** [name, role]
**Date:** [date]
**Subject:** Employee extract for the quarterly people review, as at [quarter end]

Please send one row per person employed at any point between **[start date]** and **[end date]**, including people
who left in that period, as CSV.

## Fields

| Column | Definition | Why it is needed |
|---|---|---|
| `employee_id` | Pseudonymous, stable across extracts | To follow people between quarters |
| `hire_date` | First day of the current employment | Tenure; delayed entry in survival |
| `exit_date` | Last day of employment, empty if still employed | Turnover |
| `exit_type` | Voluntary (resignation) / involuntary (dismissal, end of contract, retirement) | Voluntary and involuntary are reported apart |
| `exit_reason` | As recorded at exit; "not recorded" where missing | The share missing is reported, not hidden |
| `country`, `department`, `job_level` | At the end date, or at exit | Where turnover concentrates; pay-gap categories |
| `gender` | As recorded; include "not recorded" | Pay gap (Directive (EU) 2023/970, Art. 9); model fairness audit |
| `age_band` | Under 30 / 30-44 / 45 and over | Model fairness audit (not date of birth) |
| `contract_type` | Permanent / fixed-term | A warning sign |
| `work_model` | Onsite / hybrid / remote | A warning sign |
| `fte` | Contracted FTE | Pay on a full-time basis |
| `base_salary` | Annual base, full-time equivalent, in EUR | Pay position; pay gap |
| `salary_band_mid` | Mid-point of the person's band | Compa-ratio |
| `months_since_promotion` | Months since last change of level | A warning sign |
| `performance_rating` | Most recent, on the company scale | Regretted turnover |
| `engagement_score` | Most recent survey score, if linked by a confidential key | A warning sign; aggregated, never shown per person |

**As-of dates.** Pay, rating, engagement and promotion history must be the values **on the date the model scores**,
not today's. A rating given after someone resigned leaks the outcome into the predictor.

## What we do **not** need

Names, contact details, addresses, national identifiers, bank details, absence or medical records, disciplinary
records, free-text comments.

## Handling

Stored in [location], access limited to [roles], used only for the people review, deleted after [period, as in the
record of processing, reference [ref]]. Results are reported for groups of at least [10] people.
