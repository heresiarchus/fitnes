import { describe, expect, it } from "vitest";
import { axis, fitLabels, tickText } from "./chart";

describe("chart axis", () => {
  it("starts bars at zero and covers the highest value", () => {
    const a = axis([4200, 9100, 7000], { zero: true });
    expect(a.lo).toBe(0);
    expect(a.hi).toBeGreaterThan(9100);
    expect(a.ticks).toEqual([0, 2500, 5000, 7500]);
  });
  it("doesn't blow a tiny change up to the full height", () => {
    const a = axis([130.1, 130.3], { min: 3 });
    expect(a.hi - a.lo).toBeCloseTo(3);
    expect(a.ticks).toEqual([129, 130, 131]);
  });
  it("copes with one value and with none", () => {
    expect(axis([70]).ticks.length).toBeGreaterThan(1);
    expect(axis([])).toEqual({ lo: 0, hi: 1, ticks: [0, 1] });
  });
  it("writes values the way the language does", () => {
    expect([tickText(7500, "uk"), tickText(7500, "en"), tickText(130, "uk"), tickText(0, "uk")]).toEqual(["7,5k", "7.5k", "130", "0"]);
  });
});

describe("labels under the chart", () => {
  const days = (n: number, width: number) => Array.from({ length: n }, (_, i) => ({ x: (width / n) * (i + 0.5), text: String(i + 1) }));
  it("shows all of a week, and an even share of a month", () => {
    expect(fitLabels(days(7, 290), 290)).toHaveLength(7);
    const month = fitLabels(days(31, 290), 290).map((l) => Number(l.text));
    expect(new Set(month.slice(1).map((v, i) => v - month[i])).size).toBe(1);
    expect(month.length).toBeGreaterThan(6);
  });
  it("keeps labels inside the picture at both ends", () => {
    const l = fitLabels([{ x: 2, text: "2024" }, { x: 298, text: "2026" }], 300);
    expect(l.map((x) => x.anchor)).toEqual(["start", "end"]);
  });
});
