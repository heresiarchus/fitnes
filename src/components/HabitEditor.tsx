import { useState } from "react";
import { type MessageKey, useI18n } from "../i18n";
import { rowFromMark, type HabitRow } from "../lib/dayForm";
import { defaultMeasure } from "../lib/habits";
import { num } from "../lib/format";
import type { Habit, HabitMeasure, Lang, MeasureType } from "../lib/types";
import { iso } from "../lib/date";
import { MEASURE_TYPES } from "../lib/types";
import { ask } from "./Ask";
import { Head } from "./Head";
import { HabitMarker } from "./HabitMarker";

const UNITS: Record<Lang, string[]> = {
  uk: ["раз", "хв", "год", "км", "м", "кроків", "склянок", "мл", "г", "кг", "сторінок", "підходів"],
  en: ["times", "min", "h", "km", "m", "steps", "glasses", "ml", "g", "kg", "pages", "sets"],
};

/** Habit builder: name, minimum version, answer type with its unit and limits, and a live preview. */
export function HabitEditor({ habit, onSave, onDelete }: { habit: Habit; onSave: (h: Habit) => void; onDelete?: () => void }) {
  const { t, lang } = useI18n();
  const [h, setH] = useState<Habit>(habit);
  const [preview, setPreview] = useState<HabitRow>(rowFromMark(undefined));
  const m: HabitMeasure = h.measure ?? { type: "status" };
  const setM = (patch: Partial<HabitMeasure>) => setH((x) => ({ ...x, measure: { ...m, ...patch } }));
  const numField = (key: "min" | "max" | "step" | "target", label: string, help?: string) => (
    <div className="field"><Head as="label" title={label} help={help} />
      <input type="text" inputMode="decimal" aria-label={label} value={m[key] ?? ""} onChange={(e) => setM({ [key]: e.target.value === "" ? undefined : num(e.target.value) ?? undefined })} />
    </div>
  );
  const changed = JSON.stringify(h) !== JSON.stringify(habit);

  return (
    <div className="habit-edit">
      <div className="seg full" role="radiogroup" aria-label={h.title}>
        <button type="button" role="radio" aria-checked={h.enabled} className={h.enabled ? "on" : ""} onClick={() => setH({ ...h, enabled: true, activeFrom: h.activeFrom ?? iso(new Date()) })}>{t("habit.on")}</button>
        <button type="button" role="radio" aria-checked={!h.enabled} className={!h.enabled ? "on" : ""} onClick={() => setH({ ...h, enabled: false })}>{t("habit.off")}</button>
      </div>
      <label className="field"><span>{t("habit.name")}</span>
        <input type="text" maxLength={80} value={h.title} onChange={(e) => setH({ ...h, title: e.target.value })} />
      </label>
      <div className="field"><Head as="label" title={t("habit.minVersion")} help={t("h.hb.minVersion")} />
        <input type="text" aria-label={t("habit.minVersion")} maxLength={120} value={h.minVersion} onChange={(e) => setH({ ...h, minVersion: e.target.value })} />
      </div>

      <div className="field"><Head as="label" title={t("hb.type")} help={t("h.hb.type")} />
        <select aria-label={t("hb.type")} value={m.type} onChange={(e) => setH({ ...h, measure: e.target.value === "status" ? undefined : defaultMeasure(e.target.value as MeasureType, lang) })}>
          {MEASURE_TYPES.map((k) => <option key={k} value={k}>{t(`hb.type.${k}` as MessageKey)}</option>)}
        </select>
      </div>
      {["count", "slider", "drum"].includes(m.type) && (
        <>
          <div className="field"><Head as="label" title={t("hb.unit")} help={t("h.hb.unit")} />
            <input type="text" aria-label={t("hb.unit")} list="hb-units" maxLength={20} value={m.unit ?? ""} onChange={(e) => setM({ unit: e.target.value })} />
            <datalist id="hb-units">{UNITS[lang].map((u) => <option key={u} value={u} />)}</datalist>
          </div>
          <div className="field"><Head as="label" title={t("hb.limits")} help={t("h.hb.range")} />
            <div className="fields three">{numField("min", t("hb.min"))}{numField("max", t("hb.max"))}{numField("step", t("hb.step"))}</div>
          </div>
          {numField("target", t("hb.target"), t("h.hb.target"))}
        </>
      )}
      {m.type === "scale" && (
        <div className="field"><Head as="label" title={t("hb.scaleMax")} help={t("h.hb.scaleMax")} />
          <select aria-label={t("hb.scaleMax")} value={m.max ?? 5} onChange={(e) => setM({ max: Number(e.target.value) })}>
            {[3, 4, 5, 7, 10].map((n) => <option key={n} value={n}>1–{n}</option>)}
          </select>
        </div>
      )}
      {m.type === "choice" && (
        <div className="field"><Head as="label" title={t("habit.fieldOptions")} help={t("h.hb.options")} />
          <input type="text" aria-label={t("habit.fieldOptions")} maxLength={300} value={(m.options ?? []).join(", ")} onChange={(e) => setM({ options: e.target.value.split(",").map((o) => o.trim()).filter(Boolean) })} />
        </div>
      )}

      <span className="sub-h">{t("hb.preview")}</span>
      <div className="preview"><HabitMarker habit={{ ...h, title: h.title || t("habit.name") }} row={preview} onChange={setPreview} /></div>

      <div className="pill-row">
        <button type="button" className="primary compact" disabled={!h.title.trim() || !changed} onClick={() => onSave({ ...h, title: h.title.trim(), minVersion: h.minVersion.trim() })}>{t("common.save")}</button>
        {onDelete && <button type="button" className="danger compact" onClick={() => void ask({ title: t("hb.deleteQ", { h: habit.title || t("habit.name") }), text: t("hb.deleteText"), yes: t("common.delete") }).then((ok) => { if (ok) onDelete(); })}>{t("common.delete")}</button>}
      </div>
    </div>
  );
}
