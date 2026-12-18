// Use fictional profiles and a simulated browser model. No cloud keys or model downloads.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const browser = await chromium.launch({ executablePath: "/usr/bin/chromium" });
const url = (process.env.TEST_URL ?? "http://localhost:5173/") + "#/records";
const errors = [];
try {
  for (const width of [1440, 820, 390, 320]) {
    const page = await browser.newPage({
      viewport: { width, height: width === 320 ? 568 : 850 },
    });
    page.setDefaultTimeout(7000);
    page.on("pageerror", (err) => errors.push(err.message));
    await page.addInitScript(() => {
      Object.defineProperty(window, "LanguageModel", {
        value: undefined,
        configurable: true,
      });
    });
    await page.goto(url);
    await page.getByLabel("My records only").check();
    assert.equal(await page.locator(".row").count(), 5);
    const button = (name) => page.getByRole("button", { name, exact: true });
    const open = button("Explain Asthma for Emma Miller");
    await open.click();
    const dialog = page.getByRole("dialog", { name: "My record assistant" });
    await dialog.getByText(/airways in the lungs/).waitFor();
    await button("Explain the notes").click();
    await dialog.getByText(/relative was reported/).waitFor();
    await button("Questions for my visit").click();
    await dialog.getByText(/How was this condition identified/).waitFor();
    const input = dialog.getByLabel("Ask about a medical term");
    const ask = async (q) => {
      await input.fill(q);
      await input.press("Enter");
    };
    await ask("What does HTN mean?");
    await dialog.getByText(/high blood pressure/).waitFor();
    await ask("What dose should I take?");
    await dialog.getByText(/check with a clinician or pharmacist/).waitFor();
    await ask("unrecognised wording");
    await dialog.getByText(/explain that reliably/).waitFor();
    assert.ok(
      await dialog.evaluate(
        (d) =>
          d.scrollWidth <= d.clientWidth &&
          d.getBoundingClientRect().bottom <= innerHeight,
      ),
    );
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached" });
    assert.ok(await open.evaluate((el) => document.activeElement === el));
    await button("Explain Albuterol inhaler for Emma Miller").click();
    await dialog.getByText(/salbutamol/).waitFor();
    assert.doesNotMatch(
      await dialog.innerText(),
      /unrecognised wording|family history/,
    );
    await button("Close assistant").click();
    await page.getByLabel("Search records").fill("albuterol");
    await page.locator(".open-record").click();
    await page
      .getByRole("complementary", { name: "Member profile" })
      .getByText("Albuterol inhaler")
      .waitFor();
    await page
      .getByRole("button", { name: "Close profile", exact: true })
      .last()
      .click();
    assert.ok(
      await page.evaluate(
        () => document.querySelector(".page").scrollWidth <= innerWidth,
      ),
    );
    await page.close();
    console.log(
      width,
      "local guide, keyboard, filtering and record opening passed",
    );
  }

  const p = await browser.newPage();
  p.setDefaultTimeout(7000);
  p.on("pageerror", (e) => errors.push(e.message));
  await p.addInitScript(() => {
    const member = (id, name, entries) => ({
      id,
      name,
      entries,
      role: id === "7" ? "You" : "Parent",
      parents: [],
    });
    const key = "kinwell.demo.v1";
    localStorage.setItem(
      key,
      JSON.stringify({
        tasks: [],
        members: [
          member("7", "Demo One", [
            {
              name: "Hysterectomy",
              group: "Procedures",
              procedureDate: "2020-06-01",
              detail: "S/P surgery. <img src=x onerror=alert(1)>",
              document: {
                name: "confidential.pdf",
                format: "pdf",
                id: crypto.randomUUID(),
              },
            },
          ]),
          member("8", "Other Profile", [
            {
              name: "Other private entry",
              group: "Conditions",
              detail: "Unrelated note",
            },
          ]),
        ],
      }),
    );
    localStorage.setItem(
      key + ".ethan@example.com",
      JSON.stringify({
        tasks: [],
        members: [
          member("7", "Demo Two", [
            { name: "Migraine", group: "Conditions", detail: "Past" },
          ]),
        ],
      }),
    );
    window.modelCalls = [];
    window.destroyed = 0;
    Object.defineProperty(window, "LanguageModel", {
      value: {
        availability: async () => "downloadable",
        create: async () => ({
          prompt: async (payload, { signal }) => {
            const input = JSON.parse(payload);
            window.modelCalls.push(input);
            if (input.question === "delay")
              return new Promise((_, reject) =>
                signal.addEventListener("abort", () => reject(signal.reason)),
              );
            if (input.question === "error") throw Error("private exception");
            if (input.question === "invalid") return "invalid response";
            if (input.question === "unsafe")
              return JSON.stringify({ explanation: "Take 200 mg every day." });
            return JSON.stringify({
              explanation: "This is surgery to remove the womb.",
            });
          },
          destroy() {
            window.destroyed++;
          },
        }),
      },
    });
  });
  await p.goto(url);
  const explain = p.getByRole("button", {
    name: "Explain Hysterectomy for Demo One",
  });
  await explain.waitFor();
  const requests = [];
  p.on("request", (r) => requests.push(r.resourceType()));
  const before = await p.evaluate(() => JSON.stringify(localStorage));
  await explain.click();
  const d = p.getByRole("dialog");
  await d.getByText(/2020-06-01/).waitFor();
  await d.getByText(/several GB/).waitFor();
  assert.equal(await d.locator("img").count(), 0);
  assert.equal(await p.evaluate(() => window.modelCalls.length), 0);
  await d.getByText("Download AI and explain").click();
  await d.getByText("This is surgery to remove the womb.").waitFor();
  const [call] = await p.evaluate(() => window.modelCalls);
  assert.deepEqual(call, {
    category: "Procedures",
    title: "Hysterectomy",
    note: "S/P surgery. <img src=x onerror=alert(1)>",
    question: "Explain this record in simpler words",
  });
  assert.equal(await p.evaluate(() => window.destroyed), 1);
  const ask = async (q) => {
    await d.getByRole("textbox").fill(q);
    await d.getByRole("button", { name: "Ask assistant" }).click();
  };
  await ask("unsafe");
  await d.getByText(/explain that reliably/).waitFor();
  assert.doesNotMatch(await d.innerText(), /200 mg/);
  for (const q of ["error", "invalid"]) {
    await ask(q);
    await d.getByText(/couldn’t finish/).waitFor();
    assert.doesNotMatch(await d.innerText(), /private exception/);
  }
  await ask("delay");
  await d.getByText("Cancel").click();
  await p.waitForFunction(() => window.destroyed === 5);
  await ask("delay");
  await d.getByText("Cancel").waitFor();
  await p.keyboard.press("Escape");
  await p.waitForFunction(() => window.destroyed === 6);
  assert.equal(await p.evaluate(() => JSON.stringify(localStorage)), before);
  assert.deepEqual(requests, []);
  await p.evaluate(() =>
    sessionStorage.setItem("demo-person", "ethan@example.com"),
  );
  await p.reload();
  await p
    .getByRole("button", { name: "Explain Migraine for Demo Two" })
    .click();
  assert.doesNotMatch(
    await p.locator("body").innerText(),
    /Hysterectomy|Demo One|Unrelated note|surgery|delay/,
  );
  assert.equal(await p.evaluate(() => window.modelCalls.length), 0);
  assert.deepEqual(errors, []);
  console.log(
    "Model opt-in, prompt scope, cancellation, failure, no network or storage writes and demo account isolation passed",
  );
} finally {
  await browser.close();
}
