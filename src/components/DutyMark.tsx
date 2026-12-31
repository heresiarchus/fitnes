import { useToday } from "../clock";
import { updateDay } from "../db";
import { useI18n } from "../i18n";
import { eveningOf } from "../lib/due";
import { clock } from "../lib/format";
import type { DaysMap, Settings } from "../lib/types";
import { Icon } from "./Card";

/**
 * One tap in the morning says that today is a duty, and the evening check comes at its duty time.
 * The same tap takes it back. Shown only with a duty time set, and gone once the day has another kind.
 */
export function DutyMark({ days, settings }: { days: DaysMap; settings: Settings }) {
  const { t } = useI18n();
  const today = useToday();
  const type = days[today]?.dayType, on = type === "duty";
  const time = eveningOf(settings, today, { date: today, updatedAt: "", dayType: "duty" });
  if (!time || !settings.reminders.evening.duty?.on || (type && !on)) return null;
  const at = clock(time.from);
  return (
    <section className="yd-card duty">
      <button type="button" className="yd-go" aria-pressed={on} onClick={() => void updateDay(today, ({ dayType: _, ...d }) => (on ? d : { ...d, dayType: "duty" }))}>
        <span className="card-ic"><Icon name="bell" /></span>
        <span><b>{t(on ? "duty.on" : "duty.ask")}</b><small>{t(on ? "duty.onSub" : "duty.askSub", { t: at })}</small></span>
        <i className={"duty-tick" + (on ? " on" : "")} aria-hidden="true" />
      </button>
    </section>
  );
}
