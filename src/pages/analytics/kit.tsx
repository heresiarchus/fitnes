import type { ReactElement, ReactNode } from "react";
import type { MessageKey, TFn } from "../../i18n";
import { diffMeans, lagged, linkStrength, type MetricId, series, spearman, type Vals } from "../../lib/analytics";
import { addDays, iso, parseIso } from "../../lib/date";
import type { DaysMap, Settings } from "../../lib/types";
import { type Bag, Row } from "./rows";

/** What the sections of every area are made of. */
export interface Kit {
  t: TFn; lang: "uk" | "en"; loc: string; days: DaysMap; settings: Settings;
  /** The days of the chosen period, and all days with a record. */
  dates: string[]; all: string[];
  /** A metric on the days of the period. */
  v: (m: MetricId) => Vals;
  /** A date with its year. */
  dl: (d: string) => string;
  few: (have: number, need: number) => string;
  /** The day k days later. */
  next: (d: string, k?: number) => string;
  link: (b: Bag, title: string, r: ReturnType<typeof spearman>, up: MessageKey, down: MessageKey) => ReactNode;
  corr: (b: Bag, title: string, a: MetricId, c: MetricId, lag: number, up: MessageKey, down: MessageKey) => ReactNode;
  diff: (b: Bag, title: string, a: number[], c: number[], unit: string, f: (x: number) => string, more: MessageKey, less: MessageKey) => ReactNode;
}
/** The sections of an area by their place in its layout: the key of each is its name there. */
export type Sections = ReactElement[];

export function makeKit({ t, lang, days, settings, dates, all }: Pick<Kit, "t" | "lang" | "days" | "settings" | "dates" | "all">): Kit {
  const loc = lang === "uk" ? "uk-UA" : "en-GB";
  const v = (m: MetricId) => series(days, m, dates);
  const dl = (d: string) => parseIso(d).toLocaleDateString(loc, { day: "numeric", month: "short", year: "numeric" });
  const few = (have: number, need: number) => t("more.few", { have, need });

  // —— Links between metrics, worded for people. Only links that hold get a row; the rest go into one line. ——
  const link = (b: Bag, title: string, r: ReturnType<typeof spearman>, up: MessageKey, down: MessageKey) => {
    if (!r) { b.few.push(title); return null; }
    const s = linkStrength(r.rho);
    if (!r.sure || s === "none") { b.none.push(title); return null; }
    return <Row key={title} label={title} value={`${t(`more.str.${s}` as MessageKey)}: ${t(r.rho > 0 ? up : down)}`} sub={t("more.linkSub", { n: r.n })} />;
  };
  const corr = (b: Bag, title: string, a: MetricId, c: MetricId, lag: number, up: MessageKey, down: MessageKey) => {
    const [x, y] = lagged(days, dates, a, c, lag);
    return link(b, title, spearman(x, y), up, down);
  };
  const diff = (b: Bag, title: string, a: number[], c: number[], unit: string, f: (x: number) => string, more: MessageKey, less: MessageKey) => {
    const r = diffMeans(a, c);
    if (!r) { b.few.push(title); return null; }
    if (!r.sure) { b.none.push(title); return null; }
    return <Row key={title} label={title} value={`${t(r.diff > 0 ? more : less, { v: `${f(Math.abs(r.diff))} ${unit}` })}`} sub={t("more.diffSub", { lo: f(r.lo), hi: f(r.hi), unit })} />;
  };
  const next = (d: string, k = 1) => iso(addDays(parseIso(d), k));
  return { t, lang, loc, days, settings, dates, all, v, dl, few, next, link, corr, diff };
}
