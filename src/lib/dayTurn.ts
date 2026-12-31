import type { TFn } from "../i18n";
import { addDays, daysBetween, iso, parseIso } from "./date";
import { dayAnswers } from "./layout";
import type { DaysMap, Settings } from "./types";

/** "Вчора", "3 дні тому", "Завтра". */
export function nearDay(t: TFn, date: string, today: string): string {
  const n = daysBetween(today, date);
  return n === 0 ? t("form.todayLabel") : n === -1 ? t("form.yesterday") : n === 1 ? t("day.tomorrow") : n < 0 ? t("day.ago", { n: -n }) : t("day.in", { n });
}

/** Every answer the day asks for is there. While the diary is loading nothing is stamped: a stamp must not come and go. */
export function isClosed(s: Settings, days: DaysMap, date: string, diary: ReadonlySet<string> | undefined): boolean {
  if (!diary || !days[date]) return false;
  const { done, total } = dayAnswers(s, date, days[date], diary.has(date));
  return total > 0 && done >= total;
}

/** How many days are in sight at once. */
export const SHOWN = 7;
/** Today with five days behind it and tomorrow; a day further away has its neighbours on both sides. */
export const startFor = (date: string, today: string) => { const n = daysBetween(today, date), back = n >= -5 && n <= 1 ? n + 5 : 3; return iso(addDays(parseIso(date), -back)); };
