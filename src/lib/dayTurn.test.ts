import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../db";
import { makeT } from "../i18n";
import { isClosed, nearDay, startFor } from "./dayTurn";
import { dayAsks, withRule } from "./layout";
import type { DayEntry, Settings } from "./types";

const T = "2026-12-29", Y = "2026-12-28";
const S = (o: Partial<Settings> = {}): Settings => ({ ...DEFAULT_SETTINGS, habits: [], layout: { ...Object.fromEntries(["weight", "energyAm", "energyPm", "dayType", "partner", "diary"].map((k) => [k, { use: "opt" }])) }, ...o });
const day = (date: string, o: Partial<DayEntry> = {}) => ({ date, updatedAt: date + "T20:00:00Z", ...o }) as DayEntry;

describe("days on Overview", () => {
  it("says how far a day is", () => {
    const t = makeT("uk");
    expect(["2026-12-29", Y, "2026-12-30", "2026-12-27", "2026-12-18", "2027-01-02"].map((d) => nearDay(t, d, T))).toEqual(["Сьогодні", "Вчора", "Завтра", "2 дні тому", "11 днів тому", "Через 4 дні"]);
  });
  it("shows five days back, today and tomorrow, and a far day among its neighbours", () => {
    expect([startFor(T, T), startFor("2026-12-24", T), startFor("2026-12-30", T), startFor("2026-12-10", T), startFor("2027-01-05", T)])
      .toEqual(["2026-12-24", "2026-12-24", "2026-12-24", "2026-12-07", "2027-01-02"]);
  });
  it("stamps only a day whose every answer is there, and waits for the diary", () => {
    const s = S(), days = { [Y]: day(Y, { feel: 4 }), [T]: day(T, { steps: 900 }) };
    expect([isClosed(s, days, Y, new Set()), isClosed(s, days, T, new Set()), isClosed(s, days, "2026-12-20", new Set()), isClosed(s, days, Y, undefined)]).toEqual([true, false, false, false]);
    const withDiary = S({ layout: { ...s.layout, diary: { use: "req" } } });
    expect([isClosed(withDiary, days, Y, new Set()), isClosed(withDiary, days, Y, new Set([Y]))]).toEqual([false, true]);
  });
});

describe("a new demand starts on the day it is made", () => {
  const asked = (s: Settings, d: string) => dayAsks(s, d, undefined, true).asked;
  it("leaves the days before it closed", () => {
    const s = S(), next = { ...s, ...withRule(s, "note", (r) => ({ ...r, use: "req" }), T) };
    expect(next.layout!.note).toEqual({ use: "req", since: T });
    expect([asked(next, Y).includes("note"), asked(next, T).includes("note")]).toEqual([false, true]);
    expect(isClosed(next, { [Y]: day(Y, { feel: 4 }) }, Y, new Set())).toBe(true);
  });
  it("keeps its first day when only the table's rule changes, and drops it with the demand", () => {
    const s = S({ layout: { note: { use: "req", since: Y } } });
    expect(withRule(s, "note", (r) => ({ ...r, kept: [[T]] }), T).layout!.note).toEqual({ use: "req", since: Y, kept: [[T]] });
    expect(withRule(s, "note", (r) => ({ ...r, use: "opt" }), T).layout!.note).toEqual({ use: "opt" });
  });
  it("counts other days of the week from today too", () => {
    const s = S({ layout: { weight: { use: "req" } } });
    expect(withRule(s, "weight", (r) => ({ ...r, days: [1] }), T).layout!.weight).toEqual({ use: "req", days: [1], since: T });
  });
});
