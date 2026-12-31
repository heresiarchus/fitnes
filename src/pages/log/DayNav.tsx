import { DatePick } from "../../components/DatePick";
import { useI18n } from "../../i18n";
import { addDays, daysBetween, iso, parseIso } from "../../lib/date";

/** The day being filled in, and the ways to another one. */
export function DayNav({ date, today, onDate }: { date: string; today: string; onDate: (d: string) => void }) {
  const { t, lang } = useI18n();
  const shift = (n: number) => onDate(iso(addDays(parseIso(date), n)));
  const dateLabel = (() => {
    const d = parseIso(date);
    // The year only where the day alone could be taken for another one; there the weekday gives it room.
    const far = date.slice(0, 4) !== today.slice(0, 4) && daysBetween(date, today) > 180;
    const text = d.toLocaleDateString(lang === "uk" ? "uk-UA" : "en-GB", far ? { day: "numeric", month: "short", year: "numeric" } : { weekday: "short", day: "numeric", month: lang === "uk" ? "long" : "short" });
    const rel = date === today ? t("form.todayLabel") : date === iso(addDays(parseIso(today), -1)) ? t("form.yesterday") : null;
    return { rel, text };
  })();
  return (
    <div className="pnav">
      <button type="button" aria-label={t("form.prevDay")} onClick={() => shift(-1)}>‹</button>
      <div className="pnav-mid">
        <DatePick date={date} max={today} onDate={onDate}><span>{dateLabel.rel && <small>{dateLabel.rel}</small>}{dateLabel.text}</span></DatePick>
        {date !== today && <button type="button" className="link" onClick={() => onDate(today)}>{t("form.today")}</button>}
      </div>
      <button type="button" aria-label={t("form.nextDay")} onClick={() => shift(1)} disabled={date >= today}>›</button>
    </div>
  );
}
