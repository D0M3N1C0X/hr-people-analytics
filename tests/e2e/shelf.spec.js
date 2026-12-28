// The staff list kept on this device by another HR tool, and this tool's own list kept for the others.
import { expect, test } from "@playwright/test";

const PASSWORD = "a long password";
async function keep(page, leavers) {
  await page.goto("./?lang=en");
  await page.evaluate(async ([password, withDates]) => {
    const { keep: put } = await import("./shelf/shelf.js");
    const headers = ["Employee ID", "Department", "Country", "Gender", ...(withDates ? ["Hire date", "Exit date"] : []), "Salary", "Bonus", "Commissions", "Contract type"];
    const rows = Array.from({ length: 200 }, (_, i) => ({ "Employee ID": `ZX${i}`, Department: i % 2 ? "Sales" : "Care", Country: i % 4 < 2 ? "IT" : "PL", Gender: i % 3 ? "F" : "M", "Hire date": "2020-03-01", "Exit date": i % 10 ? "" : "2026-02-10", Salary: i % 4 < 2 ? 2500 : 10000, Bonus: 1000, Commissions: i % 2 ? 500 : 0, "Contract type": i % 5 ? "Permanent" : "Fixed-term" }));
    await put({ name: "staff.xlsx", company: "Rossi", table: { headers, rows, decimalComma: false }, mapping: {}, extra: ["Contract type"], answers: { snapshot: "2026-06-30", multiplier: 12, pln: true, eurPln: 4 } }, password);
  }, [PASSWORD, leavers]);
  await page.reload();
  await expect(page.locator("#shelf")).toHaveAttribute("data-state", "kept");
  await page.locator("#shelf [data-shelf=use]").click();
  await page.locator("#shelf-pass").fill(PASSWORD);
  await page.locator("#shelf-ok").click();
}

test("the kept list fills the columns, the period and how pay is written", async ({ page }) => {
  await keep(page, true);
  await expect(page.locator("#shelf")).toHaveAttribute("data-state", "here");
  await expect(page.locator("#m-commission")).toHaveValue("Commissions");
  await expect(page.locator("#m-contract")).toHaveValue("Contract type");
  await expect(page.locator("#end")).toHaveValue("2026-06");
  await expect(page.locator("#times")).toHaveValue("12");
  await expect(page.locator("#company")).toHaveValue("Rossi");
  await expect(page.locator("#found")).not.toContainText("zloty");              // already turned into euro
  await page.locator("#to-results").click();
  await expect(page.locator("#view-overview .s-kpi").first()).toContainText("20 resignations");
  await expect(page.locator("#view-overview [data-untyped]")).toContainText("every exit counts as a resignation"); // no such column in a staff list
  await page.locator("#line [data-v=scenarios]").click();
  await expect(page.locator("#view-scenarios .s-kpi").nth(2)).toContainText("already counted as resignations");
});

test("a kept list without dates cannot give turnover, and the page says so", async ({ page }) => {
  await keep(page, false);
  await expect(page.locator("#error")).toContainText("no hire or leaving dates");
  await expect(page.locator("#file-name")).toHaveText("");
});

test("a list loaded here can be kept for the other tools, without names", async ({ page }) => {
  await page.goto("./?lang=en");
  const rows = Array.from({ length: 30 }, (_, i) => `K${i};Name ${i};2020-01-01;${i % 6 ? "" : "2026-01-05"};Sales;${20 + i}`);
  await page.locator("#file").setInputFiles({ name: "s.csv", mimeType: "text/csv", buffer: Buffer.from(["Employee ID;Surname;Hire date;Exit date;Department;Months since promotion", ...rows].join("\n")) });
  await page.locator("#shelf [data-shelf=keep]").click();
  await page.locator("#shelf-pass").fill(PASSWORD); await page.locator("#shelf-pass-2").fill(PASSWORD);
  await page.locator("#shelf-ok").click();
  await expect(page.locator("#shelf")).toHaveAttribute("data-state", "here");
  const list = await page.evaluate(async (p) => { const { open } = await import("./shelf/shelf.js"); return open(p); }, PASSWORD);
  expect(list.table.headers).toEqual(["Employee ID", "Hire date", "Exit date", "Department", "Months since promotion"]);
});
