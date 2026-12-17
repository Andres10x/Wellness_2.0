import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import {
  localDay,
  mergeDays,
  parseCSV,
  readWeek,
  sleepByDay,
} from "../src/health/habits.ts";
const date = localDay();
const row = { date, steps: 7812 };
assert.throws(() => mergeDays([], [row, row]));
assert.throws(() => mergeDays([], [{ date: "2025-02-29", steps: 7 }]));
assert.throws(() => mergeDays([], [{ date, sleepMinutes: 1441 }]));
assert.throws(() => parseCSV("date,steps,sleepMinutes\n2025-01-01,=1,2"));
assert.deepEqual(mergeDays([row], [{ date, sleepMinutes: 0 }]), [
  { ...row, sleepMinutes: 0 },
]);
const stage = (startDate, endDate, sleepState) => ({
  startDate,
  endDate,
  sleepState,
});
assert.deepEqual(
  sleepByDay([
    stage("2026-01-01T21:00", "2026-01-02T07:00", "inBed"),
    stage("2026-01-01T22:00", "2026-01-02T04:00", "deep"),
    stage("2026-01-02T03:00", "2026-01-02T05:00", "asleep"),
    stage("2026-01-02T05:00", "2026-01-02T06:00", "awake"),
  ]),
  [{ date: "2026-01-02", sleepMinutes: 420 }],
);
const health = {
  isAvailable: async () => ({ available: true }),
  requestAuthorization: async (opts) =>
    assert.deepEqual(opts, { read: ["steps", "sleep"], write: [] }),
  queryAggregated: async () => ({
    samples: [{ startDate: new Date().toISOString(), value: 7812 }],
  }),
  readSamples: async () => {
    throw Error("denied");
  },
};
assert.deepEqual(await readWeek(health), [row]);
await assert.rejects(
  readWeek({ ...health, queryAggregated: async () => ({ samples: [] }) }),
  /No readings/,
);
const browser = await chromium.launch({ executablePath: "/usr/bin/chromium" });
try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 850 } });
    page.setDefaultTimeout(7000);
    await page.goto(process.env.TEST_URL ?? "http://localhost:5173");
    await page.getByLabel("Account menu").click();
    await page.getByRole("button", { name: "My profile" }).click();
    await page.getByText("Personal information").waitFor();
    await page.getByText("Enter daily totals").click();
    await page.getByLabel("Steps", { exact: true }).fill("7812");
    await page.getByText("Save day").click();
    await page.getByText("Import CSV").click();
    const upload = (buffer) =>
      page.getByLabel("Daily totals CSV").setInputFiles({
        name: "data.csv",
        mimeType: "text/csv",
        buffer: Buffer.from(buffer),
      });
    await upload("invalid");
    await page.getByRole("alert").waitFor();
    await upload("date,steps,sleepMinutes\n" + date + ",,453");
    await page.getByText("Save totals").click();
    await page.getByText("Save totals").waitFor({ state: "hidden" });
    await page.reload();
    await page.getByText("7h 33m").first().waitFor();
    assert.equal(
      await page.locator(".metric strong").first().innerText(),
      "7,812",
    );
    assert.equal(
      await page
        .locator(".mine")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
      true,
    );
    page.once("dialog", (d) => d.accept());
    await page.getByLabel("Remove " + date).click();
    await page.getByText(/No readings yet/).waitFor();
    await page.getByText("View my medical history").click();
    await page
      .locator("aside")
      .getByText("Medical history", { exact: true })
      .waitFor();
    await page.close();
    console.log(width, "passed");
  }
} finally {
  await browser.close();
}
