import { Health } from "@capgo/capacitor-health";
import { changeDays, db, type HealthState, getHealthState, getSettings, saveItems, setHealthState, updateSettings } from "./db";
import { loadLang, makeT, type MessageKey } from "./i18n";
import { addDays, iso } from "./lib/date";
import { activeFromTotal, cleanWorkouts, coveredWorkouts, dayRanges, goneMinutes, type HcAggregate, type HcSample, type HcWorkout, isQuotaError, isSamsung, isWalk, itemKey, type KcalRecord, latestSamsung, mapHealth, MIN_WORKOUT_S, minuteShare, samsungDay, samsungTotal, seenWorkouts, splitByDay, staleWorkouts, type StepDay, type StepRecord, workoutItem } from "./lib/healthMap";
import { collected } from "./lib/layout";
import { applySamsung } from "./lib/samsung";
import type { Settings, SourceKey, WorkoutItem } from "./lib/types";
import { SOURCE_KEYS } from "./lib/types";
import { isNative, onAppActive } from "./native";

type HType = "steps" | "workouts" | "weight" | "bloodPressure" | "sleep" | "restingHeartRate" | "heartRate" | "calories" | "totalCalories" | "basalCalories" | "distance";
const TYPES: Record<SourceKey, HType[]> = {
  steps: ["steps", "distance"], exercise: ["workouts", "heartRate", "calories", "totalCalories", "basalCalories"], weight: ["weight"], bp: ["bloodPressure"], sleep: ["sleep", "restingHeartRate"],
};
const ALL: HType[] = SOURCE_KEYS.flatMap((k) => TYPES[k]);
/** An automatic pull starts with today and yesterday, so the numbers on the screen are fresh at once. */
const NOW_DAYS = 2;
/** Every hour it also looks a week back, and once a day as far as Health Connect allows without history access. */
const RECENT_DAYS = 7;
const RECENT_MS = 3600 * 1000;
const FULL_DAYS = 30;
export const HISTORY_DAYS = 365;
const wanted = (s: Settings) => SOURCE_KEYS.filter((k) => s.sources[k] && collected(s, k)).flatMap((k) => TYPES[k]);

export async function healthAvailable(): Promise<{ ok: boolean; reason?: string }> {
  if (!isNative) return { ok: false };
  try { const a = await Health.isAvailable(); return { ok: a.available, reason: a.reason }; } catch (e) { return { ok: false, reason: (e as Error).message }; }
}

/**
 * Opens the Health Connect permission sheet. Asks for every type, so the
 * per-metric switches can be changed later without asking again.
 */
export async function connectHealth(): Promise<"ok" | "denied" | "unavailable"> {
  if (!(await healthAvailable()).ok) return "unavailable";
  // History access lets us read past the 30 days Health Connect allows by default.
  const status = await Health.requestAuthorization({ read: ALL, write: [], requestHistoryAccess: true });
  if (!status.readAuthorized.length) return "denied";
  await setHealthState({ on: true, history: !!status.historyAccessAuthorized });
  await updateSettings({ healthLinked: true });
  await pullHealth(status.historyAccessAuthorized ? HISTORY_DAYS : FULL_DAYS);
  return "ok";
}

export async function disconnectHealth() {
  await setHealthState({ on: false });
  await updateSettings({ healthLinked: false });
}

export interface TypeReport { type: HType; granted: boolean; count: number; last?: string; sources: string[]; error?: string }

/** Health Connect's merged total for one day; it follows the app priority set in Health Connect. */
async function aggregateDay(start: Date, end: Date, dataType: "steps" | "calories" | "distance" = "steps"): Promise<number> {
  calls++;
  const x = await Health.queryAggregated({ dataType, startDate: start.toISOString(), endDate: end.toISOString(), bucket: "day", aggregation: "sum" });
  return x.samples.reduce((a, b) => a + (b.value || 0), 0);
}

/*
 * Health Connect limits how often an app may read (a periodic and a daily limit; every page of
 * up to 500 records is one call). Reading each day separately cost hundreds of calls a pull and
 * thousands for a year of history, which used the daily limit up on a new phone. So records are
 * read a month at a time and split into days here, and a refusal pauses automatic pulls.
 */
const PAGE = 500;
const WINDOW_DAYS = 31;
/** One workout read returns at most this many; a full answer may be cut short. */
const WORKOUT_LIMIT = 500;
/** After Health Connect refuses for quota, automatic pulls wait this long. */
const QUOTA_PAUSE_MS = 20 * 60 * 1000;
/** What lastError holds when Health Connect refused for quota. */
export const QUOTA = "quota";
let calls = 0;

/** All records of one type between two moments (the plugin pages through them). */
async function read<T>(dataType: HType, start: Date, end: Date, limit = 100_000): Promise<T[]> {
  const s = (await Health.readSamples({ dataType, startDate: start.toISOString(), endDate: end.toISOString(), limit })).samples as T[];
  calls += Math.max(1, Math.ceil(s.length / PAGE));
  return s;
}

type DayRange = ReturnType<typeof dayRanges>[number];

/** Records of one type for these days, read a month at a time and split by day. */
async function readDays<T extends { startDate: string }>(dataType: HType, ranges: DayRange[]): Promise<{ byDay: Map<string, T[]>; all: T[] }> {
  const all: T[] = [];
  for (let i = 0; i < ranges.length; i += WINDOW_DAYS) {
    const w = ranges.slice(i, i + WINDOW_DAYS);
    all.push(...(await read<T>(dataType, w[0].start, w[w.length - 1].end)));
  }
  return { byDay: splitByDay(all, ranges.map((r) => r.date)), all };
}

/**
 * Health Connect's merged daily totals over these days, in one call. Used only for days when
 * Samsung Health wrote nothing but another app did (the phone itself, Google Fit): Health
 * Connect removes their duplicates by its priority list.
 */
async function mergedDaily(dataType: "steps" | "calories" | "distance", ranges: DayRange[]): Promise<Map<string, number>> {
  calls++;
  const x = await Health.queryAggregated({ dataType, startDate: ranges[0].start.toISOString(), endDate: ranges[ranges.length - 1].end.toISOString(), bucket: "day", aggregation: "sum" });
  const out = new Map<string, number>();
  // Buckets are 24 h from the first midnight; +12 h keeps each on its own day across a clock change.
  for (const b of x.samples) {
    const d = iso(new Date(Date.parse(b.startDate) + 12 * 3600 * 1000));
    out.set(d, (out.get(d) ?? 0) + (b.value || 0));
  }
  return out;
}

/** Days with records from some app but none from Samsung Health. */
const othersOnly = <T extends StepRecord>(ranges: DayRange[], byDay: Map<string, T[]>) =>
  ranges.some((r) => { const recs = byDay.get(r.date) ?? []; return recs.length > 0 && !recs.some((x) => isSamsung(x.sourceName)); });

const sourcesOf = (recs: { sourceName?: string }[]) => [...new Set(recs.map((x) => x.sourceName).filter((x): x is string => !!x))];

/**
 * Per-day totals for calories or distance (midnight to midnight), from Samsung's own records
 * like steps. Health Connect's merged total came back empty for active calories on the owner's
 * phone although Samsung had written 135 records, so it is only used for days with no
 * Samsung records but some from another app.
 */
async function readDailyTotals(dataType: "calories" | "distance", days: number): Promise<{ totals: HcAggregate[]; sources: string[] }> {
  const ranges = dayRanges(new Date(), days);
  const { byDay, all } = await readDays<StepRecord>(dataType, ranges);
  const merged = othersOnly(ranges, byDay) ? await mergedDaily(dataType, ranges) : new Map<string, number>();
  return { totals: ranges.map((r) => ({ startDate: r.start.toISOString(), value: samsungTotal(byDay.get(r.date) ?? []) ?? merged.get(r.date) ?? 0 })), sources: sourcesOf(all) };
}

/**
 * Step totals and active minutes per calendar day, midnight to midnight, from Samsung
 * Health's own records (its daily total, else phone and watch merged minute by minute), so
 * another app higher in Health Connect's priority list can't replace the watch's count.
 * A day Samsung Health wrote nothing for falls back to Health Connect's merged count, or to the records as they are.
 */
async function readDailySteps(days: number): Promise<{ steps: HcAggregate[]; activeMin: HcAggregate[]; sources: string[]; latest: string | null }> {
  const ranges = dayRanges(new Date(), days);
  const { byDay, all } = await readDays<StepRecord>("steps", ranges);
  const merged = othersOnly(ranges, byDay) ? await mergedDaily("steps", ranges) : new Map<string, number>();
  const steps: HcAggregate[] = [], activeMin: HcAggregate[] = [];
  for (const r of ranges) {
    const recs = byDay.get(r.date) ?? [];
    // Without Samsung's records: Health Connect's merged count, active minutes from any app's minutes.
    // No merged count when none of these apps is in its list of sources: then the records themselves, as on the widget (HealthSteps.java).
    const any = samsungDay(recs, true);
    const d = samsungDay(recs) ?? (any && { steps: Math.round(merged.get(r.date) || any.steps), activeMin: any.activeMin });
    steps.push({ startDate: r.start.toISOString(), value: d?.steps ?? 0 });
    activeMin.push({ startDate: r.start.toISOString(), value: d?.activeMin ?? 0 });
  }
  return { steps, activeMin, sources: sourcesOf(all), latest: latestSamsung(byDay.get(ranges[ranges.length - 1].date) ?? []) };
}

/** Samsung's latest BMR (kcal a day), when it has one. */
async function latestBmr(): Promise<number | null> {
  const s = await read<{ value: number; startDate: string; sourceName?: string }>("basalCalories", addDays(new Date(), -365), new Date(), 200);
  const own = s.filter((x) => x.value > 0).sort((a, b) => a.startDate.localeCompare(b.startDate));
  return (own.filter((x) => isSamsung(x.sourceName)).at(-1) ?? own.at(-1))?.value ?? null;
}

/** Active calories for days where Samsung wrote none: its total calories minus the resting part. */
async function estimateActiveKcal(days: number, have: HcAggregate[] | undefined, bmr: number | null): Promise<HcAggregate[]> {
  const got = new Map((have ?? []).map((a) => [a.startDate.slice(0, 10), a.value]));
  const missing = dayRanges(new Date(), days).filter((r) => !((got.get(r.start.toISOString().slice(0, 10)) ?? 0) > 0));
  if (!missing.length) return [];
  const { byDay } = await readDays<KcalRecord>("totalCalories", dayRanges(new Date(), days));
  const out: HcAggregate[] = [];
  for (const r of missing) {
    const v = activeFromTotal(byDay.get(r.date) ?? [], bmr, r.start);
    if (v != null && v > 0) out.push({ startDate: r.start.toISOString(), value: v });
  }
  return out;
}

/**
 * A plain-text report of what Health Connect holds for today, to paste to Claude: who writes
 * steps and calories, how long their records are, a few raw records and what the app makes of
 * them. Only today's numbers; nothing leaves the phone unless the person pastes it.
 */
export async function healthReport(): Promise<string> {
  const r = dayRanges(new Date(), 1)[0];
  const at = (x: string) => new Date(x).toTimeString().slice(0, 5);
  const mins = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 60000);
  const lines: string[] = [`Fitnes · Health Connect report · ${new Date().toISOString().slice(0, 16)}`];
  const st = await getHealthState();
  lines.push(`Last pull: ${st?.lastPullAt?.slice(0, 16) ?? "—"} · ~${st?.lastCalls ?? "?"} Health Connect calls${st?.lastError ? ` · error: ${st.lastError}` : ""}`);
  const granted = new Set((await Health.checkAuthorization({ read: ALL, write: [] })).readAuthorized as string[]);
  lines.push(`Permissions: ${ALL.map((t) => `${t}${granted.has(t) ? "+" : "-"}`).join(" ")}`);
  const read = async (dataType: HType) => {
    try { return (await Health.readSamples({ dataType, startDate: r.start.toISOString(), endDate: r.end.toISOString(), limit: 5000 })).samples as (StepRecord & { deviceType?: string })[]; } catch (e) { lines.push(`${dataType}: error ${(e as Error).message}`); return []; }
  };
  const describe = (name: string, recs: (StepRecord & { deviceType?: string })[]) => {
    const groups = new Map<string, typeof recs>();
    recs.forEach((x) => { const k = `${x.sourceName ?? "?"} / ${x.deviceType ?? "?"}`; groups.set(k, [...(groups.get(k) ?? []), x]); });
    lines.push(`${name}: ${recs.length} records`);
    groups.forEach((g, k) => {
      const d = g.map((x) => mins(x.startDate, x.endDate));
      lines.push(`  ${k}: n=${g.length} sum=${Math.round(g.reduce((a, b) => a + b.value, 0))} dur=${Math.min(...d)}–${Math.max(...d)} min`);
    });
    [...recs].sort((a, b) => b.endDate.localeCompare(a.endDate)).slice(0, 8).forEach((x) =>
      lines.push(`    ${at(x.startDate)}–${at(x.endDate)} (${mins(x.startDate, x.endDate)} min) ${Math.round(x.value)} ${x.deviceType ?? "?"} ${x.sourceName ?? "?"}`));
  };
  const steps = granted.has("steps") ? await read("steps") : [];
  describe("Steps", steps);
  const day = samsungDay(steps);
  if (steps.length && !day) lines.push("  No Samsung Health records: the app uses Health Connect's merged count (HC merged).");
  let merged = 0;
  try { merged = await aggregateDay(r.start, r.end); } catch { /* shown as 0 */ }
  lines.push(`  App: steps=${day?.steps ?? "—"} dayTotal=${day?.dayTotal ?? "—"} activeMin=${day?.activeMin ?? "—"} byDevice=${JSON.stringify(day?.byDevice ?? {})} · HC merged=${merged}`);
  if (granted.has("calories")) describe("Active calories", await read("calories"));
  const total = granted.has("totalCalories") ? await read("totalCalories") : [];
  if (granted.has("totalCalories")) describe("Total calories", total);
  let bmr: number | null = null;
  if (granted.has("basalCalories")) { try { bmr = await latestBmr(); } catch { /* none */ } }
  lines.push(`  BMR=${bmr ?? "—"} · active estimate=${activeFromTotal(total as KcalRecord[], bmr, r.start) ?? "—"}`);
  if (granted.has("distance")) describe("Distance (m)", await read("distance"));
  try {
    const w = (await Health.queryWorkouts({ startDate: r.start.toISOString(), endDate: r.end.toISOString(), limit: 50, ascending: true })).workouts as HcWorkout[];
    lines.push(`Workouts: ${w.map((x) => `${x.workoutType} ${at(x.startDate)} ${Math.round(x.duration / 60)} min`).join("; ") || "none"}`);
  } catch { /* none */ }
  try { const m = await minuteWalks(); lines.push(`Walks with steps by the minute, last ${WALKS_DAYS} days: ${m.minutes} of ${m.all}`); } catch { /* none */ }
  return lines.join("\n");
}

const WALKS_DAYS = 14, WALKS_MAX = 15;
/** The last walks from Samsung Health, and how many of them have steps minute by minute (enough to tell how brisk they were). */
async function minuteWalks(): Promise<{ all: number; minutes: number }> {
  const w = (await Health.queryWorkouts({ startDate: addDays(new Date(), -WALKS_DAYS).toISOString(), endDate: new Date().toISOString(), limit: WORKOUT_LIMIT, ascending: true })).workouts as HcWorkout[];
  const walks = w.filter((x) => isWalk(x.workoutType) && isSamsung(x.sourceName) && x.duration >= MIN_WORKOUT_S).slice(-WALKS_MAX);
  let minutes = 0;
  for (const x of walks) {
    const end = x.endDate ?? new Date(Date.parse(x.startDate) + x.duration * 1000).toISOString();
    const recs = (await Health.readSamples({ dataType: "steps", startDate: x.startDate, endDate: end, limit: 1000 })).samples as StepRecord[];
    if (minuteShare(x, recs) >= 0.8) minutes++;
  }
  return { all: walks.length, minutes };
}

/** Today in detail, for the diagnostics: steps per device, active minutes, calories every way. */
export async function todayHealth(): Promise<{ day: StepDay | null; merged: number; walks: { all: number; minutes: number } | null; kcal: { active: number; total: number | null; bmr: number | null; estimate: number | null } }> {
  const r = dayRanges(new Date(), 1)[0];
  const recs = (await Health.readSamples({ dataType: "steps", startDate: r.start.toISOString(), endDate: r.end.toISOString(), limit: 5000 })).samples as StepRecord[];
  const safe = async <T,>(f: () => Promise<T>, d: T) => { try { return await f(); } catch { return d; } };
  const active = await safe(async () => samsungTotal((await Health.readSamples({ dataType: "calories", startDate: r.start.toISOString(), endDate: r.end.toISOString(), limit: 5000 })).samples as StepRecord[]) ?? 0, 0);
  const totalRecs = await safe(async () => (await Health.readSamples({ dataType: "totalCalories", startDate: r.start.toISOString(), endDate: r.end.toISOString(), limit: 5000 })).samples as KcalRecord[], [] as KcalRecord[]);
  const bmr = await safe(latestBmr, null);
  const own = totalRecs.filter((x) => isSamsung(x.sourceName));
  return {
    day: samsungDay(recs), merged: await aggregateDay(r.start, r.end), walks: await safe(minuteWalks, null),
    kcal: { active, total: own.length ? Math.round(own.reduce((a, b) => a + b.value, 0)) : null, bmr, estimate: activeFromTotal(totalRecs, bmr, r.start) },
  };
}

interface TypeRead { samples?: HcSample[]; steps?: HcAggregate[]; activeMin?: HcAggregate[]; workouts?: HcWorkout[]; raw: { startDate: string; sourceName?: string }[]; sources: string[]; latest?: string | null }

async function readType(type: HType, days: number): Promise<TypeRead> {
  const from = addDays(new Date(), -days), to = new Date();
  if (type === "workouts") {
    calls++;
    const w = (await Health.queryWorkouts({ startDate: from.toISOString(), endDate: to.toISOString(), limit: WORKOUT_LIMIT, ascending: true })).workouts as HcWorkout[];
    return { workouts: w, raw: w, sources: sourcesOf(w) };
  }
  if (type === "calories" || type === "distance") {
    const { totals, sources } = await readDailyTotals(type, days);
    return { steps: totals, raw: totals.filter((a) => a.value > 0), sources };
  }
  if (type === "steps") {
    const agg = await readDailySteps(days);
    return { steps: agg.steps, activeMin: agg.activeMin, raw: agg.steps.filter((a) => a.value > 0), sources: agg.sources, latest: agg.latest };
  }
  const s = await read<HcSample & { sourceName?: string }>(type, from, to, 2000);
  return { samples: s, raw: s, sources: sourcesOf(s) };
}

/** What Health Connect actually returns for each type over the last 30 days. */
export async function diagnoseHealth(): Promise<TypeReport[]> {
  if (!isNative) return [];
  const granted = new Set((await Health.checkAuthorization({ read: ALL, write: [] })).readAuthorized as string[]);
  const out: TypeReport[] = [];
  let quota = false;
  for (const type of ALL) {
    const rep: TypeReport = { type, granted: granted.has(type), count: 0, sources: [] };
    if (rep.granted && quota) rep.error = QUOTA;
    else if (rep.granted) {
      try {
        const { raw, sources } = await readType(type, FULL_DAYS);
        rep.count = raw.length;
        rep.last = raw.map((x) => x.startDate).sort().pop();
        rep.sources = sources;
      } catch (e) {
        // Once Health Connect refuses for quota, asking about the other types only spends more.
        quota = isQuotaError(e);
        rep.error = quota ? QUOTA : (e as Error).message || "error";
      }
    }
    out.push(rep);
  }
  return out;
}

let running: Promise<number> | null = null;
/** When a pull last read something from Health Connect. */
let readAt = 0;

/**
 * Reads recent days and updates the log. Returns how many days changed. Without `days` it is an
 * automatic pull: today first, then further back when that is due; it waits while Health
 * Connect's read limit is used up.
 */
export function pullHealth(days?: number): Promise<number> {
  running ??= (days == null ? auto() : run(days)).finally(() => { running = null; });
  return running;
}

async function auto(): Promise<number> {
  const paused = (st: HealthState | undefined) => !!st?.pausedUntil && Date.parse(st.pausedUntil) > Date.now();
  const older = (at: string | undefined, ms: number) => !at || Date.now() - Date.parse(at) > ms;
  if (paused(await getHealthState())) return 0;
  const from = Date.now(), n = await run(NOW_DAYS), st = await getHealthState();
  if (!st?.on || readAt < from || paused(st)) return n;
  const span = older(st.lastFullAt, 20 * RECENT_MS) ? FULL_DAYS : older(st.lastRecentAt, RECENT_MS) ? RECENT_DAYS : 0;
  return span ? n + await run(span) : n;
}

async function run(span: number): Promise<number> {
  const state = await getHealthState();
  if (!isNative || !state?.on) return 0;
  const settings = await getSettings();
  const errors: string[] = [];
  let quota = false;
  calls = 0;
  const began = Date.now();
  const failed = (type: string, e: unknown) => {
    if (isQuotaError(e)) quota = true;
    else errors.push(`${type}: ${(e as Error).message || "error"}`);
  };
  try {
    const granted = new Set((await Health.checkAuthorization({ read: ALL, write: [] })).readAuthorized as string[]);
    const want = new Set(wanted(settings));
    const got: Parameters<typeof mapHealth>[0] = {};
    let lastDataAt = state.lastDataAt;
    // Each type separately: one failing type must not block the others. A quota refusal stops
    // the reading; what was read before it is still saved.
    for (const type of ALL) {
      // Pulse is read per workout; total and resting calories only feed the active-calorie estimate below.
      if (quota || !want.has(type) || !granted.has(type) || type === "heartRate" || type === "totalCalories" || type === "basalCalories") continue;
      try {
        const r = await readType(type, span);
        if (type === "steps") { got.steps = r.steps; got.activeMin = r.activeMin; lastDataAt = r.latest ?? lastDataAt; }
        else if (type === "workouts") got.workouts = r.workouts;
        else if (type === "calories") got.activeKcal = r.steps;
        else if (type === "distance") got.distance = r.steps;
        else if (type === "weight") got.weight = r.samples;
        else if (type === "bloodPressure") got.bp = r.samples;
        else if (type === "sleep") got.sleep = r.samples;
        else got.restingHr = r.samples;
        readAt = Date.now();
      } catch (e) {
        failed(type, e);
      }
    }
    // Samsung often writes total calories but no active ones: rebuild active from the total.
    if (!quota && want.has("calories") && granted.has("totalCalories")) {
      try {
        const bmr = granted.has("basalCalories") ? await latestBmr() : null;
        const est = await estimateActiveKcal(span, got.activeKcal, bmr);
        if (est.length) got.activeKcal = [...(got.activeKcal ?? []).filter((a) => a.value > 0), ...est];
      } catch (e) {
        failed("totalCalories", e);
      }
    }
    await loadLang(settings.lang);
    const t = makeT(settings.lang);
    // Accidental and double workouts are left out, and those deleted in Samsung Health since the
    // last pull go from the app too.
    const raw = got.workouts;
    const from = iso(addDays(new Date(), -span));
    let gone: ReturnType<typeof goneMinutes> | undefined;
    let stale: WorkoutItem[] = [];
    if (raw) {
      got.workouts = cleanWorkouts(raw);
      if (raw.length < WORKOUT_LIMIT) {
        const stored = await storedWorkouts();
        const seen = state.seen ?? (state.lastPullAt ? coveredWorkouts(stored, raw) : []);
        stale = staleWorkouts(stored, raw, got.workouts, new Set(seen), from);
        gone = goneMinutes(stale, raw, got.workouts);
      }
    }
    const data = { ...mapHealth(got), gone };
    // Over the days as they are now: an answer given while the watch was being read stays.
    const changes = await changeDays((days) => applySamsung(days, data, settings.sources, (k) => t(`cardio.${k}` as MessageKey)).changes);
    const stamp = new Date().toISOString();
    await saveItems(stale.map((i) => ({ id: i.id, kind: "workout", deleted: true, updatedAt: stamp }) as WorkoutItem));
    if (got.workouts?.length && !quota) quota = await saveWorkouts(got.workouts, granted.has("heartRate"), errors);
    const nowIso = new Date().toISOString();
    await setHealthState({
      on: true, history: state.history, seen: raw && raw.length < WORKOUT_LIMIT ? seenWorkouts(state.seen, raw, from) : state.seen, lastPullAt: nowIso, lastReadAt: readAt >= began ? new Date(readAt).toISOString() : state.lastReadAt, lastCount: changes.length, lastDataAt, lastCalls: calls,
      lastFullAt: span >= FULL_DAYS && !quota ? nowIso : state.lastFullAt, lastRecentAt: span >= RECENT_DAYS && !quota ? nowIso : state.lastRecentAt,
      ...(quota ? { lastError: QUOTA, pausedUntil: new Date(Date.now() + QUOTA_PAUSE_MS).toISOString() } : errors.length ? { lastError: errors.join("; ") } : {}),
    });
    if (!settings.healthLinked) await updateSettings({ healthLinked: true });
    return changes.length;
  } catch (e) {
    const q = isQuotaError(e);
    await setHealthState({ ...state, lastCalls: calls, lastError: q ? QUOTA : (e as Error).message || "error", ...(q ? { pausedUntil: new Date(Date.now() + QUOTA_PAUSE_MS).toISOString() } : {}) });
    return 0;
  }
}

const storedWorkouts = async () => (await db.items.where("kind").equals("workout").toArray()) as WorkoutItem[];

/**
 * Stores new or changed watch workouts, with average and peak pulse during each.
 * Returns true when Health Connect refused for quota (the pulse of the rest waits for the next pull).
 */
async function saveWorkouts(list: HcWorkout[], withHr: boolean, errors: string[]): Promise<boolean> {
  // Found by day, start and type: records stored by another phone or an older version have other ids.
  const known = new Map((await storedWorkouts()).filter((i) => !i.deleted).sort((a, b) => b.id.localeCompare(a.id)).map((i) => [itemKey(i), i]));
  const fresh: WorkoutItem[] = [];
  let quota = false;
  for (const w of list) {
    const base = workoutItem(w, []);
    const old = known.get(itemKey(base));
    if (old && old.durationMin === base.durationMin && (old.avgHr != null || !withHr)) continue;
    if (withHr && quota) continue;
    let hr: number[] = [];
    if (withHr) {
      try {
        const end = w.endDate ?? new Date(Date.parse(w.startDate) + w.duration * 1000).toISOString();
        hr = (await read<HcSample>("heartRate", new Date(w.startDate), new Date(end), 2000)).map((x) => x.value);
      } catch (e) {
        if (isQuotaError(e)) { quota = true; continue; }
        errors.push(`heartRate: ${(e as Error).message}`);
      }
    }
    fresh.push({ ...workoutItem(w, hr), id: old?.id ?? base.id });
  }
  await saveItems(fresh);
  return quota;
}

/** Numbers read this recently are fresh enough when the app comes back to the screen. */
const FRESH_MS = 60 * 1000;
const OPEN_EVERY_MS = 5 * 60 * 1000;
/** Health Connect refuses an app it doesn't see on the screen yet: right after opening, try again. */
const AGAIN_MS = [1500, 4000, 10_000];

let opening: Promise<void> | null = null;
const seen = () => document.visibilityState === "visible";

/** Reads as soon as the app is on the screen, and again for a while if that was too early. */
function pullOnOpen(): Promise<void> {
  opening ??= (async () => {
    for (const wait of [0, ...AGAIN_MS]) {
      if (wait) await new Promise((r) => setTimeout(r, wait));
      // A read begun while the app was hidden is let through first; it may well have been refused.
      if (running) await running;
      if (!seen() || Date.now() - readAt < FRESH_MS) return;
      const from = Date.now();
      await pullHealth();
      const st = await getHealthState();
      if (readAt >= from || !st?.on || (st.pausedUntil && Date.parse(st.pausedUntil) > Date.now())) return;
    }
  })().finally(() => { opening = null; });
  return opening;
}

/** Reads on start, whenever the app comes back to the screen, and every few minutes while it is there. */
export function startAutoHealth() {
  if (!isNative) return;
  const open = () => { if (seen()) void pullOnOpen(); };
  open();
  document.addEventListener("visibilitychange", open);
  onAppActive(open);
  // Only on the screen: hidden, the app isn't allowed to read, and a refused try helps nobody.
  setInterval(() => { if (seen()) void pullHealth(); }, OPEN_EVERY_MS);
}

export const openHealthSettings = () => Health.openHealthConnectSettings();
