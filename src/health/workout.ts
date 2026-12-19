import { z } from "zod";

export const activities = [
  "Walking",
  "Running",
  "Cycling",
  "Strength",
  "Rowing",
  "Treadmill",
  "Swimming",
  "Mobility",
  "Other",
] as const;
export const goals = [
  "Move regularly",
  "Build endurance",
  "Build strength",
  "Improve mobility",
] as const;
export const efforts = ["Easy", "Moderate", "Hard"] as const;
export const target = z.object({
  goal: z.enum(goals),
  sessions: z.number().int().min(1).max(7),
  minutes: z.number().int().min(10).max(60),
});
export type Target = z.infer<typeof target>;
export const workout = z.object({
  start: z.iso.datetime(),
  activity: z.enum(activities),
  seconds: z.number().int().min(1).max(86400),
  source: z.enum([
    "Manual",
    "Timer",
    "Apple Health",
    "Health Connect",
    "CSV",
    "TCX",
    "Bluetooth",
  ]),
  metres: z.number().int().min(0).max(1000000).optional(),
  bpm: z.number().int().min(20).max(250).optional(),
  watts: z.number().int().min(0).max(4000).optional(),
  effort: z.enum(efforts).optional(),
});
export type Workout = z.infer<typeof workout>;
export type Activity = Workout["activity"];
export const limit = 500;
export const fitnessData = z.object({
  target: target.optional(),
  workouts: z.array(workout).max(limit),
});
export type FitnessData = z.infer<typeof fitnessData>;
export function duration(seconds: number) {
  const min = Math.floor(seconds / 60);
  if (seconds < 60) return seconds + " sec";
  return min < 60
    ? min + " min"
    : Math.floor(min / 60) + " h " + (min % 60) + " min";
}
export const endTime = (w: Workout) => Date.parse(w.start) + w.seconds * 1000;

// Match the session, not the provider. A watch and a machine may both record it.
function sameSession(a: Workout, b: Workout) {
  const start = Math.max(Date.parse(a.start), Date.parse(b.start));
  const end = Math.min(endTime(a), endTime(b));
  return (
    a.start === b.start || end - start >= Math.max(a.seconds, b.seconds) * 800
  );
}
export function reviewWorkouts(
  existing: Workout[],
  incoming: Workout[],
  now = Date.now(),
) {
  if (!incoming.length)
    throw Error(
      "No completed workouts found. Check the file or device permissions.",
    );
  const additions: Workout[] = [];
  for (const row of incoming) {
    const parsed = workout.safeParse(row);
    if (
      !parsed.success ||
      Date.parse(parsed.data.start) < 0 ||
      endTime(parsed.data) > now + 1000
    )
      throw Error(
        "Check workout times, duration and readings. Only completed workouts can be saved.",
      );
    if (
      !existing.some((w) => sameSession(w, parsed.data)) &&
      !additions.some((w) => sameSession(w, parsed.data))
    )
      additions.push(parsed.data);
    if (additions.length + existing.length > limit)
      throw Error(
        "History holds 500 workouts. Remove older sessions or import fewer rows.",
      );
  }
  const all = [...existing, ...additions].sort(
    (a, b) => Date.parse(b.start) - Date.parse(a.start),
  );
  return { additions, all, skipped: incoming.length - additions.length };
}
