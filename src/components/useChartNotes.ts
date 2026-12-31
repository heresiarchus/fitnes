import { useMemo } from "react";
import { type MessageKey, type TFn, useI18n } from "../i18n";
import type { Bucket, Grouping } from "../lib/analytics";
import { type ChartNote, chartNotes } from "../lib/chartNotes";
import { modeOf } from "../lib/modes";
import type { DaysMap, Settings } from "../lib/types";

/** Longer names of sets are cut: the caption is a reminder, not the whole story. */
const LONG = 16;
const short = (s: string) => (s.length > LONG ? `${s.slice(0, LONG - 1).trimEnd()}…` : s);
const text = (x: ChartNote, g: Grouping, t: TFn) =>
  x.mark === "mode" ? short(x.title ?? "") : x.mark === "ill" ? t("cn.ill") : g === "day" ? t(`cn.${x.mark}` as MessageKey, { n: x.n }) : t(`cn.${x.mark}N` as MessageKey, { n: x.n });

/** Captions for a chart of these days, in words. */
export function useChartNotes(days: DaysMap, settings: Settings, dates: string[], buckets: Bucket[], g: Grouping): { at: number[]; text: string }[] {
  const { t } = useI18n();
  // The dates and the buckets are made anew on every drawing, but only from these.
  const key = `${dates[0]}|${dates.at(-1)}|${buckets.map((b) => b.v ?? "").join()}`;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => chartNotes(days, settings, dates, buckets, g).map((x) => ({ at: x.at, text: text(x, g, t) })), [days, settings, g, key, t]);
}

/** What is known about one day, for the window over its bar: there every day says it, not only three. */
export function dayMarks(days: DaysMap, s: Settings, date: string, t: TFn): string {
  const d = days[date], on = modeOf(s, date, d);
  return [d?.ill && t("cn.ill"), d?.dayType && d.dayType !== "normal" && t(`cn.${d.dayType}` as MessageKey, { n: 1 }), on.mode && on.why !== "type" && on.mode.title].filter(Boolean).join(", ");
}
