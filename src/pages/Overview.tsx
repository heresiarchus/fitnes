import { Fragment, lazy, type ReactNode, Suspense } from "react";
import { useSearchParams } from "react-router-dom";
import { AccountWarning } from "../components/AccountWarning";
import { DayAhead } from "../components/DayAhead";
import { DayFacts } from "../components/DayFacts";
import { DutyMark } from "../components/DutyMark";
import { HabitsToday } from "../components/HabitsToday";
import { Hero } from "../components/Hero";
import { Memory } from "../components/Memory";
import { ModePicker } from "../components/ModePicker";
import { Notes } from "../components/Notes";
import { QuestionsCard } from "../components/QuestionsCard";
import { WeekTiles } from "../components/WeekTiles";
import { WeekWeather } from "../components/WeekWeather";
import { ViewLink } from "../components/ViewLayout";
import { useNewVisit, useToday } from "../clock";
import { type MessageKey, useI18n } from "../i18n";
import { ddmm, iso, mondayOf, parseIso, weekDates } from "../lib/date";
import { periodStats } from "../lib/stats";
import type { DaysMap, Settings } from "../lib/types";
import { viewOf } from "../lib/view";

/** The letter has many words and one day a week: it is fetched on Mondays only, and the page does without it if it can't be. */
const WeeklySummary = lazy(() => import("../components/WeeklySummary").then((m) => ({ default: m.WeeklySummary }), () => ({ default: () => null })));

/** The parts another day has as well; the rest is about today alone. */
const OF_ANY_DAY = new Set(["home.tiles", "home.weather"]);

/**
 * Home: the day's walk to the flag and what can't wait, then the parts the person keeps here, in their
 * order. It opens on today; another day is turned to on the spot, and shows at once what it holds.
 */
export function Overview({ days, settings }: { days: DaysMap; settings: Settings }) {
  const { t } = useI18n();
  const today = useToday();
  const [params, setParams] = useSearchParams();
  const q = params.get("date"), date = q && /^\d{4}-\d\d-\d\d$/.test(q) && iso(parseIso(q)) === q ? q : today;
  const onDate = (d: string) => setParams(d === iso(new Date()) ? {} : { date: d }, { replace: true });
  // Coming back to the app later is a new look at today, whatever was open before.
  useNewVisit(() => { if (q) onDate(iso(new Date())); });
  const now = date === today, back = now ? "/" : `/?date=${date}`;
  // Warning signs this week stay on the home screen; the week's numbers live in Analytics.
  const flags = periodStats(days, weekDates(0)).flags;

  const day = parseIso(today), letter = day.getDay() === 1 && settings.summarySeen !== iso(mondayOf(day));

  const parts: Record<string, ReactNode> = {
    memory: <Memory days={days} />,
    modes: !!settings.modes?.length && <section className="block"><ModePicker settings={settings} date={today} day={days[today]} /></section>,
    duty: <DutyMark days={days} settings={settings} />, habits: <HabitsToday days={days} settings={settings} />, summary: letter && <Suspense fallback={null}><WeeklySummary days={days} settings={settings} /></Suspense>,
    tiles: <WeekTiles days={days} settings={settings} date={date} past={!now} back={back} />, weather: <WeekWeather days={days} date={date} back={back} />, ask: <QuestionsCard />,
  };

  return (
    <>
      <Hero days={days} settings={settings} date={date} back={back} onDate={onDate} />
      <AccountWarning />
      {flags.length > 0 && (
        <div className="alert">
          <b>{t("overview.lastFlags")}:</b>{" "}
          {flags.map((f) => ddmm(f.date) + " " + t(`flag.${f.flag}` as MessageKey)).join("; ")}
        </div>
      )}
      {now && <Notes days={days} settings={settings} />}
      {date > today ? <DayAhead days={days} settings={settings} date={date} /> : (
        <>
          {!now && <DayFacts date={date} day={days[date]} settings={settings} plain />}
          {viewOf(settings, "home").filter((id) => now || OF_ANY_DAY.has(id)).map((id) => <Fragment key={id}>{parts[id.slice(5)]}</Fragment>)}
        </>
      )}
      {now && <ViewLink list="home" />}
    </>
  );
}
