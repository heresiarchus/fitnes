import type { MessageKey, TFn } from "../i18n";
import { type Block, habitField, NEVER_ASKED, useOf } from "../lib/layout";
import type { FieldId, FieldRule, Lang, Settings } from "../lib/types";
import { WEEK, weekday } from "./WeekDays";

export const fieldTitle = (s: Settings, id: FieldId, t: TFn) => (id.startsWith("habit:") ? s.habits.find((h) => habitField(h) === id)?.title || t("habit.name") : t(`lay.f.${id}` as MessageKey));
export const blockTitle = (b: Block, t: TFn) => b.title ?? t(`lay.b.${b.id}` as MessageKey);
/** What a field can be: a field nobody has to answer is only shown or hidden. */
export const usesOf = (id: FieldId): readonly NonNullable<FieldRule["use"]>[] => (NEVER_ASKED.has(id) ? ["opt", "off"] : ["req", "opt", "off"]);
/** The choice as a button says it. */
export const useName = (id: FieldId, use: NonNullable<FieldRule["use"]>, t: TFn) => t(use === "opt" && NEVER_ASKED.has(id) ? "lay.show" : `lay.${use}`);

/** "обов'язково · пн, чт", "за бажанням", "сховано": the field's rule in a few words. */
export function ruleText(s: Settings, id: FieldId, t: TFn, lang: Lang): string {
  const use = useOf(s, id), r = s.layout?.[id];
  if (use === "off") return t("lay.off");
  if (use === "opt") return t(NEVER_ASKED.has(id) ? "lay.shown" : "lay.opt");
  const when = r?.types?.length ? r.types.map((k) => t(`ctx.dayType.${k}` as MessageKey)).join(", ") : r?.days?.length ? WEEK.filter((d) => r.days!.includes(d)).map((d) => weekday(d, lang)).join(", ") : "";
  return t("lay.req") + (when ? ` · ${when}` : "");
}
