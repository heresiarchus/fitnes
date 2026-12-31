import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../db";
import { makeT } from "../i18n";
import { samsungDay, type StepRecord } from "./healthMap";
import type { DayEntry, DaysMap, Settings } from "./types";
import { poseOf } from "./scene";
import { manNow, widgetData } from "./widget";

/** Files for the Java tests: what the phone reads must be what the app really writes and counts. */
const FOR_JAVA = "../../android/app/src/test/resources/";
const day = (date: string, x: Partial<DayEntry>): DayEntry => ({ date, updatedAt: "", ...x });

describe("the widget's numbers", () => {
  const now = new Date(2026, 8, 16, 14, 20);
  const days: DaysMap = {
    "2026-09-12": day("2026-09-12", { steps: 5200 }), "2026-09-13": day("2026-09-13", { steps: 8800 }), "2026-09-15": day("2026-09-15", { steps: 7100 }),
    "2026-09-16": day("2026-09-16", { steps: 3400, activeKcal: 310, activeMin: 28, walkMin: 80, cardioMin: 15 }),
  };
  const s: Settings = { ...DEFAULT_SETTINGS, healthLinked: true };

  it("are written the way WidgetStateTest.java reads them", async () => {
    const data = { ...widgetData(days, s, makeT("uk"), "uk", now), at: 1789560000000 };
    expect(data.main).toMatchObject({ m: "steps", v: 3400, target: 6000 });
    expect(data.week).toEqual([null, null, 5200, 8800, null, 7100, 3400]);
    expect(data.days[0]).toBe("нд");
    await expect(JSON.stringify(data, null, 1) + "\n").toMatchFileSnapshot(FOR_JAVA + "widget.json");
  });

  it("follow the same goal as the home screen, or plain steps without one", () => {
    const only = (metric: string) => ({ ...s, goals: s.goals.map((g) => ({ ...g, on: g.metric === metric })) });
    const sleep = widgetData({ "2026-09-16": day("2026-09-16", { sleepMin: 402 }) }, only("sleepH"), makeT("en"), "en", now);
    expect(sleep.main).toMatchObject({ m: "sleepH", v: 6.7, target: 7, dec: 1 });
    expect(sleep.others).toEqual([]);
    const none = widgetData({}, only("-"), makeT("uk"), "uk", now);
    expect(none).toMatchObject({ goal: false, main: { m: "steps", v: null, target: 0 }, week: Array(7).fill(null) });
  });

  it("let the phone bring newer steps only when they come from the watch", () => {
    expect(widgetData(days, s, makeT("uk"), "uk", now).auto).toBe(true);
    expect(widgetData(days, { ...s, sources: { ...s.sources, steps: false } }, makeT("uk"), "uk", now).auto).toBe(false);
    expect(widgetData(days, { ...s, healthLinked: false }, makeT("uk"), "uk", now).auto).toBe(false);
  });
});

describe("the little man in the widget", () => {
  const now = new Date(2026, 8, 16, 14, 20), today = "2026-09-16", next = "2026-09-17";
  const s: Settings = { ...DEFAULT_SETTINGS, healthLinked: true }, t = makeT("uk");
  const men = (days: DaysMap, diary?: Set<string>, set = s) => widgetData(days, set, t, "uk", now, 0, diary).men;

  it("does what he does in the app, at every hour and with any number of steps", () => {
    const facts = { date: today, type: "normal" as const, strength: false, sleepMin: 300 };
    const m = men({ [today]: day(today, { dayType: "normal", sleepMin: 300, partnerHere: true }) });
    for (let hour = 0; hour < 24; hour++) for (const share of [0, 0.04, 0.06, 0.7, 1, 1.4]) expect(manNow(m, today, hour, share)).toEqual({ pose: poseOf({ ...facts, hour, share }), pair: true });
  });

  it("knows what tomorrow begins with, and nothing about the days after", () => {
    const m = men({ [today]: day(today, { dayType: "duty", ill: false, partnerHere: true }) });
    expect(manNow(m, today, 14, 0.5)).toEqual({ pose: "duty", pair: true });
    expect(manNow(m, next, 9, 0)).toEqual({ pose: "sleep", pair: false });
    expect(manNow(men({ [today]: day(today, { ill: true }) }), next, 9, 0).pose).toBe("ill");
    for (const [hour, pose] of [[4, "sleep"], [9, "walk"], [22, "walk"], [23, "sleep"]] as const) expect(manNow(m, "2026-09-20", hour, 0).pose).toBe(pose);
  });

  it("lights the fire only when the diary is written too", () => {
    const only = { ...s, habits: [], layout: Object.fromEntries(["weight", "feel", "energyAm", "energyPm", "dayType", "partner", "note", "strength", "bpAm", "bpPm"].map((id) => [id, { use: "opt" as const }])) };
    const days = { [today]: day(today, { steps: 3400 }) };
    expect(manNow(men(days, new Set([today]), only), today, 20, 0.5).pose).toBe("fire");
    expect(manNow(men(days, new Set(), only), today, 20, 0.5).pose).not.toBe("fire");
  });
});

describe("a day's steps counted on the phone", () => {
  it("come out as in the app (StepCountTest.java)", async () => {
    // The same "random" days every time.
    let seed = 7;
    const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
    const at = (min: number, sec = 0) => new Date(Date.UTC(2026, 10, 12, 0, min, sec)).toISOString();
    const SH = "com.sec.android.app.shealth", FIT = "com.google.android.apps.fitness";
    const rec = (a: string, b: string, value: number, deviceType: string, sourceName = SH): StepRecord => ({ startDate: a, endDate: b, value, sourceName, deviceType });
    const minutes = (from: number, n: number, dev: string, sec = 0) => Array.from({ length: n }, (_, i) => rec(at(from + i, sec), at(from + i + 1, sec), 60 + rnd(70), dev));
    const mixed = Array.from({ length: 6 }, (_, k) => {
      const recs = [...minutes(480 + rnd(60), 20 + rnd(30), "watch"), ...minutes(485 + rnd(60), 15 + rnd(30), "phone", rnd(60)), rec(at(700), at(700 + 15 * (1 + rnd(4))), rnd(3000), "phone"), rec(at(900, 13), at(900, 13), 40, "unknown")];
      return { name: `mixed ${k}`, recs: k % 2 ? [...recs, rec(at(0), at(1439), 3000 + rnd(9000), "phone")] : recs };
    });
    const walk = minutes(600, 30, "watch");
    const cases = [
      { name: "nothing", recs: [] as StepRecord[] },
      { name: "only another app", recs: [rec(at(480), at(540), 1200, "phone", FIT)] },
      { name: "another app beside Samsung", recs: [...walk, rec(at(480), at(540), 1200, "phone", FIT)] },
      { name: "the day's total alone", recs: [rec(at(0), at(1439), 8261, "phone")] },
      { name: "doubles", recs: [...walk, ...walk] },
      ...mixed,
    ].flatMap((c) => [false, true].map((anySource) => {
      const d = samsungDay(c.recs, anySource);
      return { name: `${c.name}${anySource ? ", every app" : ""}`, anySource, steps: d?.steps ?? null, activeMin: d?.activeMin ?? null, records: c.recs };
    }));
    expect(cases.filter((c) => c.steps).length).toBeGreaterThan(12);
    await expect(JSON.stringify(cases) + "\n").toMatchFileSnapshot(FOR_JAVA + "step-days.json");
  });
});
