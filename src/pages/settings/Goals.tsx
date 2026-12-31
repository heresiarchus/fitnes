import { Head } from "../../components/Head";
import { Stepper } from "../../components/Stepper";
import { updateSettings } from "../../db";
import { type MessageKey, useI18n } from "../../i18n";
import { num } from "../../lib/format";
import { GOAL_DEFS } from "../../lib/goals";
import type { Settings } from "../../lib/types";

/** Daily goals: on or off, and how much. */
export function Goals({ settings }: { settings: Settings }) {
  const { t } = useI18n();
  return (
    <section className="block">
      {settings.goals.map((g, i) => {
        const def = GOAL_DEFS.find((d) => d.metric === g.metric)!;
        const setGoal = (patch: Partial<typeof g>) => updateSettings({
          goals: settings.goals.map((x, j) => (j === i ? { ...x, ...patch } : x)),
          ...(g.metric === "steps" && patch.target != null ? { stepGoal: patch.target } : {}),
        });
        return (
          <div className="src-row" key={g.metric}>
            <div className="src-lbl"><Head as="label" title={`${t(`goal.${g.metric}` as MessageKey)}${def.unit ? `, ${t(def.unit)}` : ""}`} help={t(`h.goal.${g.metric}` as MessageKey)} /></div>
            <div className="remind-ctl goal-ctl">
              <div className="seg full" role="radiogroup" aria-label={t(`goal.${g.metric}` as MessageKey)}>
                <button type="button" role="radio" aria-checked={g.on} className={g.on ? "on" : ""} onClick={() => setGoal({ on: true })}>{t("remind.on")}</button>
                <button type="button" role="radio" aria-checked={!g.on} className={!g.on ? "on" : ""} onClick={() => setGoal({ on: false })}>{t("remind.off")}</button>
              </div>
              <Stepper value={String(g.target)} onChange={(v) => { const n = num(v); if (n != null && n > 0) setGoal({ target: n }); }} step={def.step} min={def.step} max={def.max} decimals={def.step < 1 ? 1 : 0} label={t(`goal.${g.metric}` as MessageKey)} />
            </div>
          </div>
        );
      })}
    </section>
  );
}
