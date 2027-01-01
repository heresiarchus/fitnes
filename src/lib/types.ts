import type { DayPhase } from "./date";

export type WeightCond = "morning" | "other";
export type WalkIntensity = "light" | "moderate";
export type PainArea = "foot" | "back" | "shoulder";
export type Flag = "chest" | "dizzy" | "breath" | "palp" | "foot";
export type BpSlot = "m1" | "m2" | "e1" | "e2";
export type Phase = "1" | "2" | "3";
export type Lang = "uk" | "en";
export type Theme = "auto" | "light" | "dark";
/** The app's colours: as the time of day goes, or always one part of it. */
export type Palette = "auto" | DayPhase;
export const PALETTES: Palette[] = ["auto", "morning", "day", "evening", "night"];

export interface StrengthItem {
  /** Preset exercise id; absent for custom exercises. */
  id?: string;
  /** Name for custom exercises (presets are translated by id). */
  name?: string;
  sets: number;
  reps: number;
  kg?: number;
}

export interface BpReading {
  sys: number | null;
  dia: number | null;
  pulse: number | null;
}

export interface DayEntry {
  date: string; // YYYY-MM-DD
  weight?: number;
  weightCond?: WeightCond;
  steps?: number;
  walkMin?: number;
  walkIntensity?: WalkIntensity;
  cardioMin?: number;
  cardioWhat?: string;
  strength?: StrengthItem[];
  bp?: Partial<Record<BpSlot, BpReading>>;
  pain?: Partial<Record<PainArea, number>>;
  flags?: Flag[];
  note?: string;
  /** Local time of the weigh-in, HH:MM. */
  weightTime?: string;
  /** Where an imported historical weight came from. */
  weightOrigin?: string;
  /** Readings taken during a night episode; kept apart from the morning/evening series. */
  bpEpisodes?: BpEpisode[];
  habitLog?: HabitMark[];
  dayType?: DayType;
  partnerHere?: boolean;
  nightEpisode?: boolean;
  episodeNote?: string;
  /** Night sleep ending on this date, from the watch. */
  sleepMin?: number;
  sleepStart?: string;
  sleepEnd?: string;
  /** Active calories and distance for the day, from the watch. */
  activeKcal?: number;
  /** Active minutes rebuilt from the watch's steps (minutes at walking pace or faster). */
  activeMin?: number;
  distanceKm?: number;
  /** Daytime sleep, minutes (kept apart from the night). */
  napMin?: number;
  restingHr?: number;
  /** How the day felt overall, 1 (bad) – 5 (great). */
  feel?: number;
  /** One good thing about the day, in the user's words. */
  positive?: string;
  /** Energy 1–5, morning and evening. */
  energyAm?: number;
  energyPm?: number;
  /** User explicitly said they did not weigh that day. */
  noWeight?: true;
  /** User confirmed there were no warning signs. */
  ok?: true;
  /**
   * Ill on this day. Stays on for the following days until switched off; stored as false on
   * the day it was switched off, so it stops carrying over.
   */
  ill?: boolean;
  /** Body temperature readings while ill, °C, each with when it was taken (HH:MM), in time order. */
  temps?: TempReading[];
  /** Blood pressure readings taken while ill, in time order; kept apart from the morning/evening series. */
  sickBps?: BpEpisode[];
  /** @deprecated One reading a day, before readings became lists; only read, see `tempReadings`. */
  temp?: number;
  /** @deprecated See `temp`. */
  tempTime?: string;
  /** @deprecated See `temp`. */
  sickBp?: BpEpisode;
  symptoms?: Symptom[];
  symptomsOther?: string;
  /** The "pain or warning signs" block is open; carries over like `ill`. */
  painOn?: boolean;
  updatedAt: string;
  /** Tombstone: the day was deleted (kept so the deletion syncs to other devices). */
  deleted?: true;
  /** When each answer was last changed, to join copies from two devices (see lib/merge.ts). */
  stamps?: Stamps;
}

/** `v`: the version of the record these belong to; `f`: a time for each answer; `all`: for every answer not listed. */
export interface Stamps { v: string; f: Record<string, string>; all?: string }

export interface Settings {
  phase: Phase;
  /** First day of phase 1; drives the weekly walking target ramp and BP week. */
  startDate: string;
  /** Optional daily steps goal shown on charts; null = no goal line. */
  stepGoal: number | null;
  lang: Lang;
  theme: Theme;
  palette: Palette;
  /** Set by the phone once Samsung Health (via Health Connect) is connected; synced to other devices. */
  healthLinked: boolean;
  /** Bumped when reminder defaults change, to migrate saved settings once. */
  remindersV?: number;
  /** Which fields are filled from Samsung Health (true) or typed by hand (false). */
  sources: Record<SourceKey, boolean>;
  /** Blood pressure at or above this is highlighted in the calendar. */
  bpMark: { sys: number; dia: number };
  /** Daily goals, like the activity targets in Samsung Health. */
  goals: { metric: GoalMetric; target: number; on: boolean }[];
  /** Habit catalogue: habits are data, new ones are added in settings. */
  habits: Habit[];
  /** Hide weight on the home screen: how it was kept before `view`. */
  hideWeight: boolean;
  /** Daily reminders (shown by the Android app). */
  reminders: Reminders;
  /** Target weight for the forecast and the path on the weight screen. */
  weightGoal?: number | null;
  /** Where the path to it began; unset means the first recorded weight. */
  weightStart?: number | null;
  /** Height for BMI and stride length; asked once, then it travels with the account. */
  heightCm?: number | null;
  /** The one-time height question was answered or put off. */
  heightAsked?: boolean;
  /** The weekly letter only tells ("calm") or also pushes (unset). */
  letterTone?: "calm";
  /** Weekly active-minutes goal (WHO: 150–300). */
  activeWeekGoal?: number;
  /** What the day's record asks for, by field (see lib/layout.ts); a field not listed is as it always was. */
  layout?: Partial<Record<FieldId, FieldRule>>;
  /** The blocks and fields of the day's page in the person's own order; what isn't listed keeps its usual place. */
  layoutOrder?: string[];
  /** Blocks of the day's page the person added; their fields are habits with this `block`. */
  blocks?: { id: string; title: string; art?: string }[];
  /** Ready sets for different days (see lib/modes.ts). */
  modes?: DayMode[];
  /** The set chosen on a date and on from then until the next choice; "" is the usual record. */
  modeFrom?: Record<string, string>;
  /** The set chosen for one day alone; "" is the usual record. */
  modeDay?: Record<string, string>;
  /** Parts of Overview and Analytics the person showed or hid (see lib/view.ts); a part not listed is as usual. */
  view?: Record<string, boolean>;
  /** The parts in the person's own order; what isn't listed keeps its usual place. */
  viewOrder?: string[];
  /** Tiles across the whole width, by their ids in `viewOrder`; absent = the first one. */
  bigTiles?: string[];
  /** Counting how the app is used was turned off; absent = it counts for 100 days (see lib/usage.ts). */
  usage?: "off";
  /** The finished count whose card was closed (its first date). */
  usageSeen?: string;
  /** When a question was offered to be asked less often, whatever the answer was (see lib/less.ts). */
  lessSeen?: Partial<Record<FieldId, string>>;
  /** Monday summary already closed for this week (Monday's date). */
  summarySeen?: string;
  updatedAt: string;
  /** When each setting was last changed, to join copies from two devices (see lib/merge.ts). */
  stamps?: Stamps;
}

/** The questions of the day's record that come with the app; the person's own ones are habits. */
export type BuiltInField = "weight" | "steps" | "workouts" | "sleep" | "restingHr" | "strength" | "bpAm" | "bpPm"
  | "feel" | "energyAm" | "energyPm" | "dayType" | "partner" | "diary" | "note" | "ill" | "pain";
export type FieldId = BuiltInField | `habit:${string}`;
export interface FieldRule {
  /** Asked for until answered, there for whoever wants it, or put away (what was written stays). */
  use?: "req" | "opt" | "off";
  /** Asked for only on these weekdays (0 = Sunday), or only on days of these kinds; neither = every day. */
  days?: number[];
  types?: DayType[];
  /** Asked for from this date on: a new demand leaves the days before it as they were. */
  since?: string;
  /** Stretches of dates kept out of the Google table: from the first date up to, not including, the second; no second = still on. */
  kept?: [from: string, to?: string][];
}

/** What the record asks differently on some days. */
export interface DayMode {
  id: string;
  title: string;
  /** Turns on by itself on days of these kinds. */
  types?: DayType[];
  /** Chosen once, it stays on until another choice. */
  stays?: true;
  fields: Partial<Record<FieldId, NonNullable<FieldRule["use"]>>>;
}

export type ReminderKind = "weigh" | "evening" | "bp" | "review";
export const REMINDER_KINDS: ReminderKind[] = ["weigh", "evening", "bp", "review"];
/** How the evening reminder appears (Android app with the reminder module). */
export type ReminderStyle = "notification" | "headsup" | "fullscreen" | "escalate";
export const REMINDER_STYLES: ReminderStyle[] = ["fullscreen", "escalate", "headsup", "notification"];
export interface ReminderCfg {
  on: boolean;
  time: string;
  /** Evening check: last repeat (may be after midnight) and minutes between repeats. */
  until?: string;
  every?: number;
  /** Evening check only: its own start for some weekdays (0 = Sunday) and for a day marked as a duty. It lasts as long as usual. */
  days?: Partial<Record<number, string>>;
  duty?: { on: boolean; time: string };
  /** Evening check only; unset means "fullscreen". */
  style?: ReminderStyle;
  /** Sound: "raw:fitnes_chime" (default), "raw:…", "default" (the phone's), "uri:…" (picked on the phone) or "none". */
  sound?: string;
  /** Name of a sound picked on the phone, to show in settings. */
  soundTitle?: string;
}
export type Reminders = Record<ReminderKind, ReminderCfg>;

export type SourceKey = "steps" | "exercise" | "weight" | "bp" | "sleep";
export const SOURCE_KEYS: SourceKey[] = ["steps", "exercise", "weight", "bp", "sleep"];

export interface SheetsConfig {
  /** Address of the Apps Script web app bound to the user's Google Sheet. */
  url: string;
  /** When the user set or removed it (follows the account to other devices). */
  updatedAt?: string;
  deleted?: true;
  lastSentAt?: string;
  lastError?: string;
  /** Fingerprint of the content the sheet confirmed last, to send only changes. */
  lastHash?: string;
}

/** The connection to the old GitHub copy, kept only until its records are in the account. */
export interface SyncConfig {
  provider: "github";
  /** "owner/name" of a private repository. */
  repo: string;
  token: string;
  path: string;
  lastSyncAt?: string;
  updatedAt?: string;
  deleted?: true;
}

export type DaysMap = Record<string, DayEntry>;

export const PAIN_AREAS: PainArea[] = ["foot", "back", "shoulder"];
export const FLAGS: Flag[] = ["chest", "dizzy", "breath", "palp", "foot"];
export const HEART_FLAGS: Flag[] = ["chest", "dizzy", "breath", "palp"];
export const BP_SLOTS: BpSlot[] = ["m1", "m2", "e1", "e2"];
export const EXERCISES = ["chair", "bridge", "press", "row", "curl", "triceps", "deadbug", "crunch"] as const;
export type ExerciseId = (typeof EXERCISES)[number];

export interface BpEpisode { time: string; sys: number | null; dia: number | null; pulse: number | null }
export interface TempReading { time: string; value: number }

export type Symptom = "runny" | "throat" | "cough" | "headache" | "aches" | "chills" | "weak" | "nausea" | "diarrhea" | "smell";
export const SYMPTOMS: Symptom[] = ["runny", "throat", "cough", "headache", "aches", "chills", "weak", "nausea", "diarrhea", "smell"];

export type DayType = "normal" | "duty" | "postduty" | "off";
export const DAY_TYPES: DayType[] = ["normal", "duty", "postduty", "off"];

export type HabitStatus = "done" | "min" | "rest" | "no";
export const HABIT_STATUSES: HabitStatus[] = ["done", "min", "rest", "no"];

export interface HabitField { key: string; label: string; options: string[] }

export interface Habit {
  id: string;
  title: string;
  /** The smallest version that still counts, for a bad day. */
  minVersion: string;
  enabled: boolean;
  activeFrom?: string;
  activeTo?: string;
  /** Repeating reminder window; null = no reminder. */
  remind: { from: string; until: string; everyMin: number } | null;
  /** Extra one-tap details asked once the habit is marked. */
  fields?: HabitField[];
  /** "movement": marked done automatically when a walk or strength session is logged. */
  autoFrom?: "movement";
  /** How the answer is given; absent = the four statuses. */
  measure?: HabitMeasure;
  /**
   * The block of the day's page it is asked in: "evening" or one of the person's own. Absent = the
   * habits. Outside the habits it is a plain question: the same answers, but nothing to praise or rest from.
   */
  block?: string;
  /** Its own reminder on the phone, on every day or only some weekdays (0 = Sunday), unless answered by then. */
  ping?: { time: string; days?: number[] };
  /** Has a tile on the home screen. */
  tile?: true;
  /** The drawing it is marked with (see components/Art.tsx); absent = the usual one. */
  art?: string;
  /** Deleted, but days still hold its answers: kept for its name, shown nowhere else. */
  gone?: true;
}

/**
 * Answer types from the habit builder:
 * status — done / minimum / rest / no; yesno — two buttons; count — − / + stepper;
 * slider; drum — scroll wheel; scale — 1…N buttons; choice — one of the user's options;
 * multi — several of them; text — in words; time — a moment (HH:MM); span — from one to another.
 */
export type MeasureType = "status" | "yesno" | "count" | "slider" | "drum" | "scale" | "choice" | "multi" | "text" | "time" | "span";
export const MEASURE_TYPES: MeasureType[] = ["status", "yesno", "count", "slider", "drum", "scale", "choice", "multi", "text", "time", "span"];
export interface HabitMeasure {
  type: MeasureType;
  /** What is counted: раз, хв, км, склянок… */
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  options?: string[];
  /** For numbers: at or above → done, above zero → minimum. */
  target?: number;
  /** The target is the most that is fine (cups of coffee): up to it → done, over it → no. */
  atMost?: true;
}

export interface HabitMark {
  habitId: string;
  status: HabitStatus;
  /** The answer itself for habits with a measure: number, scale point, option, "a, b" for several, text, "07:30", "22:15–06:40". */
  value?: number | string;
  /** When it was marked (HH:MM), if that was on the day itself. */
  at?: string;
  detail?: string;
  reasonIfNo?: string;
  extra?: Record<string, string>;
}

/** Records other than days; synced one by one by id. */
interface ItemBase { id: string; updatedAt: string; deleted?: true }
/** Tasks are gone from the app; records made earlier still travel with the account. */
export interface TaskItem extends ItemBase { kind: "task"; title: string; dueDate?: string; doneDate?: string; note?: string }
export interface DiaryItem extends ItemBase { kind: "diary"; date: string; event: string; /** How good it was, 0–10. */ rating?: number; feeling?: string; tag?: string; share: boolean; /** Not to come back on a hard day (see lib/memory.ts). */ quiet?: true; createdAt: string }
export interface MonthItem extends ItemBase { kind: "hmonth"; month: string; tracker: string; runKm: number; walkKm: number; bikeKm: number; runs: number }
/** One workout from the watch, stored as-is so it can be listed and reported. */
export interface WorkoutItem extends ItemBase {
  kind: "workout"; date: string; type: string; start: string; end: string; durationMin: number;
  distanceKm?: number; avgHr?: number; maxHr?: number; kcal?: number; source?: string;
}
/**
 * One day of using the app on one device: how many times each thing happened (see lib/usage.ts for
 * the names), and what was on the screen for the first time. Only the app's own names, never what is written in it.
 */
export interface UsageItem extends ItemBase { kind: "usage"; date: string; device: string; /** The Android app, not a browser. */ phone?: true; n: Record<string, number>; seen?: string[] }
export type Item = TaskItem | DiaryItem | MonthItem | WorkoutItem | UsageItem;

/** A field comes from the watch only when Samsung Health is actually connected and the user chose it. */
export const fromWatch = (s: Pick<Settings, "healthLinked" | "sources">, k: SourceKey) => s.healthLinked && s.sources[k];

export type GoalMetric = "steps" | "activeKcal" | "activeMin" | "distanceKm" | "sleepH";
