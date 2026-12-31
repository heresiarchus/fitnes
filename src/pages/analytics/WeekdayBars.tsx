import { useI18n } from "../../i18n";
import { byWeekday, present, type Vals } from "../../lib/analytics";

/** The mean of each weekday, Monday first, with the best and the worst told apart. */
export function WeekdayBars({ dates, v, say, up, zero }: { dates: string[]; v: Vals; say: (x: number) => string; /** More is better; null when neither is. */ up: boolean | null; zero: boolean }) {
  const { t, lang } = useI18n();
  const wd = byWeekday(dates, v), real = present(wd);
  if (!real.length) return null;
  const hi = Math.max(...real), lo = Math.min(...real), best = up == null ? null : up ? hi : lo, worst = up == null ? null : up ? lo : hi;
  const name = (i: number) => new Date(2024, 0, 1 + i).toLocaleDateString(lang === "uk" ? "uk-UA" : "en-GB", { weekday: "short" });
  return (
    <section className="block">
      <span className="sub-h">{t("an.weekday")}</span>
      <div className="wdbars">
        {wd.map((x, i) => {
          const h = x == null ? 0 : zero ? x / (hi || 1) : 0.25 + (0.75 * (x - lo)) / (hi - lo || 1);
          return (
            <div key={i} className={"wd" + (x != null && x === best ? " best" : x != null && x === worst ? " worst" : "")}>
              <small>{x == null ? "—" : say(x)}</small>
              <i style={{ height: `${Math.round(h * 100)}%` }} />
              <span>{name(i)}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
