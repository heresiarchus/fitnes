import type { Bucket, Grouping } from "./analytics";
import { median } from "./analytics";
import { modeOf } from "./modes";
import type { DayEntry, DaysMap, Settings } from "./types";

/*
 * What a chart is captioned with: why the bars are what they are. The marks come from the days
 * themselves (illness, kind of day) and from the sets turned on by hand (holiday). They are
 * ranked here; the chart takes the first few that fit beside each other.
 */

export type Mark = "ill" | "duty" | "postduty" | "off";
export interface ChartNote { /** The buckets it can point at, the best first. */ at: number[]; mark: Mark | "mode"; /** Days in a row, or days within the bucket. */ n: number; /** The name of a set. */ title?: string }

/** The set a day was given by hand. One that comes with the kind of day says nothing new. */
const chosenSet = (s: Settings, date: string, d: DayEntry | undefined) => { const m = modeOf(s, date, d); return m.why && m.why !== "type" ? m.mode : undefined; };
const KINDS = ["duty", "postduty", "off"] as const;

/** Days in a row that share something; one unmarked day in between doesn't end an illness. */
function runs(dates: string[], has: (d: string) => boolean, gap = 0): [number, number][] {
  const out: [number, number][] = [];
  dates.forEach((d, i) => {
    if (!has(d)) return;
    const last = out.at(-1);
    if (last && i - last[1] <= gap + 1) last[1] = i; else out.push([i, i]);
  });
  return out;
}

/** Captions for a chart, the most telling first. */
export function chartNotes(days: DaysMap, s: Settings, dates: string[], buckets: Bucket[], g: Grouping): ChartNote[] {
  if (!buckets.length) return [];
  const at = (date: string) => { let i = buckets.length - 1; while (i > 0 && buckets[i].start > date) i--; return i; };
  const vs = buckets.map((b) => b.v).filter((v): v is number => v != null), mid = median(vs) ?? 0;
  const spread = median(vs.map((v) => Math.abs(v - mid))) || Math.abs(mid) * 0.1 || 1;
  /** How far the bar is from the usual one: that is what asks for an explanation. */
  const odd = (i: number) => (buckets[i].v == null ? 0 : Math.abs(buckets[i].v - mid) / spread);
  const found: (ChartNote & { w: number })[] = [];

  // Something that lasted: its caption stands over the middle, or over the day most unlike the others.
  const spell = (mark: "ill" | "mode", w: number, [a, b]: [number, number], title?: string) => {
    const from = at(dates[a]), to = at(dates[b]), all = Array.from({ length: to - from + 1 }, (_, k) => from + k), full = all.filter((i) => buckets[i].v != null);
    found.push({ at: (full.length ? full : [all[all.length >> 1]]).sort((x, y) => odd(y) - odd(x)), mark, n: b - a + 1, title, w: w + Math.min(9, b - a) });
  };
  runs(dates, (d) => !!days[d]?.ill, 1).forEach((r) => spell("ill", 200, r));
  for (const m of s.modes ?? []) {
    // The set for illness on the days marked as ill would say the same twice.
    runs(dates, (d) => !days[d]?.ill && chosenSet(s, d, days[d])?.id === m.id, 1).forEach((r) => spell("mode", 150, r, m.title));
  }

  for (const mark of KINDS) {
    const has = (d: string) => days[d]?.dayType === mark && !days[d]?.ill && !chosenSet(s, d, days[d]);
    if (g === "day") {
      // One caption for a kind of day: over the one that stands out most, the latest of equals; if there is no room, over another like it.
      const all = runs(dates, has).map(([a, b]) => ({ i: Array.from({ length: b - a + 1 }, (_, k) => a + k).reduce((x, y) => (odd(y) >= odd(x) ? y : x)), n: b - a + 1 })).sort((x, y) => odd(y.i) - odd(x.i) || y.i - x.i);
      const n = all[0]?.n, same = all.filter((x) => x.n === n && odd(x.i) >= odd(all[0].i) / 2);
      if (same.length) found.push({ at: same.map((x) => x.i), mark, n, w: 50 + Math.min(4, odd(all[0].i)) * 10 });
    } else {
      // Every week has some: worth a caption only where there were clearly more than usual.
      const count = buckets.map(() => 0);
      dates.forEach((d) => { if (has(d)) count[at(d)]++; });
      const top = Math.max(...count), i = count.lastIndexOf(top), usual = median(count) ?? 0;
      if (top >= 3 && top >= usual + 2) found.push({ at: [i], mark, n: top, w: 50 + (top - usual) * 5 });
    }
  }
  return found.sort((a, b) => b.w - a.w).map(({ w: _, ...x }) => x);
}
