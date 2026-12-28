// The staff shelf: one staff list, loaded once and found again by every HR tool on this site. It stays in this browser,
// locked with a password the person chooses, without names, addresses or tax codes, and is deleted after 90 days.
// AES-256-GCM with a key drawn from the password by PBKDF2 (SHA-256, 600,000 rounds), from the browser's own WebCrypto.
// Every page of the site shares the same storage, so the list is never written there unlocked, nor is the password.
//
//   columns(table, mapping, extra)  -> [{ header, key, kind: "field" | "pay" | "personal" | "other", keep }]
//                               extra: other columns the tool uses
//   keep({ name, company, table, mapping, extra, answers, headers }, password)     headers: the columns to keep
//   open(password)           -> { name, company, saved, table, mapping, answers }      throws "password" | "empty"
//   view(list, { keys, others, gone, paid, euro, day })  -> the same list as one tool needs it
//   roles(list, day)         -> [{ title, level, family, people, women, men }]   no women and men when the codes are unclear
//   forget()
//   answers: { multiplier: 1 | 12 | 13 | 14, paid: false = full-time pay, true = what is paid, country, pln, eurPln,
//              snapshot: "2026-12-31", own: { rate: share }, flat: { country: share } }
import { matchColumns, normalise } from "../design/table.js";
import { DAYS, onChange, peek, record, tell, visit } from "./peek.js";

export { DAYS, onChange, peek };
export const MIN_PASSWORD = 10;
const VERSION = 1, ROUNDS = 600000;

export const FIELDS = [
  ["employee_id", false, ["matricola", "id", "worker id", "codice dipendente", "employee number", "personnel number", "numero", "personalnummer", "id empleado", "nr ewidencyjny", "pseudonymous worker id", "pseudonymous id", "worker pseudonym", "employee pseudonym", "id pseudonimo", "codice pseudonimo"]],
  ["department", true, ["reparto", "dipartimento", "centro di costo", "cost centre", "cost center", "cdc", "funzione", "area", "ufficio", "dzial", "abteilung", "departamento", "unit"]],
  ["team", false, ["team id", "team name", "squadra", "gruppo di lavoro", "zespol", "equipo"]],
  ["site", false, ["sede", "sede di lavoro", "location", "office", "work location", "city", "citta", "stabilimento", "plant", "filiale", "unita produttiva", "standort", "centro", "centro de trabajo", "lokalizacja", "miejsce pracy"]],
  ["country", false, ["paese", "nazione", "country code", "kraj", "land", "pais"]],
  ["role", false, ["mansione", "ruolo", "job title", "job", "position", "qualifica", "stanowisko", "rolle", "puesto", "posizione"]],
  ["level", false, ["livello", "grade", "job level", "job grade", "pay grade", "inquadramento", "categoria", "grado", "band", "entgeltgruppe"]],
  ["category", false, ["category of workers", "equal value category", "categoria di lavoratori", "categoria di pari valore", "kategoria"]],
  ["gender", false, ["sex", "sesso", "genere", "plec", "geschlecht", "sexo", "genero", "gender code"]],
  ["birth_date", false, ["data di nascita", "data nascita", "date of birth", "dob", "birth date", "birth year", "year of birth", "anno di nascita", "geburtsdatum", "fecha de nacimiento", "data urodzenia"]],
  ["age", false, ["eta", "alter", "edad", "wiek"]],
  ["hire_date", false, ["data assunzione", "data di assunzione", "assunto il", "start date", "data zatrudnienia", "eintrittsdatum", "fecha de alta"]],
  ["exit_date", false, ["data cessazione", "data di cessazione", "cessato il", "data uscita", "termination date", "leaving date", "data dimissioni", "austrittsdatum", "fecha de baja", "data zwolnienia"]],
  ["contract_end", false, ["scadenza", "scadenza contratto", "data scadenza", "fine contratto", "contract end date", "end date", "data fine", "vertragsende", "fecha fin"]],
  ["fte", false, ["full time equivalent", "fte %", "part time", "percentuale part time", "part time %", "% part time", "etat", "wymiar etatu", "arbeitszeitanteil", "jornada", "tempo pieno"]],
  ["weekly_hours", false, ["hours per week", "contractual weekly hours", "weekly working hours", "average weekly hours", "ore settimanali", "orario settimanale", "wochenstunden", "horas semanales", "wymiar godzin"]],
  ["base_salary", false, ["salary", "base", "base pay", "annual salary", "annual base salary", "base salary eur", "annual base pay", "annual base pay eur", "ral", "retribuzione", "retribuzione base", "retribuzione annua", "retribuzione annua lorda", "retribuzione mensile", "stipendio", "stipendio base", "grundgehalt", "gehalt", "salario base", "salario", "sueldo", "wynagrodzenie", "wynagrodzenie zasadnicze", "pensja"]],
  ["bonus", false, ["premio", "variable", "variable pay", "variabile", "bonus annuo", "premi", "mbo", "premia", "pramie"]],
  ["other_costs", false, ["altri costi", "benefit", "benefits", "welfare", "fringe benefit", "buoni pasto", "other cost"]],
].map(([key, required, aliases]) => ({ key, required, aliases }));

const plain = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[łŁ]/g, "l").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const empty = (v) => String(v ?? "").trim() === "";

// ---- which columns stay -------------------------------------------------------------------------------------------
// Never kept: what names a person. Told by the header, or by the values when the header does not say.
const PERSONAL = /^(first |last |full |middle |employee |worker |preferred )?names?$|^(nome|cognome|nominativo|nome e cognome|nome cognome|cognome nome|cognome e nome|dipendente|surname|family name|given name|nachname|vorname|apellidos?|nombre|imie|nazwisko|imie i nazwisko)$|codice fiscale|^cf$|tax (code|id)|social security|\bssn\b|\bpesel\b|\bnif\b|\bdni\b|steuer id|e ?mail|\biban\b|phone|telefono|cellulare|telefon|^(home |street )?address$|indirizzo|residenza|domicilio|adres/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i, TAX_CODE = /^[A-Z]{6}[\dLMNP-V]{2}[A-EHLMPRST][\dLMNP-V]{2}[A-Z][\dLMNP-V]{3}[A-Z]$/i, IBAN = /^[A-Z]{2}\d{2}[A-Z0-9 ]{11,36}$/i;
const PAY = /bonus|commission|allowance|premi|provvigion|indennit|incentiv|variab|zulage|pramie|prowizj|dodat|comision|complement|overtime|straordinar|benefit|superminim|maggioraz/;
const NOT_PAY = /(^| )(ore|hours?|hrs|stunden|horas|godziny|percent\w*|pct|perc|rate|aliquota|giorni|days|date|data)( |$)/;

export function columns(table, mapping = {}, extra = []) {
  const chosen = Object.fromEntries(Object.entries(mapping).filter(([k, h]) => h && FIELDS.some((f) => f.key === k)));
  const used = new Set(Object.values(chosen)), guess = matchColumns(table.headers, FIELDS).mapping;
  // what the person chose wins; the rest is guessed among the columns still free
  for (const [k, h] of Object.entries(guess)) if (!(k in mapping) && !used.has(h)) { chosen[k] = h; used.add(h); }
  const keyOf = new Map(Object.entries(chosen).map(([k, h]) => [h, k]));
  return table.headers.filter((h) => normalise(h)).map((header) => {
    const p = plain(header), key = keyOf.get(header) || null;
    let seen = 0, marked = 0;
    for (const r of table.rows) { const v = String(r[header] ?? "").trim(); if (v) { seen++; if (EMAIL.test(v) || TAX_CODE.test(v) || IBAN.test(v)) marked++; } }
    const kind = PERSONAL.test(p) || marked > seen / 20 ? "personal" : key ? "field" : PAY.test(p) && !NOT_PAY.test(p) && !String(header).includes("%") ? "pay" : "other";
    return { header, key: kind === "personal" ? null : key, kind, keep: kind === "field" || kind === "pay" || (kind === "other" && extra.includes(header)) };
  });
}

// ---- figures and dates ----------------------------------------------------------------------------------------------
export function number(v, decimalComma) {
  if (typeof v === "number") return v;
  let t = String(v ?? "").replace(/[\s'’€$£%]|zł|PLN|EUR/gi, "").replace(/^−/, "-");
  if (t === "") return NaN;
  if (decimalComma && (t.includes(",") || /^-?[1-9]\d{0,2}(\.\d{3})+$/.test(t))) t = t.replace(/\./g, "").replace(",", ".");
  else if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) t = t.replace(/,/g, "");
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
}
function dates(values) {
  const EU = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/, parts = values.map((v) => String(v ?? "").trim().match(EU)).filter(Boolean);
  const monthFirst = parts.some((p) => +p[2] > 12) && !parts.some((p) => +p[1] > 12);
  return (v) => {
    const s = String(v ?? "").trim(), iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/), eu = s.match(EU);
    if (!iso && !eu) return null;
    const [y, m, d] = iso ? [+iso[1], +iso[2], +iso[3]] : [+eu[3] < 100 ? 2000 + +eu[3] : +eu[3], ...(monthFirst ? [+eu[1], +eu[2]] : [+eu[2], +eu[1]])];
    const t = new Date(Date.UTC(y, m - 1, d));
    return t.getUTCMonth() === m - 1 && t.getUTCDate() === d && y < 2090 ? t.toISOString().slice(0, 10) : null;
  };
}
export const isPolish = (v) => /^(pl|pol|poland|polska|polonia|polen|pologne)$/.test(plain(v));
const today = () => new Date().toISOString().slice(0, 10);

// ---- the list as one tool needs it ------------------------------------------------------------------------------------
// keys: the fields it reads (all when missing); others: also the kept columns that are not fields. Unless gone is true,
// people whose exit date has passed are left out, and a later exit date becomes the end of the contract. paid: true
// turns full-time pay into what part-timers are paid, for tools that divide pay by the hours worked. euro: true turns
// Polish pay written in zloty into euro, for tools that show one currency.
export function view(list, { keys = FIELDS.map((f) => f.key), others = true, gone = false, paid = false, euro = false, day = list.answers.snapshot || today() } = {}) {
  const { table } = list, m = list.mapping, dc = table.decimalComma, fields = new Set(Object.values(m));
  const mapping = Object.fromEntries(Object.entries(m).filter(([k]) => keys.includes(k)));
  let rows = table.rows, lines = table.lines, left = 0;
  if (!gone && m.exit_date) {
    const exit = dates(rows.map((r) => r[m.exit_date])), end = m.contract_end ? dates(rows.map((r) => r[m.contract_end])) : null;
    const stay = rows.map((r) => { const x = exit(r[m.exit_date]); return !x || x > day; });
    left = stay.filter((s) => !s).length;
    lines = lines.filter((_, i) => stay[i]);
    rows = rows.filter((_, i) => stay[i]);
    if (keys.includes("contract_end")) {
      const header = m.contract_end || m.exit_date;
      mapping.contract_end = header;
      if (end) rows = rows.map((r) => { const x = exit(r[m.exit_date]), e = end(r[header]); return x && (!e || x < e) ? { ...r, [header]: x } : r; });
    }
    delete mapping.exit_date;
  }
  const part = paid && list.answers.paid === false && m.fte && m.base_salary;
  if (part) rows = rows.map((r) => {
    const base = number(r[m.base_salary], dc);
    let fte = number(r[m.fte], dc);
    if (fte > 1.5) fte /= 100;
    return base > 0 && fte > 0 && fte < 1 ? { ...r, [m.base_salary]: Math.round(base * fte * 100) / 100 } : r;
  });
  const change = euro && list.answers.pln && list.answers.eurPln > 0 ? list.answers.eurPln : 0;
  if (change) {
    const money = columns(table, m).filter((c) => c.kind === "pay" || ["base_salary", "bonus", "other_costs"].includes(c.key)).map((c) => c.header);
    rows = rows.map((r) => (isPolish(m.country ? r[m.country] : list.answers.country) ? { ...r, ...Object.fromEntries(money.map((h) => [h, number(r[h], dc)]).filter(([, x]) => !Number.isNaN(x)).map(([h, x]) => [h, Math.round((x / change) * 100) / 100])) } : r));
  }
  const wanted = new Set(Object.values(mapping)), headers = table.headers.filter((h) => wanted.has(h) || (others && !fields.has(h)));
  return { name: list.name, company: list.company, saved: list.saved, mapping, left, answers: { ...list.answers, paid: part ? true : list.answers.paid, pln: change ? false : list.answers.pln },
    table: { headers, rows: rows.map((r) => Object.fromEntries(headers.map((h) => [h, r[h]]))), lines, decimalComma: dc } };
}

// The jobs, without the people in them: each title and level, with the department where it is most common.
// Who is a woman and who a man depends on the codes used together: M is a man beside F, a woman beside H (Spanish).
const WOMAN = /^(f|w|k|female|woman|women|donna|femmina|femminile|mujer|femenino|kobieta|frau|weiblich)$/, MAN = /^(m|male|man|men|uomo|maschio|maschile|hombre|masculino|mezczyzna|mann|mannlich)$/;
export function genders(values) {
  const codes = new Set(values.map(plain).filter(Boolean)), has = (c) => codes.has(c);
  if (has("h") && !has("f")) return (v) => ({ m: "women", h: "men" })[plain(v)] ?? (WOMAN.test(plain(v)) ? "women" : MAN.test(plain(v)) ? "men" : "");
  if (has("d") && has("u")) return (v) => ({ d: "women", u: "men" })[plain(v)] ?? "";
  const known = [...codes];
  return known.some((c) => WOMAN.test(c)) && known.some((c) => MAN.test(c)) ? (v) => (WOMAN.test(plain(v)) ? "women" : MAN.test(plain(v)) ? "men" : "") : null;
}
export function roles(list, day) {
  const v = view(list, { keys: ["role", "department", "level", "gender"], others: false, day }), m = v.mapping, out = new Map(), text = (r, k) => (m[k] ? String(r[m[k]] ?? "").trim() : "");
  if (!m.role) return [];
  const is = m.gender && genders(v.table.rows.map((r) => r[m.gender]));
  for (const r of v.table.rows) {
    const title = text(r, "role"), level = text(r, "level"), family = text(r, "department"), k = JSON.stringify([title, level]);
    if (!title) continue;
    const x = out.get(k) || out.set(k, { title, level, people: 0, women: 0, men: 0, in: new Map() }).get(k);
    x.people++;
    const g = is && is(r[m.gender]);
    if (g) x[g]++;
    x.in.set(family, (x.in.get(family) || 0) + 1);
  }
  return [...out.values()].map(({ title, level, people, women, men, in: where }) => ({ title, level, people, ...(is && { women, men }), family: [...where].sort((p, q) => q[1] - p[1] || p[0].localeCompare(q[0]))[0][0] }))
    .sort((p, q) => p.family.localeCompare(q.family) || p.title.localeCompare(q.title, undefined, { numeric: true }) || p.level.localeCompare(q.level, undefined, { numeric: true }));
}

// The day a list seems to describe: the end of the month of its last hire or leaver, never after today.
export function guessDay(table, mapping, now = today()) {
  let last = "";
  for (const h of [mapping.hire_date, mapping.exit_date].filter(Boolean)) {
    const xs = table.rows.map((r) => r[h]), read = dates(xs);
    for (const x of xs) { const d = read(x); if (d && d <= now && d > last) last = d; }
  }
  const [y, m] = (last || now).split("-").map(Number), end = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  return end <= now ? end : now;
}
// How many people are in the company on the day of the list: not who left, not who is still to join.
export function headcount(list) {
  const { table, mapping } = view(list, { keys: ["hire_date"], others: false }), day = list.answers.snapshot || today();
  if (!mapping.hire_date) return table.rows.length;
  const read = dates(table.rows.map((r) => r[mapping.hire_date]));
  return table.rows.filter((r) => { const d = read(r[mapping.hire_date]); return !d || d <= day; }).length;
}

// ---- the lock ---------------------------------------------------------------------------------------------------------
const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
async function keyFor(password, salt, rounds) {
  const raw = await crypto.subtle.importKey("raw", new TextEncoder().encode(password.normalize("NFC")), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: rounds }, raw, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
// What can be read without the password is bound to the content: a changed label makes the list refuse to open.
const label = (x) => new TextEncoder().encode(JSON.stringify([x.version, x.rounds, x.saved, x.asOf, x.people, x.keys]));

export async function keep({ name = "", company = "", table, mapping, extra, answers = {}, headers }, password) {
  if (password.length < MIN_PASSWORD) throw new Error("short");
  const cols = columns(table, mapping, extra), chosen = headers ? new Set(headers) : null;
  const kept = cols.filter((c) => c.kind !== "personal" && (chosen ? chosen.has(c.header) : c.keep));
  const map = Object.fromEntries(kept.filter((c) => c.key).map((c) => [c.key, c.header])), names = kept.map((c) => c.header);
  const full = table.rows.map((r, i) => [r, table.lines?.[i] ?? i + 2]).filter(([r]) => names.some((h) => !empty(r[h])));
  let rows = full.map(([r]) => r);
  // without a number for each person (or when it was a name or an email), the line in the file takes its place
  if (!map.employee_id) {
    map.employee_id = "employee_id";
    names.unshift("employee_id");
    rows = full.map(([r, line]) => ({ ...r, employee_id: `#${line}` }));
  }
  const list = { name, company, mapping: map, answers: { multiplier: 1, paid: false, country: "IT", pln: false, eurPln: 0, ...answers, snapshot: answers.snapshot || guessDay(table, map) },
    table: { headers: names, decimalComma: Boolean(table.decimalComma), rows, lines: full.map(([, line]) => line) } };
  if (!rows.length) throw new Error("empty");
  const now = Date.now(), expires = now + DAYS * 864e5, saved = today(), salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const people = headcount(list), x = { version: VERSION, rounds: ROUNDS, saved, asOf: list.answers.snapshot, people, keys: Object.keys(map), expires, salt, iv };
  const packed = await through(new TextEncoder().encode(JSON.stringify({ ...list, table: { ...list.table, rows: rows.map((r) => list.table.headers.map((h) => r[h] ?? "")) } })), new CompressionStream("gzip"));
  x.data = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: label(x) }, await keyFor(password, salt, ROUNDS), packed));
  await visit("readwrite", (s) => s.put(x, "list"));
  tell();
  return { saved, asOf: x.asOf, people, keys: x.keys };
}

export async function open(password) {
  const x = await record("list");
  if (!x) throw new Error("empty");
  if (x.version !== VERSION) throw new Error("version");
  let list;
  try {
    const packed = await crypto.subtle.decrypt({ name: "AES-GCM", iv: x.iv, additionalData: label(x) }, await keyFor(password, x.salt, x.rounds), x.data);
    list = JSON.parse(new TextDecoder().decode(await through(new Uint8Array(packed), new DecompressionStream("gzip"))));
  } catch { throw new Error("password"); }
  const { headers } = list.table;
  return { ...list, saved: x.saved, table: { ...list.table, rows: list.table.rows.map((r) => Object.fromEntries(headers.map((h, i) => [h, r[i]]))) } };
}

export async function forget() { await visit("readwrite", (s) => s.clear()); tell(); }
