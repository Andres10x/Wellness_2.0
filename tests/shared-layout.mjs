// Seed both accounts before Vue Flow mounts. Fast responses must replace the
// two local cards, even if the initial graph has not finished rendering.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";

const browser = await chromium.launch({ executablePath: "/usr/bin/chromium" });
try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 880 } });
    const errors = [];
    page.on("pageerror", (err) => errors.push(err.message));
    await page.addInitScript(() => {
      sessionStorage.setItem("demo-person", "ethan@example.com");
      const member = (id, name, role, parents = []) => ({
        id,
        name,
        role,
        parents,
        entries: [],
      });
      const positions = {};
      const members = Array.from({ length: 30 }, (_, i) => {
        const id = i === 0 ? "7" : i === 1 ? "mom" : "r" + i;
        positions[id] = {
          x: (i % 10) * 354 - 970,
          y: Math.floor(i / 10) * 330 + (i % 2) * 58,
        };
        return member(
          id,
          "Member " + i,
          i === 0 ? "You" : i === 1 ? "Mother" : "Cousin",
          i === 0 ? ["mom"] : [],
        );
      });
      const key = "kinwell.demo.v1";
      localStorage.setItem(
        key,
        JSON.stringify({ members, positions, tasks: [] }),
      );
      localStorage.setItem(
        key + ".ethan@example.com",
        JSON.stringify({
          members: [
            member("7", "Recipient", "You"),
            member("son", "Member 0", "Son"),
          ],
          tasks: [],
        }),
      );
      localStorage.setItem(
        "kinwell.demo.links.v1",
        JSON.stringify([
          {
            from: "emma@example.com",
            to: "ethan@example.com",
            member: "mom",
            other: "son",
            id: "full",
            access: { role: "Viewer", all: true, ids: [], medical: false },
          },
        ]),
      );
    });
    await page.goto(process.env.TEST_URL ?? "http://localhost:5173/");
    await page.waitForFunction(
      () => {
        const cards = [...document.querySelectorAll(".card")];
        if (cards.length !== 30) return false;
        const box = document.querySelector(".canvas").getBoundingClientRect();
        return cards.every((c) => {
          const r = c.getBoundingClientRect();
          return (
            r.width > 0 &&
            r.left >= box.left - 1 &&
            r.right <= box.right + 1 &&
            r.top >= box.top - 1 &&
            r.bottom <= box.bottom + 1
          );
        });
      },
      undefined,
      { timeout: 10000 },
    );
    const actual = await page.evaluate(() =>
      Object.fromEntries(
        [...document.querySelectorAll(".card")].map((c) => {
          const matrix = new DOMMatrixReadOnly(
            getComputedStyle(c.closest(".vue-flow__node")).transform,
          );
          return [
            c.querySelector("b").textContent,
            { x: matrix.m41, y: matrix.m42 },
          ];
        }),
      ),
    );
    const expected = await page.evaluate(() => {
      const sender = JSON.parse(localStorage.getItem("kinwell.demo.v1"));
      return Object.fromEntries(
        sender.members.map((m) => [
          m.id === "mom" ? "Recipient" : m.name,
          sender.positions[m.id],
        ]),
      );
    });
    assert.deepEqual(actual, expected);
    assert.equal(await page.getByLabel("Tree layout").inputValue(), "full");
    assert.equal(
      await page.locator(".parent-link .vue-flow__edge-path").count(),
      1,
    );
    assert.equal(await page.locator(".relative-link").count(), 0);
    assert.deepEqual(errors, []);
    await page.close();
    console.log(width, "all 30 cards matched the sender");
  }
} finally {
  await browser.close();
}
