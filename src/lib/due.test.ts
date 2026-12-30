import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../db";
import { dueItems, eveningDay, eveningOf, yesterdayGaps } from "./due";
import { activeFromTotal, latestSamsung, minuteShare, samsungDay, samsungSteps, type StepRecord } from "./healthMap";

const SH = "com.sec.android.app.shealth";

const s = DEFAULT_SETTINGS; // evening check 23:20, every 5 min until 01:00
const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m);
const kinds = (r: ReturnType<typeof dueItems>) => r?.items.map((x) => (x.kind === "habit" ? x.habit.id : x.id));

describe("evening check", () => {
  it("runs from 23:20 past midnight, still about the evening's day", () => {
    expect(eveningDay(s, {}, at(12, 21, 0))).toBeNull();
    expect(eveningDay(s, {}, at(12, 23, 20))).toBe("2026-11-12");
    expect(eveningDay(s, {}, at(13, 0, 40))).toBe("2026-11-12");
    expect(eveningDay(s, {}, at(13, 9, 0))).toBeNull();
  });
  it("a check set for after midnight is about the day that just ended", () => {
    const late = { ...s, reminders: { ...s.reminders, evening: { ...s.reminders.evening, time: "00:30", until: "02:00" } } };
    expect(eveningDay(late, {}, at(13, 0, 40))).toBe("2026-11-12");
    expect(eveningDay(late, {}, at(13, 0, 10))).toBeNull();
    expect(eveningDay(late, {}, at(13, 22, 0))).toBeNull();
  });
  it("has its own time on some weekdays and on a duty, and lasts as long as usual", () => {
    // 12 November 2026 is a Thursday.
    const own = { ...s, reminders: { ...s.reminders, evening: { ...s.reminders.evening, days: { 4: "21:00", 5: "00:15" }, duty: { on: true, time: "19:30" } } } };
    const duty = { "2026-11-12": { date: "2026-11-12", updatedAt: "x", dayType: "duty" as const } };
    expect(eveningOf(own, "2026-11-12", undefined)).toEqual({ from: 21 * 60, to: 22 * 60 + 40 });
    expect(eveningOf(own, "2026-11-13", undefined)).toEqual({ from: 24 * 60 + 15, to: 24 * 60 + 115 });
    expect(eveningOf(own, "2026-11-14", undefined)).toEqual({ from: 23 * 60 + 20, to: 25 * 60 });
    expect(eveningOf(own, "2026-11-12", duty["2026-11-12"])).toEqual({ from: 19 * 60 + 30, to: 21 * 60 + 10 });
    // The mark means nothing while duties have no time of their own.
    expect(eveningOf({ ...own, reminders: { ...own.reminders, evening: { ...own.reminders.evening, duty: { on: false, time: "19:30" } } } }, "2026-11-12", duty["2026-11-12"])?.from).toBe(21 * 60);
    expect(eveningDay(own, {}, at(12, 20, 59))).toBeNull();
    expect(eveningDay(own, {}, at(12, 21, 0))).toBe("2026-11-12");
    expect(eveningDay(own, duty, at(12, 19, 30))).toBe("2026-11-12");
    // Friday's check starts after midnight, so on Friday evening nothing is asked yet.
    expect(eveningDay(own, {}, at(13, 23, 30))).toBeNull();
    expect(eveningDay(own, {}, at(14, 0, 10))).toBeNull();
    expect(eveningDay(own, {}, at(14, 0, 15))).toBe("2026-11-13");
    expect(eveningOf({ ...own, reminders: { ...own.reminders, evening: { ...own.reminders.evening, on: false } } }, "2026-11-12", undefined)).toBeNull();
  });
  it("knows what yesterday still lacks", () => {
    const some = { "2026-11-10": { date: "2026-11-10", updatedAt: "x", steps: 1 } };
    expect(yesterdayGaps(s, some, at(13, 0, 5), new Set())?.date).toBe("2026-11-12");
    // Nothing recorded before today: a new user has no yesterday to finish.
    expect(yesterdayGaps(s, { "2026-11-13": { date: "2026-11-13", updatedAt: "x" } }, at(13, 9), new Set())).toBeNull();
    // The diary is still loading.
    expect(yesterdayGaps(s, some, at(13, 0, 5))).toBeNull();
  });
  it("asks for weight, rating and every unmarked habit", () => {
    expect(dueItems(s, {}, at(12, 18))).toBeNull();
    expect(kinds(dueItems(s, {}, at(12, 23, 25)))).toEqual(["weight", "feel", "energyAm", "energyPm", "dayType", "partner", "move_before_pc", "eat_before_pc"]);
    // With the diary's dates known, a day without an entry asks for one.
    expect(kinds(dueItems(s, {}, at(12, 23, 25), new Set()))).toContain("diary");
    expect(kinds(dueItems(s, {}, at(12, 23, 25), new Set(["2026-11-12"])))).not.toContain("diary");
    const pressure = { ...s, reminders: { ...s.reminders, bp: { on: true, time: "" } } };
    expect(kinds(dueItems(pressure, {}, at(13, 0, 30)))).toContain("bpPm");
  });
  it("is done once everything is answered", () => {
    const day = { date: "2026-11-12", updatedAt: "x", noWeight: true as const, feel: 4, energyAm: 3, energyPm: 2, dayType: "normal" as const, partnerHere: true,
      habitLog: [{ habitId: "move_before_pc", status: "min" as const }, { habitId: "eat_before_pc", status: "rest" as const }] };
    expect(dueItems(s, { "2026-11-12": day }, at(13, 0, 10))).toBeNull();
    expect(dueItems(s, { "2026-11-12": day }, at(13, 0, 10), new Set(["2026-11-12"]))).toBeNull();
    expect(kinds(dueItems(s, { "2026-11-12": { ...day, partnerHere: undefined } }, at(13, 0, 10)))).toEqual(["partner"]);
    expect(dueItems(s, { "2026-11-12": { ...day, weight: 130, noWeight: undefined } }, at(12, 23, 30))).toBeNull();
  });
});

describe("Samsung Health step total", () => {
  const rec = (st: string, e: string, v: number, src = "com.sec.android.app.shealth") => ({ startDate: `2026-11-12T${st}:00Z`, endDate: `2026-11-12T${e}:00Z`, value: v, sourceName: src });
  it("sums Samsung records and ignores other apps", () => {
    expect(samsungSteps([rec("08:00", "09:00", 1200), rec("10:00", "11:00", 2300), rec("08:00", "12:00", 2054, "com.google.android.apps.fitness")])).toBe(3500);
  });
  it("takes the busier device each minute where phone and watch overlap", () => {
    const w = (a: string, b: string, n: number) => ({ ...rec(a, b, n), deviceType: "watch" });
    const ph = (a: string, b: string, n: number) => ({ ...rec(a, b, n), deviceType: "phone" });
    // The phone counted 1 200 over the hour, the watch 900 in its last half hour: 600 + 900, plus 100 later.
    expect(samsungSteps([ph("08:00", "09:00", 1200), w("08:30", "09:00", 900), ph("10:00", "11:00", 100)])).toBe(1600);
  });
  it("does not count records shifted by seconds twice", () => {
    // Watch and phone write the same 30-minute walk minute by minute, the phone 30 s later and a bit lower.
    const at = (min: number, sec: number) => `2026-11-12T10:${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}Z`;
    const recs: StepRecord[] = [];
    for (let m = 0; m < 30; m++) {
      recs.push({ startDate: at(m, 0), endDate: at(m + 1, 0), value: 100, sourceName: SH, deviceType: "watch" });
      recs.push({ startDate: at(m, 30), endDate: at(m + 1, 30), value: 90, sourceName: SH, deviceType: "phone" });
    }
    const day = samsungDay(recs)!;
    expect(day.steps).toBeGreaterThanOrEqual(3000);
    expect(day.steps).toBeLessThanOrEqual(3045);
    // 30 walking minutes, plus the phone's last half-minute spilling into minute 31 (45 steps).
    expect(day.activeMin).toBe(31);
    expect(day.byDevice).toEqual({ watch: 3000, phone: 2700 });
  });
  it("takes Samsung's own daily total when it writes one", () => {
    // A running total for the whole day (8 261) next to the watch's minute records.
    const daily = { ...rec("00:00", "23:59", 8261), deviceType: "phone" };
    const walk = Array.from({ length: 30 }, (_, m) => ({ ...rec(`10:${String(m).padStart(2, "0")}`, `10:${String(m + 1).padStart(2, "0")}`.replace("10:30", "10:30"), 100), deviceType: "watch" }));
    const day = samsungDay([daily, ...walk])!;
    expect(day.steps).toBe(8261);
    expect(day.dayTotal).toBe(8261);
    // 30 walking minutes seen; steps known only from the daily total add up to half again.
    expect(day.activeMin).toBe(45);
    expect(latestSamsung([daily, ...walk])).toBe("2026-11-12T10:30:00Z");
  });
  it("drops exact duplicates and counts active minutes", () => {
    const r = { ...rec("12:00", "12:10", 950), deviceType: "watch" };
    // 95 a minute is active, 5 a minute (300 over an hour) is not.
    expect(samsungDay([r, { ...r }, { ...rec("13:00", "14:00", 300), deviceType: "watch" }])).toMatchObject({ steps: 1250, activeMin: 10 });
  });
  it("tells walks with steps by the minute from walks with one total", () => {
    const at = (min: number) => `2026-11-12T10:${String(min).padStart(2, "0")}:00Z`;
    const walk = { startDate: at(0), endDate: at(20), duration: 1200 };
    const minutes = Array.from({ length: 18 }, (_, m) => ({ startDate: at(m), endDate: at(m + 1), value: 100, sourceName: SH }));
    expect(minuteShare(walk, minutes)).toBeCloseTo(0.9);
    expect(minuteShare(walk, [{ startDate: at(0), endDate: at(20), value: 2000, sourceName: SH }])).toBe(0);
    expect(minuteShare(walk, minutes.map((r) => ({ ...r, sourceName: "com.google.android.apps.fitness" })))).toBe(0);
    expect(minuteShare({ startDate: at(0), duration: 0 }, [])).toBe(0);
  });
  it("returns null when Samsung Health wrote nothing", () => {
    expect(samsungSteps([rec("08:00", "09:00", 500, "com.google.android.apps.fitness")])).toBeNull();
  });
});

describe("active calories from Samsung's total", () => {
  const day = new Date("2026-11-12T00:00:00Z");
  const kc = (st: string, e: string, v: number) => ({ startDate: `2026-11-12T${st}:00Z`, endDate: `2026-11-12T${e}:00Z`, value: v, sourceName: SH });
  it("subtracts Samsung's BMR for the hours covered", () => {
    // 12 hours recorded, 1 500 kcal in total, BMR 2 400 a day → 1 200 resting, 300 active.
    expect(activeFromTotal([kc("00:00", "12:00", 1500)], 2400, day)).toBe(300);
  });
  it("uses the night's own rate when there is no BMR", () => {
    const night = Array.from({ length: 12 }, (_, i) => kc(`0${1 + Math.floor(i / 3)}:${String((i % 3) * 20).padStart(2, "0")}`, `0${1 + Math.floor((i + 1) / 3)}:${String(((i + 1) % 3) * 20).padStart(2, "0")}`, 30));
    // 90 kcal an hour at night; by 05:00 that's all resting, so nothing active yet.
    expect(activeFromTotal(night, null, day)).toBe(0);
    expect(activeFromTotal([kc("00:00", "23:59", 3000)], null, day)).toBeNull();
  });
});
