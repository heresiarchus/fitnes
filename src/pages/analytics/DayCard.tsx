import { useI18n } from "../../i18n";
import { VALUE } from "../../lib/analytics";
import { dayTitle } from "../../lib/date";
import { fmt, fmtInt, fmtKg } from "../../lib/format";
import { bpSummary } from "../../lib/stats";
import type { DayEntry } from "../../lib/types";
import { eventText, hasEvent } from "./metrics";

/** One day at a glance (tap a day in the calendar view). */
export function DayCard({ date, entry, lang, onOpen }: { date: string; entry: DayEntry | undefined; lang: "uk" | "en"; onOpen: () => void }) {
  const { t } = useI18n();
  const b = bpSummary(entry);
  const rows: [string, string | null][] = [
    [t("an.m.steps"), entry?.steps != null ? fmtInt(entry.steps, lang) : null],
    [t("an.m.active"), VALUE.active(entry) != null ? `${VALUE.active(entry)} ${t("an.u.min")}` : null],
    [t("an.m.weight"), VALUE.weight(entry) != null ? `${fmtKg(VALUE.weight(entry), lang)} ${t("an.u.kg")}` : null],
    [t("an.m.sleep"), entry?.sleepMin != null ? `${fmt(entry.sleepMin / 60, lang)} ${t("an.u.h")}` : null],
    [t("an.m.pulse"), entry?.restingHr != null ? `${entry.restingHr} ${t("an.u.bpm")}` : null],
    [t("an.m.bp"), b.morning || b.evening ? [b.morning, b.evening].filter(Boolean).map((x) => `${x!.sys}/${x!.dia}`).join(" · ") : null],
    [t("an.m.feel"), entry?.feel != null ? `${entry.feel} / 5` : null],
  ];
  const have = rows.filter((r) => r[1] != null);
  return (
    <div className="daycard">
      <b>{dayTitle(date, lang)}</b>
      {have.length ? <dl>{have.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl> : <p className="status" style={{ margin: 0 }}>{t("an.noDay")}</p>}
      {hasEvent(entry) && <small>★ {eventText(t, entry)}</small>}
      <button type="button" className="compact primary" onClick={onOpen}>{t("an.open.day")}</button>
    </div>
  );
}
