import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../db";
import { addDays, iso, parseIso } from "./date";
import { goodDays, goodMonths, goodWords, portrait, scoreDays } from "./goodDay";
import type { DayEntry, DaysMap, DiaryItem, Habit, Settings } from "./types";

const T = "2026-12-31";
const S: Settings = { ...DEFAULT_SETTINGS, habits: [] };
const day = (i: number) => iso(addDays(parseIso("2026-10-01"), i));
const make = (n: number, f: (i: number) => Partial<DayEntry>): DaysMap => Object.fromEntries(Array.from({ length: n }, (_, i) => [day(i), { date: day(i), updatedAt: "", ...f(i) }]));
const note = (date: string, rating: number | undefined, event = "Щось добре"): DiaryItem => ({ id: date + event, kind: "diary", date, event, rating, share: true, createdAt: "", updatedAt: "" });
const ids = (l: { f: { id: string } }[]) => l.map((x) => x.f.id);

describe("which days are good", () => {
  it("is told by the day's own mark, 4 or 5", () => {
    const s = scoreDays(make(5, (i) => ({ feel: i + 1 })), [], T);
    expect(s.list.map((x) => x.good)).toEqual([false, false, false, true, true]);
    expect(s.from).toBe(4);
  });
  it("asks for a 5 from someone who gives a 4 to nearly every day", () => {
    const s = scoreDays(make(40, (i) => ({ feel: i % 10 === 0 ? 3 : i % 4 === 0 ? 5 : 4 })), [], T);
    expect(s.from).toBe(5);
    expect(s.list.filter((x) => x.good)).toHaveLength(8);
  });
  it("takes older days without a mark from the diary, when it is plain", () => {
    const s = scoreDays({}, [note("2025-03-01", 9), note("2025-03-02", 3), note("2025-03-03", 7), note("2025-03-04", undefined)], T);
    expect(s.list).toEqual([{ date: "2025-03-01", good: true }, { date: "2025-03-02", good: false }]);
    expect(s.byDiary).toBe(2);
  });
  it("believes the mark, not the diary, and leaves out deleted and coming days", () => {
    const days = { "2026-12-30": { date: "2026-12-30", feel: 2, updatedAt: "" }, "2026-12-29": { date: "2026-12-29", feel: 5, deleted: true as const, updatedAt: "" }, "2027-01-05": { date: "2027-01-05", feel: 5, updatedAt: "" } };
    expect(scoreDays(days, [note("2026-12-30", 10)], T).list).toEqual([{ date: "2026-12-30", good: false }]);
  });
});

describe("what good days have in common", () => {
  it("finds what plainly goes with them, and says how many days it rests on", () => {
    // Together on every other day; those are good 9 times out of 10, the others 3 out of 10.
    const r = goodDays(make(80, (i) => ({ partnerHere: i % 2 === 0, feel: (i % 2 === 0 ? i % 20 !== 0 : i % 20 < 6) ? 4 : 2 })), S, [], T);
    const p = r.helps.find((x) => x.f.id === "partner")!;
    expect(p.sure).toBe(true);
    expect([p.on, p.off]).toEqual([{ good: 36, n: 40 }, { good: 12, n: 40 }]);
    expect(p.diff).toBeCloseTo(0.6);
  });
  it("puts what goes with bad days apart", () => {
    const r = goodDays(make(60, (i) => ({ dayType: i % 3 === 0 ? "duty" : "normal", feel: i % 3 === 0 ? (i % 15 === 0 ? 4 : 2) : i % 4 === 0 ? 3 : 5 })), S, [], T);
    expect(ids(r.harms)).toContain("duty");
    expect(ids(r.helps)).not.toContain("duty");
  });
  it("sets like beside like: what only comes along with days off isn't praised for them", () => {
    // She is around on days off alone, good or not whether she is there; one usual day in ten has her too.
    const r = goodDays(make(90, (i) => { const off = i % 3 === 0; return { dayType: off ? "off" : "normal", partnerHere: off ? i % 15 !== 0 : i % 10 === 1, feel: off ? (i % 4 === 0 ? 3 : 5) : i % 4 === 0 ? 4 : 2 }; }), S, [], T);
    expect(ids(r.helps)).toContain("off");
    expect(ids(r.helps)).not.toContain("partner");
    expect(r.byKind.map((f) => f.id)).toContain("partner");
  });
  it("says nothing about chance, nor about a handful of days", () => {
    const r = goodDays(make(60, (i) => ({ partnerHere: i % 2 === 0, feel: i % 4 < 2 ? 4 : 2, energyAm: i < 4 ? 5 : 2 })), S, [], T);
    expect(r.none.map((f) => f.id)).toContain("partner");
    expect(r.few.map((f) => f.id)).toContain("energyAm");
    expect([...r.helps, ...r.harms].some((x) => ["partner", "energyAm"].includes(x.f.id))).toBe(false);
  });
  it("moves the border of sleep where there are nights on both sides", () => {
    const r = goodDays(make(60, (i) => ({ sleepMin: i % 2 ? 380 : 300, feel: i % 2 ? 5 : 2 })), S, [], T);
    expect(r.helps.find((x) => x.f.id === "sleep")!.f.vars).toEqual({ n: 6 });
  });
  it("counts illness only from when it could be written down", () => {
    const r = goodDays(make(60, (i) => ({ feel: i >= 40 && i < 50 ? 1 : 4, ...(i >= 40 && i < 50 ? { ill: true } : {}) })), S, [], T);
    const ill = r.harms.find((x) => x.f.id === "ill")!;
    expect([ill.on.n, ill.off.n]).toEqual([10, 10]);
  });
  it("knows the person's own questions of every kind, the deleted ones too", () => {
    const own = (id: string, type: NonNullable<Habit["measure"]>["type"], o: Partial<Habit> = {}): Habit => ({ id, title: id, minVersion: "", enabled: true, remind: null, block: "evening", measure: { type }, ...o });
    const habits = [own("yes", "yesno"), own("cups", "count"), own("mood", "choice", { measure: { type: "choice", options: ["a", "b"] } }), own("old", "yesno", { enabled: false, gone: true }), own("words", "text"), own("never", "count")];
    const r = goodDays(make(60, (i) => { const g = i % 2 === 0; return { feel: g ? 5 : 2, habitLog: [{ habitId: "yes", status: g ? "done" : "no", value: g ? "yes" : "no" }, { habitId: "cups", status: "done", value: g ? 1 : 4 }, { habitId: "mood", status: "done", value: g ? "a" : "b" }, { habitId: "old", status: g ? "done" : "no", value: g ? "yes" : "no" }, { habitId: "words", status: "done", value: "x" }] }; }), { ...S, habits }, [], T);
    expect(ids(r.helps)).toEqual(expect.arrayContaining(["habit:yes", "habit:old", "habit:mood:a"]));
    expect(ids(r.harms)).toEqual(expect.arrayContaining(["habit:cups", "habit:mood:b"]));
    expect([...r.helps, ...r.harms, ...r.none, ...r.few].filter((x) => JSON.stringify(x).includes("words") || JSON.stringify(x).includes("never"))).toEqual([]);
  });
  it("is quiet about random days nearly always", () => {
    // Forty people whose marks have nothing to do with anything.
    let clear = 0, seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < 40; k++) {
      const r = goodDays(make(90, () => ({ feel: 1 + Math.floor(rnd() * 5), partnerHere: rnd() < 0.5, energyAm: 1 + Math.floor(rnd() * 5), sleepMin: 300 + rnd() * 240, sleepStart: rnd() < 0.5 ? "23:10" : "00:40", steps: rnd() * 12000, dayType: rnd() < 0.3 ? "off" : rnd() < 0.3 ? "duty" : "normal" })), S, [], T);
      clear += [...r.helps, ...r.harms].filter((x) => x.sure).length;
    }
    expect(clear).toBeLessThanOrEqual(4);
  });
});

describe("the rest of the page", () => {
  const days = make(40, (i) => ({ feel: i % 2 ? 5 : 2, energyPm: i % 2 ? 4 : 2 })), { list } = scoreDays(days, [], T);
  it("compares the numbers of good days with the others", () => expect(portrait(days, list)).toEqual([{ m: "energyPm", good: 4, rest: 2 }]));
  it("counts months with enough days", () => expect(goodMonths(list)).toEqual([{ month: "2026-10", side: { good: 15, n: 31 } }, { month: "2026-11", side: { good: 5, n: 9 } }]));
  it("lists what was written on good days alone, the best first", () => {
    const l = goodWords([note(day(1), 8, "a"), note(day(2), 10, "b"), note(day(3), 10, "c"), note(day(5), 3, "d")], list);
    expect(l.map((x) => x.event)).toEqual(["c", "a"]);
  });
});
