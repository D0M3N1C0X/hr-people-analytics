// The strip each HR tool shows under its file box: use the staff list kept on this device, keep the one just loaded,
// or delete it. It draws itself in the element it is given and brings its own words, in English and Italian.
//
//   const strip = shelfStrip({ at, i18n, current, use });   strip.refresh() after the tool's own data changes
//   current() -> null | { table, name, company, mapping, answers, sample }     the staff list the tool has open now
//   use(list)                                                                  the list as shelf.open() returns it; false when the person changed their mind
import { DAYS, MIN_PASSWORD, columns, forget, keep, onChange, open, peek } from "./shelf.js";

export const HUB = "/staff/";
export const WORDS = {
  en: {
    title: "One staff list for every HR tool",
    none: "Load it once and the other HR tools find it too, on this device only.", see: "See the tools",
    kept: "A staff list is kept on this device: {n} people, saved on {d}.", use: "Use it here", del: "Delete it",
    offer: "Keep this list on this device and the other HR tools will find it, locked with your password.", offerNew: "Another list is already kept ({n} people, {d}). You can replace it with this one.",
    keep: "Keep it for the other tools", replace: "Replace it with this one",
    here: "This is the list kept on this device: {n} people, saved on {d}.", others: "Open another tool",
    keepT: "Keep the staff list on this device", keepP: "It stays in this browser, locked with a password. Each tool asks for the password when it opens the list. After {k} days it is deleted.",
    cols: "{a} columns stay, {b} are left out", colsP: "Names, emails, tax codes, phone numbers and bank accounts never stay. Leave out whatever the tools do not need.", never: "never kept",
    pass: "Password", passHelp: "At least {n} characters. It is not stored anywhere: if you lose it, load the file again.", pass2: "Repeat the password", cancel: "Cancel", keepDo: "Keep it", working: "Working…",
    openT: "Open the staff list", openP: "{n} people, saved on {d}. Type the password chosen when it was kept.", openLose: "It takes the place of the data now open in this tool.", openDo: "Open it",
    delAsk: "Delete the staff list kept on this device? The tools that already have it open are not affected.",
    e_short: "The password needs at least {n} characters.", e_different: "The two passwords are different.", e_password: "This password does not open the list.", e_empty: "The list is no longer on this device. Load the file again.", e_version: "This list was kept by a newer version of the tools. Reload the page and try again.", e_other: "The browser did not allow it: {e}",
  },
  it: {
    title: "Un solo organico per tutti gli strumenti HR",
    none: "Caricalo una volta e lo trovano anche gli altri strumenti HR, solo su questo dispositivo.", see: "Vedi gli strumenti",
    kept: "Su questo dispositivo c'è un organico: {n} persone, salvato il {d}.", use: "Usalo qui", del: "Cancellalo",
    offer: "Tieni questo organico sul dispositivo: gli altri strumenti HR lo trovano, chiuso con la tua password.", offerNew: "C'è già un altro organico ({n} persone, {d}). Puoi sostituirlo con questo.",
    keep: "Tienilo per gli altri strumenti", replace: "Sostituiscilo con questo",
    here: "Questo è l'organico tenuto sul dispositivo: {n} persone, salvato il {d}.", others: "Apri un altro strumento",
    keepT: "Tieni l'organico su questo dispositivo", keepP: "Resta in questo browser, chiuso con una password. Ogni strumento la chiede quando apre l'organico. Dopo {k} giorni si cancella.",
    cols: "{a} colonne restano, {b} sono escluse", colsP: "Nomi, email, codici fiscali, telefoni e conti bancari non restano mai. Togli quello che agli strumenti non serve.", never: "mai tenuta",
    pass: "Password", passHelp: "Almeno {n} caratteri. Non viene salvata da nessuna parte: se la perdi, ricarichi il file.", pass2: "Ripeti la password", cancel: "Annulla", keepDo: "Tienilo", working: "Un momento…",
    openT: "Apri l'organico", openP: "{n} persone, salvato il {d}. Scrivi la password scelta quando l'hai tenuto.", openLose: "Prende il posto dei dati aperti adesso in questo strumento.", openDo: "Aprilo",
    delAsk: "Cancellare l'organico tenuto su questo dispositivo? Gli strumenti che lo hanno già aperto non cambiano.",
    e_short: "La password deve avere almeno {n} caratteri.", e_different: "Le due password sono diverse.", e_password: "Questa password non apre l'organico.", e_empty: "L'organico non è più su questo dispositivo. Ricarica il file.", e_version: "Questo organico è stato salvato da una versione più nuova degli strumenti. Ricarica la pagina e riprova.", e_other: "Il browser non lo ha permesso: {e}",
  },
};
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// The two dialogs, shared by the strip and by the page that lists the tools.
export function shelfDialogs(i18n) {
  const t = (k, v = {}) => String(WORDS[i18n.lang][k]).replace(/\{(\w+)\}/g, (_, x) => v[x] ?? "");
  const day = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(i18n.lang === "it" ? "it-IT" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const about = (x) => ({ n: i18n.number(x.people), d: day(x.saved) });
  const box = document.createElement("dialog");
  box.className = "shelf-dialog";
  box.setAttribute("aria-labelledby", "shelf-dialog-title");
  document.body.append(box);
  // what the person types stays only while the dialog is open
  box.addEventListener("close", () => { box.innerHTML = ""; });

  function ask({ title, text, body = "", twice, action, run }) {
    box.innerHTML = `<form novalidate><h2 id="shelf-dialog-title">${esc(title)}</h2>${text.map((p) => `<p>${esc(p)}</p>`).join("")}${body}
      <div class="s-field"><label for="shelf-pass">${esc(t("pass"))}</label><input type="password" id="shelf-pass" autocomplete="${twice ? "new-password" : "current-password"}">${twice ? `<small>${esc(t("passHelp", { n: MIN_PASSWORD }))}</small>` : ""}</div>
      ${twice ? `<div class="s-field"><label for="shelf-pass-2">${esc(t("pass2"))}</label><input type="password" id="shelf-pass-2" autocomplete="new-password"></div>` : ""}
      <div class="s-msg is-error" id="shelf-error" role="alert"></div>
      <div class="s-actions"><button type="button" class="s-btn" id="shelf-cancel">${esc(t("cancel"))}</button><button type="submit" class="s-btn is-primary" id="shelf-ok">${esc(action)}</button></div></form>`;
    const at = (id) => box.querySelector(`#shelf-${id}`);
    box.showModal();
    at("pass").focus();
    return new Promise((done) => {
      let result = null;
      at("cancel").addEventListener("click", () => box.close());
      box.addEventListener("close", () => done(result), { once: true });
      box.querySelector("form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const ok = at("ok"), fail = (m) => { at("error").textContent = m; at("error").classList.toggle("is-shown", Boolean(m)); };
        fail("");
        ok.disabled = true; ok.textContent = t("working");
        try {
          const password = at("pass").value;
          if (twice && password.length < MIN_PASSWORD) throw new Error("short");
          if (twice && password !== at("pass-2").value) throw new Error("different");
          result = await run(password);
          box.close();
        } catch (err) {
          if (!box.open) return;
          fail(`e_${err.message}` in WORDS.en ? t(`e_${err.message}`, { n: MIN_PASSWORD }) : t("e_other", { e: err.message }));
          ok.disabled = false; ok.textContent = action;
        }
      });
    });
  }

  return {
    t, about,
    keep(list) {
      const cols = columns(list.table, list.mapping, list.extra), count = () => [...box.querySelectorAll("[data-col]:checked")].length;
      const title = (a) => t("cols", { a, b: cols.length - a });
      const body = `<details class="shelf-cols"><summary>${esc(title(cols.filter((c) => c.keep).length))}</summary><p>${esc(t("colsP"))}</p><div>${cols.map((c, i) => `<label class="${c.kind === "personal" ? "is-never" : ""}"><input type="checkbox" data-col="${i}" ${c.keep ? "checked" : ""} ${c.kind === "personal" ? "disabled" : ""}><span>${esc(c.header)}${c.kind === "personal" ? ` <small>${esc(t("never"))}</small>` : ""}</span></label>`).join("")}</div></details>`;
      const asked = ask({ title: t("keepT"), text: [t("keepP", { k: DAYS })], body, twice: true, action: t("keepDo"),
        run: (password) => keep({ ...list, headers: [...box.querySelectorAll("[data-col]:checked")].map((x) => cols[+x.dataset.col].header) }, password) });
      box.querySelector(".shelf-cols").addEventListener("change", () => { box.querySelector(".shelf-cols summary").textContent = title(count()); });
      return asked;
    },
    open: (x, busy) => ask({ title: t("openT"), text: [t("openP", about(x)), ...(busy ? [t("openLose")] : [])], action: t("openDo"), run: open }),
    async forget() { if (!confirm(t("delAsk"))) return false; await forget(); return true; },
  };
}

export function shelfStrip({ at, i18n, current, use }) {
  const D = shelfDialogs(i18n), { t } = D;
  let mine = null, turn = 0;                      // the rows this tool took from the shelf or put there
  at.classList.add("shelf");
  at.setAttribute("role", "region");
  async function refresh() {
    const now = ++turn, x = await peek();
    if (now !== turn) return;
    const file = current(), own = file && !file.sample ? file : null, here = x && own && mine?.rows === own.table.rows && mine.saved === x.saved;
    const b = (id, label, main) => `<button type="button" class="s-btn is-small${main ? " is-primary" : ""}" data-shelf="${id}">${esc(label)}</button>`;
    const link = (label) => `<a class="s-btn is-small" href="${HUB}">${esc(label)}</a>`;
    const [state, text, acts] = here ? ["here", [t("here", D.about(x))], link(t("others")) + b("del", t("del"))]
      : own && x ? ["swap", [t("offerNew", D.about(x))], b("keep", t("replace"), true) + b("use", t("use")) + b("del", t("del"))]
        : own ? ["offer", [t("offer")], b("keep", t("keep"), true)]
          : x ? ["kept", [t("kept", D.about(x))], b("use", t("use"), true) + b("del", t("del"))]
            : ["none", [t("none")], link(t("see"))];
    at.dataset.state = state;
    at.setAttribute("aria-label", t("title"));
    at.innerHTML = `<i aria-hidden="true"></i><div class="shelf-text"><b>${esc(t("title"))}</b><p>${text.map(esc).join(" ")}</p></div><div class="shelf-acts">${acts}</div>`;
  }
  at.addEventListener("click", async (e) => {
    const what = e.target.closest("[data-shelf]")?.dataset.shelf, file = current();
    if (what === "keep") { const done = await D.keep(file); if (done) mine = { rows: file.table.rows, saved: done.saved }; }
    else if (what === "del") await D.forget();
    else if (what === "use") {
      const x = await peek(), list = x && await D.open(x, Boolean(file && !file.sample));
      if (list && (await use(list)) !== false) { mine = { rows: current()?.table.rows, saved: list.saved }; }
    } else return;
    await refresh();
  });
  onChange(refresh);
  i18n.onChange(refresh);
  refresh();
  return { refresh };
}
