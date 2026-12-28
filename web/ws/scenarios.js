// Section 6: the resignations to expect in the next twelve months, and what up to three plans would change. The results are
// drawn apart from the fields, so a field keeps the cursor while its figures change.
import { ranges } from "../charts.js";
import { untyped } from "./overview.js";

const OWN = { below_band: ["target", "scTarget", 0.01], no_promotion: ["raise", "scRaise", 0.01], fixed_term: ["each", "scEach", 1], first_year: ["each", "scEach", 1], onsite: ["each", "scEach", 1] };
let detail = "department";
export const levers = (A) => A.signsUsed();
export const all = (A) => A.S.scenarios.map((s, i) => ({ i, s, name: A.scenarioName(i), r: A.outlook(s) }));
// What is inside a plan, in one line of words.
export function inside(A, s) {
  const { t } = A, on = A.scenario(s).levers, out = Object.entries(on).map(([k, v]) => t(`do_${k}`, { p: A.pct(v.share), x: A.n(v.target, 2), r: A.pct(v.raise || 0, Math.abs((v.raise || 0) * 100 % 1) > 1e-6 ? 1 : 0) })), where = [s.department, s.country && A.group("country", s.country)].filter(Boolean);
  if (s.market !== 1) out.unshift(t(s.market > 1 ? "do_easier" : "do_harder", { x: A.pct(Math.abs(s.market - 1)) }));
  return (out.length ? out.join("; ") : t("do_nothing")) + (where.length && Object.keys(on).length ? ` (${where.join(", ")})` : "");
}
export function payback(A, r) {
  const { t } = A;
  if (r.cost === null) return t("pbNoPay");
  if (!Object.keys(r.touched).length) return t("pbNone");
  if (r.cost === 0) return t("pbFree");
  if (r.break_even !== null) return t("pbShare", { x: A.pct(r.break_even) });
  return r.break_even_replacement === null ? t("pbNever") : t("pbReplace", { x: A.pct(r.break_even_replacement) });
}
export const says = (A) => { const f = A.outlook(); return A.t("scSay", { n: A.n(f.people), x: A.n(f.expected), r: A.range(f) }); };

function results(A) {
  const { t, esc, $ } = A, f = A.outlook(), list = all(A), dims = ["department", "country"].filter((d) => f[d].length > 1);
  if (!dims.includes(detail)) detail = dims[0] || "department";
  const cell = (l, x, cls = "") => `<td data-l="${esc(l)}" class="${cls}">${x}</td>`, sign = (x) => (x == null ? "–" : `<span class="${x > 0 ? "dn" : x < 0 ? "up" : ""}">${x > 0 ? "+" : ""}${esc(A.money(x))}</span>`);
  const avoid = (r) => (Math.abs(r.avoided) < 0.05 ? "–" : `${A.n(r.avoided)}<small>${esc(A.range({ lo: r.avoided_lo, hi: r.avoided_hi }))}</small>`);
  $("sc-out").innerHTML = `<div class="s-card"><h2>${esc(t("scChart"))}</h2><p class="s-sub">${esc(t("scChartSub"))}</p>
    ${ranges({ title: t("scChart"), xName: t("scAxis"), esc, fmt: (x) => A.n(x), line: f.expected, rows: [{ label: t("asIs"), r: f, lead: true }, ...list.map((x) => ({ label: x.name, r: x.r }))].map(({ label, r, lead }) => ({ label, lead, value: r.expected, lo: r.lo, hi: r.hi, tip: `${label}\n${t("scTip", { x: A.n(r.expected), r: A.range(r) })}` })) })}
    <div class="s-table-wrap"><table class="s-table cards" id="sc-table"><tr><th class="l">${esc(t("scenario"))}</th><th>${esc(t("reached"))}</th><th>${esc(t("expected"))}</th><th>${esc(t("avoided"))}</th><th>${esc(t("cost"))}</th><th>${esc(t("saved"))}</th><th>${esc(t("net"))}</th></tr>
    ${list.map(({ s, name, r }) => `<tr><td class="l wide"><b>${esc(name)}</b><small>${esc(inside(A, s))}</small><small class="pays">${esc(payback(A, r))}</small></td>${cell(t("reached"), A.n(Object.values(r.touched).reduce((p, q) => p + q, 0)))}${cell(t("expected"), A.n(r.expected))}${cell(t("avoided"), avoid(r))}${cell(t("cost"), esc(A.money(r.cost)))}${cell(t("saved"), esc(A.money(r.saved)))}${cell(t("net"), sign(r.net))}</tr>`).join("")}</table></div>
    <p class="note">${esc(t("scNote"))}</p></div>
  ${dims.length ? `<div class="s-card"><h2>${esc(t("scWhere"))}</h2><div class="use"><label for="sc-detail">${esc(t("scBy"))}</label><select class="s-select" id="sc-detail">${A.options(dims.map((d) => [d, t(`d_${d}`)]), detail)}</select></div><div class="s-table-wrap"><table class="s-table"><tr><th class="l">${esc(t(`d_${detail}`))}</th><th>${esc(t("people"))}</th><th>${esc(t("asIs"))}</th>${list.map((x) => `<th>${esc(x.name)}</th>`).join("")}</tr>
    ${f[detail].map((g, i) => `<tr><td class="l">${esc(A.group(detail, g.name))}</td><td>${A.n(g.people)}</td><td>${g.expected === null ? esc(t("small", { n: A.E.SMALL_GROUP })) : `<b>${A.n(g.expected)}</b><small>${esc(A.range(g))}</small>`}</td>${list.map((x) => `<td>${A.n(x.r[detail][i].expected)}</td>`).join("")}</tr>`).join("")}</table></div></div>` : ""}`;
  $("sc-detail")?.addEventListener("change", (e) => { detail = e.target.value; results(A); $("sc-detail").focus(); });
}

export function render(A) {
  const { t, esc, $, S } = A, f = A.outlook(), head = `<h1 class="view-title">${esc(t("scTitle"))}</h1>`;
  if (!f) { $("view-scenarios").innerHTML = head + A.empty(t("k_nomodel")); return; }
  const back = A.backtest(), used = levers(A), sure = new Map((A.result().drivers?.terms || []).map((x) => [x.term, x])), c = S.costs;
  const number = (id, attrs, value, step, max, unit, label) => `<span class="unit"><input type="number" id="${id}" ${attrs} value="${value}" min="0" max="${max}" step="${step}" aria-label="${esc(label)}"><span>${unit}</span></span>`;
  const show = (k, v) => (k === "each" ? v : k === "target" ? v : Math.round(v * 1000) / 10);
  const lever = (s, i, k) => {
    const on = s.on.includes(k), [own, label] = OWN[k], x = sure.get(k), id = `l-${i}-${k}`;
    return `<div class="lever ${on ? "is-on" : ""}"><label class="check"><input type="checkbox" id="${id}" data-lever="${k}" ${on ? "checked" : ""}><span>${esc(t(`l_${k}`))}${x && x.lo <= 1 ? `<small>${esc(t(x.odds_ratio <= 1 ? "linkNone" : "linkWeak"))}</small>` : ""}</span></label>${on ? `<div class="set"><div><label for="${id}-share">${esc(t("scShare"))}</label>${number(`${id}-share`, `data-lever="${k}" data-k="share"`, show("share", s.levers[k].share), 5, 100, "%", t("scShare"))}</div><div><label for="${id}-own">${esc(t(label))}</label>${number(`${id}-own`, `data-lever="${k}" data-k="${own}"`, show(own, s.levers[k][own]), own === "each" ? 50 : own === "target" ? 0.01 : 0.5, own === "each" ? 100000 : own === "target" ? 1.2 : 50, own === "each" ? "€" : own === "raise" ? "%" : "", t(label))}</div></div>` : ""}</div>`;
  };
  const card = (s, i) => `<fieldset class="s-card plan" data-i="${i}"><legend class="s-visually-hidden">${esc(A.scenarioName(i))}</legend><div class="s-field"><label for="n-${i}">${esc(t("scName"))}</label><input id="n-${i}" data-f="name" maxlength="40" value="${esc(s.name)}" placeholder="${esc(t(`sc_${i}`))}"></div>
    <div class="s-field"><label for="k-${i}">${esc(t("scMarket"))}</label><select id="k-${i}" data-f="market">${A.options([0.75, 0.9, 1, 1.1, 1.25, 1.5].map((m) => [m, m === 1 ? t("mkSame") : t(m > 1 ? "mkEasier" : "mkHarder", { x: A.pct(Math.abs(m - 1)) })]), s.market)}</select></div>
    ${["department", "country"].filter((d) => A.values(d).length > 1).map((d) => `<div class="s-field"><label for="${d}-${i}">${esc(t(`for_${d}`))}</label><select id="${d}-${i}" data-f="${d}">${A.options([["", t(d === "country" ? "allCountries" : "allDepts")], ...A.values(d).map((v) => [v, A.group(d, v)])], s[d])}</select></div>`).join("")}
    <h3>${esc(t("scDo"))}</h3>${used.length ? used.map((k) => lever(s, i, k)).join("") : `<p class="note">${esc(t("scNoSigns"))}</p>`}</fieldset>`;
  $("view-scenarios").innerHTML = `${head}<p class="view-sub">${esc(t("scSub"))}</p>${untyped(A)}
  ${A.kpis([[t("kNext"), A.n(f.expected), t("kNextSub", { r: A.range(f) }), true], [t("kNow"), A.n(f.people), t("kNowSub", { d: A.date(A.result().end) })], [t("kOther"), f.other_exits === null || !S.map.exit_type ? "–" : A.n(f.other_exits), t(S.map.exit_type ? "kOtherSub" : "kOtherAny")], [t("kBack"), back ? A.n(back.happened) : "–", back ? t("kBackSub", { x: A.n(back.expected), r: A.range(back) }) : t("kBackNone")]])}
  <div class="s-card"><h2>${esc(t("asTitle"))}</h2><p class="s-sub">${esc(t("asSub"))}</p><div class="s-fields by-three">
    ${[["cause", "asCause", "asCauseH", 100], ["replacement", "asRepl", "asReplH", 300], ["oncost", "asOn", "asOnH", 100]].map(([k, l, h, max]) => `<div class="s-field"><label for="c-${k}">${esc(t(l))}</label>${number(`c-${k}`, `data-cost="${k}"`, Math.round(c[k] * 1000) / 10, 5, max, "%", t(l))}<small>${esc(t(h))}</small></div>`).join("")}</div></div>
  <div class="plans">${S.scenarios.map(card).join("")}</div><div id="sc-out" aria-live="polite"></div>
  <div class="s-card"><h2>${esc(t("caTitle"))}</h2><ul class="plain"><li>${esc(t("ca1"))}</li><li>${esc(t("ca2"))}</li><li>${esc(t("ca3"))}</li><li>${esc(t("ca4"))}</li></ul></div>`;
  results(A);
  const box = $("view-scenarios");
  const figure = (el, percent) => { const x = Number(el.value); return el.value === "" || !(x >= 0) || x > Number(el.max) ? null : percent ? x / 100 : x; };
  box.querySelectorAll("[data-cost]").forEach((el) => el.addEventListener("input", () => { const x = figure(el, true); el.toggleAttribute("aria-invalid", x === null); if (x !== null) { c[el.dataset.cost] = x; A.touched(); results(A); } }));
  box.querySelectorAll("fieldset").forEach((set) => {
    const s = S.scenarios[Number(set.dataset.i)];
    set.querySelectorAll("[data-f]").forEach((el) => el.addEventListener(el.tagName === "SELECT" ? "change" : "input", () => { s[el.dataset.f] = el.dataset.f === "market" ? Number(el.value) : el.dataset.f === "name" ? el.value.trim() : el.value; A.touched(); results(A); }));
    set.querySelectorAll("input[type=checkbox]").forEach((el) => el.addEventListener("change", () => { const k = el.dataset.lever; s.on = el.checked ? [...s.on, k] : s.on.filter((x) => x !== k); A.touched(); render(A); $(el.id).focus(); }));
    set.querySelectorAll("[data-k]").forEach((el) => el.addEventListener("input", () => { const k = el.dataset.k, x = figure(el, k === "share" || k === "raise"); el.toggleAttribute("aria-invalid", x === null); if (x !== null) { s.levers[el.dataset.lever][k] = x; A.touched(); results(A); } }));
  });
}
