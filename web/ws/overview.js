// Section 2: how many leave, from where, and how long people stay.
import { bars, curves } from "../charts.js";

const LOOK = { all: { color: "ink-2", dash: "6 5" }, at: { color: "main" }, below: { color: "other" } };
export const lead = (A) => {
  const { t } = A, r = A.result(), d = r.departments.filter((x) => x.avg_headcount >= A.E.SMALL_GROUP), top = d[0];
  if (!r.voluntary) return t("ovNobody");
  return t(top && d.length > 1 ? "ovSay" : "ovSayOne", { n: A.n(r.voluntary), x: A.pct(r.voluntary_rate, 1), d: top?.name, y: A.pct(top?.rate, 1) });
};
// Without a column for the kind of exit, dismissals are in the figures too: said next to them, not only on the data page.
export const untyped = (A) => (A.S.map.exit_type ? "" : `<p class="warn" data-untyped>${A.esc(A.t("k_notype"))}</p>`);
function places(A, key, dim) {
  const { t, esc } = A, r = A.result(), rows = r[key].filter((x) => x.avg_headcount >= A.E.SMALL_GROUP);
  if (rows.length < 2) return "";
  return `<div class="s-card"><h2>${esc(t(`ov_${key}`))}</h2><p class="s-sub">${esc(t("ovPlacesSub"))}</p>${bars({ title: t(`ov_${key}`), esc, line: r.voluntary_rate || 0, lineLabel: `${t("company_")} ${A.pct(r.voluntary_rate, 1)}`, fmt: (x) => A.pct(x, 1), rows: rows.map((x) => ({ label: A.group(dim, x.name), value: x.rate, tip: t("ovTip", { d: A.group(dim, x.name), n: A.n(x.voluntary), h: A.n(x.avg_headcount) }) })) })}${rows.length < r[key].length ? `<p class="note">${esc(t("smallOut", { n: A.E.SMALL_GROUP }))}</p>` : ""}</div>`;
}
export function render(A) {
  const { t, esc, $ } = A, r = A.result(), s = r.survival, f = A.outlook(), lines = A.curves(), when = ["12", "24", "36"], by = { all: r.survival, at: r.survival_at, below: r.survival_below };
  $("view-overview").innerHTML = `<h1 class="view-title">${esc(t("ovTitle"))}</h1><p class="view-sub">${esc(t("ovSub", { a: A.date(r.start), b: A.date(r.end) }))}</p>
  ${A.kpis([[t("kVol"), A.pct(r.voluntary_rate, 1), t("kVolSub", { n: A.n(r.voluntary), h: A.n(r.avg_headcount) }), true], [t("kAll"), A.pct(r.exit_rate, 1), t(A.S.map.exit_type ? "kAllSub" : "kAllSubAny", { n: A.n(r.exits) })], [t("kYear"), A.pct(s?.["12"]), t("kYearSub")], [t("kNext"), f ? A.n(f.expected) : "–", f ? t("kNextSub", { r: A.range(f) }) : t("kNextNone")]])}
  <div class="s-card"><p class="say">${esc(lead(A))}</p>${untyped(A)}</div>
  <div class="split">${places(A, "departments", "department")}${places(A, "countries", "country")}</div>
  ${lines.length ? `<div class="s-card"><h2>${esc(t("suTitle"))}</h2><p class="s-sub">${esc(t("suSub"))}</p><div class="beside"><div><div class="legend">${lines.map((l) => `<span style="color:var(--${LOOK[l.key].color})"><i class="ln ${l.key === "all" ? "is-1" : ""}"></i><b>${esc(t(`su_${l.key}`))}</b></span>`).join("")}</div>
    ${curves({ series: lines.map((l) => ({ name: t(`su_${l.key}`), points: l.points, ...LOOK[l.key] })), fmt: (x) => A.pct(x), title: t("suTitle"), xName: t("suAxis"), esc })}</div><div><div class="s-table-wrap"><table class="s-table tight"><tr><th class="l">${esc(t("suHere"))}</th>${when.map((m) => `<th>${esc(t(`y_${m}`))}</th>`).join("")}</tr>${lines.map((l) => `<tr><td class="l">${esc(t(`su_${l.key}`))}</td>${when.map((m) => `<td>${A.pct(by[l.key]?.[m])}</td>`).join("")}</tr>`).join("")}</table></div>
    <p class="note">${esc(t("suNote"))}</p></div></div></div>` : ""}`;
}
