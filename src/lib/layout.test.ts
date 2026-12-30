import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../db";
import { dayAsks, dayHabits, forTable, required, shown, toGoogle, useOf, withGoogle } from "./layout";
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
    const s = S({ weight: { use: "opt" }, partner: { use: "off" }, "habit:eat_before_pc": { use: "off" }, note: { use: "req" } });
    expect(dayAsks(s, D, undefined, true).missing).toEqual(["feel", "energyAm", "energyPm", "dayType", "note", "habit:move_before_pc"]);
    expect([shown(s, "weight"), shown(s, "partner")]).toEqual([true, false]);
    expect(dayHabits(s, D).map((h) => h.id)).toEqual(["move_before_pc"]);
    // The watch answers by itself: there is nothing to ask a person.
    expect(useOf(S({ sleep: { use: "req" } }), "sleep")).toBe("opt");
  });
  it("only on chosen weekdays, or on chosen kinds of day once the kind is known", () => {
    const s = S({ weight: { days: [1, 4] }, bpPm: { use: "req", types: ["duty", "postduty"] } });
    expect(["2026-12-28", "2026-12-29", "2026-12-31"].map((d) => required(s, "weight", d))).toEqual([true, false, true]);
    expect([undefined, "normal", "duty"].map((t) => required(s, "bpPm", D, day({ dayType: t as DayEntry["dayType"] })))).toEqual([false, false, true]);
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
