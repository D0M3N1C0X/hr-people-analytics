# Changelog

All notable changes to this project. Dates are when the change reached `main`.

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
