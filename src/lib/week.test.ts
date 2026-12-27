import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../db";
import { addDays, iso, mondayOf, parseIso, weekDates } from "./date";
import { PAST, periodRows } from "./rows";
import type { DayEntry, DaysMap, Settings } from "./types";
import { mainGoal, weekTiles } from "./week";

const T = "2026-12-27";
const at = (n: number) => iso(addDays(parseIso(T), n));
const map = (xs: (Partial<DayEntry> & { date: string })[]): DaysMap => Object.fromEntries(xs.map((x) => [x.date, { updatedAt: "", ...x } as DayEntry]));
const S = (goals: Settings["goals"], o: Partial<Settings> = {}): Settings => ({ ...DEFAULT_SETTINGS, goals, ...o });

describe("home tiles", () => {
  const goals: Settings["goals"] = [{ metric: "steps", target: 6000, on: true }, { metric: "activeKcal", target: 500, on: false }];
  it("puts today beside the six days before it", () => {
    const t = weekTiles(map([{ date: at(0), steps: 3000 }, { date: at(-6), steps: 8000 }, { date: at(-7), steps: 99 }]), S(goals), T).find((x) => x.id === "steps")!;
    expect(t.week).toEqual([8000, null, null, null, null, null, 3000]);
    expect(t).toMatchObject({ today: 3000, before: 8000, pct: 50, done: false });
  });
  it("shows what has a goal or data, and calories only as a goal", () => {
    const ids = (d: DaysMap, s: Settings) => weekTiles(d, s, T).map((x) => x.id);
    expect(ids({}, S(goals))).toEqual(["steps", "weight", "feel"]);
    expect(ids(map([{ date: at(-1), sleepMin: 400, activeKcal: 300 }]), S(goals))).toEqual(["steps", "sleepH", "weight", "feel"]);
    expect(ids({}, S([{ metric: "activeKcal", target: 500, on: true }]))).toEqual(["steps", "weight", "activeKcal", "feel"]);
    expect(ids({}, S(goals, { hideWeight: true }))).toEqual(["steps", "feel"]);
  });
  it("keeps the latest weight when today has none", () => {
    const t = weekTiles(map([{ date: at(-2), weight: 133.3 }]), S(goals), T).find((x) => x.id === "weight")!;
    expect(t.today).toBeNull();
    expect(t.last).toEqual({ date: at(-2), v: 133.3 });
  });
  it("takes steps for the landscape, else the first goal that is on", () => {
    expect(mainGoal(S(goals))?.metric).toBe("steps");
    expect(mainGoal(S([{ metric: "steps", target: 6000, on: false }, { metric: "activeMin", target: 90, on: true }]))?.metric).toBe("activeMin");
    expect(mainGoal(S([]))).toBeNull();
  });
});

describe("report rows", () => {
  const w = (n: number) => weekDates(n);
  const s = S([], { phase: "2", startDate: iso(addDays(mondayOf(new Date()), -70)) });
  it("draws eight periods and compares averages with the one before", () => {
    const d = map([{ date: w(0)[0], steps: 6000, sleepMin: 400 }, { date: w(-1)[0], steps: 5000, sleepMin: 430 }, { date: w(-1)[1], steps: 7000 }]);
    const r = periodRows(d, s, "week", 0);
    const steps = r.find((x) => x.id === "steps")!;
    expect(steps.past).toHaveLength(PAST);
    expect(steps).toMatchObject({ value: 6000, delta: 0, tone: "same", n: 1 });
    expect(r.find((x) => x.id === "sleep")).toMatchObject({ value: 400, delta: -30, tone: "bad" });
    expect(r.some((x) => x.id === "pulse")).toBe(false);
  });
  it("doesn't call an unfinished week a fall", () => {
    const d = map([{ date: w(0)[0], walkMin: 20 }, { date: w(-1)[0], walkMin: 150 }, { date: w(-2)[0], walkMin: 100 }]);
    expect(periodRows(d, s, "week", 0).find((x) => x.id === "walk")).toMatchObject({ value: 20, delta: null, target: [150, 150] });
    expect(periodRows(d, s, "week", -1).find((x) => x.id === "walk")).toMatchObject({ value: 150, delta: 50, tone: "good" });
  });
  it("leaves gaps where nothing was written", () => {
    const d = map([{ date: w(0)[0], walkMin: 20 }, { date: w(-3)[0], walkMin: 100 }]);
    expect(periodRows(d, s, "week", 0).find((x) => x.id === "walk")!.past).toEqual([null, null, null, null, 100, null, null, 20]);
  });
});
