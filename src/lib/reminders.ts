import { addDays, iso } from "./date";
import { eveningMissing, eveningOf, hm } from "./due";
import { activeHabits, habitAnswered } from "./habits";
import { shown, habitField } from "./layout";
import { forDay } from "./modes";
import type { DayEntry, DaysMap, Habit, ReminderStyle, Settings } from "./types";

export interface PlannedReminder {
  id: number;
  kind: "evening" | "review";
  at: Date;
  /** The day the evening check is about (repeats after midnight still belong to it). */
  date: string;
  /** Evening: which repeat of that evening this is (0 = the first). */
  rep?: number;
}

/** Kept for the home widget and older callers: weight answer and day rating. */
export function missingToday(d: DayEntry | undefined): ("weight" | "feel")[] {
  const out: ("weight" | "feel")[] = [];
  if (d?.weight == null && !d?.noWeight) out.push("weight");
  if (d?.feel == null && !d?.ok && !d?.flags?.length) out.push("feel");
  return out;
}

const atMinutes = (day: Date, minutes: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, minutes, 0);

/** Evening repeats use ids 5000+ so delivered ones can be cleared once that day is complete. */
export const EVENING_ID = 5000;
const REVIEW_ID = 300;
/** How many evenings ahead are planned: the reminders must keep coming when the app isn't opened. */
export const EVENINGS_AHEAD = 14;
/** Android allows an app 500 alarms at a time; the rest is left for the review and the widget. */
const MAX_EVENING_ALARMS = 400;

/**
 * Notifications for the next `daysAhead` evenings. The evening check repeats from
 * its time (see eveningOf) every `every` minutes to its end, which may be after midnight.
 * A start after midnight means the night after that day. Evenings that are already complete
 * get nothing. As many whole evenings are planned as Android's alarm limit allows.
 * The weekly review fires on Sundays.
 */
export function planReminders(s: Settings, days: DaysMap, now: Date, daysAhead: number, diary?: ReadonlySet<string>): PlannedReminder[] {
  const out: PlannedReminder[] = [];
  const ev = s.reminders.evening;
  const every = Math.max(1, ev.every ?? 30);
  if (ev.on) {
    for (let i = -1; i < daysAhead; i++) {
      const day = addDays(now, i);
      const date = iso(day);
      const time = eveningOf(s, date, days[date]);
      if (!time || !eveningMissing(s, days[date], date, diary).length) continue;
      const evening: PlannedReminder[] = [];
      for (let m = time.from, rep = 0; m <= time.to; m += every, rep++) {
        const at = atMinutes(day, m);
        if (at.getTime() > now.getTime()) evening.push({ id: EVENING_ID + out.length + evening.length, kind: "evening", at, date, rep });
      }
      if (out.length && out.length + evening.length > MAX_EVENING_ALARMS) break;
      out.push(...evening.slice(0, MAX_EVENING_ALARMS));
    }
  }
  const rv = s.reminders.review;
  const rt = hm(rv.time);
  if (rv.on && rt != null) {
    for (let i = 0; i < Math.max(daysAhead, 7); i++) {
      const day = addDays(now, i);
      const at = atMinutes(day, rt);
      if (day.getDay() === 0 && at.getTime() > now.getTime()) out.push({ id: REVIEW_ID + i, kind: "review", at, date: iso(day) });
    }
  }
  return out.sort((a, b) => a.at.getTime() - b.at.getTime());
}

/** Reminders of single habits and fields: one id for a day and a place in the list, so a shown one can be told by its id. */
export const PING_ID = 10000;
const PING_DAYS = 100, PER_DAY = 100;
/** Together with the evenings this stays under the number of alarms Android allows. */
const MAX_PINGS = 80;
const dayNumber = (date: string) => Math.round(Date.parse(date + "T00:00:00Z") / 864e5) % PING_DAYS;
export const pingId = (date: string, place: number) => PING_ID + dayNumber(date) * PER_DAY + (place % PER_DAY);

export interface PlannedPing { id: number; at: Date; date: string; habit: Habit }
/** Each question's own reminder over the next days, on the days it is set for and not answered yet. */
export function planPings(s: Settings, days: DaysMap, now: Date, daysAhead: number): PlannedPing[] {
  const out: PlannedPing[] = [];
  for (let i = 0; i < daysAhead; i++) {
    const day = addDays(now, i), date = iso(day), on = forDay(s, date, days[date]);
    for (const h of activeHabits(on.habits, date)) {
      const at = hm(h.ping?.time);
      if (at == null || !shown(on, habitField(h)) || (h.ping!.days?.length && !h.ping!.days.includes(day.getDay())) || habitAnswered(days[date], h)) continue;
      const when = atMinutes(day, at);
      if (when.getTime() > now.getTime()) out.push({ id: pingId(date, on.habits.indexOf(h)), at: when, date, habit: h });
    }
  }
  return out.sort((a, b) => a.at.getTime() - b.at.getTime()).slice(0, MAX_PINGS);
}

/** A shown reminder of a question that has its answer by now, or of a day that is over. */
export function pingIsOver(id: number, s: Settings, days: DaysMap, today: string): boolean {
  const n = id - PING_ID, h = forDay(s, today, days[today]).habits[n % PER_DAY];
  return Math.floor(n / PER_DAY) !== dayNumber(today) || !h?.enabled || !h.ping || habitAnswered(days[today], h);
}

/** The way one evening repeat appears: "escalate" starts with two banners, then the full screen. */
export function styleOf(style: ReminderStyle | undefined, rep: number): Exclude<ReminderStyle, "escalate"> {
  const s = style ?? "fullscreen";
  if (s === "escalate") return rep < 2 ? "headsup" : "fullscreen";
  return s;
}
