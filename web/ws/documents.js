// Section 7: the note for management and the workbook. No document names a person, and small groups stay out of both.
import { writeXlsx } from "../design/xlsx.js";
import { toHtml, writeDocx } from "../docx.js";
import { mark, says as crossSays } from "./cross.js";
import { lead } from "./overview.js";
import { groups, name as payName, overall, says as paySays, verdict } from "./pay.js";
import { all, inside, payback, says as outlookSays } from "./scenarios.js";
import { reading, says as signsSay, terms } from "./signs.js";

let open = false;
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document", XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
export function note(A) {
  const { t, S } = A, r = A.result(), f = A.outlook(), d = r.drivers, p = overall(A), big = (x) => x.avg_headcount >= A.E.SMALL_GROUP;
  const out = [{ h1: t("nTitle") }, { small: [S.company && `${S.company}.`, t("nDraft", { d: A.date(A.today()) }), t("ovSub", { a: A.date(r.start), b: A.date(r.end) })].filter(Boolean).join(" ") }, { h2: t("ovTitle") }, { p: `**${lead(A)}**` }, ...(S.map.exit_type ? [] : [{ p: t("k_notype") }])];
  for (const [key, dim] of [["departments", "department"], ["countries", "country"]]) if (r[key].filter(big).length > 1) out.push({ table: [[t(`d_${dim}`), t("avgHead"), t("resigned"), t("kVol")], ...r[key].filter(big).map((x) => [A.group(dim, x.name), A.n(x.avg_headcount), A.n(x.voluntary), A.pct(x.rate, 1)])] });
  if (r.survival) out.push({ p: t("nStay", { a: A.pct(r.survival["12"]), b: A.pct(r.survival["24"]), c: A.pct(r.survival["36"]) }) });
  if (A.dims().length > 1) out.push({ h2: t("crTitle") }, { p: crossSays(A) });
  if (d) out.push({ h2: t("siTitle") }, { p: signsSay(A) }, { table: [[t("sign"), t("siOdds"), t("ci95"), t("reading")], ...terms(A).map((x) => [t(`s_${x.term}`), A.n(x.odds_ratio, 2), `${A.n(x.lo, 2)} – ${A.n(x.hi, 2)}`, t(`r_${reading(x)}`)])] }, { small: t("siNote") });
  if (p) out.push({ h2: t("paTitle") }, { p: `${S.pay.country ? `${A.group("country", S.pay.country)}: ` : ""}${paySays(A)}` });
  if (f) out.push({ h2: t("scTitle") }, { p: `**${outlookSays(A)}**` }, { table: [[t("scenario"), t("expected"), t("avoided"), t("cost"), t("saved"), t("net")], ...all(A).map((x) => [x.name, A.n(x.r.expected), A.n(x.r.avoided), A.money(x.r.cost), A.money(x.r.saved), A.money(x.r.net)])] },
    ...all(A).map((x) => ({ li: `**${x.name}**: ${inside(A, x.s)}. ${payback(A, x.r)}` })), { p: t("nAssume", { a: A.pct(S.costs.cause), b: A.pct(S.costs.replacement), c: A.pct(S.costs.oncost) }) });
  out.push({ h2: t("nLimits") }, ...(f ? [{ li: t("ca1") }, { li: t("ca2") }] : []), { li: t("nl1") }, { li: t("ru2") });
  return out;
}
export function workbook(A) {
  const { t } = A, r4 = (x) => (x == null ? null : Math.round(x * 1e4) / 1e4), r = A.result(), f = A.outlook(), small = A.E.SMALL_GROUP, p = overall(A), x = A.dims().length > 1 ? A.cross() : null, { a, b } = A.S.cross;
  const place = (key, dim) => r[key].filter((g) => g.avg_headcount >= small).map((g) => [t(`d_${dim}`), A.group(dim, g.name), r4(g.avg_headcount), g.voluntary, r4(g.rate)]), out = [{ name: t("x_turnover"), widths: [18, 28, 20, 16, 20], rows: [["", "", t("avgHead"), t("resigned"), t("kVol")], [t("company_"), "", r4(r.avg_headcount), r.voluntary, r4(r.voluntary_rate)], ...place("departments", "department"), ...place("countries", "country")] }];
  if (r.survival) out.push({ name: t("x_stay"), widths: [36, 12, 12, 12], rows: [[t("suHere"), t("y_12"), t("y_24"), t("y_36")], ...[["all", r.survival], ["at", r.survival_at], ["below", r.survival_below]].filter(([, s]) => s).map(([k, s]) => [t(`su_${k}`), r4(s["12"]), r4(s["24"]), r4(s["36"])])] });
  if (x) out.push({ name: t("x_cross"), widths: [26, 26, 18, 14, 14, 14, 34], rows: [[t(`d_${a}`), t(`d_${b}`), t("avgHead"), t("resigned"), t("kVol"), t("crExp"), t("reading")], ...x.cells.map((c) => (c.hidden ? [A.group(a, c.a), A.group(b, c.b), t("notShown")] : [A.group(a, c.a), A.group(b, c.b), r4(c.avg_headcount), c.voluntary, r4(c.rate), r4(c.expected), t(`cr_${mark(c)}`)]))] });
  if (r.drivers) out.push({ name: t("x_signs"), widths: [40, 14, 12, 12, 12, 18], rows: [[t("sign"), t("siOdds"), t("low"), t("high"), "p", t("reading")], ...terms(A).map((k) => [t(`s_${k.term}`), r4(k.odds_ratio), r4(k.lo), r4(k.hi), r4(k.p), t(`r_${reading(k)}`)]), ...r.drivers.places.map((k) => [A.group(k.dimension, k.name), r4(k.odds_ratio), r4(k.lo), r4(k.hi), r4(k.p), t(`r_${reading(k)}`)])] });
  out.push({ name: t("x_teams"), widths: [28, 14, 26], rows: [[t("d_department"), t("employed"), t("teTwo")], ...r.team.map((k) => (k.two_or_more === null ? [k.department, t("small", { n: small })] : [k.department, k.active, k.two_or_more]))] });
  if (p) out.push({ name: t("x_pay"), widths: [40, 14, 14, 14, 14, 22], rows: [["", t("paMean"), t("paMedian")], [t(p.variable ? "paTotal" : "paBase"), r4(p.mean_gap), r4(p.median_gap)], ...(p.variable ? [[t("paBase"), r4(p.base_mean_gap), r4(p.base_median_gap)], [t("paVar"), r4(p.variable.mean_gap), r4(p.variable.median_gap)]] : []), [], [t("paGroup"), t("women"), t("men"), t("paTotalS"), t("paBaseS"), t("reading")], ...groups(A).filter((g) => g.gap !== null).map((g) => [payName(A, g), g.women, g.men, r4(g.gap), r4(g.base_gap), t(`pv_${verdict(g)}`)])] });
  if (f) {
    const list = [{ name: t("asIs"), r: f }, ...all(A)], whole = (k, x) => (k.s && k.r[x] !== null ? Math.round(k.r[x]) : null), line = (n, v) => [n, r4(v.expected), r4(v.lo), r4(v.hi)];
    out.push({ name: t("x_scenarios"), widths: [34, 14, 12, 12, 14, 14, 14, 14, 60], rows: [[t("scenario"), t("expected"), t("low"), t("high"), t("avoided"), t("cost"), t("saved"), t("net"), ""], ...list.map((k) => [...line(k.name, k.r), r4(k.r.avoided), whole(k, "cost"), whole(k, "saved"), whole(k, "net"), k.s ? `${inside(A, k.s)}. ${payback(A, k.r)}` : ""]), [], [t("asCause"), A.S.costs.cause], [t("asRepl"), A.S.costs.replacement], [t("asOn"), A.S.costs.oncost]] });
    out.push({ name: t("x_where"), widths: [18, 28, 12, ...list.map(() => 20)], rows: [["", "", t("people"), ...list.map((k) => k.name)], ...["department", "country"].flatMap((d) => f[d].filter((g) => g.expected !== null).map((g) => [t(`d_${d}`), A.group(d, g.name), g.people, ...list.map((k) => r4(k.r[d].find((q) => q.name === g.name).expected))]))] });
  }
  return out;
}
export function render(A) {
  const { t, esc, $ } = A, base = `${t("fileName")}_${A.today()}`;
  const box = (k, buttons) => `<div class="doc"><h3>${esc(t(k))}</h3><p>${esc(t(`${k}Sub`))}</p><div class="s-actions">${buttons.map(([id, label]) => `<button type="button" class="s-btn is-small" id="${id}">${esc(t(label))}</button>`).join("")}</div></div>`;
  $("view-documents").innerHTML = `<h1 class="view-title no-print">${esc(t("doTitle"))}</h1><div class="s-card"><p class="s-sub no-print">${esc(t("doSub"))}</p>
    <div class="docs no-print">${box("dNote", [["d-read", "read"], ["d-word", "word"], ["d-print", "print"]])}${box("dExcel", [["d-excel", "download"]])}</div>
    <div class="sheet" id="sheet" ${open ? "" : "hidden"}>${open ? toHtml(note(A)) : ""}</div></div>`;
  $("d-read").setAttribute("aria-expanded", String(open));
  $("d-read").addEventListener("click", () => { open = !open; render(A); $("d-read").focus(); if (open) $("sheet").scrollIntoView({ block: "start" }); });
  $("d-word").addEventListener("click", () => A.download(writeDocx(note(A), { title: t("nTitle"), lang: A.i18n.lang === "it" ? "it-IT" : "en-GB" }), `${base}.docx`, DOCX));
  $("d-excel").addEventListener("click", () => A.download(writeXlsx(workbook(A)), `${base}.xlsx`, XLSX));
  $("d-print").addEventListener("click", () => { open = true; render(A); setTimeout(() => print(), 60); });
}
