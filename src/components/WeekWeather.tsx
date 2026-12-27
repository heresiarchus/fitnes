import { Link } from "react-router-dom";
import { useToday } from "../clock";
import { useI18n } from "../i18n";
import { addDays, iso, parseIso } from "../lib/date";
import type { DaysMap } from "../lib/types";

const RAYS = Array.from({ length: 8 }, (_, i) => { const a = (i * Math.PI) / 4, p = (r: number) => `${(20 + r * Math.cos(a)).toFixed(1)} ${(20 + r * Math.sin(a)).toFixed(1)}`; return `M${p(13)}L${p(16.5)}`; }).join("");
const CLOUD = "M9 23h20a6.500 6.500 0 0 0 0-13 9.500 9.500 0 0 0-18-1 7 7 0 0 0-2 14z";

/** The day's rating as weather: 1 a storm, 2 rain, 3 clouds, 4 sun behind a cloud, 5 clear sun. */
function Weather({ v }: { v: number | null }) {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true">
      {v == null && <circle className="wx-none" cx="20" cy="20" r="12" />}
      {v === 5 && <><circle className="wx-sun" cx="20" cy="20" r="9" /><path className="wx-ray" d={RAYS} /></>}
      {v === 4 && <circle className="wx-sun" cx="26" cy="14" r="8" />}
      {v === 4 && <path className="wx-cloud" d="M8 32h20a6 6 0 0 0 0-12 9 9 0 0 0-17-1 6.500 6.500 0 0 0-3 13z" />}
      {v === 3 && <path className="wx-cloud" transform="translate(0 5)" d={CLOUD} />}
      {v === 2 && <><path className="wx-cloud" d={CLOUD} /><path className="wx-rain" d="M13 28l-2 6M21 28l-2 6M29 28l-2 6" /></>}
      {v === 1 && <><path className="wx-cloud dark" d={CLOUD} /><path className="wx-bolt" d="M22 20l-7 9h5l-3 8 9-11h-5.500l3-6z" /></>}
    </svg>
  );
}

/** How the last seven days felt; a tap opens that day, and a question mark is a day without a rating. */
export function WeekWeather({ days }: { days: DaysMap }) {
  const { t, lang } = useI18n();
  const today = useToday();
  const loc = lang === "uk" ? "uk-UA" : "en-GB";
  const dates = Array.from({ length: 7 }, (_, i) => iso(addDays(parseIso(today), i - 6)));
  return (
    <div className="wx" data-c="feel">
      <div className="wx-h"><span>{t("form.feeling")}</span><Link className="link" to="/more/health?m=feel" state={{ back: "/" }}>{t("wx.more")}</Link></div>
      <div className="wx-row">
        {dates.map((d) => {
          const v = days[d]?.feel ?? null, day = parseIso(d);
          return (
            <Link key={d} className={d === today ? "on" : undefined} to={d === today ? "/log" : `/log?date=${d}`}
              aria-label={`${day.toLocaleDateString(loc, { weekday: "long", day: "numeric", month: "long" })}: ${v == null ? t("wx.none") : t("wx.of", { v })}`}>
              <small>{day.toLocaleDateString(loc, { weekday: "short" })}</small>
              <Weather v={v} />
              <b>{v ?? "?"}</b>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
