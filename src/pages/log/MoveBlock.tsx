import { Answers } from "../../components/Answers";
import { Card } from "../../components/Card";
import { ChipScale } from "../../components/ChipScale";
import { Stepper } from "../../components/Stepper";
import { type MessageKey, useI18n } from "../../i18n";
import type { DayFormState } from "../../lib/dayForm";
import { CARDIO, type FormProps } from "./common";

const WALK_QUICK = [10, 15, 20, 30, 45, 60];

/** Steps, walks and cardio typed by hand, when the watch doesn't bring them. */
export function MoveBlock({ f, setF, set, steps, moves, cardioKind, setCardioKind }: FormProps & { steps: boolean; moves: boolean; /** The one picked in the list: "other" shows a field for its name. */ cardioKind: string; setCardioKind: (k: string) => void }) {
  const { t } = useI18n();
  function pickCardio(kind: string) {
    setCardioKind(kind);
    if (kind === "") setF((p) => ({ ...p, cardio: "", cardioWhat: "" }));
    else if (kind === "other") set("cardioWhat", "");
    else set("cardioWhat", t(`cardio.${kind}` as MessageKey));
  }
  return (
    <Card icon="move" title={t("form.cardioBlock")}>
      {steps && (
        <div className="field"><span>{t("form.steps")}</span>
          <Stepper value={f.steps} onChange={(v) => set("steps", v)} step={500} max={100000} label={t("form.steps")} />
        </div>
      )}
      {moves && (
        <>
          <div className="field"><span>{t("form.walk")}</span>
            <Stepper value={f.walk} onChange={(v) => set("walk", v)} step={5} max={600} label={t("form.walk")} />
          </div>
          <ChipScale value={f.walk} onChange={(v) => set("walk", v)} values={WALK_QUICK} label={t("form.walk")} />
          <Answers label={t("form.walkInt")} value={f.walkInt} items={[{ v: "light", text: t("form.pace.light") }, { v: "moderate", text: t("form.pace.moderate") }]} onPick={(v) => set("walkInt", f.walkInt === v ? "" : v as DayFormState["walkInt"])} />
          <div className="fields">
            <label className="field"><span>{t("form.cardioType")}</span>
              <select value={cardioKind} onChange={(e) => pickCardio(e.target.value)}>
                <option value="">{t("form.cardioNone")}</option>
                {CARDIO.map((k) => <option key={k} value={k}>{t(`cardio.${k}` as MessageKey)}</option>)}
                <option value="other">{t("cardio.other")}</option>
              </select>
            </label>
            {cardioKind !== "" && (
              <div className="field"><span>{t("form.cardioMin")}</span>
                <Stepper value={f.cardio} onChange={(v) => set("cardio", v)} step={5} max={600} label={t("form.cardio")} />
              </div>
            )}
            {cardioKind === "other" && (
              <label className="field"><span>{t("form.cardioWhat")}</span>
                <input type="text" maxLength={60} value={f.cardioWhat} placeholder={t("form.cardioOtherPh")} onChange={(e) => set("cardioWhat", e.target.value)} />
              </label>
            )}
          </div>
        </>
      )}
    </Card>
  );
}
