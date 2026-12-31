import { sickBpReadings, tempReadings } from "./illness";
import type { DayEntry, HabitStatus, WorkoutItem } from "./types";

/** Something that happened at a known time of the day. Minutes from midnight; `to` below `from` means it began the evening before. */
export type DialEvent = { from: number; to?: number } & (
  | { kind: "sleep"; min: number }
  | { kind: "workout"; type: string; min: number }
  | { kind: "weight"; kg: number }
  | { kind: "habit"; id: string; status: HabitStatus }
  | { kind: "temp"; value: number }
  | { kind: "bp"; sys: number | null; dia: number | null }
);

/** "07:24" (or an ISO time) → minutes from midnight. */
export function minutesOf(hhmm: string | undefined): number | null {
  const m = /(\d{1,2}):(\d{2})/.exec(hhmm ?? "");
  const v = m ? +m[1] * 60 + +m[2] : NaN;
  return v >= 0 && v < 1440 ? v : null;
}

/** Everything of the day that has a time, in the order it happened: the night first. `isDone` leaves out marks that say nothing about when something was done. */
export function dialEvents(d: DayEntry | undefined, workouts: WorkoutItem[], isDone: (habitId: string) => boolean = () => true): DialEvent[] {
  const out: DialEvent[] = [];
  const bed = minutesOf(d?.sleepStart), up = minutesOf(d?.sleepEnd);
  if (d?.sleepMin && bed != null && up != null) out.push({ kind: "sleep", from: bed, to: up, min: d.sleepMin });
  const rest: DialEvent[] = [];
  for (const w of workouts) {
    const from = minutesOf(w.start), to = minutesOf(w.end);
    if (from != null) rest.push({ kind: "workout", from, to: to ?? from, type: w.type, min: w.durationMin });
  }
  const at = minutesOf(d?.weightTime);
  if (d?.weight != null && at != null) rest.push({ kind: "weight", from: at, kg: d.weight });
  for (const m of d?.habitLog ?? []) {
    const t = minutesOf(m.at);
    if (t != null && (m.status === "done" || m.status === "min") && isDone(m.habitId)) rest.push({ kind: "habit", from: t, id: m.habitId, status: m.status });
  }
  if (d) {
    for (const r of tempReadings(d)) { const t = minutesOf(r.time); if (t != null) rest.push({ kind: "temp", from: t, value: r.value }); }
    for (const r of [...sickBpReadings(d), ...(d.bpEpisodes ?? [])]) { const t = minutesOf(r.time); if (t != null) rest.push({ kind: "bp", from: t, sys: r.sys, dia: r.dia }); }
  }
  return [...out, ...rest.sort((a, b) => a.from - b.from)];
}
