import { z } from "zod";
import type { HealthPlugin, HealthSample } from "@capgo/capacitor-health";

export function localDay(d = new Date()) {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
}
export const daily = z
  .object({
    date: z.iso.date(),
    steps: z.number().int().min(0).max(250000).optional(),
    sleepMinutes: z.number().int().min(0).max(1440).optional(),
  })
  .refine((row) => row.steps !== undefined || row.sleepMinutes !== undefined);
export type Day = z.infer<typeof daily>;

export function mergeDays(previous: Day[], incoming: Day[]) {
  const days = new Map(previous.map((row) => [row.date, row]));
  const seen = new Set<string>();
  for (const row of incoming) {
    if (
      !daily.safeParse(row).success ||
      row.date > localDay() ||
      seen.has(row.date)
    )
      throw Error("Check dates, duplicate days and daily totals.");
    seen.add(row.date);
    days.set(row.date, { ...days.get(row.date), ...row });
  }
  if (!incoming.length) throw Error("No daily totals found.");
  if (days.size > 366)
    throw Error("History holds 366 days. Remove older entries to add more.");
  return [...days.values()].sort((a, b) => b.date.localeCompare(a.date));
}

export function parseCSV(text: string) {
  const [header, ...rows] = text.trim().split(/\r?\n/);
  if (header !== "date,steps,sleepMinutes")
    throw Error("Use the CSV template with the original column names.");
  return rows.map((line) => {
    const fields = line.split(",").map((s) => s.trim());
    if (fields.length !== 3 || fields.slice(1).some((v) => !/^\d*$/.test(v)))
      throw Error("Use whole numbers or blank cells in the CSV.");
    const [date, steps, sleep] = fields;
    return {
      date,
      ...(steps && { steps: Number(steps) }),
      ...(sleep && { sleepMinutes: Number(sleep) }),
    };
  });
}

// Use noon-to-noon windows so overnight sleep belongs to the morning.
// Union overlapping stages from multiple devices before counting minutes.
export function sleepByDay(samples: HealthSample[]) {
  const ranges = samples
    .flatMap<{ stage: string; startDate: string; endDate: string }>((s) =>
      s.stages?.length ? s.stages : [{ ...s, stage: s.sleepState ?? "asleep" }],
    )
    .filter((s) => ["asleep", "light", "deep", "rem"].includes(s.stage))
    .map((s) => [Date.parse(s.startDate), Date.parse(s.endDate)])
    .filter(([a, b]) => b > a && b - a <= 86400000)
    .sort(([a], [b]) => a - b);
  const totals = new Map<string, number>();
  let last = 0;
  for (const [a, b] of ranges) {
    let start = Math.max(last, a);
    while (start < b) {
      const noon = new Date(start);
      noon.setHours(12, 0, 0, 0);
      if (noon.getTime() <= start) noon.setDate(noon.getDate() + 1);
      const day = localDay(noon);
      const end = Math.min(noon.getTime(), b);
      totals.set(day, (totals.get(day) ?? 0) + end - start);
      start = end;
    }
    last = Math.max(last, b);
  }
  return [...totals].map(([date, ms]) => ({
    date,
    sleepMinutes: Math.round(ms / 60000),
  }));
}

export async function readWeek(health: HealthPlugin) {
  const now = new Date(),
    start = new Date(now);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - 6);
  const from = localDay(start),
    today = localDay(now);
  if (!(await health.isAvailable()).available)
    throw Error("Health service unavailable. Check your phone settings.");
  await health.requestAuthorization({ read: ["steps", "sleep"], write: [] });
  const endDate = now.toISOString();
  const night = new Date(start);
  night.setHours(-12);
  const [activity, sleep] = await Promise.allSettled([
    health.queryAggregated({
      dataType: "steps",
      bucket: "day",
      aggregation: "sum",
      startDate: start.toISOString(),
      endDate,
    }),
    health.readSamples({
      dataType: "sleep",
      startDate: night.toISOString(),
      endDate,
      limit: 5000,
    }),
  ]);
  const rows = new Map<string, Day>();
  if (activity.status === "fulfilled")
    for (const sample of activity.value.samples) {
      const date = localDay(new Date(sample.startDate));
      if (date >= from && date <= today && sample.value > 0)
        rows.set(date, { date, steps: Math.round(sample.value) });
    }
  if (sleep.status === "fulfilled")
    for (const row of sleepByDay(sleep.value.samples)) {
      if (row.date >= from && row.date <= today)
        rows.set(row.date, { ...rows.get(row.date), ...row });
    }
  if (!rows.size)
    throw Error(
      "No readings available. Check step and sleep permissions and sync your wearable first.",
    );
  return [...rows.values()];
}
