import { DEFAULT_GOALS } from "./goals";
import { DEFAULT_HABITS, migrateHabits } from "./habits";
import { PALETTES, type Settings } from "./types";

export const EPOCH = "1970-01-01T00:00:00.000Z";

export const DEFAULT_SETTINGS: Settings = {
  phase: "1",
  startDate: "2026-11-10",
  stepGoal: null,
  lang: "uk",
  theme: "auto",
  palette: "auto",
  healthLinked: false,
  remindersV: 3,
  sources: { steps: true, exercise: true, weight: false, bp: false, sleep: true },
  bpMark: { sys: 135, dia: 85 },
  reminders: {
    weigh: { on: false, time: "08:00" }, evening: { on: true, time: "23:20", until: "01:00", every: 5 },
    bp: { on: false, time: "20:00" }, review: { on: true, time: "22:20" },
  },
  habits: DEFAULT_HABITS,
  goals: DEFAULT_GOALS,
  hideWeight: false,
  updatedAt: EPOCH,
};

/** Fills in defaults, including nested ones, for settings saved by older versions. */
export function normalizeSettings(raw: Partial<Settings> | undefined): Settings {
  const r = { ...(raw ?? {}) };
  // v2: reminders only in the evening, and only for what is still missing.
  if (r.reminders && (r.remindersV ?? 0) < 2) r.reminders = { ...r.reminders, weigh: { ...r.reminders.weigh, on: false } };
  // v3: one evening check at 23:20, repeating every 5 minutes until 01:00; habits and pressure are part of it.
  if (r.reminders && (r.remindersV ?? 0) < 3) r.reminders = { ...r.reminders, evening: { ...r.reminders.evening, time: "23:20", until: "01:00", every: 5 } };
  return {
    ...DEFAULT_SETTINGS, ...r,
    // Before the landscape went through the whole app there were twelve styles with other names.
    palette: PALETTES.includes(r.palette!) ? r.palette! : DEFAULT_SETTINGS.palette,
    sources: { ...DEFAULT_SETTINGS.sources, ...(r.sources ?? {}) },
    bpMark: { ...DEFAULT_SETTINGS.bpMark, ...(r.bpMark ?? {}) },
    reminders: {
      weigh: { ...DEFAULT_SETTINGS.reminders.weigh, ...(r.reminders?.weigh ?? {}) },
      evening: { ...DEFAULT_SETTINGS.reminders.evening, ...(r.reminders?.evening ?? {}) },
      bp: { ...DEFAULT_SETTINGS.reminders.bp, ...(r.reminders?.bp ?? {}) },
      review: { ...DEFAULT_SETTINGS.reminders.review, ...(r.reminders?.review ?? {}) },
    },
    remindersV: 3,
    // Goals: keep the user's targets, add metrics introduced later; the old steps goal seeds the steps target.
    goals: DEFAULT_GOALS.map((g) => r.goals?.find((x) => x.metric === g.metric) ?? (g.metric === "steps" && r.stepGoal ? { ...g, target: r.stepGoal } : g)),
    habits: migrateHabits(Array.isArray(r.habits) && r.habits.length ? r.habits : DEFAULT_HABITS),
  };
}
