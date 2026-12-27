import { present, series, trendLine } from "./analytics";
import type { DaysMap, Settings } from "./types";

/** Losing this share of the starting weight already matters for health; each is a mark on the way. */
export const MARKS = [3, 5, 10];

const allWeights = (days: DaysMap) => series(days, "weight", Object.keys(days).filter((d) => !days[d].deleted).sort());

/** Where the way began: the weight the person set, or the first one recorded. */
export function startWeight(s: Pick<Settings, "weightStart">, days: DaysMap): number | null {
  return s.weightStart ?? present(allWeights(days))[0] ?? null;
}

/** Where it is now: the smoothed weight, so a salty dinner doesn't move the person back. */
export const currentWeight = (days: DaysMap): number | null => present(trendLine(allWeights(days))).at(-1) ?? null;

export interface WeightPath {
  start: number; goal: number; now: number;
  /** 0 at the start, 1 at the goal. */
  share: number;
  /** Kilograms already covered towards the goal; negative when the weight went the other way. */
  covered: number;
  left: number;
  marks: { pct: number; kg: number; share: number; done: boolean }[];
  /** The largest mark reached, 0 for none. */
  reached: number;
}

export function weightPath(start: number | null, goal: number | null | undefined, now: number | null): WeightPath | null {
  if (start == null || goal == null || now == null || Math.abs(start - goal) < 0.1) return null;
  const down = goal < start;
  const at = (kg: number) => (start - kg) / (start - goal);
  // Marks belong to losing weight, and only those before the goal are on the way.
  const marks = !down ? [] : MARKS.map((pct) => { const kg = start * (1 - pct / 100); return { pct, kg, share: at(kg), done: now <= kg }; }).filter((m) => m.share < 0.98);
  return {
    start, goal, now, share: Math.max(0, Math.min(1, at(now))),
    covered: down ? start - now : now - start, left: Math.max(0, down ? now - goal : goal - now),
    marks, reached: Math.max(0, ...marks.filter((m) => m.done).map((m) => m.pct)),
  };
}
