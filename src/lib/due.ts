import { addDays, iso } from "./date";
import { activeHabits, markOf } from "./habits";
import type { DayEntry, DaysMap, Habit, Settings } from "./types";

export type DueItem =
  | { kind: "weight" }
  | { kind: "feel" }
  | { kind: "context" }
  | { kind: "diary" }
  | { kind: "bp" }
  | { kind: "habit"; habit: Habit };

/** Energy in the morning and evening, the kind of day and whether she was around: still unanswered. */
export const contextMissing = (d: DayEntry | undefined) =>
  d?.energyAm == null || d?.energyPm == null || !d?.dayType || d?.partnerHere == null;

export const hm = (s: string | undefined) => { const m = /^(\d{1,2}):(\d{2})$/.exec(s ?? ""); return m ? +m[1] * 60 + +m[2] : null; };

/** The screen stays up for yesterday's evening until early morning, then gives up. */
const LAST_CALL = 6 * 60;

/** A check set to start after midnight (say 00:30) still belongs to the evening before. */
export const startsAfterMidnight = (start: number) => start < LAST_CALL;

/**
 * Which day the evening check is about right now, or null outside its time.
 * The check starts at the evening time and runs past midnight (for 23:20–01:00,
 * at 00:30 it is still about yesterday).
 */
export function eveningDay(s: Settings, now: Date): string | null {
  const ev = s.reminders.evening;
  const start = hm(ev.time);
  if (!ev.on || start == null) return null;
  const t = now.getHours() * 60 + now.getMinutes();
  if (startsAfterMidnight(start)) return t >= start && t < LAST_CALL ? iso(addDays(now, -1)) : null;
  if (t >= start) return iso(now);
  return t < LAST_CALL ? iso(addDays(now, -1)) : null;
}

/**
 * Everything the evening check asks for that the day still lacks. `diary` holds the dates
 * that have a diary entry; without it the diary isn't checked.
 */
export function eveningMissing(s: Settings, day: DayEntry | undefined, date: string, diary?: ReadonlySet<string>): DueItem[] {
  const out: DueItem[] = [];
  if (day?.weight == null && !day?.noWeight) out.push({ kind: "weight" });
  if (day?.feel == null && !day?.ok && !day?.flags?.length) out.push({ kind: "feel" });
  if (contextMissing(day)) out.push({ kind: "context" });
  if (diary && !diary.has(date)) out.push({ kind: "diary" });
  if (s.reminders.bp.on && !(day?.bp?.e1 || day?.bp?.e2)) out.push({ kind: "bp" });
  for (const h of activeHabits(s.habits, date)) if (!markOf(day, h.id)) out.push({ kind: "habit", habit: h });
  return out;
}

/** What the reminder screen asks for right now, and for which day. */
export function dueItems(s: Settings, days: DaysMap, now: Date, diary?: ReadonlySet<string>): { date: string; items: DueItem[] } | null {
  const date = eveningDay(s, now);
  if (!date) return null;
  const items = eveningMissing(s, days[date], date, diary);
  return items.length ? { date, items } : null;
}

/** Until this hour yesterday may still be asked about by a window that opens by itself. */
export const YESTERDAY_UNTIL = 12;

/**
 * What yesterday still lacks, or null when it is complete. A person who has only just started
 * (no days before today) has no yesterday to finish.
 */
export function yesterdayGaps(s: Settings, days: DaysMap, now: Date, diary?: ReadonlySet<string>): { date: string; items: DueItem[] } | null {
  const date = iso(addDays(now, -1));
  if (!diary || !Object.keys(days).some((d) => d <= date)) return null;
  const items = eveningMissing(s, days[date], date, diary);
  return items.length ? { date, items } : null;
}
