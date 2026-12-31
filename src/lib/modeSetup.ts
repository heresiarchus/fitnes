import { blocksOf, habitField, useOf } from "./layout";
import type { DayMode, DayType, FieldId, FieldRule, Settings } from "./types";

/* Making and changing the sets for different days (see modes.ts). */

type Use = NonNullable<FieldRule["use"]>;
export type PresetId = "ill" | "trip" | "duty";
const PRESETS: Record<PresetId, Pick<DayMode, "types" | "stays"> & { fields: Partial<Record<FieldId, Use>>; habits: Use }> = {
  ill: { stays: true, habits: "opt", fields: { weight: "opt", energyAm: "opt", energyPm: "opt", dayType: "opt", partner: "opt", diary: "opt", strength: "off", ill: "opt", pain: "opt" } },
  trip: { stays: true, habits: "opt", fields: { weight: "opt", energyAm: "opt", energyPm: "opt", dayType: "off" } },
  duty: { types: ["duty"], habits: "opt", fields: { weight: "opt", partner: "opt", strength: "off" } },
};
export const PRESET_IDS = Object.keys(PRESETS) as PresetId[];

/** The field is used like this on every usual day, so a set needn't say it. */
const asUsual = (s: Settings, id: FieldId, use: Use) => useOf(s, id) === use && !(use === "req" && (s.layout?.[id]?.days?.length || s.layout?.[id]?.types?.length));

/** A set to start from. It asks for less than usual and brings back nothing the person has hidden, but illness and pain can always be written on a sick day. */
export function presetMode(s: Settings, preset: PresetId, id: string, title: string): DayMode {
  const { habits, fields, types, stays } = PRESETS[preset];
  const all = { ...fields, ...Object.fromEntries(s.habits.filter((h) => h.enabled && !h.gone && !h.block).map((h) => [habitField(h), habits])) } as Partial<Record<FieldId, Use>>;
  const kept = (Object.entries(all) as [FieldId, Use][]).filter(([f, use]) => !asUsual(s, f, use) && (useOf(s, f) !== "off" || f === "ill" || f === "pain"));
  const free = types?.filter((k) => !s.modes?.some((m) => m.types?.includes(k)));
  return { id, title, ...(free?.length ? { types: free } : {}), ...(stays ? { stays } : {}), fields: Object.fromEntries(kept) };
}

const change = (s: Settings, id: string, f: (m: DayMode) => DayMode): Partial<Settings> => ({ modes: s.modes?.map((m) => (m.id === id ? f(m) : m)) });
/** How a field is used in a set; `null` or the usual use leaves it out of the set. */
export const withUse = (s: Settings, id: string, field: FieldId, use: Use | null) =>
  change(s, id, (m) => { const { [field]: _, ...rest } = m.fields; return { ...m, fields: !use || asUsual(s, field, use) ? rest : { ...rest, [field]: use } }; });
/** One kind of day turns on one set, so the kind is taken from the others. */
export const withType = (s: Settings, id: string, type: DayType): Partial<Settings> => ({
  modes: s.modes?.map((m) => {
    const on = m.types?.includes(type), rest = m.types?.filter((k) => k !== type), types = m.id === id && !on ? [...(rest ?? []), type] : rest;
    return m.id === id || on ? { ...m, types: types?.length ? types : undefined } : m;
  }),
});
export const withMode = (s: Settings, id: string, patch: Partial<Pick<DayMode, "title" | "stays">>) => change(s, id, (m) => ({ ...m, ...patch }));
export const withoutMode = (s: Settings, id: string): Partial<Settings> => ({ modes: s.modes?.filter((m) => m.id !== id) });

/** The fields a set changes, among those that are still on the page. */
export const changedIn = (s: Settings, m: DayMode): FieldId[] => blocksOf(s).flatMap((b) => b.fields).filter((f) => m.fields[f]);
