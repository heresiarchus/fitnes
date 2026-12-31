import type { DayEntry, DayMode, FieldId, FieldRule, Settings } from "./types";

/*
 * Ready sets for different days: "Illness", "Holiday", "Duty". A set says only what is asked
 * differently; the rest stays as usual. It turns on by itself by the kind of day, or by hand, for one
 * day or until another one is chosen. Which one is on is asked here, and `forDay` gives the settings
 * as they are on that day, so nobody else has to know about sets.
 */

type Day = Pick<DayEntry, "dayType"> | undefined;
/** Why the set is on: chosen for the day, chosen earlier and still on, or by the kind of day. */
export interface ModeOn { mode?: DayMode; why?: "day" | "stays" | "type" }

const find = (s: Settings, id: string | undefined) => (id ? s.modes?.find((m) => m.id === id) : undefined);
/** The choice that was on by the end of `date`: the last one made on it or before. */
function lasting(s: Settings, from: Settings["modeFrom"], date: string): DayMode | undefined {
  const at = Object.keys(from ?? {}).filter((d) => d <= date).sort().pop();
  return at ? find(s, from![at]) : undefined;
}

export function modeOf(s: Settings, date: string, day: Day): ModeOn {
  if (!s.modes?.length) return {};
  const id = s.modeDay?.[date], own = find(s, id);
  if (own || id === "") return { mode: own, why: "day" };
  const stays = lasting(s, s.modeFrom, date);
  if (stays) return { mode: stays, why: "stays" };
  const type = day?.dayType, byType = type && s.modes.find((m) => m.types?.includes(type));
  return byType ? { mode: byType, why: "type" } : {};
}

/** The settings as they are on this day: the usual ones with the day's set laid over them. */
export function forDay(s: Settings, date: string, day: Day): Settings {
  const fields = modeOf(s, date, day).mode?.fields;
  if (!fields || !Object.keys(fields).length) return s;
  const layout: Settings["layout"] = { ...s.layout };
  for (const [id, use] of Object.entries(fields) as [FieldId, FieldRule["use"]][]) {
    const { days: _, types: __, since: ___, ...rest } = layout[id] ?? {};
    layout[id] = { ...rest, use };
  }
  // A question of the person's own is put away with its own switch; one that is usually away can be asked on such days.
  const habits = s.habits.map((h) => {
    const use = fields[`habit:${h.id}`];
    if (!use || h.gone || h.enabled === (use !== "off")) return h;
    return { ...h, enabled: use !== "off", activeFrom: undefined };
  });
  return { ...s, layout, habits };
}

/**
 * A set (or "" for the usual record) chosen for a day: what to save. Today a set that stays goes on
 * until another choice, and the usual record ends it; on a past day every choice is for that day alone.
 */
export function chooseMode(s: Settings, date: string, day: Day, id: string, today: string): Partial<Settings> {
  if ((modeOf(s, date, day).mode?.id ?? "") === id) return {};
  const { [date]: _, ...modeDay } = s.modeDay ?? {};
  let modeFrom = s.modeFrom;
  if (date === today) {
    const before = Object.fromEntries(Object.entries(modeFrom ?? {}).filter(([d]) => d < today));
    if (find(s, id)?.stays) modeFrom = { ...before, [today]: id };
    else if (!id && lasting(s, before, today)) modeFrom = { ...before, [today]: "" };
    // Chosen today and changed today: it never began.
    else if (modeFrom?.[today]) modeFrom = before;
  }
  const next = { modeDay, modeFrom };
  return (modeOf({ ...s, ...next }, date, day).mode?.id ?? "") === id ? next : { modeFrom, modeDay: { ...modeDay, [date]: id } };
}

/** Asked at least on some days: usually hidden, but in one of the sets. */
export const inSomeMode = (s: Settings, id: FieldId) => !!s.modes?.some((m) => m.fields[id] && m.fields[id] !== "off");
