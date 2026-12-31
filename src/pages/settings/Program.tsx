import { Head } from "../../components/Head";
import { Stepper } from "../../components/Stepper";
import { updateSettings } from "../../db";
import { type MessageKey, useI18n } from "../../i18n";
import { num } from "../../lib/format";
import type { Phase, Settings } from "../../lib/types";

/** The phase of the programme, its start, and the blood pressure worth a mark. */
export function Program({ settings }: { settings: Settings }) {
  const { t } = useI18n();
  return (
    <section className="block">
      <div className="fields">
        <div className="field"><Head as="label" title={t("phase.label")} help={t("h.prog.phase")} />
          <select aria-label={t("phase.label")} value={settings.phase} onChange={(e) => updateSettings({ phase: e.target.value as Phase })}>
            {(["1", "2", "3"] as const).map((p) => <option key={p} value={p}>{t(`phase.${p}` as MessageKey)}</option>)}
          </select>
        </div>
        <div className="field"><Head as="label" title={t("settings.startDate")} help={t("h.prog.start")} />
          <input type="date" aria-label={t("settings.startDate")} value={settings.startDate} onChange={(e) => e.target.value && updateSettings({ startDate: e.target.value })} />
        </div>
      </div>
      <div className="field"><Head as="label" title={t("settings.bpMark")} help={t("h.prog.bpMark")} />
        <div className="fields two">
          <Stepper value={String(settings.bpMark.sys)} onChange={(v) => num(v) && updateSettings({ bpMark: { ...settings.bpMark, sys: num(v)! } })} step={5} min={90} max={200} label={t("form.bpSys")} />
          <Stepper value={String(settings.bpMark.dia)} onChange={(v) => num(v) && updateSettings({ bpMark: { ...settings.bpMark, dia: num(v)! } })} step={5} min={50} max={130} label={t("form.bpDia")} />
        </div>
      </div>
    </section>
  );
}
