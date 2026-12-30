import { parseIso } from "./date";
import { activeHabits, habitAnswered } from "./habits";
import type { BuiltInField, DayEntry, FieldId, FieldRule, Habit, Item, Settings } from "./types";

/*
 * What the day's record asks for. Every place that shows, asks for, reminds of or sends an answer
 * asks here, so a field put away in the settings is gone from all of them at once. Nothing here
 * touches what is already written.
 */

/** The fields by block, in the order of the day's page. */
export const BLOCKS: { id: string; fields: BuiltInField[] }[] = [
  { id: "weight", fields: ["weight"] },
  { id: "watch", fields: ["steps", "workouts", "sleep", "restingHr"] },
  { id: "strength", fields: ["strength"] },
  { id: "bp", fields: ["bpAm", "bpPm"] },
  { id: "evening", fields: ["feel", "energyAm", "energyPm", "dayType", "partner", "diary", "note"] },
  { id: "body", fields: ["ill", "pain"] },
];
/** Asked for unless the person says otherwise. */
const REQUIRED = new Set<BuiltInField>(["weight", "feel", "energyAm", "energyPm", "dayType", "partner", "diary"]);
/** Nothing to answer by hand, so nothing to ask for. */
export const NEVER_ASKED = new Set<BuiltInField>(["steps", "workouts", "sleep", "restingHr", "ill", "pain"]);

export const habitField = (h: Pick<Habit, "id">): FieldId => `habit:${h.id}`;

/** How a field is used; evening pressure used to be asked for by a reminder of its own. */
export function useOf(s: Settings, id: FieldId): "req" | "opt" | "off" {
  const own = s.layout?.[id]?.use;
  if (own) return own === "req" && NEVER_ASKED.has(id as BuiltInField) ? "opt" : own;
  if (id.startsWith("habit:") || REQUIRED.has(id as BuiltInField) || (id === "bpPm" && s.reminders.bp.on)) return "req";
  return "opt";
}
export const shown = (s: Settings, id: FieldId) => useOf(s, id) !== "off";

/** The answer is due on this day. A field asked for by the kind of day waits until the kind is chosen. */
export function required(s: Settings, id: FieldId, date: string, day?: Pick<DayEntry, "dayType">): boolean {
  if (useOf(s, id) !== "req") return false;
  const r = s.layout?.[id];
  if (r?.types?.length) return !!day?.dayType && r.types.includes(day.dayType);
  return !r?.days?.length || r.days.includes(parseIso(date).getDay());
}

/** The habits this day's page shows. */
export const dayHabits = (s: Settings, date: string): Habit[] => activeHabits(s.habits, date).filter((h) => shown(s, habitField(h)));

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

/** Everything due on this day, and what of it is still without an answer. */
export function dayAsks(s: Settings, date: string, day: DayEntry | undefined, hasDiary: boolean): { asked: FieldId[]; missing: FieldId[] } {
  const asked: FieldId[] = [], missing: FieldId[] = [];
  for (const id of BLOCKS.flatMap((b) => b.fields)) if (required(s, id, date, day)) { asked.push(id); if (!answered(id, day, hasDiary)) missing.push(id); }
  for (const h of dayHabits(s, date)) if (required(s, habitField(h), date, day)) { asked.push(habitField(h)); if (!habitAnswered(day, h)) missing.push(habitField(h)); }
  return { asked, missing };
}

/** The day's values each field stands for. */
const VALUES: Record<BuiltInField, (keyof DayEntry)[]> = {
  weight: ["weight", "weightCond", "weightTime", "weightOrigin", "noWeight"],
  steps: ["steps", "distanceKm", "activeKcal", "activeMin"],
  workouts: ["walkMin", "walkIntensity", "cardioMin", "cardioWhat"],
  sleep: ["sleepMin", "sleepStart", "sleepEnd", "napMin"], restingHr: ["restingHr"], strength: ["strength"],
  bpAm: [], bpPm: [],
  feel: ["feel", "ok"], energyAm: ["energyAm"], energyPm: ["energyPm"], dayType: ["dayType"], partner: ["partnerHere"], diary: ["positive"], note: ["note"],
  ill: ["ill", "temps", "sickBps", "temp", "tempTime", "sickBp", "symptoms", "symptomsOther"],
  pain: ["pain", "painOn", "flags", "nightEpisode", "episodeNote", "bpEpisodes"],
};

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

/** The records as the Google table may see them: without what the person keeps out of it. */
export function forTable(s: Settings, days: DayEntry[], items: Item[]): { days: DayEntry[]; items: Item[] } {
  const rules = Object.entries(s.layout ?? {}).filter(([, r]) => r?.kept?.length) as [FieldId, FieldRule][];
  if (!rules.length) return { days, items };
  return {
    days: days.map((d) => {
      const out = rules.filter(([, r]) => isKept(r, d.date)).map(([id]) => id);
      if (!out.length) return d;
      const next: DayEntry = { ...d };
      for (const id of out) {
        if (id.startsWith("habit:")) { next.habitLog = next.habitLog?.filter((m) => habitField({ id: m.habitId }) !== id); continue; }
        for (const k of VALUES[id as BuiltInField] ?? []) delete next[k];
        if (next.bp && (id === "bpAm" || id === "bpPm")) next.bp = Object.fromEntries(Object.entries(next.bp).filter(([slot]) => slot[0] !== (id === "bpAm" ? "m" : "e")));
      }
      return next;
    }),
    items: items.filter((i) => !(i.kind === "diary" && isKept(s.layout?.diary, i.date)) && !(i.kind === "workout" && isKept(s.layout?.workouts, i.date))),
  };
}
