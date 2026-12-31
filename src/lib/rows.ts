import { monthDates, weekDates } from "./date";
import { shown } from "./layout";
import { PAIN_AREAS } from "./types";
import type { DaysMap, Settings } from "./types";
import { PHASES, periodStats, walkTarget } from "./stats";

export type RowId = "weight" | "steps" | "sleep" | "walk" | "strength" | "pulse" | "pain" | "logged";
export interface PeriodRow {
  id: RowId;
  /** The same number for this period and the seven before it, oldest first. */
  past: (number | null)[];
  value: number | null;
  /** Against the period before; null when there is nothing to compare or the period is still running. */
  delta: number | null;
  tone: "good" | "bad" | "same" | null;
  /** How many days the number rests on. */
  n: number;
  /** For minutes and sessions: what the plan asks of a week. */
  target?: [number, number];
}

export const periodDates = (kind: "week" | "month", offset: number) => (kind === "week" ? weekDates : monthDates)(offset);

/** Periods drawn in a row's line, this one included. */
export const PAST = 8;

/**
 * The period's numbers, one row each, with their line over the last eight weeks or months.
 * Averages are compared with the period before at any time; totals only once the period is over,
 * or an unfinished week would always look like a fall.
 */
export function periodRows(days: DaysMap, s: Settings, kind: "week" | "month", offset: number): PeriodRow[] {
  const periods = Array.from({ length: PAST }, (_, i) => periodDates(kind, offset - (PAST - 1 - i)));
  const stats = periods.map((d) => periodStats(days, d));
  const avg = (pick: (x: DaysMap[string]) => number | null | undefined) => periods.map((dates) => {
    const v = dates.map((d) => days[d] && pick(days[d])).filter((x): x is number => x != null);
    return { v: v.length ? v.reduce((a, b) => a + b, 0) / v.length : null, n: v.length };
  });
  const sleep = avg((d) => d.sleepMin), pulse = avg((d) => d.restingHr);
  const now = stats[PAST - 1], over = offset < 0;

  const row = (id: RowId, past: (number | null)[], n: number, o: { up?: boolean; flat?: number; total?: boolean; target?: [number, number] } = {}): PeriodRow => {
    const value = past[PAST - 1], prev = past[PAST - 2];
    const delta = value == null || prev == null || (o.total && !over) ? null : value - prev;
    const tone = delta == null || o.up == null ? null : Math.abs(delta) < (o.flat ?? 0) ? "same" : (delta > 0) === o.up ? "good" : "bad";
    return { id, past, value, delta, tone, n, target: o.target };
  };
  // A total of zero in a period without any record means "nothing written", not "did nothing".
  const total = (f: (x: (typeof stats)[number]) => number) => stats.map((x) => (x.logged ? f(x) : null));
  const pain = stats.map((x) => { const v = PAIN_AREAS.map((k) => x.painMax[k]).filter((p): p is number => p != null); return v.length ? Math.max(...v) : null; });

  const rows = [
    row("weight", stats.map((x) => x.avgWeight), now.weights.length, { up: false, flat: 0.05 }),
    row("steps", stats.map((x) => x.avgSteps), now.steps.length, { up: true, flat: 50 }),
    row("sleep", sleep.map((x) => x.v), sleep[PAST - 1].n, { up: true, flat: 5 }),
    row("walk", total((x) => x.walk + x.cardio), 0, { up: true, flat: 5, total: true, target: kind === "week" ? walkTarget(s.phase, periods[PAST - 1][0], s.startDate) : undefined }),
    row("strength", total((x) => x.strengthDays), 0, { up: true, flat: 1, total: true, target: kind === "week" ? [PHASES[s.phase].strength, PHASES[s.phase].strength] : undefined }),
    row("pulse", pulse.map((x) => x.v), pulse[PAST - 1].n, { up: false, flat: 1 }),
    row("pain", pain, 0),
    ...(kind === "month" ? [row("logged", stats.map((x) => x.logged || null), now.days)] : []),
  ];
  // What was never measured in eight periods has no row; the plan's own two always stay in a week, unless they were put away.
  const kept = { walk: shown(s, "workouts"), strength: shown(s, "strength") } as Partial<Record<RowId, boolean>>;
  return rows.filter((r) => r.past.some((v) => v != null && (v !== 0 || r.id === "pain")) || (r.target && now.logged > 0 && kept[r.id]));
}
