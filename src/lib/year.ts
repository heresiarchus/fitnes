import { bpClass, STEP_ZONES, VALUE } from "./analytics";
import { addDays, iso, mondayOf } from "./date";
import type { DayEntry } from "./types";

export type YearMetric = "steps" | "sleep" | "feel" | "bp";
export const YEAR_METRICS: YearMetric[] = ["steps", "sleep", "feel", "bp"];
/** Where the next, darker step begins. */
export const YEAR_STEPS: Record<Exclude<YearMetric, "bp">, number[]> = { steps: STEP_ZONES, sleep: [5, 6, 7], feel: [2, 3, 4, 5] };
export const BP_CLASSES = ["ok", "elevated", "high"] as const;

/** Colour step of a day (0 = the palest), or null when the day has nothing to show. */
export function yearLevel(m: YearMetric, d: DayEntry | undefined): number | null {
  if (m === "bp") {
    const s = VALUE.bpSys(d), dia = VALUE.bpDia(d);
    return s == null || dia == null ? null : BP_CLASSES.indexOf(bpClass(s, dia));
  }
  const v = VALUE[m](d);
  return v == null ? null : YEAR_STEPS[m].filter((x) => v >= x).length;
}

/** Half a year as a grid: a column is a week, a row is a weekday from Monday. */
export interface Half { first: Date; cols: number; days: { date: string; col: number; row: number }[]; months: { col: number; month: number }[] }
export function halves(year: number): Half[] {
  return [0, 6].map((from) => {
    const start = new Date(year, from, 1), end = new Date(year, from + 6, 0), first = mondayOf(start);
    const days: Half["days"] = [], months: Half["months"] = [];
    for (let d = start; d <= end; d = addDays(d, 1)) {
      const n = Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(first.getFullYear(), first.getMonth(), first.getDate())) / 864e5);
      const col = Math.floor(n / 7);
      if (d.getDate() === 1) months.push({ col, month: d.getMonth() });
      days.push({ date: iso(d), col, row: n % 7 });
    }
    return { first, cols: days[days.length - 1].col + 1, days, months };
  });
}
