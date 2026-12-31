import { Fragment, type ReactNode } from "react";
import { Answers } from "../../components/Answers";
import { ask } from "../../components/Ask";
import { Card } from "../../components/Card";
import { ChipScale } from "../../components/ChipScale";
import { DiaryAdd, DiaryList } from "../../components/Diary";
import { type MessageKey, useI18n } from "../../i18n";
import { type DayFormState, emptySickBp, emptyTemp } from "../../lib/dayForm";
import { DAY_TYPES, type DiaryItem, type FieldId } from "../../lib/types";
import type { Chip, FormProps } from "./common";
import { hasIll } from "./IllBlock";
import { hasPain } from "./PainBlock";

interface Props extends FormProps {
  date: string;
  /** What the evening asks on this day, in the person's order. */
  fields: FieldId[];
  /** A question of the person's own; null for a built-in one. */
  own: (id: FieldId) => ReactNode;
  /** The diary of this day. */
  diary: DiaryItem[];
  open: boolean;
  status: Chip | undefined;
}

/** How the day went. Illness and pain open cards of their own under the form. */
export function EveningBlock({ f, setF, set, date, fields, own, diary, open, status }: Props) {
  const { t } = useI18n();
  // Unticking a block with something written in it asks first, then clears it.
  async function toggleIll() {
    if (f.ill && hasIll(f) && !(await ask({ title: t("ill.clearQ"), text: t("ill.clearText"), yes: t("form.clearYes") }))) return;
    setF((p) => (p.ill
      ? { ...p, ill: false, temps: [], tempNew: emptyTemp(), sickBps: [], bpNew: emptySickBp(), symptoms: [], symptomsOther: "" }
      : { ...p, ill: true }));
  }
  async function togglePain() {
    if (f.painOn && hasPain(f) && !(await ask({ title: t("pain.clearQ"), text: t("pain.clearText"), yes: t("form.clearYes") }))) return;
    setF((p) => (p.painOn
      ? { ...p, painOn: false, pain: { foot: "", back: "", shoulder: "" }, flags: [], nightEpisode: "", episodeNote: "" }
      : { ...p, painOn: true }));
  }

  const eveningField: Partial<Record<FieldId, ReactNode>> = {
    feel: <>
      <span className="sub-h">{t("form.feel")}</span>
      <ChipScale value={f.feel} onChange={(v) => set("feel", v)} values={[1, 2, 3, 4, 5]} label={t("form.feel")} clearable={false} />
      <div className="scale-ends"><span>{t("form.feel.1")}</span><span>{t("form.feel.5")}</span></div>
    </>,
    energyAm: <div className="field"><span>{t("ctx.energyAm")}</span><ChipScale value={f.energyAm} onChange={(v) => set("energyAm", v)} values={[1, 2, 3, 4, 5]} label={t("ctx.energyAm")} /></div>,
    energyPm: <div className="field"><span>{t("ctx.energyPm")}</span><ChipScale value={f.energyPm} onChange={(v) => set("energyPm", v)} values={[1, 2, 3, 4, 5]} label={t("ctx.energyPm")} /></div>,
    dayType: (
      <label className="field"><span>{t("ctx.dayType")}</span>
        <select value={f.dayType} onChange={(e) => set("dayType", e.target.value as DayFormState["dayType"])}>
          <option value="">{t("ctx.dayType.none")}</option>
          {DAY_TYPES.map((k) => <option key={k} value={k}>{t(`ctx.dayType.${k}` as MessageKey)}</option>)}
        </select>
      </label>
    ),
    partner: (
      <div className="field"><span>{t("ctx.partner")}</span>
        <Answers label={t("ctx.partner")} value={f.partnerHere} items={[{ v: "yes", text: t("ctx.yes") }, { v: "no", text: t("ctx.no") }]} onPick={(v) => set("partnerHere", f.partnerHere === v ? "" : v as "yes" | "no")} />
      </div>
    ),
    diary: <>
      <span className="sub-h">{t("diary.title")}</span>
      <DiaryList entries={diary} showDate={false} />
      <DiaryAdd date={date} compact />
    </>,
    note: (
      <label className="field"><span>{t("form.note")}</span>
        <textarea className="short" maxLength={1000} value={f.note} placeholder={t("form.notePh")} onChange={(e) => set("note", e.target.value)} />
      </label>
    ),
    ill: <div className="checks"><label><input type="checkbox" checked={f.ill} onChange={toggleIll} /> {t("ill.toggle")}</label></div>,
    pain: <div className="checks"><label><input type="checkbox" checked={f.painOn} onChange={togglePain} /> {t("form.body")}</label></div>,
  };

  return (
    <Card id="day-evening" icon="moon" title={t("day.evening")} fold open={open || !!f.feel || diary.length > 0 || f.ill || f.painOn} status={status}>
      {fields.map((id) => own(id) ?? <Fragment key={id}>{eveningField[id]}</Fragment>)}
    </Card>
  );
}
