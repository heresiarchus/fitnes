import { describe, expect, it } from "vitest";
import { cleanWorkouts, coveredWorkouts, dayRanges, goneMinutes, type HcWorkout, itemKey, mapHealth, seenWorkouts, sleepByDay, staleWorkouts, workoutItem } from "./healthMap";
import { applySamsung } from "./samsung";

const at = (y: number, m: number, d: number, h: number, min = 0) => new Date(y, m - 1, d, h, min).toISOString();

describe("Health Connect mapping", () => {
  const data = mapHealth({
    steps: [{ startDate: at(2026, 11, 11, 0), value: 6412.4 }, { startDate: at(2026, 11, 12, 0), value: 0 }],
    workouts: [
      { workoutType: "walking", duration: 1260, startDate: at(2026, 11, 11, 8) },
      { workoutType: "walking", duration: 900, startDate: at(2026, 11, 11, 19) },
      { workoutType: "bikingStationary", duration: 1800, startDate: at(2026, 11, 11, 20) },
      { workoutType: "traditionalStrengthTraining", duration: 1200, startDate: at(2026, 11, 11, 21) },
    ],
    weight: [{ value: 136.24, startDate: at(2026, 11, 11, 7, 30), endDate: at(2026, 11, 11, 7, 30) }],
    bp: [{ value: 0, systolic: 131.6, diastolic: 84.2, startDate: at(2026, 11, 11, 20, 5), endDate: at(2026, 11, 11, 20, 5) }],
    sleep: [
      { value: 400, startDate: at(2026, 11, 10, 23, 40), endDate: at(2026, 11, 11, 6, 50) },
      { value: 20, sleepState: "awake", startDate: at(2026, 11, 11, 3, 0), endDate: at(2026, 11, 11, 3, 20) },
    ],
    restingHr: [{ value: 61.7, startDate: at(2026, 11, 11, 0), endDate: at(2026, 11, 11, 0) }],
  });

  it("puts readings on the local day and keeps walking apart from cardio", () => {
    expect(data.steps).toEqual({ "2026-11-11": 6412 });
    expect(data.exercise).toEqual([
      { date: "2026-11-11", minutes: 21, walk: true, cardio: undefined },
      { date: "2026-11-11", minutes: 15, walk: true, cardio: undefined },
      { date: "2026-11-11", minutes: 30, walk: false, cardio: "bike" },
    ]);
    expect(data.sleep).toEqual({ "2026-11-11": { minutes: 400, start: "23:40", end: "06:50", napMin: 0 } });
    expect(data.restingHr).toEqual({ "2026-11-11": 62 });
  });

  it("updates a day through the shared apply step, honouring source switches", () => {
    const all = { steps: true, exercise: true, weight: true, bp: true, sleep: true };
    const r = applySamsung({}, data, all, (k) => k, new Date(at(2026, 11, 11, 22)));
    expect(r.changes).toHaveLength(1);
    expect(r.changes[0]).toMatchObject({
      date: "2026-11-11", steps: 6412, walkMin: 36, cardioMin: 30, cardioWhat: "bike", weight: 136.24, weightCond: "morning",
      bp: { e1: { sys: 132, dia: 84, pulse: null } }, sleepMin: 400, sleepStart: "23:40", sleepEnd: "06:50", restingHr: 62,
    });
    const manual = applySamsung({}, data, { ...all, weight: false, bp: false, sleep: false }, (k) => k).changes[0];
    expect(manual.weight).toBeUndefined();
    expect(manual.sleepMin).toBeUndefined();
    // A second pull of the same data changes nothing.
    expect(applySamsung({ "2026-11-11": r.changes[0] }, data, all, (k) => k).changes).toEqual([]);
  });
});

describe("calendar day ranges for step totals", () => {
  it("runs from local midnight to midnight, the last day ending now", () => {
    const now = new Date(2026, 10, 12, 9, 37);
    const r = dayRanges(now, 3);
    expect(r.map((x) => x.date)).toEqual(["2026-11-10", "2026-11-11", "2026-11-12"]);
    expect(r[0].start).toEqual(new Date(2026, 10, 10, 0, 0));
    expect(r[1].end).toEqual(new Date(2026, 10, 12, 0, 0));
    expect(r[2].end).toEqual(now);
    // Each day is labelled by its own date, never by the previous one.
    for (const x of r) expect(x.start.getHours()).toBe(0);
  });
  it("keeps whole days across a month boundary", () => {
    const r = dayRanges(new Date(2026, 11, 1, 12, 0), 2);
    expect(r.map((x) => x.date)).toEqual(["2026-11-30", "2026-12-01"]);
  });
});

describe("night sleep apart from naps", () => {
  const ses = (s: string, e: string, m: number) => ({ value: m, startDate: new Date(s).toISOString(), endDate: new Date(e).toISOString() });
  it("takes the longest night session and counts a daytime nap separately", () => {
    const r = sleepByDay([
      ses("2025-11-15T04:10", "2025-11-15T10:40", 380),
      ses("2025-11-15T19:16", "2025-11-15T20:31", 75),
    ]);
    expect(r["2025-11-15"]).toEqual({ minutes: 380, start: "04:10", end: "10:40", napMin: 75 });
  });
  it("joins pieces of one night split by short wake-ups", () => {
    const r = sleepByDay([
      ses("2025-11-13T23:40", "2025-11-14T02:00", 140),
      ses("2025-11-14T02:20", "2025-11-14T07:00", 280),
      { value: 20, sleepState: "awake", startDate: new Date("2025-11-14T02:00").toISOString(), endDate: new Date("2025-11-14T02:20").toISOString() },
    ]);
    expect(r["2025-11-14"]).toEqual({ minutes: 420, start: "23:40", end: "07:00", napMin: 0 });
  });
});

describe("workout records", () => {
  it("keeps type, times, distance and pulse", () => {
    const w = workoutItem({ workoutType: "walking", duration: 1500, startDate: new Date(2026, 10, 12, 18, 5).toISOString(), endDate: new Date(2026, 10, 12, 18, 30).toISOString(), totalDistance: 2140, platformId: "abc", sourceName: "com.sec.android.app.shealth" }, [95, 110, 102, 0], new Date(0));
    expect(w).toMatchObject({ id: "wo-2026-11-12-1805-walking", kind: "workout", date: "2026-11-12", type: "walking", start: "18:05", end: "18:30", durationMin: 25, distanceKm: 2.14, avgHr: 102, maxHr: 110 });
  });
});

describe("splitByDay / isQuotaError", () => {
  it("puts each record on the local day it starts and drops days outside", async () => {
    const { splitByDay } = await import("./healthMap");
    const at = (y: number, m: number, d: number, h: number) => new Date(y, m, d, h).toISOString();
    const recs = [{ startDate: at(2026, 11, 1, 23) }, { startDate: at(2026, 11, 2, 0) }, { startDate: at(2026, 10, 30, 12) }];
    const by = splitByDay(recs, ["2026-12-01", "2026-12-02"]);
    expect(by.get("2026-12-01")).toHaveLength(1);
    expect(by.get("2026-12-02")).toHaveLength(1);
    expect([...by.keys()]).toEqual(["2026-12-01", "2026-12-02"]);
  });
  it("recognises Health Connect's quota refusal", async () => {
    const { isQuotaError } = await import("./healthMap");
    expect(isQuotaError(new Error("android.health.connect.HealthConnectException: API call quota exceeded, availableQuota: 0.3 requested: 1"))).toBe(true);
    expect(isQuotaError(new Error("Rate limited request quota has been exceeded"))).toBe(true);
    expect(isQuotaError(new Error("SecurityException: permission denied"))).toBe(false);
  });
});

describe("each workout once, and only real ones", () => {
  const SH = "com.sec.android.app.shealth", FIT = "com.google.android.apps.fitness";
  const wo = (h: number, m: number, min: number, sourceName = SH, workoutType = "walking"): HcWorkout => {
    const s = new Date(2026, 10, 12, h, m);
    return { workoutType, duration: min * 60, startDate: s.toISOString(), endDate: new Date(s.getTime() + min * 60_000).toISOString(), sourceName };
  };
  const stored = (w: HcWorkout, id?: string) => ({ ...workoutItem(w, []), ...(id ? { id } : {}) });
  const all = { steps: true, exercise: true, weight: true, bp: true, sleep: true };
  const day = "2026-11-12", from = "2026-11-06";

  it("keeps Samsung's record of a walk two apps wrote, and drops taps by accident", () => {
    const list = [wo(8, 1, 24, FIT), wo(8, 0, 22), wo(12, 0, 0.4), wo(18, 0, 15)];
    expect(cleanWorkouts(list).map((w) => [w.sourceName, w.duration / 60])).toEqual([[SH, 22], [SH, 15]]);
    // Different activities that touch for a moment both stay; the shared minutes count once.
    expect(cleanWorkouts([wo(8, 0, 30), wo(8, 25, 20, SH, "running")]).map((w) => w.duration / 60)).toEqual([30, 15]);
  });

  it("removes what was deleted on the watch, together with its minutes", () => {
    const a = wo(8, 0, 22), b = wo(18, 0, 15);
    const items = [stored(a), stored(b)];
    const seen = new Set(seenWorkouts(undefined, [a, b], from));
    const stale = staleWorkouts(items, [a], cleanWorkouts([a]), seen, from);
    expect(stale.map((i) => i.start)).toEqual(["18:00"]);
    const apply = (raw: HcWorkout[], walkMin: number) => {
      const kept = cleanWorkouts(raw), gone = goneMinutes(staleWorkouts(items, raw, kept, seen, from), raw, kept);
      return applySamsung({ [day]: { date: day, updatedAt: "", walkMin, feel: 4 } }, { ...mapHealth({ workouts: kept }), gone }, all, (k) => k).changes[0];
    };
    expect(apply([a], 37)).toMatchObject({ walkMin: 22, feel: 4 });
    const none = apply([], 37);
    expect(none.walkMin).toBeUndefined();
    expect(none.feel).toBe(4);
    // More than the workouts ever gave: typed by hand, so it stays.
    expect(apply([], 90)).toBeUndefined();
  });

  it("never treats another phone's history, or a source that went silent, as deleted", () => {
    const items = [stored(wo(8, 0, 22)), stored(wo(12, 0, 30)), stored(wo(18, 0, 15))];
    expect(staleWorkouts(items, [], [], new Set(), from)).toEqual([]);
    expect(staleWorkouts(items, [], [], new Set(items.map(itemKey)), from)).toEqual([]);
    // Before the days just read nothing is judged.
    expect(staleWorkouts(items, [], [], new Set([itemKey(items[0])]), "2026-11-13")).toEqual([]);
  });

  it("drops the second copy another phone stored, and accidental ones saved earlier", () => {
    const a = wo(8, 0, 22), tap = wo(9, 0, 0.5);
    const items = [stored(a, "wo-b"), stored(a, "wo-a"), stored(tap, "wo-c")];
    expect(staleWorkouts(items, [a, tap], cleanWorkouts([a, tap]), new Set(), from).map((i) => i.id).sort()).toEqual(["wo-b", "wo-c"]);
  });

  it("on the first check counts as deleted only what Samsung's own list clearly covers", () => {
    const items = [stored(wo(8, 0, 22)), stored(wo(12, 0, 30)), stored(wo(18, 0, 15)), stored(wo(21, 0, 15))];
    expect(coveredWorkouts(items, [wo(8, 0, 22), wo(18, 0, 15)])).toEqual([itemKey(items[1])]);
    expect(coveredWorkouts(items, [wo(8, 0, 22)])).toEqual([]);
  });

  it("counts a night two apps recorded once", () => {
    const s = (a: string, b: string, value: number, sourceName: string) => ({ value, startDate: new Date(a).toISOString(), endDate: new Date(b).toISOString(), sourceName });
    const r = sleepByDay([s("2026-11-11T23:30", "2026-11-12T06:30", 420, FIT), s("2026-11-11T23:40", "2026-11-12T06:20", 400, SH)]);
    expect(r[day]).toMatchObject({ minutes: 400, start: "23:40", end: "06:20", napMin: 0 });
    // The same app writing the night and its stages: the stages are inside the night.
    const one = sleepByDay([s("2026-11-11T23:40", "2026-11-12T06:20", 400, SH), s("2026-11-12T01:00", "2026-11-12T02:00", 60, SH)]);
    expect(one[day].minutes).toBe(400);
  });
});
