import { Card } from "../../components/Card";
import { Stepper } from "../../components/Stepper";
import { type MessageKey, useI18n } from "../../i18n";
import { previousBp } from "../../lib/stats";
import { BP_SLOTS, type BpSlot, type DaysMap } from "../../lib/types";
import { type FormProps, okChip, todoChip } from "./common";

type Props = Pick<FormProps, "f" | "setF"> & { date: string; days: DaysMap; slots: BpSlot[]; open: boolean; /** Asked on this day and still without an answer. */ missing: boolean };

export function BpBlock({ f, setF, date, days, slots, open, missing }: Props) {
  const { t } = useI18n();
  const lastBp = previousBp(days, date);
  const bpCount = BP_SLOTS.filter((sl) => f.bp[sl].sys && f.bp[sl].dia).length;
  const setBp = (slot: BpSlot, k: "sys" | "dia" | "pulse", v: string) => setF((p) => ({ ...p, bp: { ...p.bp, [slot]: { ...p.bp[slot], [k]: v } } }));
  return (
    <Card icon="heart" title={t("form.bp")} fold open={open} status={missing ? todoChip(t("form.required")) : bpCount ? okChip(String(bpCount)) : undefined}>
      <div className="bp-list">
        {slots.map((slot) => {
          const label = t(`form.bp.${slot}` as MessageKey);
          const r = f.bp[slot];
          const prev = lastBp?.[slot] ?? lastBp?.m1 ?? lastBp?.e1;
          return (
            <div className="bp-card" key={slot}>
              <b>{label}</b>
              <div className="ex-steps">
                <div><span>{t("form.bpSys")}</span><Stepper value={r.sys} onChange={(v) => setBp(slot, "sys", v)} step={1} min={60} max={260} start={prev?.sys ?? 120} label={`${label}: ${t("form.bpSys")}`} /></div>
                <div><span>{t("form.bpDia")}</span><Stepper value={r.dia} onChange={(v) => setBp(slot, "dia", v)} step={1} min={30} max={180} start={prev?.dia ?? 80} label={`${label}: ${t("form.bpDia")}`} /></div>
                <div><span>{t("form.bpPulse")}</span><Stepper value={r.pulse} onChange={(v) => setBp(slot, "pulse", v)} step={1} min={30} max={220} start={prev?.pulse ?? 70} label={`${label}: ${t("form.bpPulse")}`} /></div>
              </div>
            </div>
          );
        })}
      </div>
      <p className="status" style={{ margin: 0 }}>{t("form.bpHint")}</p>
    </Card>
  );
}
