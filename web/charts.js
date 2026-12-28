// The page's charts, drawn as SVG from the figures on screen. Every value is also in words or in a table on the same page.
const r1 = (x) => Math.round(x * 10) / 10, small = () => innerWidth < 600;
const svg = (W, H, title, esc, body) => `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}">${body}</svg>`;
const text = (x, y, s, cls = "", at = "start") => `<text x="${r1(x)}" y="${r1(y)}" text-anchor="${at}" ${cls ? `class="${cls}"` : ""}>${s}</text>`;
const hover = (tip, x, y, w, h, esc) => `<rect data-tip="${esc(tip)}" x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" fill="transparent"/>`;
// Round steps for an axis that has to reach `top` in about `n` of them.
function steps(top, n) { const raw = top / n, mag = 10 ** Math.floor(Math.log10(raw)), unit = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((m) => m >= raw * 0.999), out = []; for (let v = 0; v <= top * 1.0001; v += unit) out.push(v); return out; }

// One bar per group, with the company's figure as a dashed line. rows: { label, value, sub, tip, lead }
export function bars({ rows, line, lineLabel, fmt, title, esc }) {
  const over = small(), W = over ? 340 : 560, h = over ? 50 : 38, lab = over ? 0 : 170, right = 62, top = 24, H = top + rows.length * h + 4, max = Math.max(line, ...rows.map((r) => r.value || 0)) * 1.04 || 1, x = (v) => lab + (v / max) * (W - lab - right);
  return svg(W, H, title, esc, rows.map((r, i) => {
    const y = top + i * h, b = y + (over ? 24 : 8);
    return `${text(0, over ? y + 15 : y + 23, esc(r.label), "lab")}<rect x="${lab}" y="${b}" width="${r1(Math.max(1, x(r.value || 0) - lab))}" height="20" rx="3" fill="var(--${r.value > line ? "main" : "soft"})"/>${text(W, b + 15, esc(fmt(r.value)), "lab", "end")}${hover(r.tip, 0, y, W, h, esc)}`;
  }).join("") + `<line x1="${r1(x(line))}" x2="${r1(x(line))}" y1="${top - 6}" y2="${H}" stroke="var(--ink)" stroke-width="1.5" stroke-dasharray="4 4"/>${text(x(line), 12, esc(lineLabel), "", x(line) > W * 0.6 ? "end" : "middle")}`);
}

// Who is still here, month by month. series: { name, points: [[month, share]], color, dash }
export function curves({ series, fmt, title, xName, esc }) {
  const over = small(), W = over ? 340 : 560, H = over ? 250 : 300, L = 44, R = over ? 12 : 16, B = 44, low = Math.max(0, Math.floor(Math.min(...series.flatMap((s) => s.points.map((p) => p[1]))) * 10 - 0.5) / 10), x = (m) => L + (m / 36) * (W - L - R), y = (v) => 10 + ((1 - v) / (1 - low)) * (H - 10 - B), ticks = [];
  for (let v = Math.round(low * 10); v <= 10; v += low < 0.5 ? 2 : 1) ticks.push(v / 10);
  return svg(W, H, title, esc, ticks.map((v) => `<line x1="${L}" x2="${W - R}" y1="${r1(y(v))}" y2="${r1(y(v))}" stroke="var(--line-soft)"/>${text(L - 7, y(v) + 4, esc(fmt(v)), "", "end")}`).join("")
    + [0, 6, 12, 18, 24, 30, 36].map((m) => text(x(m), H - B + 18, m, "", "middle")).join("") + text((L + W - R) / 2, H - 6, esc(xName), "", "middle")
    + series.map((s) => { let d = `M${r1(x(0))} ${r1(y(1))}`; for (const [m, v] of s.points) d += `H${r1(x(m))}V${r1(y(v))}`; return `<path d="${d}H${r1(x(36))}" fill="none" stroke="var(--${s.color})" stroke-width="3" stroke-linejoin="round" ${s.dash ? `stroke-dasharray="${s.dash}"` : ""}/>`; }).join("")
    + [12, 24, 36].map((m) => { const at = (s) => { let v = 1; for (const [t, q] of s.points) { if (t > m) break; v = q; } return v; }; return `<line x1="${r1(x(m))}" x2="${r1(x(m))}" y1="10" y2="${H - B}" stroke="var(--line)" stroke-dasharray="2 4"/>${series.map((s) => `<circle cx="${r1(x(m))}" cy="${r1(y(at(s)))}" r="4.5" fill="var(--${s.color})" stroke="var(--surface)" stroke-width="2"/>`).join("")}${hover(`${m}\n${series.map((s) => `${s.name}: ${fmt(at(s))}`).join("\n")}`, x(m) - 30, 10, 60, H - B - 10, esc)}`; }).join(""));
}

// Odds against "no difference", on a scale where twice and half are the same distance. rows: { label, value, lo, hi, sure, tip }
export function odds({ rows, fmt, title, less, more, esc }) {
  const over = small(), W = over ? 340 : 1040, h = over ? 56 : 44, lab = over ? 10 : 300, right = over ? 10 : 60, top = 26, H = top + rows.length * h + 24, end = H - 22;
  const reach = Math.max(2, ...rows.flatMap((r) => [r.hi, 1 / r.lo])), hi = Math.max(2, ...rows.map((r) => r.hi)) * 1.06, lo = Math.min(0.5, ...rows.map((r) => r.lo)) / 1.06, x = (v) => lab + (Math.log(v / lo) / Math.log(hi / lo)) * (W - lab - right);
  const marks = [0.125, 0.25, 0.5, 1, 2, 4, 8, 16].filter((v) => v >= lo && v <= hi && (reach < 20 || Math.log2(v) % 2 === 0));
  return svg(W, H, title, esc, marks.map((v) => `<line x1="${r1(x(v))}" x2="${r1(x(v))}" y1="${top}" y2="${end}" stroke="var(--${v === 1 ? "ink-2" : "line-soft"})" ${v === 1 ? 'stroke-width="1.5"' : ""}/>${text(x(v), end + 17, `×${esc(fmt(v, v < 1 ? 2 : 0))}`, "", "middle")}`).join("") + text(x(1) - 8, 14, `← ${esc(less)}`, "", "end") + text(x(1) + 8, 14, `${esc(more)} →`)
    + rows.map((r, i) => {
      const y = top + i * h + (over ? 38 : h / 2), c = r.sure ? "main" : "quiet", num = `×${esc(fmt(r.value, 1))}`;
      return `${text(0, over ? y - 15 : y + 5, esc(r.label), "lab")}${text(W, over ? y - 15 : y + 5, num, "lab", "end")}<rect x="${r1(x(r.lo))}" y="${y - 6}" width="${r1(Math.max(3, x(r.hi) - x(r.lo)))}" height="12" rx="6" fill="var(--${r.sure ? "band" : "line"})"/><circle cx="${r1(x(r.value))}" cy="${y}" r="8.5" fill="var(--${c})" stroke="var(--surface)" stroke-width="2"/>${hover(r.tip, 0, y - h / 2, W, h, esc)}`;
    }).join(""));
}

// Expected resignations with their ranges, one row per scenario, against today's forecast. rows: { label, value, lo, hi, tip, lead }
export function ranges({ rows, line, fmt, title, xName, esc }) {
  const over = small(), W = over ? 340 : 1040, h = over ? 60 : 50, lab = over ? 8 : 280, right = over ? 14 : 64, top = 6, H = top + rows.length * h + 42, end = H - 40, max = Math.max(...rows.map((r) => r.hi)) * 1.03 || 1, x = (v) => lab + (v / max) * (W - lab - right);
  return svg(W, H, title, esc, steps(max, over ? 4 : 8).map((v) => `<line x1="${r1(x(v))}" x2="${r1(x(v))}" y1="${top}" y2="${end}" stroke="var(--line-soft)"/>${text(x(v), end + 17, esc(fmt(v)), "", "middle")}`).join("") + text((lab + W - right) / 2, H - 4, esc(xName), "", "middle")
    + `<line x1="${r1(x(line))}" x2="${r1(x(line))}" y1="${top}" y2="${end}" stroke="var(--ink)" stroke-width="1.5" stroke-dasharray="4 4"/>`
    + rows.map((r, i) => { const y = top + i * h + (over ? 40 : h / 2), c = r.lead ? "ink" : "main"; return `${text(0, over ? y - 16 : y + 5, esc(r.label), "lab")}${text(W, over ? y - 16 : y + 5, esc(fmt(r.value)), "lab big", "end")}<rect x="${r1(x(r.lo))}" y="${y - 8}" width="${r1(Math.max(4, x(r.hi) - x(r.lo)))}" height="16" rx="8" fill="var(--${r.lead ? "line" : "band"})"/><circle cx="${r1(x(r.value))}" cy="${y}" r="9.5" fill="var(--${c})" stroke="var(--surface)" stroke-width="2"/>${hover(r.tip, 0, y - h / 2, W, h, esc)}`; }).join(""));
}
