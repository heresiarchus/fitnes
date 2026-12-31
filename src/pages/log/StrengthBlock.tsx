import type { Dispatch, SetStateAction } from "react";
import { Card } from "../../components/Card";
import { Stepper } from "../../components/Stepper";
import { type MessageKey, useI18n } from "../../i18n";
import { ddmm } from "../../lib/date";
import type { SetRow } from "../../lib/dayForm";
import { lastStrengthFor, previousWorkout } from "../../lib/stats";
import { type DaysMap, EXERCISES } from "../../lib/types";
import { type FormProps, okChip, todoChip } from "./common";

interface Props extends FormProps {
  date: string;
  days: DaysMap;
  /** Asked on this day; still without an answer. */
  asked: boolean;
  missing: boolean;
  /** The exercise whose steppers are open: one at a time. */
  open: string | null;
  setOpen: Dispatch<SetStateAction<string | null>>;
}

export function StrengthBlock({ f, setF, set, date, days, asked, missing, open, setOpen }: Props) {
  const { t, lang } = useI18n();
  const lastWorkout = previousWorkout(days, date);
  const strengthDone = EXERCISES.filter((id) => f.ex[id].reps).length + f.custom.filter((c) => c.reps).length;
  const setEx = (id: string, k: keyof SetRow, v: string) => setF((p) => ({ ...p, ex: { ...p.ex, [id]: { ...p.ex[id], [k]: v } } }));
  const setCustom = (i: number, k: "name" | keyof SetRow, v: string) => setF((p) => ({ ...p, custom: p.custom.map((x, j) => (j === i ? { ...x, [k]: v } : x)) }));
  /** "2×15 · 7,5 кг" */
  const summary = (sets: string, reps: string, kg: string) =>
    reps ? `${sets || 1}×${reps}${kg ? ` · ${lang === "uk" ? kg.replace(".", ",") : kg} ${t("common.kg")}` : ""}` : "";

  function repeatWorkout() {
    if (!lastWorkout?.strength) return;
    setF((p) => {
      const ex = { ...p.ex };
      const custom = [...p.custom];
      for (const it of lastWorkout.strength!) {
        const row = { sets: String(it.sets), reps: String(it.reps), kg: it.kg == null ? "" : String(it.kg) };
        if (it.id && it.id in ex) { if (!ex[it.id].reps) ex[it.id] = row; }
        else if (it.name && !custom.some((c) => c.name.trim() === it.name)) custom.push({ key: Date.now() + custom.length, name: it.name, ...row });
      }
      return { ...p, ex, custom };
    });
  }

  return (
    <Card icon="strength" title={t("form.strength")} fold open={strengthDone > 0 || asked} status={strengthDone ? okChip(String(strengthDone)) : missing ? todoChip(t("form.required")) : undefined}>
      {lastWorkout && (
        <div className="pill-row"><button type="button" className="pill" onClick={repeatWorkout}>↻ {t("form.repeatWorkout", { d: ddmm(lastWorkout.date) })}</button></div>
      )}
      <div className="ex-list">
        {EXERCISES.map((id) => {
          const name = t(`ex.${id}` as MessageKey);
          const hint = t(`ex.${id}.hint` as MessageKey);
          const last = lastStrengthFor(days, id, date);
          const row = f.ex[id];
          const now = summary(row.sets, row.reps, row.kg);
          const before = last ? summary(String(last.sets), String(last.reps), last.kg == null ? "" : String(last.kg)) : "";
          return (
            <details className={"ex-card" + (row.reps ? " done" : "")} key={id} open={open === id} onToggle={(e) => { const o = (e.target as HTMLDetailsElement).open; setOpen((cur) => (o ? id : cur === id ? null : cur)); }}>
              <summary>
                <span className="ex-name"><b>{name}</b>{hint && <small>{hint}</small>}</span>
                <span className={"ex-sum" + (now ? " set" : "")}>{now || before || "+"}</span>
              </summary>
              <div className="ex-steps">
                <div><span>{t("form.sets")}</span><Stepper value={row.sets} onChange={(v) => setEx(id, "sets", v)} step={1} max={10} start={last?.sets} label={`${name}: ${t("form.sets")}`} /></div>
                <div><span>{t("form.reps")}</span><Stepper value={row.reps} onChange={(v) => setEx(id, "reps", v)} step={1} max={200} start={last?.reps} label={`${name}: ${t("form.reps")}`} /></div>
                <div><span>{t("form.kg")}</span><Stepper value={row.kg} onChange={(v) => setEx(id, "kg", v)} step={0.5} max={200} decimals={1} inputMode="decimal" start={last?.kg} label={`${name}: ${t("form.kg")}`} /></div>
              </div>
            </details>
          );
        })}
        {f.custom.map((c, i) => (
          <div className={"ex-card custom" + (c.reps ? " done" : "")} key={c.key}>
            <div className="ex-name"><input type="text" maxLength={60} placeholder={t("form.customName")} aria-label={t("form.customName")} value={c.name} onChange={(e) => setCustom(i, "name", e.target.value)} /></div>
            <div className="ex-steps">
              <div><span>{t("form.sets")}</span><Stepper value={c.sets} onChange={(v) => setCustom(i, "sets", v)} step={1} max={10} label={t("form.sets")} /></div>
              <div><span>{t("form.reps")}</span><Stepper value={c.reps} onChange={(v) => setCustom(i, "reps", v)} step={1} max={200} label={t("form.reps")} /></div>
              <div><span>{t("form.kg")}</span><Stepper value={c.kg} onChange={(v) => setCustom(i, "kg", v)} step={0.5} max={200} decimals={1} inputMode="decimal" label={t("form.kg")} /></div>
            </div>
          </div>
        ))}
      </div>
      <button type="button" className="link" onClick={() => set("custom", [...f.custom, { key: Date.now(), name: "", sets: "", reps: "", kg: "" }])}>{t("form.addCustom")}</button>
    </Card>
  );
}
