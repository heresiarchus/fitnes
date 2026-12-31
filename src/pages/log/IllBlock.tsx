import { ask } from "../../components/Ask";
import { Card } from "../../components/Card";
import { Stepper } from "../../components/Stepper";
import { type MessageKey, useI18n } from "../../i18n";
import { type DayFormState, emptySickBp, emptyTemp, sickBpOf, tempOf } from "../../lib/dayForm";
import { byTime } from "../../lib/illness";
import { type Symptom, SYMPTOMS } from "../../lib/types";
import { type FormProps, nowHm } from "./common";

/** Whether anything about the illness is written down. */
export const hasIll = (f: DayFormState) => f.temps.length > 0 || f.sickBps.length > 0 || !!tempOf(f.tempNew) || !!sickBpOf(f.bpNew) || f.symptoms.length > 0 || !!f.symptomsOther.trim();

/** An illness: temperature and blood pressure through the day, symptoms. */
export function IllBlock({ f, setF, set, isToday }: FormProps & { isToday: boolean }) {
  const { t, lang } = useI18n();
  const toggleSymptom = (x: Symptom) => setF((p) => ({ ...p, symptoms: p.symptoms.includes(x) ? p.symptoms.filter((y) => y !== x) : [...p.symptoms, x] }));
  /** Notes the time of a reading taken today, unless one is already set. */
  const stamp = (time: string) => time || (isToday ? nowHm() : "");
  /** Adds the typed reading to the day's list, timed now (for today) unless a time was set. */
  function addTemp() {
    setF((p) => {
      const r = { ...p.tempNew, time: stamp(p.tempNew.time) };
      return tempOf(r) ? { ...p, temps: [...p.temps, r].sort(byTime), tempNew: emptyTemp() } : p;
    });
  }
  function addSickBp() {
    setF((p) => {
      const r = { ...p.bpNew, time: stamp(p.bpNew.time) };
      return sickBpOf(r) ? { ...p, sickBps: [...p.sickBps, r].sort(byTime), bpNew: emptySickBp() } : p;
    });
  }
  const dropReading = async (k: "temps" | "sickBps", i: number, what: string) => {
    if (await ask({ title: t("ill.removeConfirm"), text: what, yes: t("common.delete") })) setF((p) => ({ ...p, [k]: p[k].filter((_, j) => j !== i) }));
  };
  const lastTemp = tempOf(f.temps[f.temps.length - 1] ?? emptyTemp());
  const lastSickBp = f.sickBps.length ? sickBpOf(f.sickBps[f.sickBps.length - 1]) : null;
  const dec = (v: string) => (lang === "uk" ? v.replace(".", ",") : v);

  return (
    <Card icon="ill" title={t("ill.title")} sub={t("ill.sub")}>
      <span className="sub-h">{t("ill.temp")}</span>
      {f.temps.length > 0 && (
        <ul className="readings">
          {f.temps.map((r, i) => (
            <li key={`${i}-${r.time}-${r.value}`}>
              <span>{r.time || "—"}</span><b>{dec(r.value)} °C</b>
              <button type="button" className="link" aria-label={t("common.delete")} onClick={() => dropReading("temps", i, `${r.time ? r.time + " · " : ""}${dec(r.value)} °C`)}>✕</button>
            </li>
          ))}
        </ul>
      )}
      <Stepper value={f.tempNew.value} onChange={(v) => setF((p) => ({ ...p, tempNew: { value: v, time: stamp(p.tempNew.time) } }))}
        step={0.1} min={34} max={42} start={lastTemp?.value ?? 36.6} decimals={1} inputMode="decimal" label={t("ill.temp")} />
      <div className="ill-add">
        <label className="field"><span>{t("ill.time")}</span><input type="time" value={f.tempNew.time} onChange={(e) => setF((p) => ({ ...p, tempNew: { ...p.tempNew, time: e.target.value } }))} /></label>
        <button type="button" className="primary compact" disabled={!tempOf(f.tempNew)} onClick={addTemp}>{t("ill.add")}</button>
      </div>
      <span className="sub-h">{t("ill.bp")}</span>
      {f.sickBps.length > 0 && (
        <ul className="readings">
          {f.sickBps.map((r, i) => (
            <li key={`${i}-${r.time}-${r.sys}-${r.dia}-${r.pulse}`}>
              <span>{r.time || "—"}</span>
              <b>{r.sys || "—"}/{r.dia || "—"}{r.pulse && <small> · {t("form.bpPulse").toLowerCase()} {r.pulse}</small>}</b>
              <button type="button" className="link" aria-label={t("common.delete")} onClick={() => dropReading("sickBps", i, `${r.time ? r.time + " · " : ""}${r.sys || "—"}/${r.dia || "—"}`)}>✕</button>
            </li>
          ))}
        </ul>
      )}
      <div className="ex-steps">
        {(["sys", "dia", "pulse"] as const).map((k) => (
          <div key={k}><span>{t(k === "sys" ? "form.bpSys" : k === "dia" ? "form.bpDia" : "form.bpPulse")}</span>
            <Stepper value={f.bpNew[k]} onChange={(v) => setF((p) => ({ ...p, bpNew: { ...p.bpNew, [k]: v, time: stamp(p.bpNew.time) } }))} step={1}
              min={k === "sys" ? 60 : 30} max={k === "sys" ? 260 : k === "dia" ? 180 : 220}
              start={lastSickBp?.[k] ?? (k === "sys" ? 120 : k === "dia" ? 80 : 70)}
              label={`${t("ill.bp")}: ${t(k === "sys" ? "form.bpSys" : k === "dia" ? "form.bpDia" : "form.bpPulse")}`} />
          </div>
        ))}
      </div>
      <div className="ill-add">
        <label className="field"><span>{t("ill.time")}</span><input type="time" value={f.bpNew.time} onChange={(e) => setF((p) => ({ ...p, bpNew: { ...p.bpNew, time: e.target.value } }))} /></label>
        <button type="button" className="primary compact" disabled={!sickBpOf(f.bpNew)} onClick={addSickBp}>{t("ill.add")}</button>
      </div>
      <span className="sub-h">{t("ill.symptoms")}</span>
      <div className="checks">
        {SYMPTOMS.map((x) => (
          <label key={x}><input type="checkbox" checked={f.symptoms.includes(x)} onChange={() => toggleSymptom(x)} /> {t(`ill.sym.${x}` as MessageKey)}</label>
        ))}
      </div>
      <label className="field"><span>{t("ill.other")}</span>
        <input type="text" maxLength={200} value={f.symptomsOther} placeholder={t("ill.otherPh")} onChange={(e) => set("symptomsOther", e.target.value)} />
      </label>
    </Card>
  );
}
