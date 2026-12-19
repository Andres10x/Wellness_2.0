import test from "node:test";
import assert from "node:assert/strict";
import type { HealthPlugin } from "@capgo/capacitor-health";
import {
  reviewWorkouts,
  fitnessData,
  type Workout,
  type Target,
} from "../src/health/workout.ts";
import {
  csvHeader,
  parseWorkouts,
  readWorkouts,
} from "../src/health/workoutImport.ts";
import { decode, accumulator } from "../src/health/fitnessBluetooth.ts";
import { coach, progress } from "../src/health/fitnessCoach.ts";

const now = new Date(2026, 0, 20, 16);
const goal: Target = { goal: "Build endurance", sessions: 5, minutes: 20 };
function entry(days: number, fields: Partial<Workout> = {}): Workout {
  return {
    activity: "Cycling",
    seconds: 1800,
    start: new Date(2026, 0, 20 - days, 10).toISOString(),
    source: "Manual",
    ...fields,
  };
}

test("workouts require valid completed intervals and deduplicate across devices", () => {
  const saved = entry(2);
  const bike = {
    ...saved,
    start: new Date(Date.parse(saved.start) + 60000).toISOString(),
    source: "Bluetooth" as const,
  };
  const next = entry(1);
  const review = reviewWorkouts(
    [saved],
    [bike, next, entry(1, { source: "Apple Health" })],
    now.getTime(),
  );
  assert.equal(review.skipped, 2);
  assert.deepEqual(review.additions, [next]);
  assert.deepEqual(review.all, [next, saved]);
  for (const fields of [
    { seconds: 0 },
    { seconds: 86401 },
    { bpm: 300 },
    { start: "bad" },
    { start: now.toISOString() },
  ]) {
    assert.throws(
      () => reviewWorkouts([], [entry(1, fields)], now.getTime()),
      /completed/,
    );
  }
  assert.equal(
    fitnessData.safeParse({ target: { ...goal, sessions: 8 }, workouts: [] })
      .success,
    false,
  );
  assert.throws(
    () => reviewWorkouts(Array(500).fill(saved), [next], now.getTime()),
    /500/,
  );
});

test("workout CSV validates columns, date and row limits and converts optional readings", () => {
  const read = (line: string) => parseWorkouts(csvHeader + "\n" + line);
  const row = "2026-01-10T10:30-05:00,running,25,4.125,130";
  assert.deepEqual(read(row), [
    {
      start: "2026-01-10T15:30:00.000Z",
      activity: "Running",
      seconds: 1500,
      source: "CSV",
      metres: 4125,
      bpm: 130,
    },
  ]);
  for (const bad of [
    row.replace("running", "unknown"),
    row.replace("01-10", "02-30"),
    row + ",id",
    row.replace("25,", "-2,"),
  ])
    assert.throws(() => read(bad));
  assert.throws(() => read(Array(501).fill(row).join("\n")), /500/);
});

test("phone imports request workouts only, page results and discard identifiers", async () => {
  const calls: string[] = [];
  const record = {
    workoutType: "traditionalStrengthTraining",
    duration: 1200,
    startDate: entry(1).start,
    endDate: new Date(2026, 0, 19, 10, 20).toISOString(),
    platformId: "private",
    sourceName: "private",
    metadata: { extra: "private" },
  };
  const health = {
    isAvailable: async () => ({ available: true }),
    requestAuthorization: async (options: unknown) => {
      assert.deepEqual(options, { read: ["workouts"], write: [] });
      return { readDenied: [] };
    },
    queryWorkouts: async ({
      anchor,
      startDate,
      endDate,
    }: {
      anchor?: string;
      startDate: string;
      endDate: string;
    }) => {
      calls.push(anchor ?? "first");
      assert.equal(startDate, new Date(2026, 0, 20 - 27).toISOString());
      assert.equal(endDate, now.toISOString());
      return anchor
        ? { workouts: [{ ...record, startDate: entry(30).start }] }
        : {
            workouts: [record, { ...record, endDate: entry(-1).start }],
            anchor: "second",
          };
    },
  };
  assert.deepEqual(
    await readWorkouts(health as unknown as HealthPlugin, "Apple Health", now),
    [entry(1, { seconds: 1200, source: "Apple Health", activity: "Strength" })],
  );
  assert.deepEqual(calls, ["first", "second"]);
  const denied = {
    ...health,
    requestAuthorization: async () => ({ readDenied: ["workouts"] }),
  };
  await assert.rejects(
    readWorkouts(denied as unknown as HealthPlugin, "Health Connect", now),
    /read access/,
  );
  assert.equal(calls.length, 2);
  const stuck = {
    ...health,
    queryWorkouts: async () => ({ anchor: "bad", workouts: [] }),
  };
  await assert.rejects(
    readWorkouts(stuck as unknown as HealthPlugin, "Health Connect", now),
    /finish/,
  );
});

test("Bluetooth decodes read-only FTMS and HR data, ignoring malformed packets and missing contact", () => {
  const bytes = (...values: number[]) =>
    new DataView(Uint8Array.from(values).buffer);
  const bike = decode(
    "Indoor bike",
    bytes(0x54, 2, 0xd0, 7, 180, 0, 100, 0, 0, 150, 0, 121),
  );
  assert.deepEqual(bike, {
    speed: 20,
    cadence: 90,
    distance: 100,
    watts: 150,
    bpm: 121,
  });
  assert.deepEqual(
    decode("Rower", bytes(0x24, 2, 60, 1, 0, 120, 0, 0, 130, 0, 110)),
    { cadence: 30, distance: 120, watts: 130, bpm: 110 },
  );
  assert.deepEqual(decode("Treadmill", bytes(4, 1, 0xf4, 1, 50, 0, 0, 100)), {
    speed: 5,
    distance: 50,
    bpm: 100,
  });
  assert.deepEqual(decode("Heart rate monitor", bytes(1, 140, 0)), {
    bpm: 140,
  });
  assert.equal(decode("Heart rate monitor", bytes(4, 100)), undefined);
  assert.equal(decode("Indoor bike", bytes(0x54, 2, 10, 1)), undefined);
  const data = accumulator();
  data.add(bike!);
  data.add({ distance: 130, watts: 100, bpm: 119 });
  data.add({ distance: 0 });
  data.add({ distance: 40 });
  assert.deepEqual(data.summary(), { metres: 70, watts: 125, bpm: 120 });
});

test("coach uses rolling local days, ratings, training goal and time available", () => {
  const days = [
    entry(1, { effort: "Hard", metres: 3100 }),
    entry(2, { activity: "Walking", effort: "Easy" }),
    entry(6, { effort: "Hard" }),
    entry(7),
    entry(27),
    entry(28),
  ];
  const p = progress(days, [], now);
  assert.equal(p.week.length, 3);
  assert.equal(p.seconds, 5400);
  assert.equal(p.metres, 3100);
  assert.equal(p.recent.length, 5);
  const advice = coach(goal, p);
  assert.equal(advice.choices[0].activity, "Walking");
  assert.equal(advice.learned, true);
  assert.equal(advice.choices[0].minutes, 20);
  assert.equal(
    coach({ ...goal, goal: "Build strength" }, p).choices[0].activity,
    "Strength",
  );
  assert.equal(
    coach({ ...goal, goal: "Improve mobility" }, p).choices[0].activity,
    "Mobility",
  );
  assert.equal(coach(goal, progress([], [], now)).choices[0].minutes, 10);
  assert.equal(
    coach(goal, progress([entry(0)], [], now)).choices[0].activity,
    "Cycling",
  );
  assert.equal(
    coach(
      goal,
      progress(
        [entry(2, { activity: "Treadmill", source: "Bluetooth" })],
        [],
        now,
      ),
    ).choices[0].activity,
    "Treadmill",
  );
});

test("recovery takes priority over the model after hard efforts, short sleep, recent strength or target completion", () => {
  const sleep = [20, 19, 18, 17].map((day) => ({
    date: "2026-01-" + day,
    sleepMinutes: day === 20 ? 350 : 450,
  }));
  const suggest = (rows: Workout[], target = goal) =>
    coach(target, progress(rows, [], now));
  assert.equal(suggest([entry(0, { effort: "Hard" })]).recovery, true);
  assert.equal(
    suggest([entry(1, { activity: "Strength" })], {
      ...goal,
      goal: "Build strength",
    }).recovery,
    true,
  );
  assert.equal(suggest([entry(1)], { ...goal, sessions: 1 }).recovery, true);
  assert.equal(coach(goal, progress([], sleep, now)).recovery, true);
  assert.equal(
    coach(goal, progress([], sleep.slice(0, 3), now)).recovery,
    false,
  );
});
