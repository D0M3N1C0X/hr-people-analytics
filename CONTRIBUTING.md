# Contributing

Corrections are welcome, above all from people who do this work: a wrong figure, a rule read wrongly, a step that
would not survive a real HR team. One person maintains this repository, so expect an answer within a week.

## The quickest ways to help

- **Something looks wrong:** [open an issue](https://github.com/D0M3N1C0X/hr-people-analytics/issues/new/choose) with the
  page or file, what you expected and where that comes from.
- **You would do it differently:** open an issue too. A disagreement about method is worth more than a typo.
- **A security problem:** report it privately, as [SECURITY.md](SECURITY.md) explains.

## Set up

You need Python 3.10 or later and Node 20 or later.

```bash
git clone https://github.com/D0M3N1C0X/hr-people-analytics.git
cd hr-people-analytics
python3 src/run_all.py                       # rebuild every output, no dependencies to install
python3 src/run_sql.py                       # the SQL layer
python3 -m unittest discover -s tests        # the test suite
node tests/js/check_engine.mjs               # the browser tool gives Python's answers
node tests/js/check_table.mjs                # the browser tool reads files as Excel saves them
npm ci && npx playwright install chromium    # only for the browser tests
python3 tools/build_site.py && npm run test:e2e
pip install ruff==0.16.10 && ruff check .    # style
pip install -r tools/requirements.txt
python tools/build_workbook.py               # the Excel workbook, only if a figure in it moved
```

These are the commands CI runs. If they pass and `git status` shows only the files you meant to change, CI will
pass too.

## What a change has to respect

- **The analysis uses the standard library only.** A dependency needs a reason that survives "can this be forty lines of stdlib instead?".
- **`data/employees.csv` and `data/org/` are frozen.** Other repositories copy them and check the checksum: do not regenerate them.
- **Outputs are generated.** Change the code or the data, rebuild, and commit the result in the same pull request.
- **A figure quoted in prose must be the one the code gives.** When a published number moves, say so in
  [CHANGELOG.md](CHANGELOG.md).
- **No real personal data**, in files, issues or screenshots.

## Pull requests

Keep each one to a single change and say what you checked. For anything larger than a fix, open an issue first, so
you do not spend an evening on something that will not be merged.

By contributing you agree that your work is published under this repository's [licence](LICENSE).
