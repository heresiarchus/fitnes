import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../db";
import { addDays, iso, parseIso } from "./date";
import { required } from "./layout";
import { lessOffer, withLess, withoutLess } from "./less";
import { mergeSettings, stampedSettings } from "./merge";
import type { DayEntry, DaysMap, Habit, Settings } from "./types";

const T = "2027-03-01";
const S: Settings = { ...DEFAULT_SETTINGS, habits: [] };
/** The n days before today; i counts from the oldest. */
const make = (n: number, f: (i: number) => Partial<DayEntry>): DaysMap => Object.fromEntries(Array.from({ length: n }, (_, i) => { const date = iso(addDays(parseIso(T), i - n)); return [date, { date, updatedAt: "", ...f(i) }]; }));
const feel = (i: number) => [2, 4, 5, 3, 4, 1, 5][i % 7];
/** Energy that follows the mark of the day, so it earns its place. */
const useful = (i: number) => ({ feel: feel(i), energyAm: feel(i), energyPm: feel(i) });

describe("a question that could be asked less often", () => {
  it("is one whose answers go along with nothing", () => {
    const o = lessOffer(make(70, (i) => ({ ...useful(i), partnerHere: i % 2 === 0 })), S, T);
    expect(o).toEqual({ id: "partner", n: 70, why: "alone", to: "opt" });
  });
  it("is one always answered the same way", () => {
    expect(lessOffer(make(70, (i) => ({ ...useful(i), partnerHere: i !== 5 })), S, T)).toMatchObject({ id: "partner", why: "same" });
    expect(lessOffer(make(70, (i) => ({ feel: feel(i), energyPm: feel(i), energyAm: 3, partnerHere: feel(i) >= 4 })), S, T)).toEqual({ id: "energyAm", n: 70, why: "same", to: "week" });
  });
  it("isn't one that tells something, nor one answered for less than two months", () => {
    expect(lessOffer(make(70, (i) => ({ ...useful(i), partnerHere: feel(i) >= 4 })), S, T)).toBeNull();
    expect(lessOffer(make(59, (i) => ({ ...useful(i), partnerHere: i % 2 === 0 })), S, T)).toBeNull();
  });
  it("can't be judged without the marks of the days", () => {
    expect(lessOffer(make(70, (i) => ({ partnerHere: i % 2 === 0, steps: 5000 + (i % 3) })), S, T)).toBeNull();
  });
  it("is never one that isn't asked for every day anyway", () => {
    const days = make(70, (i) => ({ ...useful(i), partnerHere: i % 2 === 0 }));
    expect(lessOffer(days, { ...S, layout: { partner: { use: "opt" } } }, T)).toBeNull();
    expect(lessOffer(days, { ...S, layout: { partner: { days: [0] } } }, T)).toBeNull();
  });
  it("is never what serves something by itself", () => {
    const days = make(70, (i) => ({ ...useful(i), partnerHere: feel(i) >= 4, weight: 90, dayType: "normal", bp: { e1: { sys: 120, dia: 80 } } }) as Partial<DayEntry>);
    expect(lessOffer(days, { ...S, layout: { bpPm: { use: "req" } } }, T)).toBeNull();
  });
  it("may be one of the person's own, but not a habit, a goal or words", () => {
    const q = (o: Partial<Habit>): Habit => ({ id: "q", title: "Кава", minVersion: "", enabled: true, remind: null, block: "evening", measure: { type: "count" }, ...o });
    const days = make(70, (i) => ({ ...useful(i), partnerHere: feel(i) >= 4, habitLog: [{ habitId: "q", status: "done", value: 2 }] }));
    const s = (h: Habit): Settings => ({ ...S, habits: [h], layout: { "habit:q": { use: "req" } } });
    expect(lessOffer(days, s(q({})), T)).toMatchObject({ id: "habit:q", why: "same", to: "week" });
    expect(lessOffer(days, s(q({ block: undefined })), T)).toBeNull();
    expect(lessOffer(days, s(q({ measure: { type: "count", target: 1 } })), T)).toBeNull();
    expect(lessOffer(days, s(q({ measure: { type: "text" } })), T)).toBeNull();
  });
});

describe("the answer to the offer", () => {
  const days = make(70, (i) => ({ feel: feel(i), energyPm: feel(i), energyAm: 3, partnerHere: i % 2 === 0 })), o = lessOffer(days, S, T)!;
  it("once a week is on Sundays from now on, and the days before stay as they were", () => {
    const s = { ...S, ...withLess(S, o, true, T) };
    expect([required(s, "energyAm", "2027-03-07"), required(s, "energyAm", "2027-03-08")]).toEqual([true, false]);
    expect({ ...s, ...withoutLess(s, "energyAm", undefined) }.layout).toEqual({});
  });
  it("turned down, leaves all as it is and isn't repeated for half a year; the next question waits a month", () => {
    const s = { ...S, ...withLess(S, o, false, T) };
    expect(s.layout).toBeUndefined();
    expect(lessOffer(days, s, "2027-03-20")).toBeNull();
    expect(lessOffer(days, s, "2027-04-02")?.id).toBe("partner");
  });
  it("isn't lost when another device changes something meanwhile", () => {
    const a = stampedSettings(S, { ...S, ...withLess(S, o, false, T) }, "2027-03-01T08:00:00.000Z"), b = stampedSettings(S, { ...S, lessSeen: { partner: "2027-02-20" } }, "2027-03-01T09:00:00.000Z");
    expect(mergeSettings(a, b).lessSeen).toEqual({ energyAm: T, partner: "2027-02-20" });
  });
});
