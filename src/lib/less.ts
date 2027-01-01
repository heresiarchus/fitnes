import { datesBetween, diffMeans, type MetricId, present, spearman, type Vals, VALUE } from "./analytics";
import { addDays, daysBetween, iso, parseIso } from "./date";
import { isHabit } from "./habits";
import { blocksOf, habitField, useOf, withRule } from "./layout";
import { kindOf, laterOf, LINKED, optionCounts, ownSeries } from "./own";
import type { DaysMap, FieldId, FieldRule, Habit, Settings } from "./types";

/*
 * A question has to earn its place in the evening. One that has been answered for two months and
 * either always gets the same answer or goes along with nothing else is offered to be asked less
 * often. It is only ever offered: nothing changes by itself, and what was written stays.
 */

/** Answers needed before a question is judged, and the days they are looked for in. */
export const ENOUGH = 60, LOOK = 150;
/** The same answer this often tells nothing new. */
const SAME = 0.95;
/** From here a link is good enough to keep the question: in doubt it stays. */
const SOME = 2;
/** Days before a question that was kept is offered again, and before any other one is. */
const AGAIN = 180, PAUSE = 30;

/**
 * Questions of the app that are only numbers to compare. The others serve something by themselves: the mark of the
 * day is what all is compared with, the kind of the day sets reminders, weight has a goal, pressure is for the
 * doctor, and the diary is for the person. Habits are for doing, not for knowing.
 */
const JUDGED: FieldId[] = ["energyAm", "energyPm", "partner"];

export interface Less { id: FieldId; /** Answers it was judged by. */ n: number; why: "same" | "alone"; /** Asked once a week from now on, or left for whoever wants it. */ to: "week" | "opt" }

/** Asked for every day, in the order of the page. */
function asked(s: Settings): { id: FieldId; h?: Habit }[] {
  return blocksOf(s).flatMap((b) => b.fields).flatMap((id) => {
    const h = s.habits.find((x) => habitField(x) === id), r = s.layout?.[id];
    if (useOf(s, id) !== "req" || r?.days?.length || r?.types?.length) return [];
    return h ? (isHabit(h) || h.gone || h.measure?.target || kindOf(h) === "words" ? [] : [{ id, h }]) : JUDGED.includes(id) ? [{ id }] : [];
  });
}

/** The answers as series of numbers; a question with options is one of "chosen or not" for each. */
function seriesOf(id: FieldId, h: Habit | undefined, days: DaysMap, dates: string[]): Vals[] {
  if (!h) return [dates.map((d) => { const x = days[d]; return x?.deleted ? null : id === "partner" ? (x?.partnerHere == null ? null : Number(x.partnerHere)) : VALUE[id as MetricId](x); })];
  if (kindOf(h) !== "pick") return [ownSeries(h, days, dates)];
  const has = (d: string) => days[d]?.habitLog?.some((m) => m.habitId === h.id && m.value != null);
  return optionCounts(h, days, dates).map((o) => { const on = new Set(o.dates); return dates.map((d) => (has(d) ? Number(on.has(d)) : null)); });
}

/** Whether these answers go along with anything that is measured; null = too few days to tell. */
function goesWith(v: Vals, days: DaysMap, dates: string[], self: FieldId): boolean | null {
  const yesNo = present(v).every((x) => x === 0 || x === 1);
  let told = 0;
  for (const [m, lag] of LINKED) {
    if (m === self) continue;
    const other = laterOf(days, dates, m, lag);
    const r = yesNo ? diffMeans(...([1, 0].map((k) => other.filter((x, i): x is number => x != null && v[i] === k)) as [number[], number[]])) : spearman(v, other);
    if (!r) continue;
    if (r.t >= SOME) return true;
    if (m === "feel") told++;
  }
  // Without the mark of the day there is nothing to say about what matters most.
  return told ? false : null;
}

/** One question that could be asked less often, or null. */
export function lessOffer(days: DaysMap, s: Settings, today: string): Less | null {
  const seen = s.lessSeen ?? {};
  if (Object.values(seen).some((d) => daysBetween(d!, today) < PAUSE)) return null;
  const dates = datesBetween(iso(addDays(parseIso(today), -LOOK)), iso(addDays(parseIso(today), -1)));
  for (const { id, h } of asked(s)) {
    if (seen[id] && daysBetween(seen[id]!, today) < AGAIN) continue;
    const all = seriesOf(id, h, days, dates), n = Math.max(0, ...all.map((v) => present(v).length));
    if (n < ENOUGH) continue;
    const to = id === "partner" || (h && kindOf(h) !== "number") ? "opt" as const : "week" as const;
    if (all.every((v) => { const xs = present(v), by = new Map<number, number>(); xs.forEach((x) => by.set(x, (by.get(x) ?? 0) + 1)); return Math.max(...by.values()) >= xs.length * SAME; })) return { id, n, why: "same", to };
    const links = all.map((v) => goesWith(v, days, dates, id));
    if (links.some((x) => x === false) && !links.includes(true)) return { id, n, why: "alone", to };
  }
  return null;
}

/** The offer taken or turned down: what to save. Once a week is on Sundays. */
export const withLess = (s: Settings, o: Less, yes: boolean, today: string): Partial<Settings> => ({
  ...(yes ? withRule(s, o.id, (r) => (o.to === "week" ? { ...r, days: [0] } : { ...r, use: "opt" }), today) : {}),
  lessSeen: { ...s.lessSeen, [o.id]: today },
});
/** Asked every day again. */
export function withoutLess(s: Settings, id: FieldId, was: FieldRule | undefined): Partial<Settings> {
  const { [id]: _, ...rest } = s.layout ?? {};
  return { layout: was ? { ...rest, [id]: was } : rest };
}
