import { describe, expect, it } from "vitest";
import { changes, mergeDays, sameDay, stamped, withChanges } from "./merge";
import type { DayEntry } from "./types";

const D = "2026-12-28";
const at = (h: number, m = 0) => new Date(Date.UTC(2026, 11, 28, h, m)).toISOString();
/** One device's copy of the day, changed step by step. */
const write = (d: DayEntry | undefined, h: number, patch: Partial<DayEntry>) => {
  const next = Object.fromEntries(Object.entries({ ...(d ?? { date: D }), ...patch }).filter(([, v]) => v !== undefined));
  return stamped(d, { ...next, updatedAt: at(h) } as DayEntry);
};
const plain = ({ stamps: _, updatedAt: __, ...d }: DayEntry) => d;

describe("two copies of one day", () => {
  const morning = write(undefined, 6, { weight: 90, weightCond: "morning", habitLog: [{ habitId: "a", status: "done" }] });
  it("keep every answer, whichever copy was written last", () => {
    const phone = write(write(morning, 12, { steps: 4000 }), 22, { feel: 4, bp: { e1: { sys: 120, dia: 80, pulse: 60 } } });
    const computer = write(morning, 23, { energyPm: 3, bp: { m1: { sys: 130, dia: 85, pulse: 66 } }, habitLog: [{ habitId: "a", status: "done" }, { habitId: "b", status: "min" }] });
    const both = mergeDays(phone, computer);
    expect(plain(both)).toEqual({ date: D, weight: 90, weightCond: "morning", steps: 4000, feel: 4, energyPm: 3, bp: { m1: { sys: 130, dia: 85, pulse: 66 }, e1: { sys: 120, dia: 80, pulse: 60 } }, habitLog: [{ habitId: "a", status: "done" }, { habitId: "b", status: "min" }] });
    // Every device comes to the same day, and joining again changes nothing.
    expect(mergeDays(computer, phone)).toEqual(both);
    expect(mergeDays(both, phone)).toBe(both);
    expect(both.updatedAt > computer.updatedAt).toBe(true);
  });
  it("take the later of two different answers, and the later removal", () => {
    const phone = write(morning, 20, { feel: 2, note: "x" }), computer = write(morning, 21, { feel: 5 });
    expect(mergeDays(phone, computer)).toMatchObject({ feel: 5, note: "x" });
    const cleared = write(phone, 22, { feel: undefined });
    expect(mergeDays(cleared, computer).feel).toBeUndefined();
    expect(mergeDays(cleared, write(computer, 23, { feel: 3 })).feel).toBe(3);
  });
  it("weighed or not weighed, never both", () => {
    const no = write(undefined, 8, { noWeight: true }), yes = write(undefined, 9, { weight: 91, weightCond: "other" });
    expect(plain(mergeDays(no, yes))).toEqual({ date: D, weight: 91, weightCond: "other" });
  });
  it("recovery on one device drops the illness's details from the other", () => {
    const ill = write(undefined, 8, { ill: true, symptoms: ["cough"] });
    const both = mergeDays(write(ill, 20, { ill: false, symptoms: undefined }), write(ill, 12, { temps: [{ time: "12:00", value: 37.4 }] }));
    expect(plain(both)).toEqual({ date: D, ill: false });
  });
  it("copies from before the times were noted lose nothing either", () => {
    const full: DayEntry = { date: D, steps: 5000, feel: 4, updatedAt: at(21) }, steps: DayEntry = { date: D, steps: 6200, updatedAt: at(30) };
    expect(mergeDays(full, steps)).toMatchObject({ steps: 6200, feel: 4 });
    expect(mergeDays(steps, full)).toMatchObject({ steps: 6200, feel: 4 });
    // An older version of the app saved the day over the noted times: they don't count for it.
    const old = { ...write(morning, 12, { feel: 1 }), feel: 3, updatedAt: at(23) };
    expect(mergeDays(write(morning, 22, { feel: 2 }), old).feel).toBe(3);
  });
  it("a deleted day stays deleted, and what is written after it starts clean", () => {
    const gone: DayEntry = { date: D, deleted: true, updatedAt: at(12) };
    expect(mergeDays(morning, gone)).toBe(gone);
    const again = stamped(gone, { date: D, feel: 5, updatedAt: at(13) });
    // The other device still holds the day from before the deletion.
    expect(plain(mergeDays(again, write(morning, 9, { steps: 3000 })))).toEqual({ date: D, feel: 5 });
  });
});

describe("a clock that stands still or was set back", () => {
  it("still gives every new version a newer stamp, so that it is sent and wins", () => {
    const first = write(undefined, 23, { steps: 3400 });
    for (const h of [23, 21]) {
      const second = write(first, h, { feel: 4 });
      expect(second.updatedAt > first.updatedAt).toBe(true);
      expect(second.stamps?.f.feel).toBe(second.updatedAt);
      expect(plain(mergeDays(first, second))).toMatchObject({ steps: 3400, feel: 4 });
      const gone = stamped(second, { date: D, deleted: true, updatedAt: at(h) });
      expect(mergeDays(second, gone)).toBe(gone);
    }
  });
});

describe("changes to a day", () => {
  it("touch only their own answers", () => {
    const from: DayEntry = { date: D, updatedAt: "", feel: 3 }, to: DayEntry = { date: D, updatedAt: "", feel: 4, pain: { foot: 2 } };
    const stored: DayEntry = { date: D, updatedAt: at(9), steps: 100, note: "n", pain: { back: 1 } };
    expect(withChanges(stored, changes(from, to))).toEqual({ ...stored, feel: 4, pain: { back: 1, foot: 2 } });
    expect(withChanges({ date: D, updatedAt: "", feel: 3 }, changes(from, undefined))).toBeNull();
  });
  it("the same answers in another order are the same day", () => {
    expect(sameDay({ date: D, updatedAt: "a", bp: { e1: { sys: 1, dia: 2, pulse: null } }, feel: 1 }, { feel: 1, bp: { e1: { pulse: null, dia: 2, sys: 1 } }, date: D, updatedAt: "b" })).toBe(true);
  });
});
