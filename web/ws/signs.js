// Section 4: what goes with resigning, where, and how many carry it in each team. Counts only, never a person.
import { odds } from "../charts.js";

export const reading = (r) => (r.p < 0.01 ? "clear" : r.p < 0.05 ? "weak" : "none");
const PILL = { clear: "is-high", weak: "is-medium", none: "pill-none" };
export const terms = (A) => [...(A.result().drivers?.terms || [])].sort((x, y) => y.odds_ratio - x.odds_ratio);
export function says(A) {
  const { t } = A, up = terms(A).filter((r) => r.odds_ratio > 1 && reading(r) === "clear");
  return up.length ? t("siSay", { d: t(`s_${up[0].term}`).toLowerCase(), x: A.n(up[0].odds_ratio, 1), more: up.length > 1 ? t("siMore", { d: A.and(up.slice(1).map((r) => t(`s_${r.term}`).toLowerCase())) }) : "" }) : t("siNone");
}
export function render(A) {
  const { t, esc, $ } = A, r = A.result(), d = r.drivers, list = terms(A), places = d ? d.places.filter((p) => reading(p) !== "none").sort((x, y) => y.odds_ratio - x.odds_ratio) : [], top = Math.max(0.0001, ...r.team.map((x) => (x.two_or_more || 0) / x.active));
  const f2 = (x) => A.n(x, x < 10 ? 1 : 0), span = (x) => t("siTip", { x: A.n(x.odds_ratio, 2), a: A.n(x.lo, 2), b: A.n(x.hi, 2) });
  $("view-signs").innerHTML = `<h1 class="view-title">${esc(t("siTitle"))}</h1>${!d ? `<div class="s-card"><p>${esc(t("k_nomodel"))}</p></div>` : `<p class="view-sub">${esc(t("siSub", { d: A.date(r.start), n: A.n(d.n), e: A.n(d.events) }))}</p>
  <div class="s-card"><p class="say">${esc(says(A))}</p></div>
  <div class="s-card"><h2>${esc(t("siChart"))}</h2><p class="s-sub">${esc(t("siChartSub"))}</p>${odds({ rows: list.map((x) => ({ label: t(`s_${x.term}`), value: x.odds_ratio, lo: x.lo, hi: x.hi, sure: reading(x) !== "none", tip: `${t(`s_${x.term}`)}\n${span(x)}` })), fmt: (x, k) => A.n(x, k), title: t("siChart"), less: t("less"), more: t("more"), esc })}<p class="note">${esc(t("siNote"))}</p></div>
  <div class="s-card"><h2>${esc(t("siPlaces"))}</h2><p class="s-sub">${esc(t("siPlacesSub"))}</p>${places.length ? `<div class="s-table-wrap"><table class="s-table"><tr><th class="l">${esc(t("siPlace"))}</th><th>${esc(t("siOdds"))}</th><th>${esc(t("ci95"))}</th><th class="l">${esc(t("reading"))}</th></tr>${places.map((p) => `<tr><td class="l">${esc(A.group(p.dimension, p.name))}</td><td>×${A.n(p.odds_ratio, 2)}</td><td>${A.n(p.lo, 2)} – ${A.n(p.hi, 2)}</td><td class="l">${A.pill(p.odds_ratio < 1 ? "is-ok" : PILL[reading(p)], t(`r_${reading(p)}`))}</td></tr>`).join("")}</table></div>` : `<p>${esc(t("siNoPlace"))}</p>`}</div>`}
  <div class="s-card"><h2>${esc(t("teTitle"))}</h2><p class="s-sub">${esc(t("teSub", { n: A.E.SMALL_GROUP }))}</p><div class="s-table-wrap"><table class="s-table"><tr><th class="l">${esc(t("d_department"))}</th><th>${esc(t("employed"))}</th><th>${esc(t("teTwo"))}</th><th class="l">${esc(t("share"))}</th></tr>
    ${[...r.team].sort((x, y) => (y.two_or_more ?? -1) / y.active - (x.two_or_more ?? -1) / x.active).map((x) => `<tr><td class="l">${esc(x.department)}</td>${x.two_or_more === null ? `<td colspan="2">${esc(t("small", { n: A.E.SMALL_GROUP }))}</td><td class="l">–</td>` : `<td>${A.n(x.active)}</td><td>${A.n(x.two_or_more)}</td><td class="l"><span class="rate"><i style="--w:${x.two_or_more / x.active / top}"></i><b>${A.pct(x.two_or_more / x.active)}</b></span></td>`}</tr>`).join("")}</table></div></div>
  <div class="s-card rules"><h2>${esc(t("ruTitle"))}</h2><ul><li>${esc(t("ru1"))}</li><li>${esc(t("ru2"))}</li><li>${esc(t("ru3"))} <a href="https://github.com/D0M3N1C0X/hr-people-analytics/blob/main/docs/model_card.md">${esc(t("card"))}</a></li></ul></div>`;
}
