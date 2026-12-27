import { iso } from "./date";
import { emptySamsung, type SamsungData } from "./samsung";
import type { WorkoutItem } from "./types";

/** Shapes returned by the health plugin (only the fields used here). */
export interface HcAggregate { startDate: string; value: number }
export interface HcWorkout { workoutType: string; duration: number; startDate: string; endDate?: string; totalDistance?: number; totalEnergyBurned?: number; sourceName?: string; platformId?: string }
export interface HcSample { value: number; startDate: string; endDate: string; systolic?: number; diastolic?: number; sleepState?: string; sourceName?: string }

const WALK = new Set(["walking", "hiking", "runningTreadmill", "wheelchairWalkPace", "stairClimbing", "stairs"]);
const CARDIO: Record<string, string> = {
  running: "run", cycling: "cycle", handCycling: "cycle", bikingStationary: "bike",
  swimming: "pool", swimmingPool: "pool", swimmingOpenWater: "pool",
  elliptical: "elliptical", rowing: "rower", rowingMachine: "rower",
};
const hm = (d: Date) => d.toTimeString().slice(0, 5);
/** Strength sessions are logged by hand with sets and reps; they don't count as cardio. */
const STRENGTH = /strength|weightlifting|calisthenics|plank|crunch|lunge|deadlift|press|curl|raise/i;
export const isWalk = (type: string) => WALK.has(type);

/** Workouts shorter than this are taps by accident on the watch, not training. */
export const MIN_WORKOUT_S = 60;

const spanOf = (w: HcWorkout) => {
  const s = Date.parse(w.startDate);
  return { s, e: Math.max(s + w.duration * 1000, w.endDate ? Date.parse(w.endDate) : 0) };
};

/**
 * The workouts to keep: without accidental ones, and each stretch of time once. When two apps
 * recorded the same walk (Samsung Health and Google Fit, say), Samsung's record wins, then the
 * longer one. A record that overlaps the kept ones by half or more is the same activity and is
 * dropped; a smaller overlap stays, with only its own part of the time counted.
 */
export function cleanWorkouts(list: HcWorkout[]): HcWorkout[] {
  const kept: { w: HcWorkout; s: number; e: number }[] = [];
  const order = list.filter((w) => w.duration >= MIN_WORKOUT_S)
    .sort((a, b) => Number(isSamsung(b.sourceName)) - Number(isSamsung(a.sourceName)) || b.duration - a.duration);
  for (const w of order) {
    const { s, e } = spanOf(w);
    const shared = kept.reduce((sum, k) => sum + Math.max(0, Math.min(e, k.e) - Math.max(s, k.s)), 0);
    if (shared >= (e - s) / 2) continue;
    kept.push({ w: shared > 0 ? { ...w, duration: Math.max(0, w.duration - shared / 1000) } : w, s, e });
  }
  return kept.map((k) => k.w).sort((a, b) => a.startDate.localeCompare(b.startDate));
}

export const itemKey = (w: { date: string; start: string; type: string }) => `${w.date}|${w.start}|${w.type}`;
const workoutKey = (w: HcWorkout) => itemKey({ date: iso(new Date(w.startDate)), start: hm(new Date(w.startDate)), type: w.workoutType });

/**
 * Which stored workouts no longer belong: deleted in Samsung Health, recorded by accident, or
 * a second copy of the same one (another phone or app). `raw` is what Health Connect returned
 * for the days from `from` on, `kept` the same list after cleanWorkouts.
 *
 * Only workouts this phone has read before (`seen`, by key) can count as deleted, so a
 * new phone whose Samsung Health is still filling up never erases another phone's history.
 * If everything disappears at once, that is the source being switched off, not deletions.
 */
export function staleWorkouts(stored: WorkoutItem[], raw: HcWorkout[], kept: HcWorkout[], seen: ReadonlySet<string>, from: string): WorkoutItem[] {
  const live = stored.filter((i) => !i.deleted && i.date >= from);
  const keep = new Set(kept.map(workoutKey));
  const inRaw = new Set(raw.map(workoutKey));
  const first = new Map<string, WorkoutItem>();
  for (const i of [...live].sort((a, b) => a.id.localeCompare(b.id))) if (!first.has(itemKey(i))) first.set(itemKey(i), i);
  const gone = live.filter((i) => !inRaw.has(itemKey(i)) && seen.has(itemKey(i)));
  const outage = !raw.length && gone.length > 2;
  return live.filter((i) => {
    const k = itemKey(i);
    if (first.get(k) !== i) return true;
    if (keep.has(k)) return false;
    return inRaw.has(k) || i.durationMin < 1 || (seen.has(k) && !outage);
  });
}

/**
 * What counts as already read on the first pull after this check was added: Samsung's workouts
 * between the earliest and the latest one Health Connect holds. That stretch is clearly covered,
 * so one missing from it was deleted on the watch earlier.
 */
export function coveredWorkouts(stored: WorkoutItem[], raw: HcWorkout[]): string[] {
  const at = raw.filter((w) => isSamsung(w.sourceName)).map((w) => { const d = new Date(w.startDate); return `${iso(d)} ${hm(d)}`; }).sort();
  if (at.length < 2) return [];
  return stored.filter((i) => { const x = `${i.date} ${i.start}`; return !i.deleted && isSamsung(i.source) && x > at[0] && x < at[at.length - 1]; }).map(itemKey);
}

/** Minutes per day that no longer count (deleted, accidental or double workouts), for applySamsung. */
export function goneMinutes(stale: WorkoutItem[], raw: HcWorkout[], kept: HcWorkout[]): NonNullable<SamsungData["gone"]> {
  const out: NonNullable<SamsungData["gone"]> = {};
  const add = (date: string, type: string, minutes: number) => {
    if (STRENGTH.test(type)) return;
    const d = (out[date] ??= { walk: 0, cardio: 0 });
    if (isWalk(type)) d.walk += minutes; else d.cardio += minutes;
  };
  const keep = new Set(kept.map(workoutKey));
  const dropped = raw.filter((w) => !keep.has(workoutKey(w)));
  const counted = new Set(dropped.map(workoutKey));
  for (const w of dropped) add(iso(new Date(w.startDate)), w.workoutType, w.duration / 60);
  for (const i of stale) if (!counted.has(itemKey(i))) add(i.date, i.type, i.durationMin);
  return out;
}

/** The workouts read just now, added to the ones this phone had seen before the window it read. */
export function seenWorkouts(before: string[] | undefined, raw: HcWorkout[], from: string): string[] {
  return [...new Set([...(before ?? []).filter((k) => k.slice(0, 10) < from), ...raw.map(workoutKey)])];
}

/**
 * Converts Health Connect readings into the same structure the Samsung export
 * import uses, so both paths update days through one function.
 * Timestamps are ISO instants; days and hours are taken in the phone's time zone.
 */
export function mapHealth(input: {
  steps?: HcAggregate[]; workouts?: HcWorkout[]; weight?: HcSample[]; bp?: HcSample[]; sleep?: HcSample[]; restingHr?: HcSample[];
  activeKcal?: HcAggregate[]; distance?: HcAggregate[]; activeMin?: HcAggregate[];
}): SamsungData {
  const out = emptySamsung();
  out.sleep = {};
  out.restingHr = {};
  for (const s of input.steps ?? []) {
    const n = Math.round(s.value);
    if (n > 0) out.steps[iso(new Date(s.startDate))] = n;
  }
  if (input.steps) out.kinds.push("steps");
  for (const w of input.workouts ?? []) {
    const minutes = w.duration / 60;
    if (!(minutes > 0)) continue;
    if (STRENGTH.test(w.workoutType)) continue;
    out.exercise.push({ date: iso(new Date(w.startDate)), minutes, walk: WALK.has(w.workoutType), cardio: CARDIO[w.workoutType] });
  }
  if (input.workouts) out.kinds.push("exercise");
  for (const s of input.weight ?? []) {
    const d = new Date(s.startDate);
    if (s.value > 0) out.weight.push({ date: iso(d), hour: d.getHours(), time: d.getTime(), weight: Math.round(s.value * 100) / 100 });
  }
  if (input.weight) out.kinds.push("weight");
  const bpSeen = new Set<string>();
  for (const s of input.bp ?? []) {
    const d = new Date(s.startDate);
    if (!s.systolic || !s.diastolic) continue;
    // One reading written by two apps is still one reading.
    const key = `${Math.floor(d.getTime() / 60_000)}|${Math.round(s.systolic)}|${Math.round(s.diastolic)}`;
    if (bpSeen.has(key)) continue;
    bpSeen.add(key);
    out.bp.push({ date: iso(d), hour: d.getHours(), time: d.getTime(), sys: Math.round(s.systolic), dia: Math.round(s.diastolic), pulse: null });
  }
  if (input.bp) out.kinds.push("bp");
  Object.assign(out.sleep, sleepByDay(input.sleep ?? []));
  out.activeKcal = {};
  out.distanceKm = {};
  out.activeMin = {};
  for (const s of input.activeMin ?? []) if (s.value > 0) out.activeMin[iso(new Date(s.startDate))] = Math.round(s.value);
  for (const s of input.activeKcal ?? []) if (s.value > 0) out.activeKcal[iso(new Date(s.startDate))] = Math.round(s.value);
  for (const s of input.distance ?? []) if (s.value > 0) out.distanceKm[iso(new Date(s.startDate))] = Math.round(s.value / 10) / 100;
  // Samsung's reading goes last, so it wins over another app's for the same day.
  for (const s of [...(input.restingHr ?? [])].sort((a, b) => Number(isSamsung(a.sourceName)) - Number(isSamsung(b.sourceName)))) {
    if (s.value > 0) out.restingHr[iso(new Date(s.startDate))] = Math.round(s.value);
  }
  return out;
}

/**
 * Calendar days in the phone's time zone, newest last: [local midnight, next local midnight),
 * the last one ending now. Built from calendar dates, so 23- and 25-hour days around
 * daylight-saving changes stay exact.
 */
export function dayRanges(now: Date, days: number): { date: string; start: Date; end: Date }[] {
  const out: { date: string; start: Date; end: Date }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i + 1);
    out.push({ date: iso(start), start, end: next.getTime() > now.getTime() ? now : next });
  }
  return out;
}

/**
 * Records of a longer read split by the local calendar day each one starts on, for the given
 * days only (a record that starts before the first day is dropped). Reading a month at once
 * and splitting here costs Health Connect a call per 500 records instead of one per day.
 */
export function splitByDay<T extends { startDate: string }>(records: T[], dates: string[]): Map<string, T[]> {
  const out = new Map(dates.map((d) => [d, [] as T[]]));
  for (const r of records) out.get(iso(new Date(r.startDate)))?.push(r);
  return out;
}

/** Health Connect refused because the app read too often ("API call quota exceeded"). */
export const isQuotaError = (e: unknown) => /quota|rate.?limit/i.test(e instanceof Error ? e.message : String(e));

export interface StepRecord { startDate: string; endDate: string; value: number; sourceName?: string; deviceType?: string }

export const isSamsung = (source: string | undefined) => !!source && /shealth|samsung/i.test(source);

/** Steps per minute from which a minute counts as active (an easy walk is ~60–90, brisk ≥ 100). */
export const ACTIVE_SPM = 40;
/** At most this much is added for steps that reach Health Connect only in the daily total. */
const MAX_ACTIVE_SCALE = 1.5;

export interface StepDay {
  steps: number;
  /** Samsung's own running daily total, when it writes one (a record covering most of the day). */
  dayTotal?: number;
  /** Minutes with at least ACTIVE_SPM steps (Health Connect has no "active time"; this rebuilds it from steps). */
  activeMin: number;
  /** Steps per recording device, for the diagnostics. */
  byDevice: Record<string, number>;
}

/**
 * Samsung Health's step total for one day, the way Samsung itself counts it: phone and
 * watch each count on their own, and for every minute the device that counted more wins.
 * Each record's steps are spread evenly over its minutes, so records that are shifted by a
 * few seconds between devices (which made slices count twice before) land in the same minute.
 * Exact duplicate records are dropped. Returns null when Samsung Health wrote nothing that day.
 */
/** A record that spans most of a day is a daily summary, not steps taken in that time. */
export const DAY_LONG_MS = 12 * 3600 * 1000;
const isDayLong = (r: StepRecord) => Date.parse(r.endDate) - Date.parse(r.startDate) >= DAY_LONG_MS;

export function samsungDay(records: StepRecord[], anySource = false): StepDay | null {
  // anySource: count every app's records the same way, for days Samsung Health wrote nothing.
  const all = records.filter((r) => (anySource || isSamsung(r.sourceName)) && r.value > 0);
  if (!all.length) return null;
  // Samsung also writes its running daily total as one record ending at 23:59. That number is
  // exactly what Samsung Health shows, so it wins; spreading it over the day would add it twice.
  const daily = all.filter(isDayLong);
  const dayTotal = daily.length ? Math.max(...daily.map((r) => r.value)) : undefined;
  const own = all.filter((r) => !isDayLong(r));
  if (!own.length) return { steps: Math.round(dayTotal ?? 0), dayTotal, activeMin: 0, byDevice: {} };
  const seen = new Set<string>();
  const perDevice = new Map<string, Map<number, number>>();
  const byDevice: Record<string, number> = {};
  for (const r of own) {
    const dev = r.deviceType ?? "unknown";
    const key = `${dev}|${r.startDate}|${r.endDate}|${r.value}`;
    if (seen.has(key)) continue;
    seen.add(key);
    byDevice[dev] = (byDevice[dev] ?? 0) + r.value;
    const s = Date.parse(r.startDate), e0 = Date.parse(r.endDate), e = e0 > s ? e0 : s + 60_000;
    const minutes = perDevice.get(dev) ?? new Map<number, number>();
    for (let m = Math.floor(s / 60_000); m * 60_000 < e; m++) {
      const overlap = Math.min(e, (m + 1) * 60_000) - Math.max(s, m * 60_000);
      if (overlap > 0) minutes.set(m, (minutes.get(m) ?? 0) + (r.value * overlap) / (e - s));
    }
    perDevice.set(dev, minutes);
  }
  const best = new Map<number, number>();
  perDevice.forEach((minutes) => minutes.forEach((v, m) => best.set(m, Math.max(best.get(m) ?? 0, v))));
  let steps = 0, activeMin = 0;
  best.forEach((v) => { steps += v; if (v >= ACTIVE_SPM) activeMin++; });
  Object.keys(byDevice).forEach((k) => (byDevice[k] = Math.round(byDevice[k])));
  // The watch's own steps may reach Health Connect only inside Samsung's daily total, without
  // minute records: count them as active in the same share as the steps we can see (capped).
  if (dayTotal && steps > 0 && dayTotal > steps) activeMin = Math.round(activeMin * Math.min(MAX_ACTIVE_SCALE, dayTotal / steps));
  return { steps: Math.round(dayTotal ?? steps), dayTotal, activeMin, byDevice };
}

export interface KcalRecord { startDate: string; endDate: string; value: number; sourceName?: string }

/**
 * Active calories rebuilt from Samsung's total calories, for when Samsung writes no active
 * ones: the total minus the resting part. The resting rate is Samsung's BMR when it has
 * one, else the day's own night rate (01:00–05:00, from short records only), which is
 * mostly resting. Null when neither is available.
 */
export function activeFromTotal(records: KcalRecord[], bmrPerDay: number | null, dayStart: Date): number | null {
  const seen = new Set<string>();
  const own = records.filter((r) => {
    const k = `${r.startDate}|${r.endDate}|${r.value}`;
    if (!isSamsung(r.sourceName) || r.value <= 0 || seen.has(k)) return false;
    seen.add(k);
    return true;
  }).map((r) => ({ s: Date.parse(r.startDate), e: Math.max(Date.parse(r.endDate), Date.parse(r.startDate) + 60_000), v: r.value }));
  if (!own.length) return null;
  const t0 = dayStart.getTime(), dayEnd = t0 + 1440 * 60_000;
  const total = own.reduce((a, r) => a + r.v, 0);
  const lastEnd = Math.min(dayEnd, Math.max(...own.map((r) => r.e)));
  let perMin = bmrPerDay && bmrPerDay > 0 ? bmrPerDay / 1440 : null;
  if (perMin == null) {
    const ws = t0 + 60 * 60_000, we = t0 + 300 * 60_000;
    let kcal = 0, covered = 0;
    for (const r of own) {
      if (r.e - r.s > 60 * 60_000) continue; // a long record says nothing about the night alone
      const o = Math.min(we, r.e) - Math.max(ws, r.s);
      if (o > 0) { kcal += (r.v * o) / (r.e - r.s); covered += o / 60_000; }
    }
    if (covered >= 120) perMin = kcal / covered;
  }
  if (perMin == null) return null;
  return Math.max(0, Math.round(total - perMin * ((lastEnd - t0) / 60_000)));
}

/**
 * Samsung's total of an additive quantity for one day (active calories, distance): its daily
 * summary record when there is one, else the records merged per device and minute like steps.
 */
export const samsungTotal = (records: StepRecord[]): number | null => samsungDay(records)?.steps ?? null;

/** The day's step total (see samsungDay). */
export const samsungSteps = (records: StepRecord[]): number | null => samsungDay(records)?.steps ?? null;

/** End of the latest Samsung step record: how fresh Samsung Health's data in Health Connect is. */
export function latestSamsung(records: StepRecord[]): string | null {
  // The daily summary always ends at 23:59, so it says nothing about freshness.
  const ends = records.filter((r) => isSamsung(r.sourceName) && r.value > 0 && !isDayLong(r)).map((r) => r.endDate).sort();
  return ends.at(-1) ?? null;
}

export interface SleepDay { minutes: number; start: string; end: string; /** Daytime sleep on the same day, minutes. */ napMin: number }

/**
 * Night sleep per wake-up date, kept apart from daytime naps.
 * Sleep records closer than 45 minutes form one session. A day's main sleep is its
 * longest session that ends before 15:00 (or simply the longest one); other sessions
 * ending that day count as naps. Awake and in-bed stages are not sleep.
 * When several apps recorded a night, Samsung's record is used, or else the longest one:
 * adding them up made one night count twice.
 */
export function sleepByDay(samples: HcSample[]): Record<string, SleepDay> {
  const bySource = new Map<string, HcSample[]>();
  for (const s of samples) bySource.set(s.sourceName ?? "", [...(bySource.get(s.sourceName ?? "") ?? []), s]);
  if (bySource.size <= 1) return sleepOf(samples);
  const out: Record<string, SleepDay> = {};
  const own: Record<string, boolean> = {};
  for (const [source, list] of bySource) {
    const samsung = isSamsung(source);
    for (const [date, d] of Object.entries(sleepOf(list))) {
      if (!out[date] || (samsung && !own[date]) || (samsung === !!own[date] && d.minutes > out[date].minutes)) { out[date] = d; own[date] = samsung; }
    }
  }
  return out;
}

/** Nights and naps from one app's records; time covered by two records counts once. */
function sleepOf(samples: HcSample[]): Record<string, SleepDay> {
  const parts = samples
    .filter((s) => s.sleepState !== "awake" && s.sleepState !== "inBed" && s.value > 0)
    .map((s) => ({ s: Date.parse(s.startDate), e: Date.parse(s.endDate), m: s.value }))
    .sort((a, b) => a.s - b.s);
  const sessions: { s: number; e: number; m: number }[] = [];
  for (const p of parts) {
    const last = sessions[sessions.length - 1];
    if (last && p.s - last.e <= 45 * 60000) {
      const len = p.e - p.s, fresh = p.e - Math.max(p.s, last.e);
      if (fresh > 0) last.m += len > 0 ? (p.m * fresh) / len : p.m;
      last.e = Math.max(last.e, p.e);
    }
    else sessions.push({ ...p });
  }
  const byDay = new Map<string, typeof sessions>();
  for (const x of sessions) {
    const d = iso(new Date(x.e));
    byDay.set(d, [...(byDay.get(d) ?? []), x]);
  }
  const out: Record<string, SleepDay> = {};
  for (const [date, list] of byDay) {
    const night = list.filter((x) => new Date(x.e).getHours() < 15);
    const main = (night.length ? night : list).reduce((a, b) => (b.m > a.m ? b : a));
    out[date] = {
      minutes: Math.round(main.m), start: hm(new Date(main.s)), end: hm(new Date(main.e)),
      napMin: Math.round(list.filter((x) => x !== main).reduce((a, b) => a + b.m, 0)),
    };
  }
  return out;
}

/**
 * A workout as stored by the app; pulse is filled in from heart-rate samples during it.
 * The id comes from the start time and type, so two phones reading the same walk write one record.
 */
export function workoutItem(w: HcWorkout, hr: number[], now = new Date()): WorkoutItem {
  const start = new Date(w.startDate);
  const end = w.endDate ? new Date(w.endDate) : new Date(start.getTime() + w.duration * 1000);
  const item: WorkoutItem = {
    id: `wo-${iso(start)}-${hm(start).replace(":", "")}-${w.workoutType}`,
    kind: "workout",
    date: iso(start), type: w.workoutType, start: hm(start), end: hm(end),
    durationMin: Math.round(w.duration / 60),
    updatedAt: now.toISOString(),
  };
  if (w.totalDistance) item.distanceKm = Math.round(w.totalDistance / 10) / 100;
  if (w.totalEnergyBurned) item.kcal = Math.round(w.totalEnergyBurned);
  if (w.sourceName) item.source = w.sourceName;
  const beats = hr.filter((v) => v > 30 && v < 230);
  if (beats.length) {
    item.avgHr = Math.round(beats.reduce((a, b) => a + b, 0) / beats.length);
    item.maxHr = Math.round(Math.max(...beats));
  }
  return item;
}

/** The share of a walk's minutes for which Samsung Health wrote separate steps (a record of two minutes at most). */
export function minuteShare(w: { startDate: string; endDate?: string; duration: number }, recs: StepRecord[]): number {
  const M = 60_000, from = Date.parse(w.startDate), to = w.endDate ? Date.parse(w.endDate) : from + w.duration * 1000;
  const all = Math.max(1, Math.round((to - from) / M)), seen = new Set<number>();
  for (const r of recs) {
    const a = Date.parse(r.startDate), b = Date.parse(r.endDate);
    if (!isSamsung(r.sourceName) || r.value <= 0 || b - a > 2 * M) continue;
    for (let m = Math.floor(Math.max(a, from) / M); m * M < Math.min(Math.max(b, a + 1), to); m++) seen.add(m);
  }
  return Math.min(1, seen.size / all);
}
