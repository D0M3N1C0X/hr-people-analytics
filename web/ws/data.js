// Section 1: the file, its columns, how pay is written, the period, and what the check found.
import { matchColumns, normalise, readTable } from "../design/table.js";
import { dates } from "../design/values.js";
import { view } from "../shelf/shelf.js";
import { shelfStrip } from "../shelf/strip.js";
import { FIELDS, SMALL_GROUP, isVoluntary } from "../engine.js";

const PERSONAL = /^(nome|cognome|nominativo|dipendente|name|surname|first_name|last_name|full_name|employee_name|nome_e_cognome|cognome_e_nome|email|e_mail|indirizzo_email|email_address|mail|telefono|cellulare|phone|imie|nazwisko|vorname|nachname|nombre|apellidos?|codice_fiscale|pesel|iban|data_di_nascita|date_of_birth)$/;
const SHELF = { employee_id: "id", hire_date: "hire", exit_date: "exit", department: "department", country: "country", level: "level", gender: "gender", base_salary: "salary", bonus: "variable", fte: "fte" };
const $ = (id) => document.getElementById(id);
let A, strip;

// The twelve months end with the last month the file has a hire or a leaver in, never after today.
function guessEnd(rows, map) {
  const now = A.today(), found = ["hire", "exit"].filter((k) => map[k]).flatMap((k) => { const cells = rows.map((r) => r[map[k]]); return cells.map(dates(cells)); });
  return found.reduce((last, d) => (d && d <= now && d > last ? d : last), "").slice(0, 7) || now.slice(0, 7);
}
// Columns that name a person are dropped here, before anything is kept or saved.
function put(name, table) {
  const S = A.S, dropped = table.headers.filter((h) => PERSONAL.test(normalise(h))), headers = table.headers.filter((h) => !dropped.includes(h));
  S.file = { name, headers, dropped, decimalComma: table.decimalComma, lines: table.lines, rows: table.rows.map((r) => Object.fromEntries(headers.map((h) => [h, r[h]]))) };
  S.map = matchColumns(headers, FIELDS, undefined, { loose: true }).mapping;
  S.end = guessEnd(S.file.rows, S.map);
  settle();
}
// Choices that the new file cannot answer go back to one it can.
function settle() {
  const S = A.S;
  A.changed();
  const dims = A.dims();
  if (!dims.includes(S.cross.a)) S.cross.a = dims[0] || "department";
  if (!dims.includes(S.cross.b) || S.cross.b === S.cross.a) S.cross.b = dims.find((d) => d !== S.cross.a) || "tenure";
  for (const x of [S.pay, ...S.scenarios]) { if (x.country && !A.values("country").includes(x.country)) x.country = ""; if (x.department && !A.values("department").includes(x.department)) x.department = ""; }
  if (S.pay.by.includes("country") && !dims.includes("country") || S.pay.by.includes("level") && !dims.includes("level")) S.pay.by = "department";
  A.changed();
}
async function load(file, quiet) {
  try {
    const table = await readTable(file, { fields: FIELDS, loose: true });
    if (!table.rows.length) throw new Error(A.t("eEmpty"));
    if (!quiet) A.reset();
    put(file.name, table);
    A.fail("");
    if (!quiet) A.render();
    return true;
  } catch (e) { A.fail(A.t("eFile", { f: file.name, e: e.message })); return false; }
}
async function sample() {
  A.reset();
  try {
    const r = await fetch("sample_employees.csv");
    if (!r.ok) throw new Error(String(r.status));
    if (!(await load(new File([await r.blob()], "employees.csv"), true))) return;
  } catch (e) { return A.fail(A.t("eFile", { f: A.t("sampleBtn"), e: e.message })); }
  A.S.sample = true;
  $("company").value = A.S.company = "Velatura";
  A.changed(); A.go("overview");
}
// The staff list kept on this device for all the HR tools.
function shelf() {
  const back = Object.fromEntries(Object.entries(SHELF).map(([k, v]) => [v, k]));
  strip = shelfStrip({ at: $("shelf"), i18n: A.i18n,
    current: () => {
      const { file, map, sample: isSample, company, written, end } = A.S;
      if (!file) return null;
      const used = Object.entries(map).filter(([, h]) => h), extra = used.filter(([k]) => !back[k]).map(([, h]) => h);
      return { table: file, name: file.name, company, sample: isSample, extra, mapping: Object.fromEntries(used.filter(([k]) => back[k]).map(([k, h]) => [back[k], h])), answers: { multiplier: written.times, paid: written.paid, ...(end ? { snapshot: lastDay(end) } : {}) } };
    },
    use: (list) => {
      const v = view(list, { gone: true, euro: true }), m = Object.fromEntries(Object.entries(v.mapping).filter(([k]) => SHELF[k]).map(([k, h]) => [SHELF[k], h]));
      if (!m.hire || !m.exit) { A.fail(A.t("shelfShort")); return false; }
      A.reset();
      put(v.name, v.table);
      const taken = new Set(Object.values(m));
      A.S.map = { ...Object.fromEntries(Object.entries(A.S.map).filter(([k, h]) => !Object.values(SHELF).includes(k) && !taken.has(h))), ...m };
      A.S.fromShelf = true;
      A.S.written = { times: v.answers.multiplier || 1, paid: Boolean(v.answers.paid) };
      if (v.answers.snapshot) A.S.end = v.answers.snapshot.slice(0, 7);
      if (v.company) $("company").value = A.S.company = v.company;
      settle();
      A.fail(""); A.render();
    } });
}
const lastDay = (ym) => { const [y, m] = ym.split("-").map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
export function start(app) {
  A = app;
  const drop = $("drop"), input = $("file");
  input.addEventListener("change", (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) load(f); });
  drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("is-over"); });
  drop.addEventListener("dragleave", () => drop.classList.remove("is-over"));
  drop.addEventListener("drop", (e) => { e.preventDefault(); drop.classList.remove("is-over"); if (e.dataTransfer.files[0]) load(e.dataTransfer.files[0]); });
  $("sample").addEventListener("click", sample);
  shelf();
}

// ---- the check ------------------------------------------------------------------------------------------------------
export function check() {
  const { S, t } = A, out = [], add = (level, text) => out.push({ level, text }), has = (k) => Boolean(S.map[k]);
  const missing = FIELDS.filter((f) => f.required && !has(f.key));
  if (missing.length) { add("stop", t("k_missing", { d: A.and(missing.map((f) => t(`f_${f.key}`))) })); return out; }
  const { rows, errors } = A.read();
  if (!rows.length) { add("stop", t("k_none")); return out; }
  if (errors.length) { const e = errors[0]; add("look", t("k_rows", { n: A.n(errors.length), row: e.line, f: t(`f_${e.field}`), v: String(e.value ?? "") })); }
  if (!A.S.end || !A.ready()) { add("stop", t("k_nobody")); return out; }
  const r = A.result(), seen = new Set(), repeated = rows.filter((x) => seen.size === seen.add(x.id).size).length;
  if (repeated) add("look", t("k_twice", { n: A.n(repeated) }));
  if (!r.exits) add("look", t("k_noexits"));
  if (!has("exit_type")) add("look", t("k_notype"));
  else {
    const types = [...new Set(S.file.rows.filter((x) => String(x[S.map.exit] ?? "").trim()).map((x) => String(x[S.map.exit_type] ?? "").trim()))], name = (x) => (x ? `“${x}”` : t("blank")), yes = types.filter(isVoluntary), no = types.filter((x) => !isVoluntary(x));
    if (types.length) add(yes.length ? "ok" : "look", t("k_types", { a: yes.length ? A.and(yes.slice(0, 6).map(name)) : t("nothing"), b: no.length ? A.and(no.slice(0, 6).map(name)) : t("nothing") }));
  }
  if (r.exits && !A.model()) add("look", t("k_nomodel"));
  const future = rows.filter((x) => x.hire > A.window().end).length;
  if (future) add("ok", t("k_future", { n: A.n(future) }));
  if (has("country") && has("salary")) {
    const mid = (c) => { const xs = rows.filter((x) => x.country === c && x.salary).map((x) => x.salary).sort((a, b) => a - b); return xs[xs.length >> 1] || 0; }, pl = A.values("country").filter((c) => /^(pl|pol|poland|polska|polonia)$/i.test(c)), others = A.values("country").filter((c) => !pl.includes(c)).map(mid);
    if (pl.length && others.length && mid(pl[0]) > Math.max(...others)) add("look", t("k_currency"));
  }
  if (has("salary")) { const xs = rows.map((x) => x.salary).filter((x) => x > 0).sort((a, b) => a - b); if (xs.length && xs[xs.length >> 1] < 8000) add("look", t("k_low", { x: A.money(xs[xs.length >> 1]) })); }
  if (S.file.dropped?.length) add("ok", t("k_personal", { d: A.and(S.file.dropped.map((h) => `“${h}”`)) }));
  const lacks = [["country", "vCross"], ["gender", "vPay"], ["salary", "vPay"], ["variable", "vPay"], ["compa", "vSigns"], ["msp", "vSigns"], ["contract", "vSigns"], ["work_model", "vSigns"]].filter(([k]) => !has(k) && !(k === "compa" && has("band_mid")) && !(k === "variable" && has("commission"))).map(([k]) => t(`f_${k}`));
  if (lacks.length) add("ok", t("k_lacks", { d: A.and(lacks) }));
  if (!out.some((x) => x.level !== "ok")) add("ok", t("k_fine"));
  return out;
}

export function render() {
  const { S, t, esc } = A, box = $("data-steps");
  $("file-name").textContent = S.file?.name || "";
  $("drop").classList.toggle("is-done", Boolean(S.file));
  $("sample-note").hidden = !S.sample;
  strip.refresh();
  if (!S.file) { box.innerHTML = ""; return; }
  const found = check(), ORDER = { stop: 0, look: 1, ok: 2 };
  const field = ({ key, required }) => `<div class="s-field"><label for="m-${key}">${esc(t(`f_${key}`))}${required ? " *" : ""}</label><select id="m-${key}" data-map="${key}"><option value="">${esc(t("notInFile"))}</option>${S.file.headers.filter(Boolean).map((h) => `<option ${h === S.map[key] ? "selected" : ""}>${esc(h)}</option>`).join("")}</select>${["exit", "exit_type", "variable", "msp", "salary", "compa"].includes(key) ? `<small>${esc(t(`h_${key}`))}</small>` : ""}</div>`;
  const optional = FIELDS.filter((f) => !f.required), needed = FIELDS.filter((f) => f.required);
  box.innerHTML = `
  <div class="s-card"><h2><span class="s-step">2</span>${esc(t("s2"))}</h2><p class="s-sub">${esc(t("s2sub"))}</p>
    <div class="s-fields">${needed.map(field).join("")}</div><h3>${esc(t("s2more"))}</h3><div class="s-fields">${optional.map(field).join("")}</div></div>
  <div class="s-card"><h2><span class="s-step">3</span>${esc(t("s3"))}</h2><p class="s-sub">${esc(t("s3sub"))}</p><div class="s-fields">
    <div class="s-field"><label for="end">${esc(t("endL"))}</label><input type="month" id="end" value="${esc(S.end)}"></div>
    ${S.map.salary ? `<div class="s-field"><label for="times">${esc(t("timesL"))}</label><select id="times">${A.options([1, 12, 13, 14].map((n) => [n, t(`t_${n}`)]), S.written.times)}</select></div>` : ""}
    ${S.map.salary && S.map.fte ? `<div class="s-field"><label for="paid">${esc(t("paidL"))}</label><select id="paid">${A.options([["", t("paidNo")], ["1", t("paidYes")]], S.written.paid ? "1" : "")}</select></div>` : ""}</div></div>
  <div class="s-card"><h2><span class="s-step">4</span>${esc(t("s4"))}</h2><ul class="checks" id="found">${found.sort((a, b) => ORDER[a.level] - ORDER[b.level]).map((x) => `<li>${A.pill({ stop: "is-high", look: "is-medium", ok: "is-ok" }[x.level], t(`l_${x.level}`))}<p>${esc(x.text)}</p></li>`).join("")}</ul></div>
  <div class="run"><button type="button" class="s-btn is-primary" id="to-results" data-go="overview" ${found.some((x) => x.level === "stop") ? "disabled" : ""}>${esc(t("go"))}</button></div>`;
  const again = (id) => { settle(); render(); $(id)?.focus(); };
  box.querySelectorAll("[data-map]").forEach((s) => s.addEventListener("change", () => { S.map = { ...S.map, [s.dataset.map]: s.value }; again(s.id); }));
  $("end").addEventListener("change", (e) => { if (/^\d{4}-\d{2}$/.test(e.target.value)) { S.end = e.target.value; again("end"); } });
  $("times")?.addEventListener("change", (e) => { S.written.times = Number(e.target.value); again("times"); });
  $("paid")?.addEventListener("change", (e) => { S.written.paid = e.target.value === "1"; again("paid"); });
}
export { SMALL_GROUP };
