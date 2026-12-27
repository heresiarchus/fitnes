import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../db";
import type { DayEntry, Item } from "../lib/types";
import { accountHasAll, type OldCopy, onlyInOldCopy, parseOldCopy } from "./oldCopy";

const at = (d: number) => `2026-11-${String(d).padStart(2, "0")}T10:00:00.000Z`;
const day = (date: string, u: number, extra: Partial<DayEntry> = {}): DayEntry => ({ date, updatedAt: at(u), ...extra });
const diary = (id: string, u: number): Item => ({ id, kind: "diary", date: "2026-11-01", event: "x", share: true, createdAt: at(1), updatedAt: at(u) });
const copy = (days: DayEntry[], items: Item[] = [], u?: number): OldCopy => ({ days, items, settings: u ? { ...DEFAULT_SETTINGS, updatedAt: at(u) } : null });

describe("the last read of the old GitHub copy", () => {
  it("brings only what is missing or newer there", () => {
    const file = copy([day("2026-11-01", 5), day("2026-11-02", 5), day("2026-11-03", 5, { deleted: true })], [diary("a", 5), diary("b", 5)], 3);
    const local = copy([day("2026-11-01", 6), day("2026-11-03", 4)], [diary("a", 5)], 4);
    const r = onlyInOldCopy(file, local);
    expect(r.days.map((d) => d.date)).toEqual(["2026-11-02", "2026-11-03"]);
    expect(r.items.map((i) => i.id)).toEqual(["b"]);
    expect(r.settings).toBeNull();
  });
  it("counts as moved only when the account holds every record, as new or newer", () => {
    const file = copy([day("2026-11-01", 5)], [diary("a", 5)], 3);
    const all = { "day:2026-11-01": at(5), "item:a": at(9), "settings:main": at(3) };
    expect(accountHasAll(file, all)).toBe(true);
    expect(accountHasAll(file, { ...all, "item:a": at(4) })).toBe(false);
    expect(accountHasAll(file, { "item:a": at(9), "settings:main": at(3) })).toBe(false);
  });
  it("reads the old file format and refuses anything else", () => {
    const text = JSON.stringify({ format: "fitnes-sync", version: 1, settings: null, days: [day("2026-11-01", 5), null, { date: 1 }], items: [diary("a", 5), {}] });
    expect(parseOldCopy(text)).toEqual({ days: [day("2026-11-01", 5)], items: [diary("a", 5)], settings: null });
    expect(() => parseOldCopy(JSON.stringify({ format: "other", days: [] }))).toThrow();
  });
});
