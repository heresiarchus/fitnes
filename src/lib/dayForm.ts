import { num } from "./format";
import { hasMovement, movementDetail, statusFromValue } from "./habits";
import { addDays, iso, parseIso } from "./date";
import { byTime, sickBpReadings, tempReadings } from "./illness";
import { changes, same, withChanges } from "./merge";
import type { BpEpisode, BpSlot, DayEntry, DaysMap, DayType, Flag, Habit, HabitMark, HabitStatus, PainArea, SourceKey, StrengthItem, Symptom, TempReading, WalkIntensity, WeightCond } from "./types";
import { BP_SLOTS, EXERCISES, FLAGS, PAIN_AREAS, SYMPTOMS } from "./types";

export interface SetRow { sets: string; reps: string; kg: string }
export interface CustomRow extends SetRow { key: number; name: string }
export interface BpRow { sys: string; dia: string; pulse: string }
export interface TempRow { value: string; time: string }
export interface SickBpRow extends BpRow { time: string }
export interface HabitRow { status: HabitStatus | ""; detail: string; reason: string; extra: Record<string, string>; value: string; /** When it was marked, HH:MM. */ at?: string }
const yn = (v: boolean | undefined): "" | "yes" | "no" => (v == null ? "" : v ? "yes" : "no");

/** Raw (string) state of the day form, mirrors the inputs one to one. */
export interface DayFormState {
  weight: string;
  /**
   * "pending": the drum shows the previous weight but nothing is decided yet;
   * "yes": save the weight; "no": the user said they did not weigh.
   */
  weightChoice: "pending" | "yes" | "no";
  /** "No warning signs" was confirmed. */
  ok: boolean;
  feel: string;
  positive: string;
  weightTime: string;
  habits: Record<string, HabitRow>;
  dayType: DayType | "";
  partnerHere: "" | "yes" | "no";
  nightEpisode: "" | "yes" | "no";
  episodeNote: string;
  energyAm: string;
  energyPm: string;
  weightCond: WeightCond;
  steps: string;
  walk: string;
  /** Empty until the user picks a pace. */
  walkInt: WalkIntensity | "";
  cardio: string;
  cardioWhat: string;
  ex: Record<string, SetRow>;
  custom: CustomRow[];
  bp: Record<BpSlot, BpRow>;
  pain: Record<PainArea, string>;
  flags: Flag[];
  note: string;
  /** "Illness" is ticked; its block (temperature, pressure, symptoms) is shown. */
  ill: boolean;
  /** Store `ill` even when off: it was on for this day or carried over, so switching it off must stick. */
  illSet: boolean;
  /** Temperature readings already added, in time order. */
  temps: TempRow[];
  /** The temperature reading being typed; saved along with the list, so a missed "Add" loses nothing. */
  tempNew: TempRow;
  /** Pressure readings already added while ill, in time order. */
  sickBps: SickBpRow[];
  /** The pressure reading being typed; saved like `tempNew`. */
  bpNew: SickBpRow;
  symptoms: Symptom[];
  symptomsOther: string;
  /** "Pain or warning signs" is ticked; its block is shown. */
  painOn: boolean;
  painSet: boolean;
}

/** How far back "ill" and the pain block are looked up for a new day. */
const CARRY_DAYS = 7;

/** The day has pain above 0, a warning sign or a night episode. */
export const hasPainData = (d: DayEntry | undefined) =>
  !!d && (PAIN_AREAS.some((a) => (d.pain?.[a] ?? 0) > 0) || !!d.flags?.length || !!d.nightEpisode);

/**
 * Whether "ill" and the pain block were on for the latest earlier day (up to a week back) that
 * says so: ticked once, they stay ticked on the next days until switched off. Days written
 * before these switches existed count for the pain block when their evening was filled in.
 */
export function carriedOver(days: DaysMap, date: string): { ill: boolean; painOn: boolean } {
  let ill: boolean | undefined, painOn: boolean | undefined;
  for (let i = 1; i <= CARRY_DAYS && (ill === undefined || painOn === undefined); i++) {
    const d = days[iso(addDays(parseIso(date), -i))];
    if (!d || d.deleted) continue;
    if (ill === undefined && d.ill !== undefined) ill = d.ill;
    if (painOn === undefined) painOn = d.painOn ?? (hasPainData(d) ? true : d.feel != null ? false : undefined);
  }
  return { ill: !!ill, painOn: !!painOn };
}

const s = (v: number | null | undefined) => (v == null ? "" : String(v));
const emptySet = (): SetRow => ({ sets: "", reps: "", kg: "" });
export const emptyTemp = (): TempRow => ({ value: "", time: "" });
export const emptySickBp = (): SickBpRow => ({ sys: "", dia: "", pulse: "", time: "" });

/** A typed temperature as a reading, or null when it isn't one (30–45 °C), rounded to 0.1. */
export function tempOf(r: TempRow): TempReading | null {
  const v = num(r.value);
  return v != null && v >= 30 && v <= 45 ? { time: r.time, value: Math.round(v * 10) / 10 } : null;
}

/** A typed pressure reading, or null when none of its numbers is given. */
export function sickBpOf(r: SickBpRow): BpEpisode | null {
  const sys = num(r.sys), dia = num(r.dia), pulse = num(r.pulse);
  return sys != null || dia != null || pulse != null ? { time: r.time, sys, dia, pulse } : null;
}

export function toFormState(d: DayEntry | undefined, _defaultWalk: WalkIntensity, prevWeight: number | null = null, habits: Habit[] = [],
  carry: { ill: boolean; painOn: boolean } = { ill: false, painOn: false }): DayFormState {
  const habitRows: Record<string, HabitRow> = {};
  for (const h of habits) {
    const m = d?.habitLog?.find((x) => x.habitId === h.id);
    habitRows[h.id] = rowFromMark(m);
  }
  const ex: Record<string, SetRow> = {};
  for (const id of EXERCISES) ex[id] = emptySet();
  const custom: CustomRow[] = [];
  (d?.strength ?? []).forEach((it, i) => {
    const row = { sets: s(it.sets), reps: s(it.reps), kg: s(it.kg) };
    if (it.id && it.id in ex) ex[it.id] = row;
    else custom.push({ key: i + 1, name: it.name ?? "", ...row });
  });
  const bp = {} as Record<BpSlot, BpRow>;
  for (const slot of BP_SLOTS) {
    const v = d?.bp?.[slot];
    bp[slot] = { sys: s(v?.sys), dia: s(v?.dia), pulse: s(v?.pulse) };
  }
  const pain = {} as Record<PainArea, string>;
  for (const a of PAIN_AREAS) pain[a] = s(d?.pain?.[a]);
  return {
    weight: d?.weight != null ? s(d.weight) : s(prevWeight),
    weightChoice: d?.weight != null ? "yes" : d?.noWeight ? "no" : "pending",
    ok: !!d?.ok,
    feel: s(d?.feel),
    positive: d?.positive ?? "",
    weightTime: d?.weightTime ?? "",
    habits: habitRows,
    dayType: d?.dayType ?? "",
    partnerHere: yn(d?.partnerHere),
    nightEpisode: yn(d?.nightEpisode),
    episodeNote: d?.episodeNote ?? "",
    energyAm: s(d?.energyAm),
    energyPm: s(d?.energyPm),
    weightCond: d?.weightCond ?? "morning",
    steps: s(d?.steps),
    walk: s(d?.walkMin),
    walkInt: d?.walkIntensity ?? "",
    cardio: s(d?.cardioMin),
    cardioWhat: d?.cardioWhat ?? "",
    ex,
    custom,
    bp,
    pain,
    // A night episode of palpitations is asked under "palpitations", so it ticks that sign.
    flags: FLAGS.filter((f) => d?.flags?.includes(f) || (f === "palp" && d?.nightEpisode)),
    note: d?.note ?? "",
    ill: d?.ill ?? carry.ill,
    illSet: d?.ill !== undefined || carry.ill,
    temps: tempReadings(d).map((r) => ({ value: s(r.value), time: r.time })),
    tempNew: emptyTemp(),
    sickBps: sickBpReadings(d).map((r) => ({ sys: s(r.sys), dia: s(r.dia), pulse: s(r.pulse), time: r.time })),
    bpNew: emptySickBp(),
    symptoms: SYMPTOMS.filter((x) => d?.symptoms?.includes(x)),
    symptomsOther: d?.symptomsOther ?? "",
    painOn: d?.painOn ?? (hasPainData(d) || carry.painOn),
    painSet: d?.painOn !== undefined || hasPainData(d) || carry.painOn,
  };
}

function setItem(row: SetRow): Omit<StrengthItem, "id" | "name"> | null {
  const reps = num(row.reps);
  if (reps == null || reps <= 0) return null;
  const sets = num(row.sets);
  const kg = num(row.kg);
  const item: Omit<StrengthItem, "id" | "name"> = { sets: sets != null && sets > 0 ? Math.round(sets) : 1, reps: Math.round(reps) };
  if (kg != null && kg >= 0) item.kg = kg;
  return item;
}

/** Converts form state to an entry. Returns null when nothing meaningful was entered. */
export interface FromOptions {
  habits?: Habit[];
  /** Metrics that come from the watch: their values are taken from `keep`, not from the form. */
  watch?: SourceKey[];
  /** Fields the form does not edit; carried over from the saved entry. */
  keep?: DayEntry;
  labels?: { walk: string; strength: string; min: string; auto: string };
}

/**
 * Everything the form itself writes (plus the old single readings it turns into lists). Any
 * other field of the saved day is carried over untouched, so a new watch field can't be
 * forgotten here and lost on the next edit.
 */
const FORM_FIELDS = new Set<keyof DayEntry>(["date", "updatedAt", "deleted", "weight", "weightCond", "weightTime", "weightOrigin", "noWeight", "ok", "feel", "positive", "note",
  "steps", "walkMin", "walkIntensity", "cardioMin", "cardioWhat", "strength", "bp", "pain", "flags", "painOn", "nightEpisode", "episodeNote", "ill", "temps", "sickBps",
  "symptoms", "symptomsOther", "temp", "tempTime", "sickBp", "dayType", "partnerHere", "energyAm", "energyPm", "habitLog"]);

export function fromFormState(date: string, f: DayFormState, now = new Date(), opt: FromOptions = {}): DayEntry | null {
  const out: DayEntry = { date, updatedAt: now.toISOString() };
  const w = num(f.weight);
  if (f.weightChoice === "yes" && w != null && w > 0) {
    out.weight = w; out.weightCond = f.weightCond;
    if (f.weightTime) out.weightTime = f.weightTime;
    if (opt.keep?.weightOrigin && opt.keep.weight === w) out.weightOrigin = opt.keep.weightOrigin;
  }
  else if (f.weightChoice === "no") out.noWeight = true;
  const steps = num(f.steps);
  if (steps != null && steps >= 0) out.steps = Math.round(steps);
  const walk = num(f.walk);
  if (walk != null && walk >= 0) { out.walkMin = Math.round(walk); if (f.walkInt) out.walkIntensity = f.walkInt; }
  const cardio = num(f.cardio);
  if (cardio != null && cardio >= 0) {
    out.cardioMin = Math.round(cardio);
    const what = f.cardioWhat.trim();
    if (what) out.cardioWhat = what;
  }
  const strength: StrengthItem[] = [];
  for (const id of EXERCISES) {
    const it = setItem(f.ex[id] ?? emptySet());
    if (it) strength.push({ id, ...it });
  }
  for (const c of f.custom) {
    const name = c.name.trim();
    const it = setItem(c);
    if (name && it) strength.push({ name, ...it });
  }
  if (strength.length) out.strength = strength;
  const bp: DayEntry["bp"] = {};
  for (const slot of BP_SLOTS) {
    const r = f.bp[slot];
    const sys = num(r.sys), dia = num(r.dia), pulse = num(r.pulse);
    if (sys != null || dia != null || pulse != null) bp[slot] = { sys, dia, pulse };
  }
  if (Object.keys(bp).length) out.bp = bp;
  // Pain and warning signs, and the illness details, are kept only while their block is ticked.
  const pain: DayEntry["pain"] = {};
  for (const a of PAIN_AREAS) {
    const v = num(f.pain[a]);
    if (v != null && f.painOn) pain[a] = Math.max(0, Math.min(10, Math.round(v)));
  }
  if (Object.keys(pain).length) out.pain = pain;
  if (f.flags.length && f.painOn) out.flags = FLAGS.filter((x) => f.flags.includes(x));
  else if (f.ok) out.ok = true;
  if (f.painOn) out.painOn = true;
  else if (f.painSet) out.painOn = false;
  if (f.ill) {
    out.ill = true;
    // The reading still being typed counts too.
    const temps = [...f.temps, f.tempNew].map(tempOf).filter((r): r is TempReading => r != null).sort(byTime);
    if (temps.length) out.temps = temps;
    const bps = [...f.sickBps, f.bpNew].map(sickBpOf).filter((r): r is BpEpisode => r != null).sort(byTime);
    if (bps.length) out.sickBps = bps;
    if (f.symptoms.length) out.symptoms = SYMPTOMS.filter((x) => f.symptoms.includes(x));
    const other = f.symptomsOther.trim();
    if (other) out.symptomsOther = other;
  } else if (f.illSet) out.ill = false;
  const feel = num(f.feel);
  if (feel != null && feel >= 1 && feel <= 5) out.feel = Math.round(feel);
  const positive = f.positive.trim();
  if (positive) out.positive = positive;
  const note = f.note.trim();
  if (note) out.note = note;
  // Values the form never edits (sleep, resting pulse, active minutes…) and metrics taken from
  // the watch always come from the stored entry, so saving the form never erases pulled data.
  const k = opt.keep;
  const copy = (...keys: (keyof DayEntry)[]) => {
    for (const key of keys) {
      delete (out as unknown as Record<string, unknown>)[key];
      if (k?.[key] != null) (out as unknown as Record<string, unknown>)[key] = k[key];
    }
  };
  copy(...(Object.keys(k ?? {}) as (keyof DayEntry)[]).filter((x) => !FORM_FIELDS.has(x)));
  const watch = new Set(opt.watch ?? []);
  if (watch.has("steps")) copy("steps");
  if (watch.has("exercise")) copy("walkMin", "walkIntensity", "cardioMin", "cardioWhat");
  if (watch.has("bp")) copy("bp");
  if (watch.has("weight") && k?.weight != null) { copy("weight", "weightCond", "weightTime", "weightOrigin"); delete out.noWeight; }
  if (f.dayType) out.dayType = f.dayType;
  if (f.partnerHere) out.partnerHere = f.partnerHere === "yes";
  if (f.nightEpisode && f.painOn) {
    out.nightEpisode = f.nightEpisode === "yes";
    const en = f.episodeNote.trim();
    if (out.nightEpisode && en) out.episodeNote = en;
  }
  for (const k of ["energyAm", "energyPm"] as const) {
    const v = num(f[k]);
    if (v != null && v >= 1 && v <= 5) out[k] = Math.round(v);
  }
  const habitLog: NonNullable<DayEntry["habitLog"]> = [];
  for (const h of opt.habits ?? []) {
    const row = f.habits[h.id];
    const mark = row ? markFromRow(h, row) : null;
    if (mark) {
      habitLog.push({ habitId: h.id, ...mark });
    } else if (h.autoFrom === "movement" && opt.labels) {
      // Movement logged the usual way answers the habit; don't ask twice.
      const detail = movementDetail(out, opt.labels);
      if (detail) habitLog.push({ habitId: h.id, status: "done", detail: `${detail} (${opt.labels.auto})` });
    }
  }
  // Marks for habits that are not on this form (e.g. turned off later) are kept.
  const shown = new Set((opt.habits ?? []).map((h) => h.id));
  for (const m of opt.keep?.habitLog ?? []) if (!shown.has(m.habitId)) habitLog.push(m);
  if (habitLog.length) out.habitLog = habitLog;
  const meaningful = Object.keys(out).some((k) => k !== "date" && k !== "updatedAt");
  return meaningful ? out : null;
}

export type MissingField = "weight" | "feeling" | "energy" | "dayType" | "partner" | "diary";

/** The questions `missingRequired` can ask. */
const REQUIRED = 6;

/**
 * Required answers that are still missing; each takes a tap or two to give.
 * A weight that arrived from the watch counts as answered.
 */
export function missingRequired(f: DayFormState, weightFromWatch = false, hasDiary = true): MissingField[] {
  const out: MissingField[] = [];
  if (f.weightChoice === "pending" && !weightFromWatch) out.push("weight");
  // Answered by the 1–5 rating; older entries answered it with "all good" or a warning sign.
  if (!f.feel && !f.ok && !f.flags.length) out.push("feeling");
  if (!f.energyAm || !f.energyPm) out.push("energy");
  if (!f.dayType) out.push("dayType");
  if (!f.partnerHere) out.push("partner");
  if (!hasDiary) out.push("diary");
  return out;
}

/** Habits of the day without an answer. Movement logged the usual way answers a movement habit. */
export function missingHabits(f: DayFormState, habits: Habit[]): Habit[] {
  const moved = hasMovement({ walkMin: num(f.walk) ?? 0, cardioMin: num(f.cardio) ?? 0 }) || Object.values(f.ex).some(setItem) || f.custom.some((c) => c.name.trim() && setItem(c));
  return habits.filter((h) => !(f.habits[h.id] && markFromRow(h, f.habits[h.id])) && !(h.autoFrom === "movement" && moved));
}

/** How much of the day's record is answered: the required questions plus every habit of the day. */
export function dayAnswers(f: DayFormState, habits: Habit[], weightFromWatch = false, hasDiary = true): { done: number; total: number } {
  const total = REQUIRED + habits.length;
  return { done: total - missingRequired(f, weightFromWatch, hasDiary).length - missingHabits(f, habits).length, total };
}

export const rowFromMark = (m: HabitMark | undefined): HabitRow => ({
  status: m?.status ?? "", detail: m?.detail ?? "", reason: m?.reasonIfNo ?? "", extra: { ...(m?.extra ?? {}) },
  value: m?.value == null ? "" : String(m.value), ...(m?.at ? { at: m.at } : {}),
});

/** A changed answer gets the time it was given, but only on the day it is about. */
export function stampRow(prev: HabitRow | undefined, next: HabitRow, date: string, now = new Date()): HabitRow {
  const { at: _, ...row } = next;
  if (prev && prev.status === next.status && prev.value === next.value) return prev.at ? { ...row, at: prev.at } : row;
  const given = next.status !== "" || next.value !== "";
  return given && date === iso(now) ? { ...row, at: now.toTimeString().slice(0, 5) } : row;
}

/**
 * A habit's form row as a mark, or null when unanswered. For measured habits the
 * status follows the answer (unless the day is marked as rest).
 */
export function markFromRow(h: Habit, row: HabitRow): Omit<HabitMark, "habitId"> | null {
  const measured = h.measure && h.measure.type !== "status";
  let status = row.status;
  let value: number | string | undefined;
  if (measured && row.value !== "" && status !== "rest") {
    const numeric = !["yesno", "choice"].includes(h.measure!.type);
    value = numeric ? Number(row.value) : row.value;
    if (numeric && !Number.isFinite(value as number)) value = undefined;
    else status = statusFromValue(h.measure!, value!);
  }
  if (!status) return null;
  const mark: Omit<HabitMark, "habitId"> = { status };
  if (value !== undefined) mark.value = value;
  if (row.at) mark.at = row.at;
  const detail = row.detail.trim(), reason = row.reason.trim();
  if (detail) mark.detail = detail;
  if (status === "no" && reason) mark.reasonIfNo = reason;
  const extra = Object.fromEntries(Object.entries(row.extra).filter(([, v]) => v));
  if (Object.keys(extra).length) mark.extra = extra;
  return mark;
}

const NOTHING_CARRIED = { ill: false, painOn: false };
/** The stored day as the form shows it, without what is only carried over from the days before. */
export const storedForm = (d: DayEntry | undefined, prevWeight: number | null, habits: Habit[]) => toFormState(d, "light", prevWeight, habits, NOTHING_CARRIED);

/**
 * What the person changed on the form since `base`, written over the stored day: every other
 * answer of that day stays as it is now, whoever wrote it meanwhile. Null when nothing is left.
 */
export function applyForm(stored: DayEntry, base: DayFormState, form: DayFormState, opt: Omit<FromOptions, "keep">, now = new Date()): DayEntry | null {
  const read = (f: DayFormState, labels: FromOptions["labels"]) => fromFormState(stored.date, f, now, { ...opt, labels, keep: stored }) ?? undefined;
  // Marks made by themselves (movement) are never part of `base`, so they get written once.
  const patch = changes(read(base, undefined), read(form, opt.labels));
  for (const h of opt.habits ?? []) {
    const by = form.habits[h.id];
    if (patch.get("habitLog." + h.id) && !(by && markFromRow(h, by)) && stored.habitLog?.some((m) => m.habitId === h.id)) patch.delete("habitLog." + h.id);
  }
  return patch.size ? withChanges(stored, patch) : stored;
}

/** Parts of the form that change as one. */
const AS_ONE: (keyof DayFormState)[][] = [["weight", "weightChoice", "weightTime", "weightCond"], ["flags", "ok", "nightEpisode", "episodeNote", "painOn", "painSet"], ["ill", "illSet"], ["cardio", "cardioWhat"]];
/** Parts with a place for each habit, exercise or reading; each place is on its own. */
const BY_PLACE = ["habits", "ex", "bp", "pain"] as const;

/**
 * The stored day changed under an open form (another device, the watch): its new answers go into
 * the form, except where the person has already changed the same thing here. `was` and `is` are the
 * stored day before and now, `base` the form as it was last saved, `ours` what `base` stores,
 * `start` the form as it was opened. Returns the same objects when there is nothing to take.
 */
export function takeStored(was: DayFormState, is: DayFormState, base: DayFormState, form: DayFormState, ours: DayFormState, start: DayFormState): { base: DayFormState; form: DayFormState } {
  let nextBase = base, nextForm = form;
  const put = (part: object) => { nextBase = { ...nextBase, ...part }; nextForm = { ...nextForm, ...part }; };
  const single = (Object.keys(is) as (keyof DayFormState)[]).filter((k) => !(BY_PLACE as readonly string[]).includes(k) && k !== "tempNew" && k !== "bpNew" && !AS_ONE.some((g) => g.includes(k)));
  for (const keys of [...AS_ONE, ...single.map((k) => [k])]) {
    const pick = (f: DayFormState) => keys.map((k) => f[k]);
    // What this form saved itself comes back too (perhaps tidied up): that is no news.
    if (same(pick(was), pick(is)) || same(pick(is), pick(ours))) continue;
    // "Ill" and the pain block may be ticked only because yesterday was: that isn't an answer yet.
    const carried = (keys.includes("ill") || keys.includes("painOn")) && same(pick(form), pick(start));
    if (!carried && !same(pick(form), pick(base))) continue;
    put(Object.fromEntries(keys.map((k) => [k, is[k]])));
  }
  for (const k of BY_PLACE) {
    const at = (f: DayFormState, p: string) => (f[k] as Record<string, unknown>)[p];
    for (const p of Object.keys(is[k])) {
      if (same(at(was, p), at(is, p)) || same(at(is, p), at(ours, p)) || !same(at(form, p), at(base, p))) continue;
      nextBase = { ...nextBase, [k]: { ...nextBase[k], [p]: at(is, p) } };
      nextForm = { ...nextForm, [k]: { ...nextForm[k], [p]: at(is, p) } };
    }
  }
  return { base: nextBase, form: nextForm };
}
