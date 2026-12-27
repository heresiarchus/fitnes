import { useI18n } from "../i18n";
import { parseIso } from "../lib/date";
import { eveningOf } from "../lib/due";
import { clock } from "../lib/format";
import type { ReminderCfg, Settings } from "../lib/types";
import { Head } from "./Head";

/** Monday first; the dates are any week that starts on a Sunday. */
const WEEK = [1, 2, 3, 4, 5, 6, 0];
const dateOf = (wd: number) => `2026-11-0${wd + 1}`;
const DUTY_TIME = "21:00";

/** The evening check at another time on some weekdays and on duty days. */
export function EveningDays({ settings, onChange }: { settings: Settings; onChange: (patch: Partial<ReminderCfg>) => void }) {
  const { t, lang } = useI18n();
  const ev = settings.reminders.evening, own = ev.days ?? {};
  const name = (wd: number, weekday: "long" | "short") => parseIso(dateOf(wd)).toLocaleDateString(lang === "uk" ? "uk-UA" : "en-GB", { weekday });
  const span = (date: string, duty = false) => { const x = eveningOf(settings, date, duty ? { date, updatedAt: "", dayType: "duty" } : undefined); return x ? `${clock(x.from)}–${clock(x.to)}` : ""; };
  const set = (wd: number, time: string) => {
    const { [wd]: _, ...rest } = own;
    // The usual time again: nothing special is left about that day.
    onChange({ days: time && time !== ev.time ? { ...rest, [wd]: time } : rest });
  };
  const special = WEEK.filter((wd) => own[wd]);
  return (
    <>
      <details className="ev-days">
        <summary>{t("remind.days")}<small>{special.length ? special.map((wd) => `${name(wd, "short")} ${own[wd]}`).join(", ") : t("remind.days.none")}</small></summary>
        <p className="status" style={{ margin: "0 0 8px" }}>{t("remind.days.help")}</p>
        <ul className="plain ev-list">
          {WEEK.map((wd) => (
            <li key={wd} className={own[wd] ? "own" : ""}>
              <span>
                <b>{name(wd, "long")}</b>
                <small className="num">{own[wd] ? span(dateOf(wd)) : t("remind.days.usual")}</small>
                {own[wd] && <button type="button" className="link" disabled={!ev.on} aria-label={`${name(wd, "long")}: ${t("remind.days.reset")}`} onClick={() => set(wd, "")}>{t("remind.days.reset")}</button>}
              </span>
              <input type="time" aria-label={name(wd, "long")} value={own[wd] ?? ev.time} disabled={!ev.on} onChange={(e) => set(wd, e.target.value)} />
            </li>
          ))}
        </ul>
      </details>
      <div className="sub-h-help"><Head as="label" title={t("remind.duty")} help={t("h.rem.duty")} /></div>
      <div className="remind-ctl">
        <div className="seg full" role="radiogroup" aria-label={t("remind.duty")}>
          {[true, false].map((v) => (
            <button key={String(v)} type="button" role="radio" disabled={!ev.on} aria-checked={!!ev.duty?.on === v} className={!!ev.duty?.on === v ? "on" : ""} onClick={() => onChange({ duty: { time: ev.duty?.time ?? DUTY_TIME, on: v } })}>{t(v ? "remind.on" : "remind.off")}</button>
          ))}
        </div>
        <input type="time" aria-label={t("remind.duty")} value={ev.duty?.time ?? DUTY_TIME} disabled={!ev.on || !ev.duty?.on} onChange={(e) => e.target.value && onChange({ duty: { on: true, time: e.target.value } })} />
      </div>
      {ev.on && ev.duty?.on && <p className="status" style={{ margin: 0 }}>{t("remind.duty.note", { t: span(dateOf(1), true) })}</p>}
    </>
  );
}
