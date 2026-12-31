import type { MessageKey, TFn } from "../../i18n";
import type { MetricId } from "../../lib/analytics";
import { iso } from "../../lib/date";
import type { Span } from "../../lib/periods";
import type { DayEntry } from "../../lib/types";

export type PageId = "steps" | "active" | "weight" | "sleep" | "pulse" | "bp" | "feel";
export const PAGE_IDS: PageId[] = ["steps", "active", "weight", "sleep", "pulse", "bp", "feel"];
export type Area = "move" | "weight" | "sleep" | "health";
export const AREAS: Area[] = ["move", "weight", "sleep", "health"];
/** Metrics on each analytics area page, in the order of its switch. */
export const AREA_METRICS: Record<Area, PageId[]> = { move: ["steps", "active"], weight: ["weight"], sleep: ["sleep"], health: ["bp", "pulse", "feel"] };

export interface PeriodState { span: Span; offset: number; custom: { from: string; to: string } }
// Three months by default: enough days for the links below the chart (they need 21+).
export const initialPeriod = (): PeriodState => ({ span: "quarter", offset: 0, custom: { from: iso(new Date(Date.now() - 29 * 864e5)), to: iso(new Date()) } });

interface Cfg { metric: MetricId; second?: MetricId; kind: "bar" | "line"; agg: "sum" | "mean"; up: boolean; area: Area; unit: MessageKey; zero: boolean }
export const CFG: Record<PageId, Cfg> = {
  steps: { metric: "steps", kind: "bar", agg: "sum", up: true, area: "move", unit: "an.u.steps", zero: true },
  active: { metric: "active", kind: "bar", agg: "sum", up: true, area: "move", unit: "an.u.min", zero: true },
  weight: { metric: "weight", kind: "line", agg: "mean", up: false, area: "weight", unit: "an.u.kg", zero: false },
  sleep: { metric: "sleep", kind: "bar", agg: "mean", up: true, area: "sleep", unit: "an.u.h", zero: true },
  pulse: { metric: "pulse", kind: "line", agg: "mean", up: false, area: "health", unit: "an.u.bpm", zero: false },
  bp: { metric: "bpSys", second: "bpDia", kind: "line", agg: "mean", up: false, area: "health", unit: "an.u.mmhg", zero: false },
  feel: { metric: "feel", kind: "line", agg: "mean", up: true, area: "health", unit: "an.u.of5", zero: false },
};

/** Days with something worth a star on the chart: illness, pain, warning signs, pressure episodes, a bad night. */
export const hasEvent = (d: DayEntry | undefined) =>
  !!d && (!!d.ill || !!d.flags?.length || Object.values(d.pain ?? {}).some((p) => (p ?? 0) > 0) || !!d.bpEpisodes?.length || !!d.nightEpisode);

/** What exactly happened that day, for the star's explanation. */
export function eventText(t: TFn, d: DayEntry | undefined): string {
  if (!d) return "";
  const parts: string[] = [];
  if (d.ill) parts.push(t("ev.ill"));
  d.flags?.forEach((f) => parts.push(t(`flag.${f}` as MessageKey)));
  const pain = Math.max(0, ...Object.values(d.pain ?? {}).map((p) => p ?? 0));
  if (pain > 0) parts.push(t("ev.pain", { n: pain }));
  if (d.bpEpisodes?.length) parts.push(t("ev.bp"));
  if (d.nightEpisode) parts.push(t("ev.night"));
  return parts.join(", ");
}
