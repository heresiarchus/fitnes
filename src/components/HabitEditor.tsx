import { useState } from "react";
import { type MessageKey, useI18n } from "../i18n";
import { rowFromMark, type HabitRow } from "../lib/dayForm";
import { defaultMeasure, isHabit, isPlain } from "../lib/habits";
import { num } from "../lib/format";
import type { Habit, HabitMeasure, Lang, MeasureType } from "../lib/types";
import { iso } from "../lib/date";
import { MEASURE_TYPES } from "../lib/types";
import { artOf } from "./Art";
import { ArtPick } from "./ArtPick";
import { ask } from "./Ask";
import { Head } from "./Head";
import { HabitMarker } from "./HabitMarker";
import { WeekDays } from "./WeekDays";

const UNITS: Record<Lang, string[]> = {
  uk: ["раз", "хв", "год", "км", "м", "кроків", "склянок", "мл", "г", "кг", "сторінок", "підходів"],
  en: ["times", "min", "h", "km", "m", "steps", "glasses", "ml", "g", "kg", "pages", "sets"],
};

interface Props {
  habit: Habit;
  onSave: (h: Habit) => void;
  onDelete?: () => void;
  /** A new one that isn't saved anywhere yet can be dropped. */
  onCancel?: () => void;
  /** Where it can be asked. Given on the page that also decides whether it is asked at all, so the on/off switch isn't shown there. */
  blocks?: { id: string; title: string }[];
}

/** Outside the habits the answers are listed from the most common question; "done / rest" is the last. */
const OWN_TYPES: MeasureType[] = ["text", "yesno", "choice", "multi", "count", "slider", "drum", "scale", "time", "span", "status"];

/** Builder of a habit or an own field: its name, the kind of answer with a unit, limits and a goal, its tile and reminder, and a live preview. */
export function HabitEditor({ habit, onSave, onDelete, onCancel, blocks }: Props) {
  const { t, lang } = useI18n();
  const [h, setH] = useState<Habit>(habit);
  const [preview, setPreview] = useState<HabitRow>(rowFromMark(undefined));
  const m: HabitMeasure = h.measure ?? { type: "status" };
  const setM = (patch: Partial<HabitMeasure>) => setH((x) => ({ ...x, measure: { ...m, ...patch } }));
  const numField = (key: "min" | "max" | "step" | "target", label: string, help?: string) => (
    <div className="field"><Head as="label" title={label} help={help} />
      <Typed key={m.type} mode="decimal" label={label} value={m[key] == null ? "" : String(m[key])} onChange={(v) => setM({ [key]: num(v) ?? undefined })} />
    </div>
  );
  const changed = JSON.stringify(h) !== JSON.stringify(habit), plain = isPlain(h);
  const lists = m.type === "choice" || m.type === "multi";
  const ready = !!h.title.trim() && (!lists || !!m.options?.length);
  const drop = async () => { if (await ask({ title: t(plain ? "own.deleteQ" : "hb.deleteQ", { h: habit.title || t("habit.name") }), text: t(plain ? "own.deleteText" : "hb.deleteText"), yes: t("common.delete") })) onDelete!(); };

  return (
    <div className="habit-edit">
      {!blocks && <div className="seg full" role="radiogroup" aria-label={h.title}>
        <button type="button" role="radio" aria-checked={h.enabled} className={h.enabled ? "on" : ""} onClick={() => setH({ ...h, enabled: true, activeFrom: h.activeFrom ?? iso(new Date()) })}>{t("habit.on")}</button>
        <button type="button" role="radio" aria-checked={!h.enabled} className={!h.enabled ? "on" : ""} onClick={() => setH({ ...h, enabled: false })}>{t("habit.off")}</button>
      </div>}
      <label className="field"><span>{t("habit.name")}</span>
        <input type="text" maxLength={80} value={h.title} placeholder={plain ? t("own.namePh") : undefined} onChange={(e) => setH({ ...h, title: e.target.value })} />
      </label>
      <ArtPick value={artOf(h)} onChange={(art) => setH({ ...h, art: art === artOf({ block: h.block }) ? undefined : art })} />
      {!plain && <div className="field"><Head as="label" title={t("habit.minVersion")} help={t("h.hb.minVersion")} />
        <input type="text" aria-label={t("habit.minVersion")} maxLength={120} value={h.minVersion} onChange={(e) => setH({ ...h, minVersion: e.target.value })} />
      </div>}

      <div className="field"><Head as="label" title={t("hb.type")} help={t("h.hb.type")} />
        <select aria-label={t("hb.type")} value={m.type} onChange={(e) => setH({ ...h, measure: e.target.value === "status" ? undefined : defaultMeasure(e.target.value as MeasureType, lang) })}>
          {(isHabit(h) ? MEASURE_TYPES : OWN_TYPES).map((k) => <option key={k} value={k}>{t(`hb.type.${k}` as MessageKey)}</option>)}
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
          {m.target != null && (
            <div className="seg full" role="radiogroup" aria-label={t("hb.target")}>
              {([undefined, true] as const).map((x) => <button key={String(x)} type="button" role="radio" aria-checked={m.atMost === x} className={m.atMost === x ? "on" : ""} onClick={() => setM({ atMost: x })}>{t(x ? "own.atMost" : "own.atLeast")}</button>)}
            </div>
          )}
        </>
      )}
      {m.type === "scale" && (
        <div className="field"><Head as="label" title={t("hb.scaleMax")} help={t("h.hb.scaleMax")} />
          <select aria-label={t("hb.scaleMax")} value={m.max ?? 5} onChange={(e) => setM({ max: Number(e.target.value) })}>
            {[3, 4, 5, 7, 10].map((n) => <option key={n} value={n}>1–{n}</option>)}
          </select>
        </div>
      )}
      {lists && (
        <div className="field"><Head as="label" title={t("habit.fieldOptions")} help={t("h.hb.options")} />
          <Typed key={m.type} max={600} placeholder={t("own.optionsPh")} label={t("habit.fieldOptions")} value={(m.options ?? []).join(", ")} onChange={(v) => setM({ options: [...new Set(v.split(",").map((o) => o.trim()).filter(Boolean))] })} />
        </div>
      )}

      {blocks && blocks.length > 1 && (
        <label className="field"><span>{t("own.block")}</span>
          <select value={h.block ?? "habits"} onChange={(e) => setH({ ...h, block: e.target.value === "habits" ? undefined : e.target.value })}>
            {blocks.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}
          </select>
        </label>
      )}
      <div className="checks">
        <label><input type="checkbox" checked={!!h.tile} onChange={() => setH({ ...h, tile: h.tile ? undefined : true })} /> {t("own.tile")}</label>
        <label><input type="checkbox" checked={!!h.ping} onChange={() => setH({ ...h, ping: h.ping ? undefined : { time: "20:00" } })} /> {t("own.ping")}</label>
      </div>
      {h.ping && (
        <div className="field">
          <input type="time" aria-label={t("own.ping")} value={h.ping.time} onChange={(e) => e.target.value && setH({ ...h, ping: { ...h.ping, time: e.target.value } })} />
          <WeekDays on={h.ping.days} onToggle={(d) => { const days = h.ping!.days ?? []; setH({ ...h, ping: { ...h.ping!, days: days.includes(d) ? days.filter((x) => x !== d) : [...days, d] } }); }} />
          <small className="lay-note">{t("own.pingNote")}</small>
        </div>
      )}

      <span className="sub-h">{t("hb.preview")}</span>
      <div className="preview"><HabitMarker habit={{ ...h, title: h.title || t("habit.name") }} row={preview} onChange={setPreview} /></div>

      <div className="pill-row">
        <button type="button" className="primary compact" disabled={!ready || !changed} onClick={() => onSave({ ...h, title: h.title.trim(), minVersion: h.minVersion.trim() })}>{t("common.save")}</button>
        {onCancel && <button type="button" className="compact" onClick={onCancel}>{t("common.cancel")}</button>}
        {onDelete && <button type="button" className="danger compact" onClick={() => void drop()}>{t("common.delete")}</button>}
      </div>
    </div>
  );
}

/** Keeps the text as it is being typed: "0," on the way to "0,5" and a comma before the next option mean nothing yet, but must not vanish. */
function Typed({ value, onChange, label, mode, max, placeholder }: { value: string; onChange: (v: string) => void; label: string; mode?: "decimal"; max?: number; placeholder?: string }) {
  const [text, setText] = useState(value);
  return <input type="text" inputMode={mode} aria-label={label} maxLength={max} placeholder={placeholder} value={text} onChange={(e) => { setText(e.target.value); onChange(e.target.value); }} />;
}
