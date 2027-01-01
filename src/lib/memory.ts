import { carriedOver } from "./dayForm";
import { addDays, daysBetween, iso, parseIso } from "./date";
import type { DaysMap, DiaryItem } from "./types";

/*
 * The diary that comes back: on a hard day, one good thing written down long enough ago to have
 * been forgotten. Only on hard days, so it never turns into one more thing to read every day.
 */

/** An entry has to be this old to come back. */
const OLD = 14;
/** And this good. */
export const GOOD = 8;

/** Today is hard by what was said about it; until something is, by illness or by how yesterday went. */
export function hardDay(days: DaysMap, today: string): boolean {
  const d = days[today]?.deleted ? undefined : days[today];
  if (d?.ill ?? carriedOver(days, today).ill) return true;
  const said = d?.feel ?? d?.energyPm ?? d?.energyAm;
  if (said != null) return said <= 2;
  const y = days[iso(addDays(parseIso(today), -1))];
  return !y?.deleted && y?.feel != null && y.feel <= 2;
}

/** Whether an entry may come back at all. One without a rating is from days when there was none: then the day's own mark tells. */
export function mayReturn(e: DiaryItem, days: DaysMap, today: string): boolean {
  const d = days[e.date];
  return !e.deleted && !e.quiet && !!e.event.trim() && daysBetween(e.date, today) >= OLD && (e.rating != null ? e.rating >= GOOD : (d?.feel ?? 0) >= 4) && !d?.ill;
}

const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822519); return (h ^ (h >>> 13)) >>> 0; };
/** One entry for this day, the same whenever it is looked at, even as others are added. */
export function memoryFor(diary: DiaryItem[], days: DaysMap, today: string): DiaryItem | null {
  const pool = diary.filter((e) => mayReturn(e, days, today)).map((e) => ({ e, h: hash(today + e.id) }));
  return pool.length ? pool.reduce((a, b) => (b.h < a.h ? b : a)).e : null;
}

/** How long ago, in the biggest whole unit. */
export function ago(date: string, today: string): { unit: "days" | "weeks" | "months" | "years"; n: number } {
  const n = daysBetween(date, today), a = parseIso(date), b = parseIso(today);
  const months = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth() - (b.getDate() < a.getDate() ? 1 : 0);
  return months >= 12 ? { unit: "years", n: Math.floor(months / 12) } : months >= 1 ? { unit: "months", n: months } : n >= 7 ? { unit: "weeks", n: Math.floor(n / 7) } : { unit: "days", n };
}
