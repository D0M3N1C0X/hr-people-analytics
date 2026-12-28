// Who leaves, in a few figures, for the page that shows the company across all the HR tools
// (https://d0m3n1c0x.github.io/staff/). The tool reads a file and the kept list with the functions below, so the figures
// here are the ones it shows when it opens the same list. No page and no text.
//
//   summary(list) -> { start, end, headcount, exits, rate, typed, firstYear, departments, countries, next, leftOut }
//   list: as shelf.open() returns it. typed: the list tells resignations from other exits; otherwise every exit counts.
//   departments, countries: { name, headcount, exits, rate }, without the groups too small to show.
//   next: the resignations to expect in twelve months { expected, lo, hi }, null when too few people left to say.
import { applyMapping, matchColumns, normalise } from "./design/table.js";
import { dates } from "./design/values.js";
import { FIELDS, SMALL_GROUP, analyse, canonicalRows, dayOf, outlook } from "./engine.js";
import { view } from "./shelf/shelf.js";

// The shared list's names for this tool's columns.
export const SHELF = { employee_id: "id", hire_date: "hire", exit_date: "exit", department: "department", country: "country", level: "level", gender: "gender", base_salary: "salary", bonus: "variable", fte: "fte" };
const PERSONAL = /^(nome|cognome|nominativo|dipendente|name|surname|first_name|last_name|full_name|employee_name|nome_e_cognome|cognome_e_nome|email|e_mail|indirizzo_email|email_address|mail|telefono|cellulare|phone|imie|nazwisko|vorname|nachname|nombre|apellidos?|codice_fiscale|pesel|iban|data_di_nascita|date_of_birth)$/;

// The twelve months end with the last month the file has a hire or a leaver in, never after today.
function guessEnd(rows, map, now) {
  const found = ["hire", "exit"].filter((k) => map[k]).flatMap((k) => { const cells = rows.map((r) => r[map[k]]); return cells.map(dates(cells)); });
  return found.reduce((last, d) => (d && d <= now && d > last ? d : last), "").slice(0, 7) || now.slice(0, 7);
}
// Columns that name a person are dropped here, before anything is kept or saved.
export function take(name, table, now) {
  const dropped = table.headers.filter((h) => PERSONAL.test(normalise(h))), headers = table.headers.filter((h) => !dropped.includes(h));
  const file = { name, headers, dropped, decimalComma: table.decimalComma, lines: table.lines, rows: table.rows.map((r) => Object.fromEntries(headers.map((h) => [h, r[h]]))) };
  const map = matchColumns(headers, FIELDS, undefined, { loose: true }).mapping;
  return { file, map, end: guessEnd(file.rows, map, now) };
}
// The kept list as this tool takes it; null when it has no hire or leaving dates.
export function fromList(list, now) {
  const v = view(list, { gone: true, euro: true }), m = Object.fromEntries(Object.entries(v.mapping).filter(([k]) => SHELF[k]).map(([k, h]) => [SHELF[k], h]));
  if (!m.hire || !m.exit) return null;
  const x = take(v.name, v.table, now), taken = new Set(Object.values(m));
  x.map = { ...Object.fromEntries(Object.entries(x.map).filter(([k, h]) => !Object.values(SHELF).includes(k) && !taken.has(h))), ...m };
  return { ...x, company: v.company, end: v.answers.snapshot ? v.answers.snapshot.slice(0, 7) : x.end, written: { times: v.answers.multiplier || 1, paid: Boolean(v.answers.paid) } };
}
// The file as the engine reads it: { rows, errors }. Base pay becomes yearly full-time pay here, once.
export function read(file, map, written) {
  const rows = [], errors = [];
  if (!file || FIELDS.some((f) => f.required && !map[f.key])) return { rows, errors };
  canonicalRows(applyMapping(file.rows, map), file.decimalComma).forEach(({ row, error }, i) => {
    if (error) { errors.push({ line: file.lines?.[i] ?? i + 2, field: error[0], value: error[1] }); return; }
    if (row.salary != null) {
      const part = written.paid && row.fte ? row.fte : 1;
      row.salary = row.salary * written.times / part;
      if (part !== 1 && row.compa != null && !map.compa) row.compa /= part;             // the band is for full time
    }
    rows.push(row);
  });
  return { rows, errors };
}

const groups = (xs) => xs.filter((d) => d.avg_headcount >= SMALL_GROUP).map((d) => ({ name: d.name, headcount: d.avg_headcount, exits: d.voluntary, rate: d.rate }));

export async function summary(list, { now = new Date().toISOString().slice(0, 10) } = {}) {
  const x = fromList(list, now);
  if (!x) throw new Error("no hire or leaving dates");
  const { rows, errors } = read(x.file, x.map, x.written), end = dayOf(`${x.end}-01`), r = analyse(rows, end), f = outlook(rows, end);
  return { start: r.start, end: r.end, headcount: r.avg_headcount, exits: r.voluntary, rate: r.voluntary_rate, typed: Boolean(x.map.exit_type), firstYear: r.survival?.["12"] ?? null,
    departments: groups(r.departments), countries: groups(r.countries),
    next: f && { expected: f.expected, lo: f.lo, hi: f.hi }, leftOut: errors.length };
}
