import { median } from "./analytics";
import { addDays, daysBetween, iso, parseIso } from "./date";
import { minutesOf } from "./dial";
import type { DaysMap } from "./types";

/** A night on the ribbon. Times are minutes from noon of the day before, so any bedtime comes before its waking. */
export interface Night { date: string; /** Its place among the dates of the ribbon. */ i: number; bed: number; up: number; min: number; short: boolean }
export const SHORT = 7 * 60;
export const NIGHTS = 30;
const NOON = 720;

/** The nights of the last 30 dates up to the latest one that has both times; `from` is the first of those dates. */
export function nights(days: DaysMap, dates: string[]): { from: string; to: string; n: number; list: Night[] } | null {
  const has = (date: string) => { const d = days[date]; return !!d?.sleepMin && minutesOf(d.sleepStart) != null && minutesOf(d.sleepEnd) != null; };
  const real = dates.filter(has), to = real.at(-1);
  if (!to) return null;
  const early = iso(addDays(parseIso(to), 1 - NIGHTS)), from = real.find((d) => d >= early)!;
  const list = real.filter((d) => d >= from).map((date): Night => {
    const d = days[date], a = minutesOf(d.sleepStart)!, b = minutesOf(d.sleepEnd)!, bed = (a - NOON + 1440) % 1440;
    return { date, i: daysBetween(from, date), bed, up: bed + ((b - a + 1440) % 1440), min: d.sleepMin!, short: d.sleepMin! < SHORT };
  });
  return { from, to, n: daysBetween(from, to) + 1, list };
}

/** The usual bedtime: the middle one, once there are five nights to judge by. */
export const usualBed = (ns: Night[]): number | null => (ns.length >= 5 ? median(ns.map((n) => n.bed)) : null);

/** Minutes from noon → "0:20". */
export function clockOf(fromNoon: number): string {
  const m = Math.round(fromNoon + NOON) % 1440;
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
}

/** Even hours that frame the nights, top to bottom. */
export function hourLines(ns: Night[]): number[] {
  const lo = Math.floor(Math.min(...ns.map((n) => n.bed)) / 120) * 120, hi = Math.ceil(Math.max(...ns.map((n) => n.up)) / 120) * 120;
  return Array.from({ length: (hi - lo) / 120 + 1 }, (_, i) => lo + i * 120);
}
