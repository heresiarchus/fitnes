import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../db";
import { makeT } from "../i18n";
import { petalLine, petals } from "./bloom";
import { rowFromMark, stampRow } from "./dayForm";
import { dialEvents } from "./dial";
import { clockOf, hourLines, nights, usualBed } from "./nights";
import type { DayEntry, DaysMap, WorkoutItem } from "./types";
import { weeklySummary } from "./weekly";
import { weekStory } from "./weekStory";
import { startWeight, weightPath } from "./weightPath";
import { halves, yearLevel } from "./year";
import { addDays, iso, parseIso } from "./date";

const day = (date: string, x: Partial<DayEntry> = {}): DayEntry => ({ date, updatedAt: "", ...x });
const map = (xs: DayEntry[]): DaysMap => Object.fromEntries(xs.map((x) => [x.date, x]));

describe("dial", () => {
  it("puts the night first and then everything in the order it happened", () => {
    const d = day("2026-12-27", { sleepMin: 400, sleepStart: "2026-12-26 23:40", sleepEnd: "06:30", weight: 133, weightTime: "07:24", temps: [{ time: "21:00", value: 37.2 }],
      habitLog: [{ habitId: "a", status: "done", at: "19:05" }, { habitId: "b", status: "no", at: "19:06" }, { habitId: "c", status: "done" }] });
    const w = [{ start: "08:10", end: "08:39", type: "walking", durationMin: 29 }] as WorkoutItem[];
    expect(dialEvents(d, w).map((e) => [e.kind, e.from])).toEqual([["sleep", 1420], ["workout", 490], ["weight", 444], ["habit", 1145], ["temp", 1260]].sort((a, b) => (a[0] === "sleep" ? -1 : b[0] === "sleep" ? 1 : +a[1] - +b[1])));
    expect(dialEvents(undefined, [])).toEqual([]);
  });
  it("notes the time of an answer only on its own day, and only when the answer changes", () => {
    const now = new Date(2026, 11, 27, 19, 5), empty = rowFromMark(undefined);
    const done = stampRow(empty, { ...empty, status: "done" }, "2026-12-27", now);
    expect(done.at).toBe("19:05");
    expect(stampRow(done, { ...done, detail: "x" }, "2026-12-27", new Date(2026, 11, 27, 22, 0)).at).toBe("19:05");
    expect(stampRow(done, { ...done, status: "" }, "2026-12-27", now).at).toBeUndefined();
    expect(stampRow(empty, { ...empty, status: "done" }, "2026-12-26", now).at).toBeUndefined();
  });
});

describe("way to the goal weight", () => {
  it("measures the way from the start and keeps only the marks before the goal", () => {
    const p = weightPath(139, 120, 133.3)!;
    expect(p.share).toBeCloseTo(0.3);
    expect(p.marks.map((m) => [m.pct, m.done])).toEqual([[3, true], [5, false], [10, false]]);
    expect(p).toMatchObject({ reached: 3 });
    expect(weightPath(139, 134, 139)!.marks.map((m) => m.pct)).toEqual([3]);
  });
  it("holds when there is no way, the weight went back, or the goal is to gain", () => {
    expect(weightPath(139, null, 130)).toBeNull();
    expect(weightPath(120, 120, 120)).toBeNull();
    expect(weightPath(139, 120, 141)).toMatchObject({ share: 0, reached: 0 });
    expect(weightPath(139, 120, 118)).toMatchObject({ share: 1, left: 0 });
    expect(weightPath(60, 65, 62)).toMatchObject({ share: 0.4, marks: [], covered: 2, left: 3 });
  });
  it("starts from the weight the person set, or from the first recorded one", () => {
    const days = map([day("2026-01-02", { weight: 140 }), day("2026-01-01", { weight: 139 })]);
    expect(startWeight({}, days)).toBe(139);
    expect(startWeight({ weightStart: 145 }, days)).toBe(145);
    expect(startWeight({}, {})).toBeNull();
  });
});

describe("nights", () => {
  const n = (date: string, a: string, b: string, min: number) => day(date, { sleepStart: a, sleepEnd: b, sleepMin: min });
  it("keeps bedtime before waking whatever side of midnight it was, daytime sleep included", () => {
    const r = nights(map([n("2026-12-01", "23:30", "07:00", 440), n("2026-12-02", "00:30", "06:30", 350), n("2026-12-04", "13:10", "19:00", 340), day("2026-12-06", { steps: 1 })]), ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"])!;
    expect(r).toMatchObject({ from: "2026-12-01", to: "2026-12-04", n: 4 });
    expect(r.list.map((x) => [x.i, clockOf(x.bed), clockOf(x.up), x.short])).toEqual([[0, "23:30", "7:00", false], [1, "0:30", "6:30", true], [3, "13:10", "19:00", true]]);
    expect(hourLines(r.list).map(clockOf)).toEqual(["12:00", "14:00", "16:00", "18:00", "20:00", "22:00", "0:00", "2:00", "4:00", "6:00", "8:00"]);
    expect(usualBed(r.list)).toBeNull();
  });
  it("shows at most thirty days, and nothing without times", () => {
    const dates = Array.from({ length: 60 }, (_, i) => iso(addDays(parseIso("2026-10-01"), i)));
    const r = nights(map(dates.map((d) => n(d, "00:10", "07:20", 430))), dates)!;
    expect([r.n, r.list.length, clockOf(usualBed(r.list)!)]).toEqual([30, 30, "0:10"]);
    expect(nights(map([day("2026-10-01", { sleepMin: 400 })]), dates)).toBeNull();
  });
});

describe("year and month pictures", () => {
  it("covers every day once, in week columns from Monday", () => {
    for (const y of [2024, 2026]) {
      const h = halves(y), all = h.flatMap((x) => x.days.map((d) => d.date));
      expect(all.length).toBe(y === 2024 ? 366 : 365);
      expect(new Set(all).size).toBe(all.length);
      for (const d of h.flatMap((x) => x.days)) expect(d.row).toBe((parseIso(d.date).getDay() + 6) % 7);
      expect(Math.max(...h.map((x) => x.cols))).toBeLessThanOrEqual(28);
    }
  });
  it("steps up the colour with the value and leaves empty days empty", () => {
    expect([4999, 5000, 7500, 10000].map((steps) => yearLevel("steps", day("x", { steps })))).toEqual([0, 1, 2, 3]);
    expect([1, 3, 5].map((feel) => yearLevel("feel", day("x", { feel })))).toEqual([0, 2, 4]);
    expect(yearLevel("sleep", undefined)).toBeNull();
    expect(yearLevel("bp", day("x", { bp: { m1: { sys: 150, dia: 95, pulse: null } } }))).toBe(2);
  });
  it("draws a petal as long as the steps, never past the ring", () => {
    const ps = petals(map([day("2026-12-01", { steps: 6000, feel: 4 }), day("2026-12-02", { steps: 40000 })]), ["2026-12-01", "2026-12-02", "2026-12-03"]);
    expect(ps.map((p) => [p.len, p.feel])).toEqual([[0.5, 4], [1, null], [null, null]]);
    expect(petalLine(ps[0])).toMatchObject({ y1: 102, y2: 54 });
  });
});

describe("week story", () => {
  const monday = new Date(2026, 11, 28);
  const week = (from: string, n: number, f: (i: number) => Partial<DayEntry>) => Array.from({ length: n }, (_, i) => day(iso(addDays(parseIso(from), i)), f(i)));
  const plain = (days: DaysMap, lang: "uk" | "en" = "uk") => weekStory(weeklySummary(days, DEFAULT_SETTINGS, monday).facts, makeT(lang), lang);
  it("says what the records say, in whole sentences", () => {
    const { story, alerts } = plain(map([...week("2026-12-14", 7, () => ({ steps: 5000 })), ...week("2026-12-21", 7, (i) => ({ steps: i === 2 ? 9000 : 6000, sleepMin: i === 1 ? 300 : 440 }))]));
    const text = story.join(" ");
    expect(text).toContain("на 29% більше, ніж попереднього тижня");
    expect(text).toContain("Найбільше у *середу*");
    expect(text).toContain("Найкоротша ніч була на *вівторок*: 5:00.");
    for (const x of story) expect(x.endsWith(".")).toBe(true);
    expect(text).not.toMatch(/\{|undefined|NaN/);
    expect(alerts).toEqual([]);
  });
  it("counts the weeks a trend has been going down and says when days are missing", () => {
    const down = Array.from({ length: 42 }, (_, i) => day(iso(addDays(parseIso("2026-11-16"), i)), { weight: 140 - i * 0.1 }));
    expect(plain(map(down)).story.join(" ")).toMatch(/униз уже [3-6]-й тиждень поспіль\./);
    expect(plain(map(week("2026-12-21", 3, () => ({ steps: 6000 })))).story[0]).toContain("дані є за 3 з 7 днів");
    expect(weeklySummary({}, DEFAULT_SETTINGS, monday).facts).toEqual([]);
  });
});
