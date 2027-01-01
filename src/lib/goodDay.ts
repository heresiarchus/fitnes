import type { MessageKey } from "../i18n";
import { mean, type MetricId, present, VALUE } from "./analytics";
import { parseIso } from "./date";
import { isHabit } from "./habits";
import { FAR, kindOf, meets, optionCounts, ownSeries } from "./own";
import type { DayEntry, DaysMap, DiaryItem, Habit, Settings } from "./types";

/*
 * What the person's good days have in common, over everything ever written down. Each circumstance
 * is asked the same way: how many of the days with it were good, and how many of the days without it.
 */

/** Days called good or not before anything is said about them. */
export const ENOUGH = 14;
/** Days needed on both sides before they are compared at all. */
export const MIN_SIDE = 6;
/** From here a difference is worth a word, though with this many circumstances one may still be chance; from FAR on it is clear. */
const MAYBE = 2;
/** A difference smaller than this isn't worth a word however many days there are. */
const WORTH = 0.1;

export interface Scored { date: string; good: boolean }
export interface Scores { list: Scored[]; /** The lowest mark of a good day. */ from: 4 | 5; /** Days told by the diary alone: nobody had marked the day itself. */ byDiary: number }

/** Every day that can be called good or not, oldest first. */
export function scoreDays(days: DaysMap, diary: DiaryItem[], today: string): Scores {
  const dates = Object.keys(days).filter((d) => d <= today && !days[d].deleted).sort();
  const marks = present(dates.map((d) => days[d].feel ?? null));
  // For someone who gives a 4 to nearly every day, a 4 is a usual day, not a good one.
  const fours = marks.filter((x) => x >= 4).length, fives = marks.filter((x) => x >= 5).length;
  const from = marks.length >= 20 && fours > marks.length * 0.75 && fives >= MIN_SIDE ? 5 : 4;
  const told = new Map<string, number[]>();
  for (const e of diary) if (!e.deleted && e.rating != null && e.date <= today) told.set(e.date, [...(told.get(e.date) ?? []), e.rating]);
  const out: Scores = { list: [], from, byDiary: 0 };
  for (const date of [...new Set([...dates, ...told.keys()])].sort()) {
    const feel = days[date]?.deleted ? undefined : days[date]?.feel;
    if (feel != null) { out.list.push({ date, good: feel >= from }); continue; }
    // Older days have no mark of their own. What was written about them says it only when it is plainly good or plainly not.
    const r = mean(told.get(date) ?? []);
    if (r == null || (r > 5 && r < 8)) continue;
    out.list.push({ date, good: r >= 8 });
    out.byDiary++;
  }
  return out;
}

/** Something a day had or hadn't. `title` is the person's own word for it, the key is the app's. */
export interface Factor {
  id: string; key: MessageKey; vars?: Record<string, string | number>;
  /** Null = nobody knows about that day. */
  on: (date: string) => boolean | null;
  /** About the kind of the day itself, so it isn't weighed within one kind. */
  kind?: true;
}

const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor((s.length - 1) / 2)]; };
/** The first border with enough days on both sides; the first of all when there is none. */
function border(xs: number[], tries: number[]): number {
  const list = [...new Set(tries.filter((x) => x > 0))];
  return list.find((b) => xs.filter((x) => x >= b).length >= MIN_SIDE && xs.filter((x) => x < b).length >= MIN_SIDE) ?? list[0];
}

/** What of the settings is needed here. */
export type Asked = Pick<Settings, "habits" | "goals">;
/** Everything a day can be told by, whether or not it is still asked for. */
export function factorsOf(days: DaysMap, s: Asked, dates: string[]): Factor[] {
  const at = (d: string): DayEntry | undefined => (days[d]?.deleted ? undefined : days[d]);
  const num = (m: MetricId) => (d: string) => VALUE[m](at(d));
  const over = (v: (d: string) => number | null, b: number) => (d: string) => { const x = v(d); return x == null ? null : x >= b; };
  // Said only when there was some: before the first time nobody knows, after it silence means none.
  const since = (has: (d: DayEntry) => boolean) => {
    const first = dates.find((d) => { const x = at(d); return !!x && has(x); });
    return (d: string) => { const x = at(d); return !first || d < first || !x ? null : has(x); };
  };
  const type = (k: DayEntry["dayType"]) => (d: string) => { const x = at(d)?.dayType; return x ? x === k : null; };

  const sleep = num("sleep"), steps = num("steps");
  const sleepB = border(present(dates.map(sleep)), [7, 6]);
  const stepXs = present(dates.map(steps)), goal = s.goals.find((g) => g.metric === "steps")?.target || 7000;
  const stepB = border(stepXs, [goal, stepXs.length ? Math.round(median(stepXs) / 1000) * 1000 : 0]);
  const out: Factor[] = [
    { id: "off", key: "good.f.off", on: type("off"), kind: true },
    { id: "duty", key: "good.f.duty", on: type("duty"), kind: true },
    { id: "postduty", key: "good.f.postduty", on: type("postduty"), kind: true },
    { id: "weekend", key: "good.f.weekend", on: (d) => [0, 6].includes(parseIso(d).getDay()) },
    { id: "partner", key: "good.f.partner", on: (d) => at(d)?.partnerHere ?? null },
    { id: "sleep", key: "good.f.sleep", vars: { n: sleepB }, on: over(sleep, sleepB) },
    { id: "early", key: "good.f.early", on: (d) => { const x = at(d)?.sleepStart; return x ? x >= "12:00" : null; } },
    { id: "energyAm", key: "good.f.energyAm", on: over(num("energyAm"), 4) },
    { id: "steps", key: "good.f.steps", vars: { n: stepB }, on: over(steps, stepB) },
    { id: "train", key: "good.f.train", on: since((d) => !!d.strength?.length || !!d.cardioMin) },
    { id: "ill", key: "good.f.ill", on: since((d) => !!d.ill) },
    { id: "pain", key: "good.f.pain", on: since((d) => !!d.flags?.length || !!d.nightEpisode || Object.values(d.pain ?? {}).some((p) => (p ?? 0) > 0)) },
  ];
  for (const h of s.habits) if (!h.gone || dates.some((d) => at(d)?.habitLog?.some((m) => m.habitId === h.id))) out.push(...ownFactors(h, days, dates));
  return out;
}

/** The person's own questions, habits too: done, above the usual, or one of the options. */
function ownFactors(h: Habit, days: DaysMap, dates: string[]): Factor[] {
  const k = kindOf(h), id = `habit:${h.id}`, vars = { title: h.title };
  if (k === "words") return [];
  if (k === "pick") return optionCounts(h, days, dates).slice(0, 3).filter((o) => o.dates.length).map(({ option, dates: on }) => {
    const has = new Set(on), asked = (d: string) => days[d]?.habitLog?.some((m) => m.habitId === h.id && m.value != null);
    return { id: `${id}:${option}`, key: "good.f.option" as const, vars: { ...vars, option }, on: (d: string) => (asked(d) ? has.has(d) : null) };
  });
  const v = ownSeries(h, days, dates), by = new Map(dates.map((d, i) => [d, v[i]])), xs = present(v);
  if (!xs.length) return [];
  const on = (f: (x: number) => boolean) => (d: string) => { const x = by.get(d); return x == null ? null : f(x); };
  if (k === "share") return [{ id, key: isHabit(h) ? "good.f.done" : "good.f.yes", vars, on: on((x) => x === 1) }];
  if (h.measure?.target) return [{ id, key: "good.f.goal", vars, on: on((x) => meets(h, x)) }];
  const mid = median(xs);
  return [{ id, key: k === "time" ? "good.f.later" : k === "span" ? "good.f.longer" : "good.f.more", vars, on: on((x) => x > mid) }];
}

export interface Side { good: number; n: number }
export const shareOf = (x: Side) => (x.n ? x.good / x.n : 0);
export interface Found { f: Factor; on: Side; off: Side; /** How much more often a day with it is good, other kinds of days apart. */ diff: number; /** How far from chance. */ z: number; sure: boolean }
export interface GoodDays extends Scores {
  good: number;
  /** More often in good days, and less often: the clear ones first, then the widest. */
  helps: Found[]; harms: Found[];
  /** No difference to see; a difference that the kind of the day explains; too few days. */
  none: Factor[]; byKind: Factor[]; few: Factor[];
}

/** The days with it beside the days without it, within each group of `part` and then together. */
function compare(list: Scored[], f: Factor, part: (d: string) => string): { on: Side; off: Side; diff: number; z: number } | null {
  const on: Side = { good: 0, n: 0 }, off: Side = { good: 0, n: 0 }, groups = new Map<string, [Side, Side]>();
  for (const { date, good } of list) {
    const x = f.on(date);
    if (x == null) continue;
    const g = groups.get(part(date)) ?? groups.set(part(date), [{ good: 0, n: 0 }, { good: 0, n: 0 }]).get(part(date))!;
    for (const side of [x ? on : off, x ? g[0] : g[1]]) { side.n++; if (good) side.good++; }
  }
  if (on.n < MIN_SIDE || off.n < MIN_SIDE) return null;
  let w = 0, d = 0, v = 0;
  for (const [a, b] of groups.values()) {
    if (!a.n || !b.n) continue;
    const k = (a.n * b.n) / (a.n + b.n), vary = (x: Side) => { const p = (x.good + 1) / (x.n + 2); return (p * (1 - p)) / x.n; };
    w += k; d += k * (shareOf(a) - shareOf(b)); v += k * k * (vary(a) + vary(b));
  }
  return w ? { on, off, diff: d / w, z: d / Math.sqrt(v) } : { on, off, diff: 0, z: 0 };
}

export function goodDays(days: DaysMap, s: Asked, diary: DiaryItem[], today: string): GoodDays {
  const scores = scoreDays(days, diary, today), { list } = scores;
  const out: GoodDays = { ...scores, good: list.filter((x) => x.good).length, helps: [], harms: [], none: [], byKind: [], few: [] };
  const kind = (d: string) => days[d]?.dayType ?? "";
  for (const f of factorsOf(days, s, list.map((x) => x.date))) {
    const plain = compare(list, f, () => "");
    if (!plain) { out.few.push(f); continue; }
    // She is around on days off, and days off are good anyway: so like is set beside like.
    const like = f.kind ? plain : compare(list, f, kind)!;
    const seen = (x: typeof plain) => Math.abs(x.z) >= MAYBE && Math.abs(x.diff) >= WORTH;
    // The bars show the days as they were: when the two ways disagree, they would show the opposite of the words.
    if (!seen(like) || Math.sign(like.diff) !== Math.sign(plain.diff)) { (seen(plain) ? out.byKind : out.none).push(f); continue; }
    (like.diff > 0 ? out.helps : out.harms).push({ f, on: plain.on, off: plain.off, diff: like.diff, z: like.z, sure: Math.abs(like.z) >= FAR });
  }
  const order = (a: Found, b: Found) => Number(b.sure) - Number(a.sure) || Math.abs(b.diff) - Math.abs(a.diff);
  out.helps.sort(order); out.harms.sort(order);
  return out;
}

/** What a good day is like beside the others, in the day's own numbers. */
export function portrait(days: DaysMap, list: Scored[]): { m: MetricId; good: number; rest: number }[] {
  const of = (m: MetricId, good: boolean) => present(list.filter((x) => x.good === good).map((x) => VALUE[m](days[x.date])));
  return (["energyAm", "energyPm", "sleep", "steps"] as MetricId[]).flatMap((m) => {
    const a = of(m, true), b = of(m, false);
    return a.length >= MIN_SIDE && b.length >= MIN_SIDE ? [{ m, good: mean(a)!, rest: mean(b)! }] : [];
  });
}

/** The share of good days month by month, oldest first; a month with a handful of days says nothing. */
export function goodMonths(list: Scored[], last = 6): { month: string; side: Side }[] {
  const by = new Map<string, Side>();
  for (const { date, good } of list) { const m = date.slice(0, 7), x = by.get(m) ?? by.set(m, { good: 0, n: 0 }).get(m)!; x.n++; if (good) x.good++; }
  return [...by].map(([month, side]) => ({ month, side })).filter((x) => x.side.n >= MIN_SIDE).slice(-last);
}

/** What was written on the good days, the best first. */
export function goodWords(diary: DiaryItem[], list: Scored[]): DiaryItem[] {
  const good = new Set(list.filter((x) => x.good).map((x) => x.date));
  return diary.filter((e) => !e.deleted && good.has(e.date) && e.event.trim() && (e.rating ?? 8) >= 7)
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || b.date.localeCompare(a.date));
}
