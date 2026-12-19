import type { Day } from "./habits";
import { localDay } from "./dates.ts";
import {
  duration,
  endTime,
  type Activity,
  type Target,
  type Workout,
} from "./workout.ts";
import { createDeviceSession } from "./deviceModel.ts";

export function progress(history: Workout[], habits: Day[], now = new Date()) {
  const date = (offset: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() + offset);
    return localDay(d);
  };
  const recent = history
    .filter(
      (w) =>
        localDay(new Date(w.start)) >= date(-27) &&
        endTime(w) <= now.getTime() + 1000,
    )
    .sort((a, b) => b.start.localeCompare(a.start));
  const days = Array.from({ length: 7 }, (_, i) => {
    const day = date(i - 6);
    const workouts = recent.filter((w) => localDay(new Date(w.start)) === day);
    return {
      day,
      workouts,
      seconds: workouts.reduce((s, w) => s + w.seconds, 0),
    };
  });
  const week = days.flatMap((d) => d.workouts);
  const latestSleep = habits.find((d) => d.date === date(0))?.sleepMinutes;
  const priorSleep = habits
    .filter((d) => d.date >= date(-7) && d.date < date(0))
    .flatMap((d) => d.sleepMinutes ?? []);
  const steps = habits.find((d) => d.date === date(0))?.steps;
  const shortSleep =
    latestSleep !== undefined &&
    priorSleep.length >= 3 &&
    latestSleep + 60 <
      priorSleep.reduce((a, b) => a + b, 0) / priorSleep.length;
  return {
    days,
    week,
    recent,
    steps,
    latestSleep,
    shortSleep,
    seconds: days.reduce((n, d) => n + d.seconds, 0),
    metres: week.reduce((n, w) => n + (w.metres ?? 0), 0),
    hard: recent.some(
      (w) => w.effort === "Hard" && now.getTime() - endTime(w) < 86400000,
    ),
    strength: recent.some(
      (w) =>
        w.activity === "Strength" && now.getTime() - endTime(w) < 172800000,
    ),
  };
}

function session(
  activity: Activity,
  title: string,
  work: string,
  minutes: number,
) {
  const edge = Math.min(5, Math.floor(minutes / 4));
  return { activity, title, work, minutes, edge, main: minutes - 2 * edge };
}

// Estimate the fit of a session from up to three similarly long rated workouts
// of that activity. Unseen activities stay neutral and uncertain matches count less.
function fit(rated: Workout[], activity: Activity, minutes: number) {
  const nearest = rated
    .filter((w) => w.activity === activity)
    .map((w) => ({
      distance: Math.abs(w.seconds / 60 - minutes),
      effort: w.effort,
    }))
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 3);
  let score = 0,
    weights = 1;
  for (const entry of nearest) {
    const weight = 1 / (1 + entry.distance / 5);
    weights += weight;
    score +=
      weight *
      (entry.effort === "Hard" ? -1 : entry.effort === "Easy" ? 0.6 : 1);
  }
  return score / weights;
}
export function coach(target: Target, p: ReturnType<typeof progress>) {
  const usual = p.recent.map((w) => w.seconds / 60).sort((a, b) => a - b);
  const middle = Math.floor(usual.length / 2);
  const median = !usual.length
    ? 10
    : usual.length % 2
      ? usual[middle]
      : (usual[middle] + usual[middle - 1]) / 2;
  const minutes = Math.min(
    target.minutes,
    Math.max(10, Math.round(median / 5) * 5),
  );
  const rated = p.recent.filter((w) => w.effort);
  const learned = rated.length >= 3;
  const walk = session(
    "Walking",
    "Easy walk",
    "Walk on level ground at a pace that lets you speak in full sentences. Slow down whenever you need to.",
    minutes,
  );
  const ride = session(
    "Cycling",
    "Steady ride",
    "Pedal with light resistance at a comfortable, conversational pace. Take easy spins between steady stretches.",
    minutes,
  );
  const mobility = session(
    "Mobility",
    "Gentle mobility",
    "Alternate shoulder rolls, supported ankle circles and small seated turns. Stay in a comfortable range and pause between movements.",
    Math.min(minutes, 15),
  );
  const strength = session(
    "Strength",
    "Chair & wall circuit",
    "Alternate 5 slow sit-to-stands from a stable chair with 5 wall push-ups. Rest between sets. Stop before fatigue affects your form.",
    Math.min(minutes, 20),
  );
  const recovery = p.hard
    ? "You rated a workout hard in the last 24 hours."
    : p.shortSleep
      ? "Your latest sleep total was more than an hour below your recent average."
      : target.goal === "Build strength" && p.strength
        ? "You logged strength training in the last 48 hours."
        : p.week.length >= target.sessions
          ? "You reached your seven-day session target."
          : "";
  const options = {
    "Move regularly": [walk, mobility, ride],
    "Build endurance": [
      session(
        "Walking",
        "Walk with pace changes",
        "Alternate 2 minutes of purposeful walking and 1 minute of slower walking. Keep a conversational pace throughout.",
        minutes,
      ),
      ride,
      session(
        "Rowing",
        "Steady row",
        "Use a light setting and easy strokes. Pause to check technique every couple of minutes. Choose this only if familiar with the rower.",
        minutes,
      ),
      session(
        "Treadmill",
        "Easy treadmill walk",
        "Start on a flat setting and walk at an easy, conversational pace. Follow your machine’s safety instructions and slow down as needed.",
        minutes,
      ),
    ],
    "Build strength": [
      strength,
      session(
        "Strength",
        "Supported strength",
        "Alternate 5 supported heel raises and 5 gentle wall push-ups. Take a full rest between sets and keep breathing normally.",
        Math.min(minutes, 20),
      ),
    ],
    "Improve mobility": [
      mobility,
      session(
        "Mobility",
        "Seated range of motion",
        "Sit tall in a stable chair. Alternate gentle heel lifts, knee extensions and shoulder circles, with pauses between rounds.",
        Math.min(minutes, 15),
      ),
    ],
  }[target.goal];
  if (learned)
    options.sort(
      (a, b) =>
        fit(rated, b.activity, b.minutes) - fit(rated, a.activity, a.minutes),
    );
  else if (p.recent.length) {
    const preferred = options.findIndex(
      (o) => o.activity === p.recent[0].activity,
    );
    if (preferred > 0) options.unshift(...options.splice(preferred, 1));
  }
  const choices = recovery
    ? [
        session(
          "Mobility",
          "Optional recovery",
          "Rest if you prefer. If comfortable, slowly move your shoulders, hands and ankles while seated. Keep all movement easy and pain-free.",
          10,
        ),
      ]
    : options;
  const reason = recovery
    ? recovery + " Rest is a good option."
    : !usual.length
      ? "Start with a short session. Log workouts to tailor the next suggestion."
      : (p.days[6].workouts.length ? "For your next training day. " : "") +
        (usual.length === 1
          ? "Your last workout lasted " + duration(p.recent[0].seconds) + "."
          : "Your typical workout lasted " +
            duration(Math.round(median * 60)) +
            " across " +
            usual.length +
            " sessions in 28 days.") +
        (learned ? " Your effort ratings also guide the choice." : "");
  return {
    choices,
    reason,
    recovery: !!recovery,
    learned: learned && !recovery,
  };
}

// The model can choose among pre-screened sessions only. Never render generated instructions.
export async function pickOnDevice(
  target: Target,
  p: ReturnType<typeof progress>,
  signal: AbortSignal,
) {
  const advice = coach(target, p);
  if (!p.recent.length || advice.recovery) return;
  const session = await createDeviceSession(
    "Select one realistic next workout for this goal. Prefer familiar, manageable activities, consider recent effort and favour variety when appropriate. Return only the zero-based choice index as JSON.",
    signal,
  );
  if (!session) return;
  try {
    signal.throwIfAborted();
    const input = JSON.stringify({
      goal: target.goal,
      sessionsPerWeek: target.sessions,
      completedThisWeek: p.week.length,
      history: p.recent.slice(0, 12).map((w) => ({
        activity: w.activity,
        minutes: Math.round(w.seconds / 60),
        effort: w.effort,
        metres: w.metres,
      })),
      choices: advice.choices.map(({ title, minutes }, index) => ({
        index,
        title,
        minutes,
      })),
    });
    const result = await session.prompt(input, {
      signal,
      responseConstraint: {
        type: "object",
        properties: {
          choice: { type: "integer", enum: advice.choices.map((_, i) => i) },
        },
        required: ["choice"],
        additionalProperties: false,
      },
    });
    signal.throwIfAborted();
    const index = JSON.parse(result)?.choice;
    if (Number.isInteger(index) && index >= 0 && index < advice.choices.length)
      return index as number;
  } finally {
    session.destroy();
  }
}
