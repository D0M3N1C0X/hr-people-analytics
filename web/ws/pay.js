// Section 5: the gender pay gap on base, variable and total pay, for the company or a country, and group by group.
const SURE = 0.05;
export const by = (A) => A.S.pay.by.split("+");
export const overall = (A) => A.once(`pay ${A.S.pay.country}`, () => A.E.payOverall(A.rows(), A.end(), A.S.pay.country));
export const groups = (A) => A.once(`pay ${A.S.pay.country} ${A.S.pay.by}`, () => A.E.payGroups(A.rows(), A.end(), by(A), A.S.pay.country));
export const name = (A, g) => g.group.map((v, i) => A.group(by(A)[i], v)).join(", ");
const verdict = (g) => (g.p === null || g.p >= SURE ? "few" : Math.abs(g.gap) >= 0.05 ? "look" : "small");
export function says(A) {
  const { t } = A, p = overall(A), v = p.variable, x = t(p.mean_gap >= 0 ? "paLess" : "paMore", { x: A.pct(Math.abs(p.mean_gap), 1) });
  if (!v || p.mean_gap <= 0) return x;
  return `${x} ${v.points_variable > 0 ? t("paFrom", { a: A.n(v.points_base * 100, 1), b: A.n(v.points_variable * 100, 1) }) : t("paNoVar")}`;
}
export function render(A) {
  const { t, esc, $, S } = A, p = overall(A), countries = A.values("country"), dims = A.dims(), head = `<h1 class="view-title">${esc(t("paTitle"))}</h1>`;
  const choices = [["department", t("d_department")], ...(dims.includes("country") && !S.pay.country ? [["country", t("d_country")]] : []), ...(dims.includes("level") ? [["level", t("d_level")], ["department+level", t("paDL")]] : [])];
  if (!p && !S.pay.country) { $("view-pay").innerHTML = head + A.empty(t("paNone")); return; }
  const v = p?.variable, g = p ? groups(A) : [], seen = g.filter((x) => x.gap !== null), out = g.length - seen.length;
  const show = (x, d = 1) => A.pct(x, d);
  $("view-pay").innerHTML = `${head}<p class="view-sub">${esc(t("paSub"))}</p>
  ${countries.length > 1 ? `<div class="use"><label for="pay-country">${esc(t("d_country"))}</label><select class="s-select" id="pay-country">${A.options([["", t("allCountries")], ...countries.map((c) => [c, A.group("country", c)])], S.pay.country)}</select></div>` : ""}
  ${!p ? `<div class="s-card"><p>${esc(t("paNone"))}</p></div>` : `${A.kpis([[t(v ? "paTotal" : "paBase"), show(p.mean_gap), t("paMedianSub", { x: show(p.median_gap) }), true], ...(v ? [[t("paBase"), show(p.base_mean_gap), t("paMedianSub", { x: show(p.base_median_gap) })], [t("paVar"), show(v.mean_gap), t(v.mean_gap === null ? "paVarFew" : "paVarSub", { x: show(v.median_gap) })], [t("paGet"), `${A.pct(v.women_receiving)} / ${A.pct(v.men_receiving)}`, t("paGetSub")]] : [[t("people"), A.n(p.women + p.men), t("paPeople", { w: A.n(p.women), m: A.n(p.men) })]])])}
  <div class="s-card"><p class="say">${esc(says(A))}</p>${v ? `<div class="stack" role="img" aria-label="${esc(says(A))}">${p.mean_gap > 0 && v.points_base >= 0 && v.points_variable >= 0 ? `<i class="t-positive" style="flex:${v.points_base * 100}"></i><i class="t-negative" style="flex:${v.points_variable * 100}"></i>` : ""}</div>${p.mean_gap > 0 && v.points_base >= 0 && v.points_variable >= 0 ? `<div class="legend"><span><i class="t-positive"></i>${esc(t("paPtsBase"))}</span><span><i class="t-negative"></i>${esc(t("paPtsVar"))}</span></div>` : ""}` : `<p class="note">${esc(t("paNoColumn"))}</p>`}</div>
  <div class="s-card"><h2>${esc(t("paQ"))}</h2><p class="s-sub">${esc(t("paQSub"))}</p><div class="quarters">${p.women_by_quarter.map((x, i) => `<div><b>${esc(t(`q_${i}`))}</b><span class="track"><i class="t-positive" style="width:${x * 100}%"></i><i class="t-rest" style="width:${(1 - x) * 100}%"></i></span><strong>${A.pct(x)}</strong></div>`).join("")}</div><p class="note">${esc(t("paQNote", { x: A.pct(p.women / (p.women + p.men)) }))}</p></div>
  <div class="s-card"><h2>${esc(t("paGroups"))}</h2><p class="s-sub">${esc(t("paGroupsSub"))}</p><div class="use"><label for="pay-by">${esc(t("paBy"))}</label><select class="s-select" id="pay-by">${A.options(choices, S.pay.by)}</select></div>
    ${seen.length ? `<div class="s-table-wrap"><table class="s-table"><tr><th class="l">${esc(t("paGroup"))}</th><th>${esc(t("women"))}</th><th>${esc(t("men"))}</th><th>${esc(t("paTotalS"))}</th><th>${esc(t("paBaseS"))}</th><th class="l">${esc(t("reading"))}</th></tr>${seen.map((x) => `<tr><td class="l">${esc(name(A, x))}</td><td>${A.n(x.women)}</td><td>${A.n(x.men)}</td><td><b>${show(x.gap)}</b></td><td>${show(x.base_gap)}</td><td class="l">${A.pill({ few: "pill-none", small: "is-ok", look: "is-high" }[verdict(x)], t(`pv_${verdict(x)}`))}</td></tr>`).join("")}</table></div>` : ""}${out ? `<p class="note">${esc(t("paOut", { n: A.n(out), m: A.E.SMALL_GROUP }))}</p>` : ""}</div>
  <div class="s-card"><h2>${esc(t("paWhat"))}</h2><p>${esc(t("paWhatP"))}</p><p class="note">${esc(t("paTurn"))}</p><div class="s-actions no-print"><a class="s-btn is-small" href="https://d0m3n1c0x.github.io/pay-transparency-readiness-kit/tool/">${esc(t("paKit"))}</a></div></div>`}`;
  $("pay-country")?.addEventListener("change", (e) => { S.pay.country = e.target.value; if (S.pay.country && S.pay.by === "country") S.pay.by = "department"; A.touched(); render(A); $("pay-country").focus(); });
  $("pay-by")?.addEventListener("change", (e) => { S.pay.by = e.target.value; A.touched(); render(A); $("pay-by").focus(); });
}
export { verdict };
