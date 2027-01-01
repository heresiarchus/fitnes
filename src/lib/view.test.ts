import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../db";
import { mergeSettings, stampedSettings } from "./merge";
import type { DayEntry, Habit, Settings } from "./types";
import { bigTiles, changedView, inView, movedPart, partsOf, tileRows, usualView, VIEW_LISTS, viewOf, withBig, withPart } from "./view";
import { weekTiles } from "./week";
import { periodRows } from "./rows";

const T = "2026-12-28";
const goals = [{ metric: "steps" as const, target: 6000, on: true }, { metric: "activeKcal" as const, target: 500, on: false }];
const cup: Habit = { id: "own-c", title: "Кава", minVersion: "", enabled: true, remind: null, block: "evening", measure: { type: "count" } };
const S = (o: Partial<Settings> = {}): Settings => ({ ...DEFAULT_SETTINGS, goals, ...o });

describe("what Overview and Analytics show", () => {
  it("is everything at first, but calories and distance only as goals", () => {
    const s = S({ habits: [] });
    expect(viewOf(s, "tile")).toEqual(["tile.steps", "tile.sleepH", "tile.weight", "tile.activeMin"]);
    expect(viewOf(S({ habits: [], goals: goals.map((g) => ({ ...g, on: true })) }), "tile")).toContain("tile.activeKcal");
    for (const l of VIEW_LISTS) if (l !== "tile") expect(viewOf(s, l)).toEqual(partsOf(s, l));
    expect(changedView(s)).toBe(false);
  });
  it("leaves out what was put away in the record, until it is turned on here", () => {
    const s = S({ layout: { weight: { use: "off" }, bpAm: { use: "off" }, bpPm: { use: "off" }, steps: { use: "off" }, workouts: { use: "off" } } });
    expect(viewOf(s, "tile")).toEqual(["tile.steps", "tile.sleepH"]); // steps still have a goal
    expect(viewOf(s, "more")).not.toContain("more.weight");
    expect(viewOf(s, "more")).toContain("more.move"); // strength is still there
    expect(viewOf(s, "health")).not.toContain("health.bp");
    expect(inView({ ...s, ...withPart(s, "health.bp", true) }, "health.bp")).toBe(true);
    expect(changedView(s)).toBe(false);
  });
  it("one of two readings of pressure is enough to keep it", () => {
    expect(inView(S({ layout: { bpAm: { use: "off" } } }), "health.bp")).toBe(true);
  });
  it("keeps weight hidden for those who hid it before, and shows it once ticked", () => {
    const s = S({ hideWeight: true });
    expect(inView(s, "tile.weight")).toBe(false);
    expect(changedView(s)).toBe(true);
    expect(inView({ ...s, ...withPart(s, "tile.weight", true) }, "tile.weight")).toBe(true);
    expect(inView({ ...s, ...usualView() }, "tile.weight")).toBe(true);
  });
  it("forgets a choice that is the usual one, so a goal set later brings its tile", () => {
    let s = S();
    s = { ...s, ...withPart(s, "tile.distanceKm", true) };
    expect(s.view).toEqual({ "tile.distanceKm": true });
    s = { ...s, ...withPart(s, "tile.distanceKm", false) };
    expect(s.view).toEqual({});
    expect(changedView(s)).toBe(false);
    expect(inView({ ...s, goals: [{ metric: "distanceKm", target: 5, on: true }] }, "tile.distanceKm")).toBe(true);
  });
  it("moves within a list, over the hidden ones too, and back", () => {
    let s = S();
    s = { ...s, ...movedPart(s, "home.tiles", -1) };
    expect(partsOf(s, "home").slice(1, 6)).toEqual(["home.modes", "home.duty", "home.habits", "home.tiles", "home.summary"]);
    expect(partsOf(s, "more")).toEqual(partsOf(S(), "more"));
    s = { ...s, ...movedPart(s, "home.tiles", 1) };
    expect(partsOf(s, "home")).toEqual(partsOf(S(), "home"));
    expect(movedPart(s, "home.memory", -1)).toEqual({});
    expect(movedPart(s, "home.ask", 1)).toEqual({});
  });
  it("has the tiles of own fields among the others", () => {
    const s = S({ habits: [cup] });
    expect(partsOf(s, "tile").at(-1)).toBe("tile.habit:own-c");
    expect(inView(s, "tile.habit:own-c")).toBe(false);
    const on = { ...s, ...withPart(s, "tile.habit:own-c", true) };
    expect(on.habits[0].tile).toBe(true);
    let up = on;
    for (let i = 0; i < 6; i++) up = { ...up, ...movedPart(up, "tile.habit:own-c", -1) };
    expect(viewOf(up, "tile")[0]).toBe("tile.habit:own-c");
    // A field added later comes right after the own one before it.
    expect(partsOf({ ...up, habits: [...up.habits, { ...cup, id: "own-d" }] }, "tile").slice(0, 2)).toEqual(["tile.habit:own-c", "tile.habit:own-d"]);
    expect(partsOf({ ...on, habits: [{ ...cup, gone: true, enabled: false }] }, "tile")).not.toContain("tile.habit:own-c");
  });
  it("two devices hide different parts and both stay hidden", () => {
    const at = (h: number) => `${T}T${String(h).padStart(2, "0")}:00:00.000Z`, base = stampedSettings(S(), S(), at(7));
    const a = stampedSettings(base, { ...base, ...withPart(base, "home.ask", false) }, at(8)), b = stampedSettings(base, { ...base, ...withPart(base, "health.table", false) }, at(9));
    expect(mergeSettings(a, b).view).toEqual({ "home.ask": false, "health.table": false });
  });
});

describe("big tiles", () => {
  it("the first tile is big until one is chosen, and two at most", () => {
    const s = S();
    expect(bigTiles(s)).toEqual([viewOf(s, "tile")[0]]);
    const none = { ...s, ...withBig(s, "tile.steps", false) };
    expect(bigTiles(none)).toEqual([]);
    const two = { ...s, ...withBig(s, "tile.weight", true) };
    expect(bigTiles(two)).toEqual(["tile.steps", "tile.weight"]);
    expect(bigTiles({ ...two, ...withBig(two, "tile.sleepH", true) })).toEqual(["tile.weight", "tile.sleepH"]);
    expect(changedView(none)).toBe(true);
    expect(changedView({ ...none, ...usualView() })).toBe(false);
  });
  it("a tile put away doesn't keep a big place", () => {
    const s = { ...S(), bigTiles: ["tile.weight", "tile.steps"] }, away = { ...s, ...withPart(s, "tile.weight", false) };
    expect(bigTiles({ ...away, ...withBig(away, "tile.sleepH", true) })).toEqual(["tile.steps", "tile.sleepH"]);
  });
  it("no row is left half empty, and the order holds otherwise", () => {
    const say = (ids: string, big: string) => tileRows([...ids], [...big]).map((x) => (x.size === "big" ? x.id.toUpperCase() : x.size === "wide" ? `${x.id}!` : x.id)).join("");
    expect(say("abcde", "a")).toBe("Abcde");
    expect(say("abcd", "a")).toBe("Abcd!");
    expect(say("abcd", "b")).toBe("acBd!");
    expect(say("abc", "bc")).toBe("a!BC");
    expect(say("abc", "")).toBe("abc!");
    expect(say("a", "a")).toBe("A");
    expect(say("", "a")).toBe("");
    // Whatever is chosen, every tile is there once and small ones go in pairs.
    for (let n = 0; n < 7; n++) for (let m = 0; m < 2 ** n; m++) {
      const ids = [..."abcdef"].slice(0, n), got = tileRows(ids, ids.filter((_, i) => m >> i & 1));
      expect(got.map((x) => x.id).sort()).toEqual(ids);
      let half = 0;
      for (const x of got) { if (x.size === "half") half++; else expect(half % 2).toBe(0); }
      expect(half % 2).toBe(0);
    }
  });
});

describe("the numbers on them", () => {
  const day = (o: Partial<DayEntry>): Record<string, DayEntry> => ({ [T]: { date: T, updatedAt: "", ...o } });
  it("a tile turned on by hand is there without data too", () => {
    const ids = (s: Settings) => weekTiles(day({ steps: 5 }), s, T).map((x) => x.id);
    expect(ids(S())).toEqual(["steps", "weight"]);
    expect(ids(S({ view: { "tile.sleepH": true, "tile.distanceKm": true, "tile.weight": false } }))).toEqual(["steps", "sleepH", "distanceKm"]);
  });
  it("the week has no row for strength that was put away, unless there was some", () => {
    const off: Settings = { ...S(), layout: { strength: { use: "off" } } }, now = new Date().toISOString().slice(0, 10);
    const ids = (d: Partial<DayEntry>, s: Settings) => periodRows({ [now]: { date: now, updatedAt: "", ...d } }, s, "week", 0).map((r) => r.id);
    expect(ids({ steps: 5 }, S())).toContain("strength");
    expect(ids({ steps: 5 }, off)).not.toContain("strength");
    expect(ids({ strength: [{ id: "chair", sets: 1, reps: 5 }] }, off)).toContain("strength");
  });
});
