import { Fragment, lazy, type ReactNode, Suspense } from "react";
import { AccountWarning } from "../components/AccountWarning";
import { DutyMark } from "../components/DutyMark";
import { HabitsToday } from "../components/HabitsToday";
import { HeightPrompt } from "../components/HeightPrompt";
import { Hero } from "../components/Hero";
import { ModePicker } from "../components/ModePicker";
import { QuestionsCard } from "../components/QuestionsCard";
import { WeekTiles } from "../components/WeekTiles";
import { WeekWeather } from "../components/WeekWeather";
import { ViewLink } from "../components/ViewLayout";
import { WidgetHint } from "../components/WidgetHint";
import { YesterdayCard } from "../components/Yesterday";
import { useToday } from "../clock";
import { type MessageKey, useI18n } from "../i18n";
import { ddmm, iso, mondayOf, parseIso, weekDates } from "../lib/date";
import { periodStats } from "../lib/stats";
import type { DaysMap, Settings } from "../lib/types";
import { viewOf } from "../lib/view";

/** The letter has many words and one day a week: it is fetched on Mondays only, and the page does without it if it can't be. */
const WeeklySummary = lazy(() => import("../components/WeeklySummary").then((m) => ({ default: m.WeeklySummary }), () => ({ default: () => null })));

/** Home: the day's walk to the flag and what can't wait, then the parts the person keeps here, in their order. */
export function Overview({ days, settings }: { days: DaysMap; settings: Settings }) {
  const { t } = useI18n();
  const today = useToday();
  // Warning signs this week stay on the home screen; the week's numbers live in Analytics.
  const flags = periodStats(days, weekDates(0)).flags;

  const day = parseIso(today), letter = day.getDay() === 1 && settings.summarySeen !== iso(mondayOf(day));

  const parts: Record<string, ReactNode> = {
    modes: !!settings.modes?.length && <section className="block"><ModePicker settings={settings} date={today} day={days[today]} /></section>,
    duty: <DutyMark days={days} settings={settings} />, habits: <HabitsToday days={days} settings={settings} />, summary: letter && <Suspense fallback={null}><WeeklySummary days={days} settings={settings} /></Suspense>,
    tiles: <WeekTiles days={days} settings={settings} />, weather: <WeekWeather days={days} />, ask: <QuestionsCard />,
  };

  return (
    <>
      <Hero day={days[today]} settings={settings} />
      <AccountWarning />
      <YesterdayCard days={days} settings={settings} />
      <WidgetHint settings={settings} />
      {flags.length > 0 && (
        <div className="alert">
          <b>{t("overview.lastFlags")}:</b>{" "}
          {flags.map((f) => ddmm(f.date) + " " + t(`flag.${f.flag}` as MessageKey)).join("; ")}
        </div>
      )}
      <HeightPrompt settings={settings} hasData={Object.keys(days).length > 0} />
      {viewOf(settings, "home").map((id) => <Fragment key={id}>{parts[id.slice(5)]}</Fragment>)}
      <ViewLink list="home" />
    </>
  );
}
