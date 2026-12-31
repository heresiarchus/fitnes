import { parseIso } from "./date";
import { activeHabits, habitAnswered, isHabit } from "./habits";
import { forDay, inSomeMode } from "./modes";
import type { BuiltInField, DayEntry, FieldId, FieldRule, Habit, Item, Settings, SourceKey } from "./types";

/*
 * What the day's record asks for. Every place that shows, asks for, reminds of or sends an answer
 * asks here, so a field put away in the settings is gone from all of them at once. Nothing here
 * touches what is already written.
 */

/** The blocks that come with the app; the person's own ones have an id of their own. */
export type BlockId = "weight" | "habits" | "watch" | "strength" | "bp" | "evening";
/** The fields by block, in the usual order of the day's page. The person's habits are the fields of theirs. */
const BLOCKS: { id: BlockId; fields: BuiltInField[] }[] = [
  { id: "weight", fields: ["weight"] },
  { id: "habits", fields: [] },
  { id: "watch", fields: ["steps", "workouts", "sleep", "restingHr"] },
  { id: "strength", fields: ["strength"] },
  { id: "bp", fields: ["bpAm", "bpPm"] },
  { id: "evening", fields: ["feel", "energyAm", "energyPm", "dayType", "partner", "diary", "note", "ill", "pain"] },
];
/** Asked for unless the person says otherwise. */
const REQUIRED = new Set<FieldId>(["weight", "feel", "energyAm", "energyPm", "dayType", "partner", "diary"]);
/** Nothing to answer by hand every day, so nothing to ask for. */
export const NEVER_ASKED = new Set<FieldId>(["steps", "workouts", "sleep", "restingHr", "ill", "pain"]);

export const habitField = (h: Pick<Habit, "id">): FieldId => `habit:${h.id}`;

/** The list with what the person has put in order first; the rest stays where it was, after the one before it. */
export function inOrder<T>(list: T[], key: (x: T) => string, order: string[] | undefined): T[] {
  if (!order?.length) return list;
  let last = -1;
  return list.map((x) => { const i = order.indexOf(key(x)); if (i >= 0) last = i; return { x, at: i >= 0 ? i : last + 0.5 }; }).sort((a, b) => a.at - b.at).map(({ x }) => x);
}

/** Where a habit or an own field is asked. One left without its block (it was removed on another device) joins the evening. */
export const blockOf = (s: Settings, h: Habit): string => (isHabit(h) ? "habits" : s.blocks?.some((b) => b.id === h.block) ? h.block! : "evening");

export interface Block { id: string; fields: FieldId[]; /** Own blocks only; the others are named by the app. */ title?: string; art?: string }
/** The day's page: its blocks and their fields, in order. Habits keep the order of their own list. */
export const blocksOf = (s: Settings): Block[] =>
  inOrder<Block>([...BLOCKS, ...(s.blocks ?? []).map((b) => ({ ...b, fields: [] }))], (b) => b.id, s.layoutOrder).map((b) => {
    const own = s.habits.filter((h) => !h.gone && blockOf(s, h) === b.id).map(habitField);
    return { ...b, fields: b.id === "habits" ? own : inOrder([...b.fields, ...own], (f) => f, s.layoutOrder) };
  });

/** One step up (-1) or down (1) for a block or a field within its block: what to save, or null at the edge. */
export function moved(s: Settings, id: string, by: -1 | 1): Partial<Settings> | null {
  const swap = <T,>(list: T[], i: number): T[] | null => { const j = i + by; if (i < 0 || j < 0 || j >= list.length) return null; const out = [...list]; [out[i], out[j]] = [out[j], out[i]]; return out; };
  const all = blocksOf(s), b = all.findIndex((x) => x.id === id);
  const list = all.find((x) => x.id === "habits")!.fields, h = list.indexOf(id as FieldId);
  if (h >= 0) {
    const next = swap(list, h), at = (f: FieldId) => s.habits.findIndex((x) => habitField(x) === f);
    if (!next) return null;
    const habits = [...s.habits], a = at(list[h]), z = at(list[h + by]);
    [habits[a], habits[z]] = [habits[z], habits[a]];
    return { habits };
  }
  const flat = (list: typeof all) => list.flatMap((x) => [x.id as string, ...(x.id === "habits" ? [] : x.fields)]);
  // A block with one field of the same name is moved as a block.
  if (b >= 0) { const next = swap(all, b); return next && { layoutOrder: [...new Set(flat(next))] }; }
  const own = all.findIndex((x) => x.fields.includes(id as FieldId));
  const fields = own < 0 ? null : swap(all[own].fields, all[own].fields.indexOf(id as FieldId));
  return fields && { layoutOrder: [...new Set(flat(all.map((x, i) => (i === own ? { ...x, fields } : x))))] };
}

/** How a field is used. Own ones are put away with their own switch: habits are asked for, other fields only when told so. Evening pressure used to be asked for by a reminder's. */
export function useOf(s: Settings, id: FieldId): "req" | "opt" | "off" {
  const own = s.layout?.[id]?.use;
  if (id.startsWith("habit:")) { const h = s.habits.find((x) => habitField(x) === id); return !h?.enabled ? "off" : own === "opt" || own === "req" ? own : isHabit(h) ? "req" : "opt"; }
  if (own) return own === "req" && NEVER_ASKED.has(id) ? "opt" : own;
  return REQUIRED.has(id) || (id === "bpPm" && s.reminders.bp.on) ? "req" : "opt";
}
export const shown = (s: Settings, id: FieldId) => useOf(s, id) !== "off";

/** How many fields the day's page shows. */
export const layoutCount = (s: Settings) => blocksOf(s).flatMap((b) => b.fields).filter((id) => shown(s, id)).length;

/** Whether the watch is read for this: not for what was put away, except the numbers a goal still counts. */
export function collected(s: Settings, k: SourceKey): boolean {
  const some = (id: FieldId) => shown(s, id) || inSomeMode(s, id);
  if (k === "steps") return some("steps") || s.goals.some((g) => g.on && (g.metric === "steps" || g.metric === "distanceKm" || g.metric === "activeMin"));
  if (k === "exercise") return some("workouts") || s.goals.some((g) => g.on && (g.metric === "activeKcal" || g.metric === "activeMin"));
  if (k === "sleep") return some("sleep") || some("restingHr") || s.goals.some((g) => g.on && g.metric === "sleepH");
  return k === "bp" ? some("bpAm") || some("bpPm") : some("weight");
}

/** The answer is due on this day. A field asked for by the kind of day waits until the kind is chosen. */
export function required(s: Settings, id: FieldId, date: string, day?: Pick<DayEntry, "dayType">): boolean {
  if (useOf(s, id) !== "req") return false;
  const r = s.layout?.[id];
  if (r?.since && date < r.since) return false;
  if (r?.types?.length) return !!day?.dayType && r.types.includes(day.dayType);
  return !r?.days?.length || r.days.includes(parseIso(date).getDay());
}

/** One field's rule changed. What is asked for otherwise than before is asked so from `today` on: a day already closed stays closed. */
export function withRule(s: Settings, id: FieldId, f: (r: FieldRule | undefined) => FieldRule, today: string): Partial<Settings> {
  const was = s.layout?.[id], demand = (r: FieldRule | undefined) => JSON.stringify([r?.use, r?.days, r?.types]);
  const { since: _, ...next } = Object.fromEntries(Object.entries(f(was)).filter(([, v]) => v !== undefined)) as FieldRule;
  const as = (r: FieldRule) => ({ layout: { ...s.layout, [id]: r } });
  const since = demand(next) === demand(was) ? was?.since : useOf({ ...s, ...as(next) }, id) === "req" ? today : undefined;
  return as(since ? { ...next, since } : next);
}

/** Whether the day has its answer to a field that can be asked for. */
export function answered(id: BuiltInField, d: DayEntry | undefined, hasDiary: boolean): boolean {
  switch (id) {
    case "weight": return d?.weight != null || !!d?.noWeight;
    // Older days answered it with "all good" or with a warning sign.
    case "feel": return d?.feel != null || !!d?.ok || !!d?.flags?.length;
    case "energyAm": case "energyPm": return d?.[id] != null;
    case "dayType": return !!d?.dayType;
    case "partner": return d?.partnerHere != null;
    case "diary": return hasDiary;
    case "note": return !!d?.note?.trim();
    case "strength": return !!d?.strength?.length;
    case "bpAm": return !!(d?.bp?.m1 || d?.bp?.m2);
    case "bpPm": return !!(d?.bp?.e1 || d?.bp?.e2);
    default: return true;
  }
}

/** Everything due on this day, by its set too, and what of it is still without an answer. */
export function dayAsks(usual: Settings, date: string, day: DayEntry | undefined, hasDiary: boolean): { asked: FieldId[]; missing: FieldId[] } {
  const s = forDay(usual, date, day), asked: FieldId[] = [], missing: FieldId[] = [];
  const own = new Map(activeHabits(s.habits, date).map((h) => [habitField(h), h]));
  // The habits come last, whatever their place on the page.
  const blocks = blocksOf(s), ids = [...blocks.filter((b) => b.id !== "habits"), ...blocks.filter((b) => b.id === "habits")].flatMap((b) => b.fields);
  for (const id of ids) {
    const h = own.get(id);
    if ((!h && id.startsWith("habit:")) || !required(s, id, date, day)) continue;
    asked.push(id);
    if (h ? !habitAnswered(day, h) : !answered(id as BuiltInField, day, hasDiary)) missing.push(id);
  }
  return { asked, missing };
}

/** How much of what the day asks for has its answer. */
export function dayAnswers(s: Settings, date: string, day: DayEntry | undefined, hasDiary: boolean): { done: number; total: number } {
  const { asked, missing } = dayAsks(s, date, day, hasDiary);
  return { done: asked.length - missing.length, total: asked.length };
}

/** The day's values each field stands for (pressure and habits are told apart by their parts). */
export const VALUES = {
  weight: ["weight", "weightCond", "weightTime", "weightOrigin", "noWeight"],
  steps: ["steps", "distanceKm", "activeKcal", "activeMin"],
  workouts: ["walkMin", "walkIntensity", "cardioMin", "cardioWhat"],
  sleep: ["sleepMin", "sleepStart", "sleepEnd", "napMin"], restingHr: ["restingHr"], strength: ["strength"],
  bpAm: [], bpPm: [],
  feel: ["feel", "ok"], energyAm: ["energyAm"], energyPm: ["energyPm"], dayType: ["dayType"], partner: ["partnerHere"], diary: ["positive"], note: ["note"],
  ill: ["ill", "temps", "sickBps", "temp", "tempTime", "sickBp", "symptoms", "symptomsOther"],
  pain: ["pain", "painOn", "flags", "nightEpisode", "episodeNote", "bpEpisodes"],
} as const satisfies Record<BuiltInField, readonly (keyof DayEntry)[]>;

/** The day holds something of this field: then it is shown even when the field was put away since. */
const valuesOf = (id: BuiltInField): readonly (keyof DayEntry)[] => VALUES[id];
export function written(id: BuiltInField, d: DayEntry | undefined): boolean {
  if (id === "bpAm" || id === "bpPm") return answered(id, d, false);
  // "No" is an answer to whether she was around; elsewhere it is only an empty tick.
  return !!d && valuesOf(id).some((k) => d[k] !== undefined && (d[k] !== false || k === "partnerHere"));
}

/** Goes to the Google table now. */
export const toGoogle = (r: FieldRule | undefined) => !r?.kept?.some(([, to]) => !to);
/** The rule after switching the table on or off for a field, from `today` on; what was sent before stays there. */
export function withGoogle(r: FieldRule | undefined, on: boolean, today: string): FieldRule {
  const kept = r?.kept ?? [];
  if (on === toGoogle(r)) return { ...r };
  const next: [string, string?][] = on ? kept.map(([from, to]): [string, string?] => [from, to ?? today]).filter(([from, to]) => from < to!) : [...kept, [today]];
  const { kept: _, ...rest } = r ?? {};
  return next.length ? { ...rest, kept: next } : rest;
}
const isKept = (r: FieldRule | undefined, date: string) => !!r?.kept?.some(([from, to]) => date >= from && (!to || date < to));

/**
 * A habit or field of the person's own taken away. While some day still has its answer, only its
 * name is kept, so that old days can say what was asked.
 */
export const withoutOwn = (s: Settings, id: string, days: DayEntry[]): Partial<Settings> => ({
  habits: days.some((d) => d.habitLog?.some((m) => m.habitId === id))
    ? s.habits.map((h) => (h.id === id ? { ...h, enabled: false, gone: true as const, tile: undefined, ping: undefined } : h))
    : s.habits.filter((h) => h.id !== id),
});

/** An own block taken away; its fields move to the evening. */
export const withoutBlock = (s: Settings, id: string): Partial<Settings> => ({
  blocks: s.blocks?.filter((b) => b.id !== id), habits: s.habits.map((h) => (h.block === id ? { ...h, block: "evening" } : h)),
});

/** Back to the usual record. The days a field was kept out of the table stay out of it: they were private. */
export function usualLayout(s: Settings, today: string): Partial<Settings> {
  const kept = Object.entries(s.layout ?? {}).map(([id, r]) => [id, withGoogle({ kept: r!.kept }, true, today)] as const).filter(([, r]) => r.kept);
  return { layoutOrder: undefined, layout: kept.length ? Object.fromEntries(kept.map(([id, r]) => [id, { kept: r.kept }])) : undefined };
}
/** Something here differs from the usual record. */
export const changedLayout = (s: Settings) => !!s.layoutOrder?.length || Object.values(s.layout ?? {}).some((r) => r && (r.use || r.days || r.types || !toGoogle(r)));

/** The records as the Google table may see them: without what the person keeps out of it. */
export function forTable(s: Settings, days: DayEntry[], items: Item[]): { days: DayEntry[]; items: Item[]; habits: Habit[] } {
  const rules = Object.entries(s.layout ?? {}).filter(([, r]) => r?.kept?.length) as [FieldId, FieldRule][];
  if (!rules.length) return { days, items, habits: s.habits };
  const seen = days.map((d) => {
      const out = rules.filter(([, r]) => isKept(r, d.date)).map(([id]) => id);
      if (!out.length) return d;
      const next: DayEntry = { ...d };
      for (const id of out) {
        if (id.startsWith("habit:")) { next.habitLog = next.habitLog?.filter((m) => habitField({ id: m.habitId }) !== id); continue; }
        for (const k of valuesOf(id as BuiltInField) ?? []) delete next[k];
        if (next.bp && (id === "bpAm" || id === "bpPm")) next.bp = Object.fromEntries(Object.entries(next.bp).filter(([slot]) => slot[0] !== (id === "bpAm" ? "m" : "e")));
      }
      return next;
    });
  return {
    days: seen,
    // A habit kept out of the table is named there only while its older marks still are.
    habits: s.habits.filter((h) => toGoogle(s.layout?.[habitField(h)]) || seen.some((d) => d.habitLog?.some((m) => m.habitId === h.id))),
    items: items.filter((i) => !(i.kind === "diary" && isKept(s.layout?.diary, i.date)) && !(i.kind === "workout" && isKept(s.layout?.workouts, i.date))),
  };
}
