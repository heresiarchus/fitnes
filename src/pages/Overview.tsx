import { AccountWarning } from "../components/AccountWarning";
import { DutyMark } from "../components/DutyMark";
import { HabitsToday } from "../components/HabitsToday";
import { HeightPrompt } from "../components/HeightPrompt";
import { Hero } from "../components/Hero";
import { QuestionsCard } from "../components/QuestionsCard";
import { WeeklySummary } from "../components/WeeklySummary";
import { WeekTiles } from "../components/WeekTiles";
import { WidgetHint } from "../components/WidgetHint";
import { YesterdayCard } from "../components/Yesterday";
import { useToday } from "../clock";
import { type MessageKey, useI18n } from "../i18n";
import { ddmm, weekDates } from "../lib/date";
import { periodStats } from "../lib/stats";
import type { DaysMap, Settings } from "../lib/types";

/** Home: the day's walk to the flag, then what can be done now (habits), then the week's numbers. */
export function Overview({ days, settings }: { days: DaysMap; settings: Settings }) {
  const { t } = useI18n();
  const today = useToday();
  // Warning signs this week stay on the home screen; the week's numbers live in Analytics.
  const flags = periodStats(days, weekDates(0)).flags;

  return (
    <>
      <Hero day={days[today]} settings={settings} />
      <AccountWarning />
      <YesterdayCard days={days} settings={settings} />
      <DutyMark days={days} settings={settings} />
      <WidgetHint settings={settings} />
      {flags.length > 0 && (
        <div className="alert">
          <b>{t("overview.lastFlags")}:</b>{" "}
          {flags.map((f) => ddmm(f.date) + " " + t(`flag.${f.flag}` as MessageKey)).join("; ")}
        </div>
      )}
      <HabitsToday days={days} settings={settings} />
      <WeeklySummary days={days} settings={settings} />
      <HeightPrompt settings={settings} hasData={Object.keys(days).length > 0} />
      <WeekTiles days={days} settings={settings} />
      <QuestionsCard />
    </>
  );
}
