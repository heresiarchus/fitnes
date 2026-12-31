import { addDays, iso, parseIso } from "./date";
import { dayAsks, habitField } from "./layout";
import type { MessageKey, TFn } from "../i18n";
import type { BuiltInField, DayEntry, DaysMap, Habit, Settings } from "./types";

/** One thing the day still lacks: a field of the page, or one of the person's habits. */
export type DueItem = { kind: "field"; id: BuiltInField } | { kind: "habit"; habit: Habit };
/** What it is called in a list: "вага", "щоденник", or the habit's own name. */
export const dueName = (m: DueItem, t: TFn) => (m.kind === "habit" ? m.habit.title : t(`day.left.${m.id}` as MessageKey));

export const hm = (s: string | undefined) => { const m = /^(\d{1,2}):(\d{2})$/.exec(s ?? ""); return m ? +m[1] * 60 + +m[2] : null; };

/** The screen stays up for yesterday's evening until early morning, then gives up. */
const LAST_CALL = 6 * 60;
const DAY = 24 * 60;

/** A check set to start after midnight (say 00:30) still belongs to the evening before. */
const startsAfterMidnight = (start: number) => start < LAST_CALL;

/**
 * First and last minute of one day's evening check, counted from that day's midnight, or null when it
 * is off. A day marked as a duty has its own time, then come the weekday's own and the usual one;
 * whichever it is, the check lasts equally long (both ends may be after midnight).
 */
export function eveningOf(s: Settings, date: string, day: DayEntry | undefined): { from: number; to: number } | null {
  const ev = s.reminders.evening, usual = hm(ev.time), end = hm(ev.until ?? ev.time);
  if (!ev.on || usual == null || end == null) return null;
  const start = (day?.dayType === "duty" && ev.duty?.on ? hm(ev.duty.time) : null) ?? hm(ev.days?.[parseIso(date).getDay()]) ?? usual;
  const from = startsAfterMidnight(start) ? start + DAY : start;
  return { from, to: from + ((end - usual + DAY) % DAY) };
}

/**
 * Which day the evening check is about right now, or null outside its time.
 * The check starts at the evening time and runs past midnight (for 23:20–01:00,
 * at 00:30 it is still about yesterday).
 */
export function eveningDay(s: Settings, days: DaysMap, now: Date): string | null {
  const t = now.getHours() * 60 + now.getMinutes(), today = iso(now), before = iso(addDays(now, -1));
  const cur = eveningOf(s, today, days[today]), last = eveningOf(s, before, days[before]);
  if (cur && t >= cur.from) return today;
  return last && t < LAST_CALL && t + DAY >= last.from ? before : null;
}

/**
 * Everything the evening check asks for that the day still lacks. `diary` holds the dates
 * that have a diary entry; without it the diary isn't checked.
 */
export function eveningMissing(s: Settings, day: DayEntry | undefined, date: string, diary?: ReadonlySet<string>): DueItem[] {
  return dayAsks(s, date, day, !diary || diary.has(date)).missing.map((id): DueItem =>
    (id.startsWith("habit:") ? { kind: "habit", habit: s.habits.find((h) => habitField(h) === id)! } : { kind: "field", id: id as BuiltInField }));
}

/** What the reminder screen asks for right now, and for which day. */
export function dueItems(s: Settings, days: DaysMap, now: Date, diary?: ReadonlySet<string>): { date: string; items: DueItem[] } | null {
  const date = eveningDay(s, days, now);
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
