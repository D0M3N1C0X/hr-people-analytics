// The page: what the person loaded and decided, kept in one object, and the seven sections that show it. The arithmetic is
// in engine.js, checked against its Python twin. Nothing here talks to a server, and no section names a person.
import { createI18n } from "./design/i18n.js";
import { applyMapping, download } from "./design/table.js";
import * as E from "./engine.js";
import { TEXT } from "./text.js";
import * as wf from "./workfile.js";
import * as data from "./ws/data.js";
import * as overview from "./ws/overview.js";
import * as cross from "./ws/cross.js";
import * as signs from "./ws/signs.js";
import * as pay from "./ws/pay.js";
import * as scenarios from "./ws/scenarios.js";
import * as documents from "./ws/documents.js";

const VIEWS = { data, overview, cross, signs, pay, scenarios, documents };
const i18n = createI18n(TEXT, "en"), t = i18n.t, $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// file: { name, headers, rows, decimalComma }. map: which column is which. end: the last month of the twelve, "2026-06".
// written: how base pay is written. Each scenario keeps every action's settings; `on` says which are part of it.
const settings = () => ({ below_band: { share: 1, target: 0.95 }, no_promotion: { share: 0.25, raise: 0.05 }, fixed_term: { share: 0.5, each: 0 }, first_year: { share: 1, each: 500 }, onsite: { share: 0.5, each: 0 } });
const plan = (on, market = 1) => ({ name: "", department: "", country: "", market, on, levers: settings() });
const fresh = () => ({ company: "", sample: false, fromShelf: false, file: null, map: {}, end: "", written: { times: 1, paid: false }, cross: { a: "department", b: "country" }, pay: { country: "", by: "department" }, scenarios: [plan(["below_band"]), plan(["no_promotion", "fixed_term"]), plan([], 1.25)], costs: { ...E.COSTS } });
const A = { i18n, t, $, esc, download, fresh, E, S: fresh(), view: "data" };

// ---- words and figures ------------------------------------------------------------------------------------------
const zero = (x, d) => (Math.abs(x) < 0.5 * 10 ** -d ? 0 : x);
A.n = (x, d = 0) => (x == null ? "–" : i18n.number(zero(x, d), d).replace("-", "−"));
A.pct = (x, d = 0) => (x == null ? "–" : i18n.percent(zero(x, d + 2), d).replace(/ /g, "\u00a0").replace("-", "−"));
A.money = (x) => { if (x == null) return "–"; const v = Number(x.toPrecision(3)); return i18n.money(v === 0 ? 0 : v, 0).replace(/ /g, "\u00a0"); };
A.date = (d) => new Date(typeof d === "number" ? d * 864e5 : `${d}T00:00:00Z`).toLocaleDateString(i18n.lang === "it" ? "it-IT" : "en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
A.today = () => new Date().toISOString().slice(0, 10);
A.and = (xs) => new Intl.ListFormat(i18n.lang === "it" ? "it" : "en-GB").format(xs);
A.range = (r, f = A.n) => t("range", { a: f(r.lo), b: f(r.hi) });
// The group of a dimension as people say it: a country's name for its code, the page's own words for its own groups.
const OWN = { contract: { fixed: "g_fixed", permanent: "g_permanent" }, work_model: { onsite: "g_onsite", other: "g_other" }, gender: { F: "women", M: "men" }, tenure: { "under 1": "g_t0", "1-2": "g_t1", "3-5": "g_t2", "6+": "g_t3" } };
A.group = (dim, v) => {
  if (OWN[dim]?.[v]) return t(OWN[dim][v]);
  if (dim === "country" && /^[A-Z]{2}$/.test(v)) { try { return new Intl.DisplayNames([i18n.lang === "it" ? "it" : "en"], { type: "region" }).of(v); } catch { /* not a country code */ } }
  return v;
};
A.fail = (text) => { const m = $("error"); m.textContent = text || ""; m.className = `s-msg is-error${text ? " is-shown" : ""}`; if (text) m.scrollIntoView({ block: "center" }); };
A.pill = (kind, text) => `<span class="s-pill ${kind}">${esc(text)}</span>`;
A.kpis = (list, cls = "") => `<div class="s-kpis ${cls}">${list.map(([k, v, s, lead]) => `<div class="s-kpi ${lead ? "is-lead" : ""}"><div class="k">${esc(k)}</div><div class="v">${esc(v)}</div><small>${esc(s)}</small></div>`).join("")}</div>`;
A.options = (list, value) => list.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(value) ? "selected" : ""}>${esc(l)}</option>`).join("");
A.empty = (text) => `<div class="s-card empty"><p>${esc(text)}</p><button type="button" class="s-btn" data-go="data">${esc(t("vData"))}</button></div>`;

// ---- the figures, computed once until something changes -----------------------------------------------------------
let memo = new Map();
A.once = (key, make) => { if (!memo.has(key)) memo.set(key, make()); return memo.get(key); };
// The file as the engine reads it: { rows, errors }. Base pay becomes yearly full-time pay here, once.
A.read = () => A.once("read", () => {
  const { file, map, written } = A.S, rows = [], errors = [];
  if (!file || E.FIELDS.some((f) => f.required && !map[f.key])) return { rows, errors };
  applyMapping(file.rows, map).forEach((raw, i) => {
    const { row, error } = E.canonicalRow(raw, file.decimalComma);
    if (error) { errors.push({ line: file.lines?.[i] ?? i + 2, field: error[0], value: error[1] }); return; }
    if (row.salary != null) {
      const part = written.paid && row.fte ? row.fte : 1;
      row.salary = row.salary * written.times / part;
      if (part !== 1 && row.compa != null && !map.compa) row.compa /= part;             // the band is for full time
    }
    rows.push(row);
  });
  return { rows, errors };
});
A.rows = () => A.read().rows;
A.end = () => E.parseDate(`${A.S.end}-01`);
A.window = () => A.once("window", () => E.window(A.end()));
A.result = () => A.once("result", () => E.analyse(A.rows(), A.end()));
A.model = () => A.once("model", () => { const { start, end } = A.window(); return E.fit(A.rows(), start, end, end); });
A.curves = () => A.once("curves", () => [["all", () => true], ...(A.result().survival_at ? [["at", (r) => r.compa != null && r.compa >= 0.92], ["below", (r) => r.compa != null && r.compa < 0.92]] : [])].map(([k, keep]) => ({ key: k, points: E.curve(A.rows(), A.end(), keep) })).filter((c) => c.points.length));
A.dims = () => A.once("dims", () => E.DIMENSIONS.filter((d) => new Set(A.rows().map((r) => E.value(r, d, A.window().end)).filter(Boolean)).size > 1));
A.values = (dim) => A.once(`values ${dim}`, () => [...new Set(A.rows().map((r) => r[dim]).filter(Boolean))].sort((a, b) => A.group(dim, a).localeCompare(A.group(dim, b))));
A.cross = () => { const { a, b } = A.S.cross; return A.once(`cross ${a} ${b}`, () => E.cross(A.rows(), A.end(), a, b)); };
A.backtest = () => A.once("backtest", () => E.backtest(A.rows(), A.end()));
A.signsUsed = () => (A.model()?.names || []).filter(([k]) => k === "sign").map(([, s]) => s);
A.scenario = (s) => ({ department: s.department, country: s.country, market: s.market, levers: Object.fromEntries(s.on.filter((k) => A.signsUsed().includes(k)).map((k) => [k, s.levers[k]])) });
A.outlook = (s) => { const asked = s ? A.scenario(s) : {}; return A.once(`outlook ${JSON.stringify([asked, A.S.costs])}`, () => E.outlook(A.rows(), A.end(), asked, A.S.costs, A.model())); };
A.scenarioName = (i) => A.S.scenarios[i].name || t(`sc_${i}`);

// ---- what the page shows ------------------------------------------------------------------------------------------
let dirty = false, fileName = "";
A.ready = () => Boolean(A.S.file && A.S.end) && A.once("ready", () => A.rows().length > 0 && A.result().avg_headcount > 0);
A.changed = () => { memo = new Map(); dirty = true; chrome(); };
A.touched = () => { dirty = true; chrome(); };
A.render = () => { VIEWS[A.view].render(A); chrome(); };
const open = (v) => v === "data" || A.ready();
function chrome() {
  document.querySelectorAll("#line button").forEach((b) => {
    b.disabled = !open(b.dataset.v);
    if (b.dataset.v === A.view) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
  });
  document.querySelectorAll("[data-view]").forEach((v) => { v.hidden = v.dataset.view !== A.view; });
  const any = Boolean(A.S.file || dirty);
  $("save").disabled = $("clear").disabled = !any;
  $("save-state").textContent = !any || A.S.sample ? "" : dirty ? t("unsaved") : fileName ? t("saved") : "";
  document.title = A.S.company ? `${A.S.company} · ${t("docTitle")}` : t("docTitle");
}
A.go = (view, push = true) => {
  if (!VIEWS[view] || !open(view)) view = "data";
  A.view = view;
  A.render();
  if (push) { history.pushState({ view }, "", `#${view}`); scrollTo({ top: 0 }); }
  document.querySelector(`#line [data-v="${view}"]`).scrollIntoView({ block: "nearest", inline: "center" });
};
document.addEventListener("click", (e) => { const b = e.target.closest?.("[data-go]"); if (b) A.go(b.dataset.go); });
document.querySelectorAll("#line button").forEach((b) => b.addEventListener("click", () => A.go(b.dataset.v)));
addEventListener("popstate", () => A.go(location.hash.slice(1) || "data", false));
$("company").addEventListener("input", (e) => { A.S.company = e.target.value.trim(); A.touched(); });

// a small label beside the pointer, for the charts
const tip = $("tip");
document.addEventListener("pointermove", (e) => {
  const at = e.target.closest?.("[data-tip]");
  tip.hidden = !at;
  if (!at) return;
  tip.textContent = at.dataset.tip;
  const r = tip.getBoundingClientRect();
  tip.style.left = `${Math.max(8, Math.min(innerWidth - r.width - 8, e.clientX + 14))}px`;
  tip.style.top = `${e.clientY + 20 + r.height > innerHeight ? e.clientY - r.height - 12 : e.clientY + 20}px`;
});

// ---- the working file ---------------------------------------------------------------------------------------------
const dialog = $("dialog");
let onPassword = null;
function ask(title, text, twice, action) {
  $("dialog-title").textContent = $("dialog-ok").textContent = title;
  $("dialog-text").textContent = text;
  $("twice").hidden = $("password-help").hidden = !twice;
  $("password").value = $("password-2").value = "";
  $("password").autocomplete = twice ? "new-password" : "current-password";
  $("dialog-error").className = "s-msg is-error";
  onPassword = action;
  dialog.showModal();
}
$("dialog-cancel").addEventListener("click", () => dialog.close());
$("dialog-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("dialog-ok").disabled = true;
  try { await onPassword($("password").value); dialog.close(); } catch (err) {
    $("dialog-error").textContent = { short: t("eShort"), different: t("eDifferent"), format: t("e_format"), version: t("e_version"), password: t("e_password") }[err.message] || err.message;
    $("dialog-error").className = "s-msg is-error is-shown";
  } finally { $("dialog-ok").disabled = false; }
});
$("save").addEventListener("click", () => ask(t("lSaveT"), t("lSaveP"), true, async (pw) => {
  if (pw.length < wf.MIN_PASSWORD) throw new Error("short");
  if (pw !== $("password-2").value) throw new Error("different");
  fileName = `${t("fileName")}_${A.today()}.retention`;
  download(await wf.lock({ state: A.S }, pw), fileName, "application/json");
  dirty = false;
  chrome();
}));
$("open").addEventListener("click", () => $("file-work").click());
$("file-work").addEventListener("change", async (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (!f) return;
  const text = await f.text();
  ask(t("lOpenT"), t("lOpenP"), false, async (pw) => {
    const { state } = await wf.unlock(text, pw);
    A.S = { ...fresh(), ...state };
    fileName = f.name;
    A.fail("");
    A.changed();
    dirty = false;
    $("company").value = A.S.company;
    A.go(A.ready() ? "overview" : "data");
  });
});
A.reset = () => { A.S = { ...fresh(), company: A.S.sample ? "" : A.S.company }; $("company").value = A.S.company; fileName = ""; memo = new Map(); };
$("clear").addEventListener("click", () => {
  if (!confirm(t("clearAsk"))) return;
  A.S = fresh(); $("company").value = ""; fileName = ""; memo = new Map();
  A.fail(""); dirty = false;
  A.go("data");
});
addEventListener("beforeunload", (e) => { if (dirty && !A.S.sample) e.preventDefault(); });

// ---- start --------------------------------------------------------------------------------------------------------
i18n.apply();
i18n.onChange(() => A.render());
matchMedia("(max-width: 599px)").addEventListener("change", () => A.render());
data.start(A);
document.querySelectorAll("[data-wait]").forEach((b) => { b.disabled = false; });
A.go(location.hash.slice(1) || "data", false);
if (location.protocol === "https:" && "serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
