import { useState } from "react";
import { useI18n } from "../i18n";
import { addDays, dayTitle, daysBetween, iso, parseIso, rangeDates } from "../lib/date";
import { isClosed, SHOWN, startFor } from "../lib/dayTurn";
import type { DaysMap, Settings } from "../lib/types";

/** The days in a row, one tap each: the closed ones have a stamp, the open one is filled. The arrows go a day back and forth. */
export function DayStrip({ days, settings, date, today, diary, onDate }: { days: DaysMap; settings: Settings; date: string; today: string; diary: ReadonlySet<string> | undefined; onDate: (d: string) => void }) {
  const { t, lang } = useI18n();
  const [from, setFrom] = useState(() => startFor(date, today));
  // The row stays under the finger while the day is in it, and moves by one when it isn't.
  const at = daysBetween(from, date);
  if (at < 0 || at >= SHOWN) setFrom(at === -1 ? iso(addDays(parseIso(from), -1)) : at === SHOWN ? iso(addDays(parseIso(from), 1)) : startFor(date, today));
  const step = (by: number) => onDate(iso(addDays(parseIso(date), by)));
  return (
    <div className="dstrip" role="group" aria-label={t("day.strip")}>
      <button type="button" className="ds-go" aria-label={t("form.prevDay")} onClick={() => step(-1)}>‹</button>
      {rangeDates(from, SHOWN).map((d) => {
        const day = parseIso(d), closed = isClosed(settings, days, d, diary);
        return (
          <button key={d} type="button" className={"ds-day" + (d === date ? " on" : "") + (d === today ? " now" : "") + (closed ? " closed" : "") + (d > today ? " ahead" : "")}
            aria-current={d === date ? "date" : undefined} aria-label={`${dayTitle(day, lang)}${d === today ? `, ${t("form.todayLabel").toLowerCase()}` : ""}${closed ? `, ${t("day.closed")}` : ""}`} onClick={() => onDate(d)}>
            <small>{day.toLocaleDateString(lang === "uk" ? "uk-UA" : "en-GB", { weekday: "short" })}</small><b>{day.getDate()}</b>
          </button>
        );
      })}
      <button type="button" className="ds-go" aria-label={t("form.nextDay")} onClick={() => step(1)}>›</button>
    </div>
  );
}
