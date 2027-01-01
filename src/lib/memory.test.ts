import { describe, expect, it } from "vitest";
import { ago, hardDay, mayReturn, memoryFor } from "./memory";
import type { DayEntry, DaysMap, DiaryItem } from "./types";

const T = "2027-01-10", Y = "2027-01-09";
const D = (o: Record<string, Partial<DayEntry>>): DaysMap => Object.fromEntries(Object.entries(o).map(([date, d]) => [date, { date, updatedAt: "", ...d }]));
const e = (id: string, date: string, rating?: number, o: Partial<DiaryItem> = {}): DiaryItem => ({ id, kind: "diary", date, event: id, rating, share: true, createdAt: "", updatedAt: "", ...o });

describe("a hard day", () => {
  it("is one with a low mark, or low energy while there is no mark", () => {
    expect(hardDay(D({ [T]: { feel: 2 } }), T)).toBe(true);
    expect(hardDay(D({ [T]: { energyAm: 1 } }), T)).toBe(true);
    expect(hardDay(D({ [T]: { energyAm: 1, feel: 4 } }), T)).toBe(false);
    expect(hardDay(D({ [T]: { energyAm: 1, energyPm: 4 } }), T)).toBe(false);
  });
  it("is a day of illness, also one that only carries on", () => {
    expect(hardDay(D({ [T]: { ill: true, feel: 4 } }), T)).toBe(true);
    expect(hardDay(D({ [Y]: { ill: true, feel: 3 } }), T)).toBe(true);
    expect(hardDay(D({ [Y]: { ill: true }, [T]: { ill: false } }), T)).toBe(false);
  });
  it("is the morning after one, until the new day says otherwise", () => {
    expect(hardDay(D({ [Y]: { feel: 1 } }), T)).toBe(true);
    expect(hardDay(D({ [Y]: { feel: 1 }, [T]: { energyAm: 4 } }), T)).toBe(false);
    expect(hardDay(D({ [Y]: { feel: 1, deleted: true } }), T)).toBe(false);
    expect(hardDay({}, T)).toBe(false);
  });
});

describe("what comes back", () => {
  it("is good, old enough, not put away and not from an illness", () => {
    const days = D({ "2026-12-01": { feel: 5 }, "2026-12-02": { feel: 2 }, "2026-12-03": { ill: true } });
    const may = (x: DiaryItem) => mayReturn(x, days, T);
    expect(may(e("a", "2026-11-20", 8))).toBe(true);
    expect(may(e("a", "2026-11-20", 7))).toBe(false);
    expect(may(e("a", "2026-12-28", 10))).toBe(false);
    expect(may(e("a", "2026-11-20", 9, { quiet: true }))).toBe(false);
    expect(may(e("a", "2026-11-20", 9, { deleted: true }))).toBe(false);
    expect(may(e("a", "2026-12-03", 9))).toBe(false);
    // Without a rating the day's own mark tells.
    expect([may(e("a", "2026-12-01")), may(e("a", "2026-12-02")), may(e("a", "2026-11-20"))]).toEqual([true, false, false]);
  });
  it("stays the same the whole day, and differs from day to day", () => {
    const list = Array.from({ length: 30 }, (_, i) => e("e" + i, "2026-11-20", 9));
    const one = memoryFor(list, {}, T)!;
    expect(memoryFor([...list].reverse(), {}, T)).toBe(one);
    const seen = new Set(Array.from({ length: 20 }, (_, i) => memoryFor(list, {}, `2027-02-${String(i + 1).padStart(2, "0")}`)!.id));
    expect(seen.size).toBeGreaterThan(10);
    expect(memoryFor([], {}, T)).toBeNull();
  });
  it("is dated in the biggest whole unit", () => {
    expect([ago("2026-12-27", T), ago("2026-12-20", T), ago("2026-12-10", T), ago("2026-11-11", T), ago("2026-01-11", T), ago("2025-01-10", T)])
      .toEqual([{ unit: "weeks", n: 2 }, { unit: "weeks", n: 3 }, { unit: "months", n: 1 }, { unit: "months", n: 1 }, { unit: "months", n: 11 }, { unit: "years", n: 2 }]);
  });
});
