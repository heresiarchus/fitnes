import { useEffect, useMemo, useState } from "react";
import { Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { Icon } from "../components/Card";
import { MetricChart } from "../components/MetricChart";
import { MonthGrid } from "../components/MonthGrid";
import { dayMarks, useChartNotes } from "../components/useChartNotes";
import { updateSettings } from "../db";
import { type MessageKey, useI18n } from "../i18n";
import { bpClass, bpWeek, type Bucket, change, group, type Grouping, mean, present, rolling, series, trendLine, VALUE } from "../lib/analytics";
import { ddmm, iso, parseIso } from "../lib/date";
import { fmt, fmtInt, fmtKg, monthName } from "../lib/format";
import type { Period } from "../lib/periods";
import type { DaysMap, Settings } from "../lib/types";
import { DayCard } from "./analytics/DayCard";
import { CFG, hasEvent, PAGE_IDS, type PageId, type PeriodState } from "./analytics/metrics";
import { metricTiles } from "./analytics/metricTiles";
import { Tile } from "./analytics/rows";
import { WeekdayBars } from "./analytics/WeekdayBars";

/** Old /m/:id links (home, goals, notifications) open the metric inside its area. */
export function MetricRedirect() {
  const { id = "steps" } = useParams();
  const state = useLocation().state;
  const pid = (PAGE_IDS.includes(id as PageId) ? id : "steps") as PageId;
  return <Navigate replace to={`/more/${CFG[pid].area}?m=${pid}`} state={state} />;
}

interface ViewProps {
  days: DaysMap; settings: Settings; pid: PageId; p: Period; st: PeriodState; onChange: (s: PeriodState) => void;
  view: "chart" | "cal"; setView: (v: "chart" | "cal") => void;
}

/** One metric over the chosen period: headline, chart (or month calendar), tiles, weekday pattern. */
export function MetricView({ days, settings, pid, p, st, onChange, view, setView }: ViewProps) {
  const c = CFG[pid];
  const { t, lang } = useI18n();
  const nav = useNavigate();
  const loc = lang === "uk" ? "uk-UA" : "en-GB";
  const { span, offset } = st;
  const [picked, setPicked] = useState<number | null>(null);
  const [day, setDay] = useState<string | null>(null);
  useEffect(() => { setPicked(null); setDay(null); }, [pid, p.from, p.to]);
  // Grouping follows the period: up to ~a month by days, up to ~half a year by weeks, longer by months.
  const g: Grouping = p.dates.length <= 35 ? "day" : p.dates.length <= 200 ? "week" : "month";
  const v = series(days, c.metric, p.dates);
  const prevV = series(days, c.metric, p.prev);
  const buckets = group(p.dates, v, g, c.agg);
  const second = c.second ? group(p.dates, series(days, c.second, p.dates), g, "mean") : undefined;
  // Stars: how many days in each bucket had an episode (pain, warning signs, pressure, a bad night).
  const events = buckets.map((b) => p.dates.filter((d) => d >= b.start && d <= b.end && hasEvent(days[d])).length);
  const notes = useChartNotes(days, settings, p.dates, buckets, g);
  const smooth = g === "day" ? (pid === "weight" ? trendLine(v) : c.kind === "bar" ? rolling(v, 7) : undefined) : undefined;
  const xs = present(v);
  const goal = pid === "steps" ? settings.goals.find((x) => x.metric === "steps" && x.on)?.target ?? settings.stepGoal
    : pid === "active" ? settings.goals.find((x) => x.metric === "activeMin" && x.on)?.target ?? null
    : pid === "sleep" ? 7 : pid === "weight" ? settings.weightGoal ?? null : null;
  // A far-off weight goal would squash the line into a flat strip: draw it only when it falls within the data.
  const goalOnChart = goal != null && (c.kind === "bar" || (xs.length > 0 && goal >= Math.min(...xs) && goal <= Math.max(...xs))) ? goal : null;
  const lastW = pid === "weight" ? [...v].reverse().find((x): x is number => x != null) ?? null : null;
  const toGoal = pid === "weight" && goal != null && lastW != null ? lastW - goal : null;

  const num = (x: number | null | undefined) => (x == null ? "—" : pid === "steps" ? fmtInt(x, lang) : pid === "weight" ? fmtKg(x, lang) : pid === "bp" || pid === "pulse" || pid === "active" ? fmtInt(x, lang) : fmt(x, lang));
  const unit = t(c.unit);
  const short = (x: number, d: string) => pid === "steps" ? (x >= 1000 ? `${fmt(x / 1000, lang)}k` : String(x)) : pid === "bp" ? `${x}/${VALUE.bpDia(days[d]) ?? "—"}` : pid === "weight" ? fmt(x, lang) : pid === "sleep" ? fmt(x, lang) : String(Math.round(x));
  const dayLabel = (d: string) => parseIso(d).toLocaleDateString(loc, { day: "numeric", month: "short" });
  const bucketName = (b: Bucket) => (g === "day" ? dayLabel(b.start) : g === "week" ? `${ddmm(b.start)}–${ddmm(b.end)}` : monthName(b.start, lang));
  const bucketValue = (b: Bucket, i: number) => (pid === "bp" ? `${num(b.v)}/${num(second?.[i]?.v)}` : `${num(b.v)} ${unit}`);
  const tick = (b: Bucket) => (g === "day" ? b.start.slice(8).replace(/^0/, "") : g === "week" ? ddmm(b.start) : parseIso(b.start).toLocaleDateString(loc, { month: "short" }));

  // Headline and comparison with the previous period.
  const headline = pid === "weight" ? present(trendLine(series(days, "weight", [...p.prev, ...p.dates]))).at(-1) ?? null : mean(xs);
  const prevHead = pid === "weight" ? present(trendLine(series(days, "weight", p.prev))).at(-1) ?? null : mean(present(prevV));
  const pct = change(headline, prevHead);
  const better = (d: number) => (c.up ? d > 0 : d < 0);
  const cmp = pid === "weight"
    ? headline != null && prevHead != null ? Math.abs(headline - prevHead) < 0.05 ? { text: t("an.same"), good: null } : { text: `${headline - prevHead > 0 ? "+" : "−"}${fmtKg(Math.abs(headline - prevHead), lang)} ${unit}`, good: better(headline - prevHead) } : null
    : pct != null ? Math.abs(pct) < 0.5 ? { text: t("an.same"), good: null } : { text: `${pct > 0 ? "+" : "−"}${fmt(Math.abs(pct), lang, 0)}%`, good: better(pct) } : null;

  const tiles = useMemo(() => metricTiles({ t, lang, days, settings, pid, p, offset, v, goal, num, unit }), // eslint-disable-next-line react-hooks/exhaustive-deps
    [pid, p.from, p.to, days, settings, lang]);

  const openCal = () => { if (span !== "month") onChange({ ...st, span: "month", offset: 0 }); setView(view === "cal" ? "chart" : "cal"); setPicked(null); };

  return (
    <>
      <section className="block mmain">
        {!xs.length ? <p className="empty">{t("an.noData")}</p> : (
          <>
            <div className="mbig-row">
            <div className="mbig">
              <b>{pid === "bp" ? (() => { const w = bpWeek(days, p.dates[p.dates.length - 1]); return w.all ? `${w.all.sys}/${w.all.dia}` : "—"; })() : num(headline)}</b>
              <span>{pid === "bp" ? t("an.u.mmhg") : unit} · {t(`an.h.${pid}` as MessageKey)}</span>
              {cmp && <em className={cmp.good == null ? "same" : cmp.good ? "good" : "bad"}>{cmp.text} {t("an.vsPrev")}</em>}
            </div>
            <button type="button" className={"icon-btn" + (view === "cal" ? " on" : "")} aria-pressed={view === "cal"} aria-label={t("an.view.cal")} title={t("an.view.cal")} onClick={openCal}>
              <Icon name="calendar" />
            </button>
            </div>
            {view === "cal" ? (
              <>
                <MonthGrid month={p.from} lang={lang} disabled={(d) => d > iso(new Date())}
                  render={(d) => {
                    const x = VALUE[c.metric](days[d]);
                    const today = d === iso(new Date());
                    const ev = hasEvent(days[d]) ? <i className="mday-star">★</i> : null;
                    if (x == null) return { className: today ? "today" : "", body: ev };
                    const heat = pid === "bp" ? null : goal ? Math.min(1, x / goal) : xs.length > 1 ? (x - Math.min(...xs)) / ((Math.max(...xs) - Math.min(...xs)) || 1) : 0.6;
                    const cls = pid === "bp" ? "bp-" + bpClass(x, VALUE.bpDia(days[d]) ?? 0) : heat != null && goal && x >= goal ? "met" : "";
                    return {
                      className: `has ${cls} ${today ? "today" : ""} ${day === d ? "sel" : ""}`,
                      style: heat != null ? { ["--heat" as string]: String(0.18 + heat * 0.62) } : undefined,
                      body: <><span className="mday-v">{short(x, d)}</span>{ev}</>,
                      label: `${d}: ${num(x)}`,
                    };
                  }}
                  onPick={(d) => setDay(day === d ? null : d)} />
                {day && <DayCard date={day} entry={days[day]} lang={lang} onOpen={() => nav(`/log?date=${day}`)} />}
              </>
            ) : (<>
            <MetricChart buckets={buckets} kind={c.kind} second={second} smooth={smooth ?? undefined} goal={goalOnChart} events={events} notes={notes}
                label={(b) => `${bucketName(b)}: ${b.v == null ? "—" : num(b.v)}`} tick={tick} picked={picked} onPick={setPicked} zeroBase={c.zero} minSpan={pid === "weight" ? 3 : undefined}
              pop={(b, i) => (
                <>
                  <span>{bucketName(b)}</span>
                  <b>{b.v == null ? t("an.noDay") : bucketValue(b, i)}</b>
                  {g !== "day" && b.v != null && <small>{t("an.perDayAvg")}</small>}
                  {g === "day" && dayMarks(days, settings, b.start, t) && <small>{dayMarks(days, settings, b.start, t)}</small>}
                  {events[i] > 0 && <small>{t("an.eventsN", { n: events[i] })}</small>}
                  <button type="button" className="compact primary" onClick={() => {
                    if (g === "day") nav(`/log?date=${b.start}`);
                    else if (g === "month") nav(`/history?month=${b.start.slice(0, 7)}`);
                    else onChange({ span: "custom", offset: 0, custom: { from: b.start, to: b.end } });
                  }}>{t(g === "day" ? "an.open.day" : g === "month" ? "an.open.month" : "an.open.week")}</button>
                </>
              )} />
            <p className="mlegend">{smooth && <span><i className="lg-smooth" />{t(pid === "weight" ? "an.lg.trend" : "an.lg.avg7")}</span>}{goalOnChart != null && <span><i className="lg-goal" />{t("an.lg.goal")}</span>}{toGoal != null && <span>{toGoal > 0 ? t("an.lg.toGoal", { kg: fmtKg(toGoal, lang), goal: fmtKg(goal!, lang) }) : t("an.lg.goalMet")}</span>}{events.some((x) => x > 0) && <span>{t("an.lg.stars")}</span>}</p>
            </>)}
          </>
        )}
      </section>

      {tiles.length > 0 && <section className="mtiles">{tiles.map((x) => <Tile key={x.label} {...x} />)}</section>}

      {pid === "active" && (
        <section className="block">
          <span className="sub-h">{t("an.t.weekGoal")}</span>
          <div className="seg full" role="radiogroup" aria-label={t("an.t.weekGoal")}>
            {[150, 200, 250, 300].map((m) => <button key={m} type="button" role="radio" aria-checked={(settings.activeWeekGoal ?? 150) === m} className={(settings.activeWeekGoal ?? 150) === m ? "on" : ""} onClick={() => void updateSettings({ activeWeekGoal: m })}>{m} {t("an.u.min")}</button>)}
          </div>
        </section>
      )}

      <WeekdayBars dates={p.dates} v={v} say={num} up={c.up} zero={c.zero} />
    </>
  );
}
