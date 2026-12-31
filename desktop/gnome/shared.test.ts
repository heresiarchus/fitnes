import { describe, expect, it } from "vitest";
import { desktopSignIn } from "../../src/desktop";
import { DEFAULT_HABITS } from "../../src/lib/habits";
import { manNow, summary } from "./shared";

const texts = { uk: { "hero.left": "{unit}, ще {n} до прапорця", "hero.u.steps": "кроків" }, en: { "hero.u.steps": "steps" } };
const now = new Date(2026, 11, 27, 18);
const settings = (o = {}) => ({ kind: "settings", id: "main", data: { lang: "uk", theme: "auto", healthLinked: true, sources: { steps: true }, goals: [{ metric: "steps", target: 6000, on: true }, { metric: "activeMin", target: 90, on: true }, { metric: "activeKcal", target: 500, on: false }], ...o } });
const day = (date: string, o: object) => ({ kind: "day", id: date, data: { date, updatedAt: date + "T10:00:00Z", ...o } });

describe("widget for GNOME", () => {
  it("shows today and the week from the account's rows", () => {
    const s = summary([day("2026-12-26", { steps: 9100 }), settings(), day("2026-12-27", { steps: 3400, walkMin: 30 })], now, texts)!;
    expect(s.main).toMatchObject({ m: "steps", v: 3400, target: 6000 });
    expect(s.others.map((g) => g.m)).toEqual(["activeMin"]);
    expect(s.week).toEqual([null, null, null, null, null, 9100, 3400]);
    expect(s).toMatchObject({ unit: "кроків", left: "{unit}, ще {n} до прапорця", changed: "2026-12-27T10:00:00Z" });
  });
  it("knows what the little man does; the fire waits for the diary", () => {
    const opt = Object.fromEntries(["weight", "feel", "energyAm", "energyPm", "dayType", "partner", "note", "strength", "bpAm", "bpPm"].map((id) => [id, { use: "opt" }]));
    const rows = [settings({ layout: opt, palette: "night", habits: DEFAULT_HABITS.map((h) => ({ ...h, enabled: false })) }), day("2026-12-27", { steps: 3400, partnerHere: true })];
    const at = (x: Parameters<typeof summary>[0], hour: number) => manNow(summary(x, now, texts)!.men, "2026-12-27", hour, 0.5);
    expect(summary(rows, now, texts)!.palette).toBe("night");
    expect(at([...rows, { kind: "diary", id: "2026-12-27", data: {} }], 18)).toEqual({ pose: "fire", pair: true });
    expect(at(rows, 18).pose).not.toBe("fire");
  });
  it("leaves out removed days; an empty account gives nothing", () => {
    expect(summary([settings({ lang: "en" }), day("2026-12-27", { steps: 3400, deleted: true })], now, texts)).toMatchObject({ unit: "steps", main: { v: null }, changed: null });
    expect(summary([], now, texts)).toBeNull();
  });
});

describe("sign-in that began in the widget", () => {
  it("goes on to the port of this computer", () => {
    expect(desktopSignIn("?desktop=40849&code=a%2Bb&state=x")).toBe("http://127.0.0.1:40849/?code=a%2Bb");
    expect(desktopSignIn("?desktop=40849&error_description=No+access")).toBe("http://127.0.0.1:40849/?error_description=No+access");
  });
  it("leaves everything else to the app", () => {
    for (const q of ["", "?code=abc", "?desktop=40849", "?desktop=80&code=abc", "?desktop=evil.example&code=abc", "?desktop=99999&code=abc"]) expect(desktopSignIn(q)).toBeNull();
  });
});
