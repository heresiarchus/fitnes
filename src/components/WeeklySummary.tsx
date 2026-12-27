import { Link } from "react-router-dom";
import { updateSettings } from "../db";
import { useI18n } from "../i18n";
import { ddmm } from "../lib/date";
import { fmtInt } from "../lib/format";
import type { DaysMap, Settings } from "../lib/types";
import { type Fact, weeklySummary } from "../lib/weekly";
import { weekStory } from "../lib/weekStory";
import { Icon } from "./Card";

/** Last week in a few sentences: on Mondays on the home screen (until closed), always in Reports. */
export function WeeklySummary({ days, settings, always = false }: { days: DaysMap; settings: Settings; always?: boolean }) {
  const { t, lang } = useI18n();
  const now = new Date();
  const s = weeklySummary(days, settings, now);
  if (!always && (now.getDay() !== 1 || settings.summarySeen === s.monday)) return null;
  if (!s.facts.length) return always ? <section className="block"><p className="empty">{t("wk.empty")}</p></section> : null;
  const { story, alerts } = weekStory(s.facts, t, lang);
  const goalUp = s.facts.find((f): f is Extract<Fact, { k: "goalUp" }> => f.k === "goalUp");
  const raiseGoal = (to: number) => updateSettings({ goals: settings.goals.map((g) => (g.metric === "steps" ? { ...g, target: to } : g)), stepGoal: to });
  return (
    <section className="block weekly" data-c="table">
      <div className="head-row">
        <span className="head-line"><span className="card-ic"><Icon name="table" /></span><h2>{t("wk.title")}</h2></span>
        <small className="status">{ddmm(s.week[0])}–{ddmm(s.week[1])}</small>
      </div>
      <p className="wk-story">{story.join(" ").split("*").map((x, i) => (i % 2 ? <b key={i}>{x}</b> : x))}</p>
      {alerts.length > 0 && <ul className="wk-list">{alerts.map((x) => <li key={x}>{x}</li>)}</ul>}
      {goalUp && (
        <div className="wk-goal">
          <span>{t("wk.goalUp", { met: goalUp.met, of: goalUp.of, to: fmtInt(goalUp.to, lang) })}</span>
          <button type="button" className="compact primary" onClick={() => void raiseGoal(goalUp.to)}>{t("wk.raise", { to: fmtInt(goalUp.to, lang) })}</button>
        </div>
      )}
      <div className="actions">
        <Link className="btn" to="/more">{t("wk.more")}</Link>
        {!always && <button type="button" onClick={() => void updateSettings({ summarySeen: s.monday })}>{t("wk.close")}</button>}
      </div>
    </section>
  );
}
