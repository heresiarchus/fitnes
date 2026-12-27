import { describe, expect, it } from "vitest";
import { trail } from "./trail";

describe("trail", () => {
  const t = trail(360, 300);
  it("puts the person at the share of the goal that is done", () => {
    const a = t.at(0).x, b = t.at(1).x;
    expect(t.at(0.5).x).toBeCloseTo((a + b) / 2, 0);
    expect(t.flag).toEqual(t.at(1));
  });
  it("never walks past the flag or off the start", () => {
    expect(t.at(1.8)).toEqual(t.at(1));
    expect(t.at(-1)).toEqual(t.at(0));
  });
  it("climbs, and everything stays inside the picture", () => {
    for (const [w, h] of [[320, 300], [640, 300], [328, 96]]) {
      const s = trail(w, h);
      expect(s.flag.y).toBeLessThan(s.at(0).y);
      for (let p = 0; p <= 1; p += 0.05) { const q = s.at(p); expect(q.x).toBeGreaterThan(0); expect(q.x).toBeLessThan(w); expect(q.y).toBeGreaterThan(h * 0.5); expect(q.y).toBeLessThan(h); }
    }
  });
  it("draws the walked part up to the person", () => {
    const { x, y } = t.at(0.37);
    expect(t.walked(0.37).endsWith(`L${x} ${y}`)).toBe(true);
    expect(t.walked(0)).toMatch(/^M/);
  });
});
