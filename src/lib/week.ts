import { addDays, iso, parseIso } from "./date";
import { activeMinutes, goalValue } from "./goals";
import type { DayEntry, DaysMap, GoalMetric, Settings } from "./types";

export type TileId = "steps" | "sleepH" | "weight" | "activeMin" | "activeKcal" | "distanceKm" | "feel";
export interface Tile {
  id: TileId;
  /** Today and the six days before it, oldest first. */
  week: (number | null)[];
  today: number | null;
  /** The mean of the six days before today. */
  before: number | null;
  /** The latest value of the week and its date, for what isn't measured every day. */
  last: { date: string; v: number } | null;
  goal: number | null;
  pct: number | null;
  done: boolean;
}

const VALUE: Record<TileId, (d: DayEntry | undefined) => number | null> = {
  steps: (d) => d?.steps ?? null,
  sleepH: (d) => (d?.sleepMin != null ? d.sleepMin / 60 : null),
  weight: (d) => d?.weight ?? null,
  activeMin: (d) => activeMinutes(d),
  activeKcal: (d) => d?.activeKcal ?? null,
  distanceKm: (d) => d?.distanceKm ?? null,
  feel: (d) => d?.feel ?? null,
};
const ORDER: TileId[] = ["steps", "sleepH", "weight", "activeMin", "activeKcal", "distanceKm", "feel"];
/** Shown even before there is anything to draw: these two are typed in by hand. */
const ALWAYS: TileId[] = ["steps", "weight", "feel"];

/**
 * The home tiles. A measure with a goal is always there; one without a goal needs some data in
 * the week, and calories and distance appear only as goals (they mirror the steps).
 */
export function weekTiles(days: DaysMap, s: Settings, today: string): Tile[] {
  const dates = Array.from({ length: 7 }, (_, i) => iso(addDays(parseIso(today), i - 6)));
  const out: Tile[] = [];
  for (const id of ORDER) {
    if (id === "weight" && s.hideWeight) continue;
    const g = s.goals.find((x) => x.metric === (id as GoalMetric) && x.on && x.target > 0);
    const week = dates.map((d) => VALUE[id](days[d]));
    const any = week.some((v) => v != null);
    if (!g && !ALWAYS.includes(id) && (!any || id === "activeKcal" || id === "distanceKm")) continue;
    const today_ = week[6], prev = week.slice(0, 6).filter((v): v is number => v != null);
    const at = week.reduce<number>((a, v, i) => (v != null ? i : a), -1);
    // The same rounding as everywhere goals are counted, so "done" never disagrees with the reports.
    const forGoal = g ? goalValue(g.metric, days[today]) : null;
    out.push({
      id, week, today: today_,
      before: prev.length ? prev.reduce((a, b) => a + b, 0) / prev.length : null,
      last: at < 0 ? null : { date: dates[at], v: week[at]! },
      goal: g?.target ?? null,
      pct: g ? (forGoal == null ? 0 : Math.min(100, Math.round((forGoal / g.target) * 100))) : null,
      done: !!g && forGoal != null && forGoal >= g.target,
    });
  }
  return out;
}

/** The goal the landscape is about: steps, or the first goal that is on when steps have none. */
export function mainGoal(s: Settings): { metric: GoalMetric; target: number } | null {
  const on = s.goals.filter((g) => g.on && g.target > 0);
  return on.find((g) => g.metric === "steps") ?? on[0] ?? null;
}
