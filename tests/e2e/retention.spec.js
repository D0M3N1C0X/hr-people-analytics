// The page as a person uses it: the sample company, a file from Excel in Italian, scenarios, documents, the working file.
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { parseCsv } from "../../web/design/table.js";
import { readXlsx } from "../../web/design/xlsx.js";

test.beforeEach(({ page }) => { page.on("pageerror", (e) => { throw e; }); });
const go = (page, v) => page.locator(`#line [data-v=${v}]`).click();
const sample = async (page, lang = "en") => { await page.goto(`./?lang=${lang}`); await page.locator("#sample").click(); await expect(page.locator("#view-overview")).toBeVisible(); };
// a small company as an Italian Excel writes it: semicolons, decimal commas, monthly pay, a column with names
const rows = Array.from({ length: 240 }, (_, i) => {
  const left = i % 9 === 0, low = i % 3 === 0;
  return [`M${i}`, `Persona ${i}`, `01/0${1 + (i % 9)}/2020`, left ? `15/0${1 + ((i / 9) % 9)}/2026` : "", left ? "Dimissioni volontarie" : "", i % 2 ? "Vendite" : "Produzione", i % 4 < 2 ? "IT" : "ES", i % 2 ? "Donna" : "Uomo", low ? "1.500,50" : "2.000,00", "2.000,00", i % 5 ? "" : "900,00"].join(";");
});
const csv = ["Matricola;Cognome;Data assunzione;Data cessazione;Tipo cessazione;Reparto;Paese;Sesso;Retribuzione;Punto medio fascia;Premio", ...rows].join("\r\n");
const load = (page, text, name = "organico.csv") => page.locator("#file").setInputFiles({ name, mimeType: "text/csv", buffer: Buffer.from(text) });

test("the sample opens every section with its figures, in both languages", async ({ page }) => {
  const asked = [];
  page.on("request", (r) => asked.push(new URL(r.url()).origin));
  await sample(page);
  await expect(page.locator("#view-overview .s-kpi").first()).toContainText("13.6%");
  await go(page, "cross"); await expect(page.locator("#cross-say")).toContainText("No combination stands out");
  await go(page, "signs"); await expect(page.locator("#view-signs .say")).toContainText("4.5 times");
  await go(page, "pay"); await expect(page.locator("#view-pay .s-kpi").first()).toContainText("17.2%");
  await go(page, "scenarios"); await expect(page.locator("#view-scenarios .s-kpi").first()).toContainText("390");
  await page.locator("[data-lang=it]").click();
  await expect(page.locator("#view-scenarios h1")).toHaveText("Come potrebbe essere il prossimo anno");
  for (const v of ["overview", "cross", "signs", "pay", "scenarios", "documents", "data"]) {
    await go(page, v);
    expect(await page.locator("main").innerText()).not.toMatch(/\{\w+\}|undefined|NaN|\bnull\b/);
  }
  expect([...new Set(asked)]).toEqual([new URL(page.url()).origin]);
});

test("the two things to combine, the country and the groups can be chosen", async ({ page }) => {
  await sample(page);
  await go(page, "cross");
  await page.locator("#cross-b").selectOption("tenure");
  await expect(page.locator("#view-cross .heat")).toContainText("Under 1");
  await go(page, "pay");
  await page.locator("#pay-country").selectOption("PL");
  await page.locator("#pay-by").selectOption("department+level");
  await expect(page.locator("#view-pay")).toContainText("Sales, L1");
  expect(await page.locator("#pay-by option").allTextContents()).not.toContain("Country");
});

test("a scenario changes while it is typed, and the cursor stays in the field", async ({ page }) => {
  await sample(page);
  await go(page, "scenarios");
  const net = page.locator("#sc-table tr").nth(1).locator("td").last(), before = await net.innerText();
  await page.locator("#c-cause").fill("100");
  await expect(net).not.toHaveText(before);
  await expect(page.locator("#c-cause")).toBeFocused();
  await page.locator("#n-0").fill("Pay plan <b>");
  await expect(page.locator("#sc-table")).toContainText("Pay plan <b>");
  await page.locator("#country-0").selectOption("PL");
  await expect(page.locator("#sc-table")).toContainText("(Poland)");
  await page.locator("#l-2-onsite").check();
  await expect(page.locator("#l-2-onsite")).toBeFocused();
  await page.locator("#l-2-onsite-own").fill("300");
  await expect(page.locator("#sc-table tr").nth(3)).toContainText("hybrid work for 50%");
  const cost = await page.locator("#sc-table tr").nth(3).innerText();
  await page.locator("#l-2-onsite-share").fill("900");                       // over 100%: marked, and not used
  await expect(page.locator("#l-2-onsite-share")).toHaveAttribute("aria-invalid", "");
  expect(await page.locator("#sc-table tr").nth(3).innerText()).toBe(cost);
});

test("a file from an Italian Excel is read, names are dropped, monthly pay is asked about", async ({ page }) => {
  await page.goto("./?lang=it");
  await load(page, csv);
  await expect(page.locator("#m-variable")).toHaveValue("Premio");
  await expect(page.locator("#end")).toHaveValue("2026-09");
  await expect(page.locator("#found")).toContainText("“Cognome”");
  expect(await page.locator("#m-id option").allTextContents()).not.toContain("Cognome");
  await page.locator("#times").selectOption("13");
  await page.locator("#to-results").click();
  await expect(page.locator("#view-overview .s-kpi").first()).toContainText("27 dimissioni");
  await go(page, "cross"); await expect(page.locator("#view-cross .heat")).toContainText("Spagna");
  await go(page, "scenarios"); await expect(page.locator("#view-scenarios .s-kpi").first()).toContainText("Dimissioni da aspettarsi");
});

test("a list without leavers, or without the needed columns, says so", async ({ page }) => {
  await page.goto("./?lang=en");
  await load(page, "Employee ID;Department\nA;Sales\nB;Sales");
  await expect(page.locator("#found")).toContainText("Hire date and Leaving date");
  await expect(page.locator("#to-results")).toBeDisabled();
  await load(page, "Employee ID;Hire date;Exit date;Department\nA;2020-01-01;;Sales\nB;2021-01-01;;Sales\nC;someday;;Sales");
  await expect(page.locator("#found")).toContainText("turnover needs the leavers too");
  await expect(page.locator("#found")).toContainText("row 4: Hire date “someday”");
  await page.locator("#to-results").click();
  for (const v of ["cross", "signs", "pay", "scenarios", "documents"]) { await go(page, v); expect(await page.locator("main").innerText()).not.toMatch(/undefined|NaN/); }
  await page.locator("#d-read").click();
  await expect(page.locator("#sheet")).toContainText("Nobody resigned");
});

test("the workbook and the note hold the figures and no employee number", async ({ page }) => {
  await sample(page);
  await go(page, "documents");
  const file = async (id) => { const [d] = await Promise.all([page.waitForEvent("download"), page.locator(id).click()]); return readFileSync(await d.path()); };
  const xlsx = await file("#d-excel"), sheets = await readXlsx(xlsx.buffer.slice(xlsx.byteOffset, xlsx.byteOffset + xlsx.length));
  expect(sheets.map((s) => s.name)).toEqual(["Turnover", "Staying", "Cross analysis", "Signs", "Teams", "Pay", "Scenarios", "Scenarios by place"]);
  expect(sheets[6].rows[1].slice(0, 2)).toEqual(["If nothing changes", expect.closeTo(390, 0)]);
  expect(JSON.stringify(sheets)).not.toMatch(/E0\d{4}/);
  expect((await file("#d-word")).subarray(0, 2).toString()).toBe("PK");
  await page.locator("#d-read").click();
  await expect(page.locator("#sheet")).toContainText("about 390 would resign");
  expect(await page.locator("#sheet").innerText()).not.toMatch(/E0\d{4}/);
});

test("the working file is locked, and opens again with its password", async ({ page }) => {
  await page.goto("./?lang=en");
  await load(page, csv);
  await page.locator("#to-results").click();
  await go(page, "scenarios");
  await page.locator("#n-1").fill("Second plan");
  await page.locator("#save").click();
  await page.locator("#password").fill("a long password"); await page.locator("#password-2").fill("a long password");
  const [d] = await Promise.all([page.waitForEvent("download"), page.locator("#dialog-ok").click()]);
  const text = readFileSync(await d.path(), "utf8");
  expect(text).not.toContain("Second plan");
  await page.reload();
  await page.locator("#file-work").setInputFiles({ name: "x.retention", mimeType: "application/json", buffer: Buffer.from(text) });
  await page.locator("#password").fill("wrong password"); await page.locator("#dialog-ok").click();
  await expect(page.locator("#dialog-error")).toContainText("Wrong password");
  await page.locator("#password").fill("a long password"); await page.locator("#dialog-ok").click();
  await go(page, "scenarios");
  await expect(page.locator("#n-1")).toHaveValue("Second plan");
});

test("the template is read without a complaint", async ({ page }) => {
  await page.goto("./?lang=en");
  const text = readFileSync(new URL("../../web/template_employees.csv", import.meta.url), "utf8");
  expect(parseCsv(text).headers.length).toBe(16);
  await load(page, text);
  await expect(page.locator("#found")).not.toContainText("could not be read");
  await expect(page.locator("#found")).not.toContainText("Not in the file");
});

for (const width of [360, 768, 1280]) test(`nothing is wider than a ${width} px screen`, async ({ page }) => {
  await page.setViewportSize({ width, height: 800 });
  await sample(page, "it");
  for (const v of ["overview", "cross", "signs", "pay", "scenarios", "documents", "data"]) {
    await go(page, v);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), v).toBeLessThanOrEqual(width);
  }
});
