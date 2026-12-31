import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../db";
import { group } from "./analytics";
import { HAND, LEAD, placeNotes } from "./chart";
import { chartNotes } from "./chartNotes";
import { addDays, iso, parseIso } from "./date";
import type { DayEntry, DaysMap, Settings } from "./types";

const FROM = "2026-10-01";
const at = (i: number) => iso(addDays(parseIso(FROM), i));
const make = (n: number, of: (i: number) => Partial<DayEntry>) => { const dates = Array.from({ length: n }, (_, i) => at(i)); return { dates, days: Object.fromEntries(dates.map((date, i) => [date, { date, updatedAt: "", steps: 7000, ...of(i) }])) as DaysMap }; };
const notes = (x: ReturnType<typeof make>, g: "day" | "week", s: Settings = DEFAULT_SETTINGS) => chartNotes(x.days, s, x.dates, group(x.dates, x.dates.map((d) => x.days[d].steps ?? null), g, "mean"), g);

describe("chart captions", () => {
  it("an illness is one caption over its most unusual day, even with a day missed in between", () => {
    const x = make(30, (i) => (i >= 10 && i <= 14 && i !== 12 ? { ill: true, steps: i === 13 ? 300 : 3000 } : {}));
    expect(notes(x, "day")).toEqual([expect.objectContaining({ mark: "ill", n: 5 })]);
    expect(notes(x, "day")[0].at[0]).toBe(13);
  });
  it("two illnesses far apart are two captions", () => {
    expect(notes(make(30, (i) => (i < 3 || i > 26 ? { ill: true } : {})), "day").map((n) => n.mark)).toEqual(["ill", "ill"]);
  });
  it("one caption for each kind of day, over the day that stands out", () => {
    const x = make(30, (i) => (i % 4 === 0 ? { dayType: "duty", steps: i === 16 ? 15000 : 7200 } : i % 4 === 1 ? { dayType: "postduty", steps: 6900 } : { dayType: "normal" }));
    const got = notes(x, "day");
    expect(got.map((n) => n.mark)).toEqual(["duty", "postduty"]);
    expect(got[0].at).toEqual([16]);
  });
  it("days off in a row are told as several", () => {
    expect(notes(make(14, (i) => (i === 5 || i === 6 ? { dayType: "off" } : {})), "day")).toEqual([expect.objectContaining({ mark: "off", n: 2 })]);
  });
  it("by weeks a kind of day is named only where there was much more of it than usual", () => {
    expect(notes(make(84, (i) => (i % 4 === 0 ? { dayType: "duty" } : {})), "week")).toEqual([]);
    expect(notes(make(84, (i) => (i % 7 === 0 || (i >= 39 && i <= 43) ? { dayType: "off" } : {})), "week")).toEqual([expect.objectContaining({ mark: "off" })]);
  });
  it("a set turned on by hand gives its name; one that comes with the kind of day, and the usual record, say nothing", () => {
    const s: Settings = { ...DEFAULT_SETTINGS, modes: [{ id: "t", title: "Карпати", stays: true, fields: {} }, { id: "d", title: "Чергування", types: ["duty"], fields: {} }], modeFrom: { [at(4)]: "t", [at(9)]: "" } };
    const got = notes(make(30, (i) => (i === 20 ? { dayType: "duty" } : {})), "day", s);
    expect(got.map((n) => [n.mark, n.title, n.n])).toEqual([["mode", "Карпати", 5], ["duty", undefined, 1]]);
  });
  it("nothing marked, nothing said; no days, no crash", () => {
    expect(notes(make(30, () => ({ dayType: "normal" })), "day")).toEqual([]);
    expect(chartNotes({}, DEFAULT_SETTINGS, [], [], "day")).toEqual([]);
  });
});

describe("where captions stand", () => {
  const W = 340, L = 34;
  const span = (p: ReturnType<typeof placeNotes>[number], text: string) => { const w = text.length * HAND + LEAD; return p.side === "right" ? [p.x, p.x + w] : [p.x - w, p.x]; };
  it("never touch each other, the edges or a line, and are three at most, wherever they point", () => {
    let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const words = ["Хвороба", "Чергування", "Вихідні", "Відпустка", "Довга назва наб…", "3 чергування"];
    let three = 0;
    for (let k = 0; k < 3000; k++) {
      const list = Array.from({ length: 1 + Math.floor(rnd() * 6) }, () => ({ text: words[Math.floor(rnd() * 6)], xs: Array.from({ length: 1 + Math.floor(rnd() * 3) }, () => L + 5 + rnd() * (W - L - 17)) }));
      const got = placeNotes(list, L, W);
      expect(got.length).toBeLessThanOrEqual(3);
      expect(got.length).toBeGreaterThan(0);
      if (got.length === 3) three++;
      for (const p of got) {
        const [a, b] = span(p, list[p.note].text);
        expect(list[p.note].xs[p.k]).toBe(p.x);
        expect(a).toBeGreaterThanOrEqual(L - 3); expect(b).toBeLessThanOrEqual(W);
        for (const o of got) if (o !== p) {
          const [c, d] = span(o, list[o.note].text);
          if (o.row === p.row) expect(b < c || a > d).toBe(true);
          else if (o.row > p.row) expect(o.x < a || o.x > b).toBe(true);
        }
      }
    }
    expect(three).toBeGreaterThan(600);
  });
  it("one too long for the chart leaves its place to the next", () => {
    expect(placeNotes([{ text: "х".repeat(60), xs: [100] }, { text: "Хвороба", xs: [100] }], L, W)).toEqual([expect.objectContaining({ note: 1, x: 100 })]);
  });
});
