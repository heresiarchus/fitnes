import { useToday } from "../clock";
import { updateSettings } from "../db";
import { type MessageKey, useI18n } from "../i18n";
import { chooseMode, modeOf } from "../lib/modes";
import type { DayEntry, Settings } from "../lib/types";

/** Which set the day has, changed with one tap. Nothing at all while there are no sets. */
export function ModePicker({ settings, date, day }: { settings: Settings; date: string; day: Pick<DayEntry, "dayType"> | undefined }) {
  const { t } = useI18n();
  const today = useToday();
  if (!settings.modes?.length) return null;
  const { mode, why } = modeOf(settings, date, day), title = t(date === today ? "mode.today" : "mode.thatDay");
  const note = why === "type" ? t("mode.byType", { k: t(`ctx.dayType.${day!.dayType}` as MessageKey) }) : why === "stays" ? t("mode.stays") : why === "day" ? t("mode.oneDay") : null;
  return (
    <div className="modes">
      <span className="modes-t">{title}</span>
      <div className="pill-row" role="radiogroup" aria-label={title}>
        {[{ id: "", title: t("mode.usual") }, ...settings.modes].map((m) => {
          const on = (mode?.id ?? "") === m.id;
          return <button key={m.id} type="button" role="radio" aria-checked={on} className={"pill" + (on ? " on" : "")} onClick={() => void updateSettings((s) => chooseMode(s, date, day, m.id, today))}>{m.title}</button>;
        })}
      </div>
      {note && <small>{note}</small>}
    </div>
  );
}
