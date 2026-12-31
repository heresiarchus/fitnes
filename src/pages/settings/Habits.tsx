import { HabitEditor } from "../../components/HabitEditor";
import { isOwn } from "../../components/RecordLayout";
import { liveDays, newId, updateSettings } from "../../db";
import { useI18n } from "../../i18n";
import { iso } from "../../lib/date";
import { defaultMeasure, isHabit } from "../../lib/habits";
import { withoutOwn } from "../../lib/layout";
import type { Settings } from "../../lib/types";

/** The habits, one under another, each opening to be edited. */
export function Habits({ settings }: { settings: Settings }) {
  const { t } = useI18n();
  const addHabit = () =>
    updateSettings({ habits: [...settings.habits, { id: newId("habit"), title: t("hb.newTitle"), minVersion: "", enabled: true, activeFrom: iso(new Date()), remind: null, measure: defaultMeasure("count", settings.lang) }] });
  return (
    <section className="block">
      <div className="ex-list">
        {settings.habits.filter((h) => isHabit(h) && !h.gone).map((h) => (
          <details className="ex-card" key={h.id}>
            <summary>
              <span className="ex-name"><b>{h.title || t("habit.name")}</b></span>
              <span className={"ex-sum" + (h.enabled ? " set" : "")}>{t(h.enabled ? "habit.on" : "habit.off")}</span>
            </summary>
            <HabitEditor habit={h} onSave={(nh) => updateSettings((s) => ({ habits: s.habits.map((x) => (x.id === h.id ? nh : x)) }))}
              onDelete={isOwn(h) ? () => void liveDays().then((ds) => updateSettings((s) => withoutOwn(s, h.id, ds))) : undefined} />
          </details>
        ))}
      </div>
      <button type="button" className="link" onClick={addHabit}>{t("habit.add")}</button>
    </section>
  );
}
