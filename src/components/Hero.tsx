import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { useHour, useToday } from "../clock";
import { useItems } from "../db";
import { type MessageKey, useI18n } from "../i18n";
import { addDays, dayTitle, iso, parseIso } from "../lib/date";
import { carriedOver } from "../lib/dayForm";
import { dayAnswers } from "../lib/layout";
import { answeredText } from "./AnswersTrail";
import { fmt, fmtInt } from "../lib/format";
import { goalValue } from "../lib/goals";
import { poseOf } from "../lib/scene";
import type { DaysMap, GoalMetric, Settings } from "../lib/types";
import { mainGoal } from "../lib/week";
import { skyBehindBars } from "../look";
import { Logo } from "./Brand";
import { Burst, useCheer } from "./Cheer";
import { Count } from "./Count";
import { HealthRefresh, usePull, useRefresh } from "./HealthFreshness";
import { Landscape, useSky } from "./Landscape";

const HOME = { back: "/" };
/** Of the sky with the hills; `.hero` in the styles keeps the same number. */
const HEIGHT = 300;
export const METRIC_PAGE: Record<GoalMetric, string> = {
  steps: "/more/move?m=steps", activeKcal: "/more/move?m=active", activeMin: "/more/move?m=active", distanceKm: "/more/move?m=steps", sleepH: "/more/sleep",
};

/** Top of the home screen: the day's goal as a walk to the flag, and how much of the day is written down. */
export function Hero({ days, settings }: { days: DaysMap; settings: Settings }) {
  const { t, lang } = useI18n();
  const today = useToday(), hour = useHour(), day = days[today];
  const { phase, sky } = useSky();
  const diary = useItems("diary");
  const goal = mainGoal(settings);
  const metric = goal?.metric ?? "steps";
  const value = goalValue(metric, day);
  const show = (v: number) => (metric === "sleepH" || metric === "distanceKm" ? fmt(v, lang) : fmtInt(Math.round(v), lang));
  const share = goal ? Math.min(1, (value ?? 0) / goal.target) : null;
  const left = goal ? goal.target - (value ?? 0) : 0;
  const unit = t(`hero.u.${metric}` as MessageKey);
  const answers = dayAnswers(settings, today, day, diary === undefined || diary.some((d) => d.date === today));
  const pose = poseOf({
    date: today, hour, ill: day?.ill ?? carriedOver(days, today).ill, type: day?.dayType, afterDuty: days[iso(addDays(parseIso(today), -1))]?.dayType === "duty",
    closed: answers.total > 0 && answers.done >= answers.total, share: share ?? 0, strength: !!day?.strength?.length, sleepMin: day?.sleepMin,
  });

  const refresh = useRefresh();
  const pull = usePull(!!refresh, () => refresh?.run());
  const mark = useRef<HTMLSpanElement>(null);
  const cheer = useCheer(mark, metric, share != null && share >= 1, today);

  // The phone's own clock and battery are drawn over this sky.
  useEffect(() => skyBehindBars(phase), [phase, settings.theme, settings.palette]);

  return (
    <section className={"hero " + sky} aria-label={t("today.title")}>
      <Landscape id={"home:" + today} progress={share} height={HEIGHT} figure={1.25} day={today} pose={pose} pair={day?.partnerHere} />
      <header className="hero-h">
        <span className={"hero-mark" + (pull != null ? " pull" : "")} ref={mark} style={pull != null ? { transform: `translateY(${pull * 6}px) scale(${1 + pull * 0.3})` } : undefined}>
          <Logo size={40} progress={pull ?? share ?? undefined} />{cheer && <Burst />}
        </span>
        <div>
          <h1>{t(`greet.${phase}` as MessageKey)}</h1>
          <span role={pull != null ? "status" : undefined}>{pull != null ? t(pull >= 1 ? "hf.letGo" : "hf.pull") : refresh?.state === "busy" ? t("hf.busy") : dayTitle(today, lang)}</span>
        </div>
        {refresh && <HealthRefresh r={refresh} />}
      </header>
      <Link className="hero-n" to={METRIC_PAGE[metric]} state={HOME}>
        <b>{value == null ? "—" : <Count key={metric + today} id={`n:${metric}:${today}`} value={value} day={today} show={show} />}</b>
        <span>{!goal ? unit : left > 0 ? t("hero.left", { unit, n: show(left) }) : left < 0 ? t("hero.over", { unit, n: show(-left) }) : t("hero.met", { unit })}</span>
      </Link>
      {!goal && <Link className="hero-goal" to="/settings/goals">{t("hero.setGoal")}</Link>}
      <div className="hero-day">
        <span><b>{t("today.title")}</b><small>{answeredText(t, answers.done, answers.total)}</small></span>
        <Link className={"btn" + (day ? "" : " invite")} to="/log">{t(!day ? "today.fill" : answers.done >= answers.total ? "today.open" : "today.more")}</Link>
      </div>
    </section>
  );
}
