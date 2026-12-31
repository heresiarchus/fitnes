import type { TFn } from "../i18n";
import { unitFor } from "../i18n/plural";
import { type MetricId, present, type Vals, VALUE } from "./analytics";
import { addDays, iso, parseIso } from "./date";
import { clock, fmt, hmin } from "./format";
import { isPlain, isNumber, markOf, optionsOf, spanEnds } from "./habits";
import { minutesOf } from "./dial";
import type { DayEntry, DaysMap, Habit, HabitMark, Lang } from "./types";

/*
 * What the answers to the person's own questions (habits and fields they added) say when they are
 * put side by side: one number a day where there is one, so the same charts and links work for them.
 */

/** What its answers are: an amount, done or not, a time of the day, a length of time, options, words. */
export type OwnKind = "number" | "share" | "time" | "span" | "pick" | "words";
export function kindOf(h: Habit): OwnKind {
  switch (h.measure?.type ?? "status") {
    case "status": case "yesno": return "share";
    case "time": case "span": return h.measure!.type as OwnKind;
    case "choice": case "multi": return "pick";
    case "text": return "words";
    default: return "number";
  }
}

/** Length of "22:15–06:40" in minutes, over midnight when it ends earlier than it begins. */
export function spanMinutes(v: string): number | null {
  const [a, b] = spanEnds(v).map((x) => minutesOf(x));
  return a == null || b == null ? null : (b - a + 1440) % 1440;
}

/** The day's answer as a number: the amount, 1 or 0 for done or not, minutes from midnight for a time, hours for a length. A rest or a skipped question is no answer. */
export function ownValue(h: Habit, d: DayEntry | undefined): number | null {
  const m = markOf(d, h.id);
  if (!m || m.status === "rest") return null;
  const k = kindOf(h);
  if (k === "share") return m.status === "no" ? 0 : 1;
  if (m.value == null) return null;
  if (k === "time") return minutesOf(String(m.value));
  if (k === "span") { const x = spanMinutes(String(m.value)); return x == null ? null : x / 60; }
  if (k === "number") { const n = Number(m.value); return Number.isFinite(n) ? n : null; }
  return 1;
}

/**
 * Times of the day as numbers that can be averaged and drawn: 23:30 and 00:30 are an hour apart, so
 * the day begins after its longest stretch without a single answer, not at midnight.
 */
export function unwrapTimes(v: Vals, all: Vals = v): Vals {
  const xs = [...new Set(present(all))].sort((a, b) => a - b);
  if (xs.length < 2) return v;
  let cut = 0, gap = xs[0] + 1440 - xs[xs.length - 1];
  for (let i = 1; i < xs.length; i++) if (xs[i] - xs[i - 1] > gap) { gap = xs[i] - xs[i - 1]; cut = xs[i]; }
  return v.map((x) => (x != null && x < cut ? x + 1440 : x));
}

/** One number a day over these dates. */
export function ownSeries(h: Habit, days: DaysMap, dates: string[]): Vals {
  const v = dates.map((d) => ownValue(h, days[d]));
  return kindOf(h) === "time" ? unwrapTimes(v, Object.values(days).map((d) => ownValue(h, d))) : v;
}

/** How often each option was chosen, the most frequent first; options never chosen are there too. */
export function optionCounts(h: Habit, days: DaysMap, dates: string[]): { option: string; dates: string[] }[] {
  const by = new Map<string, string[]>((h.measure?.options ?? []).map((o) => [o, []]));
  for (const date of dates) {
    const v = markOf(days[date], h.id)?.value;
    if (v == null) continue;
    for (const o of h.measure?.type === "multi" ? optionsOf(String(v)) : [String(v)]) by.set(o, [...(by.get(o) ?? []), date]);
  }
  return [...by].map(([option, ds]) => ({ option, dates: ds })).sort((a, b) => b.dates.length - a.dates.length);
}

/** The goal is met by this number. Only amounts have goals. */
export const meets = (h: Habit, v: number) => { const m = h.measure; return !!m?.target && (m.atMost ? v <= m.target : v >= m.target); };

/**
 * How far from chance a link of an own field must be. Each such page compares about ten pairs, and by the usual 2 one in twenty pairs
 * of unrelated numbers would pass; by this one, about one page in twenty shows a link that isn't there.
 */
export const FAR = 2.8;

/** What an own question is compared with: the other measure, and how many days later. */
export const LINKED: [MetricId, 0 | 1][] = [["steps", 0], ["feel", 0], ["energyPm", 0], ["sleep", 1], ["energyAm", 1], ["pulse", 1]];
export const laterOf = (days: DaysMap, dates: string[], m: MetricId, lag: number): Vals => dates.map((d) => VALUE[m](days[lag ? iso(addDays(parseIso(d), lag)) : d]));

/** "6 склянок", "7:20 год", "23:30", "80%": one number of this question in words. */
export function ownNumber(h: Habit, v: number, t: TFn, lang: Lang, unit = true): string {
  const k = kindOf(h), m = h.measure;
  if (k === "time") return clock(Math.round(v) % 1440);
  if (k === "span") return hmin(v * 60) + (unit ? ` ${t("an.u.h")}` : "");
  if (k !== "number") return `${Math.round(v * 100)}%`;
  const text = fmt(v, lang, Number.isInteger(Math.round(v * 10) / 10) ? 0 : 1);
  return !unit ? text : m?.type === "scale" ? `${text} / ${m.max ?? 5}` : text + (m?.unit ? ` ${unitFor(v, m.unit)}` : "");
}

/** The day's answer as people say it. */
export function answerText(h: Habit | undefined, m: HabitMark, t: TFn, lang: Lang): string {
  if (m.status === "rest") return t(h && isPlain(h) ? "own.skipped" : "habit.status.rest");
  if (m.value == null || !h?.measure) return t(`habit.status.${m.status}`);
  const v = String(m.value);
  if (h.measure.type === "yesno") return t(v === "yes" ? "ctx.yes" : "ctx.no");
  if (isNumber(h.measure) && Number.isFinite(Number(v))) return ownNumber(h, Number(v), t, lang);
  if (h.measure.type === "span") { const len = spanMinutes(v); return len == null ? v : `${v} (${hmin(len)})`; }
  return v;
}
