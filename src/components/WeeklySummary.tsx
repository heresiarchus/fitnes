import { Link } from "react-router-dom";
import { updateSettings } from "../db";
import { useI18n } from "../i18n";
import { ddmm } from "../lib/date";
import { fmtInt } from "../lib/format";
import { weekLetter } from "../lib/letter";
import type { DaysMap, Settings } from "../lib/types";
import { type Fact, weeklySummary } from "../lib/weekly";
import { Icon } from "./Card";

const bold = (text: string) => text.split("*").map((x, i) => (i % 2 ? <b key={i}>{x}</b> : x));

/** Last week as a short letter: on Mondays on the home screen (until closed), always in Reports. */
export function WeeklySummary({ days, settings, always = false }: { days: DaysMap; settings: Settings; always?: boolean }) {
  const { t, lang } = useI18n();
  const s = weeklySummary(days, settings, new Date());
  if (!s.facts.length) return always ? <section className="block"><p className="empty">{t("wk.empty")}</p></section> : null;
  const { paragraphs, alerts } = weekLetter(s, lang, settings.letterTone === "calm");
  const goalUp = s.mood.care ? undefined : s.facts.find((f): f is Extract<Fact, { k: "goalUp" }> => f.k === "goalUp");
  const raiseGoal = (to: number) => updateSettings({ goals: settings.goals.map((g) => (g.metric === "steps" ? { ...g, target: to } : g)), stepGoal: to });
  return (
    <section className="block weekly" data-c="table">
      <div className="head-row">
        <span className="head-line"><span className="card-ic"><Icon name="table" /></span><h2>{t("wk.title")}</h2></span>
        <small className="status">{ddmm(s.week[0])}–{ddmm(s.week[1])}</small>
      </div>
      <div className="wk-letter">{paragraphs.map((p, i) => <p key={i}>{bold(p)}</p>)}</div>
      {alerts.length > 0 && <><h3 className="wk-care">{t("wk.care")}</h3><ul className="wk-list">{alerts.map((x) => <li key={x}>{x}</li>)}</ul></>}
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
