import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../db";
import { missingToday, planReminders, styleOf } from "./reminders";

const s = { ...DEFAULT_SETTINGS, reminders: { ...DEFAULT_SETTINGS.reminders, review: { on: false, time: "22:20" } } };
const hhmm = (d: Date) => `${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

describe("evening notifications", () => {
  it("repeat every 5 minutes from 23:20 until 01:00 the next night", () => {
    const plan = planReminders(s, {}, new Date(2026, 10, 12, 12, 0), 1);
    const times = plan.map((p) => hhmm(p.at));
    expect(times[0]).toBe("12 23:20");
    expect(times[1]).toBe("12 23:25");
    expect(times[times.length - 1]).toBe("13 01:00");
    expect(times).toHaveLength(21);
    expect(new Set(plan.map((p) => p.id)).size).toBe(plan.length);
    expect(plan.every((p) => p.date === "2026-11-12")).toBe(true);
  });
  it("after midnight continues for yesterday and stops once that day is complete", () => {
    const now = new Date(2026, 10, 13, 0, 30);
    expect(planReminders(s, {}, now, 1).filter((p) => p.date === "2026-11-12").map((p) => hhmm(p.at))[0]).toBe("13 00:35");
    const done = { "2026-11-12": { date: "2026-11-12", updatedAt: "x", noWeight: true as const, feel: 3, energyAm: 3, energyPm: 3, dayType: "duty" as const, partnerHere: false,
      habitLog: [{ habitId: "move_before_pc", status: "done" as const }, { habitId: "eat_before_pc", status: "no" as const }] } };
    expect(planReminders(s, done, now, 1).filter((p) => p.date === "2026-11-12")).toEqual([]);
  });
  it("come at a day's own time, and at the duty time once the day is marked", () => {
    const own = { ...s, reminders: { ...s.reminders, evening: { ...s.reminders.evening, every: 30, days: { 5: "20:00" }, duty: { on: true, time: "18:00" } } } };
    const now = new Date(2026, 10, 12, 12, 0);
    const firsts = (days: Parameters<typeof planReminders>[1]) => { const seen = new Map<string, string>(); planReminders(own, days, now, 3).forEach((p) => { if (!seen.has(p.date)) seen.set(p.date, hhmm(p.at)); }); return [...seen.values()]; };
    expect(firsts({})).toEqual(["12 23:20", "13 20:00", "14 23:20"]);
    expect(firsts({ "2026-11-12": { date: "2026-11-12", updatedAt: "x", dayType: "duty" } })).toEqual(["12 18:00", "13 20:00", "14 23:20"]);
    // As long as usual: 100 minutes, every half an hour.
    expect(planReminders(own, {}, now, 3).filter((p) => p.date === "2026-11-13").map((p) => hhmm(p.at))).toEqual(["13 20:00", "13 20:30", "13 21:00", "13 21:30"]);
  });
  it("schedules the Sunday review", () => {
    const withReview = { ...s, reminders: { ...s.reminders, evening: { ...s.reminders.evening, on: false }, review: { on: true, time: "22:20" } } };
    expect(planReminders(withReview, {}, new Date(2026, 10, 11, 12, 0), 7).map((p) => [p.kind, p.at.getDay(), hhmm(p.at)])).toEqual([["review", 0, "15 22:20"]]);
  });
  it("reports the missing basics", () => {
    expect(missingToday(undefined)).toEqual(["weight", "feel"]);
    expect(missingToday({ date: "d", updatedAt: "x", weight: 130, feel: 3 })).toEqual([]);
  });
});

describe("two weeks of evenings", () => {
  it("plans every evening ahead, within Android's alarm limit and with its own ids", () => {
    const plan = planReminders(s, {}, new Date(2026, 10, 12, 12, 0), 14);
    expect(new Set(plan.map((p) => p.date)).size).toBe(14);
    expect(new Set(plan.map((p) => p.id)).size).toBe(plan.length);
    const often = { ...s, reminders: { ...s.reminders, evening: { ...s.reminders.evening, every: 1 } } };
    const many = planReminders(often, {}, new Date(2026, 10, 12, 12, 0), 14);
    expect(many.length).toBeLessThanOrEqual(400);
    // Whole evenings, never cut off in the middle.
    const last = many[many.length - 1];
    expect(hhmm(last.at).slice(3)).toBe("01:00");
  });
  it("keeps repeating until the end, however many repeats that takes", () => {
    const long = { ...s, reminders: { ...s.reminders, evening: { ...s.reminders.evening, time: "19:00", until: "01:00", every: 5 } } };
    const times = planReminders(long, {}, new Date(2026, 10, 12, 12, 0), 1).map((p) => hhmm(p.at));
    expect(times).toHaveLength(73);
    expect(times[times.length - 1]).toBe("13 01:00");
  });
  it("puts a start after midnight on the night after that day", () => {
    const late = { ...s, reminders: { ...s.reminders, evening: { ...s.reminders.evening, time: "00:30", until: "01:00", every: 15 } } };
    const plan = planReminders(late, {}, new Date(2026, 10, 12, 12, 0), 1);
    expect(plan.map((p) => [p.date, hhmm(p.at)])).toEqual([["2026-11-12", "13 00:30"], ["2026-11-12", "13 00:45"], ["2026-11-12", "13 01:00"]]);
  });
});

describe("reminder style per repeat", () => {
  it("defaults to the full screen", () => {
    expect(styleOf(undefined, 0)).toBe("fullscreen");
  });
  it("escalates from two banners to the full screen", () => {
    expect([0, 1, 2, 5].map((r) => styleOf("escalate", r))).toEqual(["headsup", "headsup", "fullscreen", "fullscreen"]);
  });
  it("keeps a fixed style for every repeat", () => {
    expect([0, 3].map((r) => styleOf("notification", r))).toEqual(["notification", "notification"]);
  });
});
