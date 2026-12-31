import { useEffect, useMemo, useRef } from "react";
import { Link } from "react-router-dom";
import { useHour, useToday } from "../clock";
import { useItems } from "../db";
import { type MessageKey, useI18n } from "../i18n";
import { addDays, dayPhase, dayTitle, iso, parseIso } from "../lib/date";
import { isClosed, nearDay } from "../lib/dayTurn";
import { carriedOver } from "../lib/dayForm";
import { dayAnswers } from "../lib/layout";
import { answeredText, DayStamp, useFreshStamp } from "./AnswersTrail";
import { fmt, fmtInt } from "../lib/format";
import { goalValue } from "../lib/goals";
import { poseOf } from "../lib/scene";
import type { DaysMap, GoalMetric, Settings } from "../lib/types";
import { mainGoal } from "../lib/week";
import { skyBehindBars } from "../look";
import { Logo } from "./Brand";
import { Burst, useCheer } from "./Cheer";
import { Count } from "./Count";
import { DatePick } from "./DatePick";
import { DayStrip } from "./DayStrip";
import { HealthRefresh, usePull, useRefresh } from "./HealthFreshness";
import { Landscape, useSky } from "./Landscape";
import { useSwipe } from "./useSwipe";

/** Of the sky with the hills; `.hero` in the styles keeps the same number. */
const HEIGHT = 300;
export const METRIC_PAGE: Record<GoalMetric, string> = {
  steps: "/more/move?m=steps", activeKcal: "/more/move?m=active", activeMin: "/more/move?m=active", distanceKm: "/more/move?m=steps", sleepH: "/more/sleep",
};

/**
 * Top of the home screen: which day it is, its goal as a walk to the flag, and how much of it is
 * written down. The days are turned with the row of dates, the arrows or a finger over the picture.
 */
export function Hero({ days, settings, date, back, onDate }: { days: DaysMap; settings: Settings; date: string; /** This page with this day open. */ back: string; onDate: (d: string) => void }) {
  const { t, lang } = useI18n();
  const today = useToday(), hour = useHour(), day = days[date], now = date === today, ahead = date > today;
  const { phase, sky } = useSky(date);
  const items = useItems("diary"), diary = useMemo(() => items && new Set(items.map((d) => d.date)), [items]);
  const goal = mainGoal(settings);
  const metric = goal?.metric ?? "steps";
  const value = goalValue(metric, day);
  const show = (v: number) => (metric === "sleepH" || metric === "distanceKm" ? fmt(v, lang) : fmtInt(Math.round(v), lang));
  const share = goal ? Math.min(1, (value ?? 0) / goal.target) : null;
  const left = goal ? goal.target - (value ?? 0) : 0;
  const unit = t(`hero.u.${metric}` as MessageKey);
  const answers = dayAnswers(settings, date, day, !diary || diary.has(date));
  const closed = !ahead && isClosed(settings, days, date, diary), fresh = useFreshStamp(date, closed, !!diary);
  const pose = poseOf({
    // Another day is looked at as it was around noon.
    date, hour: now ? hour : 12, ill: day?.ill ?? (now && carriedOver(days, today).ill), type: day?.dayType, afterDuty: days[iso(addDays(parseIso(date), -1))]?.dayType === "duty",
    closed: answers.total > 0 && answers.done >= answers.total, share: share ?? 0, strength: !!day?.strength?.length, sleepMin: day?.sleepMin,
  });

  const refresh = useRefresh();
  const pull = usePull(!!refresh, () => refresh?.run());
  const mark = useRef<HTMLSpanElement>(null);
  const cheer = useCheer(mark, metric, now && share != null && share >= 1, today);
  const swipe = useSwipe((by) => onDate(iso(addDays(parseIso(date), by))));
  const loc = lang === "uk" ? "uk-UA" : "en-GB", on = parseIso(date);

  // The phone's own clock and battery are drawn over this sky.
  useEffect(() => skyBehindBars(phase), [phase, settings.theme, settings.palette]);

  return (
    <section className={"hero " + sky} aria-label={dayTitle(on, lang)} {...swipe}>
      <Landscape key={date} id={"home:" + date} progress={share} from={now ? 0 : share ?? 0} height={HEIGHT} figure={1.25} day={now ? today : undefined} date={date} pose={pose} pair={day?.partnerHere} />
      {closed && <DayStamp key={"s" + date} date={date} fresh={fresh} />}
      <header className="hero-h">
        <span className={"hero-mark" + (pull != null ? " pull" : "")} ref={mark} style={pull != null ? { transform: `translateY(${pull * 6}px) scale(${1 + pull * 0.3})` } : undefined}>
          <Logo size={40} progress={pull ?? share ?? undefined} />{cheer && <Burst />}
        </span>
        <div>
          <span role={pull != null ? "status" : undefined}>{pull != null ? t(pull >= 1 ? "hf.letGo" : "hf.pull") : refresh?.state === "busy" ? t("hf.busy") : now ? t(`greet.${dayPhase()}` as MessageKey) : nearDay(t, date, today)}</span>
          <h1><DatePick className="hero-date" date={date} onDate={onDate}><b>{on.toLocaleDateString(loc, { day: "numeric", month: "long" })}</b> <i>{on.toLocaleDateString(loc, { weekday: "long" })}</i></DatePick></h1>
        </div>
        {now ? refresh && <HealthRefresh r={refresh} /> : <button type="button" className="hero-back" onClick={() => onDate(today)}>{t("day.back")}</button>}
      </header>
      {!ahead ? (
        <Link className="hero-n" to={METRIC_PAGE[metric]} state={{ back }}>
          <b>{value == null ? "—" : now ? <Count key={metric + today} id={`n:${metric}:${today}`} value={value} day={today} show={show} /> : show(value)}</b>
          <span>{!goal ? unit : left > 0 ? t(now ? "hero.left" : "hero.short", { unit, n: show(left) }) : left < 0 ? t("hero.over", { unit, n: show(-left) }) : t("hero.met", { unit })}</span>
        </Link>
      ) : goal && <Link className="hero-n" to="/settings/goals"><b>{show(goal.target)}</b><span>{t("hero.ahead", { unit })}</span></Link>}
      {!goal && now && <Link className="hero-goal" to="/settings/goals">{t("hero.setGoal")}</Link>}
      <div className="hero-day">
        <DayStrip days={days} settings={settings} date={date} today={today} diary={diary} onDate={onDate} />
        <span>
          {now && <b>{t("today.title")}</b>}
          {ahead ? <b>{t("day.willAsk", { n: answers.total })}</b> : now ? <small>{answeredText(t, answers.done, answers.total)}</small> : <b>{answeredText(t, answers.done, answers.total)}</b>}
        </span>
        {!ahead && <Link className={"btn" + (day || !now ? "" : " invite")} to={now ? "/log" : `/log?date=${date}`}>{t(!day ? "today.fill" : answers.done >= answers.total ? "today.open" : "today.more")}</Link>}
      </div>
    </section>
  );
}
