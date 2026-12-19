import type { HealthPlugin } from "@capgo/capacitor-health";
import { activities, limit, type Activity, type Workout } from "./workout.ts";

function activity(type: string): Activity {
  const key = type.toLowerCase();
  if (/cycling|biking|bicycle/.test(key)) return "Cycling";
  if (/treadmill/.test(key)) return "Treadmill";
  if (/running/.test(key)) return "Running";
  if (/walk|hik/.test(key)) return "Walking";
  if (/swim/.test(key)) return "Swimming";
  if (/rowing/.test(key)) return "Rowing";
  if (/strength|weightlift|calisthenics/.test(key)) return "Strength";
  if (/yoga|flexibility|stretching|pilates/.test(key)) return "Mobility";
  return "Other";
}
export async function readWorkouts(
  health: HealthPlugin,
  source: "Apple Health" | "Health Connect",
  now = new Date(),
) {
  if (!(await health.isAvailable()).available)
    throw Error("Health service unavailable. Check your phone settings.");
  const permission = await health.requestAuthorization({
    read: ["workouts"],
    write: [],
  });
  if (permission.readDenied.includes("workouts"))
    throw Error(
      "Allow read access to workouts in your health settings, then try again.",
    );
  const start = new Date(now);
  start.setDate(start.getDate() - 27);
  start.setHours(0, 0, 0, 0);
  const result: Workout[] = [];
  let anchor: string | undefined;
  const seen = new Set<string>();
  do {
    const response = await health.queryWorkouts({
      startDate: start.toISOString(),
      endDate: now.toISOString(),
      limit: 100,
      ascending: false,
      anchor,
    });
    for (const w of response.workouts) {
      const time = Date.parse(w.startDate);
      if (!(
        time >= start.getTime() &&
        Date.parse(w.endDate) <= now.getTime() &&
        w.duration > 0
      ))
        continue;
      result.push({
        start: new Date(time).toISOString(),
        activity: activity(w.workoutType),
        seconds: Math.round(w.duration),
        source,
        ...(w.totalDistance != null && { metres: Math.round(w.totalDistance) }),
      });
    }
    anchor = response.anchor;
    if (anchor && (seen.has(anchor) || seen.size >= 9))
      throw Error(
        "Could not finish reading workouts. Try a smaller file import.",
      );
    if (anchor) seen.add(anchor);
  } while (anchor);
  return result;
}
export const csvHeader = "start,activity,minutes,distanceKm,averageBpm";
function iso(value: string) {
  if (
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)?$/.test(
      value,
    ) ||
    !Number.isFinite(Date.parse(value)) ||
    new Date(value.slice(0, 10)).toISOString().slice(0, 10) !==
      value.slice(0, 10)
  )
    throw Error("Use a valid start time such as 2026-01-02T09:30.");
  return new Date(value).toISOString();
}
export function parseWorkouts(text: string): Workout[] {
  const [head, ...lines] = text.trim().split(/\r?\n/, limit + 2);
  if (lines.length > limit)
    throw Error("Choose a file with 500 workouts or fewer.");
  if (head !== csvHeader)
    throw Error("Use the workout CSV template with the original headings.");
  return lines.map((line) => {
    const cols = line.split(",").map((s) => s.trim());
    const [time, type, min, km, hr] = cols;
    const kind = activities.find(
      (k) => k.toLowerCase() === type?.toLowerCase(),
    );
    if (
      cols.length !== 5 ||
      !kind ||
      !/^\d+$/.test(min) ||
      (km && !/^\d+(\.\d+)?$/.test(km)) ||
      (hr && !/^\d+$/.test(hr))
    )
      throw Error(
        "Use a listed activity, whole minutes and valid optional distance and heart rate.",
      );
    return {
      start: iso(time),
      activity: kind,
      seconds: Number(min) * 60,
      source: "CSV",
      ...(km && { metres: Math.round(Number(km) * 1000) }),
      ...(hr && { bpm: Number(hr) }),
    };
  });
}

// Only extract activity/lap summaries. Routes, trackpoints and device IDs stay out of storage.
export function readTcx(text: string): Workout[] {
  if (/<!DOCTYPE|<!ENTITY/i.test(text))
    throw Error("Choose a TCX file without document declarations.");
  const xml = new DOMParser().parseFromString(text, "application/xml");
  if (
    xml.querySelector("parsererror") ||
    xml.documentElement.localName !== "TrainingCenterDatabase"
  )
    throw Error("Choose a valid Training Center XML (TCX) export.");
  const sessions = xml.getElementsByTagNameNS("*", "Activity");
  if (sessions.length > limit)
    throw Error("Choose a file with 500 workouts or fewer.");
  return Array.from(sessions, (item) => {
    const laps = Array.from(item.children).filter((x) => x.localName === "Lap");
    const start = iso(laps[0]?.getAttribute("StartTime") ?? "");
    let seconds = 0,
      metres = 0;
    for (const lap of laps) {
      const get = (key: string) =>
        Array.from(lap.children).find((x) => x.localName === key)?.textContent;
      const length = Number(get("TotalTimeSeconds"));
      const distance = Number(get("DistanceMeters") ?? 0);
      if (!(length > 0) || !(distance >= 0))
        throw Error("Check the duration and distance in the TCX file.");
      seconds += length;
      metres += distance;
    }
    return {
      start,
      activity: activity(item.getAttribute("Sport") ?? "Other"),
      source: "TCX",
      seconds: Math.round(seconds),
      ...(metres > 0 && { metres: Math.round(metres) }),
    };
  });
}
