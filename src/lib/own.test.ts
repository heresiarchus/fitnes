import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../db";
import { makeT } from "../i18n";
import { markFromRow, rowFromMark } from "./dayForm";
import { dialEvents } from "./dial";
import { optionsOf, statusFromValue, valueOf } from "./habits";
import { blocksOf, dayAsks, habitField, moved, useOf, usualLayout, withoutBlock, withoutOwn } from "./layout";
import { mergeSettings, stampedSettings } from "./merge";
import { answerText, optionCounts, ownSeries, ownValue, spanMinutes, unwrapTimes } from "./own";
import { pingId, pingIsOver, planPings } from "./reminders";
import { buildSheets } from "./sheets";
import type { DayEntry, DaysMap, Habit, HabitMeasure, Settings } from "./types";

const D = "2026-12-28"; // a Monday
const t = makeT("uk");
const own = (id: string, measure?: HabitMeasure, x: Partial<Habit> = {}): Habit => ({ id, title: id, minVersion: "", enabled: true, remind: null, block: "evening", ...(measure ? { measure } : {}), ...x });
const S = (hs: Habit[], x: Partial<Settings> = {}): Settings => ({ ...DEFAULT_SETTINGS, habits: [...DEFAULT_SETTINGS.habits, ...hs], ...x });
const day = (date: string, id: string, value?: string | number, status: "done" | "no" | "min" | "rest" = "done"): DayEntry => ({ date, updatedAt: "", habitLog: [{ habitId: id, status, ...(value === undefined ? {} : { value }) }] });
const map = (ds: DayEntry[]): DaysMap => Object.fromEntries(ds.map((d) => [d.date, d]));

describe("answers to own fields", () => {
  const give = (m: HabitMeasure, value: string) => markFromRow(own("a", m), { ...rowFromMark(undefined), value });
  it("are kept as written: text, several options, a time, from and to", () => {
    expect(give({ type: "text" }, "  болить голова ")).toEqual({ status: "done", value: "болить голова" });
    expect(give({ type: "multi", options: ["а", "б"] }, "а, б")).toEqual({ status: "done", value: "а, б" });
    expect(give({ type: "time" }, "07:30")).toEqual({ status: "done", value: "07:30" });
    expect(give({ type: "span" }, "22:15–06:40")).toEqual({ status: "done", value: "22:15–06:40" });
  });
  it("half an answer, or one taken back, is no answer", () => {
    expect(give({ type: "span" }, "22:15–")).toBeNull();
    expect(give({ type: "time" }, "7")).toBeNull();
    expect(give({ type: "text" }, "   ")).toBeNull();
    expect(give({ type: "count" }, "")).toBeNull();
    expect(valueOf({ type: "count" }, "x")).toBeUndefined();
  });
  it("a limit is met below it, a goal above it", () => {
    const limit: HabitMeasure = { type: "count", target: 2, atMost: true };
    expect([0, 2, 3].map((n) => statusFromValue(limit, n))).toEqual(["done", "done", "no"]);
    expect([0, 1, 2].map((n) => statusFromValue({ type: "count", target: 2 }, n))).toEqual(["no", "min", "done"]);
  });
});

describe("own fields in numbers", () => {
  it("a length over midnight, times on both sides of it", () => {
    expect(spanMinutes("22:15–06:40")).toBe(505);
    expect(unwrapTimes([1410, 30, null, 1380])).toEqual([1410, 1470, null, 1380]);
    expect(unwrapTimes([420, 435])).toEqual([420, 435]);
    const h = own("bed", { type: "time" }), days = map([day("2026-12-26", "bed", "23:30"), day("2026-12-27", "bed", "00:30")]);
    expect(ownSeries(h, days, ["2026-12-26", "2026-12-27", D])).toEqual([1410, 1470, null]);
  });
  it("yes and no are 1 and 0, a skipped question is nothing", () => {
    const h = own("a", { type: "yesno" });
    expect([day(D, "a", "yes"), day(D, "a", "no", "no"), day(D, "a", undefined, "rest"), undefined].map((d) => ownValue(h, d))).toEqual([1, 0, null, null]);
  });
  it("options are counted one by one", () => {
    const h = own("a", { type: "multi", options: ["нудота", "біль", "кашель"] });
    const days = map([day("2026-12-26", "a", "нудота, біль"), day("2026-12-27", "a", "біль"), day(D, "a", "нежить")]);
    expect(optionsOf("нудота, біль")).toEqual(["нудота", "біль"]);
    expect(optionCounts(h, days, Object.keys(days)).map((o) => [o.option, o.dates.length])).toEqual([["біль", 2], ["нудота", 1], ["нежить", 1], ["кашель", 0]]);
  });
  it("answers are said in words", () => {
    const say = (h: Habit, d: DayEntry) => answerText(h, d.habitLog![0], t, "uk");
    expect(say(own("a", { type: "count", unit: "чашок" }), day(D, "a", 2))).toBe("2 чашки");
    expect(say(own("a", { type: "count", unit: "км" }), day(D, "a", 2.5))).toBe("2,5 км");
    expect(say(own("a", { type: "span" }), day(D, "a", "22:15–06:40"))).toBe("22:15–06:40 (8:25)");
    expect(say(own("a", { type: "yesno" }), day(D, "a", "no", "no"))).toBe("ні");
    expect(say(own("a", { type: "text" }), day(D, "a", undefined, "rest"))).toBe("без відповіді");
    expect(say(own("a"), day(D, "a", undefined, "rest"))).toBe("Відпочинок");
  });
});

describe("own fields and blocks on the page", () => {
  const coffee = own("own-c", { type: "count" }), pill = own("own-p", { type: "yesno" }, { block: "own-m" });
  const s = S([coffee, pill], { blocks: [{ id: "own-m", title: "Ранок" }] });
  const fields = (x: Settings, id: string) => blocksOf(x).find((b) => b.id === id)?.fields;
  it("sit in their block; habits stay among the habits", () => {
    expect(blocksOf(s).map((b) => b.id)).toEqual(["weight", "habits", "watch", "strength", "bp", "evening", "own-m"]);
    expect(fields(s, "own-m")).toEqual(["habit:own-p"]);
    expect(fields(s, "evening")!.at(-1)).toBe("habit:own-c");
    expect(fields(s, "habits")).toHaveLength(DEFAULT_SETTINGS.habits.length);
  });
  it("move within their block, and an own block moves as any other", () => {
    const up = { ...s, ...moved(s, "habit:own-c", -1) };
    expect(fields(up, "evening")!.slice(-2)).toEqual(["habit:own-c", "pain"]);
    expect(blocksOf({ ...s, ...moved(s, "own-m", -1) }).map((b) => b.id).slice(-2)).toEqual(["own-m", "evening"]);
    // A habit changes places with the next habit, over a field that lies between them in the list.
    const mixed = { ...s, habits: [s.habits[0], coffee, ...s.habits.slice(1).filter((h) => h !== coffee)] };
    expect(moved(mixed, habitField(s.habits[0]), 1)!.habits!.slice(0, 3).map((h) => h.id)).toEqual([s.habits[1].id, "own-c", s.habits[0].id]);
  });
  it("are asked for only when told so, also after going back to the usual record", () => {
    expect(useOf(s, "habit:own-c")).toBe("opt");
    const req: Settings = { ...s, layout: { "habit:own-p": { use: "req" } } };
    expect(dayAsks(req, D, undefined, true).missing).toContain("habit:own-p");
    expect(dayAsks(req, D, day(D, "own-p", undefined, "rest"), true).missing).not.toContain("habit:own-p");
    expect(useOf({ ...req, ...usualLayout(req, D) }, "habit:own-p")).toBe("opt");
  });
  it("a removed block leaves its fields to the evening, even when only another device knows of it", () => {
    const less = { ...s, ...withoutBlock(s, "own-m") };
    expect(less.habits.find((h) => h.id === "own-p")!.block).toBe("evening");
    expect(fields({ ...s, blocks: [] }, "evening")).toContain("habit:own-p");
  });
  it("a deleted field keeps its name while a day has its answer", () => {
    const kept = withoutOwn(s, "own-c", [day(D, "own-c", 2)]).habits!.find((h) => h.id === "own-c")!;
    expect(kept).toMatchObject({ gone: true, enabled: false });
    expect(fields({ ...s, habits: [kept] }, "evening")).not.toContain("habit:own-c");
    expect(withoutOwn(s, "own-c", []).habits!.some((h) => h.id === "own-c")).toBe(false);
  });
  it("blocks added on two devices both stay", () => {
    const at = (h: number) => `2026-12-28T${String(h).padStart(2, "0")}:00:00.000Z`;
    const base = stampedSettings(S([]), S([]), at(7));
    const phone = stampedSettings(base, { ...base, blocks: [{ id: "own-1", title: "Ранок" }] }, at(8));
    const computer = stampedSettings(base, { ...base, blocks: [{ id: "own-2", title: "Робота" }] }, at(9));
    expect(mergeSettings(phone, computer).blocks!.map((b) => b.id).sort()).toEqual(["own-1", "own-2"]);
  });
});

describe("a question's own reminder", () => {
  const now = new Date(`${D}T12:00:00`);
  const s = S([own("own-a", { type: "text" }, { ping: { time: "20:00" } }), own("own-b", { type: "text" }, { ping: { time: "09:00", days: [3] } })]);
  it("comes on its days until answered", () => {
    const plan = planPings(s, map([day(D, "own-a", "так")]), now, 4).map((p) => [p.habit.id, p.date]);
    expect(plan).toEqual([["own-a", "2026-12-29"], ["own-b", "2026-12-30"], ["own-a", "2026-12-30"], ["own-a", "2026-12-31"]]);
    expect(new Set(planPings(s, {}, now, 14).map((p) => p.id)).size).toBe(16);
  });
  it("is cleared once answered, or when its day is over", () => {
    const id = pingId(D, s.habits.findIndex((h) => h.id === "own-a"));
    expect(pingIsOver(id, s, {}, D)).toBe(false);
    expect(pingIsOver(id, s, map([day(D, "own-a", "так")]), D)).toBe(true);
    expect(pingIsOver(id, s, {}, "2026-12-29")).toBe(true);
  });
});

describe("own fields elsewhere", () => {
  it("the table keeps words as text and names fields apart from habits", () => {
    const hs = [own("own-t", { type: "text" }), own("own-n", { type: "count", unit: "чашок" })];
    const d: DayEntry = { date: D, updatedAt: "", habitLog: [{ habitId: "own-t", status: "done", value: "=1+1" }, { habitId: "own-n", status: "done", value: 2 }] };
    const p = buildSheets([d], [], hs, new Date(`${D}T12:00:00`)), h = p.sheets["Звички"], col = h.header.indexOf("text");
    expect(h.textCols).toContain(col + 1);
    expect(h.rows.map((r) => [r[h.header.indexOf("value")], r[col]])).toEqual([["", "=1+1"], [2, ""]]);
    expect(String(p.sheets["Для Claude"].rows[0][1])).toBe("own-t: =1+1; own-n: 2 чашок");
    expect(p.sheets["Довідник звичок"].rows.map((r) => r.at(-1))).toEqual(["field", "field"]);
  });
  it("when a field was filled in isn't an event of the day", () => {
    const d: DayEntry = { date: D, updatedAt: "", habitLog: [{ habitId: "x", status: "done", at: "10:00" }] };
    expect(dialEvents(d, [], () => false)).toEqual([]);
    expect(dialEvents(d, [])).toHaveLength(1);
  });
});
