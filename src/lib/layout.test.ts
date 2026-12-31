import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../db";
import { blocksOf, changedLayout, collected, dayAsks, dayAnswers, forTable, moved, required, shown, toGoogle, useOf, usualLayout, VALUES, withGoogle, written } from "./layout";
import { mergeSettings, stampedSettings } from "./merge";
import type { DayEntry, FieldRule, Item, Settings } from "./types";

const D = "2026-12-28"; // a Monday
const S = (layout: Settings["layout"], o: Partial<Settings> = {}): Settings => ({ ...DEFAULT_SETTINGS, ...o, layout });
const day = (o: Partial<DayEntry> = {}, date = D): DayEntry => ({ date, updatedAt: "x", ...o });

describe("what the day's record asks for", () => {
  it("is as before until something is changed", () => {
    expect(dayAsks(DEFAULT_SETTINGS, D, undefined, false).missing).toEqual(["weight", "feel", "energyAm", "energyPm", "dayType", "partner", "diary", "habit:move_before_pc", "habit:eat_before_pc"]);
    expect(dayAsks(DEFAULT_SETTINGS, D, day({ noWeight: true, flags: ["foot"], walkMin: 20 }), true).missing).toEqual(["energyAm", "energyPm", "dayType", "partner", "habit:eat_before_pc"]);
    const bp = { ...DEFAULT_SETTINGS, reminders: { ...DEFAULT_SETTINGS.reminders, bp: { on: true, time: "20:00" } } };
    expect(useOf(bp, "bpPm")).toBe("req");
    expect(dayAsks(bp, D, undefined, false).missing).toContain("bpPm");
  });
  it("follows the settings: optional and hidden fields aren't asked for", () => {
    const s = S({ weight: { use: "opt" }, partner: { use: "off" }, "habit:eat_before_pc": { use: "opt" }, note: { use: "req" } });
    expect(dayAsks(s, D, undefined, true).missing).toEqual(["feel", "energyAm", "energyPm", "dayType", "note", "habit:move_before_pc"]);
    expect([shown(s, "weight"), shown(s, "partner")]).toEqual([true, false]);
    expect(shown({ ...s, habits: s.habits.map((h) => ({ ...h, enabled: false })) }, "habit:move_before_pc")).toBe(false);
    // A day that has it written down still shows it.
    expect([written("partner", day({ partnerHere: false })), written("partner", day()), written("ill", day({ ill: true })), written("bpPm", day({ bp: { m1: { sys: 1, dia: 1, pulse: 1 } } }))]).toEqual([true, false, true, false]);
    // The watch answers by itself: there is nothing to ask a person.
    expect(useOf(S({ sleep: { use: "req" } }), "sleep")).toBe("opt");
  });
  it("only on chosen weekdays, or on chosen kinds of day once the kind is known", () => {
    const s = S({ weight: { days: [1, 4] }, bpPm: { use: "req", types: ["duty", "postduty"] } });
    expect(["2026-12-28", "2026-12-29", "2026-12-31"].map((d) => required(s, "weight", d))).toEqual([true, false, true]);
    expect([undefined, "normal", "duty"].map((t) => required(s, "bpPm", D, day({ dayType: t as DayEntry["dayType"] })))).toEqual([false, false, true]);
  });
  it("counts what is answered, a watch weight and a movement habit included", () => {
    expect(dayAnswers(DEFAULT_SETTINGS, D, undefined, false)).toEqual({ done: 0, total: 9 });
    expect(dayAnswers(DEFAULT_SETTINGS, D, day({ weight: 90, walkMin: 15, energyAm: 3 }), true)).toEqual({ done: 4, total: 9 });
    expect(dayAnswers(S({ weight: { use: "opt" }, energyAm: { use: "off" } }), D, undefined, true)).toEqual({ done: 1, total: 7 });
  });
  it("keeps the person's order, and a field it doesn't know stays at its place", () => {
    const ids = (s: Settings) => blocksOf(s).map((b) => b.id);
    expect(ids(DEFAULT_SETTINGS)).toEqual(["weight", "habits", "watch", "strength", "bp", "evening"]);
    const up = { ...DEFAULT_SETTINGS, ...moved(DEFAULT_SETTINGS, "evening", -1) };
    expect(ids(up)).toEqual(["weight", "habits", "watch", "strength", "evening", "bp"]);
    const note = { ...up, ...moved(up, "note", -1) };
    expect(blocksOf(note).find((b) => b.id === "evening")!.fields).toEqual(["feel", "energyAm", "energyPm", "dayType", "partner", "note", "diary", "ill", "pain"]);
    expect(ids(note)).toEqual(ids(up));
    expect(moved(DEFAULT_SETTINGS, "weight", -1)).toBeNull();
    expect(moved(DEFAULT_SETTINGS, "feel", -1)).toBeNull();
    expect(moved(DEFAULT_SETTINGS, "habit:eat_before_pc", -1)!.habits!.map((h) => h.id).slice(0, 2)).toEqual(["eat_before_pc", "move_before_pc"]);
    // "ill" is newer than the saved order: it stays after what it used to follow.
    expect(blocksOf({ ...DEFAULT_SETTINGS, layoutOrder: ["evening", "note", "feel", "weight"] }).map((b) => [b.id, b.fields.length])[0]).toEqual(["evening", 9]);
  });
  it("the watch isn't read for what was put away, unless a goal counts it", () => {
    const g = (metric: string, on = true) => [{ metric, target: 1, on }] as Settings["goals"];
    expect([collected(S({}), "sleep"), collected(S({ sleep: { use: "off" } }, { goals: [] }), "sleep")]).toEqual([true, true]);
    const off = { sleep: { use: "off" }, restingHr: { use: "off" }, steps: { use: "off" } } as Settings["layout"];
    expect([collected(S(off, { goals: [] }), "sleep"), collected(S(off, { goals: [] }), "steps"), collected(S(off, { goals: g("steps") }), "steps"), collected(S(off, { goals: g("steps", false) }), "steps")]).toEqual([false, false, true, false]);
  });
  it("set on two devices, field by field", () => {
    const base = stampedSettings(DEFAULT_SETTINGS, DEFAULT_SETTINGS, "2026-12-28T06:00:00.000Z");
    const phone = stampedSettings(base, { ...base, layout: { weight: { use: "opt" } } }, "2026-12-28T08:00:00.000Z");
    const computer = stampedSettings(base, { ...base, layout: { "habit:move_before_pc": { use: "off" } } }, "2026-12-28T09:00:00.000Z");
    expect(mergeSettings(phone, computer).layout).toEqual({ weight: { use: "opt" }, "habit:move_before_pc": { use: "off" } });
  });
});

describe("what goes to the Google table", () => {
  it("switched off keeps new values here and leaves the old ones there; the gap stays closed after switching on again", () => {
    const off = withGoogle({ use: "req" }, false, "2026-12-20");
    expect([off, toGoogle(off)]).toEqual([{ use: "req", kept: [["2026-12-20"]] }, false]);
    const on = withGoogle(off, true, "2026-12-25");
    expect([on, toGoogle(on)]).toEqual([{ use: "req", kept: [["2026-12-20", "2026-12-25"]] }, true]);
    const sent = (r: FieldRule) => forTable(S({ weight: r }), ["2026-12-19", "2026-12-20", "2026-12-24", "2026-12-25"].map((d) => day({ weight: 90, noWeight: undefined, steps: 5 }, d)), []).days.map((d) => d.weight ?? 0);
    expect(sent(off)).toEqual([90, 0, 0, 0]);
    expect(sent(on)).toEqual([90, 0, 0, 90]);
    // Off and on again on one day leaves no trace, and pressing twice changes nothing.
    expect(withGoogle(withGoogle(undefined, false, D), true, D)).toEqual({});
    expect(withGoogle(off, false, "2026-12-22")).toEqual(off);
  });
  it("going back to the usual record doesn't send what was private", () => {
    const s = S({ weight: { use: "off", kept: [["2026-12-20"]] }, note: { use: "req" }, feel: { kept: [[D]] } }, { layoutOrder: ["evening"] });
    expect(changedLayout(s)).toBe(true);
    const back = { ...s, ...usualLayout(s, D) };
    expect([back.layout, back.layoutOrder, changedLayout(back)]).toEqual([{ weight: { kept: [["2026-12-20", D]] } }, undefined, false]);
    expect(forTable(back, [day({ weight: 90 }, "2026-12-21"), day({ weight: 91 })], []).days.map((d) => d.weight)).toEqual([undefined, 91]);
    // And another device, which still has the changed record, comes to the usual one too.
    const other = stampedSettings(DEFAULT_SETTINGS, s, "2026-12-28T06:00:00.000Z"), here = stampedSettings(other, { ...other, ...usualLayout(other, D) }, "2026-12-28T07:00:00.000Z");
    expect(mergeSettings(other, here).layout).toEqual({ weight: { kept: [["2026-12-20", D]] } });
    expect(mergeSettings(here, other).layoutOrder).toBeUndefined();
  });
  it("names a private habit only while its older marks are in the table", () => {
    const s = S({ "habit:eat_before_pc": { kept: [["2026-12-20"]] } }), mark = { habitLog: [{ habitId: "eat_before_pc", status: "done" as const }] };
    const names = (d: DayEntry[]) => forTable(s, d, []).habits.some((h) => h.id === "eat_before_pc");
    expect([names([day(mark)]), names([day(mark), day(mark, "2026-12-19")])]).toEqual([false, true]);
  });
  it("every value of a day belongs to some field", () => {
    // Checked by the compiler: a new value without a field would slip past the person's choice.
    type Left = Exclude<keyof DayEntry, (typeof VALUES)[keyof typeof VALUES][number] | "date" | "updatedAt" | "deleted" | "stamps" | "bp" | "habitLog">;
    const all: [Left] extends [never] ? true : Left = true;
    expect(all).toBe(true);
  });
  it("takes out exactly what the field stands for", () => {
    const kept: FieldRule = { kept: [[D]] }, r = { sys: 120, dia: 80, pulse: 60 };
    const full = day({ bp: { m1: r, e1: r }, habitLog: [{ habitId: "a", status: "done" }, { habitId: "b", status: "no" }], energyAm: 3, energyPm: 4, ill: true, temps: [{ time: "10:00", value: 37 }], note: "x", steps: 10 });
    const items = [{ kind: "diary", id: "1", date: D }, { kind: "diary", id: "2", date: "2026-12-27" }, { kind: "workout", id: "3", date: D }] as Item[];
    const t = forTable(S({ bpAm: kept, "habit:a": kept, energyPm: kept, ill: kept, diary: kept }), [full], items);
    expect(t.days[0]).toEqual(day({ bp: { e1: r }, habitLog: [{ habitId: "b", status: "no" }], energyAm: 3, note: "x", steps: 10 }));
    expect(t.items.map((i) => i.id)).toEqual(["2", "3"]);
    expect(full.ill).toBe(true);
    expect(forTable(DEFAULT_SETTINGS, [full], items).days[0]).toBe(full);
  });
});
