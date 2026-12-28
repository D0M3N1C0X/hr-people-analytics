// The calculations of the retention check, the same as src/tool_reference.py (tests/js/check_engine.mjs
// recomputes every Python case and fails at the first difference). Runs in the page; nothing is sent anywhere.
//
//   FIELDS                    the columns the tool reads, with the names it recognises them by
//   canonicalRow(raw, comma)  one mapped row of the user's file -> the tool's own record, or an error
//   analyse, cross, payGroups, outlook, backtest       what the sections show; no result describes one person

export const MONTH = 30.4375;
export const SMALL_GROUP = 5;
export const SIGNS = ["below_band", "no_promotion", "fixed_term", "first_year", "onsite"];

export const FIELDS = [
  { key: "id", required: true, aliases: ["employee_id", "employee", "id_dipendente", "matricola", "personnel_number", "emp_id", "worker_id", "numer_pracownika", "personalnummer"] },
  { key: "hire", required: true, aliases: ["hire_date", "start_date", "date_hired", "data_assunzione", "assunzione", "data_zatrudnienia", "eintrittsdatum", "fecha_alta", "fecha_de_alta"] },
  { key: "exit", required: true, aliases: ["exit_date", "termination_date", "leaving_date", "end_date", "data_cessazione", "cessazione", "data_zwolnienia", "austrittsdatum", "fecha_baja", "fecha_de_baja"] },
  { key: "exit_type", aliases: ["exit_reason_type", "termination_type", "leaving_type", "voluntary", "tipo_cessazione", "motivo_cessazione", "tryb_rozwiazania", "austrittsgrund", "tipo_baja"] },
  { key: "department", required: true, aliases: ["dept", "function", "team", "reparto", "funzione", "dzial", "abteilung", "departamento"] },
  { key: "country", aliases: ["country_code", "paese", "nazione", "kraj", "land", "pais"] },
  { key: "level", aliases: ["job_level", "grade", "job_grade", "pay_grade", "livello", "inquadramento", "poziom", "nivel", "entgeltgruppe"] },
  { key: "gender", aliases: ["sex", "genere", "sesso", "plec", "geschlecht", "genero", "sexo"] },
  { key: "salary", aliases: ["base_salary", "base_salary_eur", "annual_salary", "salary_eur", "ral", "retribuzione", "stipendio", "wynagrodzenie", "gehalt", "salario"] },
  { key: "variable", aliases: ["bonus", "bonus_eur", "annual_bonus", "variable_pay", "variabile", "retribuzione_variabile", "premio", "premi", "mbo", "premio_di_risultato", "premia", "pramie", "boni"] },
  { key: "commission", aliases: ["commissions", "commission_eur", "sales_commission", "provvigioni", "provvigione", "prowizja", "provision", "comision", "comisiones"] },
  { key: "fte", aliases: ["full_time_equivalent", "part_time", "percentuale_part_time", "etat", "wymiar_etatu", "arbeitszeitanteil", "jornada"] },
  { key: "band_mid", aliases: ["salary_band_mid", "salary_band_mid_eur", "band_midpoint", "midpoint", "range_mid", "punto_medio_fascia"] },
  { key: "compa", aliases: ["compa_ratio", "comparatio", "compa_ratio_pct"] },
  { key: "msp", aliases: ["months_since_promotion", "mesi_ultima_promozione", "months_since_last_promotion"] },
  { key: "contract", aliases: ["contract_type", "contract", "tipo_contratto", "contratto", "rodzaj_umowy", "vertragsart", "tipo_contrato"] },
  { key: "work_model", aliases: ["work_location_type", "remote", "modalita_lavoro", "tryb_pracy", "arbeitsmodell", "modalidad"] },
];

// ---------------------------------------------------------------- dates as whole days since 1970 (no time zones)
const DAY = 86400000;
export const day = (y, m, d) => Math.round(Date.UTC(y, m - 1, d) / DAY);
const ymd = (n) => { const d = new Date(n * DAY); return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()]; };
export const iso = (n) => ymd(n).map((v, i) => String(v).padStart(i ? 2 : 4, "0")).join("-");
const monthEnd = (y, m) => day(y, m + 1, 1) - 1;          // Date.UTC rolls month 13 over to January

export function parseDate(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === "number" && isFinite(v)) return v > 20000 && v < 80000 ? Math.round(v) - 25569 : null; // Excel serial
  const s = String(v).trim();
  if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return valid(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);           // European order: day first
  if (m) return valid(+m[3], +m[2], +m[1]);
  if (/^\d{5}(\.\d+)?$/.test(s)) return parseDate(Number(s));
  return undefined;                                               // present but unreadable
}
const valid = (y, mo, d) => {
  const n = day(y, mo, d), [yy, mm, dd] = ymd(n);
  return yy === y && mm === mo && dd === d ? n : undefined;
};

export function parseNumber(v, comma) {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return isFinite(v) ? v : null;
  let s = String(v).trim().replace(/[\s€$£%]|EUR|PLN|zł/gi, "");
  if (!s) return null;
  s = comma ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  const n = Number(s);
  return isFinite(n) ? n : undefined;
}

const has = (re) => (v) => re.test(String(v ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase());
const notVoluntary = has(/involunt|non.?volont|niedobrowol|unfreiwill|no.?voluntari|^no$|^0$/);
const saysVoluntary = has(/volunt|resign|dimission|quit|employee.?initiated|rinuncia|wypowiedzenie.?(przez.?)?pracownika|z inicjatywy pracownika|eigenkundigung|kundigung.?arbeitnehmer|baja.?voluntaria|^yes$|^si$|^tak$|^ja$|^1$/);
export const isVoluntary = (v) => !notVoluntary(v) && saysVoluntary(v);
const openEnded = has(/indeterminat|unbefrist|nieokreslon|indefinid|permanent|^cdi/);
export const isFixed = (v) => !openEnded(v) && has(/fixed|temporar|determinat|befrist|okreslon|temporal|^cdd|^ftc/)(v);
export const isOnsite = has(/on.?site|office|presenza|ufficio|in sede|stacjonar|vor ort|buro|presencial/);
export function gender(v) {
  const s = String(v ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();
  if (/^(f|female|woman|women|donna|femmina|d|k|kobieta|w|frau|weiblich|mujer|femenino)$/.test(s)) return "F";
  if (/^(m|male|man|men|uomo|maschio|u|mezczyzna|mann|mannlich|hombre|masculino|h)$/.test(s)) return "M";
  return null;
}

// raw: one row with the tool's keys (after the column mapping). Returns { row } or { error: [field, value] }.
export function canonicalRow(raw, comma = false) {
  const id = String(raw.id ?? "").trim();
  if (!id) return { error: ["id", raw.id] };
  const hire = parseDate(raw.hire);
  if (hire == null) return { error: ["hire", raw.hire] };
  const exit = parseDate(raw.exit);
  if (exit === undefined) return { error: ["exit", raw.exit] };
  const dept = String(raw.department ?? "").trim();
  if (!dept) return { error: ["department", raw.department] };
  const row = { id, hire, exit, department: dept,
    voluntary: exit != null && ("exit_type" in raw ? isVoluntary(raw.exit_type) : true) };
  for (const k of ["country", "level"]) if (k in raw) row[k] = String(raw[k] ?? "").trim() || null;
  for (const k of ["salary", "band_mid", "compa", "msp", "fte", "variable", "commission"]) {
    if (!(k in raw)) continue;
    const n = parseNumber(raw[k], comma);
    if (n === undefined) return { error: [k, raw[k]] };
    row[k] = n;
  }
  if (row.compa != null && row.compa > 3) row.compa /= 100;                  // written as a percentage
  if (row.compa == null && row.salary != null && row.band_mid) row.compa = row.salary / row.band_mid;
  if (!("compa" in raw) && !("band_mid" in raw)) delete row.compa;
  delete row.band_mid;
  if (row.fte != null && row.fte > 1.5) row.fte /= 100;                      // 80 or 80% for four days in five
  if (row.fte != null && row.fte <= 0) row.fte = null;
  if ("variable" in raw || "commission" in raw) row.variable = (row.variable ?? 0) + (row.commission ?? 0);     // an empty cell is no variable pay
  delete row.commission;
  if ("msp" in raw && row.msp != null) row.msp = Math.round(row.msp);
  if ("contract" in raw) row.contract = String(raw.contract ?? "").trim() ? (isFixed(raw.contract) ? "fixed" : "permanent") : null;
  if ("work_model" in raw) row.work_model = String(raw.work_model ?? "").trim() ? (isOnsite(raw.work_model) ? "onsite" : "other") : null;
  if ("gender" in raw) row.gender = gender(raw.gender);
  return { row };
}

// ---------------------------------------------------------------- statistics, as in src/statsx.py
export function erfc(x) {
  // complementary error function to near machine precision: series for small x, continued fraction beyond
  const z = Math.abs(x);
  let r;
  if (z < 2.5) {
    let sum = z, term = z, k = 0;
    while (Math.abs(term) > 1e-17 * Math.abs(sum)) { k++; term *= -z * z / k; sum += term / (2 * k + 1); }
    r = 1 - 2 / Math.sqrt(Math.PI) * sum;
  } else {
    let f = 0;
    for (let k = 60; k >= 1; k--) f = (k / 2) / (z + f);
    r = Math.exp(-z * z) / Math.sqrt(Math.PI) / (z + f);
  }
  return x < 0 ? 2 - r : r;
}
const twoSidedP = (z) => erfc(Math.abs(z) / Math.SQRT2);

function invert(matrix) {
  const n = matrix.length;
  const a = matrix.map((row, i) => [...row, ...row.map((_, j) => (i === j ? 1 : 0))]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(a[r][col]) > Math.abs(a[pivot][col])) pivot = r;
    if (Math.abs(a[pivot][col]) < 1e-12) throw new Error("singular");
    [a[col], a[pivot]] = [a[pivot], a[col]];
    const div = a[col][col];
    a[col] = a[col].map((v) => v / div);
    for (let r = 0; r < n; r++) {
      if (r !== col && a[r][col] !== 0) { const f = a[r][col]; a[r] = a[r].map((v, j) => v - f * a[col][j]); }
    }
  }
  return a.map((row) => row.slice(n));
}

function quantile(xs, q) {
  const s = [...xs].sort((a, b) => a - b);
  if (s.length === 1) return s[0];
  const pos = (s.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
  return s[lo] + (s[hi] - s[lo]) * (pos - lo);
}

export function kaplanMeier(subjects) {
  const times = [...new Set(subjects.filter((s) => s[2]).map((s) => s[1]))].sort((a, b) => a - b);
  const out = []; let surv = 1;
  for (const t of times) {
    let atRisk = 0, deaths = 0;
    for (const [a, b, e] of subjects) { if (a < t && t <= b) atRisk++; if (e && b === t) deaths++; }
    if (!atRisk) continue;
    surv *= 1 - deaths / atRisk;
    out.push([t, surv, atRisk]);
  }
  return out;
}
export const survivalAt = (curve, t) => { let s = 1; for (const [time, v] of curve) { if (time > t) break; s = v; } return s; };

// ---------------------------------------------------------------- the analysis
const MONTHS = 12;
const Z80 = 1.2815515655446004, Z95 = 1.959963984540054, KNOWN = 0.9;
export const DIMENSIONS = ["department", "country", "level", "contract", "work_model", "gender", "tenure"];
export const TENURE = ["under 1", "1-2", "3-5", "6+"];

export function window(periodEnd) {
  const [y, m] = ymd(periodEnd), ends = [];
  for (let back = MONTHS - 1; back >= 0; back--) {
    const idx = y * 12 + m - 1 - back;
    ends.push(monthEnd(Math.floor(idx / 12), idx % 12 + 1));
  }
  const [sy, sm] = ymd(ends[0]);
  return { start: day(sy, sm, 1), ends, end: ends[ends.length - 1] };
}
const months = (a, b) => (b - a) / MONTH;
const wholeMonths = (a, b) => { const [ya, ma] = ymd(a), [yb, mb] = ymd(b); return (yb - ya) * 12 + (mb - ma); };
const activeOn = (r, d) => r.hire <= d && (r.exit == null || r.exit > d);
const sum = (xs, f = (x) => x) => xs.reduce((s, x) => s + f(x), 0);
const known = (v) => v !== null && v !== undefined;

export function signs(r, at, reference) {
  const out = {};
  if (known(r.compa)) out.below_band = r.compa < 0.92;
  if (known(r.msp)) out.no_promotion = r.msp - wholeMonths(at, reference) > 24;
  if (known(r.contract)) out.fixed_term = r.contract === "fixed";
  out.first_year = wholeMonths(r.hire, at) < 12;
  if (known(r.work_model)) out.onsite = r.work_model === "onsite";
  return out;
}
// The group a person belongs to on a day, "" when the file does not say.
export function value(r, dim, at) {
  if (dim !== "tenure") return r[dim] || "";
  const m = wholeMonths(r.hire, at);
  return TENURE[m < 12 ? 0 : m < 36 ? 1 : m < 72 ? 2 : 3];
}
const groupsOf = (rows, dim, at) => [...new Set(rows.map((r) => value(r, dim, at)))].filter(Boolean).sort(cmp);

// ---- what goes with resigning: a logistic regression whose terms are held towards "no difference" (tool_reference.fit)
const sigmoid = (x) => 1 / (1 + Math.exp(-Math.max(-35, Math.min(35, x))));
const quadratic = (cov, g) => g.reduce((s, a, i) => (a ? s + a * cov[i].reduce((t, c, j) => t + c * g[j], 0) : s), 0);
const key = (kind, name) => `${kind}\u0000${name}`;
function columnsOf(index, r, s, at) {
  const out = [0];
  for (const k of SIGNS) if (s[k] && index.has(key("sign", k))) out.push(index.get(key("sign", k)));
  for (const d of ["department", "country"]) { const j = index.get(key(d, value(r, d, at))); if (j !== undefined) out.push(j); }
  return out;
}
export function fit(rows, start, stop, snapshot) {
  const frame = rows.filter((r) => r.hire < start && (r.exit == null || r.exit >= start));
  const quit = (r) => (r.exit != null && r.exit <= stop && r.voluntary ? 1 : 0), events = sum(frame, quit), n = frame.length;
  if (n < 50 || events < 10 || events === n) return null;
  const had = frame.map((r) => signs(r, start, r.exit != null ? Math.min(r.exit, snapshot) : snapshot)), names = [];
  for (const k of SIGNS) {
    const share = had.filter((s) => s[k]).length / n;
    if (had.filter((s) => k in s).length >= KNOWN * n && share >= 0.01 && share <= 0.99) names.push(["sign", k]);
  }
  for (const d of ["department", "country"]) { const g = groupsOf(frame, d, start); if (g.length > 1) names.push(...g.map((x) => [d, x])); }
  const index = new Map(names.map(([a, b], i) => [key(a, b), i + 1])), k = names.length + 1, cells = new Map();
  frame.forEach((r, i) => {
    const cols = columnsOf(index, r, had[i], start), id = cols.join(), c = cells.get(id) || cells.set(id, { cols, n: 0, y: 0 }).get(id);
    c.n++; c.y += quit(r);
  });
  const lines = [...cells.values()], rate = events / n;
  let beta = new Array(k).fill(0), cov;
  beta[0] = Math.log(rate / (1 - rate));
  const objective = (b) => {
    let total = -0.5 * sum(b.slice(1), (x) => x * x);
    for (const c of lines) { const eta = sum(c.cols, (j) => b[j]); total += c.y * eta - c.n * (Math.max(eta, 0) + Math.log1p(Math.exp(-Math.abs(eta)))); }
    return total;
  };
  let best = objective(beta);
  for (let it = 0; it < 60; it++) {
    const hess = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => (i === j && i > 0 ? 1 : 0))), score = beta.map((b, i) => (i ? -b : 0));
    for (const c of lines) {
      const p = sigmoid(sum(c.cols, (j) => beta[j]));
      for (const a of c.cols) { score[a] += c.y - c.n * p; for (const b of c.cols) hess[a][b] += c.n * p * (1 - p); }
    }
    cov = invert(hess);
    const step = cov.map((row) => row.reduce((s, v, j) => s + v * score[j], 0)), size = Math.max(...step.map(Math.abs));
    let move = 1, trial, now;
    for (;;) {
      trial = beta.map((b, j) => b + move * step[j]); now = objective(trial);
      if (now >= best - 1e-9 || move < 1e-6) break;
      move /= 2;
    }
    beta = trial; best = now;
    if (size < 1e-10) break;
  }
  const share = new Array(k).fill(0);
  for (const c of lines) for (const j of c.cols) share[j] += c.n / n;
  return { names, index, beta, cov, n, events, share };
}
function terms(model) {
  const out = { n: model.n, events: model.events, terms: [], places: [] };
  model.names.forEach(([kind, name], i) => {
    const g = new Array(model.beta.length).fill(0);
    g[i + 1] = 1;
    if (kind !== "sign") model.names.forEach(([other], j) => { if (other === kind) g[j + 1] -= model.share[j + 1]; });
    const b = g.reduce((s, x, j) => s + x * model.beta[j], 0), se = Math.sqrt(Math.max(0, quadratic(model.cov, g)));
    const row = { odds_ratio: Math.exp(b), lo: Math.exp(b - Z95 * se), hi: Math.exp(b + Z95 * se), p: se > 0 ? twoSidedP(b / se) : 1 };
    if (kind === "sign") out.terms.push({ term: name, ...row }); else out.places.push({ dimension: kind, name, ...row });
  });
  return out;
}

export function analyse(rows, periodEnd) {
  const { start, ends, end } = window(periodEnd);
  const inWindow = (r) => r.exit != null && start <= r.exit && r.exit <= end;
  const turnover = (g) => {
    let n = 0; for (const d of ends) for (const r of g) if (activeOn(r, d)) n++;
    return [n / MONTHS, g.filter((r) => inWindow(r) && r.voluntary).length, g.filter(inWindow).length];
  };
  const by = (dim) => groupsOf(rows, dim, end).map((name) => { const [a, v] = turnover(rows.filter((r) => value(r, dim, end) === name)); return { name, avg_headcount: a, voluntary: v, rate: a ? v / a : null }; })
    .sort((p, q) => ((q.rate || 0) - (p.rate || 0)) || cmp(p.name, q.name));
  const [avg, vol, all] = turnover(rows);
  const out = { start: iso(start), end: iso(end), employees: rows.length, active_end: rows.filter((r) => activeOn(r, end)).length,
    avg_headcount: avg, voluntary: vol, exits: all, voluntary_rate: avg ? vol / avg : null, exit_rate: avg ? all / avg : null,
    departments: by("department"), countries: by("country") };

  const subjects = [];
  for (const r of rows) {
    if (r.exit != null && r.exit < start) continue;
    const entry = Math.max(0, months(r.hire, start)), t = months(r.hire, inWindow(r) ? r.exit : end);
    if (t > entry) subjects.push([[entry, t, inWindow(r) && r.voluntary ? 1 : 0], r]);
  }
  const surv = (g) => { const c = kaplanMeier(g.map(([s]) => s)); return c.length ? Object.fromEntries([12, 24, 36].map((t) => [String(t), survivalAt(c, t)])) : null; };
  out.survival = surv(subjects);
  if (subjects.some(([, r]) => known(r.compa))) {
    out.survival_below = surv(subjects.filter(([, r]) => known(r.compa) && r.compa < 0.92));
    out.survival_at = surv(subjects.filter(([, r]) => known(r.compa) && r.compa >= 0.92));
  }

  const model = fit(rows, start, end, end);
  out.drivers = model ? terms(model) : null;
  out.team = [...new Set(rows.map((r) => r.department))].sort(cmp).map((d) => {
    const members = rows.filter((r) => r.department === d && activeOn(r, end));
    if (members.length < SMALL_GROUP) return { department: d, active: members.length, two_or_more: null };
    return { department: d, active: members.length, two_or_more: members.filter((r) => Object.values(signs(r, end, end)).filter(Boolean).length >= 2).length };
  });
  out.pay = payGap(paid(rows, end));
  return out;
}
// The whole curve, for the chart: [months, share still here] at each resignation, up to three years.
export function curve(rows, periodEnd, keep = () => true) {
  const { start, end } = window(periodEnd), g = [];
  for (const r of rows) {
    if ((r.exit != null && r.exit < start) || !keep(r)) continue;
    const gone = r.exit != null && r.exit <= end, entry = Math.max(0, months(r.hire, start)), t = months(r.hire, gone ? r.exit : end);
    if (t > entry) g.push([entry, t, gone && r.voluntary ? 1 : 0]);
  }
  return kaplanMeier(g).filter(([t]) => t <= 36).map(([t, s]) => [t, s]);
}

// ---- two things at once ------------------------------------------------------------------------------------------------
export function poissonP(k, mean) {
  if (mean <= 0) return 1;
  let log = -mean, below = 0;
  for (let i = 0; i < k; i++) { below += Math.exp(log); log += Math.log(mean / (i + 1)); }
  return Math.max(0, Math.min(1, 2 * Math.min(below + Math.exp(log), 1 - below)));
}
export function cross(rows, periodEnd, a, b) {
  const { start, ends, end } = window(periodEnd), head = new Map(), left = new Map(), id = (x, y) => `${x}\u0000${y}`;
  const add = (m, r, d) => { const x = value(r, a, d), y = value(r, b, d); if (x && y) m.set(id(x, y), (m.get(id(x, y)) || 0) + 1); };
  for (const r of rows) {
    for (const d of ends) if (activeOn(r, d)) add(head, r, d);
    if (r.voluntary && r.exit != null && start <= r.exit && r.exit <= end) add(left, r, r.exit);
  }
  const pairs = [...head.keys()].map((k) => k.split("\u0000")), order = (dim) => (dim === "tenure" ? (p, q) => TENURE.indexOf(p) - TENURE.indexOf(q) : cmp);
  const A = [...new Set(pairs.map((p) => p[0]))].sort(order(a)), B = [...new Set(pairs.map((p) => p[1]))].sort(order(b));
  const size = new Map([...head].map(([k, n]) => [k, n / MONTHS])), quits = (k) => left.get(k) || 0;
  const inRow = (x) => B.map((y) => [y, id(x, y)]).filter(([, k]) => size.has(k)), inCol = (y) => A.map((x) => [x, id(x, y)]).filter(([, k]) => size.has(k));
  const rowN = new Map(A.map((x) => [x, sum(inRow(x), ([, k]) => quits(k))])), colN = new Map(B.map((y) => [y, sum(inCol(y), ([, k]) => quits(k))]));
  const fa = new Map(A.map((x) => [x, 1])), fb = new Map(B.map((y) => [y, 1]));
  for (let i = 0; i < 200; i++) {
    for (const x of A) { const base = sum(inRow(x), ([y, k]) => size.get(k) * fb.get(y)); fa.set(x, base ? rowN.get(x) / base : 0); }
    for (const y of B) { const base = sum(inCol(y), ([x, k]) => size.get(k) * fa.get(x)); fb.set(y, base ? colN.get(y) / base : 0); }
  }
  // a cell under five people is hidden, and so is a second one in its row and column, or the totals would give it away
  const hidden = new Set([...size].filter(([, n]) => n < SMALL_GROUP).map(([k]) => k)), all = [...A.map((x) => inRow(x)), ...B.map((y) => inCol(y))].map((l) => l.map(([, k]) => k));
  for (let again = true; again;) {
    again = false;
    for (const l of all) {
      const seen = l.filter((k) => !hidden.has(k));
      if (l.length - seen.length === 1 && seen.length) { hidden.add(seen.reduce((m, k) => (size.get(k) < size.get(m) ? k : m))); again = true; }
    }
  }
  const cells = [];
  for (const x of A) for (const [y, k] of inRow(x)) {
    if (hidden.has(k)) { cells.push({ a: x, b: y, hidden: true }); continue; }
    const n = size.get(k), q = quits(k), e = n * fa.get(x) * fb.get(y);
    cells.push({ a: x, b: y, avg_headcount: n, voluntary: q, rate: q / n, expected: e, p: poissonP(q, e) });
  }
  const shown = cells.filter((c) => "p" in c).sort((c, d) => c.p - d.p);
  let worst = 0;
  shown.forEach((c, i) => { worst = Math.max(worst, Math.min(1, (shown.length - i) * c.p)); c.p_all = worst; });
  const line = (name, n, q) => ({ name, avg_headcount: n, voluntary: q, rate: n >= SMALL_GROUP ? q / n : null });
  return { rows: A.map((x) => line(x, sum(inRow(x), ([, k]) => size.get(k)), rowN.get(x))), columns: B.map((y) => line(y, sum(inCol(y), ([, k]) => size.get(k)), colN.get(y))), cells };
}

// ---- the pay gap ---------------------------------------------------------------------------------------------------------
const fullTime = (r) => r.fte || 1, mean = (xs) => sum(xs) / xs.length, median = (xs) => quantile(xs, 0.5);
const gap = (women, men, stat) => { const m = stat(men); return m > 0 ? (m - stat(women)) / m : null; };
const split = (people, k) => [people.filter((p) => p.gender === "F").map((p) => p[k]), people.filter((p) => p.gender === "M").map((p) => p[k])];
// Women and men employed at the end whose pay is known. Base pay is read as full-time pay, variable pay as the amount received.
function paid(rows, end) {
  return rows.filter((r) => activeOn(r, end) && known(r.salary) && (r.gender === "F" || r.gender === "M")).map((r) => {
    const v = "variable" in r ? (r.variable || 0) / fullTime(r) : null;
    return { row: r, id: r.id, gender: r.gender, base: r.salary, variable: v, total: r.salary + (v || 0) };
  });
}
function payGap(people) {
  const [women, men] = split(people, "total");
  if (women.length < SMALL_GROUP || men.length < SMALL_GROUP) return null;
  const [baseF, baseM] = split(people, "base"), ordered = [...people].sort((p, q) => p.total - q.total || cmp(p.id, q.id));
  const share = (k) => { const g = ordered.filter((_, i) => Math.floor(4 * i / ordered.length) === k); return g.filter((p) => p.gender === "F").length / g.length; };
  const out = { women: women.length, men: men.length, mean_gap: gap(women, men, mean), median_gap: gap(women, men, median),
    base_mean_gap: gap(baseF, baseM, mean), base_median_gap: gap(baseF, baseM, median), women_by_quarter: [0, 1, 2, 3].map(share), variable: null };
  if (people[0].variable !== null) {
    const [varF, varM] = split(people, "variable"), gotF = varF.filter((v) => v > 0), gotM = varM.filter((v) => v > 0), enough = gotF.length >= SMALL_GROUP && gotM.length >= SMALL_GROUP, whole = mean(men);
    out.variable = { women_receiving: gotF.length / women.length, men_receiving: gotM.length / men.length, mean_gap: enough ? gap(gotF, gotM, mean) : null, median_gap: enough ? gap(gotF, gotM, median) : null,
      points_base: whole > 0 ? (mean(baseM) - mean(baseF)) / whole : null, points_variable: whole > 0 ? (mean(varM) - mean(varF)) / whole : null };
  }
  return out;
}
export const payOverall = (rows, periodEnd, country = "") => payGap(paid(country ? rows.filter((r) => r.country === country) : rows, window(periodEnd).end));
function welchP(a, b) {
  if (a.length < 2 || b.length < 2) return null;
  const v = (xs) => { const m = mean(xs); return sum(xs, (x) => (x - m) ** 2) / (xs.length - 1); }, se = Math.sqrt(v(a) / a.length + v(b) / b.length);
  return se === 0 ? null : twoSidedP((mean(a) - mean(b)) / se);
}
export function payGroups(rows, periodEnd, by, country = "") {
  const { end } = window(periodEnd), groups = new Map();
  for (const p of paid(rows, end)) {
    const k = by.map((d) => value(p.row, d, end));
    if (!k.every(Boolean) || (country && p.row.country !== country)) continue;
    const id = k.join("\u0000");
    (groups.get(id) || groups.set(id, { group: k, people: [] }).get(id)).people.push(p);
  }
  const lex = (p, q) => { for (let i = 0; i < p.length; i++) { const c = cmp(p[i], q[i]); if (c) return c; } return 0; };
  return [...groups.values()].map(({ group, people }) => {
    const [women, men] = split(people, "total");
    if (women.length < SMALL_GROUP || men.length < SMALL_GROUP) return { group, gap: null };
    const [bf, bm] = split(people, "base"), [vf, vm] = split(people, "variable"), whole = mean(men), logs = (xs) => xs.filter((x) => x > 0).map(Math.log);
    return { group, women: women.length, men: men.length, gap: gap(women, men, mean), base_gap: gap(bf, bm, mean),
      points_variable: vf[0] !== null && whole > 0 ? (mean(vm) - mean(vf)) / whole : null, p: welchP(logs(men), logs(women)) };
  }).sort((p, q) => (p.gap === null) - (q.gap === null) || (q.gap || 0) - (p.gap || 0) || lex(p.group, q.group));
}

// ---- the next twelve months (tool_reference.outlook explains the reasoning) ------------------------------------------------
export const NOTHING = { department: "", country: "", market: 1, levers: {} }, COSTS = { replacement: 0.3, oncost: 0.3, cause: 0.5 };
function costEach(r, sign, lever, oncost) {
  if (sign === "below_band") return r.salary && r.compa ? Math.max(0, r.salary / r.compa * lever.target - r.salary) * fullTime(r) * (1 + oncost) : 0;
  if (sign === "no_promotion") return (r.salary || 0) * lever.raise * fullTime(r) * (1 + oncost);
  return lever.each;
}
export function outlook(rows, periodEnd, scenario = {}, costs = {}, given = null) {
  const { start, ends, end } = window(periodEnd), model = given || fit(rows, start, end, end);
  if (!model) return null;
  const s = { ...NOTHING, ...scenario }, c = { ...COSTS, ...costs }, { beta, index, cov } = model, k = beta.length;
  const today = rows.filter((r) => activeOn(r, end)), reach = (r) => (!s.department || r.department === s.department) && (!s.country || r.country === s.country);
  const earns = (r) => (known(r.salary) ? r.salary * fullTime(r) + (r.variable || 0) : null), pays = today.map(earns).filter(known), usual = pays.length ? mean(pays) : 0;
  const cells = new Map(), touched = {};
  let cost = 0;
  for (const r of today) {
    const has = signs(r, end, end), inside = reach(r), off = SIGNS.filter((x) => inside && has[x] && x in s.levers);
    for (const x of off) { touched[x] = (touched[x] || 0) + s.levers[x].share; cost += s.levers[x].share * costEach(r, x, s.levers[x], c.oncost); }
    const cols = columnsOf(index, r, has, end), id = [cols.join(), off.join(), r.department, r.country || ""].join("\u0000");
    const cell = cells.get(id) || cells.set(id, { cols, off, department: r.department, country: r.country || "", n: 0, pay: 0 }).get(id);
    cell.n++; cell.pay += earns(r) ?? usual;
  }
  const market = Math.log(s.market), base = [...cells.values()];
  const run = (cause) => base.map((cell) => {
    const eta = market + sum(cell.cols, (j) => beta[j]), before = sigmoid(eta), g1 = cell.cols.map(() => 0);
    let after = 0, spread = 0;
    for (let mask = 0; mask < 2 ** cell.off.length; mask++) {            // each action reaches its own share, independently
      let w = 1; const drop = [];
      cell.off.forEach((x, i) => { const on = mask >> i & 1, share = s.levers[x].share; w *= on ? share : 1 - share; const j = index.get(key("sign", x)); if (on && j !== undefined) drop.push(j); });
      if (!w) continue;
      const p = sigmoid(eta - cause * sum(drop, (j) => beta[j]));
      after += w * p; spread += w * p * (1 - p);
      cell.cols.forEach((j, i) => { g1[i] += w * p * (1 - p) * (drop.includes(j) ? 1 - cause : 1); });
    }
    return { ...cell, before, after, spread, g0: before * (1 - before), g1 };
  });
  const lines = run(c.cause);
  const total = (chosen) => {
    const g1 = new Array(k).fill(0), gd = new Array(k).fill(0), people = sum(chosen, (x) => x.n), exp0 = sum(chosen, (x) => x.n * x.before), exp1 = sum(chosen, (x) => x.n * x.after);
    for (const x of chosen) x.cols.forEach((j, i) => { g1[j] += x.n * x.g1[i]; gd[j] += x.n * (x.g0 - x.g1[i]); });
    const wide = Z80 * Math.sqrt(quadratic(cov, g1) + sum(chosen, (x) => x.n * x.spread)), move = Z80 * Math.sqrt(Math.max(0, quadratic(cov, gd)));
    return { people, expected: exp1, lo: Math.max(0, exp1 - wide), hi: Math.min(people, exp1 + wide), avoided: exp0 - exp1, avoided_lo: exp0 - exp1 - move, avoided_hi: exp0 - exp1 + move };
  };
  const saving = (ls) => sum(ls, (x) => x.pay * (x.before - x.after)) * c.replacement;
  const out = { ...total(lines), touched, cost: null, saved: null, net: null, break_even: null, break_even_replacement: null };
  if (pays.length) {
    out.cost = cost; out.saved = saving(lines); out.net = out.saved - cost;
    if (cost > 0 && out.saved > 0) out.break_even_replacement = cost / out.saved * c.replacement;
    if (cost > 0 && saving(run(1)) >= cost) {
      let lo = 0, hi = 1;
      for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (saving(run(mid)) >= cost) hi = mid; else lo = mid; }
      out.break_even = hi;
    }
  }
  for (const dim of ["department", "country"]) out[dim] = [...new Set(lines.map((x) => x[dim]))].filter(Boolean).sort(cmp).map((name) => {
    const t = total(lines.filter((x) => x[dim] === name));
    return t.people >= SMALL_GROUP ? { name, ...t } : { name, people: t.people, expected: null };
  });
  let n = 0;
  for (const d of ends) for (const r of rows) if (activeOn(r, d)) n++;
  out.other_exits = n ? rows.filter((r) => r.exit != null && start <= r.exit && r.exit <= end && !r.voluntary).length / (n / MONTHS) * today.length : null;
  return out;
}
// The forecast as it would have been made a year ago, against what followed. It needs the leavers of two years.
export function backtest(rows, periodEnd) {
  const { start, end } = window(periodEnd), then = start - 1, before = window(then), left = rows.map((r) => r.exit).filter((x) => x != null && x >= before.start);
  if (!left.length || left.reduce((a, b) => Math.min(a, b)) > before.ends[1]) return null;
  const model = fit(rows, before.start, then, end);
  if (!model) return null;
  const past = rows.filter((r) => r.hire <= then).map((r) => {
    const q = { ...r };
    if (r.exit != null && r.exit > then) { q.exit = null; q.voluntary = false; }
    if (known(r.msp) && q.exit == null) q.msp = r.msp - wholeMonths(then, Math.min(r.exit ?? end, end));
    return q;
  });
  const f = outlook(past, then, {}, {}, model);
  return { made_on: iso(then), people: f.people, expected: f.expected, lo: f.lo, hi: f.hi, happened: rows.filter((r) => activeOn(r, then) && r.voluntary && r.exit != null && r.exit <= end).length };
}

function cmp(a, b) { return a < b ? -1 : a > b ? 1 : 0; }     // code-unit order, as Python sorts these strings
