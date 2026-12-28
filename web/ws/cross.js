// Section 3: turnover by two things at once, against what each of the two explains on its own.
const SURE = 0.05;
export const standing = (A) => A.cross().cells.filter((c) => !c.hidden && c.p < SURE).sort((a, b) => a.p - b.p);
export function says(A) {
  const { t } = A, sure = standing(A).filter((c) => c.p_all < SURE), { a, b } = A.S.cross;
  if (!sure.length) return t("crNone", { a: t(`d_${a}`).toLowerCase(), b: t(`d_${b}`).toLowerCase() });
  return sure.map((c) => t(c.voluntary > c.expected ? "crMore" : "crLess", { g: `${A.group(a, c.a)}, ${A.group(b, c.b)}`, n: A.n(c.voluntary), e: A.n(c.expected) })).join(" ");
}
export const mark = (c) => (c.p_all < SURE ? "yes" : c.p < SURE ? "maybe" : "no");
export function render(A) {
  const { t, esc, $, S } = A, dims = A.dims();
  if (dims.length < 2) { $("view-cross").innerHTML = `<h1 class="view-title">${esc(t("crTitle"))}</h1>${A.empty(t("crFew"))}`; return; }
  const { a, b } = S.cross, x = A.cross(), top = Math.max(0.0001, ...x.cells.map((c) => c.rate || 0)), cell = new Map(x.cells.map((c) => [`${c.a}\u0000${c.b}`, c])), out = standing(A).slice(0, 6);
  const box = (c) => {
    if (!c) return "<td></td>";
    if (c.hidden) return `<td class="h"><span class="is-hidden" data-tip="${esc(t("crHidden", { n: A.E.SMALL_GROUP }))}">·</span></td>`;
    const share = c.rate / top;
    return `<td class="h"><span data-tip="${esc(t("crTip", { g: `${A.group(a, c.a)}, ${A.group(b, c.b)}`, n: A.n(c.voluntary), h: A.n(c.avg_headcount), e: A.n(c.expected, 1) }))}" style="--c:color-mix(in srgb, var(--main) ${Math.round(share * 62)}%, var(--surface-2))" class="${mark(c) === "yes" ? "is-sure" : ""}">${A.pct(c.rate)}<small>${A.n(c.voluntary)}</small></span></td>`;
  };
  const pick = (k, other) => `<div class="s-field"><label for="cross-${k}">${esc(t(k === "a" ? "crRows" : "crCols"))}</label><select class="s-select" id="cross-${k}">${A.options(dims.filter((d) => d !== S.cross[other]).map((d) => [d, t(`d_${d}`)]), S.cross[k])}</select></div>`;
  $("view-cross").innerHTML = `<h1 class="view-title">${esc(t("crTitle"))}</h1><p class="view-sub">${esc(t("crSub"))}</p>
  <div class="s-card"><div class="row">${pick("a", "b")}${pick("b", "a")}</div></div>
  <div class="s-card"><p class="say" id="cross-say">${esc(says(A))}</p></div>
  <div class="s-card"><h2>${esc(t("crTable", { a: t(`d_${a}`), b: t(`d_${b}`).toLowerCase() }))}</h2><p class="s-sub">${esc(t("crTableSub"))}</p>
    <div class="s-table-wrap"><table class="s-table heat"><tr><th class="l">${esc(t(`d_${a}`))}</th>${x.columns.map((c) => `<th>${esc(A.group(b, c.name))}</th>`).join("")}<th>${esc(t("all"))}</th></tr>
    ${x.rows.map((r) => `<tr><td class="l sticky"><b>${esc(A.group(a, r.name))}</b></td>${x.columns.map((c) => box(cell.get(`${r.name}\u0000${c.name}`))).join("")}<td><b>${A.pct(r.rate)}</b></td></tr>`).join("")}
    <tr class="tot"><td class="l sticky">${esc(t("all"))}</td>${x.columns.map((c) => `<td class="h">${A.pct(c.rate)}</td>`).join("")}<td>${A.pct(A.result().voluntary_rate)}</td></tr></table></div>
    <p class="note">${esc(t("crLegend", { n: A.E.SMALL_GROUP }))}</p></div>
  <div class="s-card"><h2>${esc(t("crOut"))}</h2><p class="s-sub">${esc(t("crOutSub"))}</p>${out.length ? `<div class="s-table-wrap"><table class="s-table"><tr><th class="l">${esc(t("crGroup"))}</th><th>${esc(t("resigned"))}</th><th>${esc(t("crExp"))}</th><th class="l">${esc(t("reading"))}</th></tr>${out.map((c) => `<tr><td class="l">${esc(A.group(a, c.a))}, ${esc(A.group(b, c.b))}</td><td>${A.n(c.voluntary)}</td><td>${A.n(c.expected, 1)}</td><td class="l">${A.pill(mark(c) === "yes" ? (c.voluntary > c.expected ? "is-high" : "is-ok") : "pill-none", t(`cr_${mark(c)}`))}</td></tr>`).join("")}</table></div>` : `<p>${esc(t("crNothing"))}</p>`}<p class="note">${esc(t("crNote"))}</p></div>`;
  for (const k of ["a", "b"]) $(`cross-${k}`).addEventListener("change", (e) => { S.cross[k] = e.target.value; A.touched(); render(A); $(`cross-${k}`).focus(); });
}
