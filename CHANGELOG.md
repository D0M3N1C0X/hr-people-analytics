# Changelog

All notable changes to this project. Dates are when the change reached `main`.

## [Unreleased]

### Added
- **The company at a glance** on [the shared staff list's page](https://d0m3n1c0x.github.io/staff/) takes its turnover from this tool:
  `web/summary.js` reads the list and sets the defaults for both, and a browser test checks that the two say the same.
- **The next twelve months, in the browser tool**: the resignations to expect, with an 80% range, by department and
  country, and what changes if the job market moves or the company acts on pay below band, promotions, fixed terms,
  first-year onboarding or on-site work. Each action has its cost and the replacement cost at which it pays for itself.
  How much of a link is cause is the user's assumption, half by default.
- **Two at a time**: turnover by any two characteristics, against what each explains on its own, with an exact test,
  a correction for the number of cells and small cells hidden so that they cannot be worked out from the totals.
- **Country and variable pay**: country enters every reading; the pay gap is shown on base, variable and total pay,
  and inside each group of comparable work.
- **The tool in seven sections**, in English and Italian, with a Word note, an Excel workbook, an encrypted working
  file, offline use and the staff list shared with the other HR tools.
- **The forecast, tested** (`src/analysis_outlook.py`, report section 1): the tool's model against the
  generator's own next year. The generator's figure is outside the 80% range in 1 of 10 groups.
- `data/tool_sample.csv`, the tool's sample file: `employees.csv` with bonus and commission from the payroll extract.

### Changed
- **Files are read by the same code in every HR tool** ([design/](https://github.com/D0M3N1C0X/d0m3n1c0x.github.io/tree/main/design)): figures, dates, women and men, countries. CI
  checks that the copy here is the original.
- The tool's odds ratios come from one regularised logistic model with department and country, so they differ slightly
  from the ones it showed before. The report's figures do not move.
- Python and JavaScript are now compared on 14,334 values in 31 datasets (was 1,530).

### Fixed
- **The browser tool reads files as Excel saves them**: a CSV in Excel's own encoding kept its accents broken, and a tab-separated
  "Unicode text" file, a title above the columns or a workbook whose first sheet is a cover note stopped the page.
  `tests/js/check_table.mjs` now checks each of them in CI. An empty file is
  now named as such.
- **Sentences the data contradicts.** Service desk: the report said the tightest SLA targets are missed most often; the
  tightest one (Systems & Access, 8 hours) is met most often. Pay equity: changing the headline gap "takes two to three
  promotion cycles", while the projection a page later says 11 to 17 years. Attrition: the groups worth a targeted
  pilot are the ones with the highest predicted risk, not the highest odds ratios or the lowest salaries.
- **Pay categories above 5% with p at or above 0.05** are labelled "within chance", no longer "small sample": some have over 200 people.
- **Handling time** is 40 minutes exactly, as the text says, instead of 0.67 hours: 2,336 agent hours saved (was 2,348) and
  3,531 hours of rework (was 3,548).
- **Model card**: the date from which a significant change brings the AI Act's high-risk duties (2 December 2027), and the
  two sets of odds ratios share their first five factors, not the whole order.

### Fixed
- `0.8` in a file with decimal commas was read as 8, `1539.70` as 153,970, and `45000,50` in a file with points as 4,500,050.
- American dates (`03/31/2024`), short years (`31.3.24`) and dates with a time are read; their rows were left out.
- In Spanish files `M` (mujer) and `H` (hombre) were both read as men; in German files `D` (divers) was read as a woman.

## [1.2.0] - 2026-12-21

### Added
- **Broken links on the site**: four links of the published report (model card, method, two data files) led nowhere; they now open
  the files on GitHub. `tools/check_site.py` now stops a
  publication with a link that leads nowhere.
- **For contributors and first-time readers**: a status line in the README that says how far the project has been
  tested, [CONTRIBUTING.md](CONTRIBUTING.md), issue forms and a pull request template.
- **Against the real labour market** (`src/analysis_public.py`, report section 5, snapshots in
  `data/public/eurostat`, refreshed by `src/fetch_eurostat.py`): the pay-gap split of section 2 run on Eurostat's
  Structure of Earnings Survey 2022 for the four countries, as a decomposition on cells checked against the official
  gap (within a point). In Italy, Poland and Spain composition is negative: Italy's raw 3.9% hides 12.6 points within
  occupation groups; only Germany looks like this organisation. Women among managers 2011-2025 against the
  organisation's 36%. Methodology section 11; three engines and real data become 12 and 13; a line in "In one minute".
- **Velatura, the organisation behind the data** (`src/build_org.py`, `data/org/`): name, legal entities, an org
  chart of 207 teams with leads and heads, the HR year as a dated calendar, and a checksum manifest the other
  repositories verify their copies against. Built around the frozen employee file with a separate seed (2026);
  `tests/test_org.py`.
- **Promotions** (`src/analysis_promotion.py`): who gets promoted, and how long until management reflects the
  workforce. Three yearly promotion rounds simulated on the current workforce with a separate seed (2024) and
  planted effects, saved as `data/promotion_panel.csv`; a discrete-time hazard logit on person-rounds, pooled and
  with a separate term for women at the L3 to L4 rung; 200 redraws of the same rounds for power and bias; a
  projection with headcount per level held and promotions capped by openings. New report section, figure 18,
  methodology section 7 and `tests/test_promotion.py`.
- This changelog.

### Unchanged
- Every earlier number, table and figure: the promotion rounds draw from their own seed.

## 2026-12-15
- Portfolio map block in the README, generated from `portfolio.json` (#14, #15, #16). Actions updated (#10).

## 2026-12-03
- Depth for professionals: pay-correction scenarios, methodology, playbook, templates, one-page brief (#13).

## 2026-12-02
- Module 4: did the retention programme work? (#11). Lint in CI, CodeQL, Dependabot, `SECURITY.md` (#9).

## 2026-11-23 to 2026-11-24
- Attrition model tested on quarters it never saw (#3); model card and fairness audit (#4); survival on tenure time
  (#5); retention check in the browser (#6); Excel twin with 121 core figures reconciled (#7); report answers first
  (#8).

## [1.1.0] - 2026-10-08
## [1.0.0] - 2026-09-30
- First release: attrition, pay equity and HR service delivery.
