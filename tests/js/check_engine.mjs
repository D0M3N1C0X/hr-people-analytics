// Recomputes with web/engine.js every case src/tool_reference.py computed, and fails at the first difference.
// The repository case goes through the tool's own column matching and parsing, from data/employees.csv.
import { readFileSync } from "node:fs";
import { analyse, backtest, cross, outlook, payGroups, canonicalRows, FIELDS, dayOf, isVoluntary, isFixed, isOnsite, erfc, day } from "../../web/engine.js";
import { parseCsv, matchColumns, applyMapping } from "../../web/design/table.js";

const root = new URL("../../", import.meta.url);
const V = JSON.parse(readFileSync(new URL("tests/fixtures/tool_vectors.json", root)));
let checks = 0, failures = 0;
const fail = (what) => { failures++; if (failures <= 25) console.error("difference:", what); };

function compare(a, b, path) {
  if (b === null || typeof b !== "object") {
    checks++;
    if (typeof b === "number" && typeof a === "number") {
      const tol = /\.(odds_ratio|lo|hi|p|p_all)$/.test(path) ? 1e-6 : 1e-8;
      if (Math.abs(a - b) > tol * Math.max(1, Math.abs(b))) fail(`${path}: ${a} vs ${b}`);
    } else if (a !== b) fail(`${path}: ${JSON.stringify(a)} vs ${JSON.stringify(b)}`);
    return;
  }
  if (a === null || typeof a !== "object") { checks++; fail(`${path}: ${JSON.stringify(a)} vs object`); return; }
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) compare(a[k], b[k], `${path}.${k}`);
}

const CROSSES = [["department", "country"], ["department", "tenure"], ["country", "level"], ["contract", "gender"]];
const GROUPINGS = [[["department"], ""], [["country"], ""], [["department", "level"], ""], [["department"], "IT"]];
const toDay = (s) => (s ? dayOf(s) : null);
for (const c of V.cases) {
  let rows;
  if (c.source) {
    const { headers, rows: raw, decimalComma } = parseCsv(readFileSync(new URL(c.source, root), "utf8"));
    const { mapping, missing } = matchColumns(headers, FIELDS);
    if (missing.length) { fail(`${c.name}: columns not matched ${missing}`); continue; }
    rows = canonicalRows(applyMapping(raw, mapping), decimalComma).map((x) => {
      if (x.error) fail(`${c.name}: unreadable ${x.error}`); return x.row; });
  } else {
    rows = c.rows.values.map((vals) => {
      const r = Object.fromEntries(c.rows.fields.map((f, i) => [f, vals[i]]));
      r.hire = toDay(r.hire); r.exit = toDay(r.exit);
      return r;
    });
  }
  const end = toDay(c.period_end), R = c.result;
  compare(analyse(rows, end), R.analyse, `${c.name} analyse`);
  CROSSES.forEach(([a, b], i) => compare(cross(rows, end, a, b), R.cross[i], `${c.name} cross ${a} ${b}`));
  GROUPINGS.forEach(([by, country], i) => compare(payGroups(rows, end, by, country), R.pay_groups[i], `${c.name} pay ${by} ${country}`));
  R.outlook.forEach((o, i) => compare(outlook(rows, end, o.scenario, o.costs), o.result, `${c.name} outlook ${i}`));
  compare(backtest(rows, end), R.backtest, `${c.name} backtest`);
}

// Reading values the way real exports write them
const same = (got, want, what) => { checks++; if (JSON.stringify(got) !== JSON.stringify(want)) fail(`${what}: ${JSON.stringify(got)}`); };
same(dayOf("2026-03-01"), day(2026, 3, 1), "a day");
const one = { id: "1", hire: "2024-01-01", exit: "", department: "HR" }, canonicalRow = (r, comma) => canonicalRows([r], comma)[0];
const col = (key, cells, comma) => canonicalRows(cells.map((v) => ({ ...one, [key]: v })), comma).map((x) => (x.error ? "error" : x.row[key]));
same(col("hire", ["2026-03-01", "01/03/2026", "1.3.26", 46082, "01/03/2026 00:00", "1 marzo 2026"]), Array(6).fill(day(2026, 3, 1)), "dates of one day");
same(col("hire", ["03/01/2026", "03/31/2026"]), [day(2026, 3, 1), day(2026, 3, 31)], "a file that writes the month first");
same(col("exit", ["31/02/2026", "31.12.9999", ""]), ["error", null, null], "impossible date, no end, empty date");
same(col("salary", ["1.539,70", "30.000", "1539,7 \u20ac"], true), [1539.7, 30000, 1539.7], "decimal comma");
same(col("salary", ["\u20ac 1,539.70", "abc"], false), [1539.7, "error"], "currency, not a number");
same(col("fte", ["0.8", "1.000", "80%"], true), [0.8, 1, 0.8], "a share written with a point in a file with commas");
same(col("gender", ["M", "H", "X", ""]), ["F", "M", null, null], "mujer and hombre");
same(col("gender", ["Femminile", "Maschile", "Donna", "kobieta", "D"]), ["F", "M", "F", "F", null], "women and men");
for (const v of ["Voluntary", "Dimissioni volontarie", "resignation", "Wypowiedzenie przez pracownika", "Eigenkündigung", "baja voluntaria"]) same(isVoluntary(v), true, `voluntary ${v}`);
for (const v of ["Involuntary", "Licenziamento", "End of contract", "Dismissal", ""]) same(isVoluntary(v), false, `not voluntary ${v}`);
for (const [v, w] of [["Fixed-term", true], ["Tempo determinato", true], ["befristet", true], ["na czas określony", true], ["Permanent", false], ["indeterminato", false], ["unbefristet", false], ["na czas nieokreślony", false]]) same(isFixed(v), w, `fixed ${v}`);
for (const [v, w] of [["Onsite", true], ["In ufficio", true], ["Hybrid", false], ["Remote", false]]) same(isOnsite(v), w, `onsite ${v}`);
same(canonicalRow({ id: "1", hire: "2024-01-01", exit: "", department: "HR", compa: "95%" }).row.compa, 0.95, "compa as percent");
same(canonicalRow({ id: "1", hire: "2024-01-01", exit: "", department: "HR", salary: "30000", band_mid: "40000" }).row.compa, 0.75, "compa from band");
const more = canonicalRow({ id: "1", hire: "2024-01-01", exit: "", department: "HR", fte: "80%", variable: "1.000", commission: "250,5" }, true).row;
same([more.fte, more.variable], [0.8, 1250.5], "part time as percent, bonus and commission together");
same(canonicalRow({ id: "1", hire: "2024-01-01", exit: "", department: "HR", variable: "" }).row.variable, 0, "no variable pay");
same(canonicalRow({ id: "1", hire: "yesterday", exit: "", department: "HR" }).error, ["hire", "yesterday"], "bad hire date");
for (const [x, want] of [[0, 1], [0.5, 0.4795001221869535], [1.96, 0.005573724535172132], [3, 2.2090496998585438e-05], [6, 2.1519736712498916e-17]]) {   // math.erfc in Python
  checks++; if (Math.abs(erfc(x) - want) > 1e-12 * Math.max(1, want) && Math.abs(erfc(x) / want - 1) > 1e-9) fail(`erfc(${x}) = ${erfc(x)}`);
}
console.log(`${checks - failures} of ${checks} values agree with Python in ${V.cases.length} cases`);
process.exit(failures ? 1 : 0);
