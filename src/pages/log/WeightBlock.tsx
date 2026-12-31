import { Answers } from "../../components/Answers";
import { Card } from "../../components/Card";
import { ScaleButton } from "../../components/ScaleButton";
import { WeightPicker } from "../../components/WeightPicker";
import { useI18n } from "../../i18n";
import type { DayFormState } from "../../lib/dayForm";
import { fmtKg, num } from "../../lib/format";
import { type FormProps, nowHm, okChip, todoChip } from "./common";

export function WeightBlock({ f, setF, set, isToday, prev, needed }: FormProps & { isToday: boolean; /** The last weight before this day. */ prev: number | null; /** This day has to have one. */ needed: boolean }) {
  const { t, lang } = useI18n();
  /** Confirms the weight; for today's entry also notes the time of the weigh-in. */
  const weighed = (p: DayFormState, weight: string): DayFormState => ({ ...p, weight, weightChoice: "yes", weightTime: p.weightTime || (isToday ? nowHm() : "") });
  return (
    <Card id="day-weight" icon="weight" title={t("form.weight")}
      status={f.weightChoice === "yes" ? okChip(`${fmtKg(num(f.weight), lang)} ${t("common.kg")}`) : f.weightChoice === "no" ? okChip(t("form.noWeightChosen")) : needed ? todoChip(t("form.required")) : undefined}>
      <div className={"weight-box" + (f.weightChoice === "yes" ? "" : " pending")}>
        <WeightPicker value={f.weight} onChange={(v) => setF((p) => weighed(p, v))} />
        <div className="weight-side">
          {f.weightChoice === "pending" ? (
            <div className="pill-row">
              {prev != null && <button type="button" className="primary compact" onClick={() => setF((p) => weighed(p, p.weight || String(prev)))}>{t("form.weightSame")} {fmtKg(num(f.weight) ?? prev, lang)}</button>}
              <button type="button" className="pill" onClick={() => set("weightChoice", "no")}>{t("form.weightRemove")}</button>
            </div>
          ) : (
            <div className="pill-row">
              {f.weightChoice === "yes"
                ? <button type="button" className="pill" onClick={() => set("weightChoice", "no")}>{t("form.weightRemove")}</button>
                : <button type="button" className="pill" onClick={() => setF((p) => weighed(p, p.weight))}>{t("form.weighAfterAll")}</button>}
            </div>
          )}
          <ScaleButton onWeight={(kg) => setF((p) => weighed(p, String(kg)))} />
          <Answers label={t("form.weightCond")} value={f.weightCond} items={[{ v: "morning", text: t("form.cond.morning") }, { v: "other", text: t("form.cond.other") }]} onPick={(v) => set("weightCond", v as DayFormState["weightCond"])} />
        </div>
      </div>
    </Card>
  );
}
