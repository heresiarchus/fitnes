import type { DaysMap } from "./types";

/** A petal as long as the ring allows; the same for every month, so months can be compared. */
export const FULL = 12000;
/** The day's rating, 1–5. */
export const BLOOM = ["#e5484d", "#f4893c", "#f5c542", "#6bbf59", "#1f9d8a"];

export interface Petal { date: string; angle: number; /** 0–1, null without steps. */ len: number | null; feel: number | null }

export function petals(days: DaysMap, dates: string[]): Petal[] {
  return dates.map((date, i) => {
    const d = days[date];
    return { date, angle: (i / dates.length) * 2 * Math.PI - Math.PI / 2, len: d?.steps == null ? null : Math.min(1, d.steps / FULL), feel: d?.feel ?? null };
  });
}

/** Ends of a petal in a 300 × 300 square. */
export function petalLine(p: Petal): { x1: number; y1: number; x2: number; y2: number } {
  const r = 48, to = r + (p.len == null ? 0 : 6 + p.len * 84), c = Math.cos(p.angle), s = Math.sin(p.angle);
  return { x1: 150 + r * c, y1: 150 + r * s, x2: 150 + to * c, y2: 150 + to * s };
}
