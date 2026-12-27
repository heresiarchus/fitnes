import { type MouseEvent, useState } from "react";
import { Link } from "react-router-dom";
import { useToday } from "../clock";
import { type MessageKey, useI18n } from "../i18n";
import { VALUE } from "../lib/analytics";
import { addDays, iso, parseIso } from "../lib/date";
import { fmt, fmtInt, hmin } from "../lib/format";
import type { DaysMap } from "../lib/types";
import { BP_CLASSES, type Half, halves, YEAR_METRICS, YEAR_STEPS, yearLevel, type YearMetric } from "../lib/year";
import { PeriodNav } from "./PeriodNav";
import { useWidth } from "./useWidth";

const HUE: Record<YearMetric, string> = { steps: "steps", sleep: "moon", feel: "feel", bp: "heart" };
/** Room for the months' names above the cells. */
const TOP = 18;

/**
 * A year in cells, one per day: two halves one under the other, a column for each week, so it
 * fits the phone without scrolling sideways. A tap (or the arrows, for a finger bigger than a
 * cell) picks a day; the line below says what it was and opens it.
 */
export function YearGrid({ days }: { days: DaysMap }) {
  const { t, lang } = useI18n();
  const today = useToday();
  const loc = lang === "uk" ? "uk-UA" : "en-GB";
  const thisYear = Number(today.slice(0, 4));
  const [year, setYear] = useState(thisYear);
  const [m, setM] = useState<YearMetric>("steps");
  const [picked, setPicked] = useState(today);
  const go = (y: number) => { setYear(y); setPicked(y === thisYear ? today : `${y}-12-31`); };
  const pick = (d: string) => { if (d > today) return; setPicked(d); if (Number(d.slice(0, 4)) !== year) setYear(Number(d.slice(0, 4))); };
  const shift = (n: number) => pick(iso(addDays(parseIso(picked), n)));
  const day = days[picked];
  const value = (() => {
    if (m === "bp") { const s = VALUE.bpSys(day), d = VALUE.bpDia(day); return s == null || d == null ? null : `${s}/${d}`; }
    const v = VALUE[m](day);
    return v == null ? null : m === "steps" ? fmtInt(v, lang) : m === "sleep" ? hmin(v * 60) : t("wx.of", { v });
  })();
  const n = Object.keys(days).filter((d) => d.startsWith(year + "-") && yearLevel(m, days[d]) != null).length;
  const steps = m === "bp" ? [] : YEAR_STEPS[m];
  const num = (v: number) => (m === "steps" ? fmt(v / 1000, lang, v % 1000 ? 1 : 0) : String(v));
  const legend = m === "bp" ? BP_CLASSES.map((c) => t(`year.bp.${c}` as MessageKey))
    : m === "feel" ? ["1", ...steps.map(String)]
    : [`< ${num(steps[0])}`, ...steps.map((v, i) => (i === steps.length - 1 ? `${num(v)}+` : `${num(v)}–${num(steps[i + 1])}`))];

  return (
    <section className={"block year y-" + m} data-c={HUE[m]}>
      <PeriodNav label={String(year)} offset={year - thisYear} onChange={(o) => go(thisYear + o)} prevLabel={t("common.prev")} nextLabel={t("common.next")} nowLabel={t("common.current")} />
      <div className="seg full" role="radiogroup" aria-label={t("an.metric")}>
        {YEAR_METRICS.map((k) => <button key={k} type="button" role="radio" aria-checked={m === k} className={m === k ? "on" : ""} onClick={() => setM(k)}>{t(`year.m.${k}` as MessageKey)}</button>)}
      </div>
      {halves(year).map((h, i) => <Cells key={i} h={h} days={days} m={m} today={today} picked={picked} onPick={pick} loc={loc} name={`${t(`year.m.${m}` as MessageKey)}, ${year} (${i + 1}/2)`} />)}
      <p className="year-lg">
        {legend.map((x, i) => <span key={x}><i className={`l${m === "bp" ? "-" + BP_CLASSES[i] : Math.round((i / (legend.length - 1)) * 4)}`} />{x}</span>)}
        {m !== "bp" && m !== "feel" && <span>{t(m === "steps" ? "year.kSteps" : "an.u.h")}</span>}
      </p>
      <div className="year-day">
        <button type="button" aria-label={t("form.prevDay")} onClick={() => shift(-1)}>‹</button>
        <div aria-live="polite"><small>{parseIso(picked).toLocaleDateString(loc, { weekday: "long", day: "numeric", month: "long" })}</small><b className={value ? undefined : "none"}>{value ?? t("an.noDay")}</b></div>
        <button type="button" aria-label={t("form.nextDay")} disabled={picked >= today} onClick={() => shift(1)}>›</button>
      </div>
      <Link className="btn block" to={`/log?date=${picked}`}>{t(day ? "cal.openDay" : "cal.addEntry")}</Link>
      <p className="status" style={{ margin: 0 }}>{t("year.n", { n })}</p>
    </section>
  );
}

function Cells({ h, days, m, today, picked, onPick, loc, name }: { h: Half; days: DaysMap; m: YearMetric; today: string; picked: string; onPick: (d: string) => void; loc: string; name: string }) {
  const [box, w] = useWidth<HTMLDivElement>();
  const s = Math.min(22, w / h.cols), cell = Math.max(1, s - 2);
  const top = m === "bp" ? 0 : YEAR_STEPS[m].length;
  const hit = (e: MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), col = Math.floor((e.clientX - r.left) / s), row = Math.floor((e.clientY - r.top - TOP) / s);
    const d = h.days.find((x) => x.col === col && x.row === row);
    if (d) onPick(d.date);
  };
  return (
    <div className="year-half" ref={box}>
      {w > 0 && (
        <svg width={s * h.cols} height={TOP + s * 7} role="img" aria-label={name} onClick={hit}>
          {h.months.map((x) => <text key={x.month} x={x.col * s} y="12">{new Date(2024, x.month, 1).toLocaleDateString(loc, { month: "short" }).replace(".", "")}</text>)}
          {h.days.filter((d) => d.date <= today).map((d) => {
            const lv = yearLevel(m, days[d.date]);
            const c = lv == null ? "no" : m === "bp" ? "l-" + BP_CLASSES[lv] : "l" + Math.round((lv / top) * 4);
            return <rect key={d.date} className={c + (d.date === picked ? " on" : "")} x={d.col * s + 1} y={TOP + d.row * s + 1} width={cell} height={cell} rx={Math.min(4, cell / 3)} />;
          })}
        </svg>
      )}
    </div>
  );
}
