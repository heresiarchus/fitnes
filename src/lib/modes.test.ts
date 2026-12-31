import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../db";
import { eveningMissing } from "./due";
import { collected, dayAsks, useOf } from "./layout";
import { mergeSettings, stampedSettings } from "./merge";
import { chooseMode, forDay, modeOf } from "./modes";
import { changedIn, presetMode, withoutMode, withType, withUse } from "./modeSetup";
import { pingIsOver, planPings, planReminders } from "./reminders";
import type { DayEntry, DayMode, Habit, Settings } from "./types";

const MON = "2026-12-28", TUE = "2026-12-29", WED = "2026-12-30", THU = "2026-12-31";
const temp: Habit = { id: "own-t", title: "Ліки", minVersion: "", enabled: false, activeFrom: "2027-01-01", remind: null, block: "evening", ping: { time: "20:00" }, measure: { type: "yesno" } };
const ill: DayMode = { id: "ill", title: "Хвороба", stays: true, fields: { weight: "opt", diary: "off", "habit:own-t": "req", "habit:move_before_pc": "off" } };
const duty: DayMode = { id: "duty", title: "Чергування", types: ["duty"], fields: { partner: "off" } };
const min: DayMode = { id: "min", title: "Мінімум", fields: { energyAm: "opt" } };
const S = (o: Partial<Settings> = {}): Settings => ({ ...DEFAULT_SETTINGS, habits: [...DEFAULT_SETTINGS.habits, temp], modes: [ill, duty, min], ...o });
const on = (s: Settings, date: string, day?: Pick<DayEntry, "dayType">) => modeOf(s, date, day).mode?.id ?? "";
const pick = (s: Settings, date: string, id: string, today = date, day?: Pick<DayEntry, "dayType">) => ({ ...s, ...chooseMode(s, date, day, id, today) });

describe("which set a day has", () => {
  it("is none by itself, and the kind of day brings its own", () => {
    expect(on(S(), MON)).toBe("");
    expect(modeOf(S(), MON, { dayType: "duty" })).toMatchObject({ mode: { id: "duty" }, why: "type" });
    expect(on(S(), MON, { dayType: "off" })).toBe("");
  });
  it("one that stays goes on until the usual record is chosen", () => {
    let s = pick(S(), MON, "ill");
    expect([MON, TUE, WED].map((d) => on(s, d))).toEqual(["ill", "ill", "ill"]);
    expect(on(s, "2026-12-27")).toBe("");
    expect(on(s, TUE, { dayType: "duty" })).toBe("ill");
    s = pick(s, WED, "");
    expect([MON, TUE, WED, THU].map((d) => on(s, d))).toEqual(["ill", "ill", "", ""]);
    expect(on(s, THU, { dayType: "duty" })).toBe("duty");
  });
  it("another one is for a single day, and what stayed comes back", () => {
    const s = pick(pick(S(), MON, "ill"), TUE, "min");
    expect([MON, TUE, WED].map((d) => on(s, d))).toEqual(["ill", "min", "ill"]);
  });
  it("a slip of the finger leaves nothing behind", () => {
    const base = S();
    expect(pick(pick(base, MON, "ill"), MON, "")).toMatchObject({ modeFrom: {}, modeDay: {} });
    const s = pick(pick(base, MON, "ill"), MON, "min");
    expect([MON, TUE].map((d) => on(s, d))).toEqual(["min", ""]);
    // Ended and taken up again on the same day.
    const t = pick(pick(pick(base, MON, "ill"), WED, ""), WED, "ill");
    expect([TUE, WED, THU].map((d) => on(t, d))).toEqual(["ill", "ill", "ill"]);
  });
  it("on a past day the choice is for that day alone", () => {
    const s = pick(S(), MON, "ill", WED);
    expect([MON, TUE, WED].map((d) => on(s, d))).toEqual(["ill", "", ""]);
    const t = pick(pick(S(), MON, "ill"), TUE, "", THU);
    expect([MON, TUE, WED, THU].map((d) => on(t, d))).toEqual(["ill", "", "ill", "ill"]);
    expect(pick(t, TUE, "ill", THU).modeDay).toEqual({});
  });
  it("the usual record can be chosen on a day whose kind has a set", () => {
    const s = pick(S(), MON, "", MON, { dayType: "duty" });
    expect(on(s, MON, { dayType: "duty" })).toBe("");
    expect(on(s, TUE, { dayType: "duty" })).toBe("duty");
    expect(chooseMode(s, MON, { dayType: "duty" }, "", MON)).toEqual({});
  });
  it("a deleted set is the usual record, and an older one doesn't come back", () => {
    let s = S({ modes: [ill, { ...min, stays: true }] });
    s = pick(pick(s, MON, "min"), TUE, "ill");
    s = { ...s, ...withoutMode(s, "ill") };
    expect([MON, TUE, WED].map((d) => on(s, d))).toEqual(["min", "", ""]);
  });
});

describe("what a day asks with a set", () => {
  const s = pick(S(), MON, "ill");
  it("asks for less, and for what is usually away", () => {
    expect(dayAsks(S(), MON, undefined, false).asked).toEqual(expect.arrayContaining(["weight", "diary", "habit:move_before_pc"]));
    const { asked } = dayAsks(s, MON, undefined, false);
    expect(asked).toContain("feel");
    expect(asked).toContain("habit:own-t");
    for (const id of ["weight", "diary", "habit:move_before_pc"]) expect(asked).not.toContain(id);
    expect(eveningMissing(s, undefined, MON).some((x) => x.kind === "habit" && x.habit.id === "own-t")).toBe(true);
  });
  it("leaves the settings themselves and other days alone", () => {
    expect(forDay(S(), MON, undefined)).toEqual(S());
    expect(useOf(s, "diary")).toBe("req");
    expect(dayAsks(s, "2026-12-27", undefined, false).asked).toContain("weight");
  });
  it("drops the weekdays of a field the set asks for", () => {
    const r = pick(S({ layout: { note: { use: "req", days: [3], kept: [["2026-12-01"]] } }, modes: [{ ...ill, fields: { note: "req" } }] }), MON, "ill");
    expect(dayAsks(r, MON, undefined, false).asked).toContain("note");
    expect(forDay(r, MON, undefined).layout!.note).toEqual({ use: "req", kept: [["2026-12-01"]] });
  });
  it("reminds of a question only on the days it is asked", () => {
    const now = new Date(2026, 11, 28, 12);
    expect(planPings(S(), {}, now, 3)).toEqual([]);
    const p = planPings(s, {}, now, 3);
    expect(p.map((x) => x.date)).toEqual([MON, TUE, WED]);
    expect(pingIsOver(p[0].id, s, {}, MON)).toBe(false);
    expect(pingIsOver(p[0].id, S(), {}, MON)).toBe(true);
    const none = S({ modes: [{ ...ill, fields: { weight: "off", feel: "off", energyAm: "off", energyPm: "off", dayType: "off", partner: "off", diary: "off", "habit:move_before_pc": "off", "habit:eat_before_pc": "off" } }] });
    expect(planReminders(pick(none, MON, "ill"), {}, now, 3).filter((x) => x.kind === "evening")).toEqual([]);
  });
  it("reads the watch for what is asked at least in a set", () => {
    const bp = { bpAm: { use: "off" as const }, bpPm: { use: "off" as const } };
    expect(collected(S({ layout: bp }), "bp")).toBe(false);
    expect(collected(S({ layout: bp, modes: [{ ...ill, fields: { bpPm: "req" } }] }), "bp")).toBe(true);
  });
});

describe("making sets", () => {
  it("a ready one asks for less than usual and brings back nothing hidden", () => {
    const s = S({ modes: [], layout: { partner: { use: "off" }, weight: { use: "opt" } } });
    const m = presetMode(s, "ill", "x", "Хвороба");
    expect(m).toMatchObject({ stays: true, fields: { energyAm: "opt", diary: "opt", strength: "off", "habit:move_before_pc": "opt" } });
    expect(m.fields).not.toHaveProperty("partner");
    expect(m.fields).not.toHaveProperty("weight");
    expect(m.fields).not.toHaveProperty("habit:own-t");
    expect(presetMode(S({ modes: [duty] }), "duty", "y", "Ще")).not.toHaveProperty("types");
  });
  it("keeps only what differs", () => {
    let s = S({ modes: [{ ...min, fields: {} }] });
    s = { ...s, ...withUse(s, "min", "weight", "opt") };
    expect(changedIn(s, s.modes![0])).toEqual(["weight"]);
    s = { ...s, ...withUse(s, "min", "weight", "req") };
    expect(s.modes![0].fields).toEqual({});
    const t = S({ modes: [min], layout: { weight: { use: "req", days: [1] } } });
    expect(({ ...t, ...withUse(t, "min", "weight", "req") }).modes![0].fields).toMatchObject({ weight: "req" });
  });
  it("one kind of day belongs to one set", () => {
    let s = S();
    s = { ...s, ...withType(s, "min", "duty") };
    expect(s.modes!.map((m) => m.types)).toEqual([undefined, undefined, ["duty"]]);
    s = { ...s, ...withType(s, "min", "duty") };
    expect(s.modes!.every((m) => !m.types)).toBe(true);
  });
  it("two devices choose for different days and both choices stay", () => {
    const at = (h: number) => `${MON}T${String(h).padStart(2, "0")}:00:00.000Z`, base = stampedSettings(S(), S(), at(7));
    const a = stampedSettings(base, pick(base, MON, "min", WED), at(8)), b = stampedSettings(base, pick(pick(base, TUE, "min", WED), WED, "ill"), at(9)), c = mergeSettings(a, b);
    expect([MON, TUE, WED].map((d) => on(c, d))).toEqual(["min", "min", "ill"]);
    const later = stampedSettings(c, { ...c, ...withoutMode(c, "min") }, at(10));
    expect(mergeSettings(later, b).modes!.map((m) => m.id)).toEqual(["ill", "duty"]);
  });
});
