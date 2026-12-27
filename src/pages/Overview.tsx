import { Link } from "react-router-dom";
import { SyncBadge, SyncWarning } from "../components/SyncBadge";
import { HabitsToday } from "../components/HabitsToday";
import { QuestionsCard } from "../components/QuestionsCard";
import { GoalsCard } from "../components/GoalsCard";
import { WeeklySummary } from "../components/WeeklySummary";
import { HealthRefresh } from "../components/HealthFreshness";
import { HeightPrompt } from "../components/HeightPrompt";
import { Logo, SkyArt } from "../components/Brand";
import { YesterdayCard } from "../components/Yesterday";
import { useDayPhase, useToday } from "../clock";
import { type MessageKey, useI18n } from "../i18n";
import { ddmm, parseIso, weekDates } from "../lib/date";
import { fmtInt, fmtKg } from "../lib/format";
import { periodStats } from "../lib/stats";
import type { DaysMap, Settings } from "../lib/types";

/** Analytics opened from here comes back here. */
const HOME = { back: "/" };

export function Overview({ days, settings }: { days: DaysMap; settings: Settings }) {
  const { t, lang } = useI18n();
  const today = useToday();
  const td = days[today];
  // Warning signs this week stay on the home screen; the week's numbers live in Analytics.
  const flags = periodStats(days, weekDates(0)).flags;
  const phase = useDayPhase();

  return (
    <>
      <header className="page-head">
        <div className="brand-head">
          <Logo size={44} />
          <div><span className="brand-name">Fitnes</span><h1>{t(`greet.${phase}` as MessageKey)}</h1></div>
        </div>
        <SyncBadge />
      </header>
      <SyncWarning />

      <section className={"today-card sky-" + phase} aria-label={t("today.title")}>
        <SkyArt phase={phase} />
        <div className="today-h">
          <h2>{t("today.title")}</h2>
          <span className="today-date">{parseIso(today).toLocaleDateString(lang === "uk" ? "uk-UA" : "en-GB", { weekday: "long", day: "numeric", month: "long" })}</span>
          <HealthRefresh />
        </div>
        <ul className="today-items">
          {!settings.hideWeight && <li className="t-weight"><Link to="/more/weight?m=weight" state={HOME}><span>{t("cal.day.weight")}</span><b>{td?.weight != null ? `${fmtKg(td.weight, lang)} ${t("common.kg")}` : t("today.none")}</b></Link></li>}
          <li className="t-steps"><Link to="/more/move?m=steps" state={HOME}><span>{t("cal.day.steps")}</span><b>{td?.steps != null ? fmtInt(td.steps, lang) : t("today.none")}</b></Link></li>
          <li className="t-move"><Link to="/more/move?m=active" state={HOME}><span>{t("cal.day.walk")}</span><b>{td?.walkMin ? `${td.walkMin} ${t("common.min")}` : t("today.none")}</b></Link></li>
          <li className="t-feel"><Link to="/more/health?m=feel" state={HOME}><span>{t("form.feeling")}</span><b>{td?.feel != null ? `${td.feel} / 5` : td?.flags?.length ? t("today.flags") : td?.ok ? t("today.ok") : t("today.none")}</b></Link></li>
        </ul>
        <Link className={"btn block" + (td ? "" : " invite")} to="/log">{td ? t("today.more") : t("today.fill")}</Link>
      </section>

      <YesterdayCard days={days} settings={settings} />
      <WeeklySummary days={days} settings={settings} />
      <HeightPrompt settings={settings} hasData={Object.keys(days).length > 0} />
      {flags.length > 0 && (
        <div className="alert">
          <b>{t("overview.lastFlags")}:</b>{" "}
          {flags.map((f) => ddmm(f.date) + " " + t(`flag.${f.flag}` as MessageKey)).join("; ")}
        </div>
      )}
      <GoalsCard settings={settings} day={td} />
      <QuestionsCard />
      <HabitsToday days={days} settings={settings} />
    </>
  );
}
