// The page that shows the company across the HR tools takes its figures from summary.js. Here the tool opens the same
// list, and both must say the same: part-timers, pay in zloty, thirteen payments and people who left are all in it.
import { expect, test } from "@playwright/test";

const PASSWORD = "a long password";
test("the summary gives the figures the tool shows for the same list", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => d.accept());
  await page.goto("./?lang=en");
  const x = await page.evaluate(async (password) => {
    const shelf = await import("./shelf/shelf.js"), { summary } = await import("./summary.js");
    const headers = ["Employee ID", "Department", "Country", "Level", "Gender", "Birth date", "Hire date", "Exit date", "FTE", "Salary", "Bonus"];
    const rows = Array.from({ length: 400 }, (_, i) => {
      const country = i % 4 < 2 ? "IT" : "PL", level = 1 + (i % 3), left = i % 9 === 0;
      return { "Employee ID": `ZX${i}`, Department: ["Sales", "Care", "Tech"][i % 5 % 3], Country: country, Level: `L${level}`, Gender: i % 7 < 4 ? "F" : "M", "Birth date": `${1962 + (i % 38)}-05-12`,
        "Hire date": `${2012 + (i % 13)}-0${1 + (i % 9)}-01`, "Exit date": left ? `202${i % 2 ? "5-1" : "6-0"}${i % 3}-15`.replace("-00-", "-04-") : "", FTE: i % 6 ? 1 : 0.8,
        Salary: Math.round((1500 + 400 * level + (i % 7 < 4 ? 0 : 160) + (i % 11) * 9) * (country === "PL" ? 4.2 : 1)), Bonus: i % 3 ? 0 : 1000 * (country === "PL" ? 4.2 : 1) };
    });
    await shelf.keep({ name: "staff.xlsx", company: "Rossi", table: { headers, rows, decimalComma: false }, mapping: {}, answers: { snapshot: "2026-06-30", multiplier: 13, pln: true, eurPln: 4.2 } }, password);
    return summary(await shelf.open(password));
  }, PASSWORD);
  await page.reload();
  await expect(page.locator("#shelf")).toHaveAttribute("data-state", "kept");
  await page.locator("#shelf [data-shelf=use]").click();
  await page.locator("#shelf-pass").fill(PASSWORD);
  await page.locator("#shelf-ok").click();
  await expect(page.locator("#shelf")).toHaveAttribute("data-state", "here");
  const n = (v, d = 0) => v.toLocaleString("en-GB", { minimumFractionDigits: d, maximumFractionDigits: d }), pct = (v, d) => `${n(v * 100, d)}%`;
  expect(x.leftOut).toBe(0);
  await page.locator("#to-results").click();
  const cards = page.locator("#view-overview .s-kpi");
  await expect(cards.nth(0)).toContainText(pct(x.rate, 1));
  await expect(cards.nth(0)).toContainText(`${n(x.exits)} resignations`);
  await expect(cards.nth(2)).toContainText(pct(x.firstYear, 0));
  await expect(cards.nth(3)).toContainText(n(x.next.expected));
  const bars = page.locator("#view-overview .split");
  for (const g of [...x.departments, ...x.countries]) await expect(bars).toContainText(pct(g.rate, 1));
  expect(x.typed).toBe(false);
  expect(errors).toEqual([]);
});
