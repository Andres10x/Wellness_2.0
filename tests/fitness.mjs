import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { csvHeader } from "../src/health/workoutImport.ts";

const browser = await chromium.launch({ executablePath: "/usr/bin/chromium" });
try {
  const page = await browser.newPage({
    viewport: { width: 1360, height: 880 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(9000);
  await page.addInitScript(() => {
    window.modelCalls = [];
    window.modelResult = '{"choice":1}';
    Object.defineProperty(window, "LanguageModel", {
      configurable: true,
      value: {
        availability: async () => "available",
        create: async () => ({
          prompt: async (input) => {
            window.modelCalls.push(JSON.parse(input));
            return window.modelResult;
          },
          destroy() {
            window.destroyed = true;
          },
        }),
      },
    });
    const device = new EventTarget();
    const stream = new EventTarget();
    stream.startNotifications = async () => stream;
    device.gatt = {
      connected: false,
      async connect() {
        this.connected = true;
        return this;
      },
      async getPrimaryService(service) {
        window.service = service;
        return {
          async getCharacteristic(id) {
            window.characteristic = id;
            return stream;
          },
        };
      },
      disconnect() {
        this.connected = false;
      },
    };
    window.sendReading = (distance) => {
      stream.value = new DataView(
        Uint8Array.from([0x54, 2, 0xd0, 7, 180, 0, distance, 0, 0, 150, 0, 121])
          .buffer,
      );
      stream.dispatchEvent(new Event("characteristicvaluechanged"));
    };
    window.disconnect = () =>
      device.dispatchEvent(new Event("gattserverdisconnected"));
    Object.defineProperty(navigator, "bluetooth", {
      configurable: true,
      value: {
        requestDevice: async (options) => {
          window.requestOptions = options;
          return device;
        },
      },
    });
  });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const click = (name) => button(name).click();
  const visible = (text) =>
    page.getByText(text, { exact: true }).first().waitFor();
  const history = () =>
    page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("kinwell.demo.v1"))?.fitness
          ?.workouts ?? [],
    );
  const noOverflow = async () => {
    const overflow = await page.evaluate(async () => {
      await document.fonts.ready;
      return Array.from(
        document.querySelectorAll(
          "body,header,nav,.fitness,.panel,dialog[open]",
        ),
      )
        .filter((el) => el.scrollWidth > el.clientWidth + 2)
        .map((el) => [
          el.tagName,
          el.className,
          el.clientWidth,
          el.scrollWidth,
        ]);
    });
    assert.deepEqual(
      overflow,
      [],
      JSON.stringify([page.viewportSize(), overflow]),
    );
  };
  const save = async () => {
    await click("Save workout");
    await page.getByRole("dialog").waitFor({ state: "hidden" });
  };
  await page.goto(process.env.TEST_URL ?? "http://localhost:5173/");
  await page.getByRole("link", { name: "Fitness" }).click();
  await visible("No workouts yet");
  await noOverflow();
  await click("Choose my goal");
  await page.getByLabel("My goal").selectOption("Build endurance");
  await page.getByLabel("Workouts per week").fill("5");
  await click("Save goal");
  await visible("Walk with pace changes");
  await click("Next option");
  await visible("Steady ride");
  await click("Log workout");
  const day = (n) =>
    new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  await page
    .getByRole("combobox", { name: "Activity", exact: true })
    .selectOption("Running");
  await page.getByLabel("Finished at").fill(day(2) + "T10:00");
  await page.getByLabel("Duration in minutes").fill("25");
  await page.getByLabel("How did it feel?").selectOption("Easy");
  await save();
  await page.reload();
  await visible("Running · 25 min");
  assert.equal((await history())[0].effort, "Easy");
  assert.equal(await page.evaluate(() => window.modelCalls.length), 0);
  await click("Use on-device AI");
  await visible("On-device AI pick");
  await visible("Steady ride");
  const prompt = await page.evaluate(() => window.modelCalls[0]);
  assert.deepEqual(prompt.history, [
    { activity: "Running", minutes: 25, effort: "Easy" },
  ]);
  assert.doesNotMatch(
    JSON.stringify(prompt),
    /Emma|Miller|Asthma|Migraine|Albuterol|Pollen|@/,
  );
  assert.equal(await page.evaluate(() => window.destroyed), true);
  await page.evaluate(() => (window.modelResult = '{"choice":999}'));
  await click("Use on-device AI");
  await visible(
    "AI couldn’t select a session. Your built-in suggestion is still available.",
  );
  await visible("Walk with pace changes");
  for (const width of [1231, 1100, 960, 881, 820, 761, 390, 320]) {
    await page.setViewportSize({ width, height: 850 });
    await noOverflow();
  }
  await click("Connect devices");
  await noOverflow();
  const upload = (name, content) =>
    page.locator('input[type="file"]').setInputFiles({
      name,
      mimeType: "text/plain",
      buffer: Buffer.from(content),
    });
  const csv =
    csvHeader +
    "\n" +
    day(2) +
    "T09:35,Running,25,,\n" +
    day(3) +
    "T11:00,Walking,17,1.21,125";
  await upload("workouts.csv", csv);
  await visible("1 duplicate or overlapping sessions skipped.");
  await click("Close dialog");
  assert.equal((await history()).length, 1);
  await click("Connect devices");
  await upload("workouts.csv", csv);
  await visible("Review workouts");
  await noOverflow();
  await save();
  assert.equal((await history())[1].metres, 1210);
  await click("Connect devices");
  await upload("workouts.csv", csv);
  await visible("These sessions already appear in your workout history.");
  await upload("unsafe.tcx", "<!DOCTYPE t><TrainingCenterDatabase/>");
  await visible("Choose a TCX file without document declarations.");
  await upload(
    "workout.tcx",
    '<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2"><Activities><Activity Sport="Biking"><Lap StartTime="' +
      day(4) +
      'T10:00:00Z"><TotalTimeSeconds>600</TotalTimeSeconds><DistanceMeters>2100</DistanceMeters><Track><Trackpoint>Private GPS</Trackpoint></Track></Lap><Lap><TotalTimeSeconds>900</TotalTimeSeconds><DistanceMeters>3300</DistanceMeters></Lap></Activity></Activities></TrainingCenterDatabase>',
  );
  await visible("Review workouts");
  await save();
  assert.deepEqual((await history())[2], {
    start: day(4) + "T10:00:00.000Z",
    activity: "Cycling",
    metres: 5400,
    seconds: 1500,
    source: "TCX",
  });
  await page.getByLabel("Rate Walking effort").selectOption("Moderate");
  assert.equal((await history())[1].effort, "Moderate");
  page.once("dialog", (d) => d.accept());
  await click("Remove Walking workout");
  await visible("2 saved");
  await click("Connect devices");
  await click("Connect & record");
  await page.getByText(/Connected. Start moving/).waitFor();
  assert.deepEqual(
    await page.evaluate(() => [
      window.requestOptions,
      window.service,
      window.characteristic,
    ]),
    [{ filters: [{ services: [0x1826] }] }, 0x1826, 0x2ad2],
  );
  await page.evaluate(() => window.sendReading(100));
  await visible("121 bpm");
  await page.waitForTimeout(1150);
  await page.evaluate(() => {
    window.sendReading(145);
    window.disconnect();
  });
  await visible("Bluetooth disconnected. Recording ended at the last reading.");
  await save();
  const live = (await history())[0];
  assert.equal(live.metres, 45);
  assert.equal(live.bpm, 121);
  assert.equal(live.source, "Bluetooth");
  assert.ok(live.seconds > 0);
  assert.match(await page.locator(".numbers").innerText(), /3\s*\/ 5/);
  await click("Start workout");
  await visible("Warm up with easy movement.");
  await page.waitForTimeout(1100);
  await click("End recording");
  await visible("Review workouts");
  await page.getByLabel("How did it feel?").selectOption("Hard");
  await save();
  await visible("Optional recovery");
  assert.equal((await history())[0].source, "Timer");
  assert.equal(await button("Use on-device AI").count(), 0);
  await noOverflow();
  await page.evaluate(() =>
    sessionStorage.setItem("demo-person", "ethan@example.com"),
  );
  await page.reload();
  await visible("No workouts yet");
  await visible("What’s your goal?");
  // Exercise the native permission and confirmation flow with a simulated Capacitor bridge.
  for (const source of ["Apple Health", "Health Connect"]) {
    const phone = await browser.newPage({
      viewport: { width: 390, height: 820 },
    });
    phone.setDefaultTimeout(9000);
    phone.on("pageerror", (e) => errors.push(e.message));
    await phone.addInitScript((source) => {
      if (source === "Apple Health")
        window.webkit = { messageHandlers: { bridge: {} } };
      else window.androidBridge = {};
      window.Capacitor = {
        PluginHeaders: [
          {
            name: "Health",
            methods: [
              "isAvailable",
              "requestAuthorization",
              "queryWorkouts",
            ].map((name) => ({ name, rtype: "promise" })),
          },
        ],
        nativePromise: async (_, method, opts) => {
          if (method === "isAvailable") return { available: true };
          if (method === "requestAuthorization") {
            window.healthRequest = opts;
            return { readDenied: window.allow ? [] : ["workouts"] };
          }
          if (method === "queryWorkouts")
            return {
              workouts: [1, 2].map((days) => ({
                startDate: new Date(Date.now() - days * 86400000).toISOString(),
                endDate: new Date(
                  Date.now() - days * 86400000 + 1200000,
                ).toISOString(),
                duration: 1200,
                workoutType: "cycling",
                totalDistance: 4100,
                sourceId: "testDevice",
                platformId: "private",
              })),
            };
          throw Error("Unexpected native request");
        },
      };
    }, source);
    await phone.goto(page.url());
    const tap = (name) =>
      phone.getByRole("button", { name, exact: true }).click();
    await tap("Connect devices");
    const read = "Read " + source + " workouts";
    await tap(read);
    await phone.getByRole("alert").waitFor();
    assert.deepEqual(await phone.evaluate(() => window.healthRequest), {
      read: ["workouts"],
      write: [],
    });
    await phone.evaluate(() => {
      window.allow = true;
    });
    await tap(read);
    await phone.getByRole("button", { name: "Save 2 workouts" }).waitFor();
    assert.equal(
      await phone.evaluate(() => localStorage.getItem("kinwell.demo.v1")),
      null,
    );
    await phone.getByRole("checkbox").first().uncheck();
    await tap("Save workout");
    await phone.getByText("1 saved", { exact: true }).waitFor();
    const imported = await phone.evaluate(
      () =>
        JSON.parse(localStorage.getItem("kinwell.demo.v1")).fitness.workouts,
    );
    assert.equal(imported.length, 1);
    assert.equal(imported[0].source, source);
    assert.equal(imported[0].metres, 4100);
    assert.doesNotMatch(JSON.stringify(imported), /testDevice|private/);
    await phone.close();
  }
  assert.deepEqual(errors, []);
  console.log(
    "Fitness layout, goal and history, device AI, files, Bluetooth disconnect, timer, account isolation and simulated phone sync passed",
  );
} finally {
  await browser.close();
}
